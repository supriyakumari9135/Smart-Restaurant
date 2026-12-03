'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  ChefHat,
  CreditCard,
  Crown,
  IndianRupee,
  Layers,
  Plus,
  ShieldCheck,
  Smartphone,
  Store,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PERMISSIONS } from '@/constants/permissions';
import { APP_ROUTES } from '@/constants/routes';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { adminService } from '@/services/admin.service';

const PLAN_COLORS: Record<string, string> = {
  TRIAL: '#F59E0B',
  STARTER: '#2563EB',
  GROWTH: '#10B981',
  ENTERPRISE: '#8B5CF6',
};

const PLATFORM_FEATURES = [
  'Multi-Restaurant SaaS',
  'QR Menu & Customer Ordering',
  'Kitchen Display (KDS)',
  'Staff & Table Management',
  'Billing & Online Payments',
  'Analytics & Reports',
  'Multi-Role Access Control',
];

const PLATFORM_ROLES = [
  {
    name: 'Super Admin',
    desc: 'Platform governance, plans, users & audits',
    href: APP_ROUTES.SUPER_ADMIN_ROLES,
    bg: 'bg-[#FDF2F8] border-pink-200/80',
    iconBg: 'bg-pink-100 text-[#DB2777]',
    icon: ShieldCheck,
  },
  {
    name: 'Owner',
    desc: 'Full restaurant & billing control',
    href: APP_ROUTES.LOGIN_OWNER,
    bg: 'bg-[#EFF6FF] border-blue-200/80',
    iconBg: 'bg-blue-100 text-[#2563EB]',
    icon: Building2,
  },
  {
    name: 'Manager',
    desc: 'Operations with configurable permissions',
    href: APP_ROUTES.LOGIN_OWNER,
    bg: 'bg-[#ECFDF5] border-emerald-200/80',
    iconBg: 'bg-emerald-100 text-[#059669]',
    icon: Users,
  },
  {
    name: 'Kitchen (KDS)',
    desc: 'Live orders, prep timers & delays',
    href: APP_ROUTES.LOGIN_KITCHEN,
    bg: 'bg-[#FFF6EE] border-orange-200/80',
    iconBg: 'bg-orange-100 text-[#EA580C]',
    icon: ChefHat,
  },
  {
    name: 'Waiter / Staff',
    desc: 'Service requests & floor tasks',
    href: APP_ROUTES.LOGIN_STAFF,
    bg: 'bg-[#F5F3FF] border-purple-200/80',
    iconBg: 'bg-purple-100 text-[#7C3AED]',
    icon: Layers,
  },
  {
    name: 'Customer',
    desc: 'Scan QR, order, pay & review',
    href: APP_ROUTES.CUSTOMER_MENU,
    bg: 'bg-[#FEFCEB] border-amber-200/80',
    iconBg: 'bg-amber-100 text-[#D97706]',
    icon: Smartphone,
  },
];

