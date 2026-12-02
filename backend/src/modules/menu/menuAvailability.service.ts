import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { SOCKET_EVENTS } from '../../constants/socketEvents';
import { IMenuSettings, MenuSettings } from '../../models/menuSettings.model';
import { IDayOperatingHours, IRestaurant, Restaurant, WEEKDAYS } from '../../models/restaurant.model';
import { auditService } from '../../services/audit.service';
import { menuCacheService } from '../../services/menuCache.service';
import { realtimeService } from '../../services/realtime.service';
import { AppError } from '../../utils/AppError';
import { UpdateMenuSettingsInput } from './menu.validation';

export interface AuthoritativeAvailabilityState {
  restaurantStatus: 'OPEN' | 'CLOSED';
  manualStatus: 'OPEN' | 'CLOSED';
  withinOperatingHours: boolean;
  ordersPaused: boolean;
  pauseReason?: string;
  busyMode: boolean;
  dineInEnabled: boolean;
  menuPublished: boolean;
  defaultPreparationTime: number;
  busyModePrepAdjustment: number;
  customPrepAdjustment: number;
  estimatedPreparationTime: number;
  respectOperatingHours: boolean;
  showSoldOutItemsInPublicMenu: boolean;
  canAcceptOrders: boolean;
  timezone: string;
  lastAvailabilityChangedBy?: string;
  lastAvailabilityChangedAt?: Date;
}

function getZonedDayAndMinutes(timezone: string, now = new Date()): {
  weekday: (typeof WEEKDAYS)[number];
  minutes: number;
} {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'long',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(now);
    const weekdayRaw = parts.find((p) => p.type === 'weekday')?.value.toUpperCase() ?? 'MONDAY';
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '12') % 24;
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');

    const matchedWeekday =
      WEEKDAYS.find((day) => day === weekdayRaw) ?? 'MONDAY';

    return {
      weekday: matchedWeekday,
      minutes: hour * 60 + minute,
    };
  } catch {
    const fallbackDays: (typeof WEEKDAYS)[number][] = [
      'SUNDAY',
      'MONDAY',
      'TUESDAY',
      'WEDNESDAY',
      'THURSDAY',
      'FRIDAY',
      'SATURDAY',
    ];
    return {
      weekday: fallbackDays[now.getUTCDay()],
      minutes: now.getUTCHours() * 60 + now.getUTCMinutes(),
    };
  }
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function isWithinConfiguredOperatingHours(
  operatingHours: IDayOperatingHours[] | undefined,
  timezone: string,
  now = new Date()
): boolean {
  if (!operatingHours || operatingHours.length === 0) {
    return true;
  }

  const { weekday, minutes } = getZonedDayAndMinutes(timezone, now);
  const todayConfig = operatingHours.find((entry) => entry.day === weekday);
  if (!todayConfig) {
    return true;
  }
  if (todayConfig.isClosed || todayConfig.intervals.length === 0) {
    return false;
  }

  return todayConfig.intervals.some((interval) => {
    const start = toMinutes(interval.open);
    const end = toMinutes(interval.close);
    return minutes >= start && minutes <= end;
  });
}

export function evaluateAvailabilityState(
  restaurant: Pick<IRestaurant, 'status' | 'operatingHours' | 'operatingTimezone'>,
  settings: IMenuSettings,
  now = new Date()
): AuthoritativeAvailabilityState {
  const timezone = restaurant.operatingTimezone || 'America/New_York';
  const withinOperatingHours = isWithinConfiguredOperatingHours(
    restaurant.operatingHours,
    timezone,
    now
  );

  const effectiveOpen =
    restaurant.status === 'ACTIVE' &&
    settings.restaurantStatus === 'OPEN' &&
    (!settings.respectOperatingHours || withinOperatingHours);

  const restaurantStatus: 'OPEN' | 'CLOSED' = effectiveOpen ? 'OPEN' : 'CLOSED';

  const estimatedPreparationTime = Math.max(
    0,
    settings.defaultPreparationTime +
      (settings.busyMode ? settings.busyModePrepAdjustment : 0) +
      settings.customPrepAdjustment
  );

  const canAcceptOrders =
    restaurantStatus === 'OPEN' &&
    settings.menuPublished &&
    !settings.ordersPaused;

  return {
    restaurantStatus,
    manualStatus: settings.restaurantStatus,
    withinOperatingHours,
    ordersPaused: settings.ordersPaused,
    pauseReason: settings.pauseReason,
    busyMode: settings.busyMode,
    dineInEnabled: settings.dineInEnabled,
    menuPublished: settings.menuPublished,
    defaultPreparationTime: settings.defaultPreparationTime,
    busyModePrepAdjustment: settings.busyModePrepAdjustment,
    customPrepAdjustment: settings.customPrepAdjustment,
    estimatedPreparationTime,
    respectOperatingHours: settings.respectOperatingHours,
    showSoldOutItemsInPublicMenu: settings.showSoldOutItemsInPublicMenu,
    canAcceptOrders,
    timezone,
    lastAvailabilityChangedBy: settings.lastAvailabilityChangedBy?.toString(),
    lastAvailabilityChangedAt: settings.lastAvailabilityChangedAt,
  };
}

