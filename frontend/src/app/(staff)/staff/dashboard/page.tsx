'use client';

import { Bell, ClipboardList, ShieldCheck, Utensils } from 'lucide-react';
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

export default function StaffDashboardPage() {
  const { user, activeMembership } = useAuth();

  return (
    <ProtectedRoute
      allowedRoles={[USER_ROLES.WAITER, USER_ROLES.MANAGER, USER_ROLES.OWNER]}
      requiredPermissions={[PERMISSIONS.STAFF_READ]}
    >
      <div className="space-y-5">
        <PageHeader
          title={`Floor Shift — ${user?.name ?? 'Waiter'}`}
          description={`Assigned workspace: ${activeMembership?.restaurantName ?? 'Restaurant'}`}
          badge={<Badge variant="orange">{activeMembership?.role}</Badge>}
          actions={
            <Button variant="outline" size="sm" asChild>
              <Link href={APP_ROUTES.STAFF_PROFILE}>My Profile</Link>
            </Button>
          }
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <StatCard
            title="Active Venue"
            value={activeMembership?.restaurantName ?? '—'}
            subtitle="Verified tenant context"
            icon={Utensils}
            accent="blue"
          />
          <StatCard
            title="Service Queue"
            value="Phase 3 Ready"
            subtitle="Live table & service requests next"
            icon={Bell}
            accent="orange"
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-[#10B981]" />
              Waiter Panel Foundation
            </CardTitle>
            <CardDescription>
              Mobile-first floor workflow authorized for {activeMembership?.role}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-[#64748B]">
            <div className="flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3">
              <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
              <span>
                Waiter accounts are blocked from owner billing, staff invitations, and platform
                admin controls.
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
