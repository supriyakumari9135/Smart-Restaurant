'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Lock, LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { APP_ROUTES } from '@/constants/routes';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { ChangePasswordFormValues, changePasswordFormSchema } from '@/lib/validators';
import { authService } from '@/services/auth.service';

export function ChangePasswordCard() {
  const router = useRouter();
  const { logoutAll } = useAuth();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordFormSchema),
  });

  const onSubmit = async (values: ChangePasswordFormValues) => {
    setServerError(null);
    setSuccessMessage(null);
    try {
      await authService.changePassword(values);
      setSuccessMessage('Password updated. Other active sessions were revoked.');
      reset();
    } catch (error) {
      setServerError(extractApiErrorMessage(error));
    }
  };

  const handleLogoutAll = async () => {
    await logoutAll();
    router.push(APP_ROUTES.LOGIN);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle>Change Password</CardTitle>
          <CardDescription>
            Updating your password automatically revokes other active refresh sessions.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {serverError && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]">
              {serverError}
            </div>
          )}
          {successMessage && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-[#10B981]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {successMessage}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Current Password</label>
              <Input
                type="password"
                hasError={Boolean(errors.currentPassword)}
                {...register('currentPassword')}
              />
              {errors.currentPassword && (
                <p className="text-xs text-[#EF4444]">{errors.currentPassword.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">New Password</label>
              <Input
                type="password"
                hasError={Boolean(errors.newPassword)}
                {...register('newPassword')}
              />
              {errors.newPassword && (
                <p className="text-xs text-[#EF4444]">{errors.newPassword.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Confirm New Password</label>
              <Input
                type="password"
                hasError={Boolean(errors.confirmPassword)}
                {...register('confirmPassword')}
              />
              {errors.confirmPassword && (
                <p className="text-xs text-[#EF4444]">{errors.confirmPassword.message}</p>
              )}
            </div>

            <Button type="submit" disabled={isSubmitting}>
              <Lock className="h-4 w-4" />
              {isSubmitting ? 'Updating...' : 'Update Password'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle>Active Device Sessions</CardTitle>
          <CardDescription>
            Sign out from every browser and device immediately if you suspect unauthorized access.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
            Refresh tokens are rotated on every renewal and stored hashed with family-level reuse
            detection.
          </div>
          <Button type="button" variant="destructive" onClick={handleLogoutAll} className="w-full">
            <LogOut className="h-4 w-4" />
            Log Out All Devices
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
