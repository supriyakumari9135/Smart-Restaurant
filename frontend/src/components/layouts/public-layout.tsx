import Link from 'next/link';
import * as React from 'react';
import { BrandLogo } from '@/components/common/brand-logo';
import { Button } from '@/components/ui/button';
import { APP_ROUTES } from '@/constants/routes';

interface PublicLayoutProps {
  children: React.ReactNode;
  showFooter?: boolean;
}

const PREVIEW_LINKS = [
  { label: 'Owner Dashboard', href: APP_ROUTES.OWNER_DASHBOARD },
  { label: 'Kitchen Display', href: APP_ROUTES.KITCHEN },
  { label: 'Customer Menu', href: APP_ROUTES.CUSTOMER_MENU },
  { label: 'Tables & QR', href: APP_ROUTES.OWNER_TABLES },
];

export function PublicLayout({ children, showFooter = true }: PublicLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#111827]">
      <header className="sticky top-0 z-40 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <BrandLogo subtitle="Digital Restaurant Platform" />

          <nav className="hidden items-center gap-6 md:flex" aria-label="Primary Navigation">
            <Link
              href="/#features"
              className="text-sm font-medium text-[#64748B] transition-colors hover:text-[#111827]"
            >
              Capabilities
            </Link>
            <Link
              href="/#panels"
              className="text-sm font-medium text-[#64748B] transition-colors hover:text-[#111827]"
            >
              Panels
            </Link>
            {PREVIEW_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-sm font-medium text-[#64748B] transition-colors hover:text-[#2563EB]"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <Button variant="outline" size="sm" asChild>
              <Link href={APP_ROUTES.LOGIN}>Sign In</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href={APP_ROUTES.OWNER_DASHBOARD}>Live Preview</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      {showFooter && (
        <footer className="border-t border-[#E5E7EB] bg-[#F8FAFC]">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
            <div className="space-y-2">
              <BrandLogo subtitle="Multi-Tenant SaaS Restaurant Operating System" />
              <p className="max-w-md text-xs text-[#64748B]">
                Unified QR ordering, kitchen display, table orchestration, staff operations, and
                real-time analytics for modern hospitality teams.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#64748B]">
              {PREVIEW_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="transition-colors hover:text-[#2563EB]"
                >
                  {link.label}
                </Link>
              ))}
              <Link href={APP_ROUTES.LOGIN} className="transition-colors hover:text-[#2563EB]">
                Login Portal
              </Link>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
