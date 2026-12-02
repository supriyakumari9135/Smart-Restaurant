'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { OnboardingShell } from '@/components/onboarding/onboarding-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { APP_ROUTES } from '@/constants/routes';
import { OnboardingStep2Values, onboardingStep2Schema } from '@/lib/validators';
import { useOnboardingStore } from '@/stores/onboarding-store';

export default function OnboardingStep2Page() {
  const router = useRouter();
  const { draft, updateDraft } = useOnboardingStore();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<OnboardingStep2Values>({
    resolver: zodResolver(onboardingStep2Schema),
    defaultValues: {
      street: draft.street,
      city: draft.city,
      state: draft.state,
      postalCode: draft.postalCode,
      country: draft.country,
    },
  });

  const onSubmit = (values: OnboardingStep2Values) => {
    updateDraft(values);
    router.push(APP_ROUTES.ONBOARDING_BUSINESS);
  };

  return (
    <ProtectedRoute requireActiveRestaurant={false}>
      <OnboardingShell
        currentStep={2}
        title="Step 2: Location Information"
        description="Provide the physical address for your dining venue."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">Street Address</label>
            <Input
              placeholder="245 Congress Ave, Suite 100"
              hasError={Boolean(errors.street)}
              {...register('street')}
            />
            {errors.street && <p className="text-xs text-[#EF4444]">{errors.street.message}</p>}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">City</label>
              <Input placeholder="Austin" hasError={Boolean(errors.city)} {...register('city')} />
              {errors.city && <p className="text-xs text-[#EF4444]">{errors.city.message}</p>}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">State / Province</label>
              <Input placeholder="TX" hasError={Boolean(errors.state)} {...register('state')} />
              {errors.state && <p className="text-xs text-[#EF4444]">{errors.state.message}</p>}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Postal Code</label>
              <Input
                placeholder="78701"
                hasError={Boolean(errors.postalCode)}
                {...register('postalCode')}
              />
              {errors.postalCode && (
                <p className="text-xs text-[#EF4444]">{errors.postalCode.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Country</label>
              <Input
                placeholder="United States"
                hasError={Boolean(errors.country)}
                {...register('country')}
              />
              {errors.country && (
                <p className="text-xs text-[#EF4444]">{errors.country.message}</p>
              )}
            </div>
          </div>

          <div className="flex justify-between pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push(APP_ROUTES.ONBOARDING_RESTAURANT)}
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
            <Button type="submit">
              Continue to Business Details
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </form>
      </OnboardingShell>
    </ProtectedRoute>
  );
}
