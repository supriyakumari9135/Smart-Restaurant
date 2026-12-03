import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { SOCKET_EVENTS } from '../../constants/socketEvents';
import { Bill, IBill, IBillLineItem } from '../../models/bill.model';
import { BillCounter } from '../../models/billCounter.model';
import { Order } from '../../models/order.model';
import { Payment } from '../../models/payment.model';
import { Restaurant } from '../../models/restaurant.model';
import { TableSession } from '../../models/tableSession.model';
import { auditService } from '../../services/audit.service';
import { realtimeService } from '../../services/realtime.service';
import { AppError } from '../../utils/AppError';
import { resolvePublicQrTableAndSession } from '../../utils/publicQrContext';
import { assertValidObjectId } from '../../utils/sanitize';
import { runInTransaction } from '../../utils/transaction';
import { notificationsService } from '../notifications/notifications.service';
import { fromMinorUnits, toMinorUnits } from '../orders/orderPricing.service';

async function generateAtomicBillNumber(restaurantId: mongoose.Types.ObjectId): Promise<string> {
  const year = new Date().getUTCFullYear();
  try {
    const counter = await BillCounter.findOneAndUpdate(
      { restaurantId, year },
      { $inc: { seq: 1 } },
      { upsert: true, new: true }
    );
    return `BILL-${year}-${String(counter.seq).padStart(4, '0')}`;
  } catch (err: unknown) {
    if ((err as { code?: number })?.code === 11000) {
      const counter = await BillCounter.findOneAndUpdate(
        { restaurantId, year },
        { $inc: { seq: 1 } },
        { new: true }
      );
      if (counter) {
        return `BILL-${year}-${String(counter.seq).padStart(4, '0')}`;
      }
    }
    throw err;
  }
}

