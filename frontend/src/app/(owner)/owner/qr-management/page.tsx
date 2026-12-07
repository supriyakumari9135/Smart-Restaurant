'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckSquare,
  Download,
  ExternalLink,
  Printer,
  QrCode,
  RefreshCw,
  Square,
} from 'lucide-react';
import Link from 'next/link';
import QRCode from 'qrcode';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { SearchBar } from '@/components/common/search-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PERMISSIONS } from '@/constants/permissions';
import { APP_ROUTES } from '@/constants/routes';
import { QrPrintCard } from '@/features/tables/components/qr-print-card';
import {
  TABLE_STATUS_META,
  normalizePublicQrUrl,
  triggerBlobDownload,
} from '@/features/tables/table-status';
import { extractApiErrorMessage } from '@/lib/api-client';
import { diningSectionsService } from '@/services/dining-sections.service';
import { tablesService } from '@/services/tables.service';
import { QrPrintLayout, QrTableItem } from '@/types/phase3';

const LAYOUT_OPTIONS: { value: QrPrintLayout; label: string }[] = [
  { value: 'MINIMAL_WHITE', label: 'Minimal White' },
  { value: 'BRANDED_COLOR', label: 'Branded Color' },
  { value: 'TENT_CARD', label: 'Tent Card' },
];

