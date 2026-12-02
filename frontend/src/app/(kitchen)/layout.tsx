import * as React from 'react';
import { KitchenLayout } from '@/components/layouts/kitchen-layout';

export default function KitchenRouteGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <KitchenLayout>{children}</KitchenLayout>;
}
