import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChefHat,
  CreditCard,
  Layers,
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
    title: 'Customer QR Ordering',
    description:
      'Instant mobile web menus from table QR scans with live cart updates and zero app downloads.',
    icon: QrCode,
    accent: 'purple',
  },
  {
    title: 'Owner Analytics Suite',
    description:
      'Revenue velocity, average order value, table occupancy, and dish performance across branches.',
    icon: BarChart3,
    accent: 'blue',
  },
  {
    title: 'Kitchen Display System (KDS)',
    description:
      'High-contrast ticket columns (New, Preparing, Ready) with prep timers and rush priorities.',
    icon: ChefHat,
    accent: 'orange',
  },
  {
    title: 'Table & Floor Control',
    description:
      'Color-coded floor statuses, capacity tracking, and per-table QR assignment at a glance.',
    icon: Layers,
    accent: 'green',
  },
  {
    title: 'Waiter & Staff Workflow',
    description:
      'Mobile-first service requests, table check-ins, and coordinated runner handoffs.',
    icon: Users,
    accent: 'pink',
  },
  {
    title: 'Billing, SaaS & Multi-Tenant Core',
    description:
      'Strict restaurantId tenant isolation, RBAC security, payment readiness, and super-admin control.',
    icon: CreditCard,
    accent: 'yellow',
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
    title: 'Login Portal UI',
    subtitle: 'Validated login form with password toggle & remember-me flow',
    href: APP_ROUTES.LOGIN,
    badge: 'Auth Foundation',
    accent: 'purple',
    icon: ShieldCheck,
  },
];

export default function LandingPage() {
  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 lg:px-8 lg:pb-24 lg:pt-20">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="space-y-7 lg:col-span-6">
            <Badge variant="default" className="px-3 py-1 text-xs">
              <Sparkles className="h-3.5 w-3.5" />
              Phase 1 Foundation &amp; Multi-Tenant SaaS Architecture
            </Badge>

            <h1 className="text-4xl font-extrabold tracking-tight text-[#111827] sm:text-5xl lg:leading-[1.1]">
              The Operating System for{' '}
              <span className="text-[#2563EB]">Modern Restaurants</span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[#64748B] sm:text-lg">
              Smart Restaurant OS unifies table QR ordering, kitchen display workflows, waiter
              coordination, billing, and multi-branch analytics inside one pure, fast,
              multi-tenant platform.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Button size="lg" asChild>
                <Link href={APP_ROUTES.OWNER_DASHBOARD}>
                  Explore Owner Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href={APP_ROUTES.CUSTOMER_MENU}>Open QR Menu Preview</Link>
              </Button>
              <Button size="lg" variant="ghost" asChild>
                <Link href={APP_ROUTES.LOGIN}>Sign In</Link>
              </Button>
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-[#E5E7EB] pt-6">
              <div>
                <p className="text-2xl font-bold text-[#111827]">6</p>
                <p className="text-xs font-medium text-[#64748B]">UI Panel Foundations</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-[#2563EB]">Multi-Tenant</p>
                <p className="text-xs font-medium text-[#64748B]">Strict restaurantId Scope</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-[#10B981]">Socket.IO</p>
                <p className="text-xs font-medium text-[#64748B]">Realtime Room Ready</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative rounded-3xl border border-[#E5E7EB] bg-[#F8FAFC] p-3 sm:p-5 shadow-[0_18px_40px_-15px_rgba(37,99,235,0.14)]">
              <Image
                src="/illustrations/platform-hero.svg"
                alt="Smart Restaurant OS Platform Preview"
                width={640}
                height={480}
                priority
                className="h-auto w-full rounded-2xl border border-[#E5E7EB] bg-white"
              />
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#111827]">
                  <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                  Express + TS API
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#111827]">
                  <CheckCircle2 className="h-4 w-4 text-[#8B5CF6]" />
                  MongoDB Atlas Ready
                </div>
                <div className="col-span-2 flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#111827] sm:col-span-1">
                  <CheckCircle2 className="h-4 w-4 text-[#F97316]" />
                  Responsive Panels
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section id="features" className="border-y border-[#E5E7EB] bg-[#F8FAFC] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="purple">Modular Architecture</Badge>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-[#111827]">
              Built for Every Role in Hospitality
            </h2>
            <p className="mt-2 text-sm text-[#64748B] sm:text-base">
              Cleanly separated modules ready to scale from single-venue bistros to multi-brand
              SaaS franchises.
            </p>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PLATFORM_CAPABILITIES.map((feature) => {
              const Icon = feature.icon;
              const palette = ACCENT_STYLES[feature.accent];

              return (
                <Card key={feature.title} className="card-surface-hover">
                  <CardContent className="space-y-3 p-6">
                    <div
                      className={cn(
                        'flex h-11 w-11 items-center justify-center rounded-2xl',
                        palette.iconBg,
                        palette.iconText
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-base font-bold text-[#111827]">{feature.title}</h3>
                    <p className="text-sm leading-relaxed text-[#64748B]">
                      {feature.description}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Interactive Panel Previews */}
      <section id="panels" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <Badge variant="orange">Phase 1 UI Previews</Badge>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#111827]">
              Inspect Every Foundation Screen
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              Navigate directly into each responsive interface built with our reusable component
              library.
            </p>
          </div>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {PREVIEW_PANELS.map((panel) => {
            const Icon = panel.icon;
            const palette = ACCENT_STYLES[panel.accent];

            return (
              <Link key={panel.href} href={panel.href} className="group block">
                <Card className="card-surface-hover h-full">
                  <CardContent className="flex h-full flex-col justify-between gap-5 p-6">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div
                          className={cn(
                            'flex h-11 w-11 items-center justify-center rounded-2xl',
                            palette.iconBg,
                            palette.iconText
                          )}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                            palette.badgeBg,
                            palette.badgeText
                          )}
                        >
                          {panel.badge}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-[#111827] group-hover:text-[#2563EB]">
                        {panel.title}
                      </h3>
                      <p className="text-sm text-[#64748B]">{panel.subtitle}</p>
                    </div>

                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB]">
                      Open Preview
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
