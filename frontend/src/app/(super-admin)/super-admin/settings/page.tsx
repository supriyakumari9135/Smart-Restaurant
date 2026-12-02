'use client';

import { ShieldCheck } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ChangePasswordCard } from '@/components/auth/change-password-card';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PERMISSIONS } from '@/constants/permissions';

export default function SuperAdminSettingsPage() {
  return (
    <ProtectedRoute
      requireSuperAdmin
      requireActiveRestaurant={false}
      requiredPermissions={[PERMISSIONS.ADMIN_SETTINGS_MANAGE]}
    >
      <div className="space-y-6">
        <PageHeader
          title="Platform Settings & Security"
          description="Global SaaS configuration, Super Admin provisioning policy, and credential security."
          badge={<Badge variant="purple">Platform Admin</Badge>}
        />

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#2563EB]" />
              Super Admin Provisioning Policy
            </CardTitle>
            <CardDescription>
              Super Admin accounts cannot be created via public signup or restaurant invitations.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-[#64748B]">
            Use the backend CLI bootstrap script (`npm run seed:super-admin`) with environment-provided
            credentials to provision additional platform administrators safely.
          </CardContent>
        </Card>

        <ChangePasswordCard />
      </div>
    </ProtectedRoute>
  );
}
