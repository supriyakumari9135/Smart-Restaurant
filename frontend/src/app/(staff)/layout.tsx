import * as React from 'react';
import { WaiterLayout } from '@/components/layouts/waiter-layout';

export default function StaffRouteGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <WaiterLayout>{children}</WaiterLayout>;
}
