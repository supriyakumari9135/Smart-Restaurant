'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { OnboardingShell } from '@/components/onboarding/onboarding-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { APP_ROUTES } from '@/constants/routes';
import { useAuth } from '@/lib/auth-provider';
import { OnboardingStep1Values, onboardingStep1Schema } from '@/lib/validators';
import { useOnboardingStore } from '@/stores/onboarding-store';

export default function OnboardingStep1Page() {
  const router = useRouter();
  const { user, activeMembership } = useAuth();
  const { draft, updateDraft } = useOnboardingStore();

  React.useEffect(() => {
    if (activeMembership) {
      router.replace(APP_ROUTES.OWNER_DASHBOARD);
    }
  }, [activeMembership, router]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<OnboardingStep1Values>({
    resolver: zodResolver(onboardingStep1Schema),
    defaultValues: {
      name: draft.name,
      email: draft.email || user?.email || '',
      phone: draft.phone || user?.phone || '',
      restaurantType: draft.restaurantType,
    },
  });

  const onSubmit = (values: OnboardingStep1Values) => {
    updateDraft(values);
    router.push(APP_ROUTES.ONBOARDING_LOCATION);
  };

  return (
    <ProtectedRoute requireActiveRestaurant={false}>
      <OnboardingShell
        currentStep={1}
        title="Step 1: Restaurant Information"
        description="Tell us about your restaurant brand and primary point of contact."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">Restaurant Name</label>
            <Input
              placeholder="Saffron & Oak Bistro"
              hasError={Boolean(errors.name)}
              {...register('name')}
            />
            {errors.name && <p className="text-xs text-[#EF4444]">{errors.name.message}</p>}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Restaurant Email</label>
              <Input
                type="email"
                placeholder="hello@saffronoak.com"
                hasError={Boolean(errors.email)}
                {...register('email')}
              />
              {errors.email && <p className="text-xs text-[#EF4444]">{errors.email.message}</p>}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Contact Number</label>
              <Input
                placeholder="+1 555 300 4000"
                hasError={Boolean(errors.phone)}
                {...register('phone')}
              />
              {errors.phone && <p className="text-xs text-[#EF4444]">{errors.phone.message}</p>}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">Restaurant Type</label>
            <select
              className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm text-[#111827] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
              {...register('restaurantType')}
            >
              <option value="Casual Dining">Casual Dining</option>
              <option value="Fine Dining">Fine Dining</option>
              <option value="Cafe & Bakery">Cafe &amp; Bakery</option>
              <option value="Quick Service (QSR)">Quick Service (QSR)</option>
              <option value="Bar & Lounge">Bar &amp; Lounge</option>
              <option value="Cloud Kitchen">Cloud Kitchen</option>
            </select>
            {errors.restaurantType && (
              <p className="text-xs text-[#EF4444]">{errors.restaurantType.message}</p>
            )}
          </div>

          <div className="flex justify-end pt-4">
            <Button type="submit">
              Continue to Location
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </form>
      </OnboardingShell>
    </ProtectedRoute>
  );
}
