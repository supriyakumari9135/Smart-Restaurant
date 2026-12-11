'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Bell, BellRing, ExternalLink, Volume2, X } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import * as React from 'react';
import { io, Socket } from 'socket.io-client';
import { Button } from '@/components/ui/button';
import { PERMISSIONS } from '@/constants/permissions';
import { USER_ROLES } from '@/constants/roles';
import { APP_ROUTES } from '@/constants/routes';
import { useOrderNotificationSound } from '@/hooks/use-order-notification-sound';
import { API_BASE_URL } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import {
  NewOrderNotificationPayload,
  useOrderNotificationStore,
} from '@/stores/order-notification-store';

function getSocketOrigin(): string {
  try {
    return new URL(API_BASE_URL).origin;
  } catch {
    return 'https://www.restroonly.co.in';
  }
}

function formatOrderCurrency(amount: number, currency = 'INR'): string {
  if (currency === 'INR') {
    return `₹${amount.toLocaleString('en-IN')}`;
  }
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `₹${amount}`;
  }
}

function isWorkspaceRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  if (
    pathname.startsWith('/login') ||
    pathname.startsWith('/register') ||
    pathname.startsWith('/forgot-password') ||
    pathname.startsWith('/reset-password') ||
    pathname.startsWith('/verify-email') ||
    pathname.startsWith('/accept-invitation') ||
    pathname.startsWith('/onboarding') ||
    pathname.startsWith('/select-restaurant') ||
    pathname.startsWith('/super-admin') ||
    pathname.startsWith('/r/') ||
    pathname.startsWith('/qr/')
  ) {
    return false;
  }
  return (
    pathname.startsWith('/owner') ||
    pathname.startsWith('/kitchen') ||
    pathname.startsWith('/staff') ||
    pathname.startsWith('/dashboard')
  );
}

