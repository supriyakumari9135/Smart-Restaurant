'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { BrandLogo } from '@/components/common/brand-logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { APP_ROUTES } from '@/constants/routes';
import { LoginFormValues, loginFormSchema } from '@/lib/validators';

export default function LoginPage() {
  const [showPassword, setShowPassword] = React.useState(false);
  const [submittedEmail, setSubmittedEmail] = React.useState<string | null>(null);
  const [forgotModalOpen, setForgotModalOpen] = React.useState(false);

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

  const onSubmit = (values: LoginFormValues) => {
    setSubmittedEmail(values.email);
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[#F8FAFC] px-4 py-10 sm:px-6">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-[#E5E7EB] bg-white shadow-[0_18px_45px_-15px_rgba(17,24,39,0.08)] md:grid-cols-12">
        {/* Left Visual Welcome Panel */}
        <div className="flex flex-col justify-between border-b border-[#E5E7EB] bg-white p-6 sm:p-8 md:col-span-5 md:border-b-0 md:border-r">
          <div className="space-y-4">
            <Badge variant="purple">Multi-Tenant Portal</Badge>
            <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
              Welcome back to Smart Restaurant OS
            </h1>
            <p className="text-sm leading-relaxed text-[#64748B]">
              Sign in to manage menus, kitchen tickets, table QR sessions, and live venue
              analytics.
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

          <div className="space-y-2 text-xs text-[#64748B]">
            <p className="font-semibold text-[#111827]">Phase 1 UI Foundation</p>
            <p>
              Form validation powered by React Hook Form + Zod. JWT authentication activates in
              Phase 2.
            </p>
          </div>
        </div>

        {/* Right Login Form Panel */}
        <div className="p-6 sm:p-10 md:col-span-7">
          <div className="mb-6 flex items-center justify-between">
            <BrandLogo subtitle="Staff & Owner Sign In" />
          </div>

          {submittedEmail && (
            <Card className="mb-6 border-emerald-200 bg-emerald-50/50 shadow-none">
              <CardContent className="flex items-start gap-3 p-4">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#10B981]" />
                <div className="space-y-1.5 text-xs">
                  <p className="font-semibold text-[#111827]">
                    Validation passed for {submittedEmail}
                  </p>
                  <p className="text-[#64748B]">
                    Authentication endpoints are scheduled for Phase 2. Explore the Owner Dashboard
                    preview now:
                  </p>
                  <Link
                    href={APP_ROUTES.OWNER_DASHBOARD}
                    className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
                  >
                    Continue to Owner Dashboard
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </CardContent>
            </Card>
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
                <button
                  type="button"
                  onClick={() => setForgotModalOpen(true)}
                  className="text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  Forgot password?
                </button>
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
                Remember this device for 30 days
              </label>
            </div>

            <Button
              type="submit"
              size="lg"
              variant="purple"
              disabled={isSubmitting}
              className="w-full"
            >
              Sign In to Workspace
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-5 text-xs text-[#64748B]">
            <span>Want to inspect the UI previews first?</span>
            <Link
              href={APP_ROUTES.OWNER_DASHBOARD}
              className="font-semibold text-[#2563EB] hover:underline"
            >
              Open Owner Dashboard Preview →
            </Link>
          </div>
        </div>
      </div>

      <Dialog open={forgotModalOpen} onOpenChange={setForgotModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Password Recovery (Phase 2)</DialogTitle>
            <DialogDescription>
              Self-service password reset emails and token rotation will be wired into the backend
              auth module in Phase 2. For Phase 1, you can validate the login form directly and
              preview all workspace panels.
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </div>
  );
}
