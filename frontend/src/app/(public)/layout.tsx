import * as React from 'react';
import { PublicLayout } from '@/components/layouts/public-layout';

export default function PublicRouteGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PublicLayout>{children}</PublicLayout>;
}
