import * as React from 'react';
import { SuperAdminLayout } from '@/components/layouts/super-admin-layout';

export default function SuperAdminRouteGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <SuperAdminLayout>{children}</SuperAdminLayout>;
}
