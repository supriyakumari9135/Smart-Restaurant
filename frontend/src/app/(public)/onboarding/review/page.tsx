'use client';

import { ArrowLeft, CheckCircle2, Sparkles } from 'lucide-react';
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
      });

      setSession(result);
      setCreatedName(result.restaurant.name);
      resetDraft();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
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
          <div className="space-y-5 text-center py-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-[#10B981]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div className="space-y-1">
              <Badge variant="green">Workspace Activated</Badge>
              <h2 className="text-xl font-bold text-[#111827]">
                {createdName} is ready!
              </h2>
              <p className="text-sm text-[#64748B]">
                Your restaurant profile, OWNER membership, and isolated tenant environment are live.
              </p>
            </div>
            <Button
              size="lg"
              onClick={() => router.push(APP_ROUTES.OWNER_DASHBOARD)}
              className="w-full sm:w-auto"
            >
              <Sparkles className="h-4 w-4" />
              Enter Owner Dashboard
            </Button>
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
