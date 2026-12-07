'use client';

import { useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { io, Socket } from 'socket.io-client';
import { API_BASE_URL } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

function getSocketOrigin(): string {
  try {
    return new URL(API_BASE_URL).origin;
  } catch {
    return 'https://www.restroonly.co.in';
  }
}

const KITCHEN_EVENTS = [
  'order:new',
  'order.created',
  'order.status-updated',
  'order.accepted',
  'order.preparing',
  'order.ready',
  'order.served',
  'order.cancelled',
] as const;

export function useKitchenSocket(onNewOrder?: () => void) {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((state) => state.accessToken);
  const [connected, setConnected] = React.useState(false);

  const onNewOrderRef = React.useRef(onNewOrder);
  React.useEffect(() => {
    onNewOrderRef.current = onNewOrder;
  }, [onNewOrder]);

  React.useEffect(() => {
    if (!accessToken) {
      return;
    }

    const socket: Socket = io(getSocketOrigin(), {
      auth: { token: accessToken },
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 8,
    });

    const refreshQueue = (eventName: string) => {
      if (eventName === 'order:new' || eventName === 'order.created') {
        onNewOrderRef.current?.();
      }
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['kitchen-queue'] }),
        queryClient.invalidateQueries({ queryKey: ['owner-orders'] }),
      ]);
    };

    socket.on('connect', () => {
      setConnected(true);
      void queryClient.invalidateQueries({ queryKey: ['kitchen-queue'] });
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    for (const eventName of KITCHEN_EVENTS) {
      socket.on(eventName, () => refreshQueue(eventName));
    }

    return () => {
      setConnected(false);
      socket.disconnect();
    };
  }, [accessToken, queryClient]);

  return { connected };
}