export default function OwnerQrManagementPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState('');
  const [floorFilter, setFloorFilter] = React.useState('');
  const [sectionFilter, setSectionFilter] = React.useState('');
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [layoutOverride, setLayoutOverride] = React.useState<QrPrintLayout | null>(null);
  const [regenTarget, setRegenTarget] = React.useState<QrTableItem | null>(null);
  const [downloadingBulk, setDownloadingBulk] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const qrQuery = useQuery({
    queryKey: ['qr-management-tables', { search, floorFilter, sectionFilter }],
    queryFn: () =>
      tablesService.listQrTables({
        search: search.trim() || undefined,
        floor: floorFilter || undefined,
        sectionId: sectionFilter || undefined,
      }),
  });

  const sectionsQuery = useQuery({
    queryKey: ['dining-sections'],
    queryFn: () => diningSectionsService.listSections(),
  });

  const floorsQuery = useQuery({
    queryKey: ['table-floors'],
    queryFn: () => tablesService.listFloors(),
  });

  const regenerateMutation = useMutation({
    mutationFn: (tableId: string) => tablesService.regenerateQr(tableId),
    onSuccess: async (res) => {
      setRegenTarget(null);
      setFeedback({
        type: 'success',
        text: `QR regenerated for Table ${res.tableNumber} (now v${res.qrVersion}).`,
      });
      await queryClient.invalidateQueries({ queryKey: ['qr-management-tables'] });
    },
    onError: (err) => {
      setFeedback({ type: 'error', text: extractApiErrorMessage(err) });
    },
  });

  const items = React.useMemo(() => qrQuery.data?.items ?? [], [qrQuery.data]);
  const brandingMeta = qrQuery.data?.branding;
  const activeLayout: QrPrintLayout =
    layoutOverride ?? brandingMeta?.qrSettings.printLayout ?? 'BRANDED_COLOR';

  const cardBranding = React.useMemo(
    () => ({
      restaurantName: brandingMeta?.restaurantName ?? 'Restroonly',
      logo: brandingMeta?.logo,
      primaryColor: brandingMeta?.primaryColor ?? '#2563EB',
      secondaryColor: brandingMeta?.secondaryColor ?? '#8B5CF6',
      showRestaurantName: brandingMeta?.qrSettings.showRestaurantName ?? true,
      showTableNumber: brandingMeta?.qrSettings.showTableNumber ?? true,
    }),
    [brandingMeta]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === items.length && items.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((item) => item.id));
    }
  };

  const generateNormalizedQrBlob = async (
    item: QrTableItem,
    format: 'png' | 'svg'
  ): Promise<Blob> => {
    const normalizedUrl = normalizePublicQrUrl(item.qrUrl);
    if (normalizedUrl && normalizedUrl !== item.qrUrl) {
      const darkColor = brandingMeta?.primaryColor ?? '#111827';
      if (format === 'svg') {
        const svg = await QRCode.toString(normalizedUrl, {
          type: 'svg',
          errorCorrectionLevel: 'M',
          margin: 2,
          width: 480,
          color: { dark: darkColor, light: '#FFFFFF' },
        });
        return new Blob([svg], { type: 'image/svg+xml' });
      }
      const dataUrl = await QRCode.toDataURL(normalizedUrl, {
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 600,
        color: { dark: darkColor, light: '#FFFFFF' },
      });
      const res = await fetch(dataUrl);
      return res.blob();
    }
    return tablesService.downloadTableQrBlob(item.id, format);
  };

  const handleDownloadSingle = async (item: QrTableItem, format: 'png' | 'svg') => {
    try {
      const blob = await generateNormalizedQrBlob(item, format);
      triggerBlobDownload(blob, `table-${item.tableNumber}-qr.${format}`);
    } catch (err) {
      setFeedback({ type: 'error', text: extractApiErrorMessage(err) });
    }
  };

  const handleBulkDownload = async (format: 'png' | 'svg') => {
    const targets =
      selectedIds.length > 0
        ? items.filter((item) => selectedIds.includes(item.id))
        : items;

    if (targets.length === 0) return;

    setDownloadingBulk(true);
    setFeedback(null);
    try {
      for (const item of targets) {
        const blob = await generateNormalizedQrBlob(item, format);
        triggerBlobDownload(blob, `table-${item.tableNumber}-qr.${format}`);
      }
      setFeedback({
        type: 'success',
        text: `Downloaded ${targets.length} ${format.toUpperCase()} QR files.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: extractApiErrorMessage(err) });
    } finally {
      setDownloadingBulk(false);
    }
  };

  const printableItems = React.useMemo(() => {
    if (selectedIds.length === 0) return items;
    return items.filter((item) => selectedIds.includes(item.id));
  }, [items, selectedIds]);

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.QR_MANAGE]}>
      <>
        <div className="space-y-6">
          <div className="print:hidden space-y-6">
            <PageHeader
              title="QR Code & Print Center"
              description="Preview printable table QR cards, switch print templates, batch download PNG/SVG, and rotate tokens."
              badge={<Badge variant="default">{items.length} QR Cards</Badge>}
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    disabled={downloadingBulk || items.length === 0}
                    onClick={() => void handleBulkDownload('png')}
                  >
                    <Download className="h-4 w-4" />
                    Download {selectedIds.length > 0 ? `Selected (${selectedIds.length})` : 'All'} PNG
                  </Button>
                  <Button
                    variant="outline"
                    disabled={downloadingBulk || items.length === 0}
                    onClick={() => void handleBulkDownload('svg')}
                  >
                    <Download className="h-4 w-4" />
                    SVG Batch
                  </Button>
                  <Button
                    variant="default"
                    disabled={printableItems.length === 0}
                    onClick={() => window.print()}
                  >
                    <Printer className="h-4 w-4" />
                    Print {selectedIds.length > 0 ? `${selectedIds.length} Cards` : 'All Cards'}
                  </Button>
                </div>
              }
            />

            {feedback && (
              <div
                className={
                  feedback.type === 'success'
                    ? 'flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-[#10B981]'
                    : 'flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-[#EF4444]'
                }
              >
                <span>{feedback.text}</span>
                <button
                  type="button"
                  onClick={() => setFeedback(null)}
                  className="text-xs underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            <Card>
              <CardContent className="space-y-4 p-4 sm:p-5">
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <SearchBar
                    value={search}
                    onChange={setSearch}
                    placeholder="Search table number or name..."
                  />

                  <select
                    value={floorFilter}
                    onChange={(event) => setFloorFilter(event.target.value)}
                    className="h-11 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm text-[#111827] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    aria-label="Filter QR cards by floor"
                  >
                    <option value="">All Floors</option>
                    {(floorsQuery.data ?? []).map((floor) => (
                      <option key={floor.floor} value={floor.floor}>
                        {floor.floor} ({floor.total})
                      </option>
                    ))}
                  </select>

                  <select
                    value={sectionFilter}
                    onChange={(event) => setSectionFilter(event.target.value)}
                    className="h-11 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm text-[#111827] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    aria-label="Filter QR cards by dining section"
                  >
                    <option value="">All Sections</option>
                    {(sectionsQuery.data ?? []).map((section) => (
                      <option key={section.id} value={section.id}>
                        {section.name}
                      </option>
                    ))}
                  </select>

                  <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-1">
                    {LAYOUT_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setLayoutOverride(option.value)}
                        className={
                          activeLayout === option.value
                            ? 'flex-1 rounded-lg bg-[#2563EB] px-2.5 py-2 text-xs font-semibold text-white shadow-xs'
                            : 'flex-1 rounded-lg px-2.5 py-2 text-xs font-medium text-[#64748B] hover:text-[#111827]'
                        }
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>

                {items.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 text-xs text-[#64748B]">
                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      className="inline-flex items-center gap-2 font-semibold text-[#111827] hover:text-[#2563EB]"
                    >
                      {selectedIds.length === items.length ? (
                        <CheckSquare className="h-4 w-4 text-[#2563EB]" />
                      ) : (
                        <Square className="h-4 w-4 text-[#64748B]" />
                      )}
                      {selectedIds.length === items.length
                        ? 'Deselect all tables'
                        : `Select all ${items.length} tables`}
                    </button>
                    <span>
                      {selectedIds.length > 0
                        ? `${selectedIds.length} selected for batch export / print`
                        : 'No selection — batch export and print include all visible tables'}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {qrQuery.isLoading ? (
            <LoadingState label="Generating QR previews..." />
          ) : qrQuery.isError ? (
            <ErrorState
              title="Unable to load QR catalog"
              message={extractApiErrorMessage(qrQuery.error)}
              onRetry={() => void qrQuery.refetch()}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={QrCode}
              title="No QR tables to display"
              description="Create dining tables first to inspect, download, and print branded QR cards."
              action={
                <Link href={APP_ROUTES.OWNER_TABLES_CREATE}>
                  <Button>Add First Table</Button>
                </Link>
              }
            />
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 print:hidden">
                {items.map((item) => {
                  const isSelected = selectedIds.includes(item.id);
                  const statusMeta = TABLE_STATUS_META[item.status];
                  const normalizedQrUrl = normalizePublicQrUrl(item.qrUrl);
                  return (
                    <Card
                      key={item.id}
                      className={
                        isSelected
                          ? 'border-[#2563EB] ring-2 ring-[#2563EB]/20'
                          : 'border-[#E5E7EB]'
                      }
                    >
                      <CardContent className="space-y-4 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#111827]">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelect(item.id)}
                              className="h-4 w-4 accent-[#2563EB]"
                            />
                            Table {item.tableNumber}
                          </label>
                          <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                        </div>

                        <QrPrintCard
                          tableNumber={item.tableNumber}
                          displayName={item.displayName}
                          floor={item.floor}
                          capacity={item.capacity}
                          qrVersion={item.qrVersion}
                          qrUrl={normalizedQrUrl}
                          qrPngDataUrl={item.qrPngDataUrl}
                          layout={activeLayout}
                          branding={cardBranding}
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void handleDownloadSingle(item, 'png')}
                            >
                              PNG
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void handleDownloadSingle(item, 'svg')}
                            >
                              SVG
                            </Button>
                            {normalizedQrUrl && (
                              <Link href={normalizedQrUrl} target="_blank">
                                <Button size="sm" variant="ghost" title="Open public QR URL">
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </Button>
                              </Link>
                            )}
                          </div>

                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setRegenTarget(item)}
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Rotate
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              <div className="hidden print:grid print:grid-cols-2 print:gap-6">
                {printableItems.map((item) => (
                  <QrPrintCard
                    key={`print-${item.id}`}
                    tableNumber={item.tableNumber}
                    displayName={item.displayName}
                    floor={item.floor}
                    capacity={item.capacity}
                    qrVersion={item.qrVersion}
                    qrUrl={normalizePublicQrUrl(item.qrUrl)}
                    qrPngDataUrl={item.qrPngDataUrl}
                    layout={activeLayout}
                    branding={cardBranding}
                  />
                ))}
              </div>
            </>
          )}

          <Dialog open={Boolean(regenTarget)} onOpenChange={(open) => !open && setRegenTarget(null)}>
            <DialogContent className="sm:max-w-md print:hidden">
              <DialogHeader>
                <DialogTitle>
                  Rotate QR Token {regenTarget ? `— Table ${regenTarget.tableNumber}` : ''}
                </DialogTitle>
                <DialogDescription>
                  Rotating the QR token invalidates any existing stickers for this table immediately
                  and creates QR v{(regenTarget?.qrVersion ?? 1) + 1}.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setRegenTarget(null)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  disabled={regenerateMutation.isPending}
                  onClick={() => regenTarget && regenerateMutation.mutate(regenTarget.id)}
                >
                  {regenerateMutation.isPending ? 'Rotating...' : 'Confirm Rotate'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </>
    </ProtectedRoute>
  );
}
