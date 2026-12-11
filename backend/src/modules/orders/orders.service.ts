import crypto from 'crypto';
import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { SOCKET_EVENTS } from '../../constants/socketEvents';
import { IOrder, Order, ORDER_STATUSES, OrderStatus } from '../../models/order.model';
import { OrderCounter } from '../../models/orderCounter.model';
import { IRestaurant, Restaurant } from '../../models/restaurant.model';
import { RestaurantSettings } from '../../models/restaurantSettings.model';
import { Table } from '../../models/table.model';
import { TableActivityLog } from '../../models/tableActivityLog.model';
import { TableSession } from '../../models/tableSession.model';
import { auditService } from '../../services/audit.service';
import { menuCacheService } from '../../services/menuCache.service';
import { realtimeService } from '../../services/realtime.service';
import { subscriptionService } from '../../services/subscription.service';
import { AppError } from '../../utils/AppError';
import {
  decryptValue,
  encryptValue,
  generateUrlSafeQrToken,
  hashToken,
  timingSafeEqualHex,
} from '../../utils/crypto';
import { assertValidObjectId, sanitizeSearchRegex } from '../../utils/sanitize';
import { runInTransaction } from '../../utils/transaction';
import {
  menuAvailabilityService,
  toPublicAvailability,
} from '../menu/menuAvailability.service';
import { CreatePublicOrderInput } from './order.validation';
import { orderPricingService } from './orderPricing.service';

function buildRequestFingerprint(slug: string, input: CreatePublicOrderInput): string {
  const canonicalItems = input.items
    .map((item) => ({
      menuItemId: item.menuItemId,
      quantity: item.quantity,
      specialInstructions: item.specialInstructions ?? '',
      selectedAddons: [...(item.selectedAddons ?? [])]
        .map((sel) => ({
          addonGroupId: sel.addonGroupId,
          optionIds: [...sel.optionIds].sort(),
        }))
        .sort((a, b) => a.addonGroupId.localeCompare(b.addonGroupId)),
    }))
    .sort((a, b) => a.menuItemId.localeCompare(b.menuItemId));

  const canonical = JSON.stringify({
    slug: slug.toLowerCase(),
    qrTokenHash: hashToken(input.qrToken),
    items: canonicalItems,
    customerName: input.customerName ?? '',
    customerPhone: input.customerPhone ?? '',
    specialInstructions: input.specialInstructions ?? '',
  });

  return crypto.createHash('sha256').update(canonical).digest('hex');
}

async function generateAtomicOrderNumber(restaurantId: mongoose.Types.ObjectId): Promise<string> {
  const year = new Date().getUTCFullYear();
  try {
    const counter = await OrderCounter.findOneAndUpdate(
      { restaurantId, year },
      { $inc: { seq: 1 } },
      { upsert: true, new: true }
    );
    const seqStr = String(counter.seq).padStart(4, '0');
    return `ORD-${year}-${seqStr}`;
  } catch (err: unknown) {
    if ((err as { code?: number })?.code === 11000) {
      const counter = await OrderCounter.findOneAndUpdate(
        { restaurantId, year },
        { $inc: { seq: 1 } },
        { new: true }
      );
      if (counter) {
        return `ORD-${year}-${String(counter.seq).padStart(4, '0')}`;
      }
    }
    throw err;
  }
}

