'use client';

import { ArrowLeft, ChefHat, Clock, LogOut } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { BrandLogo } from '@/components/common/brand-logo';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { USER_ROLES } from '@/constants/roles';
import { APP_ROUTES } from '@/constants/routes';
import { useAuth } from '@/lib/auth-provider';
import { useUiStore } from '@/stores/ui-store';

interface KitchenLayoutProps {
  children: React.ReactNode;
  activeCount?: number;
}

export function KitchenLayout({ children, activeCount }: KitchenLayoutProps) {
  const router = useRouter();
  const kitchenActiveCount = useUiStore((s) => s.kitchenActiveCount);
  const { user, activeMembership, isAuthenticated, logout } = useAuth();

  const resolvedActiveCount = activeCount ?? kitchenActiveCount;
  const role = activeMembership?.role;
  const canReturnOwner =
    !isAuthenticated || role === USER_ROLES.OWNER || role === USER_ROLES.MANAGER;

  const handleSignOut = async () => {
    await logout();
    router.replace(APP_ROUTES.LOGIN_KITCHEN);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#111827]">
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white px-4 py-3 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <BrandLogo
              href={APP_ROUTES.KITCHEN_DASHBOARD}
              subtitle="Kitchen Display System (KDS)"
            />
            <div className="hidden items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-[#F97316] sm:inline-flex">
              <ChefHat className="h-3.5 w-3.5" />
              Hot Line &amp; Expedite Station
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#111827]">
              <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>{resolvedActiveCount} Active Tickets</span>
            </div>
            <StatusBadge status="connected" label="KDS Sync Ready" />
            {canReturnOwner && (
              <Button variant="outline" size="sm" asChild>
                <Link href={APP_ROUTES.OWNER_DASHBOARD}>
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Owner Dashboard
                </Link>
              </Button>
            )}
            {isAuthenticated && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleSignOut()}
                className="text-[#EF4444] hover:bg-red-50 hover:text-[#DC2626]"
                title={user?.email ?? 'Sign out'}
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
