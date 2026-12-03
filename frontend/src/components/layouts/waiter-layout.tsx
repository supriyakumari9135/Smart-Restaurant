'use client';

import { Bell, ClipboardList, HandPlatter, LogOut, UserCircle2, Utensils } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import * as React from 'react';
import { BrandLogo } from '@/components/common/brand-logo';
import { Badge } from '@/components/ui/badge';
import { APP_ROUTES } from '@/constants/routes';
import { useAuth } from '@/lib/auth-provider';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/ui-store';

interface WaiterLayoutProps {
  children: React.ReactNode;
  activeTab?: 'serving' | 'requests' | 'tasks' | 'alerts';
  onTabChange?: (tab: 'serving' | 'requests' | 'tasks' | 'alerts') => void;
  alertCount?: number;
}

export function WaiterLayout({
  children,
  activeTab,
  onTabChange,
  alertCount,
}: WaiterLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, logout } = useAuth();
  const {
    waiterActiveTab,
    setWaiterActiveTab,
    waiterAlertCount,
  } = useUiStore();

  const navTab = activeTab ?? waiterActiveTab;
  const resolvedAlertCount = alertCount ?? waiterAlertCount;
  const handleTabSelect = (tab: 'serving' | 'requests' | 'tasks' | 'alerts') => {
    if (onTabChange) {
      onTabChange(tab);
    } else {
      setWaiterActiveTab(tab);
      if (pathname !== APP_ROUTES.STAFF_DASHBOARD) {
        router.push(APP_ROUTES.STAFF_DASHBOARD);
      }
    }
  };

  const handleSignOut = async () => {
    await logout();
    router.replace(APP_ROUTES.LOGIN_STAFF);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#111827]">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#E5E7EB] bg-white px-4 lg:px-6">
        <BrandLogo href={APP_ROUTES.STAFF_DASHBOARD} subtitle="Floor & Service Operations" />
        <div className="flex items-center gap-2">
          {resolvedAlertCount > 0 ? (
            <Badge variant="red">{resolvedAlertCount} Active Alerts</Badge>
          ) : (
            <Badge variant="orange">Floor Shift</Badge>
          )}
          <Link
            href={APP_ROUTES.STAFF_PROFILE}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] text-[#64748B] hover:text-[#111827]"
            title="Staff Profile"
          >
            <UserCircle2 className="h-4 w-4" />
          </Link>
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] text-[#EF4444] hover:bg-red-50"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 p-4 pb-24 sm:p-6">{children}</main>

      <nav
        aria-label="Waiter Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-[#E5E7EB] bg-white px-4"
      >
        <button
          type="button"
          onClick={() => handleTabSelect('serving')}
          className={cn(
            'flex flex-col items-center gap-1 text-xs font-semibold',
            pathname === APP_ROUTES.STAFF_DASHBOARD && navTab === 'serving'
              ? 'text-[#2563EB]'
              : 'text-[#64748B]'
          )}
        >
          <Utensils className="h-4 w-4" />
          Ready &amp; Tables
        </button>
        <button
          type="button"
          onClick={() => handleTabSelect('requests')}
          className={cn(
            'flex flex-col items-center gap-1 text-xs font-semibold',
            pathname === APP_ROUTES.STAFF_DASHBOARD && navTab === 'requests'
              ? 'text-[#2563EB]'
              : 'text-[#64748B]'
          )}
        >
          <HandPlatter className="h-4 w-4" />
          Requests
        </button>
        <button
          type="button"
          onClick={() => handleTabSelect('tasks')}
          className={cn(
            'flex flex-col items-center gap-1 text-xs font-semibold',
            pathname === APP_ROUTES.STAFF_DASHBOARD && navTab === 'tasks'
              ? 'text-[#2563EB]'
              : 'text-[#64748B]'
          )}
        >
          <ClipboardList className="h-4 w-4" />
          Tasks
        </button>
        <button
          type="button"
          onClick={() => handleTabSelect('alerts')}
          className={cn(
            'flex flex-col items-center gap-1 text-xs font-semibold',
            pathname === APP_ROUTES.STAFF_DASHBOARD && navTab === 'alerts'
              ? 'text-[#2563EB]'
              : 'text-[#64748B]'
          )}
        >
          <Bell className="h-4 w-4" />
          Alerts ({resolvedAlertCount})
        </button>
      </nav>
    </div>
  );
}
