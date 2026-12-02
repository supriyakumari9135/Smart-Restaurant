'use client';

import { Check } from 'lucide-react';
import * as React from 'react';
import { BrandLogo } from '@/components/common/brand-logo';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const ONBOARDING_STEPS = [
  { step: 1, title: 'Restaurant Info' },
  { step: 2, title: 'Location' },
  { step: 3, title: 'Business Details' },
  { step: 4, title: 'Review & Launch' },
];

interface OnboardingShellProps {
  currentStep: 1 | 2 | 3 | 4;
  title: string;
  description: string;
  children: React.ReactNode;
}

export function OnboardingShell({
  currentStep,
  title,
  description,
  children,
}: OnboardingShellProps) {
  const progressPct = Math.round((currentStep / 4) * 100);

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 py-8 sm:px-6 lg:py-12">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <BrandLogo subtitle="Restaurant Onboarding Wizard" />
          <Badge variant="purple">Step {currentStep} of 4</Badge>
        </div>

        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
              <div
                style={{ width: `${progressPct}%` }}
                className="h-full rounded-full bg-[#2563EB] transition-all duration-300"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {ONBOARDING_STEPS.map((item) => {
                const isDone = item.step < currentStep;
                const isCurrent = item.step === currentStep;
                return (
                  <div
                    key={item.step}
                    className={cn(
                      'flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold',
                      isCurrent && 'border-[#2563EB] bg-blue-50/70 text-[#2563EB]',
                      isDone && 'border-emerald-200 bg-emerald-50/60 text-[#10B981]',
                      !isCurrent && !isDone && 'border-[#E5E7EB] bg-white text-[#64748B]'
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                        isCurrent && 'bg-[#2563EB] text-white',
                        isDone && 'bg-[#10B981] text-white',
                        !isCurrent && !isDone && 'bg-[#F1F5F9] text-[#64748B]'
                      )}
                    >
                      {isDone ? <Check className="h-3 w-3" /> : item.step}
                    </span>
                    <span className="truncate">{item.title}</span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="p-6 sm:p-8">
          <div className="mb-6 space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-[#111827]">{title}</h1>
            <p className="text-sm text-[#64748B]">{description}</p>
          </div>
          {children}
        </Card>
      </div>
    </div>
  );
}