export function serializeCustomerOrder(
  order: IOrder,
  restaurant: Pick<IRestaurant, 'name' | 'displayName' | 'slug' | 'logo' | 'branding'>,
  estimatedPreparationTime: number,
  rawOrderAccessToken?: string
) {
  return {
    orderNumber: order.orderNumber,
    orderType: order.orderType,
    status: order.status,
    source: order.source,
    restaurant: {
      name: restaurant.branding?.displayName || restaurant.displayName || restaurant.name,
      slug: restaurant.slug,
      logo: restaurant.logo ?? restaurant.branding?.logoUrl ?? null,
      primaryColor: restaurant.branding?.primaryColor ?? '#2563EB',
    },
    table: {
      tableNumber: order.tableNumberSnapshot,
      displayName: order.tableDisplayNameSnapshot,
    },
    customerName: order.customerName,
    items: order.items.map((item) => ({
      menuItemId: item.menuItemId.toString(),
      itemName: item.itemName,
      itemImage: item.itemImage ?? null,
      itemType: item.itemType,
      basePrice: item.basePrice,
      selectedVariant: item.selectedVariant
        ? {
            variantId: item.selectedVariant.variantId.toString(),
            name: item.selectedVariant.name,
            size: item.selectedVariant.size,
            flavour: item.selectedVariant.flavour,
            portion: item.selectedVariant.portion,
            price: item.selectedVariant.price,
          }
        : undefined,
      quantity: item.quantity,
      selectedAddons: item.selectedAddons.map((addon) => ({
        groupName: addon.groupName,
        optionName: addon.optionName,
        optionPrice: addon.optionPrice,
      })),
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
      specialInstructions: item.specialInstructions,
    })),
    subtotal: order.subtotal,
    taxRatePercent: order.taxRatePercent,
    taxAmount: order.taxAmount,
    serviceChargePercent: order.serviceChargePercent,
    serviceCharge: order.serviceCharge,
    discountAmount: order.discountAmount,
    totalAmount: order.totalAmount,
    currency: order.currency,
    specialInstructions: order.specialInstructions,
    estimatedPreparationTime,
    statusHistory: order.statusHistory.map((entry) => ({
      status: entry.status,
      changedAt: entry.changedAt,
      note: entry.note,
    })),
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    ...(rawOrderAccessToken ? { orderAccessToken: rawOrderAccessToken } : {}),
  };
}

