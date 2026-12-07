'use client';

import { QrCode } from 'lucide-react';
import Image from 'next/image';
import QRCode from 'qrcode';
import * as React from 'react';
import { normalizePublicQrUrl } from '@/features/tables/table-status';
import { QrPrintLayout } from '@/types/phase3';

export interface QrCardBranding {
  restaurantName: string;
  logo?: string;
  primaryColor: string;
  secondaryColor: string;
  showRestaurantName: boolean;
  showTableNumber: boolean;
}

interface QrPrintCardProps {
  tableNumber: string;
  displayName: string;
  floor: string;
  capacity: number;
  qrVersion: number;
  qrUrl?: string | null;
  qrPngDataUrl: string | null;
  layout: QrPrintLayout;
  branding: QrCardBranding;
}

export function QrPrintCard({
  tableNumber,
  displayName,
  floor,
  capacity,
  qrVersion,
  qrUrl,
  qrPngDataUrl,
  layout,
  branding,
}: QrPrintCardProps) {
  const normalizedUrl = React.useMemo(() => normalizePublicQrUrl(qrUrl), [qrUrl]);
  const [clientDataUrl, setClientDataUrl] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    if (!normalizedUrl) {
      return;
    }
    void QRCode.toDataURL(normalizedUrl, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 480,
      color: {
        dark: branding.primaryColor || '#111827',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) {
          setClientDataUrl(url);
        }
      })
      .catch(() => {
        if (active) {
          setClientDataUrl(null);
        }
      });

    return () => {
      active = false;
    };
  }, [normalizedUrl, branding.primaryColor]);

  const effectiveQrImageSrc = normalizedUrl ? (clientDataUrl ?? qrPngDataUrl) : qrPngDataUrl;

  const qrImage = effectiveQrImageSrc ? (
    <Image
      src={effectiveQrImageSrc}
      alt={`QR code for table ${tableNumber}`}
      width={184}
      height={184}
      unoptimized
      className="h-44 w-44 rounded-lg bg-white object-contain p-1.5"
    />
  ) : (
    <div className="flex h-44 w-44 flex-col items-center justify-center rounded-lg border border-dashed border-[#E5E7EB] bg-[#F8FAFC] text-xs text-[#64748B]">
      <QrCode className="mb-2 h-8 w-8 text-[#94A3B8]" />
      QR unavailable
    </div>
  );

  if (layout === 'BRANDED_COLOR') {
    return (
      <div
        className="flex flex-col items-center justify-between overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white text-center shadow-sm break-inside-avoid"
        style={{
          borderTopWidth: '6px',
          borderTopColor: branding.primaryColor,
        }}
      >
        <div
          className="w-full px-5 py-4 text-white"
          style={{
            background: `linear-gradient(135deg, ${branding.primaryColor}, ${branding.secondaryColor})`,
          }}
        >
          {branding.logo && (
            <Image
              src={branding.logo}
              alt={branding.restaurantName}
              width={44}
              height={44}
              unoptimized
              className="mx-auto mb-2 h-11 w-11 rounded-xl bg-white/95 object-cover p-0.5 shadow-sm"
            />
          )}
          {branding.showRestaurantName && (
            <p className="text-sm font-bold tracking-tight">{branding.restaurantName}</p>
          )}
          <p className="mt-0.5 text-[11px] font-medium uppercase tracking-widest text-white/90">
            Scan to View Menu
          </p>
        </div>

        <div className="flex flex-col items-center px-5 py-4">
          <div className="rounded-xl border border-[#E5E7EB] bg-white p-2 shadow-xs">
            {qrImage}
          </div>
          {branding.showTableNumber && (
            <div className="mt-3">
              <p className="text-lg font-extrabold tracking-tight text-[#111827]">
                Table {tableNumber}
              </p>
              <p className="text-xs text-[#64748B]">
                {displayName} · {floor} · {capacity} seats
              </p>
            </div>
          )}
        </div>

        <div className="w-full border-t border-[#E5E7EB] bg-[#F8FAFC] px-4 py-2 text-[10px] font-medium text-[#64748B]">
          Restroonly · QR v{qrVersion}
        </div>
      </div>
    );
  }

  if (layout === 'TENT_CARD') {
    return (
      <div className="flex flex-col overflow-hidden rounded-2xl border-2 border-[#111827]/15 bg-white text-center shadow-sm break-inside-avoid">
        <div className="border-b border-dashed border-[#D1D5DB] bg-[#F8FAFC] px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#64748B]">
            Table Tent Fold Line
          </p>
          {branding.showTableNumber && (
            <p className="mt-1 text-base font-bold text-[#111827]">
              Table {tableNumber}
            </p>
          )}
        </div>

        <div className="flex flex-col items-center px-5 py-5">
          {branding.showRestaurantName && (
            <div className="mb-3 flex items-center justify-center gap-2">
              {branding.logo && (
                <Image
                  src={branding.logo}
                  alt={branding.restaurantName}
                  width={28}
                  height={28}
                  unoptimized
                  className="h-7 w-7 rounded-lg object-cover"
                />
              )}
              <span className="text-sm font-bold text-[#111827]">
                {branding.restaurantName}
              </span>
            </div>
          )}

          <div
            className="rounded-2xl border-2 p-2.5"
            style={{ borderColor: branding.primaryColor }}
          >
            {qrImage}
          </div>

          <div className="mt-3 space-y-0.5">
            <span
              className="inline-block rounded-full px-3 py-1 text-[11px] font-semibold text-white"
              style={{ backgroundColor: branding.primaryColor }}
            >
              Scan to View Menu
            </span>
            {branding.showTableNumber && (
              <p className="pt-1 text-xs font-medium text-[#64748B]">
                {floor} · {capacity} Seats · v{qrVersion}
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-between rounded-2xl border border-[#E5E7EB] bg-white p-5 text-center shadow-xs break-inside-avoid">
      <div className="space-y-1">
        {branding.showRestaurantName && (
          <p className="text-sm font-semibold text-[#111827]">{branding.restaurantName}</p>
        )}
        <p className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
          Digital Table QR
        </p>
      </div>

      <div className="my-3 rounded-xl border border-[#F1F5F9] bg-white p-1">{qrImage}</div>

      <div className="space-y-0.5">
        {branding.showTableNumber && (
          <p className="text-base font-bold text-[#111827]">Table {tableNumber}</p>
        )}
        <p className="text-xs text-[#64748B]">
          {floor} · {capacity} seats · QR v{qrVersion}
        </p>
      </div>
    </div>
  );
}
