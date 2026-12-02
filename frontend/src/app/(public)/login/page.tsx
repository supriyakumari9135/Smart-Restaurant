'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { BrandLogo } from '@/components/common/brand-logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { APP_ROUTES } from '@/constants/routes';
import { extractApiErrorMessage } from '@/lib/api-client';
import { resolvePostAuthRoute, useAuth } from '@/lib/auth-provider';
import { LoginFormValues, loginFormSchema } from '@/lib/validators';
import { authService } from '@/services/auth.service';

export default function LoginPage() {
  const router = useRouter();
  const { setSession, sessionExpired } = useAuth();
  const [showPassword, setShowPassword] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: '',
      password: '',
      rememberMe: true,
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const session = await authService.login({
        email: values.email,
        password: values.password,
      });
      setSession(session);
      router.push(resolvePostAuthRoute(session));
    } catch (error) {
      setServerError(extractApiErrorMessage(error));
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[#F8FAFC] px-4 py-10 sm:px-6">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-[#E5E7EB] bg-white shadow-[0_18px_45px_-15px_rgba(17,24,39,0.08)] md:grid-cols-12">
        {/* Left Welcome Illustration Panel */}
        <div className="flex flex-col justify-between border-b border-[#E5E7EB] bg-white p-6 sm:p-8 md:col-span-5 md:border-b-0 md:border-r">
          <div className="space-y-4">
            <Badge variant="purple">Multi-Tenant SaaS</Badge>
            <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
              Welcome back to Smart Restaurant OS
            </h1>
            <p className="text-sm leading-relaxed text-[#64748B]">
              Sign in with your verified owner, manager, kitchen, waiter, or platform admin
              credentials.
            </p>
          </div>

          <div className="my-6 overflow-hidden rounded-2xl border border-[#F1F5F9] bg-[#F8FAFC]/50 p-2">
            <Image
              src="/illustrations/login-welcome.svg"
              alt="Hospitality Welcome Illustration"
              width={480}
              height={220}
              priority
              className="h-auto w-full rounded-xl"
            />
          </div>

          <div className="space-y-1.5 text-xs text-[#64748B]">
            <p className="font-semibold text-[#111827]">HttpOnly Session Security</p>
            <p>
              Protected with rotating refresh cookies, CSRF tokens, and database-enforced tenant
              isolation.
            </p>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="p-6 sm:p-10 md:col-span-7">
          <div className="mb-6 flex items-center justify-between">
            <BrandLogo subtitle="Workspace Sign In" />
          </div>

          {sessionExpired && !serverError && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-yellow-50 px-4 py-3 text-xs font-medium text-amber-800">
              Your session expired. Please sign in again to continue.
            </div>
          )}

          {serverError && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="email" className="block text-xs font-semibold text-[#111827]">
                Work Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="owner@saffronoak.com"
                  className="pl-10"
                  hasError={Boolean(errors.email)}
                  {...register('email')}
                />
              </div>
              {errors.email && (
                <p className="text-xs font-medium text-[#EF4444]">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="block text-xs font-semibold text-[#111827]">
                  Password
                </label>
                <Link
                  href={APP_ROUTES.FORGOT_PASSWORD}
                  className="text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="pl-10 pr-10"
                  hasError={Boolean(errors.password)}
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-3 rounded-lg p-0.5 text-[#64748B] hover:text-[#111827]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-xs font-medium text-[#EF4444]">{errors.password.message}</p>
              )}
            </div>

            <div className="flex items-center justify-between">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#64748B]">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-[#E5E7EB] text-[#2563EB] focus:ring-[#2563EB]/30"
                  {...register('rememberMe')}
                />
                Keep session active via secure refresh cookie
              </label>
            </div>

            <Button
              type="submit"
              size="lg"
              variant="purple"
              disabled={isSubmitting}
              className="w-full"
            >
              {isSubmitting ? 'Signing in...' : 'Sign In to Workspace'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-5 text-xs text-[#64748B]">
            <span>New restaurant owner?</span>
            <Link
              href={APP_ROUTES.REGISTER}
              className="font-semibold text-[#2563EB] hover:underline"
            >
              Create Restaurant Owner Account →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
