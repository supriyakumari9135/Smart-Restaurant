'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, FileCheck2, RotateCcw, ShieldCheck, XCircle } from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PERMISSIONS } from '@/constants/permissions';
import { extractApiErrorMessage } from '@/lib/api-client';
import { adminService } from '@/services/admin.service';

export default function SuperAdminOnboardingPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = React.useState<'ALL' | 'INCOMPLETE' | 'COMPLETED'>('ALL');
  const [actionError, setActionError] = React.useState<string | null>(null);

  const restQuery = useQuery({
    queryKey: ['admin', 'restaurants', 'onboarding'],
    queryFn: () => adminService.listRestaurants({ limit: 100 }),
  });

  const pendingAccountsQuery = useQuery({
    queryKey: ['admin', 'users', 'pending-verification'],
    queryFn: () =>
      adminService.listUsers({ status: 'PENDING_VERIFICATION', limit: 100 }),
  });

  const accountReviewMutation = useMutation({
    mutationFn: ({
      userId,
      decision,
      note,
    }: {
      userId: string;
      decision: 'APPROVE' | 'REJECT';
      note?: string;
    }) => adminService.reviewUserRegistration(userId, { decision, note }),
    onSuccess: async () => {
      setActionError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'users'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
      ]);
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const onboardingMutation = useMutation({
    mutationFn: ({
      id,
      onboardingStatus,
      restaurantStatus,
    }: {
      id: string;
      onboardingStatus: 'COMPLETED' | 'INCOMPLETE';
      restaurantStatus?: 'ACTIVE' | 'SUSPENDED';
    }) =>
      adminService.updateRestaurantOnboarding(id, {
        onboardingStatus,
        restaurantStatus,
      }),
    onSuccess: async () => {
      setActionError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'restaurants'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'sidebar-telemetry'] }),
      ]);
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const items = (restQuery.data?.items ?? []).filter((r) =>
    filter === 'ALL' ? true : r.onboardingStatus === filter
  );
  const pendingCount = (restQuery.data?.items ?? []).filter(
    (r) => r.onboardingStatus === 'INCOMPLETE'
  ).length;

  return (
    <ProtectedRoute
      requireSuperAdmin
      requireActiveRestaurant={false}
      requiredPermissions={[PERMISSIONS.ADMIN_RESTAURANTS_MANAGE]}
    >
      <div className="space-y-6">
        <PageHeader
          title="Restaurant Onboarding & Approvals"
          description="Verify new restaurant setups, approve onboarding completion, or place incomplete accounts on hold."
          badge={<Badge variant={pendingCount > 0 ? 'orange' : 'green'}>{pendingCount} Pending</Badge>}
        />

        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#EF4444]">
            {actionError}
          </div>
        )}

        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
                <h2 className="text-sm font-bold text-[#111827]">
                  Pending Account Verification Requests
                </h2>
              </div>
              <Badge
                variant={(pendingAccountsQuery.data?.items.length ?? 0) > 0 ? 'yellow' : 'green'}
              >
                {pendingAccountsQuery.data?.items.length ?? 0} Under Review
              </Badge>
            </div>

            {pendingAccountsQuery.isLoading ? (
              <LoadingState variant="skeleton" rows={2} />
            ) : (pendingAccountsQuery.data?.items ?? []).length === 0 ? (
              <p className="text-xs text-[#64748B]">
                No pending restaurant owner accounts awaiting manual approval.
              </p>
            ) : (
              <div className="space-y-2.5">
                {(pendingAccountsQuery.data?.items ?? []).map((applicant) => (
                  <div
                    key={applicant.id}
                    className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/40 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#111827]">
                          {applicant.restaurantNameHint || applicant.name}
                        </span>
                        {applicant.registrationTrackingId && (
                          <code className="rounded bg-white px-2 py-0.5 font-mono text-xs font-bold text-[#111827]">
                            {applicant.registrationTrackingId}
                          </code>
                        )}
                        <Badge variant="yellow">UNDER REVIEW</Badge>
                      </div>
                      <p className="mt-1 text-xs text-[#64748B]">
                        Owner: {applicant.name} · {applicant.email}
                        {applicant.phone ? ` · ${applicant.phone}` : ''} · Applied{' '}
                        {new Date(applicant.createdAt).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="emerald"
                        disabled={accountReviewMutation.isPending}
                        onClick={() =>
                          accountReviewMutation.mutate({
                            userId: applicant.id,
                            decision: 'APPROVE',
                          })
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve Account
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="text-[#EF4444]"
                        disabled={accountReviewMutation.isPending}
                        onClick={() => {
                          const reason =
                            typeof window !== 'undefined'
                              ? window.prompt(
                                  'Optional rejection reason shown to the restaurant owner:',
                                  ''
                                )
                              : '';
                          if (reason === null) return;
                          accountReviewMutation.mutate({
                            userId: applicant.id,
                            decision: 'REJECT',
                            note: reason.trim() || undefined,
                          });
                        }}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="flex flex-wrap gap-2">
              {(['ALL', 'INCOMPLETE', 'COMPLETED'] as const).map((tab) => (
                <Button
                  key={tab}
                  type="button"
                  size="sm"
                  variant={filter === tab ? 'default' : 'outline'}
                  onClick={() => setFilter(tab)}
                >
                  {tab === 'ALL'
                    ? 'All Restaurants'
                    : tab === 'INCOMPLETE'
                      ? 'Pending Onboarding'
                      : 'Approved & Live'}
                </Button>
              ))}
            </div>

            {restQuery.isLoading ? (
              <LoadingState variant="skeleton" rows={4} />
            ) : restQuery.error ? (
              <ErrorState
                message={extractApiErrorMessage(restQuery.error)}
                onRetry={() => void restQuery.refetch()}
              />
            ) : items.length === 0 ? (
              <div className="py-12 text-center">
                <FileCheck2 className="mx-auto h-8 w-8 text-[#94A3B8]" />
                <p className="mt-2 text-sm font-semibold text-[#111827]">
                  No restaurants match this onboarding filter.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {items.map((rest) => (
                  <div
                    key={rest.id}
                    className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#111827]">{rest.name}</span>
                        <Badge
                          variant={rest.onboardingStatus === 'COMPLETED' ? 'green' : 'yellow'}
                        >
                          {rest.onboardingStatus === 'COMPLETED' ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              COMPLETED
                            </>
                          ) : (
                            <>
                              <Clock className="h-3 w-3" />
                              INCOMPLETE
                            </>
                          )}
                        </Badge>
                        <Badge variant="neutral">{rest.status}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-[#64748B]">
                        Owner: {rest.owner?.name ?? '—'} ({rest.owner?.email ?? rest.email}) ·
                        Registered {new Date(rest.createdAt).toLocaleDateString()}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {rest.onboardingStatus !== 'COMPLETED' ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="emerald"
                          disabled={onboardingMutation.isPending}
                          onClick={() =>
                            onboardingMutation.mutate({
                              id: rest.id,
                              onboardingStatus: 'COMPLETED',
                              restaurantStatus: 'ACTIVE',
                            })
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve &amp; Activate
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={onboardingMutation.isPending}
                          onClick={() =>
                            onboardingMutation.mutate({
                              id: rest.id,
                              onboardingStatus: 'INCOMPLETE',
                            })
                          }
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Mark Incomplete
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
