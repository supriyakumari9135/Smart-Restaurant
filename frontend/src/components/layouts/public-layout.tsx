'use client';

import { ArrowRight, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as React from 'react';
import { BrandLogo } from '@/components/common/brand-logo';
import { Button } from '@/components/ui/button';
import { APP_ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';

interface PublicLayoutProps {
  children: React.ReactNode;
  showFooter?: boolean;
}

const HEADER_LINKS = [
  { label: 'Home', href: APP_ROUTES.HOME },
  { label: 'Features', href: '/#features' },
  { label: 'How It Works', href: '/#how-it-works' },
  { label: 'Role Portals', href: '/#portals' },
  { label: 'Live Previews', href: '/#panels' },
];

const PREVIEW_LINKS = [
  { label: 'Owner Dashboard', href: APP_ROUTES.OWNER_DASHBOARD },
  { label: 'Kitchen Display', href: APP_ROUTES.KITCHEN },
  { label: 'Customer Menu', href: APP_ROUTES.CUSTOMER_MENU },
  { label: 'Tables & QR', href: APP_ROUTES.OWNER_TABLES },
];

const ROLE_LOGIN_LINKS = [
  { label: 'Owner / Manager Login', href: APP_ROUTES.LOGIN_OWNER },
  { label: 'Kitchen Staff Login', href: APP_ROUTES.LOGIN_KITCHEN },
  { label: 'Waiter / Floor Login', href: APP_ROUTES.LOGIN_STAFF },
  { label: 'Super Admin Login', href: APP_ROUTES.LOGIN_SUPER_ADMIN },
];

export function PublicLayout({ children, showFooter = true }: PublicLayoutProps) {
  const pathname = usePathname();
  const [mobileNavOpenPath, setMobileNavOpenPath] = React.useState<string | null>(null);
  const mobileNavOpen = mobileNavOpenPath === pathname;

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#111827]">
      <header className="sticky top-0 z-40 border-b border-[#F1F5F9] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <BrandLogo subtitle="Everything Your Restaurant Needs." />

          <nav className="hidden items-center gap-1.5 lg:flex" aria-label="Primary Navigation">
            {HEADER_LINKS.map((link) => {
              const isHome = link.href === APP_ROUTES.HOME && pathname === '/';
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    'rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
                    isHome
                      ? 'bg-[#FFF4ED] font-semibold text-[#EA580C]'
                      : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#111827]'
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="rounded-full px-4 sm:px-5" asChild>
              <Link href={APP_ROUTES.LOGIN}>Sign In</Link>
            </Button>
            <Button
              variant="orange"
              size="sm"
              className="hidden rounded-full px-5 sm:inline-flex"
              asChild
            >
              <Link href={APP_ROUTES.REGISTER}>
                Get Started Free
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
            <button
              type="button"
              onClick={() => setMobileNavOpenPath(mobileNavOpen ? null : pathname)}
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F8FAFC] lg:hidden"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="border-t border-[#E5E7EB] bg-white px-4 py-3 lg:hidden">
            <nav className="flex flex-col gap-1" aria-label="Mobile Navigation">
              {HEADER_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileNavOpenPath(null)}
                  className="rounded-xl px-3 py-2 text-sm font-medium text-[#374151] hover:bg-[#F8FAFC]"
                >
                  {link.label}
                </Link>
              ))}
              <Link
                href={APP_ROUTES.REGISTER}
                onClick={() => setMobileNavOpenPath(null)}
                className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF7A18] to-[#EA580C] px-4 py-2 text-sm font-semibold text-white sm:hidden"
              >
                Get Started Free
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {showFooter && (
        <footer className="border-t border-[#E5E7EB] bg-[#F8FAFC]">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-12 lg:px-8">
            <div className="space-y-3 md:col-span-5">
              <BrandLogo subtitle="One Platform. Complete Restaurant Management." />
              <p className="max-w-sm text-xs leading-relaxed text-[#64748B]">
                Restroonly is an all-in-one restaurant management and digital ordering platform unifying QR ordering, digital menus, Kitchen Display System, staff workflows, billing, subscriptions, and analytics.
              </p>
            </div>

            <div className="space-y-2.5 md:col-span-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#111827]">
                Role Login Portals
              </p>
              <div className="flex flex-col gap-1.5 text-xs font-medium text-[#64748B]">
                {ROLE_LOGIN_LINKS.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="transition-colors hover:text-[#EA580C]"
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 md:col-span-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#111827]">
                Live Modules &amp; Previews
              </p>
              <div className="grid grid-cols-2 gap-1.5 text-xs font-medium text-[#64748B]">
                {PREVIEW_LINKS.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="transition-colors hover:text-[#2563EB]"
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
