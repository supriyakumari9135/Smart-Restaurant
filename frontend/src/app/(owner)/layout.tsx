import * as React from 'react';
import { OwnerLayout } from '@/components/layouts/owner-layout';

export default function OwnerRouteGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <OwnerLayout>{children}</OwnerLayout>;
}
