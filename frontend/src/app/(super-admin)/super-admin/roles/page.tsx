'use client';

import { useQuery } from '@tanstack/react-query';
import { Shield } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PERMISSIONS } from '@/constants/permissions';
import { extractApiErrorMessage } from '@/lib/api-client';
import { adminService } from '@/services/admin.service';

export default function SuperAdminRolesPage() {
  const rolesQuery = useQuery({
    queryKey: ['admin', 'roles-matrix'],
    queryFn: () => adminService.getRolesMatrix(),
  });

  return (
    <ProtectedRoute
      requireSuperAdmin
      requireActiveRestaurant={false}
      requiredPermissions={[PERMISSIONS.ADMIN_USERS_READ]}
    >
      <div className="space-y-6">
        <PageHeader
          title="Roles & Permissions Matrix"
          description="Authoritative backend RBAC definitions and active account counts across all 6 platform roles."
          badge={<Badge variant="purple">RBAC Enforced</Badge>}
        />

        {rolesQuery.isLoading ? (
          <LoadingState variant="skeleton" rows={4} />
        ) : rolesQuery.error || !rolesQuery.data ? (
          <ErrorState
            message={rolesQuery.error ? extractApiErrorMessage(rolesQuery.error) : undefined}
            onRetry={() => void rolesQuery.refetch()}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {rolesQuery.data.roles.map((r) => (
              <Card key={r.role} className="flex flex-col justify-between bg-white">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Shield className="h-4 w-4 text-[#2563EB]" />
                      <CardTitle>{r.role}</CardTitle>
                    </div>
                    <Badge variant="default">
                      {r.role === 'CUSTOMER' ? 'Public QR Session' : `${r.activeAccounts} Active`}
                    </Badge>
                  </div>
                  <CardDescription>
                    <strong>{r.scope}:</strong> {r.description}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-1.5">
                    {r.permissions.map((perm) => (
                      <Badge key={perm} variant="neutral" className="font-mono text-[10px]">
                        {perm}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
