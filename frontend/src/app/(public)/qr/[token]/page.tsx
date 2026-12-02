'use client';

import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock, MapPin, QrCode, Users, Utensils } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
      <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="w-full max-w-md">
          <LoadingState label="Validating table QR code..." />
        </div>
      </main>
    );
  }

  if (qrQuery.isError || !qrQuery.data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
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
  const primaryColor = restaurant.branding.primaryColor || '#2563EB';
  const secondaryColor = restaurant.branding.secondaryColor || '#8B5CF6';

  return (
    <main className="min-h-screen bg-[#F8FAFC] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-lg space-y-6">
        <Card className="overflow-hidden border-[#E5E7EB] shadow-md">
          <div
            className="relative h-36 w-full"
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
                className="object-cover opacity-35"
              />
            )}
            <div className="relative z-10 flex h-full flex-col justify-end p-5 text-white">
              <div className="flex items-center gap-3">
                {restaurant.logo ? (
                  <Image
                    src={restaurant.logo}
                    alt={restaurant.displayName}
                    width={52}
                    height={52}
                    unoptimized
                    className="h-13 w-13 rounded-2xl border border-white/40 bg-white object-cover p-0.5 shadow-sm"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-xs">
                    <Utensils className="h-6 w-6 text-white" />
                  </div>
                )}
                <div>
                  {settings.showRestaurantName && (
                    <h1 className="text-xl font-bold tracking-tight">{restaurant.displayName}</h1>
                  )}
                  <p className="text-xs font-medium text-white/90">{restaurant.restaurantType}</p>
                </div>
              </div>
            </div>
          </div>

          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-lg">
                  {settings.showTableNumber
                    ? `Welcome to Table ${table.tableNumber}`
                    : 'Welcome to Your Table'}
                </CardTitle>
                <CardDescription>
                  {table.displayName} · {table.floor}
                </CardDescription>
              </div>
              <Badge variant={settings.qrOrderingReady ? 'green' : 'yellow'}>
                {settings.qrOrderingReady ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <Clock className="h-3.5 w-3.5" />
                )}
                {settings.qrOrderingReady ? 'Digital Dining Active' : 'Menu Preview Soon'}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {restaurant.description && (
              <p className="text-sm leading-relaxed text-[#64748B]">{restaurant.description}</p>
            )}

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 text-xs">
              <div className="flex items-center gap-2 text-[#111827]">
                <Users className="h-4 w-4 text-[#2563EB]" />
                <span>Seating for {table.capacity}</span>
              </div>
              <div className="flex items-center gap-2 text-[#111827]">
                <QrCode className="h-4 w-4 text-[#8B5CF6]" />
                <span>Verified QR v{table.qrVersion}</span>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-[#E5E7EB] bg-white p-3.5 text-xs text-[#64748B]">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#EC4899]" />
              <span>
                {restaurant.address.street}, {restaurant.address.city}, {restaurant.address.state},{' '}
                {restaurant.address.country}
              </span>
            </div>

            <div
              className="space-y-3 rounded-xl p-4 text-center text-xs text-white"
              style={{ backgroundColor: primaryColor }}
            >
              <p className="font-semibold">
                {settings.qrOrderingReady
                  ? 'Your table is verified. Browse our digital menu and place your dine-in order directly from your phone.'
                  : 'QR ordering is currently paused by the restaurant. Please ask your waiter for assistance.'}
              </p>
              {settings.qrOrderingReady && restaurant.slug && (
                <Link
                  href={`/r/${encodeURIComponent(restaurant.slug)}/table/${encodeURIComponent(token)}`}
                  className="block"
                >
                  <Button
                    type="button"
                    variant="orange"
                    size="lg"
                    className="w-full font-bold shadow-sm"
                  >
                    Browse Menu &amp; Order
                  </Button>
                </Link>
              )}
            </div>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-[#94A3B8]">
          Powered by Smart Restaurant OS
        </p>
      </div>
    </main>
  );
}
