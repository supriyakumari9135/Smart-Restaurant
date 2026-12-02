'use client';

import { ProtectedRoute } from '@/components/auth/protected-route';
import { ChangePasswordCard } from '@/components/auth/change-password-card';
import { ProfileOverviewCard } from '@/components/auth/profile-overview-card';
import { PageHeader } from '@/components/common/page-header';
import { USER_ROLES } from '@/constants/roles';

export default function OwnerProfilePage() {
  return (
    <ProtectedRoute allowedRoles={[USER_ROLES.OWNER, USER_ROLES.MANAGER]}>
      <div className="space-y-6">
        <PageHeader
          title="My Profile"
          description="Inspect your verified account details, workspace permissions, and password security."
        />
        <ProfileOverviewCard />
        <ChangePasswordCard />
      </div>
    </ProtectedRoute>
  );
}
