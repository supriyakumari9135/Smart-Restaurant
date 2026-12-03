'use client';

import { Bell, ChevronDown, ExternalLink, LogOut, Menu, User } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PERMISSIONS } from '@/constants/permissions';
import { APP_ROUTES } from '@/constants/routes';
import { useAuth } from '@/lib/auth-provider';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/ui-store';

interface HeaderProps {
  title?: string;
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
  userName?: string;
  userRole?: string;
  showMenuButton?: boolean;
  className?: string;
}

export function Header({
  title,
  leftSlot,
  rightSlot,
  userName,
  userRole,
  showMenuButton = true,
  className,
}: HeaderProps) {
  const router = useRouter();
  const { setMobileMenuOpen } = useUiStore();
  const { user, activeMembership, isAuthenticated, hasPermission, logout } = useAuth();

  const resolvedUserName = userName ?? user?.name ?? 'Account';
  const resolvedUserRole =
    userRole ?? activeMembership?.role ?? (user?.isSuperAdmin ? 'SUPER_ADMIN' : 'Team Member');
  const initials =
    resolvedUserName
      .split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'U';

  const notificationsHref = user?.isSuperAdmin
    ? APP_ROUTES.SUPER_ADMIN_EMAILS
    : APP_ROUTES.OWNER_NOTIFICATIONS;

  const handleSignOut = async () => {
    const portal = user?.isSuperAdmin
      ? APP_ROUTES.LOGIN_SUPER_ADMIN
      : resolvedUserRole === 'KITCHEN'
        ? APP_ROUTES.LOGIN_KITCHEN
        : resolvedUserRole === 'WAITER'
          ? APP_ROUTES.LOGIN_STAFF
          : resolvedUserRole === 'OWNER' || resolvedUserRole === 'MANAGER'
            ? APP_ROUTES.LOGIN_OWNER
            : APP_ROUTES.LOGIN;
    await logout();
    router.replace(portal);
  };

  return (
    <header
      className={cn(
        'sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#E5E7EB] bg-white/95 px-4 backdrop-blur-sm sm:px-6',
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        {showMenuButton && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F8FAFC] lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}
        {leftSlot ?? (
          <div className="truncate text-sm font-semibold text-[#111827]">
            {title ?? 'Smart Restaurant OS'}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        {rightSlot}

        <Link
          href={notificationsHref}
          aria-label="Notifications"
          title="Notifications"
          className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#64748B] transition-colors hover:bg-[#F8FAFC] hover:text-[#111827]"
        >
          <Bell className="h-4 w-4" />
          <span
            className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#EC4899]"
            aria-hidden="true"
          />
        </Link>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-left transition-colors hover:bg-[#F8FAFC]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#F97316] to-[#EC4899] text-xs font-bold text-white shadow-2xs">
                {initials}
              </span>
              <span className="hidden leading-tight sm:block">
                <span className="block text-xs font-semibold text-[#111827]">
                  {resolvedUserName}
                </span>
                <span className="block text-[11px] text-[#64748B]">{resolvedUserRole}</span>
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>
              {isAuthenticated ? user?.email ?? resolvedUserName : 'Quick Workspace Switch'}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {(!isAuthenticated || hasPermission(PERMISSIONS.RESTAURANT_READ)) && (
              <DropdownMenuItem asChild>
                <Link href={APP_ROUTES.OWNER_DASHBOARD}>
                  <User className="h-4 w-4 text-[#2563EB]" />
                  Owner Dashboard
                </Link>
              </DropdownMenuItem>
            )}
            {(!isAuthenticated || hasPermission(PERMISSIONS.KITCHEN_READ)) && (
              <DropdownMenuItem asChild>
                <Link href={isAuthenticated ? APP_ROUTES.KITCHEN_DASHBOARD : APP_ROUTES.KITCHEN}>
                  <ExternalLink className="h-4 w-4 text-[#F97316]" />
                  Kitchen Display (KDS)
                </Link>
              </DropdownMenuItem>
            )}
            {isAuthenticated && (
              <DropdownMenuItem asChild>
                <Link href={APP_ROUTES.OWNER_PROFILE}>
                  <User className="h-4 w-4 text-[#10B981]" />
                  My Profile
                </Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            {isAuthenticated ? (
              <DropdownMenuItem
                onSelect={(e) => {
                  e.preventDefault();
                  void handleSignOut();
                }}
                className="text-[#EF4444]"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem asChild>
                <Link href={APP_ROUTES.LOGIN} className="text-[#2563EB]">
                  <LogOut className="h-4 w-4" />
                  Sign In
                </Link>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
