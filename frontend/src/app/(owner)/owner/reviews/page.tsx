'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquareHeart, Reply, Star } from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/dashboard/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PERMISSIONS } from '@/constants/permissions';
import { extractApiErrorMessage } from '@/lib/api-client';
import { operationsService } from '@/services/operations.service';
import { ReviewRecord } from '@/types/operations';

export default function OwnerReviewsPage() {
  const queryClient = useQueryClient();
  const [replyTarget, setReplyTarget] = React.useState<ReviewRecord | null>(null);
  const [replyText, setReplyText] = React.useState('');
  const [actionError, setActionError] = React.useState<string | null>(null);

  const reviewsQuery = useQuery({
    queryKey: ['owner-reviews'],
    queryFn: () => operationsService.listReviews({ limit: 50 }),
  });

  const respondMutation = useMutation({
    mutationFn: () => operationsService.respondToReview(replyTarget!.id, replyText.trim()),
    onSuccess: async () => {
      setReplyTarget(null);
      setReplyText('');
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['owner-reviews'] });
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const summary = reviewsQuery.data?.summary;
  const reviews = reviewsQuery.data?.items ?? [];

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.REVIEWS_READ]}>
      <div className="space-y-6">
        <PageHeader
          title="Guest Reviews & Ratings"
          description="Monitor verified dining session ratings and reply directly to guest feedback."
        />

        {summary && (
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              title="Overall Rating"
              value={summary.totalReviews > 0 ? `${summary.averageOverall} ★` : 'No reviews'}
              subtitle={`${summary.totalReviews} verified submissions`}
              icon={Star}
              accent="pink"
            />
            <StatCard
              title="Food Rating"
              value={summary.averageFood > 0 ? `${summary.averageFood} / 5` : '—'}
              subtitle="Dish quality average"
              icon={MessageSquareHeart}
              accent="orange"
            />
            <StatCard
              title="Service Rating"
              value={summary.averageService > 0 ? `${summary.averageService} / 5` : '—'}
              subtitle="Hospitality & floor speed"
              icon={Star}
              accent="green"
            />
          </div>
        )}

        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]">
            {actionError}
          </div>
        )}

        <Card>
          <CardContent className="space-y-3 p-5">
            {reviewsQuery.isLoading ? (
              <LoadingState variant="skeleton" rows={4} />
            ) : reviewsQuery.error ? (
              <ErrorState
                message={extractApiErrorMessage(reviewsQuery.error)}
                onRetry={() => void reviewsQuery.refetch()}
              />
            ) : reviews.length === 0 ? (
              <div className="py-12 text-center">
                <MessageSquareHeart className="mx-auto h-8 w-8 text-[#94A3B8]" />
                <p className="mt-2 text-sm font-semibold text-[#111827]">
                  No guest reviews submitted yet.
                </p>
              </div>
            ) : (
              reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="space-y-2.5 rounded-2xl border border-[#E5E7EB] bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#111827]">{rev.customerName}</span>
                      <Badge variant="neutral">Table {rev.tableNumber}</Badge>
                      <Badge variant="yellow">{rev.overallRating} ★</Badge>
                    </div>
                    <span className="text-xs text-[#64748B]">
                      {new Date(rev.createdAt).toLocaleString()}
                    </span>
                  </div>

                  {rev.comment && <p className="text-sm text-[#111827]">{rev.comment}</p>}

                  {rev.ownerResponse ? (
                    <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 text-xs text-[#1E3A8A]">
                      <strong>Owner Reply:</strong> {rev.ownerResponse.text}
                    </div>
                  ) : (
                    <div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setReplyTarget(rev);
                          setReplyText('');
                        }}
                      >
                        <Reply className="h-3.5 w-3.5" />
                        Reply to Guest
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Dialog open={Boolean(replyTarget)} onOpenChange={(o) => !o && setReplyTarget(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Reply to {replyTarget?.customerName}</DialogTitle>
              <DialogDescription>
                Table {replyTarget?.tableNumber} · Rated {replyTarget?.overallRating} ★
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <textarea
                rows={3}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Thank you for dining with us..."
                className="w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setReplyTarget(null)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={replyText.trim().length < 2 || respondMutation.isPending}
                  onClick={() => respondMutation.mutate()}
                >
                  Post Response
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </ProtectedRoute>
  );
}
