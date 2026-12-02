'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, CheckCircle2, Lock } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { APP_ROUTES } from '@/constants/routes';
import { extractApiErrorMessage } from '@/lib/api-client';
import { ResetPasswordFormValues, resetPasswordFormSchema } from '@/lib/validators';
import { authService } from '@/services/auth.service';

function ResetPasswordInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token')?.trim() ?? '';

  const [serverError, setServerError] = React.useState<string | null>(null);
  const [completed, setCompleted] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordFormSchema),
  });

  const onSubmit = async (values: ResetPasswordFormValues) => {
    setServerError(null);
    try {
      await authService.resetPassword({
        token,
        password: values.password,
        confirmPassword: values.confirmPassword,
      });
      setCompleted(true);
    } catch (error) {
      setServerError(extractApiErrorMessage(error));
    }
  };

  if (!token) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[#F8FAFC] px-4 py-12">
        <ErrorState
          title="Missing reset token"
          message="Open the full password reset link from your email to continue."
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[#F8FAFC] px-4 py-12">
      <Card className="w-full max-w-md p-6 sm:p-8">
        <CardContent className="space-y-5 p-0">
          <div className="space-y-2">
            <Badge variant="purple">Set New Password</Badge>
            <h1 className="text-2xl font-bold text-[#111827]">Reset your password</h1>
            <p className="text-sm text-[#64748B]">
              Choose a strong new password. All existing sessions will be signed out.
            </p>
          </div>

          {completed ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                <CheckCircle2 className="mt-0.5 h-5 w-5 text-[#10B981]" />
                <div className="text-xs">
                  <p className="font-bold text-[#111827]">Password reset complete</p>
                  <p className="mt-0.5 text-[#64748B]">
                    Please sign in with your new password.
                  </p>
                </div>
              </div>
              <Button className="w-full" asChild>
                <Link href={APP_ROUTES.LOGIN}>
                  Continue to Sign In
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              {serverError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-[#EF4444]">
                  {serverError}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#111827]">New Password</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
                  <Input
                    type="password"
                    className="pl-10"
                    hasError={Boolean(errors.password)}
                    {...register('password')}
                  />
                </div>
                {errors.password && (
                  <p className="text-xs text-[#EF4444]">{errors.password.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#111827]">
                  Confirm New Password
                </label>
                <Input
                  type="password"
                  hasError={Boolean(errors.confirmPassword)}
                  {...register('confirmPassword')}
                />
                {errors.confirmPassword && (
                  <p className="text-xs text-[#EF4444]">{errors.confirmPassword.message}</p>
                )}
              </div>

              <Button type="submit" disabled={isSubmitting} className="w-full">
                {isSubmitting ? 'Resetting...' : 'Reset Password'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center p-6">
          <LoadingState label="Loading password reset..." />
        </div>
      }
    >
      <ResetPasswordInner />
    </React.Suspense>
  );
}
