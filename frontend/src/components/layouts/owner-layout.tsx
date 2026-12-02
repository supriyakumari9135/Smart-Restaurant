'use client';

import {
  ChefHat,
  LayoutDashboard,
  QrCode,
  ShieldCheck,
  Smartphone,
  UtensilsCrossed,
} from 'lucide-react';
import * as React from 'react';
import { StatusBadge } from '@/components/common/status-badge';
import { Breadcrumb } from '@/components/navigation/breadcrumb';
import { Header } from '@/components/navigation/header';
import { Sidebar } from '@/components/navigation/sidebar';
import { APP_ROUTES } from '@/constants/routes';
import { useApiHealth } from '@/hooks/use-health';
import { BreadcrumbItem, NavItem } from '@/types/navigation';

const OWNER_NAV_ITEMS: NavItem[] = [
  {
    label: 'Overview',
    href: APP_ROUTES.OWNER_DASHBOARD,
    icon: LayoutDashboard,
    accentColor: 'blue',
  },
  {
    label: 'Tables & QR',
    href: APP_ROUTES.OWNER_TABLES,
    icon: QrCode,
    badge: '12',
    accentColor: 'green',
  },
  {
    label: 'Kitchen KDS',
    href: APP_ROUTES.KITCHEN,
    icon: ChefHat,
    badge: 'Live',
    accentColor: 'orange',
  },
  {
    label: 'QR Menu Preview',
    href: APP_ROUTES.CUSTOMER_MENU,
    icon: Smartphone,
    accentColor: 'pink',
  },
  {
    label: 'Platform Home',
    href: APP_ROUTES.HOME,
    icon: UtensilsCrossed,
    accentColor: 'purple',
  },
];

interface OwnerLayoutProps {
  children: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  pageTitle?: string;
}

export function OwnerLayout({
  children,
  breadcrumbs = [{ label: 'Owner Suite', href: APP_ROUTES.OWNER_DASHBOARD }, { label: 'Overview' }],
  pageTitle = 'Saffron & Oak Bistro — Downtown Branch',
}: OwnerLayoutProps) {
  const { data: healthData, isError } = useApiHealth();

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#111827]">
      <Sidebar
        items={OWNER_NAV_ITEMS}
        subtitle="Owner Suite"
        footerCard={
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
              <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
              Multi-Tenant Isolation
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#64748B]">
              Phase 1 UI Preview using mock tenant metrics. Real-time Socket.IO ready.
            </p>
          </div>
        }
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          leftSlot={<Breadcrumb items={breadcrumbs} />}
          rightSlot={
            <div className="hidden items-center gap-2 md:flex">
              <span className="text-xs font-medium text-[#64748B]">{pageTitle}</span>
              {healthData?.success ? (
                <StatusBadge status="connected" label="API Connected" />
              ) : isError ? (
                <StatusBadge status="pending" label="Preview Mode" />
              ) : null}
            </div>
          }
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
