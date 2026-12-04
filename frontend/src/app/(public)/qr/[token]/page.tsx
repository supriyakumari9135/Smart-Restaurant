'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  ConciergeBell,
  MapPin,
  QrCode,
  Star,
  Users,
  Utensils,
  Zap,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { extractApiErrorMessage } from '@/lib/api-client';
import { tablesService } from '@/services/tables.service';

export default function PublicQrLandingPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? '';

  const qrQuery = useQuery({
    queryKey: ['public-qr-resolve', token],
    queryFn: () => tablesService.resolvePublicQr(token),
    enabled: Boolean(token),
    retry: false,
  });

  if (qrQuery.isLoading) {
    return (
      <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-gradient-to-br from-[#FFF6EE] via-[#F8FAFC] to-[#EEF2FF] p-4">
        <div className="w-full max-w-md">
          <LoadingState label="Validating table QR code..." />
        </div>
      </main>
    );
  }

  if (qrQuery.isError || !qrQuery.data) {
    return (
      <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-gradient-to-br from-[#FFF6EE] via-[#F8FAFC] to-[#EEF2FF] p-4">
        <div className="w-full max-w-md space-y-4">
          <ErrorState
            title="QR Code Unavailable"
            message={
              extractApiErrorMessage(qrQuery.error) ||
              'This QR code is expired, rotated, or inactive. Please ask a staff member for assistance.'
            }
          />
        </div>
      </main>
    );
  }

  const { restaurant, table, settings } = qrQuery.data;
  const menuHref = `/r/${encodeURIComponent(restaurant.slug)}/table/${encodeURIComponent(token)}`;
  const primaryColor = restaurant.branding.primaryColor || '#3B4BF5';
  const secondaryColor = restaurant.branding.secondaryColor || '#8B5CF6';

  return (
    <main className="relative flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#FFF1E6] via-[#FFF8F3] to-[#EEF2FF] px-4 py-8 sm:py-12">
      {/* Soft ambient bokeh accents */}
      <div
        className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-orange-200/40 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-indigo-200/45 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-[540px] space-y-4">
        {/* Main Welcome Card */}
        <div className="overflow-hidden rounded-[28px] border border-white/80 bg-white shadow-[0_24px_60px_-15px_rgba(15,23,42,0.18)]">
          {/* Top Gradient Banner with Curved Wave & Cloche Watermark */}
          <div
            className="relative overflow-hidden px-6 pb-9 pt-6 text-white sm:px-8 sm:pt-7"
            style={{
              background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`,
            }}
          >
            {restaurant.coverImage && (
              <Image
                src={restaurant.coverImage}
                alt={restaurant.displayName}
                fill
                unoptimized
                className="object-cover opacity-20"
              />
            )}

            {/* Subtle Cloche Watermark */}
            <ConciergeBell
              className="pointer-events-none absolute right-5 top-5 h-20 w-20 text-white/15"
              strokeWidth={1.3}
              aria-hidden="true"
            />

            <div className="relative z-10 flex items-center gap-3.5">
              {restaurant.logo ? (
                <Image
                  src={restaurant.logo}
                  alt={restaurant.displayName}
                  width={52}
                  height={52}
                  unoptimized
                  className="h-13 w-13 shrink-0 rounded-2xl border-2 border-white/40 bg-white object-cover p-0.5 shadow-md"
                />
              ) : (
                <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/20 shadow-inner backdrop-blur-xs">
                  <Utensils className="h-6 w-6 text-white" />
                </div>
              )}
              <div className="min-w-0">
                {settings.showRestaurantName && (
                  <h1 className="truncate text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                    {restaurant.displayName}
                  </h1>
                )}
                <p className="text-xs font-medium text-white/90 sm:text-sm">
                  {restaurant.restaurantType}
                </p>
              </div>
            </div>

            {/* Orange + White Curved Wave */}
            <svg
              viewBox="0 0 600 48"
              preserveAspectRatio="none"
              className="pointer-events-none absolute bottom-0 left-0 h-8 w-full"
              aria-hidden="true"
            >
              <path
                d="M0,28 C160,-6 410,48 600,14 L600,48 L0,48 Z"
                fill="#FF7A18"
                opacity="0.95"
              />
              <path
                d="M0,34 C170,2 420,52 600,20 L600,48 L0,48 Z"
                fill="#FFFFFF"
              />
            </svg>
          </div>

          {/* Card Content */}
          <div className="space-y-5 px-5 pb-6 pt-3 sm:px-8 sm:pb-7">
            <div className="text-center">
              <h2 className="text-2xl font-extrabold tracking-tight text-[#111827] sm:text-[26px]">
                {settings.showTableNumber
                  ? `Welcome to Table ${table.tableNumber} 👋`
                  : 'Welcome to Your Table 👋'}
              </h2>
              <p className="mt-1.5 text-xs font-medium text-[#64748B] sm:text-sm">
                {settings.qrOrderingReady
                  ? 'Scan verified. You can now view the menu and place your order.'
                  : 'Table verified. QR ordering is currently paused — please ask a server for help.'}
              </p>
            </div>

            {/* 3 Info Pills: Seating, QR Verified, Table */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="flex items-center gap-3 rounded-2xl border border-indigo-100 bg-[#F5F7FF] px-3.5 py-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-[#4F46E5]">
                  <Users className="h-4 w-4" />
                </span>
                <div className="min-w-0 leading-tight">
                  <p className="text-[11px] font-medium text-[#64748B]">Seating for</p>
                  <p className="truncate text-xs font-extrabold text-[#111827]">
                    {table.capacity} People
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-purple-100 bg-[#F7F5FF] px-3.5 py-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-purple-100 text-[#7C3AED]">
                  <QrCode className="h-4 w-4" />
                </span>
                <div className="flex items-center gap-1.5 leading-tight">
                  <span className="text-xs font-bold text-[#111827]">QR Verified</span>
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-orange-100 bg-[#FFF7F0] px-3.5 py-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-[#EA580C]">
                  <Utensils className="h-4 w-4" />
                </span>
                <div className="min-w-0 leading-tight">
                  <p className="text-[11px] font-medium text-[#64748B]">Table</p>
                  <p className="truncate text-xs font-extrabold text-[#111827]">
                    {table.tableNumber}
                  </p>
                </div>
              </div>
            </div>

            {/* Address Bar */}
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] px-4 py-2.5 text-xs font-medium text-[#475569]">
              <MapPin className="h-4 w-4 shrink-0 text-[#EC4899]" />
              <span className="truncate">
                {restaurant.address.street}, {restaurant.address.city},{' '}
                {restaurant.address.state}, {restaurant.address.country}
              </span>
            </div>

            {/* Primary CTA Button */}
            {settings.qrOrderingReady && restaurant.slug ? (
              <Link
                href={menuHref}
                className="flex h-12 w-full items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[#FF7A18] to-[#EA580C] px-6 text-sm font-bold text-white shadow-[0_10px_25px_-6px_rgba(234,88,12,0.55)] transition-all hover:brightness-105 active:scale-[0.99] sm:h-13 sm:text-base"
              >
                <ConciergeBell className="h-5 w-5" />
                <span>Browse Menu &amp; Order</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <div className="flex items-center justify-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-5 py-3 text-xs font-semibold text-amber-800">
                <Clock className="h-4 w-4 shrink-0" />
                <span>QR Ordering Paused — Ask a waiter for assistance</span>
              </div>
            )}

            {/* Bottom 4 Quick Feature Pills */}
            <div className="grid grid-cols-4 divide-x divide-[#F1F5F9] border-t border-[#F1F5F9] pt-4 text-center">
              <Link
                href={menuHref}
                className="group flex flex-col items-center gap-1.5 px-1 transition-opacity hover:opacity-80"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-50 text-[#7C3AED]">
                  <ClipboardList className="h-4 w-4" />
                </span>
                <span className="text-[11px] font-semibold text-[#374151]">Digital Menu</span>
              </Link>

              <Link
                href={menuHref}
                className="group flex flex-col items-center gap-1.5 px-1 transition-opacity hover:opacity-80"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-[#F59E0B]">
                  <Zap className="h-4 w-4" />
                </span>
                <span className="text-[11px] font-semibold text-[#374151]">Quick Ordering</span>
              </Link>

              <Link
                href={`${menuHref}#table-services`}
                className="group flex flex-col items-center gap-1.5 px-1 transition-opacity hover:opacity-80"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-[#EF4444]">
                  <ConciergeBell className="h-4 w-4" />
                </span>
                <span className="text-[11px] font-semibold text-[#374151]">Table Service</span>
              </Link>

              <Link
                href={`${menuHref}#table-services`}
                className="group flex flex-col items-center gap-1.5 px-1 transition-opacity hover:opacity-80"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-yellow-50 text-[#EAB308]">
                  <Star className="h-4 w-4" />
                </span>
                <span className="text-[11px] font-semibold text-[#374151]">Share Feedback</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Footer */}
        <p className="text-center text-xs font-medium text-[#64748B]">
          Powered by <span className="font-bold text-[#EA580C]">Smart Restaurant OS</span>
        </p>
      </div>
    </main>
  );
}