export function OrderRealtimeAlerts() {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const {
    isAuthenticated,
    isBootstrapping,
    accessToken,
    user,
    activeMembership,
    role,
    hasPermission,
  } = useAuth();

  const {
    enabled,
    audioActivated,
    autoplayBlocked,
    promptDismissed,
    playNotificationSound,
    unlockAudio,
  } = useOrderNotificationSound();

  const toasts = useOrderNotificationStore((s) => s.toasts);
  const pushOrderToast = useOrderNotificationStore((s) => s.pushOrderToast);
  const dismissToast = useOrderNotificationStore((s) => s.dismissToast);
  const dismissPrompt = useOrderNotificationStore((s) => s.dismissPrompt);
  const setSocketConnected = useOrderNotificationStore((s) => s.setSocketConnected);
  const clearTransientAlerts = useOrderNotificationStore((s) => s.clearTransientAlerts);
  const clearExpiredHighlights = useOrderNotificationStore((s) => s.clearExpiredHighlights);

  const seenKeysRef = React.useRef<Set<string>>(new Set());
  const playSoundRef = React.useRef(playNotificationSound);

  React.useEffect(() => {
    playSoundRef.current = playNotificationSound;
  }, [playNotificationSound]);

  const activeRestaurantId = activeMembership?.restaurantId ?? null;
  const isAuthorizedForOrders = Boolean(
    isAuthenticated &&
      !isBootstrapping &&
      accessToken &&
      user &&
      !user.isSuperAdmin &&
      activeRestaurantId &&
      (hasPermission(PERMISSIONS.ORDERS_READ) || hasPermission(PERMISSIONS.KITCHEN_READ))
  );

  // Periodically clear expired KDS highlight timestamps and auto-dismiss old toasts (12s)
  React.useEffect(() => {
    const timer = window.setInterval(() => {
      clearExpiredHighlights();
      const now = Date.now();
      const currentToasts = useOrderNotificationStore.getState().toasts;
      for (const toast of currentToasts) {
        if (now - toast.receivedAtMs >= 12000) {
          dismissToast(toast.eventId);
        }
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [clearExpiredHighlights, dismissToast]);

  React.useEffect(() => {
    seenKeysRef.current.clear();

    if (!isAuthorizedForOrders || !accessToken || !activeRestaurantId) {
      clearTransientAlerts();
      return;
    }

    const socket: Socket = io(getSocketOrigin(), {
      auth: { token: accessToken },
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 12,
    });

    let hasConnectedOnce = false;

    const refreshOrderQueries = () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['owner-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['kitchen-queue'] }),
        queryClient.invalidateQueries({ queryKey: ['serving-queue'] }),
        queryClient.invalidateQueries({ queryKey: ['analytics-overview'] }),
        queryClient.invalidateQueries({ queryKey: ['tables'] }),
        queryClient.invalidateQueries({ queryKey: ['owner-tables'] }),
        queryClient.invalidateQueries({ queryKey: ['table-sessions'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      ]);
    };

    const handleConnect = () => {
      setSocketConnected(true);
      socket.emit('room:join', { room: `restaurant:${activeRestaurantId}:orders` });
      if (hasConnectedOnce) {
        // Sync missed orders via API on reconnect without replaying sound alerts
        refreshOrderQueries();
      }
      hasConnectedOnce = true;
    };

    const handleDisconnect = () => {
      setSocketConnected(false);
    };

    const handleNewOrder = (payload: NewOrderNotificationPayload) => {
      if (!payload || payload.restaurantId !== activeRestaurantId) {
        return;
      }

      const eventKey = payload.eventId ? `event:${payload.eventId}` : '';
      const orderKey = payload.orderId ? `order:${payload.orderId}` : '';
      if (
        (eventKey && seenKeysRef.current.has(eventKey)) ||
        (orderKey && seenKeysRef.current.has(orderKey))
      ) {
        return;
      }

      if (seenKeysRef.current.size > 300) {
        seenKeysRef.current.clear();
      }
      if (eventKey) seenKeysRef.current.add(eventKey);
      if (orderKey) seenKeysRef.current.add(orderKey);

      pushOrderToast(payload);
      refreshOrderQueries();
      void playSoundRef.current();
    };

    const handleLegacyOrderCreated = (raw: {
      restaurantId?: string;
      order?: {
        id?: string;
        _id?: string;
        orderNumber?: string;
        restaurantId?: string;
        tableId?: string;
        tableNumber?: string;
        tableDisplayName?: string;
        table?: { tableNumber?: string; displayName?: string };
        totalAmount?: number;
        currency?: string;
        items?: { quantity?: number }[];
        createdAt?: string;
        status?: string;
      };
    }) => {
      const ord = raw?.order;
      const resolvedRestaurantId = raw?.restaurantId || ord?.restaurantId;
      const resolvedOrderId = ord?.id || ord?._id || ord?.orderNumber;
      if (!ord || !resolvedOrderId || resolvedRestaurantId !== activeRestaurantId) {
        return;
      }
      const tableNum = ord.tableNumber || ord.table?.tableNumber || '';
      const tableName =
        ord.tableDisplayName ||
        ord.table?.displayName ||
        (tableNum ? `Table ${tableNum}` : 'Table');
      const itemCount = Array.isArray(ord.items)
        ? ord.items.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0)
        : 1;

      handleNewOrder({
        eventId: `order-created:${resolvedOrderId}`,
        orderId: resolvedOrderId,
        orderNumber: ord.orderNumber || resolvedOrderId,
        restaurantId: resolvedRestaurantId,
        tableId: ord.tableId,
        tableNumber: tableNum,
        tableName,
        totalAmount: Number(ord.totalAmount ?? 0),
        currency: ord.currency || 'INR',
        itemCount,
        createdAt: ord.createdAt || new Date().toISOString(),
        status: ord.status || 'RECEIVED',
      });
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('new-order', handleNewOrder);
    socket.on('order.created', handleLegacyOrderCreated);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('new-order', handleNewOrder);
      socket.off('order.created', handleLegacyOrderCreated);
      setSocketConnected(false);
      socket.disconnect();
    };
  }, [
    isAuthorizedForOrders,
    accessToken,
    activeRestaurantId,
    queryClient,
    pushOrderToast,
    setSocketConnected,
    clearTransientAlerts,
  ]);

  if (!isAuthorizedForOrders || !isWorkspaceRoute(pathname)) {
    return null;
  }

  const showEnablePrompt =
    enabled && ((!audioActivated && !promptDismissed) || autoplayBlocked);

  const resolveViewOrderHref = (): string => {
    if (role === USER_ROLES.KITCHEN) {
      return APP_ROUTES.KITCHEN_DASHBOARD;
    }
    if (role === USER_ROLES.WAITER) {
      return APP_ROUTES.STAFF_DASHBOARD;
    }
    return APP_ROUTES.OWNER_ORDERS;
  };

  return (
    <>
      {/* One-Time Sound Activation Prompt */}
      {showEnablePrompt && (
        <div
          role="region"
          aria-label="Enable Order Notifications"
          className="fixed bottom-20 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm animate-in fade-in slide-in-from-bottom-3 rounded-2xl border border-orange-200 bg-white p-4 shadow-[0_18px_40px_-12px_rgba(15,23,42,0.2)] sm:bottom-5"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[#F97316]">
              <Volume2 className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[#111827]">Enable Order Notifications</p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Turn on soft chime alerts so your team hears incoming orders immediately.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="orange"
                  onClick={() => void unlockAudio()}
                >
                  <BellRing className="h-3.5 w-3.5" />
                  Enable Sound
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={dismissPrompt}
                >
                  Later
                </Button>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissPrompt}
              aria-label="Dismiss sound activation prompt"
              className="rounded-lg p-1 text-[#94A3B8] hover:bg-[#F8FAFC] hover:text-[#475569]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Real-Time New Order Visual Toast Stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed right-4 top-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5"
        >
          {toasts.map((toast) => (
            <div
              key={toast.eventId || toast.orderId}
              role="status"
              className="overflow-hidden rounded-2xl border border-orange-200 border-l-4 border-l-[#F97316] bg-white p-4 shadow-[0_20px_45px_-12px_rgba(15,23,42,0.22)] transition-all duration-300 animate-in fade-in slide-in-from-right-4"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[#F97316]">
                  <Bell className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#EA580C]">
                      NEW ORDER RECEIVED!
                    </p>
                    <button
                      type="button"
                      onClick={() => dismissToast(toast.eventId)}
                      aria-label="Dismiss notification"
                      className="rounded-md p-0.5 text-[#94A3B8] hover:bg-[#F8FAFC] hover:text-[#475569]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <p className="mt-1 text-sm font-extrabold text-[#111827]">
                    Order #{toast.orderNumber}
                  </p>
                  <p className="text-xs font-medium text-[#475569]">
                    Table: <span className="font-semibold text-[#111827]">{toast.tableName}</span>
                  </p>
                  <p className="mt-1 text-xs font-bold text-[#111827]">
                    {toast.itemCount} {toast.itemCount === 1 ? 'Item' : 'Items'} |{' '}
                    <span className="text-[#EA580C]">
                      {formatOrderCurrency(toast.totalAmount, toast.currency)}
                    </span>
                  </p>

                  <div className="mt-3 flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="orange"
                      onClick={() => {
                        dismissToast(toast.eventId);
                        router.push(resolveViewOrderHref());
                      }}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      View Order
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => dismissToast(toast.eventId)}
                    >
                      Dismiss
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
