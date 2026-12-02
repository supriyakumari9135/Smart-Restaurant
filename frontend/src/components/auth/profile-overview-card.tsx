'use client';

import { Mail, Phone, ShieldCheck, UserCircle2 } from 'lucide-react';
import { StatusBadge } from '@/components/common/status-badge';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/lib/auth-provider';

export function ProfileOverviewCard() {
  const { user, activeMembership, role, permissions } = useAuth();

  if (!user) return null;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-7">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle>Personal Account</CardTitle>
              <CardDescription>Verified identity and account security metadata</CardDescription>
            </div>
            <StatusBadge status={user.accountStatus === 'ACTIVE' ? 'connected' : 'pending'} label={user.accountStatus} />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4 rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-[#2563EB]">
              <UserCircle2 className="h-7 w-7" />
            </div>
            <div>
              <p className="text-base font-bold text-[#111827]">{user.name}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <Badge variant="purple">{role ?? 'USER'}</Badge>
                {user.emailVerified && <Badge variant="green">Email Verified</Badge>}
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#E5E7EB] p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
                <Mail className="h-3.5 w-3.5 text-[#2563EB]" />
                Email Address
              </p>
              <p className="mt-1 text-sm font-semibold text-[#111827]">{user.email}</p>
            </div>
            <div className="rounded-xl border border-[#E5E7EB] p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
                <Phone className="h-3.5 w-3.5 text-[#10B981]" />
                Phone Number
              </p>
              <p className="mt-1 text-sm font-semibold text-[#111827]">
                {user.phone || 'Not provided'}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle>Active Workspace Permissions</CardTitle>
          <CardDescription>
            {activeMembership
              ? `Permissions granted in ${activeMembership.restaurantName}`
              : 'Platform-level access grants'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {permissions.map((perm) => (
              <Badge key={perm} variant="neutral" className="gap-1">
                <ShieldCheck className="h-3 w-3 text-[#2563EB]" />
                {perm}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