export default function SuperAdminDashboardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [range, setRange] = React.useState<'today' | '7d' | '30d' | '6m' | 'all'>('30d');
  const [addModalOpen, setAddModalOpen] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);

  // Add Restaurant modal state
  const [restName, setRestName] = React.useState('');
  const [restEmail, setRestEmail] = React.useState('');
  const [restPhone, setRestPhone] = React.useState('+91 9876543210');
  const [restType, setRestType] = React.useState('Casual Dining');
  const [ownerName, setOwnerName] = React.useState('');
  const [ownerEmail, setOwnerEmail] = React.useState('');
  const [ownerPassword, setOwnerPassword] = React.useState('');
  const [city, setCity] = React.useState('Bengaluru');
  const [street, setStreet] = React.useState('100 Feet Road');
  const [planCode, setPlanCode] = React.useState<'TRIAL' | 'STARTER' | 'GROWTH' | 'ENTERPRISE'>(
    'GROWTH'
  );

  const dashboardQuery = useQuery({
    queryKey: ['admin', 'dashboard', range],
    queryFn: () => adminService.getDashboard(range),
    enabled: Boolean(user?.isSuperAdmin),
  });

  const createRestMutation = useMutation({
    mutationFn: () =>
      adminService.createRestaurant({
        name: restName,
        email: restEmail,
        phone: restPhone,
        restaurantType: restType,
        street,
        city,
        state: 'KA',
        postalCode: '560001',
        country: 'India',
        ownerName,
        ownerEmail,
        ownerPassword: ownerPassword || undefined,
        planCode,
      }),
    onSuccess: async () => {
      setAddModalOpen(false);
      setCreateError(null);
      setRestName('');
      setRestEmail('');
      setOwnerName('');
      setOwnerEmail('');
      setOwnerPassword('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'restaurants'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'sidebar-telemetry'] }),
      ]);
    },
    onError: (e) => setCreateError(extractApiErrorMessage(e)),
  });

  const data = dashboardQuery.data;

  return (
    <ProtectedRoute
      requireSuperAdmin
      requireActiveRestaurant={false}
      requiredPermissions={[PERMISSIONS.ADMIN_DASHBOARD_READ]}
    >
      <div className="space-y-6">
        {/* Page Title & Range Dropdown */}
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#111827]">
              Super Admin Dashboard
            </h1>
            <p className="text-sm text-[#64748B]">
              Complete real-time control of your Smart Restaurant OS SaaS platform
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={range}
              onChange={(e) =>
                setRange(e.target.value as 'today' | '7d' | '30d' | '6m' | 'all')
              }
              aria-label="Dashboard date range"
              className="h-9 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#111827] shadow-2xs"
            >
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="6m">Last 6 Months</option>
              <option value="all">All Time</option>
            </select>
            <Button variant="orange" size="sm" onClick={() => setAddModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Add Restaurant
            </Button>
          </div>
        </div>

        {dashboardQuery.isLoading ? (
          <LoadingState label="Loading live platform telemetry..." />
        ) : dashboardQuery.error || !data ? (
          <ErrorState
            message={dashboardQuery.error ? extractApiErrorMessage(dashboardQuery.error) : undefined}
            onRetry={() => void dashboardQuery.refetch()}
          />
        ) : (
          <>
            {/* Top Row: 4 Colorful KPI Cards + Platform at a Glance */}
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="grid gap-4 sm:grid-cols-2 lg:col-span-9 xl:grid-cols-4">
                <Card className="border-[#D4E6FF] bg-[#F0F7FF] shadow-xs">
                  <CardContent className="flex items-center gap-3.5 p-5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#DBEAFE] text-[#2563EB]">
                      <Store className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#475569]">Total Restaurants</p>
                      <p className="text-2xl font-extrabold text-[#111827]">
                        {data.metrics.totalRestaurants}
                      </p>
                      <p className="text-[11px] font-medium text-[#2563EB]">
                        {data.metrics.pendingOnboardingRestaurants} pending onboarding
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-[#C9F2DE] bg-[#EFFCF5] shadow-xs">
                  <CardContent className="flex items-center gap-3.5 p-5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#D1FAE5] text-[#059669]">
                      <CheckCircle2 className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#475569]">Active Restaurants</p>
                      <p className="text-2xl font-extrabold text-[#111827]">
                        {data.metrics.activeRestaurants}
                      </p>
                      <p className="text-[11px] font-medium text-[#059669]">
                        {data.metrics.suspendedRestaurants} suspended
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-[#FDE1C8] bg-[#FFF6EE] shadow-xs">
                  <CardContent className="flex items-center gap-3.5 p-5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFE8D6] text-[#EA580C]">
                      <IndianRupee className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#475569]">Collected Revenue</p>
                      <p className="text-2xl font-extrabold text-[#111827]">
                        {data.metrics.platformRevenue.toLocaleString(undefined, {
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 2,
                        })}
                      </p>
                      <p className="text-[11px] font-medium text-[#EA580C]">
                        {data.metrics.totalOrders} orders in range
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-[#E2D9FE] bg-[#F5F2FF] shadow-xs">
                  <CardContent className="flex items-center gap-3.5 p-5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EDE9FE] text-[#7C3AED]">
                      <Users className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#475569]">Platform Users</p>
                      <p className="text-2xl font-extrabold text-[#111827]">
                        {data.metrics.totalUsers}
                      </p>
                      <p className="text-[11px] font-medium text-[#7C3AED]">
                        {data.metrics.totalMemberships} active staff seats
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Platform at a Glance */}
              <Card className="border-orange-200/70 bg-[#FFF9F2] lg:col-span-3">
                <CardContent className="space-y-2.5 p-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
                    <Crown className="h-4 w-4 text-[#F59E0B]" />
                    Platform at a Glance
                  </div>
                  <div className="space-y-1.5">
                    {PLATFORM_FEATURES.map((feat) => (
                      <div key={feat} className="flex items-center gap-2 text-xs text-[#334155]">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Middle Row: Platform Growth Chart + Restaurants by Plan Donut */}
            <div className="grid gap-5 lg:grid-cols-12">
              <Card className="bg-white lg:col-span-7">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Platform Growth (Last 6 Months)</CardTitle>
                    <CardDescription>
                      Real new restaurants, registered users, and settled payments per month
                    </CardDescription>
                  </div>
                  <div className="hidden items-center gap-3 text-[11px] font-semibold sm:flex">
                    <span className="flex items-center gap-1 text-[#2563EB]">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
                      Restaurants
                    </span>
                    <span className="flex items-center gap-1 text-[#8B5CF6]">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#8B5CF6]" />
                      Users
                    </span>
                    <span className="flex items-center gap-1 text-[#F97316]">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#F97316]" />
                      Revenue
                    </span>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="h-[240px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={data.growthSeries}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis
                          yAxisId="right"
                          orientation="right"
                          tick={{ fontSize: 11, fill: '#EA580C' }}
                        />
                        <Tooltip />
                        <Bar
                          yAxisId="left"
                          dataKey="restaurants"
                          name="Restaurants"
                          fill="#2563EB"
                          radius={[5, 5, 0, 0]}
                        />
                        <Bar
                          yAxisId="left"
                          dataKey="users"
                          name="Users"
                          fill="#8B5CF6"
                          radius={[5, 5, 0, 0]}
                        />
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="revenue"
                          name="Settled Revenue"
                          stroke="#F97316"
                          strokeWidth={2.5}
                          dot={{ r: 4 }}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-white lg:col-span-5">
                <CardHeader>
                  <CardTitle>Restaurants by Plan</CardTitle>
                  <CardDescription>
                    Live SaaS subscription distribution across {data.metrics.totalRestaurants} tenants
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid items-center gap-4 sm:grid-cols-2">
                  <div className="relative h-[200px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={
                            data.metrics.totalRestaurants > 0
                              ? data.planDistribution
                              : [{ planCode: 'TRIAL', count: 1 }]
                          }
                          dataKey="count"
                          nameKey="planCode"
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={78}
                          paddingAngle={3}
                        >
                          {data.planDistribution.map((entry) => (
                            <Cell
                              key={entry.planCode}
                              fill={PLAN_COLORS[entry.planCode] ?? '#94A3B8'}
                            />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-xl font-extrabold text-[#111827]">
                        {data.metrics.totalRestaurants}
                      </span>
                      <span className="text-[11px] font-medium text-[#64748B]">Total</span>
                    </div>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {data.planDistribution.map((p) => (
                      <div key={p.planCode} className="flex items-center justify-between">
                        <span className="flex items-center gap-2 font-semibold text-[#111827]">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: PLAN_COLORS[p.planCode] ?? '#94A3B8' }}
                          />
                          {p.planCode}
                        </span>
                        <span className="font-semibold text-[#64748B]">
                          {p.count} ({p.percentage}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Bottom Operational Grid: Recent Restaurants + Activity Feed + Quick Actions */}
            <div className="grid gap-5 lg:grid-cols-12">
              <Card className="bg-white lg:col-span-5">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Recent Restaurants</CardTitle>
                    <CardDescription>Newest tenant workspaces registered</CardDescription>
                  </div>
                  <Link
                    href={APP_ROUTES.SUPER_ADMIN_RESTAURANTS}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                  >
                    View All <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {data.recentRestaurants.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#64748B]">
                      No restaurants registered yet.
                    </p>
                  ) : (
                    data.recentRestaurants.map((rest) => (
                      <div
                        key={rest.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#111827]">{rest.name}</p>
                          <p className="truncate text-[11px] text-[#64748B]">
                            Owner: {rest.ownerName} · {new Date(rest.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Badge variant="purple">{rest.plan}</Badge>
                          <Badge variant={rest.status === 'ACTIVE' ? 'green' : 'red'}>
                            {rest.status}
                          </Badge>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card className="bg-white lg:col-span-4">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Recent Platform Activity</CardTitle>
                    <CardDescription>Real audit trail events</CardDescription>
                  </div>
                  <Link
                    href={APP_ROUTES.SUPER_ADMIN_AUDIT_LOGS}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                  >
                    View All <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {data.recentAuditLogs.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#64748B]">
                      No recent platform activity logged.
                    </p>
                  ) : (
                    data.recentAuditLogs.slice(0, 5).map((log) => (
                      <div
                        key={log._id}
                        className="flex items-start justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#111827]">{log.action}</p>
                          <p className="truncate text-[11px] text-[#64748B]">
                            {log.restaurantId?.name ?? log.targetType} ·{' '}
                            {log.actorUserId?.name ?? 'System'}
                          </p>
                        </div>
                        <span className="shrink-0 text-[10px] text-[#94A3B8]">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card className="bg-white lg:col-span-3">
                <CardHeader>
                  <CardTitle className="flex items-center gap-1.5">
                    <Zap className="h-4 w-4 text-[#2563EB]" />
                    Quick Actions
                  </CardTitle>
                  <CardDescription>Launch administrative actions</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setAddModalOpen(true)}
                    className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#D4E6FF] bg-[#F0F7FF] p-4 text-center text-xs font-bold text-[#111827] transition-transform hover:-translate-y-0.5"
                  >
                    <Building2 className="h-5 w-5 text-[#2563EB]" />
                    Add Restaurant
                  </button>

                  <Link
                    href={APP_ROUTES.SUPER_ADMIN_PLANS}
                    className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#E2D9FE] bg-[#F5F2FF] p-4 text-center text-xs font-bold text-[#111827] transition-transform hover:-translate-y-0.5"
                  >
                    <CreditCard className="h-5 w-5 text-[#7C3AED]" />
                    Create Plan
                  </Link>

                  <Link
                    href={APP_ROUTES.SUPER_ADMIN_USERS}
                    className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#D4E6FF] bg-[#EFF6FF] p-4 text-center text-xs font-bold text-[#111827] transition-transform hover:-translate-y-0.5"
                  >
                    <UserPlus className="h-5 w-5 text-[#2563EB]" />
                    Manage Users
                  </Link>

                  <Link
                    href={APP_ROUTES.SUPER_ADMIN_ANALYTICS}
                    className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#FBCFE8] bg-[#FDF2F8] p-4 text-center text-xs font-bold text-[#111827] transition-transform hover:-translate-y-0.5"
                  >
                    <BarChart3 className="h-5 w-5 text-[#DB2777]" />
                    View Reports
                  </Link>
                </CardContent>
              </Card>
            </div>

            {/* Bottom Strip: All Platform Roles & Modules */}
            <Card className="border-[#E5E7EB] bg-white">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center justify-between text-base">
                  <span>All Platform Roles &amp; Modules</span>
                  <Link
                    href={APP_ROUTES.SUPER_ADMIN_ROLES}
                    className="text-xs font-semibold text-[#2563EB] hover:underline"
                  >
                    Inspect Permissions Matrix →
                  </Link>
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
                {PLATFORM_ROLES.map((role) => {
                  const Icon = role.icon;
                  return (
                    <Link
                      key={role.name}
                      href={role.href}
                      className={`group flex flex-col gap-2 rounded-2xl border p-3.5 transition-transform hover:-translate-y-0.5 ${role.bg}`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-xl ${role.iconBg}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="text-xs font-bold text-[#111827]">{role.name}</span>
                      </div>
                      <p className="text-[11px] leading-snug text-[#475569]">{role.desc}</p>
                    </Link>
                  );
                })}
              </CardContent>
            </Card>
          </>
        )}

        {/* Provision New Restaurant Modal */}
        <Dialog open={addModalOpen} onOpenChange={setAddModalOpen}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Provision New Restaurant Workspace</DialogTitle>
              <DialogDescription>
                Create a restaurant tenant, link or create an active owner account, and assign an
                initial SaaS plan.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold">Restaurant Name</label>
                <input
                  value={restName}
                  onChange={(e) => setRestName(e.target.value)}
                  placeholder="Spice Heritage"
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Restaurant Email</label>
                <input
                  type="email"
                  value={restEmail}
                  onChange={(e) => setRestEmail(e.target.value)}
                  placeholder="contact@spiceheritage.com"
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Phone</label>
                <input
                  value={restPhone}
                  onChange={(e) => setRestPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Cuisine / Category</label>
                <input
                  value={restType}
                  onChange={(e) => setRestType(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Street Address</label>
                <input
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">City</label>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Owner Full Name</label>
                <input
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Amit Verma"
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Owner Email</label>
                <input
                  type="email"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="amit@spiceheritage.com"
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">
                  Owner Password (if new user, min 8 chars)
                </label>
                <input
                  type="password"
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  placeholder="StrongPass123!"
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Initial Plan</label>
                <select
                  value={planCode}
                  onChange={(e) =>
                    setPlanCode(e.target.value as 'TRIAL' | 'STARTER' | 'GROWTH' | 'ENTERPRISE')
                  }
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
                >
                  <option value="TRIAL">TRIAL</option>
                  <option value="STARTER">STARTER</option>
                  <option value="GROWTH">GROWTH</option>
                  <option value="ENTERPRISE">ENTERPRISE</option>
                </select>
              </div>
            </div>
            {createError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#EF4444]">
                {createError}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAddModalOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="orange"
                disabled={
                  !restName.trim() ||
                  !restEmail.trim() ||
                  !ownerEmail.trim() ||
                  createRestMutation.isPending
                }
                onClick={() => createRestMutation.mutate()}
              >
                Create Restaurant
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </ProtectedRoute>
  );
}
