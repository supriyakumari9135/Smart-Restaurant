'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, MailPlus } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { USER_ROLES } from '@/constants/roles';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { InviteStaffFormValues, inviteStaffFormSchema } from '@/lib/validators';
import { staffService } from '@/services/staff.service';

interface InviteStaffModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInvited: () => void;
}

export function InviteStaffModal({ open, onOpenChange, onInvited }: InviteStaffModalProps) {
  const { role } = useAuth();
  const canInviteManager = role === USER_ROLES.OWNER;
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [devPreviewUrl, setDevPreviewUrl] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteStaffFormValues>({
    resolver: zodResolver(inviteStaffFormSchema),
    defaultValues: {
      staffName: '',
      email: '',
      role: 'WAITER',
      message: '',
    },
  });

  const onSubmit = async (values: InviteStaffFormValues) => {
    setServerError(null);
    setDevPreviewUrl(null);
    try {
      const result = await staffService.createInvitation({
        email: values.email,
        staffName: values.staffName || undefined,
        role: values.role,
        message: values.message || undefined,
      });

      onInvited();
      reset();

      if (result.devEmailPreview?.actionUrl) {
        setDevPreviewUrl(result.devEmailPreview.actionUrl.replace(/^https?:\/\/[^/]+/, ''));
      } else {
        onOpenChange(false);
      }
    } catch (error) {
      setServerError(extractApiErrorMessage(error));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MailPlus className="h-5 w-5 text-[#2563EB]" />
            Invite Staff Member
          </DialogTitle>
          <DialogDescription>
            Send a role-scoped invitation link to join your active restaurant workspace.
          </DialogDescription>
        </DialogHeader>

        {serverError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-[#EF4444]">
            {serverError}
          </div>
        )}

        {devPreviewUrl && (
          <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs">
            <p className="flex items-center gap-1.5 font-bold text-[#10B981]">
              <CheckCircle2 className="h-4 w-4" />
              Invitation created (Dev Preview Link Ready)
            </p>
            <Link href={devPreviewUrl} className="block font-semibold text-[#2563EB] underline">
              Open Accept-Invitation Link
            </Link>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">Staff Name (Optional)</label>
            <Input placeholder="Priya Sharma" {...register('staffName')} />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">Email Address</label>
            <Input
              type="email"
              placeholder="staff@restaurant.com"
              hasError={Boolean(errors.email)}
              {...register('email')}
            />
            {errors.email && <p className="text-xs text-[#EF4444]">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">Assigned Role</label>
            <select
              className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm text-[#111827] focus:border-[#2563EB] focus:outline-none"
              {...register('role')}
            >
              {canInviteManager && <option value="MANAGER">MANAGER — Operations Manager</option>}
              <option value="KITCHEN">KITCHEN — Kitchen Staff</option>
              <option value="WAITER">WAITER — Floor Service Staff</option>
            </select>
            {!canInviteManager && (
              <p className="text-[11px] text-[#64748B]">
                Policy: Managers can invite Kitchen and Waiter staff.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">
              Welcome Message (Optional)
            </label>
            <Input placeholder="Welcome to the downtown dinner shift!" {...register('message')} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Sending Invite...' : 'Send Invitation'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
