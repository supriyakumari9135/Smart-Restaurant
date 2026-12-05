'use client';

import { ArrowLeft, Check, Clock, Copy, Search, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { OnboardingShell } from '@/components/onboarding/onboarding-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { APP_ROUTES } from '@/constants/routes';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { onboardingService } from '@/services/onboarding.service';
import { useOnboardingStore } from '@/stores/onboarding-store';

export default function OnboardingReviewPage() {
  const router = useRouter();
  const { setSession } = useAuth();
  const { draft, resetDraft } = useOnboardingStore();
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [createdName, setCreatedName] = React.useState<string | null>(null);
  const [trackingId, setTrackingId] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  const handleConfirm = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const parsedCount = draft.tableCount ? Number(draft.tableCount) : undefined;
      const result = await onboardingService.createRestaurant({
        name: draft.name,
        email: draft.email,
        phone: draft.phone,
        restaurantType: draft.restaurantType,
        address: {
          street: draft.street,
          city: draft.city,
          state: draft.state,
          postalCode: draft.postalCode,
          country: draft.country,
        },
        tableCount: parsedCount && !Number.isNaN(parsedCount) ? parsedCount : undefined,
        description: draft.description || undefined,
        logo: draft.logo || undefined,
        submitForReview: true,
      });

      if (!result.underReview) {
        setSession(result);
      }
      setCreatedName(result.restaurant.name);
      setTrackingId(result.trackingId ?? null);
      resetDraft();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyTracking = async () => {
    if (!trackingId) return;
    try {
      await navigator.clipboard.writeText(trackingId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <ProtectedRoute requireActiveRestaurant={false}>
      <OnboardingShell
        currentStep={4}
        title="Step 4: Review & Launch"
        description="Confirm your restaurant details to provision your multi-tenant workspace."
      >
        {createdName ? (
          <div className="space-y-5 py-4 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-[#F97316]">
              <Clock className="h-8 w-8" />
            </div>
            <div className="space-y-1.5">
              <Badge variant="yellow">Under Admin Review</Badge>
              <h2 className="text-xl font-bold text-[#111827]">
                {createdName} has been submitted!
              </h2>
              <p className="mx-auto max-w-md text-sm text-[#64748B]">
                Your restaurant application is now under review by our platform admin. Save your
                Tracking ID below to check approval status. Once approved, you can sign in to your
                Owner Dashboard.
              </p>
            </div>

            {trackingId && (
              <div className="mx-auto max-w-sm rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  Your Application Tracking ID
                </p>
                <div className="mt-1.5 flex items-center justify-center gap-2">
                  <span className="font-mono text-lg font-extrabold text-[#111827]">
                    {trackingId}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleCopyTracking()}
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-[#10B981]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {trackingId && (
                <Link href={`/track-application?id=${encodeURIComponent(trackingId)}`}>
                  <Button size="lg">
                    <Search className="h-4 w-4" />
                    Track Application Status
                  </Button>
                </Link>
              )}
              <Link href={APP_ROUTES.LOGIN_OWNER}>
                <Button size="lg" variant="outline">
                  <Sparkles className="h-4 w-4" />
                  Go to Owner Sign In
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#EF4444]">
                {error}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-1.5 text-xs">
                <p className="font-bold text-[#2563EB]">Restaurant Information</p>
                <p className="font-semibold text-[#111827]">{draft.name || '—'}</p>
                <p className="text-[#64748B]">{draft.restaurantType}</p>
                <p className="text-[#64748B]">{draft.email || '—'}</p>
                <p className="text-[#64748B]">{draft.phone || '—'}</p>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-1.5 text-xs">
                <p className="font-bold text-[#8B5CF6]">Location</p>
                <p className="font-semibold text-[#111827]">{draft.street || '—'}</p>
                <p className="text-[#64748B]">
                  {[draft.city, draft.state, draft.postalCode].filter(Boolean).join(', ') || '—'}
                </p>
                <p className="text-[#64748B]">{draft.country || '—'}</p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 text-xs space-y-1">
              <p className="font-bold text-[#10B981]">Business Details</p>
              <p className="text-[#111827]">
                Tables Configured: <span className="font-semibold">{draft.tableCount || 'Optional'}</span>
              </p>
              {draft.description && <p className="text-[#64748B]">{draft.description}</p>}
            </div>

            <div className="flex justify-between pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => router.push(APP_ROUTES.ONBOARDING_BUSINESS)}
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
              <Button
                type="button"
                variant="emerald"
                disabled={submitting || !draft.name || !draft.street}
                onClick={handleConfirm}
              >
                {submitting ? 'Creating Restaurant...' : 'Confirm & Create Restaurant'}
              </Button>
            </div>
          </div>
        )}
      </OnboardingShell>
    </ProtectedRoute>
  );
}
