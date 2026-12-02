'use client';

import { ArrowLeft, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { APP_ROUTES } from '@/constants/routes';
import { resolvePostAuthRoute, useAuth } from '@/lib/auth-provider';

export default function UnauthorizedPage() {
  const { isAuthenticated, user, activeMembership, requiresOnboarding, requiresRestaurantSelection } =
    useAuth();

  const safeBackRoute =
    isAuthenticated && user
      ? resolvePostAuthRoute({
          user,
          activeMembership,
          requiresOnboarding,
          requiresRestaurantSelection,
        })
      : APP_ROUTES.LOGIN;

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-[#F8FAFC] px-4 py-12">
      <Card className="w-full max-w-md p-8 text-center">
        <CardContent className="space-y-4 p-0">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-[#EF4444]">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold text-[#111827]">Access Restricted</h1>
          <p className="text-sm text-[#64748B]">
            Your active role or restaurant membership does not grant permission to view this page.
          </p>
          <Button asChild className="w-full">
            <Link href={safeBackRoute}>
              <ArrowLeft className="h-4 w-4" />
              Return to Authorized Workspace
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
