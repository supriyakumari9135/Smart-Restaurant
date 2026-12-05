'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowRight,
  Building2,
  Check,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  Search,
  User,
} from 'lucide-react';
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
  const [copiedTracking, setCopiedTracking] = React.useState(false);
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
      restaurantName: '',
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
        restaurantName: values.restaurantName?.trim() || undefined,
        acceptTerms: true,
      });
      setRegisteredResult(result);
    } catch (error) {
      setServerError(extractApiErrorMessage(error));
    }
  };

  const handleCopyTrackingId = async (trackingId: string) => {
    try {
      await navigator.clipboard.writeText(trackingId);
      setCopiedTracking(true);
      setTimeout(() => setCopiedTracking(false), 2000);
    } catch {
      // Ignore clipboard failures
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
              Submit your restaurant owner account request. No email OTP is required — our platform
              admin manually verifies every restaurant and unlocks your sign-in access.
            </p>
          </div>

          <div className="my-6 space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 text-xs">
            <p className="font-bold text-[#111827]">What happens next?</p>
            <ul className="space-y-2 text-[#64748B]">
              <li className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
                1. Receive your unique Tracking ID immediately
              </li>
              <li className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                2. Platform Admin verifies &amp; approves your request
              </li>
              <li className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                3. Sign in, complete restaurant setup &amp; go live
              </li>
            </ul>
          </div>

          <div className="space-y-1.5 text-xs text-[#64748B]">
            <p>
              Already registered?{' '}
              <Link href={APP_ROUTES.LOGIN} className="font-semibold text-[#2563EB] hover:underline">
                Sign in here
              </Link>
            </p>
            <p>
              Waiting for approval?{' '}
              <Link
                href={APP_ROUTES.TRACK_STATUS}
                className="font-semibold text-[#EA580C] hover:underline"
              >
                Track verification status
              </Link>
            </p>
          </div>
        </div>

        {/* Right Form Column */}
        <div className="p-6 sm:p-10 md:col-span-7">
          <div className="mb-6">
            <BrandLogo subtitle="Create Restaurant Owner Account" />
          </div>

          {registeredResult ? (
            <Card className="border-amber-200 bg-amber-50/40 shadow-none">
              <CardContent className="space-y-4 p-6">
                <div className="flex items-start gap-3">
                  <Clock className="mt-0.5 h-6 w-6 shrink-0 text-[#D97706]" />
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-[#111827]">
                        Account Request Submitted — Under Admin Review
                      </h2>
                      <Badge variant="yellow">UNDER REVIEW</Badge>
                    </div>
                    <p className="text-sm text-[#64748B]">
                      Your registration for{' '}
                      <span className="font-semibold text-[#111827]">
                        {registeredResult.user.email}
                      </span>{' '}
                      has been sent to the Super Admin for manual verification. Once approved, you
                      can sign in immediately.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200 bg-white p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    Your Verification Tracking ID
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3">
                    <code className="rounded-lg bg-[#F8FAFC] px-3 py-1.5 font-mono text-base font-extrabold tracking-wide text-[#111827]">
                      {registeredResult.trackingId}
                    </code>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleCopyTrackingId(registeredResult.trackingId)}
                    >
                      {copiedTracking ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#10B981]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy Tracking ID
                        </>
                      )}
                    </Button>
                  </div>
                  <p className="mt-2 text-xs text-[#64748B]">
                    Save this Tracking ID to check whether your account has been approved or needs
                    follow-up.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <Button size="sm" variant="orange" asChild>
                    <Link
                      href={`${APP_ROUTES.TRACK_STATUS}?trackingId=${encodeURIComponent(
                        registeredResult.trackingId
                      )}`}
                    >
                      <Search className="h-3.5 w-3.5" />
                      Track Request Status
                    </Link>
                  </Button>
                  <Button variant="outline" size="sm" asChild>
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

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#111827]">
                      Restaurant Name (Optional)
                    </label>
                    <div className="relative">
                      <Building2 className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
                      <Input
                        placeholder="Saffron & Oak Kitchen"
                        className="pl-10"
                        hasError={Boolean(errors.restaurantName)}
                        {...register('restaurantName')}
                      />
                    </div>
                    {errors.restaurantName && (
                      <p className="text-xs text-[#EF4444]">{errors.restaurantName.message}</p>
                    )}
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
