'use client';

import { Building2, CreditCard, LayoutGrid, Settings } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Header } from '@/components/navigation/header';
import { Sidebar } from '@/components/navigation/sidebar';
import { NavItem } from '@/types/navigation';

const SUPER_ADMIN_NAV: NavItem[] = [
  { label: 'Platform Overview', href: '/admin', icon: LayoutGrid, accentColor: 'blue' },
  { label: 'Restaurants', href: '/admin/tenants', icon: Building2, accentColor: 'purple' },
  { label: 'Subscriptions', href: '/admin/billing', icon: CreditCard, accentColor: 'green' },
  { label: 'Global Settings', href: '/admin/settings', icon: Settings, accentColor: 'orange' },
];

interface SuperAdminLayoutProps {
  children: React.ReactNode;
}

/**
 * Reusable desktop-first layout shell for the SaaS Super Admin Panel (Phase 2+).
 */
export function SuperAdminLayout({ children }: SuperAdminLayoutProps) {
  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#111827]">
      <Sidebar items={SUPER_ADMIN_NAV} subtitle="SaaS Super Admin" />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          title="Smart Restaurant OS — Platform Control"
          userName="Platform Admin"
          userRole="Super Admin"
          rightSlot={<Badge variant="purple">SaaS Control Plane</Badge>}
        />
        <main className="flex-1 p-6 lg:p-8">
          <div className="mx-auto max-w-7xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