export const menuAvailabilityService = {
  async getOrCreateSettings(restaurantId: string): Promise<IMenuSettings> {
    const restObjectId = new mongoose.Types.ObjectId(restaurantId);
    try {
      const settings = await MenuSettings.findOneAndUpdate(
        { restaurantId: restObjectId },
        {
          $setOnInsert: {
            restaurantId: restObjectId,
            restaurantStatus: 'OPEN',
            ordersPaused: false,
            busyMode: false,
            dineInEnabled: true,
            menuPublished: true,
            defaultPreparationTime: 20,
            busyModePrepAdjustment: 10,
            customPrepAdjustment: 0,
            respectOperatingHours: false,
            showSoldOutItemsInPublicMenu: true,
          },
        },
        { upsert: true, new: true }
      );
      if (settings) {
        return settings;
      }
    } catch (err: unknown) {
      const code = (err as { code?: number })?.code;
      if (code !== 11000) {
        throw err;
      }
    }
    const existing = await MenuSettings.findOne({ restaurantId: restObjectId });
    if (!existing) {
      throw new AppError(
        'Failed to initialize menu settings',
        HTTP_STATUS.INTERNAL_SERVER_ERROR,
        'MENU_SETTINGS_INIT_FAILED'
      );
    }
    return existing;
  },

  async getAuthoritativeState(restaurantId: string): Promise<{
    settings: IMenuSettings;
    availability: AuthoritativeAvailabilityState;
    restaurantSlug: string;
  }> {
    const restObjectId = new mongoose.Types.ObjectId(restaurantId);
    const [restaurant, settings] = await Promise.all([
      Restaurant.findById(restObjectId),
      this.getOrCreateSettings(restaurantId),
    ]);

    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    return {
      settings,
      availability: evaluateAvailabilityState(restaurant, settings),
      restaurantSlug: restaurant.slug,
    };
  },

  async updateSettings(params: {
    restaurantId: string;
    actorUserId: string;
    input: UpdateMenuSettingsInput;
  }) {
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const [restaurant, settings] = await Promise.all([
      Restaurant.findById(restObjectId),
      this.getOrCreateSettings(params.restaurantId),
    ]);

    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    const previousPublished = settings.menuPublished;

    if (params.input.restaurantStatus !== undefined) {
      settings.restaurantStatus = params.input.restaurantStatus;
    }
    if (params.input.ordersPaused !== undefined) {
      settings.ordersPaused = params.input.ordersPaused;
    }
    if (params.input.pauseReason !== undefined) {
      settings.pauseReason = params.input.pauseReason;
    }
    if (params.input.busyMode !== undefined) {
      settings.busyMode = params.input.busyMode;
    }
    if (params.input.dineInEnabled !== undefined) {
      settings.dineInEnabled = params.input.dineInEnabled;
    }
    if (params.input.menuPublished !== undefined) {
      settings.menuPublished = params.input.menuPublished;
    }
    if (params.input.defaultPreparationTime !== undefined) {
      settings.defaultPreparationTime = params.input.defaultPreparationTime;
    }
    if (params.input.busyModePrepAdjustment !== undefined) {
      settings.busyModePrepAdjustment = params.input.busyModePrepAdjustment;
    }
    if (params.input.customPrepAdjustment !== undefined) {
      settings.customPrepAdjustment = params.input.customPrepAdjustment;
    }
    if (params.input.respectOperatingHours !== undefined) {
      settings.respectOperatingHours = params.input.respectOperatingHours;
    }
    if (params.input.showSoldOutItemsInPublicMenu !== undefined) {
      settings.showSoldOutItemsInPublicMenu = params.input.showSoldOutItemsInPublicMenu;
    }

    settings.lastAvailabilityChangedBy = new mongoose.Types.ObjectId(params.actorUserId);
    settings.lastAvailabilityChangedAt = new Date();
    await settings.save();

    menuCacheService.invalidateRestaurant(params.restaurantId);

    const availability = evaluateAvailabilityState(restaurant, settings);

    if (params.input.menuPublished !== undefined && previousPublished !== settings.menuPublished) {
      await auditService.record({
        actorUserId: params.actorUserId,
        restaurantId: params.restaurantId,
        action: settings.menuPublished ? 'menu.published' : 'menu.unpublished',
        targetType: 'MenuSettings',
        targetId: settings._id,
      });
    } else {
      await auditService.record({
        actorUserId: params.actorUserId,
        restaurantId: params.restaurantId,
        action: 'menu.settings_updated',
        targetType: 'MenuSettings',
        targetId: settings._id,
        metadata: {
          restaurantStatus: availability.restaurantStatus,
          ordersPaused: availability.ordersPaused,
          busyMode: availability.busyMode,
          dineInEnabled: availability.dineInEnabled,
          menuPublished: availability.menuPublished,
        },
      });
    }

    realtimeService.emitToRestaurant(
      params.restaurantId,
      SOCKET_EVENTS.RESTAURANT_AVAILABILITY_CHANGED,
      { availability }
    );
    realtimeService.emitToPublicMenu(
      restaurant.slug,
      SOCKET_EVENTS.RESTAURANT_AVAILABILITY_CHANGED,
      { availability: toPublicAvailability(availability) }
    );

    return { settings, availability };
  },

  async setRestaurantStatus(params: {
    restaurantId: string;
    actorUserId: string;
    restaurantStatus: 'OPEN' | 'CLOSED';
  }) {
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const [restaurant, settings] = await Promise.all([
      Restaurant.findById(restObjectId),
      this.getOrCreateSettings(params.restaurantId),
    ]);
    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    settings.restaurantStatus = params.restaurantStatus;
    settings.lastAvailabilityChangedBy = new mongoose.Types.ObjectId(params.actorUserId);
    settings.lastAvailabilityChangedAt = new Date();
    await settings.save();

    menuCacheService.invalidateRestaurant(params.restaurantId);
    const availability = evaluateAvailabilityState(restaurant, settings);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action:
        params.restaurantStatus === 'OPEN'
          ? 'restaurant.availability_opened'
          : 'restaurant.availability_closed',
      targetType: 'MenuSettings',
      targetId: settings._id,
      metadata: { restaurantStatus: params.restaurantStatus },
    });

    realtimeService.emitToRestaurant(
      params.restaurantId,
      SOCKET_EVENTS.RESTAURANT_AVAILABILITY_CHANGED,
      { availability }
    );
    realtimeService.emitToPublicMenu(
      restaurant.slug,
      SOCKET_EVENTS.RESTAURANT_AVAILABILITY_CHANGED,
      { availability: toPublicAvailability(availability) }
    );

    return availability;
  },

  async setPauseOrders(params: {
    restaurantId: string;
    actorUserId: string;
    ordersPaused: boolean;
    pauseReason?: string;
  }) {
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const [restaurant, settings] = await Promise.all([
      Restaurant.findById(restObjectId),
      this.getOrCreateSettings(params.restaurantId),
    ]);
    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    settings.ordersPaused = params.ordersPaused;
    settings.pauseReason = params.ordersPaused ? params.pauseReason : undefined;
    settings.lastAvailabilityChangedBy = new mongoose.Types.ObjectId(params.actorUserId);
    settings.lastAvailabilityChangedAt = new Date();
    await settings.save();

    menuCacheService.invalidateRestaurant(params.restaurantId);
    const availability = evaluateAvailabilityState(restaurant, settings);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: params.ordersPaused ? 'restaurant.orders_paused' : 'restaurant.orders_resumed',
      targetType: 'MenuSettings',
      targetId: settings._id,
      metadata: { ordersPaused: params.ordersPaused },
    });

    realtimeService.emitToRestaurant(
      params.restaurantId,
      SOCKET_EVENTS.RESTAURANT_ORDERS_PAUSED,
      { availability }
    );
    realtimeService.emitToPublicMenu(
      restaurant.slug,
      SOCKET_EVENTS.RESTAURANT_ORDERS_PAUSED,
      { availability: toPublicAvailability(availability) }
    );

    return availability;
  },

  async setBusyMode(params: {
    restaurantId: string;
    actorUserId: string;
    busyMode: boolean;
    busyModePrepAdjustment?: number;
  }) {
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const [restaurant, settings] = await Promise.all([
      Restaurant.findById(restObjectId),
      this.getOrCreateSettings(params.restaurantId),
    ]);
    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    settings.busyMode = params.busyMode;
    if (params.busyModePrepAdjustment !== undefined) {
      settings.busyModePrepAdjustment = params.busyModePrepAdjustment;
    }
    settings.lastAvailabilityChangedBy = new mongoose.Types.ObjectId(params.actorUserId);
    settings.lastAvailabilityChangedAt = new Date();
    await settings.save();

    menuCacheService.invalidateRestaurant(params.restaurantId);
    const availability = evaluateAvailabilityState(restaurant, settings);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: params.busyMode ? 'restaurant.busy_mode_activated' : 'restaurant.busy_mode_deactivated',
      targetType: 'MenuSettings',
      targetId: settings._id,
      metadata: {
        busyMode: params.busyMode,
        estimatedPreparationTime: availability.estimatedPreparationTime,
      },
    });

    realtimeService.emitToRestaurant(
      params.restaurantId,
      SOCKET_EVENTS.RESTAURANT_BUSY_MODE_CHANGED,
      { availability }
    );
    realtimeService.emitToPublicMenu(
      restaurant.slug,
      SOCKET_EVENTS.RESTAURANT_BUSY_MODE_CHANGED,
      { availability: toPublicAvailability(availability) }
    );

    return availability;
  },

  async setDineInEnabled(params: {
    restaurantId: string;
    actorUserId: string;
    dineInEnabled: boolean;
  }) {
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const [restaurant, settings] = await Promise.all([
      Restaurant.findById(restObjectId),
      this.getOrCreateSettings(params.restaurantId),
    ]);
    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    settings.dineInEnabled = params.dineInEnabled;
    settings.lastAvailabilityChangedBy = new mongoose.Types.ObjectId(params.actorUserId);
    settings.lastAvailabilityChangedAt = new Date();
    await settings.save();

    menuCacheService.invalidateRestaurant(params.restaurantId);
    const availability = evaluateAvailabilityState(restaurant, settings);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: params.dineInEnabled ? 'restaurant.dine_in_enabled' : 'restaurant.dine_in_disabled',
      targetType: 'MenuSettings',
      targetId: settings._id,
      metadata: { dineInEnabled: params.dineInEnabled },
    });

    realtimeService.emitToRestaurant(
      params.restaurantId,
      SOCKET_EVENTS.RESTAURANT_DINE_IN_CHANGED,
      { availability }
    );
    realtimeService.emitToPublicMenu(
      restaurant.slug,
      SOCKET_EVENTS.RESTAURANT_DINE_IN_CHANGED,
      { availability: toPublicAvailability(availability) }
    );

    return availability;
  },
};

export function toPublicAvailability(state: AuthoritativeAvailabilityState) {
  return {
    restaurantStatus: state.restaurantStatus,
    ordersPaused: state.ordersPaused,
    pauseReason: state.ordersPaused ? state.pauseReason : undefined,
    busyMode: state.busyMode,
    dineInEnabled: state.dineInEnabled,
    menuPublished: state.menuPublished,
    estimatedPreparationTime: state.estimatedPreparationTime,
    canAcceptOrders: state.canAcceptOrders,
  };
}
