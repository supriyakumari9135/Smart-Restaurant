'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { APP_ROUTES } from '@/constants/routes';
import { extractApiErrorMessage } from '@/lib/api-client';
import { ForgotPasswordFormValues, forgotPasswordFormSchema } from '@/lib/validators';
import { authService } from '@/services/auth.service';

export default function ForgotPasswordPage() {
  const [submitted, setSubmitted] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordFormSchema),
  });

  const onSubmit = async (values: ForgotPasswordFormValues) => {
    setServerError(null);
    try {
      await authService.forgotPassword(values.email);
      setSubmitted(true);
    } catch (error) {
      setServerError(extractApiErrorMessage(error));
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[#F8FAFC] px-4 py-12">
      <Card className="w-full max-w-md p-6 sm:p-8">
        <CardContent className="space-y-5 p-0">
          <div className="space-y-2">
            <Badge variant="orange">Account Recovery</Badge>
            <h1 className="text-2xl font-bold text-[#111827]">Forgot your password?</h1>
            <p className="text-sm text-[#64748B]">
              Enter your account email and we will send a secure reset link if an account exists.
            </p>
          </div>

          {submitted ? (
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#10B981]" />
              <div className="space-y-1 text-xs">
                <p className="font-bold text-[#111827]">Check your email</p>
                <p className="text-[#64748B]">
                  If an account matches that address, a password reset link expiring in 1 hour has
                  been generated.
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              {serverError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-[#EF4444]">
                  {serverError}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#111827]">Email Address</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
                  <Input
                    type="email"
                    placeholder="owner@saffronoak.com"
                    className="pl-10"
                    hasError={Boolean(errors.email)}
                    {...register('email')}
                  />
                </div>
                {errors.email && (
                  <p className="text-xs text-[#EF4444]">{errors.email.message}</p>
                )}
              </div>

              <Button type="submit" disabled={isSubmitting} className="w-full">
                {isSubmitting ? 'Sending...' : 'Send Reset Link'}
              </Button>
            </form>
          )}

          <Link
            href={APP_ROUTES.LOGIN}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#2563EB]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
