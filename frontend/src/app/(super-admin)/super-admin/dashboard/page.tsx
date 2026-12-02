'use client';

import { useQuery } from '@tanstack/react-query';
import { Activity, Building2, ShieldAlert, Users } from 'lucide-react';
import Link from 'next/link';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/dashboard/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PERMISSIONS } from '@/constants/permissions';
import { APP_ROUTES } from '@/constants/routes';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { adminService } from '@/services/admin.service';

export default function SuperAdminDashboardPage() {
  const { user } = useAuth();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: () => adminService.getDashboard(),
    enabled: Boolean(user?.isSuperAdmin),
  });

  return (
    <ProtectedRoute
      requireSuperAdmin
      requireActiveRestaurant={false}
      requiredPermissions={[PERMISSIONS.ADMIN_DASHBOARD_READ]}
    >
      <div className="space-y-6">
        <PageHeader
          title="SaaS Platform Overview"
          description="Monitor registered restaurants, platform users, and security audit activity."
          badge={<Badge variant="purple">SUPER_ADMIN</Badge>}
          actions={
            <>
              <Button variant="outline" size="sm" asChild>
                <Link href={APP_ROUTES.SUPER_ADMIN_RESTAURANTS}>Manage Restaurants</Link>
              </Button>
              <Button size="sm" asChild>
                <Link href={APP_ROUTES.SUPER_ADMIN_USERS}>Manage Users</Link>
              </Button>
            </>
          }
        />

        {isLoading ? (
          <LoadingState label="Loading platform telemetry..." />
        ) : error || !data ? (
          <ErrorState
            message={error ? extractApiErrorMessage(error) : undefined}
            onRetry={() => void refetch()}
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                title="Total Restaurants"
                value={String(data.metrics.totalRestaurants)}
                subtitle={`${data.metrics.activeRestaurants} active`}
                icon={Building2}
                accent="blue"
              />
              <StatCard
                title="Suspended Restaurants"
                value={String(data.metrics.suspendedRestaurants)}
                subtitle="Blocked from member access"
                icon={ShieldAlert}
                accent="red"
              />
              <StatCard
                title="Platform Users"
                value={String(data.metrics.totalUsers)}
                subtitle={`${data.metrics.activeUsers} active accounts`}
                icon={Users}
                accent="green"
              />
              <StatCard
                title="Active Memberships"
                value={String(data.metrics.totalMemberships)}
                subtitle="Across all restaurants"
                icon={Activity}
                accent="purple"
              />
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Recent Security Audit Logs</CardTitle>
                <CardDescription>
                  Latest authentication, onboarding, invitation, and administrative actions
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.recentAuditLogs.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No audit entries recorded yet.</p>
                ) : (
                  data.recentAuditLogs.map((log) => (
                    <div
                      key={log._id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-4 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <Badge variant="default">{log.action}</Badge>
                        <span className="font-medium text-[#111827]">{log.targetType}</span>
                      </div>
                      <span className="text-[#64748B]">
                        {new Date(log.timestamp).toLocaleString()}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}
