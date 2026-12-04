'use client';

import { useQuery } from '@tanstack/react-query';
import { useParams, useSearchParams } from 'next/navigation';
import * as React from 'react';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { OrderTrackingView } from '@/features/customer-order/components/order-tracking-view';
import { useOrderTrackingSocket } from '@/hooks/use-order-tracking-socket';
import { extractApiErrorMessage } from '@/lib/api-client';
import { customerOrderService } from '@/services/customer-order.service';

function OrderTrackingInner() {
  const params = useParams<{ restaurantSlug: string; orderAccessToken: string }>();
  const searchParams = useSearchParams();
  const restaurantSlug = decodeURIComponent(params?.restaurantSlug ?? '');
  const orderAccessToken = decodeURIComponent(params?.orderAccessToken ?? '');
  const justPlaced = searchParams?.get('placed') === '1';
  const tableQr = searchParams?.get('tableQr');

  const { realtimeConnected } = useOrderTrackingSocket(restaurantSlug, orderAccessToken);

  const orderQuery = useQuery({
    queryKey: ['customer-order-tracking', restaurantSlug, orderAccessToken],
    queryFn: () => customerOrderService.getOrderTracking(restaurantSlug, orderAccessToken),
    enabled: Boolean(restaurantSlug && orderAccessToken),
    // Safe polling fallback when Socket.IO is temporarily disconnected
    refetchInterval: realtimeConnected ? false : 15000,
    retry: false,
  });

  if (orderQuery.isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="w-full max-w-md">
          <LoadingState label="Loading your order status..." />
        </div>
      </main>
    );
  }

  if (orderQuery.isError || !orderQuery.data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="w-full max-w-md">
          <ErrorState
            title="Order Tracking Unavailable"
            message={
              extractApiErrorMessage(orderQuery.error) ||
              'This tracking link is invalid or expired.'
            }
            onRetry={() => void orderQuery.refetch()}
          />
        </div>
      </main>
    );
  }

  const tableMenuHref = tableQr
    ? `/r/${encodeURIComponent(restaurantSlug)}/table/${encodeURIComponent(tableQr)}`
    : null;

  return (
    <main className="min-h-screen bg-[#F8FAFC] px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-2xl">
        <OrderTrackingView
          order={orderQuery.data}
          restaurantSlug={restaurantSlug}
          orderAccessToken={orderAccessToken}
          justPlaced={justPlaced}
          realtimeConnected={realtimeConnected}
          tableMenuHref={tableMenuHref}
          isRefreshing={orderQuery.isFetching}
          onManualRefresh={() => void orderQuery.refetch()}
        />
      </div>
    </main>
  );
}

export default function CustomerOrderTrackingPage() {
  return (
    <React.Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
          <div className="w-full max-w-md">
            <LoadingState label="Loading your order tracking page..." />
          </div>
        </main>
      }
    >
      <OrderTrackingInner />
    </React.Suspense>
  );
}
