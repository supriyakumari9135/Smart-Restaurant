'use client';

import { useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { io, Socket } from 'socket.io-client';
import { API_BASE_URL } from '@/lib/api-client';
import { CustomerOrderSummary } from '@/types/phase5';

function getSocketOrigin(): string {
  try {
    return new URL(API_BASE_URL).origin;
  } catch {
    return 'https://www.restroonly.co.in';
  }
}

export function useOrderTrackingSocket(restaurantSlug: string, orderAccessToken: string) {
  const queryClient = useQueryClient();
  const [realtimeConnected, setRealtimeConnected] = React.useState(false);

  React.useEffect(() => {
    if (!restaurantSlug || !orderAccessToken) {
      return;
    }

    const socket: Socket = io(getSocketOrigin(), {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 6,
    });

    const syncOrder = (payload?: { order?: CustomerOrderSummary }) => {
      if (payload?.order) {
        queryClient.setQueryData(
          ['customer-order-tracking', restaurantSlug, orderAccessToken],
          payload.order
        );
      } else {
        void queryClient.invalidateQueries({
          queryKey: ['customer-order-tracking', restaurantSlug, orderAccessToken],
        });
      }
    };

    socket.on('connect', () => {
      socket.emit(
        'room:join',
        `public:order:${restaurantSlug}:${orderAccessToken}`,
        (ack: { ok?: boolean }) => {
          setRealtimeConnected(Boolean(ack?.ok));
        }
      );
      void queryClient.invalidateQueries({
        queryKey: ['customer-order-tracking', restaurantSlug, orderAccessToken],
      });
    });

    socket.on('disconnect', () => {
      setRealtimeConnected(false);
    });

    socket.on('customer:order-created', syncOrder);
    socket.on('customer:order-status-updated', syncOrder);

    return () => {
      setRealtimeConnected(false);
      socket.disconnect();
    };
  }, [orderAccessToken, queryClient, restaurantSlug]);

  return { realtimeConnected };
}
