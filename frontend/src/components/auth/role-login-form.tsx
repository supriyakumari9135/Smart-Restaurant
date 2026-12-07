'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowRight,
  Building2,
  ChefHat,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Users,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { BrandLogo } from '@/components/common/brand-logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { APP_ROUTES } from '@/constants/routes';
import { extractApiErrorMessage } from '@/lib/api-client';
import { resolvePostAuthRoute, useAuth } from '@/lib/auth-provider';
import { LoginFormValues, loginFormSchema } from '@/lib/validators';
import { authService } from '@/services/auth.service';
import { useAuthStore } from '@/stores/auth-store';
import { AuthSessionPayload } from '@/types/auth';

export type LoginRolePortal = 'ALL' | 'OWNER' | 'KITCHEN' | 'STAFF' | 'SUPER_ADMIN';

interface RolePortalConfig {
  badge: string;
  badgeVariant: 'default' | 'purple' | 'orange' | 'green' | 'pink';
  panelBg: string;
  iconBg: string;
  title: string;
  description: string;
  heading: string;
  subheading: string;
  icon: React.ComponentType<{ className?: string }>;
  allowedCheck: (session: AuthSessionPayload) => boolean;
  mismatchMessage: string;
}

function hasAnyMatchingRole(session: AuthSessionPayload, allowed: string[]): boolean {
  if (session.activeMembership) {
    return allowed.includes(session.activeMembership.role);
  }
  return session.memberships.some((m) => allowed.includes(m.role));
}

const PORTAL_CONFIGS: Record<LoginRolePortal, RolePortalConfig> = {
  ALL: {
    badge: 'Multi-Tenant SaaS',
    badgeVariant: 'orange',
    panelBg: 'bg-gradient-to-br from-[#FFF6EE] via-white to-[#F0F7FF]',
    iconBg: 'bg-[#FFE8D6] text-[#EA580C]',
    title: 'Welcome back to Restroonly',
    description:
      'Sign in with your email and password to access your restaurant workspace, kitchen display, or floor operations.',
    heading: 'Sign in to your account',
    subheading: 'Enter your credentials to continue.',
    icon: Building2,
    allowedCheck: () => true,
    mismatchMessage: '',
  },
  OWNER: {
    badge: 'Owner & Manager Portal',
    badgeVariant: 'orange',
    panelBg: 'bg-gradient-to-br from-[#FFF4ED] via-white to-[#FEFCEB]',
    iconBg: 'bg-[#FFE8D6] text-[#EA580C]',
    title: 'Restaurant Owner & Manager Sign In',
    description:
      'Manage your menu, tables, QR codes, billing, staff invitations, and live revenue analytics.',
    heading: 'Owner / Manager Login',
    subheading: 'Access your restaurant management dashboard.',
    icon: Building2,
    allowedCheck: (s) =>
      !s.user.isSuperAdmin &&
      (hasAnyMatchingRole(s, ['OWNER', 'MANAGER']) ||
        Boolean(s.requiresOnboarding) ||
        s.memberships.length === 0),
    mismatchMessage:
      'This portal is for Restaurant Owners and Managers. Please use your assigned role login page.',
  },
  KITCHEN: {
    badge: 'Kitchen Display (KDS)',
    badgeVariant: 'default',
    panelBg: 'bg-gradient-to-br from-[#EFF6FF] via-white to-[#F0FDFA]',
    iconBg: 'bg-[#DBEAFE] text-[#2563EB]',
    title: 'Kitchen Display System Sign In',
    description:
      'View incoming orders, track preparation timers, mark dishes ready, and coordinate with floor staff.',
    heading: 'Kitchen Staff Login',
    subheading: 'Sign in to open the live Kitchen Display System.',
    icon: ChefHat,
    allowedCheck: (s) =>
      !s.user.isSuperAdmin && hasAnyMatchingRole(s, ['KITCHEN', 'OWNER', 'MANAGER']),
    mismatchMessage:
      'This portal is for Kitchen Staff. Please use the Waiter or Owner login page.',
  },
  STAFF: {
    badge: 'Waiter & Floor Staff',
    badgeVariant: 'green',
    panelBg: 'bg-gradient-to-br from-[#ECFDF5] via-white to-[#EFF6FF]',
    iconBg: 'bg-[#D1FAE5] text-[#059669]',
    title: 'Waiter & Floor Operations Sign In',
    description:
      'Handle live table service requests, serve ready orders, manage table sessions, and complete shift tasks.',
    heading: 'Waiter & Floor Login',
    subheading: 'Sign in to access your floor shift dashboard.',
    icon: Users,
    allowedCheck: (s) =>
      !s.user.isSuperAdmin && hasAnyMatchingRole(s, ['WAITER', 'OWNER', 'MANAGER']),
    mismatchMessage:
      'This portal is for Waiters and Floor Staff. Please use your assigned role login page.',
  },
  SUPER_ADMIN: {
    badge: 'SaaS Platform Control',
    badgeVariant: 'orange',
    panelBg: 'bg-gradient-to-br from-[#FFF6ED] via-[#FFF9F4] to-[#FFEFE2]',
    iconBg: 'bg-[#FFE8D6] text-[#EA580C]',
    title: 'Super Admin Platform Sign In',
    description:
      'Govern registered restaurants, INR subscription plans, free trial settings, global controls, and audit logs.',
    heading: 'Super Admin Login',
    subheading: 'Restricted to authorized platform administrators.',
    icon: ShieldCheck,
    allowedCheck: (s) => Boolean(s.user.isSuperAdmin),
    mismatchMessage: 'This portal is restricted to Super Admin accounts.',
  },
};

