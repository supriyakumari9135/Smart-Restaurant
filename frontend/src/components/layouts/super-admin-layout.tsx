'use client';

import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  FileCheck2,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  PlugZap,
  Receipt,
  Search,
  Settings,
  Shield,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import * as React from 'react';
import { BrandLogo } from '@/components/common/brand-logo';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { APP_ROUTES } from '@/constants/routes';
import { useAuth } from '@/lib/auth-provider';
import { cn } from '@/lib/utils';
import { adminService } from '@/services/admin.service';
import { useQuery } from '@tanstack/react-query';

interface NavGroup {
  heading?: string;
  items: {
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeKey?: 'pendingOnboarding' | 'health';
  }[];
}

const SIDEBAR_GROUPS: NavGroup[] = [
  {
    items: [
      { label: 'Dashboard', href: APP_ROUTES.SUPER_ADMIN_DASHBOARD, icon: LayoutDashboard },
    ],
  },
  {
    heading: 'RESTAURANT MANAGEMENT',
    items: [
      { label: 'Restaurants', href: APP_ROUTES.SUPER_ADMIN_RESTAURANTS, icon: Building2 },
      {
        label: 'Onboarding & Approvals',
        href: APP_ROUTES.SUPER_ADMIN_ONBOARDING,
        icon: FileCheck2,
        badgeKey: 'pendingOnboarding',
      },
      { label: 'Restaurant Analytics', href: APP_ROUTES.SUPER_ADMIN_ANALYTICS, icon: BarChart3 },
    ],
  },
  {
    heading: 'SUBSCRIPTION & BILLING',
    items: [
      { label: 'Subscription Plans', href: APP_ROUTES.SUPER_ADMIN_PLANS, icon: CreditCard },
      { label: 'Subscriptions', href: APP_ROUTES.SUPER_ADMIN_SUBSCRIPTIONS, icon: CheckCircle2 },
      { label: 'Invoices & Payments', href: APP_ROUTES.SUPER_ADMIN_INVOICES, icon: Receipt },
    ],
  },
  {
    heading: 'USERS & ACCESS',
    items: [
      { label: 'Platform Users', href: APP_ROUTES.SUPER_ADMIN_USERS, icon: Users },
      { label: 'Roles & Permissions', href: APP_ROUTES.SUPER_ADMIN_ROLES, icon: Shield },
      { label: 'Activity & Audit Logs', href: APP_ROUTES.SUPER_ADMIN_AUDIT_LOGS, icon: Activity },
    ],
  },
  {
    heading: 'PLATFORM SETTINGS',
    items: [
      { label: 'Platform Settings', href: APP_ROUTES.SUPER_ADMIN_SETTINGS, icon: Settings },
      { label: 'Integrations', href: APP_ROUTES.SUPER_ADMIN_INTEGRATIONS, icon: PlugZap },
      { label: 'Email & Notifications', href: APP_ROUTES.SUPER_ADMIN_EMAILS, icon: Mail },
      {
        label: 'System Health',
        href: APP_ROUTES.SUPER_ADMIN_HEALTH,
        icon: Activity,
        badgeKey: 'health',
      },
    ],
  },
];

interface SuperAdminLayoutProps {
  children: React.ReactNode;
}