export function serializeBill(doc: IBill) {
  return {
    id: doc._id.toString(),
    billNumber: doc.billNumber,
    restaurantId: doc.restaurantId.toString(),
    tableId: doc.tableId.toString(),
    tableNumber: doc.tableNumberSnapshot,
    tableDisplayName: doc.tableDisplayNameSnapshot,
    tableSessionId: doc.tableSessionId.toString(),
    orderIds: doc.orderIds.map((id) => id.toString()),
    orderNumbers: doc.orderNumbers,
    lineItems: doc.lineItems.map((li) => ({
      orderId: li.orderId.toString(),
      orderNumber: li.orderNumber,
      itemName: li.itemName,
      quantity: li.quantity,
      unitPrice: li.unitPrice,
      lineTotal: li.lineTotal,
    })),
    subtotal: doc.subtotal,
    subtotalMinor: doc.subtotalMinor,
    taxRatePercent: doc.taxRatePercent,
    taxAmount: doc.taxAmount,
    taxAmountMinor: doc.taxAmountMinor,
    serviceChargePercent: doc.serviceChargePercent,
    serviceCharge: doc.serviceCharge,
    serviceChargeMinor: doc.serviceChargeMinor,
    discountAmount: doc.discountAmount,
    discountAmountMinor: doc.discountAmountMinor,
    totalAmount: doc.totalAmount,
    totalAmountMinor: doc.totalAmountMinor,
    paidAmount: doc.paidAmount,
    paidAmountMinor: doc.paidAmountMinor,
    balanceDue: fromMinorUnits(Math.max(0, doc.totalAmountMinor - doc.paidAmountMinor)),
    balanceDueMinor: Math.max(0, doc.totalAmountMinor - doc.paidAmountMinor),
    refundedAmount: doc.refundedAmount,
    currency: doc.currency,
    paymentStatus: doc.paymentStatus,
    status: doc.status,
    notes: doc.notes ?? null,
    settledAt: doc.settledAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export const billingService = {
  async generateOrRefreshBillForSession(params: {
    restaurantId: string;
    tableSessionId: string;
    actorUserId?: string;
    discountAmount?: number;
    notes?: string;
  }) {
    const restObjId = new mongoose.Types.ObjectId(params.restaurantId);
    const sessionObjId = assertValidObjectId(params.tableSessionId, 'tableSessionId');

    const tableSession = await TableSession.findOne({
      _id: sessionObjId,
      restaurantId: restObjId,
    }).exec();

    if (!tableSession) {
      throw new AppError(
        'Table session not found in this restaurant',
        HTTP_STATUS.NOT_FOUND,
        'TABLE_SESSION_NOT_FOUND'
      );
    }

    const sessionOrders = await Order.find({
      restaurantId: restObjId,
      tableSessionId: sessionObjId,
      status: { $ne: 'CANCELLED' },
    })
      .sort({ createdAt: 1 })
      .exec();

    if (sessionOrders.length === 0) {
      throw new AppError(
        'Cannot generate bill because there are no non-cancelled orders in this table session.',
        HTTP_STATUS.BAD_REQUEST,
        'NO_BILLABLE_ORDERS'
      );
    }

    let existingOpenBill = await Bill.findOne({
      restaurantId: restObjId,
      tableSessionId: sessionObjId,
      status: 'OPEN',
    }).exec();

    // Check if an already PAID bill covers all current orders
    const existingPaidBills = await Bill.find({
      restaurantId: restObjId,
      tableSessionId: sessionObjId,
      status: 'PAID',
    }).exec();

    const paidOrderIdSet = new Set(
      existingPaidBills.flatMap((b) => b.orderIds.map((id) => id.toString()))
    );
    const unbilledOrders = sessionOrders.filter((o) => !paidOrderIdSet.has(o._id.toString()));

    if (unbilledOrders.length === 0 && existingPaidBills.length > 0) {
      return serializeBill(existingPaidBills[existingPaidBills.length - 1]);
    }

    const ordersToBill = unbilledOrders;
    const lineItems: IBillLineItem[] = [];
    let subtotalMinor = 0;
    let taxAmountMinor = 0;
    let serviceChargeMinor = 0;
    let orderDiscountMinor = 0;

    for (const order of ordersToBill) {
      subtotalMinor += order.subtotalMinor ?? toMinorUnits(order.subtotal);
      taxAmountMinor += order.taxAmountMinor ?? toMinorUnits(order.taxAmount);
      serviceChargeMinor += order.serviceChargeMinor ?? toMinorUnits(order.serviceCharge);
      orderDiscountMinor += order.discountAmountMinor ?? toMinorUnits(order.discountAmount);

      for (const item of order.items) {
        lineItems.push({
          orderId: order._id,
          orderNumber: order.orderNumber,
          itemName: item.itemName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          lineTotal: item.lineTotal,
        });
      }
    }

    const extraDiscountMinor =
      params.discountAmount !== undefined
        ? toMinorUnits(params.discountAmount)
        : existingOpenBill?.discountAmountMinor ?? orderDiscountMinor;
    const clampedDiscountMinor = Math.min(
      subtotalMinor + taxAmountMinor + serviceChargeMinor,
      extraDiscountMinor
    );
    const totalAmountMinor = Math.max(
      0,
      subtotalMinor + taxAmountMinor + serviceChargeMinor - clampedDiscountMinor
    );

    const lastOrder = ordersToBill[ordersToBill.length - 1];
    const orderIds = ordersToBill.map((o) => o._id);
    const orderNumbers = ordersToBill.map((o) => o.orderNumber);

    if (existingOpenBill) {
      if (existingOpenBill.paidAmountMinor > 0 && params.discountAmount !== undefined) {
        throw new AppError(
          'Cannot modify bill discount after partial payment has been recorded.',
          HTTP_STATUS.BAD_REQUEST,
          'BILL_PARTIALLY_PAID'
        );
      }

      existingOpenBill.orderIds = orderIds;
      existingOpenBill.orderNumbers = orderNumbers;
      existingOpenBill.lineItems = lineItems;
      existingOpenBill.subtotalMinor = subtotalMinor;
      existingOpenBill.subtotal = fromMinorUnits(subtotalMinor);
      existingOpenBill.taxRatePercent = lastOrder.taxRatePercent;
      existingOpenBill.taxAmountMinor = taxAmountMinor;
      existingOpenBill.taxAmount = fromMinorUnits(taxAmountMinor);
      existingOpenBill.serviceChargePercent = lastOrder.serviceChargePercent;
      existingOpenBill.serviceChargeMinor = serviceChargeMinor;
      existingOpenBill.serviceCharge = fromMinorUnits(serviceChargeMinor);
      existingOpenBill.discountAmountMinor = clampedDiscountMinor;
      existingOpenBill.discountAmount = fromMinorUnits(clampedDiscountMinor);
      existingOpenBill.totalAmountMinor = totalAmountMinor;
      existingOpenBill.totalAmount = fromMinorUnits(totalAmountMinor);
      if (params.notes !== undefined) existingOpenBill.notes = params.notes;
      await existingOpenBill.save();
    } else {
      const billNumber = await generateAtomicBillNumber(restObjId);
      existingOpenBill = await Bill.create({
        billNumber,
        restaurantId: restObjId,
        tableId: tableSession.tableId,
        tableNumberSnapshot: lastOrder.tableNumberSnapshot,
        tableDisplayNameSnapshot: lastOrder.tableDisplayNameSnapshot,
        tableSessionId: sessionObjId,
        orderIds,
        orderNumbers,
        lineItems,
        subtotalMinor,
        subtotal: fromMinorUnits(subtotalMinor),
        taxRatePercent: lastOrder.taxRatePercent,
        taxAmountMinor,
        taxAmount: fromMinorUnits(taxAmountMinor),
        serviceChargePercent: lastOrder.serviceChargePercent,
        serviceChargeMinor,
        serviceCharge: fromMinorUnits(serviceChargeMinor),
        discountAmountMinor: clampedDiscountMinor,
        discountAmount: fromMinorUnits(clampedDiscountMinor),
        totalAmountMinor,
        totalAmount: fromMinorUnits(totalAmountMinor),
        paidAmountMinor: 0,
        paidAmount: 0,
        refundedAmountMinor: 0,
        refundedAmount: 0,
        currency: lastOrder.currency,
        paymentStatus: 'UNPAID',
        status: 'OPEN',
        notes: params.notes,
        createdBy: params.actorUserId ? new mongoose.Types.ObjectId(params.actorUserId) : undefined,
      });
    }

    await Order.updateMany(
      { _id: { $in: orderIds }, restaurantId: restObjId },
      { $set: { billId: existingOpenBill._id } }
    );

    return serializeBill(existingOpenBill);
  },

  async listBills(params: {
    restaurantId: string;
    paymentStatus?: string;
    status?: 'OPEN' | 'PAID' | 'VOID';
    tableId?: string;
    page: number;
    limit: number;
  }) {
    const restObjId = new mongoose.Types.ObjectId(params.restaurantId);
    const filter: Record<string, unknown> = { restaurantId: restObjId };
    if (params.paymentStatus) filter.paymentStatus = params.paymentStatus;
    if (params.status) filter.status = params.status;
    if (params.tableId) {
      assertValidObjectId(params.tableId, 'tableId');
      filter.tableId = new mongoose.Types.ObjectId(params.tableId);
    }

    const skip = (params.page - 1) * params.limit;
    const [items, total] = await Promise.all([
      Bill.find(filter).sort({ createdAt: -1 }).skip(skip).limit(params.limit).exec(),
      Bill.countDocuments(filter),
    ]);

    return {
      items: items.map(serializeBill),
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },

  async getBillById(restaurantId: string, billId: string) {
    const billObjId = assertValidObjectId(billId, 'billId');
    const restObjId = new mongoose.Types.ObjectId(restaurantId);
    const bill = await Bill.findOne({ _id: billObjId, restaurantId: restObjId }).exec();
    if (!bill) {
      throw new AppError('Bill not found in this restaurant', HTTP_STATUS.NOT_FOUND, 'BILL_NOT_FOUND');
    }
    return serializeBill(bill);
  },

  async getPublicBillByQr(params: { slug: string; qrToken: string }) {
    const { restaurant, table, session } = await resolvePublicQrTableAndSession({
      slug: params.slug,
      qrToken: params.qrToken,
      requireActiveSession: false,
    });

    if (!session) {
      return {
        restaurant: {
          name: restaurant.displayName || restaurant.name,
          slug: restaurant.slug,
        },
        table: {
          tableNumber: table.tableNumber,
          displayName: table.displayName,
        },
        sessionActive: false,
        bill: null,
      };
    }

    const ordersCount = await Order.countDocuments({
      restaurantId: restaurant._id,
      tableSessionId: session._id,
      status: { $ne: 'CANCELLED' },
    });

    const bill =
      ordersCount > 0
        ? await this.generateOrRefreshBillForSession({
            restaurantId: restaurant._id.toString(),
            tableSessionId: session._id.toString(),
          })
        : null;

    return {
      restaurant: {
        name: restaurant.branding?.displayName || restaurant.displayName || restaurant.name,
        slug: restaurant.slug,
        address: restaurant.address,
      },
      table: {
        tableNumber: table.tableNumber,
        displayName: table.displayName,
      },
      sessionActive: true,
      bill,
    };
  },

  async settleBillByCash(params: {
    restaurantId: string;
    billId: string;
    actorUserId: string;
    amount?: number;
    discountAmount?: number;
    notes?: string;
  }) {
    const billObjId = assertValidObjectId(params.billId, 'billId');
    const restObjId = new mongoose.Types.ObjectId(params.restaurantId);

    const updatedBill = await runInTransaction(async (dbSession) => {
      const bill = await Bill.findOne({ _id: billObjId, restaurantId: restObjId }).session(dbSession);
      if (!bill) {
        throw new AppError('Bill not found in this restaurant', HTTP_STATUS.NOT_FOUND, 'BILL_NOT_FOUND');
      }

      if (bill.status === 'VOID') {
        throw new AppError('Cannot settle a voided bill', HTTP_STATUS.BAD_REQUEST, 'BILL_VOIDED');
      }
      if (bill.status === 'PAID' || bill.paymentStatus === 'PAID') {
        throw new AppError('Bill is already paid in full', HTTP_STATUS.CONFLICT, 'BILL_ALREADY_PAID');
      }

      if (params.discountAmount !== undefined) {
        if (bill.paidAmountMinor > 0) {
          throw new AppError(
            'Cannot apply discount after partial payment',
            HTTP_STATUS.BAD_REQUEST,
            'BILL_PARTIALLY_PAID'
          );
        }
        const grossMinor = bill.subtotalMinor + bill.taxAmountMinor + bill.serviceChargeMinor;
        const discountMinor = Math.min(grossMinor, toMinorUnits(params.discountAmount));
        bill.discountAmountMinor = discountMinor;
        bill.discountAmount = fromMinorUnits(discountMinor);
        bill.totalAmountMinor = Math.max(0, grossMinor - discountMinor);
        bill.totalAmount = fromMinorUnits(bill.totalAmountMinor);
      }

      const remainingDueMinor = Math.max(0, bill.totalAmountMinor - bill.paidAmountMinor);
      const paymentMinor =
        params.amount !== undefined ? toMinorUnits(params.amount) : remainingDueMinor;

      if (paymentMinor <= 0) {
        throw new AppError(
          'Settlement amount must be greater than zero',
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_SETTLEMENT_AMOUNT'
        );
      }
      if (paymentMinor > remainingDueMinor) {
        throw new AppError(
          `Settlement amount (${fromMinorUnits(paymentMinor)}) exceeds remaining balance (${fromMinorUnits(remainingDueMinor)}).`,
          HTTP_STATUS.BAD_REQUEST,
          'OVERPAYMENT_NOT_ALLOWED'
        );
      }

      await Payment.create(
        [
          {
            restaurantId: restObjId,
            billId: bill._id,
            tableSessionId: bill.tableSessionId,
            orderIds: bill.orderIds,
            provider: 'CASH',
            amountMinor: paymentMinor,
            amount: fromMinorUnits(paymentMinor),
            refundedAmountMinor: 0,
            refundedAmount: 0,
            currency: bill.currency,
            status: 'PAID',
            idempotencyKey: `cash-${bill._id.toString()}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            recordedBy: new mongoose.Types.ObjectId(params.actorUserId),
            verifiedAt: new Date(),
          },
        ],
        { session: dbSession }
      );

      bill.paidAmountMinor += paymentMinor;
      bill.paidAmount = fromMinorUnits(bill.paidAmountMinor);
      if (params.notes !== undefined) bill.notes = params.notes;

      if (bill.paidAmountMinor >= bill.totalAmountMinor) {
        bill.paymentStatus = 'PAID';
        bill.status = 'PAID';
        bill.settledBy = new mongoose.Types.ObjectId(params.actorUserId);
        bill.settledAt = new Date();
      } else {
        bill.paymentStatus = 'PARTIALLY_PAID';
      }

      await bill.save({ session: dbSession });

      if (bill.paymentStatus === 'PAID') {
        await Order.updateMany(
          { _id: { $in: bill.orderIds }, restaurantId: restObjId },
          { $set: { paymentStatus: 'PAID', billId: bill._id } },
          { session: dbSession }
        );
      }

      return bill;
    });

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restObjId,
      action: 'bill.settled_cash',
      targetType: 'Bill',
      targetId: updatedBill._id,
      metadata: {
        billNumber: updatedBill.billNumber,
        paidAmount: updatedBill.paidAmount,
        totalAmount: updatedBill.totalAmount,
        paymentStatus: updatedBill.paymentStatus,
      },
    });

    const serialized = serializeBill(updatedBill);
    realtimeService.emitToRestaurant(params.restaurantId, SOCKET_EVENTS.PAYMENT_COMPLETED, {
      bill: serialized,
      provider: 'CASH',
    });
    realtimeService.emitToTable(
      params.restaurantId,
      updatedBill.tableId.toString(),
      SOCKET_EVENTS.PAYMENT_COMPLETED,
      { bill: serialized, provider: 'CASH' }
    );

    if (updatedBill.paymentStatus === 'PAID') {
      await notificationsService.create({
        restaurantId: params.restaurantId,
        targetRoles: ['OWNER', 'MANAGER'],
        type: 'PAYMENT_COMPLETED',
        title: `Bill Paid (${updatedBill.billNumber})`,
        message: `Table ${updatedBill.tableNumberSnapshot} settled ${updatedBill.currency} ${updatedBill.totalAmount.toFixed(2)} via Cash.`,
        targetType: 'Bill',
        targetId: updatedBill._id.toString(),
      });
    }

    return serialized;
  },

  async findRestaurantForSlug(slug: string) {
    return Restaurant.findOne({ slug: slug.trim().toLowerCase(), status: 'ACTIVE' }).lean();
  },
};
