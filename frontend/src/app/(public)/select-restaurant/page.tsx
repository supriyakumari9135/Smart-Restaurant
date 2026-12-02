'use client';

import { ArrowRight, Building2, PlusCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { StatusBadge } from '@/components/common/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { APP_ROUTES } from '@/constants/routes';
import { extractApiErrorMessage } from '@/lib/api-client';
import { resolvePostAuthRoute, useAuth } from '@/lib/auth-provider';
import { membershipService } from '@/services/membership.service';

export default function SelectRestaurantPage() {
  const router = useRouter();
  const { memberships, activeMembership, setSession } = useAuth();
  const [switchingId, setSwitchingId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const handleSelect = async (restaurantId: string) => {
    setError(null);
    setSwitchingId(restaurantId);
    try {
      const session = await membershipService.switchMembership(restaurantId);
      setSession(session);
      router.push(resolvePostAuthRoute(session));
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSwitchingId(null);
    }
  };

  return (
    <ProtectedRoute requireActiveRestaurant={false}>
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[#F8FAFC] px-4 py-12">
        <div className="w-full max-w-2xl space-y-6">
          <div className="space-y-1 text-center">
            <Badge variant="purple">Multi-Restaurant Workspaces</Badge>
            <h1 className="text-2xl font-bold text-[#111827]">Select a Restaurant</h1>
            <p className="text-sm text-[#64748B]">
              Choose which authorized restaurant workspace to open in this session.
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#EF4444]">
              {error}
            </div>
          )}

          {memberships.length === 0 ? (
            <Card className="p-8 text-center">
              <CardContent className="space-y-4 p-0">
                <p className="text-sm text-[#64748B]">
                  You do not belong to an active restaurant yet.
                </p>
                <Button asChild>
                  <Link href={APP_ROUTES.ONBOARDING_RESTAURANT}>
                    <PlusCircle className="h-4 w-4" />
                    Start Restaurant Onboarding
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {memberships.map((m) => {
                const isCurrent = activeMembership?.restaurantId === m.restaurantId;
                return (
                  <Card key={m.id} className="card-surface-hover p-5">
                    <CardContent className="flex h-full flex-col justify-between gap-4 p-0">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
                            <Building2 className="h-5 w-5" />
                          </div>
                          <StatusBadge
                            status={m.restaurantStatus === 'ACTIVE' ? 'available' : 'cancelled'}
                            label={m.restaurantStatus}
                          />
                        </div>
                        <h2 className="text-base font-bold text-[#111827]">{m.restaurantName}</h2>
                        <div className="flex items-center gap-2">
                          <Badge variant="purple">{m.role}</Badge>
                          {isCurrent && <Badge variant="green">Active</Badge>}
                        </div>
                      </div>

                      <Button
                        type="button"
                        disabled={
                          switchingId !== null || m.restaurantStatus !== 'ACTIVE'
                        }
                        onClick={() => handleSelect(m.restaurantId)}
                        className="w-full"
                      >
                        {switchingId === m.restaurantId ? 'Switching...' : 'Open Workspace'}
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </ProtectedRoute>
  );
}