const PORTAL_LINKS: { portal: LoginRolePortal; label: string; href: string }[] = [
  { portal: 'OWNER', label: 'Owner / Manager', href: APP_ROUTES.LOGIN_OWNER },
  { portal: 'KITCHEN', label: 'Kitchen', href: APP_ROUTES.LOGIN_KITCHEN },
  { portal: 'STAFF', label: 'Waiter / Staff', href: APP_ROUTES.LOGIN_STAFF },
  { portal: 'SUPER_ADMIN', label: 'Super Admin', href: APP_ROUTES.LOGIN_SUPER_ADMIN },
];

export function RoleLoginForm({ rolePortal }: { rolePortal: LoginRolePortal }) {
  const router = useRouter();
  const {
    isAuthenticated,
    isBootstrapping,
    user,
    activeMembership,
    requiresOnboarding,
    requiresRestaurantSelection,
    setSession,
    logout,
    sessionExpired,
  } = useAuth();
  const [showPassword, setShowPassword] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const config = PORTAL_CONFIGS[rolePortal];
  const PortalIcon = config.icon;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: '',
      password: '',
      rememberMe: true,
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const session = await authService.login({
        email: values.email.trim(),
        password: values.password,
      });

      if (!config.allowedCheck(session)) {
        await authService.logout().catch(() => undefined);
        useAuthStore.getState().clearSession();
        setServerError(config.mismatchMessage);
        return;
      }

      setSession(session);
      const rawNext =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('next')
          : null;
      const safeNext =
        rawNext &&
        /^\/(?![/\\])/.test(rawNext) &&
        !rawNext.includes('\\') &&
        !rawNext.includes('://') &&
        !rawNext.toLowerCase().includes('%2f') &&
        !rawNext.startsWith('/login') &&
        !session.requiresOnboarding &&
        !session.requiresRestaurantSelection
          ? rawNext
          : null;

      router.replace(safeNext ?? resolvePostAuthRoute(session));
    } catch (error) {
      setServerError(extractApiErrorMessage(error));
    }
  };

  const existingDashboardRoute =
    !isBootstrapping && isAuthenticated && user
      ? resolvePostAuthRoute({
          user,
          activeMembership,
          requiresOnboarding,
          requiresRestaurantSelection,
        })
      : null;

  return (
    <div className="relative flex min-h-[calc(100vh-4rem)] items-center justify-center overflow-hidden px-4 py-10 sm:px-6">
      {/* Restaurant Interior Background */}
      <Image
        src="/63f30a18-30ec-41c8-967f-da8b38e20d1a.png"
        alt="Restroonly Restaurant Interior"
        fill
        priority
        sizes="100vw"
        className="object-cover"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-slate-950/25 backdrop-blur-[1px]"
        aria-hidden="true"
      />

      <div className="relative z-10 grid w-full max-w-[920px] overflow-hidden rounded-3xl border border-white/60 bg-white shadow-[0_28px_70px_-15px_rgba(15,23,42,0.55)] md:grid-cols-12">
        {/* Left Role Info Panel */}
        <div
          className={`flex flex-col justify-between border-b border-[#F3E8DF] p-6 sm:p-8 md:col-span-5 md:border-b-0 md:border-r ${config.panelBg}`}
        >
          <div className="space-y-4">
            <Badge variant={config.badgeVariant}>{config.badge}</Badge>
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${config.iconBg}`}
              >
                <PortalIcon className="h-5 w-5" />
              </div>
              <h1 className="text-xl font-bold tracking-tight text-[#111827]">{config.title}</h1>
            </div>
            <p className="text-sm leading-relaxed text-[#475569]">{config.description}</p>
          </div>

          <div className="mt-6">
            <Image
              src="/illustrations/login-welcome.svg"
              alt="Restroonly Sign In"
              width={400}
              height={320}
              className="h-auto w-full"
              priority
            />
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="bg-white p-6 sm:p-8 md:col-span-7">
          <div className="mb-5 flex items-center justify-between">
            <BrandLogo href={APP_ROUTES.HOME} subtitle="Secure Sign In" />
            {rolePortal !== 'ALL' && (
              <Link
                href={APP_ROUTES.LOGIN}
                className="text-xs font-semibold text-[#EA580C] hover:underline"
              >
                All Portals
              </Link>
            )}
          </div>

          {/* Role Portal Switcher */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-1 rounded-full border border-[#E5E7EB] bg-[#F8FAFC] p-1">
            {PORTAL_LINKS.map((item) => {
              const active = rolePortal === item.portal;
              return (
                <Link
                  key={item.portal}
                  href={item.href}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-gradient-to-r from-[#FF7A18] to-[#EA580C] text-white shadow-xs'
                      : 'text-[#475569] hover:bg-white hover:text-[#111827]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          {existingDashboardRoute && user && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900">
              <span>
                Already signed in as <strong>{user.email}</strong>.
              </span>
              <div className="flex items-center gap-2">
                <Link
                  href={existingDashboardRoute}
                  className="font-bold text-[#2563EB] hover:underline"
                >
                  Continue to Workspace
                </Link>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="font-semibold text-[#EF4444] hover:underline"
                >
                  Sign Out
                </button>
              </div>
            </div>
          )}

          {sessionExpired && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
              Your session expired. Please sign in again to continue.
            </div>
          )}

          {serverError && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#EF4444]">
              <p>{serverError}</p>
              {(serverError.toLowerCase().includes('review') ||
                serverError.toLowerCase().includes('tracking') ||
                serverError.toLowerCase().includes('rejected')) && (
                <Link
                  href={APP_ROUTES.TRACK_STATUS}
                  className="mt-1.5 inline-block font-bold text-[#2563EB] hover:underline"
                >
                  Track Account Verification Status &rarr;
                </Link>
              )}
            </div>
          )}

          <div className="mb-5">
            <h2 className="text-lg font-bold text-[#111827]">{config.heading}</h2>
            <p className="text-xs text-[#64748B]">{config.subheading}</p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="email" className="text-xs font-semibold text-[#111827]">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@restaurant.com"
                  className="pl-10"
                  {...register('email')}
                />
              </div>
              {errors.email && (
                <p className="text-xs text-[#EF4444]">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="text-xs font-semibold text-[#111827]">
                  Password
                </label>
                <Link
                  href={APP_ROUTES.FORGOT_PASSWORD}
                  className="text-xs font-medium text-[#EA580C] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="pl-10 pr-10"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#111827]"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-xs text-[#EF4444]">{errors.password.message}</p>
              )}
            </div>

            <Button type="submit" variant="orange" size="pill" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in...' : 'Sign In'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          {rolePortal === 'OWNER' || rolePortal === 'ALL' ? (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center text-xs text-[#64748B]">
              <span>
                New restaurant owner?{' '}
                <Link
                  href={APP_ROUTES.REGISTER}
                  className="font-semibold text-[#2563EB] hover:underline"
                >
                  Create an account
                </Link>
              </span>
              <span>·</span>
              <Link
                href={APP_ROUTES.TRACK_STATUS}
                className="font-semibold text-[#EA580C] hover:underline"
              >
                Track verification status
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
