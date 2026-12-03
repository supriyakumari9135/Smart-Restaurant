'use client';

import { Bell, ClipboardList, HandPlatter, UserCircle2, Utensils } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as React from 'react';
import { BrandLogo } from '@/components/common/brand-logo';
import { Badge } from '@/components/ui/badge';
import { APP_ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';

interface WaiterLayoutProps {
  children: React.ReactNode;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  alertCount?: number;
}

export function WaiterLayout({
  children,
  activeTab,
  onTabChange,
  alertCount = 0,
}: WaiterLayoutProps) {
  const pathname = usePathname();
  const navTab = activeTab ?? 'serving';

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#111827]">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#E5E7EB] bg-white px-4 lg:px-6">
        <BrandLogo href={APP_ROUTES.STAFF_DASHBOARD} subtitle="Floor & Service Operations" />
        <div className="flex items-center gap-2">
          {alertCount > 0 ? (
            <Badge variant="red">{alertCount} Active Alerts</Badge>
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
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 p-4 pb-24 sm:p-6">{children}</main>

      <nav
        aria-label="Waiter Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-[#E5E7EB] bg-white px-4"
      >
        {onTabChange ? (
          <>
            <button
              type="button"
              onClick={() => onTabChange('serving')}
              className={cn(
                'flex flex-col items-center gap-1 text-xs font-semibold',
                navTab === 'serving' ? 'text-[#2563EB]' : 'text-[#64748B]'
              )}
            >
              <Utensils className="h-4 w-4" />
              Ready &amp; Tables
            </button>
            <button
              type="button"
              onClick={() => onTabChange('requests')}
              className={cn(
                'flex flex-col items-center gap-1 text-xs font-semibold',
                navTab === 'requests' ? 'text-[#2563EB]' : 'text-[#64748B]'
              )}
            >
              <HandPlatter className="h-4 w-4" />
              Requests
            </button>
            <button
              type="button"
              onClick={() => onTabChange('tasks')}
              className={cn(
                'flex flex-col items-center gap-1 text-xs font-semibold',
                navTab === 'tasks' ? 'text-[#2563EB]' : 'text-[#64748B]'
              )}
            >
              <ClipboardList className="h-4 w-4" />
              Tasks
            </button>
            <button
              type="button"
              onClick={() => onTabChange('alerts')}
              className={cn(
                'flex flex-col items-center gap-1 text-xs font-semibold',
                navTab === 'alerts' ? 'text-[#2563EB]' : 'text-[#64748B]'
              )}
            >
              <Bell className="h-4 w-4" />
              Alerts ({alertCount})
            </button>
          </>
        ) : (
          <>
            <Link
              href={APP_ROUTES.STAFF_DASHBOARD}
              className={cn(
                'flex flex-col items-center gap-1 text-xs font-semibold',
                pathname === APP_ROUTES.STAFF_DASHBOARD ? 'text-[#2563EB]' : 'text-[#64748B]'
              )}
            >
              <Utensils className="h-4 w-4" />
              Floor Panel
            </Link>
            <Link
              href={APP_ROUTES.STAFF_PROFILE}
              className={cn(
                'flex flex-col items-center gap-1 text-xs font-semibold',
                pathname === APP_ROUTES.STAFF_PROFILE ? 'text-[#2563EB]' : 'text-[#64748B]'
              )}
            >
              <UserCircle2 className="h-4 w-4" />
              Profile
            </Link>
          </>
        )}
      </nav>
    </div>
  );
}
