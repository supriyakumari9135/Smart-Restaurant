import * as React from 'react';
import { CustomerLayout } from '@/components/layouts/customer-layout';

export default function CustomerRouteGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <CustomerLayout>{children}</CustomerLayout>;
}
