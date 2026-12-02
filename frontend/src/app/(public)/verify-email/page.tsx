'use client';

import { ArrowRight, CheckCircle2, MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import * as React from 'react';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
  const [resendEmail, setResendEmail] = React.useState('');
  const [resendInfo, setResendInfo] = React.useState<string | null>(null);
  const [devPreviewUrl, setDevPreviewUrl] = React.useState<string | null>(null);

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

  const handleResend = async (event: React.FormEvent) => {
    event.preventDefault();
    setResendInfo(null);
    setDevPreviewUrl(null);
    try {
      const result = await authService.resendVerification(resendEmail);
      setResendInfo('If your account awaits verification, a fresh email was issued.');
      if (result.devEmailPreview?.actionUrl) {
        setDevPreviewUrl(result.devEmailPreview.actionUrl.replace(/^https?:\/\/[^/]+/, ''));
      }
    } catch (error) {
      setResendInfo(extractApiErrorMessage(error));
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[#F8FAFC] px-4 py-12">
      <Card className="w-full max-w-lg p-6 sm:p-8">
        <CardContent className="space-y-5 p-0">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-[#2563EB]">
              <MailCheck className="h-5 w-5" />
            </div>
            <div>
              <Badge variant="default">Email Verification</Badge>
              <h1 className="mt-1 text-xl font-bold text-[#111827]">
                Confirm Your Email Address
              </h1>
            </div>
          </div>

          {status === 'verifying' && <LoadingState label="Verifying your token..." />}

          {status === 'verified' && (
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 text-[#10B981]" />
              <div className="space-y-1 text-sm">
                <p className="font-bold text-[#111827]">Email verified!</p>
                <p className="text-[#64748B]">
                  Redirecting you to the restaurant onboarding wizard...
                </p>
              </div>
            </div>
          )}

          {status === 'error' && (
            <ErrorState
              title="Verification link invalid or expired"
              message={errorMessage ?? 'Request a new verification email below.'}
            />
          )}

          {status !== 'verified' && (
            <form onSubmit={handleResend} className="space-y-3 border-t border-[#E5E7EB] pt-5">
              <p className="text-xs font-semibold text-[#111827]">
                Need a fresh verification link?
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  type="email"
                  required
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  placeholder="Enter your registered email"
                />
                <Button type="submit" className="shrink-0">
                  Resend Link
                </Button>
              </div>
              {resendInfo && <p className="text-xs text-[#64748B]">{resendInfo}</p>}
              {devPreviewUrl && (
                <Link
                  href={devPreviewUrl}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  Open Dev Verification Link <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </form>
          )}

          <div className="pt-2 text-center">
            <Link
              href={APP_ROUTES.LOGIN}
              className="text-xs font-semibold text-[#64748B] hover:text-[#2563EB]"
            >
              Back to Sign In
            </Link>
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
