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

const MENU_REALTIME_EVENTS = [
  'menu:category_created',
  'menu:category_updated',
  'menu:category_deleted',
  'menu:item_created',
  'menu:item_updated',
  'menu:item_deleted',
  'menu:item_availability_changed',
  'menu:item_published',
  'restaurant:availability_changed',
  'restaurant:orders_paused',
  'restaurant:busy_mode_changed',
  'restaurant:dine_in_changed',
] as const;

export function useMenuRealtimeSync(options?: { publicSlug?: string }) {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((state) => state.accessToken);
  const publicSlug = options?.publicSlug;

  React.useEffect(() => {
    if (!accessToken && !publicSlug) {
      return;
    }

    const socket: Socket = io(getSocketOrigin(), {
      auth: accessToken ? { token: accessToken } : undefined,
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
    });

    const invalidateMenuQueries = () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['menu-categories'] }),
        queryClient.invalidateQueries({ queryKey: ['menu-items'] }),
        queryClient.invalidateQueries({ queryKey: ['menu-addon-groups'] }),
        queryClient.invalidateQueries({ queryKey: ['menu-settings'] }),
        queryClient.invalidateQueries({ queryKey: ['menu-preview'] }),
        ...(publicSlug
          ? [queryClient.invalidateQueries({ queryKey: ['public-menu', publicSlug] })]
          : []),
      ]);
    };

    socket.on('connect', () => {
      if (publicSlug) {
        socket.emit('room:join', `public:menu:${publicSlug}`);
      }
      invalidateMenuQueries();
    });

    for (const eventName of MENU_REALTIME_EVENTS) {
      socket.on(eventName, invalidateMenuQueries);
    }

    return () => {
      socket.disconnect();
    };
  }, [accessToken, publicSlug, queryClient]);
}
