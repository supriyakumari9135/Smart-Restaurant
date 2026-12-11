'use client';

import { ProtectedRoute } from '@/components/auth/protected-route';
import { ChangePasswordCard } from '@/components/auth/change-password-card';
import { ProfileOverviewCard } from '@/components/auth/profile-overview-card';
import { PageHeader } from '@/components/common/page-header';
import { OrderSoundSettingsCard } from '@/components/notifications/order-sound-settings-card';
import { USER_ROLES } from '@/constants/roles';

export default function StaffProfilePage() {
  return (
    <ProtectedRoute
      allowedRoles={[USER_ROLES.WAITER, USER_ROLES.KITCHEN, USER_ROLES.MANAGER, USER_ROLES.OWNER]}
    >
      <div className="space-y-6">
        <PageHeader
          title="Staff Profile"
          description="Your restaurant membership details and password security."
        />
        <ProfileOverviewCard />
        <OrderSoundSettingsCard />
        <ChangePasswordCard />
      </div>
    </ProtectedRoute>
  );
}
