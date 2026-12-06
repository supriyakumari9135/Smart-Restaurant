'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  User,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import * as React from 'react';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { extractApiErrorMessage } from '@/lib/api-client';
import { resolvePostAuthRoute, useAuth } from '@/lib/auth-provider';
import { InspectedInvitation, staffService } from '@/services/staff.service';

function AcceptInvitationForm({
  token,
  invitation,
}: {
  token: string;
  invitation: InspectedInvitation;
}) {
  const router = useRouter();
  const { isAuthenticated, user, setSession } = useAuth();

  const [name, setName] = React.useState(invitation.staffName ?? '');
  const [phone, setPhone] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const signedInAsMatchingUser =
    isAuthenticated && user?.email.toLowerCase() === invitation.email.toLowerCase();

  const passwordChecks = [
    { label: '8+ chars', ok: password.length >= 8 },
    { label: 'Uppercase (A-Z)', ok: /[A-Z]/.test(password) },
    { label: 'Lowercase (a-z)', ok: /[a-z]/.test(password) },
    { label: 'Number (0-9)', ok: /[0-9]/.test(password) },
    { label: 'Symbol (!@#$...)', ok: /[^A-Za-z0-9]/.test(password) },
  ];

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitError(null);

    if (!invitation.existingAccount) {
      if (name.trim().length < 2) {
        setSubmitError('Please enter your full name (at least 2 characters).');
        return;
      }
      const failedCheck = passwordChecks.find((c) => !c.ok);
      if (failedCheck) {
        setSubmitError(
          'Password must be at least 8 characters and include uppercase, lowercase, number, and symbol.'
        );
        return;
      }
      if (password !== confirmPassword) {
        setSubmitError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);

    try {
      const session = await staffService.acceptInvitation({
        token,
        name: invitation.existingAccount ? undefined : name.trim(),
        phone: invitation.existingAccount ? undefined : phone.trim() || undefined,
        password: signedInAsMatchingUser ? undefined : password,
        confirmPassword: invitation.existingAccount ? undefined : confirmPassword,
      });

      setSession(session);
      router.push(resolvePostAuthRoute(session));
    } catch (error) {
      setSubmitError(extractApiErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="w-full max-w-lg p-6 sm:p-8">
      <CardContent className="space-y-5 p-0">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Badge variant="orange">Staff Invitation</Badge>
            <Badge variant="purple">{invitation.role}</Badge>
          </div>
          <h1 className="text-2xl font-bold text-[#111827]">
            Join {invitation.restaurantName}
          </h1>
          <p className="text-sm text-[#64748B]">
            {invitation.existingAccount
              ? 'Confirm your existing account to join this restaurant team.'
              : 'Complete your staff profile below to activate your membership.'}
          </p>
        </div>

        <div className="grid gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#2563EB]" />
            <div>
              <p className="text-[#64748B]">Restaurant</p>
              <p className="font-semibold text-[#111827]">{invitation.restaurantName}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-[#8B5CF6]" />
            <div>
              <p className="text-[#64748B]">Invited Email</p>
              <p className="font-semibold text-[#111827]">{invitation.email}</p>
            </div>
          </div>
        </div>

        {submitError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#EF4444]">
            {submitError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!invitation.existingAccount && (
            <>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#111827]">Full Name</label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
                  <Input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    className="pl-10"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#111827]">
                  Phone Number (Optional)
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 555 0100"
                    className="pl-10"
                  />
                </div>
              </div>
            </>
          )}

          {!signedInAsMatchingUser && (
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#111827]">
                {invitation.existingAccount ? 'Enter Your Account Password' : 'Create Password'}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" />
                <Input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 chars, mixed case + symbol"
                  className="pl-10 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-3 text-[#64748B] hover:text-[#111827]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {!invitation.existingAccount && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {passwordChecks.map((check) => (
                    <span
                      key={check.label}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                        check.ok
                          ? 'border-emerald-200 bg-emerald-50 text-[#059669]'
                          : 'border-[#E5E7EB] bg-[#F8FAFC] text-[#64748B]'
                      }`}
                    >
                      {check.ok && <Check className="h-3 w-3" />}
                      {check.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {!invitation.existingAccount && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Confirm Password</label>
              <Input
                type={showPassword ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
              />
            </div>
          )}

          <Button type="submit" size="lg" disabled={submitting} className="w-full">
            {submitting ? 'Joining team...' : 'Accept Invitation & Join'}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function AcceptInvitationInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token')?.trim() ?? '';

  const { data, isLoading, error } = useQuery({
    queryKey: ['staff', 'invitation', 'inspect', token],
    queryFn: () => staffService.inspectInvitation(token),
    enabled: Boolean(token),
    retry: false,
  });

  if (!token) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[#F8FAFC] px-4 py-12">
        <ErrorState
          title="Invitation unavailable"
          message="Invitation token is missing from the link."
        />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <LoadingState label="Validating your staff invitation..." />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[#F8FAFC] px-4 py-12">
        <ErrorState
          title="Invitation unavailable"
          message={error ? extractApiErrorMessage(error) : 'Invitation token is invalid or expired.'}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[#F8FAFC] px-4 py-12">
      <AcceptInvitationForm token={token} invitation={data} />
    </div>
  );
}

export default function AcceptInvitationPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center p-6">
          <LoadingState label="Loading invitation..." />
        </div>
      }
    >
      <AcceptInvitationInner />
    </React.Suspense>
  );
}
