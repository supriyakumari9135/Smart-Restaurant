'use client';

import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Mail,
  Search,
  ShieldAlert,
  User,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { BrandLogo } from '@/components/common/brand-logo';
import { LoadingState } from '@/components/common/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { APP_ROUTES } from '@/constants/routes';
import { extractApiErrorMessage } from '@/lib/api-client';
import { authService } from '@/services/auth.service';
import { RegistrationTrackingResult } from '@/types/auth';

function TrackStatusInner() {
  const searchParams = useSearchParams();
  const initialTracking = searchParams.get('trackingId')?.trim() ?? '';
  const initialEmail = searchParams.get('email')?.trim() ?? '';

  const [trackingId, setTrackingId] = React.useState(initialTracking);
  const [email, setEmail] = React.useState(initialEmail);
  const [loading, setLoading] = React.useState(Boolean(initialTracking || initialEmail));
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<RegistrationTrackingResult | null>(null);

  const performLookup = React.useCallback(
    async (params: { trackingId?: string; email?: string }) => {
      const cleanedTracking = params.trackingId?.trim();
      const cleanedEmail = params.email?.trim();
      if (!cleanedTracking && !cleanedEmail) {
        setError('Please enter your Tracking ID or registered email address.');
        return;
      }

      setError(null);
      setLoading(true);
      try {
        const data = await authService.trackRegistrationStatus({
          trackingId: cleanedTracking || undefined,
          email: cleanedEmail || undefined,
        });
        setResult(data);
      } catch (err) {
        setResult(null);
        setError(extractApiErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    []
  );

  React.useEffect(() => {
    if (!initialTracking && !initialEmail) return;
    let cancelled = false;

    void authService
      .trackRegistrationStatus({
        trackingId: initialTracking || undefined,
        email: initialTracking ? undefined : initialEmail || undefined,
      })
      .then((data) => {
        if (!cancelled) {
          setResult(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setResult(null);
          setError(extractApiErrorMessage(err));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialTracking, initialEmail]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLookup({ trackingId, email });
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[#F8FAFC] px-4 py-10 sm:px-6">
      <div className="w-full max-w-xl space-y-6">
        <Card className="rounded-3xl border-[#E5E7EB] shadow-[0_18px_45px_-15px_rgba(17,24,39,0.08)]">
          <CardContent className="space-y-6 p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <BrandLogo subtitle="Registration Verification Tracker" />
              <Badge variant="purple">Admin Verification</Badge>
            </div>

            <div className="space-y-1">
              <h1 className="text-xl font-bold text-[#111827]">
                Track Restaurant Account Approval
              </h1>
              <p className="text-xs text-[#64748B]">
                Enter the Tracking ID from registration (or your registered email) to check if your
                restaurant account has been verified and approved by admin.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#111827]">Tracking ID</label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
                    <Input
                      placeholder="TRK-20261206-A1B2C3"
                      className="pl-10 font-mono uppercase"
                      value={trackingId}
                      onChange={(e) => setTrackingId(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#111827]">
                    Or Registered Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
                    <Input
                      type="email"
                      placeholder="owner@restaurant.com"
                      className="pl-10"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <Button type="submit" disabled={loading} className="w-full">
                <Search className="h-4 w-4" />
                {loading ? 'Checking Status...' : 'Check Approval Status'}
              </Button>
            </form>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {result && (
              <div
                className={`space-y-4 rounded-2xl border p-5 ${
                  result.reviewStatus === 'APPROVED'
                    ? 'border-emerald-200 bg-emerald-50/50'
                    : result.reviewStatus === 'REJECTED'
                      ? 'border-red-200 bg-red-50/50'
                      : 'border-amber-200 bg-amber-50/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {result.reviewStatus === 'APPROVED' ? (
                      <CheckCircle2 className="h-5 w-5 text-[#10B981]" />
                    ) : result.reviewStatus === 'REJECTED' ? (
                      <XCircle className="h-5 w-5 text-[#EF4444]" />
                    ) : (
                      <Clock className="h-5 w-5 text-[#D97706]" />
                    )}
                    <span className="text-sm font-bold text-[#111827]">
                      {result.reviewStatus === 'APPROVED'
                        ? 'Approved — Ready to Sign In'
                        : result.reviewStatus === 'REJECTED'
                          ? 'Request Rejected by Admin'
                          : 'Under Admin Review'}
                    </span>
                  </div>

                  <Badge
                    variant={
                      result.reviewStatus === 'APPROVED'
                        ? 'green'
                        : result.reviewStatus === 'REJECTED'
                          ? 'red'
                          : 'yellow'
                    }
                  >
                    {result.reviewStatus}
                  </Badge>
                </div>

                <div className="grid gap-2 rounded-xl border border-[#E5E7EB] bg-white p-3.5 text-xs sm:grid-cols-2">
                  <div>
                    <span className="text-[#64748B]">Tracking ID:</span>{' '}
                    <code className="font-mono font-bold text-[#111827]">
                      {result.trackingId ?? '—'}
                    </code>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-[#64748B]" />
                    <span className="font-semibold text-[#111827]">{result.name}</span>
                  </div>
                  {result.restaurantNameHint && (
                    <div className="flex items-center gap-1.5 sm:col-span-2">
                      <Building2 className="h-3.5 w-3.5 text-[#64748B]" />
                      <span className="text-[#111827]">{result.restaurantNameHint}</span>
                    </div>
                  )}
                  <div>
                    <span className="text-[#64748B]">Email:</span>{' '}
                    <span className="font-medium text-[#111827]">{result.email}</span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Submitted:</span>{' '}
                    <span className="font-medium text-[#111827]">
                      {new Date(result.submittedAt).toLocaleString()}
                    </span>
                  </div>
                  {result.reviewedAt && (
                    <div className="sm:col-span-2">
                      <span className="text-[#64748B]">Reviewed On:</span>{' '}
                      <span className="font-medium text-[#111827]">
                        {new Date(result.reviewedAt).toLocaleString()}
                      </span>
                    </div>
                  )}
                </div>

                {result.reviewNote && (
                  <div className="rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-xs text-[#475569]">
                    <strong className="text-[#111827]">Admin Note:</strong> {result.reviewNote}
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {result.canLogin ? (
                    <Button size="sm" variant="emerald" asChild>
                      <Link href={APP_ROUTES.LOGIN_OWNER}>
                        Sign In to Your Account
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void performLookup({
                          trackingId: result.trackingId ?? undefined,
                          email: result.email,
                        })
                      }
                    >
                      Refresh Status
                    </Button>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-4 text-xs text-[#64748B]">
              <Link
                href={APP_ROUTES.REGISTER}
                className="font-semibold text-[#2563EB] hover:underline"
              >
                New restaurant? Register here
              </Link>
              <Link href={APP_ROUTES.LOGIN} className="font-semibold text-[#111827] hover:underline">
                Back to Sign In
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function TrackStatusPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center p-6">
          <LoadingState label="Loading status tracker..." />
        </div>
      }
    >
      <TrackStatusInner />
    </React.Suspense>
  );
}
