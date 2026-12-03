'use client';

import { Bell, ChevronDown, ExternalLink, LogOut, Menu, User } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { APP_ROUTES } from '@/constants/routes';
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
  userName = 'Account',
  userRole = 'Team Member',
  showMenuButton = true,
  className,
}: HeaderProps) {
  const { setMobileMenuOpen } = useUiStore();

  return (
    <header
      className={cn(
        'sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E5E7EB] bg-white/95 px-4 backdrop-blur-sm sm:px-6',
        className
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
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

        <button
          type="button"
          aria-label="Notifications"
          className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#64748B] transition-colors hover:bg-[#F8FAFC] hover:text-[#111827]"
        >
          <Bell className="h-4 w-4" />
          <span
            className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#EC4899]"
            aria-hidden="true"
          />
        </button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-left transition-colors hover:bg-[#F8FAFC]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#F97316] to-[#EC4899] text-xs font-bold text-white shadow-2xs">
                {userName
                  .split(' ')
                  .map((part) => part[0])
                  .join('')
                  .slice(0, 2)}
              </span>
              <span className="hidden sm:block leading-tight">
                <span className="block text-xs font-semibold text-[#111827]">{userName}</span>
                <span className="block text-[11px] text-[#64748B]">{userRole}</span>
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuLabel>Quick Workspace Switch</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href={APP_ROUTES.OWNER_DASHBOARD}>
                <User className="h-4 w-4 text-[#2563EB]" />
                Owner Dashboard
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={APP_ROUTES.KITCHEN}>
                <ExternalLink className="h-4 w-4 text-[#F97316]" />
                Kitchen KDS Preview
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={APP_ROUTES.CUSTOMER_MENU}>
                <ExternalLink className="h-4 w-4 text-[#10B981]" />
                Customer Menu Preview
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href={APP_ROUTES.LOGIN} className="text-[#EF4444]">
                <LogOut className="h-4 w-4" />
                Sign In Screen
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