export function SuperAdminLayout({ children }: SuperAdminLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [mobileOpenPath, setMobileOpenPath] = React.useState<string | null>(null);
  const mobileOpen = mobileOpenPath === pathname;
  const setMobileOpen = (open: boolean) => setMobileOpenPath(open ? pathname : null);
  const [globalSearch, setGlobalSearch] = React.useState('');

  const overviewBadgesQuery = useQuery({
    queryKey: ['admin', 'sidebar-telemetry'],
    queryFn: () => adminService.getDashboard('30d'),
    enabled: Boolean(user?.isSuperAdmin),
    staleTime: 30000,
  });

  const pendingOnboardingCount =
    overviewBadgesQuery.data?.metrics.pendingOnboardingRestaurants ?? 0;

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = globalSearch.trim();
    if (!q) return;
    router.push(`${APP_ROUTES.SUPER_ADMIN_RESTAURANTS}?search=${encodeURIComponent(q)}`);
  };

  const renderNavContent = () => (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#0F172A] via-[#131F38] to-[#0B1120] text-slate-300">
      {/* Sidebar Header */}
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
        <Link href={APP_ROUTES.SUPER_ADMIN_DASHBOARD} className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FB923C] to-[#EA580C] text-white shadow-md shadow-orange-500/30">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-5 w-5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 4a1.5 1.5 0 0 1 1.5 1.5V6a7 7 0 0 1 6.5 7H4a7 7 0 0 1 6.5-7v-.5A1.5 1.5 0 0 1 12 4Z" />
              <path d="M2 16.5h20" />
            </svg>
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-sm font-extrabold tracking-tight text-white">
              Smart Restaurant <span className="text-[#FB923C]">OS</span>
            </span>
            <span className="text-[10px] font-medium text-slate-400">
              Digital Restaurant Platform
            </span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Categorized Nav Groups */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Super Admin Sidebar">
        {SIDEBAR_GROUPS.map((group, idx) => (
          <div key={group.heading ?? `group-${idx}`} className="space-y-1">
            {group.heading && (
              <p className="px-3 pb-1 text-[10px] font-bold tracking-wider text-slate-400/80 uppercase">
                {group.heading}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href ||
                (item.href !== APP_ROUTES.SUPER_ADMIN_DASHBOARD &&
                  pathname.startsWith(`${item.href}/`));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    'flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-all duration-150',
                    isActive
                      ? 'border border-white/15 bg-white/12 font-semibold text-white shadow-sm'
                      : 'text-slate-300/90 hover:bg-white/6 hover:text-white'
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0',
                        isActive ? 'text-[#FB923C]' : 'text-slate-400'
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>

                  {item.badgeKey === 'pendingOnboarding' && pendingOnboardingCount > 0 && (
                    <span className="rounded-full bg-[#F97316] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {pendingOnboardingCount}
                    </span>
                  )}

                  {item.badgeKey === 'health' && (
                    <span
                      className="h-2 w-2 rounded-full bg-[#10B981] shadow-[0_0_8px_#10B981]"
                      aria-label="Live telemetry"
                    />
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    </div>
  );

  const initials = (user?.name ?? 'Super Admin')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8FAFC] text-[#111827]">
      {/* Desktop Dark Navy Sidebar */}
      <aside className="hidden h-full w-64 shrink-0 lg:block">{renderNavContent()}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[85vw]">{renderNavContent()}</div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E5E7EB] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#111827] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF7A18] to-[#EA580C] px-3.5 py-1 text-xs font-bold text-white shadow-xs">
              <Building2 className="h-3.5 w-3.5" />
              Super Admin
            </span>
          </div>

          {/* Global Search */}
          <form onSubmit={handleGlobalSearch} className="hidden max-w-md flex-1 md:block">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search restaurants, owners, plans..."
                className="h-9 w-full rounded-full border border-[#E5E7EB] bg-[#F8FAFC] pl-9 pr-4 text-xs text-[#111827] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </div>
          </form>

          {/* Right Controls: Notifications, Help, Profile */}
          <div className="flex items-center gap-2.5">
            <Link
              href={APP_ROUTES.SUPER_ADMIN_EMAILS}
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#111827]"
              title="Email & Notifications"
            >
              <Bell className="h-4 w-4" />
              {pendingOnboardingCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold text-white">
                  {pendingOnboardingCount}
                </span>
              )}
            </Link>

            <Link
              href={APP_ROUTES.SUPER_ADMIN_ROLES}
              className="hidden h-9 w-9 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#111827] sm:flex"
              title="Roles & Platform Guide"
            >
              <HelpCircle className="h-4 w-4" />
            </Link>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2.5 rounded-full border border-[#E5E7EB] bg-white py-1 pl-1.5 pr-3 text-left hover:bg-[#F8FAFC]"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#EC4899] to-[#F97316] text-xs font-bold text-white">
                    {initials}
                  </span>
                  <span className="hidden leading-tight sm:block">
                    <span className="block text-xs font-bold text-[#111827]">
                      {user?.name ?? 'Super Admin'}
                    </span>
                    <span className="block text-[10px] text-[#64748B]">Platform Admin</span>
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel>{user?.email ?? 'Super Admin'}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href={APP_ROUTES.SUPER_ADMIN_SETTINGS}>
                    <Settings className="mr-2 h-4 w-4" />
                    Platform Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href={APP_ROUTES.SUPER_ADMIN_HEALTH}>
                    <Activity className="mr-2 h-4 w-4" />
                    System Health
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => void logout().then(() => router.push(APP_ROUTES.LOGIN_SUPER_ADMIN))}
                  className="text-[#EF4444]"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-6 lg:p-7">
          <div className="mx-auto max-w-[1440px] space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}

export { BrandLogo };
