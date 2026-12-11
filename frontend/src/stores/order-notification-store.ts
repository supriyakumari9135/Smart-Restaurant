'use client';

import { create } from 'zustand';

const ORDER_SOUND_PREFS_KEY = 'restroonly_order_sound_prefs_v1';

export interface OrderSoundPreferences {
  enabled: boolean;
  volume: number;
  audioActivated: boolean;
  promptDismissed: boolean;
}

export interface NewOrderNotificationPayload {
  eventId: string;
  orderId: string;
  orderNumber: string;
  restaurantId: string;
  tableId?: string;
  tableNumber?: string;
  tableName: string;
  totalAmount: number;
  currency?: string;
  itemCount: number;
  createdAt: string;
  status: string;
}

export interface NewOrderToastItem extends NewOrderNotificationPayload {
  receivedAtMs: number;
}

const DEFAULT_PREFS: OrderSoundPreferences = {
  enabled: true,
  volume: 75,
  audioActivated: false,
  promptDismissed: false,
};

function readSoundPreferences(): OrderSoundPreferences {
  if (typeof window === 'undefined') {
    return DEFAULT_PREFS;
  }
  try {
    const raw = window.localStorage.getItem(ORDER_SOUND_PREFS_KEY);
    if (!raw) {
      return DEFAULT_PREFS;
    }
    const parsed = JSON.parse(raw) as Partial<OrderSoundPreferences>;
    const rawVolume = Number(parsed.volume);
    const volume = Number.isFinite(rawVolume) ? Math.min(100, Math.max(0, Math.round(rawVolume))) : 75;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      volume,
      audioActivated: Boolean(parsed.audioActivated),
      promptDismissed: Boolean(parsed.promptDismissed),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function writeSoundPreferences(prefs: OrderSoundPreferences): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(ORDER_SOUND_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore private-mode / quota errors
  }
}

interface OrderNotificationState extends OrderSoundPreferences {
  prefsHydrated: boolean;
  socketConnected: boolean;
  autoplayBlocked: boolean;
  toasts: NewOrderToastItem[];
  highlightedOrderIds: Record<string, number>;

  hydratePreferences: () => void;
  setEnabled: (enabled: boolean) => void;
  setVolume: (volume: number) => void;
  savePreferences: (prefs: { enabled: boolean; volume: number }) => void;
  markAudioActivated: () => void;
  dismissPrompt: () => void;
  setAutoplayBlocked: (blocked: boolean) => void;
  setSocketConnected: (connected: boolean) => void;
  pushOrderToast: (payload: NewOrderNotificationPayload) => void;
  dismissToast: (eventIdOrOrderId: string) => void;
  clearTransientAlerts: () => void;
  clearExpiredHighlights: () => void;
}

export const useOrderNotificationStore = create<OrderNotificationState>((set, get) => ({
  ...DEFAULT_PREFS,
  prefsHydrated: false,
  socketConnected: false,
  autoplayBlocked: false,
  toasts: [],
  highlightedOrderIds: {},

  hydratePreferences: () => {
    const loaded = readSoundPreferences();
    set({
      ...loaded,
      prefsHydrated: true,
    });
  },

  setEnabled: (enabled) => {
    const state = get();
    const next: OrderSoundPreferences = {
      enabled,
      volume: state.volume,
      audioActivated: state.audioActivated,
      promptDismissed: state.promptDismissed,
    };
    writeSoundPreferences(next);
    set({ enabled });
  },

  setVolume: (volume) => {
    const clamped = Math.min(100, Math.max(0, Math.round(volume)));
    const state = get();
    const next: OrderSoundPreferences = {
      enabled: state.enabled,
      volume: clamped,
      audioActivated: state.audioActivated,
      promptDismissed: state.promptDismissed,
    };
    writeSoundPreferences(next);
    set({ volume: clamped });
  },

  savePreferences: ({ enabled, volume }) => {
    const clamped = Math.min(100, Math.max(0, Math.round(volume)));
    const state = get();
    const next: OrderSoundPreferences = {
      enabled,
      volume: clamped,
      audioActivated: state.audioActivated,
      promptDismissed: state.promptDismissed,
    };
    writeSoundPreferences(next);
    set({ enabled, volume: clamped });
  },

  markAudioActivated: () => {
    const state = get();
    const next: OrderSoundPreferences = {
      enabled: state.enabled,
      volume: state.volume,
      audioActivated: true,
      promptDismissed: true,
    };
    writeSoundPreferences(next);
    set({
      audioActivated: true,
      promptDismissed: true,
      autoplayBlocked: false,
    });
  },

  dismissPrompt: () => {
    const state = get();
    const next: OrderSoundPreferences = {
      enabled: state.enabled,
      volume: state.volume,
      audioActivated: state.audioActivated,
      promptDismissed: true,
    };
    writeSoundPreferences(next);
    set({ promptDismissed: true });
  },

  setAutoplayBlocked: (autoplayBlocked) => set({ autoplayBlocked }),

  setSocketConnected: (socketConnected) => set({ socketConnected }),

  pushOrderToast: (payload) =>
    set((state) => {
      const exists = state.toasts.some(
        (t) => t.eventId === payload.eventId || t.orderId === payload.orderId
      );
      if (exists) {
        return state;
      }
      const nextToast: NewOrderToastItem = {
        ...payload,
        receivedAtMs: Date.now(),
      };
      const highlightUntil = Date.now() + 12000;
      return {
        toasts: [nextToast, ...state.toasts].slice(0, 3),
        highlightedOrderIds: {
          ...state.highlightedOrderIds,
          [payload.orderId]: highlightUntil,
        },
      };
    }),

  dismissToast: (eventIdOrOrderId) =>
    set((state) => ({
      toasts: state.toasts.filter(
        (t) => t.eventId !== eventIdOrOrderId && t.orderId !== eventIdOrOrderId
      ),
    })),

  clearTransientAlerts: () =>
    set({
      socketConnected: false,
      toasts: [],
      highlightedOrderIds: {},
    }),

  clearExpiredHighlights: () =>
    set((state) => {
      const now = Date.now();
      const next: Record<string, number> = {};
      let changed = false;
      for (const [orderId, expiresAt] of Object.entries(state.highlightedOrderIds)) {
        if (expiresAt > now) {
          next[orderId] = expiresAt;
        } else {
          changed = true;
        }
      }
      return changed ? { highlightedOrderIds: next } : state;
    }),
}));
