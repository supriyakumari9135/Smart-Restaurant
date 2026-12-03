'use client';

import { ArrowRight, QrCode } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { BrandLogo } from '@/components/common/brand-logo';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { APP_ROUTES } from '@/constants/routes';

export default function CustomerMenuEntryPage() {
  const router = useRouter();
  const [token, setToken] = React.useState('');

  const handleOpen = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = token.trim();
    if (!cleaned) return;
    router.push(`/qr/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 py-12">
      <Card className="w-full max-w-md border-[#E5E7EB] bg-white">
        <CardContent className="space-y-6 p-6 sm:p-8">
          <BrandLogo href={APP_ROUTES.HOME} subtitle="Digital Table Ordering" />
          <div className="space-y-2">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF4ED] text-[#EA580C]">
              <QrCode className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-extrabold text-[#111827]">
              Scan Your Table QR Code
            </h1>
            <p className="text-sm text-[#64748B]">
              Point your phone camera at the QR standee on your dining table to open your
              restaurant&apos;s live menu, or enter a table QR code token below.
            </p>
          </div>

          <form onSubmit={handleOpen} className="space-y-3">
            <Input
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste table QR token..."
            />
            <Button type="submit" variant="orange" className="w-full" disabled={!token.trim()}>
              Open Live Table Menu
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="border-t border-[#E5E7EB] pt-4 text-center text-xs text-[#64748B]">
            Restaurant staff?{' '}
            <Link href={APP_ROUTES.LOGIN} className="font-semibold text-[#2563EB] hover:underline">
              Sign in to your workspace
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
