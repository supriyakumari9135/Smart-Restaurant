'use client';

import { ChefHat, Clock, ExternalLink, ShieldCheck } from 'lucide-react';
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

export default function ProtectedKitchenDashboardPage() {
  const { user, activeMembership, logout } = useAuth();

  return (
    <ProtectedRoute
      allowedRoles={[USER_ROLES.KITCHEN, USER_ROLES.MANAGER, USER_ROLES.OWNER]}
      requiredPermissions={[PERMISSIONS.KITCHEN_READ]}
    >
      <div className="space-y-6">
        <PageHeader
          title={`Kitchen Station — ${activeMembership?.restaurantName ?? 'KDS'}`}
          description={`Signed in as ${user?.name ?? 'Kitchen Staff'} (${activeMembership?.role}).`}
          badge={<Badge variant="orange">Authenticated KDS</Badge>}
          actions={
            <>
              <Button variant="outline" size="sm" asChild>
                <Link href={APP_ROUTES.KITCHEN}>
                  <ExternalLink className="h-4 w-4" />
                  View Phase 1 KDS UI Preview
                </Link>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void logout();
                }}
              >
                Sign Out
              </Button>
            </>
          }
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            title="Station Access"
            value={activeMembership?.role ?? 'KITCHEN'}
            subtitle={activeMembership?.restaurantName}
            icon={ChefHat}
            accent="orange"
          />
          <StatCard
            title="Real-Time Socket Room"
            value="Prepared"
            subtitle={`restaurant:${activeMembership?.restaurantId ?? 'tenant'}:kitchen`}
            icon={Clock}
            accent="blue"
          />
          <StatCard
            title="Tenant Isolation"
            value="Enforced"
            subtitle="Only sees active restaurant tickets"
            icon={ShieldCheck}
            accent="green"
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Kitchen Display System Ready for Phase 3+ Orders</CardTitle>
            <CardDescription>
              Authentication, role authorization (`kitchen:read`), and tenant isolation are active.
              Live order tickets will stream here when the Order &amp; KDS modules are enabled.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-[#64748B]">
            Kitchen accounts are prevented by backend RBAC from reading restaurant team management
            lists, issuing invitations, or accessing other restaurants.
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
