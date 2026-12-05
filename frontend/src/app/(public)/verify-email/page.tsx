'use client';

import { ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import * as React from 'react';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { APP_ROUTES } from '@/constants/routes';
import { extractApiErrorMessage } from '@/lib/api-client';
import { resolvePostAuthRoute, useAuth } from '@/lib/auth-provider';
import { authService } from '@/services/auth.service';

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { setSession } = useAuth();
  const tokenParam = searchParams.get('token')?.trim() ?? '';

  const [status, setStatus] = React.useState<'idle' | 'verifying' | 'verified' | 'error'>(
    tokenParam ? 'verifying' : 'idle'
  );
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!tokenParam) return;
    let cancelled = false;

    const verify = async () => {
      setStatus('verifying');
      try {
        const session = await authService.verifyEmail(tokenParam);
        if (cancelled) return;
        setSession(session);
        setStatus('verified');
        setTimeout(() => {
          router.push(resolvePostAuthRoute(session));
        }, 900);
      } catch (error) {
        if (cancelled) return;
        setStatus('error');
        setErrorMessage(extractApiErrorMessage(error));
      }
    };

    void verify();
    return () => {
      cancelled = true;
    };
  }, [tokenParam, router, setSession]);

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[#F8FAFC] px-4 py-12">
      <Card className="w-full max-w-lg p-6 sm:p-8">
        <CardContent className="space-y-5 p-0">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-[#D97706]">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <Badge variant="yellow">Admin Verification</Badge>
              <h1 className="mt-1 text-xl font-bold text-[#111827]">
                Manual Restaurant Account Review
              </h1>
            </div>
          </div>

          {status === 'verifying' && <LoadingState label="Verifying token..." />}

          {status === 'verified' && (
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 text-[#10B981]" />
              <div className="space-y-1 text-sm">
                <p className="font-bold text-[#111827]">Account activated!</p>
                <p className="text-[#64748B]">
                  Redirecting you to your restaurant workspace...
                </p>
              </div>
            </div>
          )}

          {status === 'error' && (
            <ErrorState
              title="Verification link invalid or expired"
              message={errorMessage ?? 'Use your Tracking ID to check admin approval status.'}
            />
          )}

          {status === 'idle' && (
            <div className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 text-sm text-[#475569]">
              <p>
                No email OTP or verification link is needed. Every new restaurant registration goes
                directly to our Super Admin for manual verification.
              </p>
              <p className="text-xs text-[#64748B]">
                Once approved by admin, you can sign in immediately with your registered email and
                password.
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <Button size="sm" variant="orange" asChild>
              <Link href={APP_ROUTES.TRACK_STATUS}>
                Track Approval Status
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link href={APP_ROUTES.LOGIN}>Back to Sign In</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center p-6">
          <LoadingState label="Loading email verification..." />
        </div>
      }
    >
      <VerifyEmailInner />
    </React.Suspense>
  );
}
