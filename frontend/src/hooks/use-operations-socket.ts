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

const OPERATIONS_EVENTS = [
  'order:new',
  'order.created',
  'order.status-updated',
  'order.accepted',
  'order.preparing',
  'order.ready',
  'order.served',
  'order.cancelled',
  'service-request.created',
  'service-request.accepted',
  'service-request.completed',
  'service-request.updated',
  'table:status-changed',
  'table.session-closed',
  'payment.completed',
  'payment.failed',
  'notification.created',
] as const;

export function useOperationsSocket(options?: {
  onNewAlert?: (event: string) => void;
}) {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((state) => state.accessToken);
  const [connected, setConnected] = React.useState(false);

  const onAlertRef = React.useRef(options?.onNewAlert);
  React.useEffect(() => {
    onAlertRef.current = options?.onNewAlert;
  }, [options?.onNewAlert]);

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

    const invalidateOperationalQueries = (eventName: string) => {
      if (
        eventName === 'service-request.created' ||
        eventName === 'order.ready' ||
        eventName === 'order:new'
      ) {
        onAlertRef.current?.(eventName);
      }

      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['owner-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['kitchen-queue'] }),
        queryClient.invalidateQueries({ queryKey: ['serving-queue'] }),
        queryClient.invalidateQueries({ queryKey: ['service-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['staff-tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['owner-bills'] }),
        queryClient.invalidateQueries({ queryKey: ['owner-payments'] }),
        queryClient.invalidateQueries({ queryKey: ['analytics-overview'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['tables'] }),
        queryClient.invalidateQueries({ queryKey: ['table-sessions'] }),
      ]);
    };

    let hasConnectedOnce = false;
    const handleConnect = () => {
      setConnected(true);
      if (hasConnectedOnce) {
        void invalidateOperationalQueries('reconnect');
      }
      hasConnectedOnce = true;
    };

    const handleDisconnect = () => {
      setConnected(false);
    };

    const handlers = OPERATIONS_EVENTS.map((eventName) => {
      const handler = () => {
        void invalidateOperationalQueries(eventName);
      };
      socket.on(eventName, handler);
      return { eventName, handler };
    });

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      for (const { eventName, handler } of handlers) {
        socket.off(eventName, handler);
      }
      setConnected(false);
      socket.disconnect();
    };
  }, [accessToken, queryClient]);

  return { connected };
}
