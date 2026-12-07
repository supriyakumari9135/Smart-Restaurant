'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  RotateCcw,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { PERMISSIONS } from '@/constants/permissions';
import { extractApiErrorMessage } from '@/lib/api-client';
import { AdminRestaurantItem, adminService } from '@/services/admin.service';
import { AuthUser } from '@/types/auth';

export default function SuperAdminOnboardingPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = React.useState<'ALL' | 'INCOMPLETE' | 'COMPLETED'>('ALL');
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [selectedApplicant, setSelectedApplicant] = React.useState<AuthUser | null>(null);
  const [selectedRestaurant, setSelectedRestaurant] = React.useState<AdminRestaurantItem | null>(
    null
  );
  const [reviewNote, setReviewNote] = React.useState('');

  const restQuery = useQuery({
    queryKey: ['admin', 'restaurants', 'onboarding'],
    queryFn: () => adminService.listRestaurants({ limit: 100 }),
  });

  const pendingAccountsQuery = useQuery({
    queryKey: ['admin', 'users', 'pending-verification'],
    queryFn: () =>
      adminService.listUsers({ status: 'PENDING_VERIFICATION', limit: 100 }),
  });

  const deletionRequestsQuery = useQuery({
    queryKey: ['admin', 'deletion-requests'],
    queryFn: () => adminService.listDeletionRequests('ALL'),
  });

  const deletionReviewMutation = useMutation({
    mutationFn: ({
      requestId,
      decision,
      note,
    }: {
      requestId: string;
      decision: 'APPROVE' | 'REJECT';
      note?: string;
    }) => adminService.reviewDeletionRequest(requestId, { decision, note }),
    onSuccess: async () => {
      setActionError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'deletion-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'restaurants'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'users'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'subscriptions'] }),
      ]);
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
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
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setReviewNote('');
                      setSelectedApplicant(applicant);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setReviewNote('');
                        setSelectedApplicant(applicant);
                      }
                    }}
                    className="flex cursor-pointer flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/40 p-4 transition-colors hover:border-amber-300 hover:bg-amber-50/80 sm:flex-row sm:items-center sm:justify-between"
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

                    <div
                      className="flex flex-wrap gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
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

        {/* Account & Data Deletion Requests */}
        <Card className="border-rose-200/80">
          <CardContent className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trash2 className="h-4 w-4 text-rose-600" />
                <h2 className="text-sm font-bold text-[#111827]">
                  Account &amp; Data Deletion Requests
                </h2>
              </div>
              <Badge
                variant={
                  (deletionRequestsQuery.data ?? []).some((d) => d.status === 'PENDING')
                    ? 'red'
                    : 'green'
                }
              >
                {(deletionRequestsQuery.data ?? []).filter((d) => d.status === 'PENDING').length}{' '}
                Pending Deletion
              </Badge>
            </div>

            {deletionRequestsQuery.isLoading ? (
              <LoadingState variant="skeleton" rows={2} />
            ) : (deletionRequestsQuery.data ?? []).length === 0 ? (
              <p className="text-xs text-[#64748B]">
                No account or restaurant deletion requests submitted.
              </p>
            ) : (
              <div className="space-y-2.5">
                {(deletionRequestsQuery.data ?? []).map((reqItem) => (
                  <div
                    key={reqItem.id}
                    className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                      reqItem.status === 'PENDING'
                        ? 'border-rose-200 bg-rose-50/40'
                        : 'border-[#E5E7EB] bg-slate-50/60'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#111827]">
                          {reqItem.restaurantName}
                        </span>
                        <Badge
                          variant={
                            reqItem.status === 'PENDING'
                              ? 'red'
                              : reqItem.status === 'APPROVED'
                                ? 'green'
                                : 'neutral'
                          }
                        >
                          {reqItem.status}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-[#64748B]">
                        Owner: {reqItem.ownerName} ({reqItem.ownerEmail}) · Requested{' '}
                        {new Date(reqItem.createdAt).toLocaleString('en-IN')}
                      </p>
                      {reqItem.reason && (
                        <p className="mt-0.5 text-xs text-[#374151]">
                          Reason: {reqItem.reason}
                        </p>
                      )}
                      {reqItem.adminNote && (
                        <p className="mt-0.5 text-[11px] text-[#64748B]">
                          Admin Note: {reqItem.adminNote}
                        </p>
                      )}
                    </div>

                    {reqItem.status === 'PENDING' && (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={deletionReviewMutation.isPending}
                          onClick={() => {
                            if (
                              typeof window !== 'undefined' &&
                              !window.confirm(
                                `Permanently delete "${reqItem.restaurantName}" and all associated data? This cannot be undone.`
                              )
                            ) {
                              return;
                            }
                            deletionReviewMutation.mutate({
                              requestId: reqItem.id,
                              decision: 'APPROVE',
                            });
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Approve &amp; Delete Data
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={deletionReviewMutation.isPending}
                          onClick={() => {
                            const note =
                              typeof window !== 'undefined'
                                ? window.prompt(
                                    'Optional reason for declining deletion request:',
                                    ''
                                  )
                                : '';
                            if (note === null) return;
                            deletionReviewMutation.mutate({
                              requestId: reqItem.id,
                              decision: 'REJECT',
                              note: note.trim() || undefined,
                            });
                          }}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Decline
                        </Button>
                      </div>
                    )}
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
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedRestaurant(rest)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedRestaurant(rest);
                      }
                    }}
                    className="flex cursor-pointer flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 transition-colors hover:border-[#CBD5E1] hover:bg-[#F8FAFC] sm:flex-row sm:items-center sm:justify-between"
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

                    <div
                      className="flex flex-wrap gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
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
        <Dialog
          open={Boolean(selectedApplicant)}
          onOpenChange={(open) => {
            if (!open) setSelectedApplicant(null);
          }}
        >
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {selectedApplicant?.restaurantNameHint || selectedApplicant?.name}
              </DialogTitle>
              <DialogDescription>
                Review complete applicant details before approving or rejecting access.
              </DialogDescription>
            </DialogHeader>

            {selectedApplicant && (
              <div className="space-y-4">
                <div className="grid gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2">
                  <div>
                    <span className="text-[#64748B]">Tracking ID:</span>{' '}
                    <code className="font-mono font-bold text-[#111827]">
                      {selectedApplicant.registrationTrackingId ?? '—'}
                    </code>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Status:</span>{' '}
                    <Badge variant="yellow">
                      {selectedApplicant.adminReviewStatus ?? 'UNDER_REVIEW'}
                    </Badge>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Owner Name:</span>{' '}
                    <span className="font-semibold text-[#111827]">{selectedApplicant.name}</span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Phone:</span>{' '}
                    <span className="font-semibold text-[#111827]">
                      {selectedApplicant.phone || '—'}
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[#64748B]">Email:</span>{' '}
                    <span className="font-semibold text-[#111827]">{selectedApplicant.email}</span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[#64748B]">Applied On:</span>{' '}
                    <span className="font-medium text-[#111827]">
                      {new Date(selectedApplicant.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#111827]">
                    Admin Note / Rejection Reason (Optional)
                  </label>
                  <Input
                    placeholder="e.g. Verified details, or reason for rejection..."
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                  />
                </div>

                <DialogFooter className="gap-2 sm:gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="text-[#EF4444]"
                    disabled={accountReviewMutation.isPending}
                    onClick={() => {
                      const targetId = selectedApplicant.id;
                      accountReviewMutation.mutate(
                        {
                          userId: targetId,
                          decision: 'REJECT',
                          note: reviewNote.trim() || undefined,
                        },
                        { onSuccess: () => setSelectedApplicant(null) }
                      );
                    }}
                  >
                    <XCircle className="h-4 w-4" />
                    Reject
                  </Button>
                  <Button
                    type="button"
                    variant="emerald"
                    disabled={accountReviewMutation.isPending}
                    onClick={() => {
                      const targetId = selectedApplicant.id;
                      accountReviewMutation.mutate(
                        {
                          userId: targetId,
                          decision: 'APPROVE',
                          note: reviewNote.trim() || undefined,
                        },
                        { onSuccess: () => setSelectedApplicant(null) }
                      );
                    }}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve Account
                  </Button>
                </DialogFooter>
              </div>
            )}
          </DialogContent>
        </Dialog>

        <Dialog
          open={Boolean(selectedRestaurant)}
          onOpenChange={(open) => {
            if (!open) setSelectedRestaurant(null);
          }}
        >
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>{selectedRestaurant?.name}</DialogTitle>
              <DialogDescription>
                Restaurant profile, owner contact, and onboarding status details.
              </DialogDescription>
            </DialogHeader>

            {selectedRestaurant && (
              <div className="space-y-4">
                <div className="grid gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2">
                  <div>
                    <span className="text-[#64748B]">Slug:</span>{' '}
                    <span className="font-semibold text-[#111827]">/{selectedRestaurant.slug}</span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Type:</span>{' '}
                    <span className="font-semibold text-[#111827]">
                      {selectedRestaurant.restaurantType}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Status:</span>{' '}
                    <Badge variant="neutral">{selectedRestaurant.status}</Badge>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Onboarding:</span>{' '}
                    <Badge
                      variant={
                        selectedRestaurant.onboardingStatus === 'COMPLETED' ? 'green' : 'yellow'
                      }
                    >
                      {selectedRestaurant.onboardingStatus}
                    </Badge>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Email:</span>{' '}
                    <span className="font-semibold text-[#111827]">
                      {selectedRestaurant.email}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Phone:</span>{' '}
                    <span className="font-semibold text-[#111827]">
                      {selectedRestaurant.phone || '—'}
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[#64748B]">Owner:</span>{' '}
                    <span className="font-semibold text-[#111827]">
                      {selectedRestaurant.owner?.name ?? '—'} (
                      {selectedRestaurant.owner?.email ?? selectedRestaurant.email})
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Plan:</span>{' '}
                    <span className="font-semibold text-[#111827]">
                      {selectedRestaurant.subscription?.plan ?? 'TRIAL'} (
                      {selectedRestaurant.subscription?.status ?? 'ACTIVE'})
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Registered:</span>{' '}
                    <span className="font-medium text-[#111827]">
                      {new Date(selectedRestaurant.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>

                <DialogFooter>
                  {selectedRestaurant.onboardingStatus !== 'COMPLETED' ? (
                    <Button
                      type="button"
                      variant="emerald"
                      disabled={onboardingMutation.isPending}
                      onClick={() =>
                        onboardingMutation.mutate(
                          {
                            id: selectedRestaurant.id,
                            onboardingStatus: 'COMPLETED',
                            restaurantStatus: 'ACTIVE',
                          },
                          { onSuccess: () => setSelectedRestaurant(null) }
                        )
                      }
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approve &amp; Activate
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={onboardingMutation.isPending}
                      onClick={() =>
                        onboardingMutation.mutate(
                          {
                            id: selectedRestaurant.id,
                            onboardingStatus: 'INCOMPLETE',
                          },
                          { onSuccess: () => setSelectedRestaurant(null) }
                        )
                      }
                    >
                      <RotateCcw className="h-4 w-4" />
                      Mark Incomplete
                    </Button>
                  )}
                </DialogFooter>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </ProtectedRoute>
  );
}