export function serializeStaffOrder(order: IOrder) {
  return {
    id: order._id.toString(),
    orderNumber: order.orderNumber,
    restaurantId: order.restaurantId.toString(),
    tableId: order.tableId.toString(),
    tableNumber: order.tableNumberSnapshot,
    tableDisplayName: order.tableDisplayNameSnapshot,
    tableSessionId: order.tableSessionId.toString(),
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    orderType: order.orderType,
    status: order.status,
    paymentStatus: order.paymentStatus,
    billId: order.billId?.toString(),
    kitchen: {
      acceptedAt: order.kitchen?.acceptedAt,
      acceptedBy: order.kitchen?.acceptedBy?.toString(),
      startedAt: order.kitchen?.startedAt,
      readyAt: order.kitchen?.readyAt,
      servedAt: order.kitchen?.servedAt,
      cancelledAt: order.kitchen?.cancelledAt,
      cancelReason: order.kitchen?.cancelReason,
      priority: order.kitchen?.priority ?? 'NORMAL',
      isDelayed: Boolean(order.kitchen?.isDelayed),
      delayMinutes: order.kitchen?.delayMinutes,
      delayReason: order.kitchen?.delayReason,
      internalNotes: order.kitchen?.internalNotes,
    },
    items: order.items.map((item) => ({
      menuItemId: item.menuItemId.toString(),
      itemName: item.itemName,
      itemImage: item.itemImage ?? null,
      itemType: item.itemType,
      basePrice: item.basePrice,
      selectedVariant: item.selectedVariant
        ? {
            variantId: item.selectedVariant.variantId.toString(),
            name: item.selectedVariant.name,
            size: item.selectedVariant.size,
            flavour: item.selectedVariant.flavour,
            portion: item.selectedVariant.portion,
            price: item.selectedVariant.price,
          }
        : undefined,
      quantity: item.quantity,
      selectedAddons: item.selectedAddons.map((addon) => ({
        groupName: addon.groupName,
        optionName: addon.optionName,
        optionPrice: addon.optionPrice,
      })),
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
      specialInstructions: item.specialInstructions,
    })),
    subtotal: order.subtotal,
    taxRatePercent: order.taxRatePercent,
    taxAmount: order.taxAmount,
    serviceChargePercent: order.serviceChargePercent,
    serviceCharge: order.serviceCharge,
    discountAmount: order.discountAmount,
    totalAmount: order.totalAmount,
    currency: order.currency,
    specialInstructions: order.specialInstructions,
    source: order.source,
    statusHistory: order.statusHistory.map((h) => ({
      status: h.status,
      changedAt: h.changedAt,
      note: h.note,
      changedBy: h.changedBy?.toString(),
    })),
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

const ALLOWED_STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  RECEIVED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['SERVED', 'CANCELLED'],
  SERVED: [],
  CANCELLED: [],
};

export const ordersService = {
  /**
   * Resolves a customer QR scan under a restaurant slug, strictly verifying restaurant/table ownership,
   * active table session rules (without silently reopening closed/expired sessions), and ordering readiness.
   */
  async resolvePublicQrForOrdering(slug: string, rawQrToken: string) {
    const normalizedSlug = slug.trim().toLowerCase();
    const trimmedToken = rawQrToken.trim();

    if (!trimmedToken || trimmedToken.length < 16) {
      throw new AppError('Invalid table QR code', HTTP_STATUS.NOT_FOUND, 'QR_NOT_FOUND');
    }

    const restaurant = await Restaurant.findOne({ slug: normalizedSlug }).lean();
    if (!restaurant || restaurant.status !== 'ACTIVE') {
      throw new AppError(
        'Restaurant not found or currently unavailable',
        HTTP_STATUS.NOT_FOUND,
        'RESTAURANT_UNAVAILABLE'
      );
    }

    const tokenHash = hashToken(trimmedToken);
    const table = await Table.findOne({
      restaurantId: restaurant._id,
      qrToken: tokenHash,
    }).lean();

    if (
      !table ||
      !timingSafeEqualHex(table.qrToken, tokenHash) ||
      !table.isActive ||
      table.status === 'INACTIVE'
    ) {
      throw new AppError(
        'This QR code is invalid, rotated, or disabled for this restaurant',
        HTTP_STATUS.NOT_FOUND,
        'QR_NOT_FOUND'
      );
    }

    const [restaurantSettings, menuState, subAccess] = await Promise.all([
      RestaurantSettings.findOne({ restaurantId: restaurant._id }).lean(),
      menuAvailabilityService.getAuthoritativeState(restaurant._id.toString()),
      subscriptionService.checkSubscriptionAccess(restaurant._id.toString()),
    ]);

    const now = new Date();
    const activeSessions = await TableSession.find({
      restaurantId: restaurant._id,
      tableId: table._id,
      status: 'ACTIVE',
    })
      .sort({ openedAt: -1 })
      .lean();

    let validSession: (typeof activeSessions)[number] | null = null;
    const expiredSessionIds: mongoose.Types.ObjectId[] = [];

    for (const candidate of activeSessions) {
      if (candidate.expiresAt <= now) {
        expiredSessionIds.push(candidate._id);
      } else if (!validSession) {
        validSession = candidate;
      }
    }

    const foundExpiredSession = expiredSessionIds.length > 0;
    if (foundExpiredSession) {
      await TableSession.updateMany(
        { _id: { $in: expiredSessionIds }, status: 'ACTIVE' },
        { $set: { status: 'EXPIRED' } }
      );
    }

    const publicAvailability = toPublicAvailability(menuState.availability);
    const qrOrderingReady = restaurantSettings?.dining?.qrOrderingReady ?? true;

    let sessionState: 'ACTIVE' | 'EXPIRED' | 'MISSING' = 'MISSING';
    if (validSession) sessionState = 'ACTIVE';
    else if (foundExpiredSession) sessionState = 'EXPIRED';

    const canPlaceOrder =
      sessionState === 'ACTIVE' &&
      qrOrderingReady &&
      publicAvailability.canAcceptOrders &&
      publicAvailability.dineInEnabled &&
      subAccess.allowed;

    return {
      restaurant: {
        displayName:
          restaurantSettings?.general?.displayName ||
          restaurant.branding?.displayName ||
          restaurant.displayName ||
          restaurant.name,
        slug: restaurant.slug,
        logo: restaurant.logo ?? restaurant.branding?.logoUrl ?? null,
        coverImage: restaurant.coverImage ?? restaurant.branding?.coverImageUrl ?? null,
        restaurantType: restaurant.restaurantType,
        description: restaurant.description ?? null,
        currency:
          restaurantSettings?.general?.currency === 'USD' || !restaurantSettings?.general?.currency
            ? 'INR'
            : restaurantSettings.general.currency,
        address: {
          street: restaurant.address.street,
          city: restaurant.address.city,
          state: restaurant.address.state,
          country: restaurant.address.country,
        },
        branding: {
          primaryColor: restaurant.branding?.primaryColor ?? '#2563EB',
          secondaryColor: restaurant.branding?.secondaryColor ?? '#8B5CF6',
        },
      },
      table: {
        tableNumber: table.tableNumber,
        displayName: table.displayName,
        capacity: table.capacity,
        floor: table.floor,
        qrVersion: table.qrVersion,
      },
      session: {
        sessionId: validSession?._id.toString() ?? null,
        isValid: Boolean(validSession),
        status: sessionState,
        guestCount: validSession?.guestCount ?? null,
        openedAt: validSession?.openedAt ?? null,
        expiresAt: validSession?.expiresAt ?? null,
      },
      ordering: {
        ...publicAvailability,
        canAcceptOrders: publicAvailability.canAcceptOrders && subAccess.allowed,
        subscriptionActive: subAccess.allowed,
        subscriptionMessage: subAccess.allowed ? null : subAccess.message,
        qrOrderingReady,
        canPlaceOrder,
        requireCustomerInfo: restaurantSettings?.billing?.requireCustomerInfo ?? false,
        taxRatePercent: restaurantSettings?.billing?.taxRatePercent ?? 0,
        serviceChargePercent: restaurantSettings?.billing?.serviceChargePercent ?? 0,
      },
    };
  },

  async createPublicOrder(slug: string, input: CreatePublicOrderInput) {
    const normalizedSlug = slug.trim().toLowerCase();
    const restaurant = await Restaurant.findOne({ slug: normalizedSlug }).lean();

    if (!restaurant || restaurant.status !== 'ACTIVE') {
      throw new AppError(
        'Restaurant not found or currently unavailable',
        HTTP_STATUS.NOT_FOUND,
        'RESTAURANT_UNAVAILABLE'
      );
    }

    const requestFingerprint = buildRequestFingerprint(normalizedSlug, input);

    // 1. Check idempotency key BEFORE running checkout mutations
    const existingIdempotent = await Order.findOne({
      restaurantId: restaurant._id,
      idempotencyKey: input.idempotencyKey,
    })
      .select('+requestFingerprint +orderAccessTokenCiphertext')
      .exec();

    if (existingIdempotent) {
      if (existingIdempotent.requestFingerprint !== requestFingerprint) {
        throw new AppError(
          'Idempotency key already used with a different order payload',
          HTTP_STATUS.CONFLICT,
          'IDEMPOTENCY_KEY_CONFLICT'
        );
      }

      const menuState = await menuAvailabilityService.getAuthoritativeState(
        restaurant._id.toString()
      );
      const rawAccessToken = decryptValue(existingIdempotent.orderAccessTokenCiphertext);

      return {
        isIdempotentReplay: true,
        order: serializeCustomerOrder(
          existingIdempotent,
          restaurant,
          menuState.availability.estimatedPreparationTime,
          rawAccessToken
        ),
      };
    }

    // 2. Validate QR token & table ownership strictly within this restaurant
    const qrHash = hashToken(input.qrToken.trim());
    const table = await Table.findOne({
      restaurantId: restaurant._id,
      qrToken: qrHash,
    });

    if (
      !table ||
      !timingSafeEqualHex(table.qrToken, qrHash) ||
      !table.isActive ||
      table.status === 'INACTIVE'
    ) {
      throw new AppError(
        'This QR code is invalid, rotated, or disabled',
        HTTP_STATUS.BAD_REQUEST,
        'INVALID_QR_TOKEN'
      );
    }

    // 3. Validate active unexpired table session (never silently create or reopen)
    const now = new Date();
    const activeSessions = await TableSession.find({
      restaurantId: restaurant._id,
      tableId: table._id,
      status: 'ACTIVE',
    }).sort({ openedAt: -1 });

    let validSession: (typeof activeSessions)[number] | null = null;
    let foundExpired = false;

    for (const candidate of activeSessions) {
      if (candidate.expiresAt <= now) {
        foundExpired = true;
        candidate.status = 'EXPIRED';
        await candidate.save();
      } else if (!validSession) {
        validSession = candidate;
      }
    }

    if (!validSession) {
      throw new AppError(
        foundExpired
          ? 'Your dining table session has expired. Please ask a staff member to reopen your table.'
          : 'No active dining session exists for this table. Please ask a staff member to check in your table.',
        HTTP_STATUS.CONFLICT,
        foundExpired ? 'TABLE_SESSION_EXPIRED' : 'NO_ACTIVE_TABLE_SESSION'
      );
    }

    // 4. Validate authoritative subscription, restaurant & dine-in availability
    await subscriptionService.assertSubscriptionAccess(restaurant._id.toString());
    const [restaurantSettings, menuState] = await Promise.all([
      RestaurantSettings.findOne({ restaurantId: restaurant._id }),
      menuAvailabilityService.getAuthoritativeState(restaurant._id.toString()),
    ]);

    const { availability } = menuState;
    if (availability.restaurantStatus !== 'OPEN') {
      throw new AppError(
        'This restaurant is currently closed and not accepting orders',
        HTTP_STATUS.CONFLICT,
        'RESTAURANT_CLOSED'
      );
    }
    if (!availability.menuPublished) {
      throw new AppError(
        'Menu ordering is currently unavailable for this restaurant',
        HTTP_STATUS.CONFLICT,
        'MENU_NOT_PUBLISHED'
      );
    }
    if (availability.ordersPaused) {
      throw new AppError(
        availability.pauseReason ||
          'Ordering is temporarily paused while our kitchen catches up',
        HTTP_STATUS.CONFLICT,
        'ORDERS_PAUSED'
      );
    }
    if (!availability.dineInEnabled || restaurantSettings?.dining?.qrOrderingReady === false) {
      throw new AppError(
        'Dine-in QR ordering is currently disabled for this restaurant',
        HTTP_STATUS.CONFLICT,
        'DINE_IN_DISABLED'
      );
    }

    if (
      restaurantSettings?.billing?.requireCustomerInfo &&
      (!input.customerName?.trim() || !input.customerPhone?.trim())
    ) {
      throw new AppError(
        'Customer name and mobile number are required by this restaurant',
        HTTP_STATUS.BAD_REQUEST,
        'CUSTOMER_INFO_REQUIRED'
      );
    }

    const currency =
      restaurantSettings?.general?.currency === 'USD' || !restaurantSettings?.general?.currency
        ? 'INR'
        : restaurantSettings.general.currency;
    const rawAccessToken = generateUrlSafeQrToken(24);
    const accessTokenHash = hashToken(rawAccessToken);
    const accessTokenCiphertext = encryptValue(rawAccessToken);

    // 5. Transactionally price, number, create order & update table status
    let createdOrder: IOrder;
    try {
      createdOrder = await runInTransaction(async (session) => {
        const pricing = await orderPricingService.calculateOrderPricing({
          restaurantId: restaurant._id,
          requestedItems: input.items,
          restaurantSettings,
          session,
        });

        const orderNumber = await generateAtomicOrderNumber(restaurant._id);

        const [savedOrder] = await Order.create(
          [
            {
              orderNumber,
              restaurantId: restaurant._id,
              tableId: table._id,
              tableNumberSnapshot: table.tableNumber,
              tableDisplayNameSnapshot: table.displayName,
              tableSessionId: validSession._id,
              customerName: input.customerName?.trim() || undefined,
              customerPhone: input.customerPhone?.trim() || undefined,
              orderType: 'DINE_IN',
              status: 'RECEIVED',
              items: pricing.items,
              subtotal: pricing.subtotal,
              subtotalMinor: pricing.subtotalMinor,
              taxAmount: pricing.taxAmount,
              taxAmountMinor: pricing.taxAmountMinor,
              taxRatePercent: pricing.taxRatePercent,
              serviceCharge: pricing.serviceCharge,
              serviceChargeMinor: pricing.serviceChargeMinor,
              serviceChargePercent: pricing.serviceChargePercent,
              discountAmount: pricing.discountAmount,
              discountAmountMinor: pricing.discountAmountMinor,
              totalAmount: pricing.totalAmount,
              totalAmountMinor: pricing.totalAmountMinor,
              currency,
              specialInstructions: input.specialInstructions?.trim() || undefined,
              idempotencyKey: input.idempotencyKey,
              requestFingerprint,
              orderAccessTokenHash: accessTokenHash,
              orderAccessTokenCiphertext: accessTokenCiphertext,
              source: 'QR',
              statusHistory: [{ status: 'RECEIVED', changedAt: new Date() }],
            },
          ],
          session ? { session } : undefined
        );

        // Phase 3 table lifecycle transition to ORDERING
        if (['AVAILABLE', 'RESERVED', 'OCCUPIED', 'SERVING'].includes(table.status)) {
          const previousStatus = table.status;
          table.status = 'ORDERING';
          await table.save(session ? { session } : undefined);

          await TableActivityLog.create(
            [
              {
                restaurantId: restaurant._id,
                tableId: table._id,
                action: 'ORDER_PLACED',
                previousStatus,
                newStatus: 'ORDERING',
                details: {
                  orderNumber,
                  sessionId: validSession._id.toString(),
                },
                timestamp: new Date(),
              },
            ],
            session ? { session } : undefined
          );
        }

        return savedOrder;
      });
    } catch (err: unknown) {
      // Handle concurrent duplicate request race cleanly on unique index { restaurantId, idempotencyKey } or write conflict
      const mongoErr = err as { code?: number };
      if (mongoErr?.code === 11000 || mongoErr?.code === 112) {
        const winner = await Order.findOne({
          restaurantId: restaurant._id,
          idempotencyKey: input.idempotencyKey,
        })
          .select('+requestFingerprint +orderAccessTokenCiphertext')
          .exec();

        if (winner) {
          if (winner.requestFingerprint !== requestFingerprint) {
            throw new AppError(
              'Idempotency key already used with a different order payload',
              HTTP_STATUS.CONFLICT,
              'IDEMPOTENCY_KEY_CONFLICT'
            );
          }

          return {
            isIdempotentReplay: true,
            order: serializeCustomerOrder(
              winner,
              restaurant,
              availability.estimatedPreparationTime,
              decryptValue(winner.orderAccessTokenCiphertext)
            ),
          };
        }
      }
      throw err;
    }

    await auditService.record({
      restaurantId: restaurant._id,
      action: 'order.created',
      targetType: 'Order',
      targetId: createdOrder._id,
      metadata: {
        orderNumber: createdOrder.orderNumber,
        tableNumber: createdOrder.tableNumberSnapshot,
        totalAmount: createdOrder.totalAmount,
        currency: createdOrder.currency,
        source: 'QR',
      },
    });

    const confirmation = serializeCustomerOrder(
      createdOrder,
      restaurant,
      availability.estimatedPreparationTime,
      rawAccessToken
    );

    const safeSocketPayload = serializeCustomerOrder(
      createdOrder,
      restaurant,
      availability.estimatedPreparationTime
    );

    realtimeService.emitNewOrder(restaurant._id.toString(), {
      eventId: crypto.randomUUID(),
      orderId: createdOrder._id.toString(),
      orderNumber: createdOrder.orderNumber,
      tableId: table._id.toString(),
      tableNumber: createdOrder.tableNumberSnapshot,
      tableName:
        createdOrder.tableDisplayNameSnapshot || `Table ${createdOrder.tableNumberSnapshot}`,
      totalAmount: createdOrder.totalAmount,
      currency: createdOrder.currency,
      itemCount: createdOrder.items.reduce((sum, item) => sum + item.quantity, 0),
      createdAt: createdOrder.createdAt.toISOString(),
      status: createdOrder.status,
    });
    realtimeService.emitToRestaurant(
      restaurant._id.toString(),
      SOCKET_EVENTS.ORDER_CREATED_CONTRACT,
      { order: safeSocketPayload }
    );
    realtimeService.emitToKitchen(
      restaurant._id.toString(),
      SOCKET_EVENTS.ORDER_CREATED_CONTRACT,
      { order: serializeStaffOrder(createdOrder) }
    );
    realtimeService.emitToWaiters(
      restaurant._id.toString(),
      SOCKET_EVENTS.ORDER_CREATED_CONTRACT,
      { order: serializeStaffOrder(createdOrder) }
    );
    menuCacheService.invalidateRestaurant(restaurant._id.toString());
    realtimeService.emitToRestaurant(
      restaurant._id.toString(),
      SOCKET_EVENTS.TABLE_STATUS,
      {
        tableId: table._id.toString(),
        tableNumber: table.tableNumber,
        status: 'ORDERING',
      }
    );
    realtimeService.emitToPublicOrder(
      accessTokenHash,
      SOCKET_EVENTS.CUSTOMER_ORDER_CREATED,
      { order: safeSocketPayload }
    );

    return {
      isIdempotentReplay: false,
      order: confirmation,
    };
  },

  async getPublicOrderByAccessToken(slug: string, rawAccessToken: string) {
    const normalizedSlug = slug.trim().toLowerCase();
    const trimmedToken = rawAccessToken.trim();

    if (!trimmedToken || trimmedToken.length < 16) {
      throw new AppError(
        'Invalid or expired order tracking token',
        HTTP_STATUS.NOT_FOUND,
        'ORDER_NOT_FOUND'
      );
    }

    const restaurant = await Restaurant.findOne({ slug: normalizedSlug }).lean();
    if (!restaurant || restaurant.status !== 'ACTIVE') {
      throw new AppError(
        'Restaurant not found or unavailable',
        HTTP_STATUS.NOT_FOUND,
        'RESTAURANT_UNAVAILABLE'
      );
    }

    const tokenHash = hashToken(trimmedToken);
    const order = await Order.findOne({
      restaurantId: restaurant._id,
      orderAccessTokenHash: tokenHash,
    })
      .select('+orderAccessTokenHash')
      .exec();

    if (!order || !timingSafeEqualHex(order.orderAccessTokenHash, tokenHash)) {
      throw new AppError(
        'Order not found or tracking link is invalid',
        HTTP_STATUS.NOT_FOUND,
        'ORDER_NOT_FOUND'
      );
    }

    const menuState = await menuAvailabilityService.getAuthoritativeState(
      restaurant._id.toString()
    );

    return serializeCustomerOrder(
      order,
      restaurant,
      menuState.availability.estimatedPreparationTime
    );
  },

  /**
   * Lists orders scoped strictly to authenticated restaurant with filters & pagination.
   */
  async listOrders(params: {
    restaurantId: string;
    status?: OrderStatus;
    paymentStatus?: string;
    tableId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const filter: Record<string, unknown> = { restaurantId: restObjectId };

    if (params.status) filter.status = params.status;
    if (params.paymentStatus) filter.paymentStatus = params.paymentStatus;
    if (params.tableId) {
      assertValidObjectId(params.tableId, 'tableId');
      filter.tableId = new mongoose.Types.ObjectId(params.tableId);
    }
    if (params.search && params.search.trim()) {
      const rx = new RegExp(sanitizeSearchRegex(params.search), 'i');
      filter.$or = [{ orderNumber: rx }, { tableNumberSnapshot: rx }, { customerName: rx }];
    }

    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(100, Math.max(1, params.limit ?? 30));

    const [orders, total] = await Promise.all([
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      Order.countDocuments(filter),
    ]);

    return {
      items: orders.map(serializeStaffOrder),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  },

  async getOrderById(restaurantId: string, orderId: string) {
    assertValidObjectId(orderId, 'orderId');
    const order = await Order.findOne({
      _id: new mongoose.Types.ObjectId(orderId),
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
    }).exec();

    if (!order) {
      throw new AppError('Order not found', HTTP_STATUS.NOT_FOUND, 'ORDER_NOT_FOUND');
    }

    return serializeStaffOrder(order);
  },

  /**
   * Authoritative centralized order status transition service (enforces state machine,
   * updates timestamps, table status, audit log, and emits Socket.IO updates).
   */
  async transitionOrderStatus(params: {
    restaurantId: string;
    orderId: string;
    status: OrderStatus;
    actorUserId?: string;
    note?: string;
    cancelReason?: string;
  }) {
    assertValidObjectId(params.orderId, 'orderId');
    if (!ORDER_STATUSES.includes(params.status)) {
      throw new AppError('Invalid order status', HTTP_STATUS.BAD_REQUEST, 'INVALID_ORDER_STATUS');
    }

    const order = await Order.findOne({
      _id: new mongoose.Types.ObjectId(params.orderId),
      restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
    })
      .select('+orderAccessTokenHash')
      .exec();

    if (!order) {
      throw new AppError('Order not found', HTTP_STATUS.NOT_FOUND, 'ORDER_NOT_FOUND');
    }

    if (order.status === params.status) {
      return serializeStaffOrder(order);
    }

    const allowedNext = ALLOWED_STATUS_TRANSITIONS[order.status];
    if (!allowedNext.includes(params.status)) {
      throw new AppError(
        `Cannot transition order from ${order.status} to ${params.status}`,
        HTTP_STATUS.CONFLICT,
        'INVALID_ORDER_TRANSITION'
      );
    }

    const now = new Date();
    const previousStatus = order.status;
    order.status = params.status;
    order.kitchen = order.kitchen ?? { priority: 'NORMAL', isDelayed: false };

    if (params.status === 'PREPARING') {
      if (!order.kitchen.acceptedAt) order.kitchen.acceptedAt = now;
      if (!order.kitchen.acceptedBy && params.actorUserId) {
        order.kitchen.acceptedBy = new mongoose.Types.ObjectId(params.actorUserId);
      }
      order.kitchen.startedAt = now;
    } else if (params.status === 'READY') {
      order.kitchen.readyAt = now;
    } else if (params.status === 'SERVED') {
      order.kitchen.servedAt = now;
    } else if (params.status === 'CANCELLED') {
      order.kitchen.cancelledAt = now;
      order.kitchen.cancelReason = params.cancelReason ?? params.note;
    }

    order.statusHistory.push({
      status: params.status,
      changedAt: now,
      note: params.note ?? params.cancelReason,
      changedBy: params.actorUserId ? new mongoose.Types.ObjectId(params.actorUserId) : undefined,
    });

    await order.save();

    // Update table lifecycle cleanly when READY or SERVED
    if (params.status === 'READY' || params.status === 'SERVED') {
      await Table.updateOne(
        {
          _id: order.tableId,
          restaurantId: order.restaurantId,
          status: { $in: ['OCCUPIED', 'ORDERING'] },
        },
        { $set: { status: 'SERVING' } }
      );
    }

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: order.restaurantId,
      action: `order.${params.status.toLowerCase()}`,
      targetType: 'Order',
      targetId: order._id,
      metadata: {
        orderNumber: order.orderNumber,
        previousStatus,
        newStatus: params.status,
        note: params.note ?? params.cancelReason,
      },
    });

    const [restaurant, menuState] = await Promise.all([
      Restaurant.findById(order.restaurantId).lean(),
      menuAvailabilityService.getAuthoritativeState(order.restaurantId.toString()),
    ]);

    const staffOrder = serializeStaffOrder(order);

    const statusEventMap: Record<OrderStatus, (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS]> = {
      RECEIVED: SOCKET_EVENTS.ORDER_STATUS_UPDATED_CONTRACT,
      PREPARING: SOCKET_EVENTS.ORDER_PREPARING_CONTRACT,
      READY: SOCKET_EVENTS.ORDER_READY_CONTRACT,
      SERVED: SOCKET_EVENTS.ORDER_SERVED_CONTRACT,
      CANCELLED: SOCKET_EVENTS.ORDER_CANCELLED_CONTRACT,
    };

    const restIdStr = order.restaurantId.toString();
    realtimeService.emitToRestaurant(restIdStr, SOCKET_EVENTS.ORDER_STATUS_UPDATED_CONTRACT, {
      order: staffOrder,
    });
    realtimeService.emitToRestaurant(restIdStr, statusEventMap[params.status], {
      order: staffOrder,
    });
    realtimeService.emitToKitchen(restIdStr, statusEventMap[params.status], {
      order: staffOrder,
    });
    realtimeService.emitToWaiters(restIdStr, statusEventMap[params.status], {
      order: staffOrder,
    });

    if (restaurant) {
      const safeOrder = serializeCustomerOrder(
        order,
        restaurant,
        menuState.availability.estimatedPreparationTime
      );
      realtimeService.emitToPublicOrder(
        order.orderAccessTokenHash,
        SOCKET_EVENTS.CUSTOMER_ORDER_STATUS_UPDATED,
        { order: safeOrder }
      );
    }

    menuCacheService.invalidateRestaurant(restIdStr);

    return staffOrder;
  },

  async updateOrderStatusInternal(params: {
    restaurantId: string;
    orderId: string;
    status: OrderStatus;
    note?: string;
  }) {
    return this.transitionOrderStatus(params);
  },
};
