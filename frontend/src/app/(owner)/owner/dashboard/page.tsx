'use client';

import {
  Building2,
  ChefHat,
  MailPlus,
  QrCode,
  ShieldCheck,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/dashboard/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PERMISSIONS } from '@/constants/permissions';
import { USER_ROLES } from '@/constants/roles';
import { APP_ROUTES } from '@/constants/routes';
import { useAuth } from '@/lib/auth-provider';

export default function AuthenticatedOwnerDashboardPage() {
  const { user, activeMembership, permissions, hasPermission } = useAuth();

  return (
    <ProtectedRoute
      allowedRoles={[USER_ROLES.OWNER, USER_ROLES.MANAGER]}
      requiredPermissions={[PERMISSIONS.DASHBOARD_READ]}
    >
      <div className="space-y-6">
        <PageHeader
          title={`Welcome, ${user?.name ?? 'Owner'}`}
          description={`Managing ${activeMembership?.restaurantName ?? 'your restaurant'} with strict tenant isolation.`}
          badge={<Badge variant="purple">{activeMembership?.role}</Badge>}
          actions={
            <>
              {hasPermission(PERMISSIONS.USERS_INVITE) && (
                <Button size="sm" asChild>
                  <Link href={APP_ROUTES.OWNER_INVITATIONS}>
                    <MailPlus className="h-4 w-4" />
                    Invite Staff
                  </Link>
                </Button>
              )}
              <Button variant="outline" size="sm" asChild>
                <Link href={APP_ROUTES.OWNER_RESTAURANT_PROFILE}>
                  <Building2 className="h-4 w-4 text-[#2563EB]" />
                  Restaurant Profile
                </Link>
              </Button>
            </>
          }
        />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Active Workspace"
            value={activeMembership?.restaurantName ?? '—'}
            subtitle={`Status: ${activeMembership?.restaurantStatus ?? 'ACTIVE'}`}
            icon={Building2}
            accent="blue"
          />
          <StatCard
            title="Your Role"
            value={activeMembership?.role ?? 'OWNER'}
            subtitle="Scoped from active membership"
            icon={ShieldCheck}
            accent="purple"
          />
          <StatCard
            title="Granted Permissions"
            value={String(permissions.length)}
            subtitle="Server-verified RBAC"
            icon={Users}
            accent="green"
          />
          <StatCard
            title="Phase 3+ Modules"
            value="Ready"
            subtitle="Tables, QR Menu & KDS next"
            icon={QrCode}
            accent="orange"
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Team &amp; Workspace Shortcuts</CardTitle>
              <CardDescription>
                Manage your restaurant profile, staff roles, invitations, and account security.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {hasPermission(PERMISSIONS.USERS_READ) && (
                <Link
                  href={APP_ROUTES.OWNER_TEAM}
                  className="rounded-2xl border border-[#E5E7EB] bg-white p-4 transition-colors hover:bg-[#F8FAFC]"
                >
                  <Users className="h-5 w-5 text-[#10B981]" />
                  <p className="mt-2 text-sm font-bold text-[#111827]">Team Directory</p>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    Review staff memberships, roles, and active status.
                  </p>
                </Link>
              )}
              {hasPermission(PERMISSIONS.USERS_INVITE) && (
                <Link
                  href={APP_ROUTES.OWNER_INVITATIONS}
                  className="rounded-2xl border border-[#E5E7EB] bg-white p-4 transition-colors hover:bg-[#F8FAFC]"
                >
                  <MailPlus className="h-5 w-5 text-[#F97316]" />
                  <p className="mt-2 text-sm font-bold text-[#111827]">Staff Invitations</p>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    Invite Managers, Kitchen staff, and Waiters securely.
                  </p>
                </Link>
              )}
              <Link
                href={APP_ROUTES.OWNER_RESTAURANT_PROFILE}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-4 transition-colors hover:bg-[#F8FAFC]"
              >
                <Building2 className="h-5 w-5 text-[#2563EB]" />
                <p className="mt-2 text-sm font-bold text-[#111827]">Restaurant Profile</p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Update restaurant contact info, address, and subscription tier.
                </p>
              </Link>
              <Link
                href={APP_ROUTES.PREVIEW_DASHBOARD}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-4 transition-colors hover:bg-[#F8FAFC]"
              >
                <ChefHat className="h-5 w-5 text-[#8B5CF6]" />
                <p className="mt-2 text-sm font-bold text-[#111827]">Phase 1 UI Previews</p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  View sample analytics, KDS, QR menu, and table designs.
                </p>
              </Link>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Phase 2 Security Status</CardTitle>
              <CardDescription>Active protections for {activeMembership?.restaurantName}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs text-[#64748B]">
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                <p className="font-semibold text-[#111827]">Tenant ID Scope</p>
                <p className="mt-0.5 font-mono text-[11px]">{activeMembership?.restaurantId}</p>
              </div>
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                <p className="font-semibold text-[#111827]">Authoritative Backend RBAC</p>
                <p className="mt-0.5">
                  Every API call verifies your database membership and active restaurant status.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </ProtectedRoute>
  );
}
