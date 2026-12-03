import {
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  ChefHat,
  CreditCard,
  LayoutGrid,
  Play,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { APP_ROUTES } from '@/constants/routes';
import { ACCENT_STYLES, AccentTone } from '@/constants/theme';
import { cn } from '@/lib/utils';

const PLATFORM_CAPABILITIES: {
  title: string;
  description: string;
  icon: typeof QrCode;
  accent: AccentTone;
}[] = [
  {
    title: 'QR Menu & Ordering',
    description: 'Customers scan, browse menu and place orders easily with zero app downloads.',
    icon: QrCode,
    accent: 'orange',
  },
  {
    title: 'Kitchen Display (KDS)',
    description: 'Orders go directly to kitchen columns with prep timers and rush alerts.',
    icon: ChefHat,
    accent: 'blue',
  },
  {
    title: 'Table Management',
    description: 'Create tables, generate QR codes and manage dining sessions & cleaning.',
    icon: LayoutGrid,
    accent: 'green',
  },
  {
    title: 'Staff & Service Requests',
    description: 'Manage waiters, live table service calls, serving queues and floor tasks.',
    icon: Users,
    accent: 'purple',
  },
  {
    title: 'Billing & Payments',
    description: 'Generate itemized bills and settle online payments or cash in seconds.',
    icon: CreditCard,
    accent: 'yellow',
  },
  {
    title: 'Reports & Insights',
    description: 'Track revenue velocity, popular items, prep speed and restaurant reviews.',
    icon: BarChart3,
    accent: 'pink',
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Generate Table QR Standees',
    description:
      'Set up dining sections, create tables, and download print-ready QR tent cards in seconds.',
    accent: 'orange' as AccentTone,
  },
  {
    step: '02',
    title: 'Guests Scan, Order & Call Service',
    description:
      'Diners browse live menus, customize add-ons, track order prep, view Wi-Fi, or call waiters.',
    accent: 'blue' as AccentTone,
  },
  {
    step: '03',
    title: 'Cook, Serve & Settle Seamlessly',
    description:
      'Kitchen prepares prioritized tickets, floor staff serve hot dishes, and bills close cleanly.',
    accent: 'green' as AccentTone,
  },
];

const ROLE_PORTALS = [
  {
    title: 'Owner & Manager',
    subtitle: 'Menu builder, analytics, billing, team & QR controls',
    href: APP_ROUTES.LOGIN_OWNER,
    icon: Building2,
    accent: 'orange' as AccentTone,
  },
  {
    title: 'Kitchen Chef (KDS)',
    subtitle: 'Live New / Preparing / Ready ticket board & timers',
    href: APP_ROUTES.LOGIN_KITCHEN,
    icon: ChefHat,
    accent: 'blue' as AccentTone,
  },
  {
    title: 'Waiter & Floor Staff',
    subtitle: 'Serving queue, live guest calls, tasks & table cleanup',
    href: APP_ROUTES.LOGIN_STAFF,
    icon: Users,
    accent: 'green' as AccentTone,
  },
  {
    title: 'Super Admin',
    subtitle: 'Multi-tenant governance, SaaS plans, limits & audit logs',
    href: APP_ROUTES.LOGIN_SUPER_ADMIN,
    icon: ShieldCheck,
    accent: 'purple' as AccentTone,
  },
];

const PREVIEW_PANELS: {
  title: string;
  subtitle: string;
  href: string;
  badge: string;
  accent: AccentTone;
  icon: typeof Smartphone;
}[] = [
  {
    title: 'Owner Dashboard Preview',
    subtitle: 'KPI cards, sales chart, popular items & recent orders table',
    href: APP_ROUTES.OWNER_DASHBOARD,
    badge: 'Desktop-First',
    accent: 'blue',
    icon: BarChart3,
  },
  {
    title: 'Kitchen Display (KDS)',
    subtitle: 'New, Preparing & Ready queues with timers & action buttons',
    href: APP_ROUTES.KITCHEN,
    badge: 'Tablet / Monitor',
    accent: 'orange',
    icon: ChefHat,
  },
  {
    title: 'Customer QR Menu',
    subtitle: 'Mobile-first menu, search, category tiles & interactive cart',
    href: APP_ROUTES.CUSTOMER_MENU,
    badge: 'Mobile-First',
    accent: 'pink',
    icon: Smartphone,
  },
  {
    title: 'Table & QR Management',
    subtitle: 'Live floor status grid, capacity & inspectable QR badges',
    href: APP_ROUTES.OWNER_TABLES,
    badge: 'Floor Control',
    accent: 'green',
    icon: QrCode,
  },
  {
    title: 'Role Login Portals',
    subtitle: 'Dedicated authenticated entry for Owner, Kitchen, Waiter & Admin',
    href: APP_ROUTES.LOGIN,
    badge: 'Multi-Role Auth',
    accent: 'purple',
    icon: ShieldCheck,
  },
];

export default function LandingPage() {
  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-white pb-14 pt-10 sm:pb-20 sm:pt-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Hero Left Copy */}
            <div className="space-y-6 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-orange-200/80 bg-[#FFF4ED] px-3.5 py-1.5 text-xs font-semibold text-[#EA580C]">
                <Sparkles className="h-3.5 w-3.5" />
                Modern Multi-Tenant Hospitality Cloud
              </div>

              <h1 className="text-4xl font-extrabold tracking-tight text-[#111827] sm:text-5xl xl:text-[54px] xl:leading-[1.12]">
                Run Your{' '}
                <span className="bg-gradient-to-r from-[#FF7A18] to-[#EA580C] bg-clip-text text-transparent">
                  Restaurant
                </span>
                <br />
                Smarter &amp;{' '}
                <span className="relative inline-block">
                  <span>Faster</span>
                  <svg
                    viewBox="0 0 180 14"
                    fill="none"
                    className="pointer-events-none absolute -bottom-1.5 left-0 w-full"
                    aria-hidden="true"
                  >
                    <path
                      d="M3 10.5C52 3 128 2.5 177 8.5"
                      stroke="#FACC15"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[#475569] sm:text-lg">
                A complete digital solution for restaurants — QR menu, orders, kitchen, staff,
                billing and more, all in one place.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Button variant="orange" size="pill" className="px-7 text-base" asChild>
                  <Link href={APP_ROUTES.REGISTER}>
                    Start Free Trial
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>

                <Button
                  variant="outline"
                  size="pill"
                  className="border-[#E2E8F0] px-6 text-[#111827] shadow-xs hover:border-orange-200 hover:bg-[#FFF9F5]"
                  asChild
                >
                  <Link href="/#how-it-works">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FFF4ED] text-[#EA580C]">
                      <Play className="h-3 w-3 fill-current" />
                    </span>
                    Watch How It Works
                  </Link>
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 pt-2 text-xs font-semibold text-[#475569]">
                {[
                  'No Setup Hassle',
                  'Quick to Use',
                  'For All Types of Restaurants',
                ].map((label) => (
                  <div key={label} className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#10B981] text-white shadow-2xs">
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Hero Right Product Showcase */}
            <div className="lg:col-span-6">
              <div className="relative mx-auto max-w-2xl">
                <div
                  className="pointer-events-none absolute -inset-4 -z-10 rounded-[3rem] bg-gradient-to-tr from-[#FFF4ED] via-[#FEF9C3]/40 to-[#EFF6FF] opacity-80 blur-2xl"
                  aria-hidden="true"
                />
                <div className="relative overflow-hidden rounded-3xl bg-white p-2 sm:p-3">
                  <Image
                    src="/illustrations/hero-qr-showcase.jpg"
                    alt="Smart Restaurant OS Table QR Standee and Mobile Menu"
                    width={960}
                    height={720}
                    priority
                    className="h-auto w-full rounded-2xl object-contain"
                  />

                  {/* Subtle floating status pills */}
                  <div className="mt-3 grid grid-cols-3 gap-2.5">
                    <div className="rounded-xl border border-[#FDE1C8] bg-[#FFF6EE] px-3 py-2 text-center text-xs font-bold text-[#EA580C]">
                      Instant QR Scan
                    </div>
                    <div className="rounded-xl border border-[#D4E6FF] bg-[#F0F7FF] px-3 py-2 text-center text-xs font-bold text-[#2563EB]">
                      Live KDS Sync
                    </div>
                    <div className="rounded-xl border border-[#C9F2DE] bg-[#EFFCF5] px-3 py-2 text-center text-xs font-bold text-[#059669]">
                      1-Click Billing
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Everything You Need — 6 Colorful Pastel Feature Cards */}
      <section id="features" className="bg-white py-14 sm:py-18">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center rounded-full border border-orange-200/80 bg-[#FFF4ED] px-4 py-1 text-xs font-semibold text-[#EA580C]">
              Everything You Need
            </span>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#111827] sm:text-4xl">
              All-in-One{' '}
              <span className="bg-gradient-to-r from-[#FF7A18] to-[#EA580C] bg-clip-text text-transparent">
                Restaurant Operating System
              </span>
            </h2>
            <p className="mt-2.5 text-sm text-[#64748B] sm:text-base">
              Built with multi-color clarity so owners, chefs, waiters, and diners stay in sync.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {PLATFORM_CAPABILITIES.map((feature) => {
              const Icon = feature.icon;
              const palette = ACCENT_STYLES[feature.accent];

              return (
                <Card
                  key={feature.title}
                  className={cn(
                    'card-surface-hover flex h-full flex-col rounded-2xl border shadow-xs',
                    palette.surfaceBg,
                    palette.surfaceBorder
                  )}
                >
                  <CardContent className="flex flex-1 flex-col gap-3 p-5">
                    <div
                      className={cn(
                        'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-2xs',
                        palette.iconBg,
                        palette.iconText
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-[15px] font-bold leading-snug text-[#111827]">
                      {feature.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#475569]">
                      {feature.description}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section
        id="how-it-works"
        className="border-y border-[#E5E7EB]/80 bg-[#F8FAFC] py-14 sm:py-18"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="default">3-Step Workflow</Badge>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#111827]">
              How It Works in Real Hospitality Teams
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {HOW_IT_WORKS.map((item) => {
              const palette = ACCENT_STYLES[item.accent];
              return (
                <Card
                  key={item.step}
                  className="card-surface-hover flex h-full flex-col border-[#E5E7EB] bg-white"
                >
                  <div className={cn('h-1.5 w-full rounded-t-2xl', palette.bar)} />
                  <CardContent className="flex flex-1 flex-col gap-3 p-6">
                    <span
                      className={cn(
                        'inline-flex h-10 w-10 items-center justify-center rounded-xl text-sm font-extrabold',
                        palette.iconBg,
                        palette.iconText
                      )}
                    >
                      {item.step}
                    </span>
                    <h3 className="text-base font-bold text-[#111827]">{item.title}</h3>
                    <p className="text-sm leading-relaxed text-[#64748B]">{item.description}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Dedicated Role Portals */}
      <section id="portals" className="bg-white py-14 sm:py-18">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <Badge variant="purple">Role-Based Access</Badge>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-[#111827]">
                Separate Sign-In Portals for Every Role
              </h2>
              <p className="mt-1 text-sm text-[#64748B]">
                Direct authenticated entry tailored for owners, chefs, waiters, and platform admins.
              </p>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href={APP_ROUTES.LOGIN}>View All Portals</Link>
            </Button>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {ROLE_PORTALS.map((portal) => {
              const Icon = portal.icon;
              const palette = ACCENT_STYLES[portal.accent];
              return (
                <Link key={portal.href} href={portal.href} className="group block h-full">
                  <Card
                    className={cn(
                      'card-surface-hover flex h-full flex-col border',
                      palette.surfaceBg,
                      palette.surfaceBorder
                    )}
                  >
                    <CardContent className="flex flex-1 flex-col justify-between gap-4 p-6">
                      <div className="space-y-3">
                        <div
                          className={cn(
                            'flex h-11 w-11 items-center justify-center rounded-xl',
                            palette.iconBg,
                            palette.iconText
                          )}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <h3 className="text-base font-bold text-[#111827]">{portal.title}</h3>
                        <p className="text-xs leading-relaxed text-[#475569]">{portal.subtitle}</p>
                      </div>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 text-xs font-bold',
                          palette.iconText
                        )}
                      >
                        Open Portal
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                      </span>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Interactive Foundation Screens */}
      <section
        id="panels"
        className="border-t border-[#E5E7EB]/80 bg-[#F8FAFC] py-14 sm:py-18"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <Badge variant="orange">Interactive Interfaces</Badge>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-[#111827]">
                Inspect Every Workspace Screen
              </h2>
              <p className="mt-1 text-sm text-[#64748B]">
                Navigate directly into each responsive interface built across Smart Restaurant OS.
              </p>
            </div>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {PREVIEW_PANELS.map((panel) => {
              const Icon = panel.icon;
              const palette = ACCENT_STYLES[panel.accent];

              return (
                <Link key={panel.href} href={panel.href} className="group block h-full">
                  <Card className="card-surface-hover flex h-full flex-col border-[#E5E7EB] bg-white">
                    <CardContent className="flex flex-1 flex-col justify-between gap-5 p-6 sm:p-7">
                      <div className="flex flex-col gap-3.5">
                        <div className="flex items-center justify-between gap-3">
                          <div
                            className={cn(
                              'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl',
                              palette.iconBg,
                              palette.iconText
                            )}
                          >
                            <Icon className="h-5 w-5" />
                          </div>
                          <span
                            className={cn(
                              'rounded-full px-3 py-0.5 text-xs font-semibold',
                              palette.badgeBg,
                              palette.badgeText
                            )}
                          >
                            {panel.badge}
                          </span>
                        </div>
                        <h3 className="mt-1 text-base font-bold text-[#111827] group-hover:text-[#EA580C]">
                          {panel.title}
                        </h3>
                        <p className="text-sm leading-relaxed text-[#64748B]">{panel.subtitle}</p>
                      </div>

                      <div className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-[#EA580C]">
                        Open Screen
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
