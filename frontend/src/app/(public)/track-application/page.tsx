'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Clock, Search, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { BrandLogo } from '@/components/common/brand-logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { APP_ROUTES } from '@/constants/routes';
import { extractApiErrorMessage } from '@/lib/api-client';
import { onboardingService } from '@/services/onboarding.service';

export default function TrackApplicationPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] px-4 py-10 text-center text-sm text-[#64748B]">
          Loading application tracker...
        </div>
      }
    >
      <TrackApplicationContent />
    </React.Suspense>
  );
}

function TrackApplicationContent() {
  const searchParams = useSearchParams();
  const initialId = (searchParams.get('id') ?? '').trim().toUpperCase();
  const [inputVal, setInputVal] = React.useState(initialId);
  const [submittedId, setSubmittedId] = React.useState(initialId);

  const trackQuery = useQuery({
    queryKey: ['public-onboarding-track', submittedId],
    queryFn: () => onboardingService.trackApplication(submittedId),
    enabled: Boolean(submittedId),
    retry: false,
  });

  const data = trackQuery.data;
  const isApproved = data?.status === 'ACTIVE' && data?.onboardingStatus === 'COMPLETED';
  const isSuspended = data?.status === 'SUSPENDED';

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 py-10">
      <div className="mx-auto max-w-xl space-y-6">
        <div className="flex items-center justify-between">
          <BrandLogo />
          <Link href={APP_ROUTES.LOGIN_OWNER}>
            <Button size="sm" variant="outline">
              Owner Sign In
            </Button>
          </Link>
        </div>

        <Card className="border-[#E5E7EB]">
          <CardHeader>
            <CardTitle className="text-xl">Track Restaurant Application</CardTitle>
            <CardDescription>
              Enter your Tracking ID (e.g. TRK-2026-XXXXXX) to check admin approval status.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (inputVal.trim()) {
                  setSubmittedId(inputVal.trim().toUpperCase());
                }
              }}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <Input
                placeholder="Enter Tracking ID (e.g. TRK-2026-A1B2C3)"
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value.toUpperCase())}
                className="font-mono uppercase"
              />
              <Button type="submit" disabled={!inputVal.trim() || trackQuery.isFetching}>
                <Search className="h-4 w-4" />
                {trackQuery.isFetching ? 'Checking...' : 'Track Status'}
              </Button>
            </form>

            {trackQuery.isError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]">
                {extractApiErrorMessage(trackQuery.error)}
              </div>
            )}

            {data && (
              <div className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs font-semibold text-[#64748B]">
                      {data.trackingId}
                    </p>
                    <h3 className="text-lg font-bold text-[#111827]">{data.name}</h3>
                    <p className="text-xs text-[#64748B]">
                      {data.restaurantType} · {data.email}
                    </p>
                  </div>

                  {isApproved ? (
                    <Badge variant="green">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approved &amp; Active
                    </Badge>
                  ) : isSuspended ? (
                    <Badge variant="red">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      On Hold / Suspended
                    </Badge>
                  ) : (
                    <Badge variant="yellow">
                      <Clock className="h-3.5 w-3.5" />
                      Under Admin Review
                    </Badge>
                  )}
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 text-xs text-[#475569]">
                  {isApproved ? (
                    <p>
                      Your restaurant has been approved by the platform admin! You can now sign in
                      to your Owner Dashboard and start setting up your tables &amp; menu.
                    </p>
                  ) : isSuspended ? (
                    <p>
                      Your restaurant account is currently on hold. Please contact platform support
                      for more details.
                    </p>
                  ) : (
                    <p>
                      Your application is currently being reviewed by the platform admin. Once
                      approved, you will be able to sign in with your owner credentials.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                  <span>Submitted: {new Date(data.createdAt).toLocaleString()}</span>
                  {isApproved && (
                    <Link href={APP_ROUTES.LOGIN_OWNER}>
                      <Button size="sm" variant="emerald">
                        Sign In Now
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
