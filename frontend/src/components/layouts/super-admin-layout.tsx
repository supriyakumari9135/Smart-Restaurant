'use client';

import {
  Activity,
  Building2,
  CreditCard,
  LayoutGrid,
  Settings,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { Header } from '@/components/navigation/header';
import { Sidebar } from '@/components/navigation/sidebar';
import { Badge } from '@/components/ui/badge';
import { APP_ROUTES } from '@/constants/routes';
import { useAuth } from '@/lib/auth-provider';
import { NavItem } from '@/types/navigation';

const SUPER_ADMIN_NAV: NavItem[] = [
  {
    label: 'Platform Overview',
    href: APP_ROUTES.SUPER_ADMIN_DASHBOARD,
    icon: LayoutGrid,
    accentColor: 'blue',
  },
  {
    label: 'Restaurants',
    href: APP_ROUTES.SUPER_ADMIN_RESTAURANTS,
    icon: Building2,
    accentColor: 'purple',
  },
  {
    label: 'Plans & Billing',
    href: APP_ROUTES.SUPER_ADMIN_PLANS,
    icon: CreditCard,
    accentColor: 'green',
  },
  {
    label: 'Platform Users',
    href: APP_ROUTES.SUPER_ADMIN_USERS,
    icon: Users,
    accentColor: 'pink',
  },
  {
    label: 'Audit Logs',
    href: APP_ROUTES.SUPER_ADMIN_AUDIT_LOGS,
    icon: Activity,
    accentColor: 'orange',
  },
  {
    label: 'Global Settings',
    href: APP_ROUTES.SUPER_ADMIN_SETTINGS,
    icon: Settings,
    accentColor: 'purple',
  },
];

interface SuperAdminLayoutProps {
  children: React.ReactNode;
}

export function SuperAdminLayout({ children }: SuperAdminLayoutProps) {
  const { user } = useAuth();

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#111827]">
      <Sidebar items={SUPER_ADMIN_NAV} subtitle="SaaS Super Admin" />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          title="Smart Restaurant OS — Platform Control"
          userName={user?.name ?? 'Platform Admin'}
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
