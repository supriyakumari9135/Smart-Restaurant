'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail, Phone, User } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { BrandLogo } from '@/components/common/brand-logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { APP_ROUTES } from '@/constants/routes';
import { extractApiErrorMessage } from '@/lib/api-client';
import { RegisterFormValues, registerFormSchema } from '@/lib/validators';
import { authService, RegisterResponseData } from '@/services/auth.service';

export default function RegisterPage() {
  const [showPassword, setShowPassword] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [registeredResult, setRegisteredResult] = React.useState<RegisterResponseData | null>(
    null
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false,
    },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const result = await authService.register({
        ...values,
        acceptTerms: true,
      });
      setRegisteredResult(result);
    } catch (error) {
      setServerError(extractApiErrorMessage(error));
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[#F8FAFC] px-4 py-10 sm:px-6">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-[#E5E7EB] bg-white shadow-[0_18px_45px_-15px_rgba(17,24,39,0.08)] md:grid-cols-12">
        {/* Left Welcome Column */}
        <div className="flex flex-col justify-between border-b border-[#E5E7EB] bg-white p-6 sm:p-8 md:col-span-5 md:border-b-0 md:border-r">
          <div className="space-y-4">
            <Badge variant="green">Owner Registration</Badge>
            <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
              Launch Your Digital Restaurant OS
            </h1>
            <p className="text-sm leading-relaxed text-[#64748B]">
              Create your restaurant owner account in seconds. After verifying your email, our
              guided onboarding wizard sets up your restaurant profile and isolated tenant space.
            </p>
          </div>

          <div className="my-6 space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 text-xs">
            <p className="font-bold text-[#111827]">What happens next?</p>
            <ul className="space-y-2 text-[#64748B]">
              <li className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
                1. Verify your email ownership
              </li>
              <li className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#8B5CF6]" />
                2. Complete the 4-step Restaurant Wizard
              </li>
              <li className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                3. Invite Managers, Kitchen &amp; Waiter staff
              </li>
            </ul>
          </div>

          <p className="text-xs text-[#64748B]">
            Already registered?{' '}
            <Link href={APP_ROUTES.LOGIN} className="font-semibold text-[#2563EB] hover:underline">
              Sign in here
            </Link>
          </p>
        </div>

        {/* Right Form Column */}
        <div className="p-6 sm:p-10 md:col-span-7">
          <div className="mb-6">
            <BrandLogo subtitle="Create Restaurant Owner Account" />
          </div>

          {registeredResult ? (
            <Card className="border-emerald-200 bg-emerald-50/50 shadow-none">
              <CardContent className="space-y-4 p-6">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#10B981]" />
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-[#111827]">
                      Check your inbox to verify your email
                    </h2>
                    <p className="text-sm text-[#64748B]">
                      We created a pending account for{' '}
                      <span className="font-semibold text-[#111827]">
                        {registeredResult.user.email}
                      </span>
                      . Verify your email before starting restaurant onboarding.
                    </p>
                  </div>
                </div>

                {registeredResult.devEmailPreview?.actionUrl && (
                  <div className="rounded-xl border border-blue-200 bg-white p-4 text-xs">
                    <p className="font-bold text-[#2563EB]">
                      Development Email Preview Mode
                    </p>
                    <p className="mt-1 text-[#64748B]">
                      SMTP is in preview mode. Use this development verification link directly:
                    </p>
                    <Link
                      href={registeredResult.devEmailPreview.actionUrl.replace(
                        /^https?:\/\/[^/]+/,
                        ''
                      )}
                      className="mt-2 inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
                    >
                      Verify Email Now
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={APP_ROUTES.VERIFY_EMAIL}>Open Verification Page</Link>
                  </Button>
                  <Button size="sm" asChild>
                    <Link href={APP_ROUTES.LOGIN}>Go to Sign In</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <>
              {serverError && (
                <div
                  role="alert"
                  className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]"
                >
                  {serverError}
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#111827]">Full Name</label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
                      <Input
                        placeholder="Aarav Mehta"
                        className="pl-10"
                        hasError={Boolean(errors.name)}
                        {...register('name')}
                      />
                    </div>
                    {errors.name && (
                      <p className="text-xs text-[#EF4444]">{errors.name.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#111827]">Phone Number</label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
                      <Input
                        placeholder="+1 555 234 5678"
                        className="pl-10"
                        hasError={Boolean(errors.phone)}
                        {...register('phone')}
                      />
                    </div>
                    {errors.phone && (
                      <p className="text-xs text-[#EF4444]">{errors.phone.message}</p>
                    )}
                  </div>
                </div>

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

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#111827]">Password</label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
                      <Input
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Min 8 chars, mixed case + symbol"
                        className="pl-10 pr-10"
                        hasError={Boolean(errors.password)}
                        {...register('password')}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-3 text-[#64748B] hover:text-[#111827]"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {errors.password && (
                      <p className="text-xs text-[#EF4444]">{errors.password.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#111827]">
                      Confirm Password
                    </label>
                    <Input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Repeat password"
                      hasError={Boolean(errors.confirmPassword)}
                      {...register('confirmPassword')}
                    />
                    {errors.confirmPassword && (
                      <p className="text-xs text-[#EF4444]">{errors.confirmPassword.message}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="inline-flex cursor-pointer items-start gap-2.5 text-xs text-[#64748B]">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-[#E5E7EB] text-[#2563EB]"
                      {...register('acceptTerms')}
                    />
                    <span>
                      I accept the Smart Restaurant OS{' '}
                      <span className="font-semibold text-[#111827]">Terms of Service</span> and{' '}
                      <span className="font-semibold text-[#111827]">Multi-Tenant Data Policy</span>.
                    </span>
                  </label>
                  {errors.acceptTerms && (
                    <p className="text-xs text-[#EF4444]">{errors.acceptTerms.message}</p>
                  )}
                </div>

                <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
                  {isSubmitting ? 'Creating account...' : 'Create Owner Account'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
