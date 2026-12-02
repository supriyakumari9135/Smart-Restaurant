'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, ImageIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { OnboardingShell } from '@/components/onboarding/onboarding-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { APP_ROUTES } from '@/constants/routes';
import { OnboardingStep3Values, onboardingStep3Schema } from '@/lib/validators';
import { useOnboardingStore } from '@/stores/onboarding-store';

export default function OnboardingStep3Page() {
  const router = useRouter();
  const { draft, updateDraft } = useOnboardingStore();

  const { register, handleSubmit } = useForm<OnboardingStep3Values>({
    resolver: zodResolver(onboardingStep3Schema),
    defaultValues: {
      tableCount: draft.tableCount,
      description: draft.description,
      logo: draft.logo,
    },
  });

  const onSubmit = (values: OnboardingStep3Values) => {
    updateDraft(values);
    router.push(APP_ROUTES.ONBOARDING_REVIEW);
  };

  return (
    <ProtectedRoute requireActiveRestaurant={false}>
      <OnboardingShell
        currentStep={3}
        title="Step 3: Business Details"
        description="Optional capacity and branding details — you can update these anytime later."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">
              Number of Dining Tables (Optional)
            </label>
            <Input type="number" min={1} max={1000} placeholder="12" {...register('tableCount')} />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">
              Restaurant Description (Optional)
            </label>
            <textarea
              rows={3}
              placeholder="Wood-fired artisan plates, craft mocktails, and warm hospitality."
              className="w-full rounded-xl border border-[#E5E7EB] bg-white p-3.5 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
              {...register('description')}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">
              Logo URL / Placeholder (Optional)
            </label>
            <div className="relative">
              <ImageIcon className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
              <Input
                placeholder="/icons/brand-mark.svg"
                className="pl-10"
                {...register('logo')}
              />
            </div>
            <p className="text-[11px] text-[#64748B]">
              Cloudinary media upload integration activates in the Restaurant Management phase.
            </p>
          </div>

          <div className="flex justify-between pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push(APP_ROUTES.ONBOARDING_LOCATION)}
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
            <Button type="submit">
              Review &amp; Confirm
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </form>
      </OnboardingShell>
    </ProtectedRoute>
  );
}
