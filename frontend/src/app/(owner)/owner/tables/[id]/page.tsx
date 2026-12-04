'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarClock,
  Clock,
  Download,
  ExternalLink,
  History,
  QrCode,
  RefreshCw,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { PERMISSIONS } from '@/constants/permissions';
import { APP_ROUTES } from '@/constants/routes';
import {
  RESERVATION_STATUS_META,
  TABLE_STATUS_META,
  triggerBlobDownload,
} from '@/features/tables/table-status';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { diningSectionsService } from '@/services/dining-sections.service';
import { tablesService } from '@/services/tables.service';
import {
  DiningSectionItem,
  DiningTableItem,
  ReservationStatusEnum,
  TABLE_STATUS_VALUES,
  TableActivityItem,
  TableReservationItem,
  TableSessionRecord,
  TableStatusEnum,
} from '@/types/phase3';

function TableEditForm({
  table,
  sections,
  canUpdate,
  onSaved,
}: {
  table: DiningTableItem;
  sections: DiningSectionItem[];
  canUpdate: boolean;
  onSaved: (message: string) => void;
}) {
  const [tableNumber, setTableNumber] = React.useState(table.tableNumber);
  const [displayName, setDisplayName] = React.useState(table.displayName);
  const [capacity, setCapacity] = React.useState(String(table.capacity));
  const [floor, setFloor] = React.useState(table.floor);
  const [sectionId, setSectionId] = React.useState(table.sectionId ?? '');
  const [description, setDescription] = React.useState(table.description ?? '');
  const [isActive, setIsActive] = React.useState(table.isActive);
  const [error, setError] = React.useState<string | null>(null);

  const updateMutation = useMutation({
    mutationFn: () =>
      tablesService.updateTable(table.id, {
        tableNumber: tableNumber.trim(),
        displayName: displayName.trim() || undefined,
        capacity: Number(capacity) || 1,
        floor: floor.trim(),
        sectionId: sectionId || '',
        description: description.trim() || undefined,
        isActive,
      }),
    onSuccess: () => {
      setError(null);
      onSaved('Table configuration saved.');
    },
    onError: (err) => {
      setError(extractApiErrorMessage(err));
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Table Configuration</CardTitle>
        <CardDescription>
          Update seating capacity, dining section assignment, and operational status.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            updateMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Table Number</label>
              <Input
                value={tableNumber}
                onChange={(event) => setTableNumber(event.target.value)}
                disabled={!canUpdate}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Display Name</label>
              <Input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                disabled={!canUpdate}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Capacity (Seats)</label>
              <Input
                type="number"
                min={1}
                max={50}
                value={capacity}
                onChange={(event) => setCapacity(event.target.value)}
                disabled={!canUpdate}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Floor</label>
              <Input
                value={floor}
                onChange={(event) => setFloor(event.target.value)}
                disabled={!canUpdate}
                required
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Dining Section</label>
              <select
                value={sectionId}
                onChange={(event) => setSectionId(event.target.value)}
                disabled={!canUpdate}
                className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm text-[#111827] focus:border-[#2563EB] focus:bg-white focus:outline-none"
              >
                <option value="">Unassigned</option>
                {sections.map((section) => (
                  <option key={section.id} value={section.id}>
                    {section.name} ({section.floor})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end pb-1">
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-medium text-[#111827]">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(event) => setIsActive(event.target.checked)}
                  disabled={!canUpdate}
                  className="h-4 w-4 accent-[#2563EB]"
                />
                Table is active for guests
              </label>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">Description / Notes</label>
            <textarea
              rows={2}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={!canUpdate}
              className="w-full rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-sm text-[#111827] focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#EF4444]">
              {error}
            </div>
          )}

          {canUpdate && (
            <div className="flex justify-end">
              <Button type="submit" disabled={updateMutation.isPending}>
                <Save className="h-4 w-4" />
                {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

export default function OwnerTableDetailPage() {
  const params = useParams<{ id: string }>();
  const tableId = params?.id ?? '';
  const router = useRouter();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();

  const canUpdate = hasPermission(PERMISSIONS.TABLES_UPDATE);
  const canDelete = hasPermission(PERMISSIONS.TABLES_DELETE);
  const canManageSessions = hasPermission(PERMISSIONS.SESSIONS_MANAGE);
  const canManageReservations = hasPermission(PERMISSIONS.RESERVATIONS_MANAGE);
  const canManageQr = hasPermission(PERMISSIONS.QR_MANAGE);

  const [feedback, setFeedback] = React.useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [guestCount, setGuestCount] = React.useState('2');
  const [guestName, setGuestName] = React.useState('');
  const [sessionNotes, setSessionNotes] = React.useState('');

  const [resCustomerName, setResCustomerName] = React.useState('');
  const [resCustomerPhone, setResCustomerPhone] = React.useState('');
  const [resPartySize, setResPartySize] = React.useState('2');
  const [resTime, setResTime] = React.useState('');

  const [confirmRegenOpen, setConfirmRegenOpen] = React.useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);
  const [historyPage, setHistoryPage] = React.useState(1);

  const detailQuery = useQuery({
    queryKey: ['table-detail', tableId],
    queryFn: () => tablesService.getTableById(tableId),
    enabled: Boolean(tableId),
  });

  const historyQuery = useQuery({
    queryKey: ['table-history', tableId, historyPage],
    queryFn: () => tablesService.getTableHistory(tableId, historyPage, 8),
    enabled: Boolean(tableId),
    placeholderData: (prev) => prev,
  });

  const sectionsQuery = useQuery({
    queryKey: ['dining-sections'],
    queryFn: () => diningSectionsService.listSections(),
  });

  const qrQuery = useQuery({
    queryKey: ['qr-table-single', tableId],
    queryFn: () => tablesService.listQrTables(),
    enabled: canManageQr && Boolean(tableId),
  });

  const invalidateDetail = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['table-detail', tableId] }),
      queryClient.invalidateQueries({ queryKey: ['owner-tables'] }),
      queryClient.invalidateQueries({ queryKey: ['active-table-sessions'] }),
      queryClient.invalidateQueries({ queryKey: ['qr-table-single', tableId] }),
    ]);
  }, [queryClient, tableId]);

  const statusMutation = useMutation({
    mutationFn: (status: TableStatusEnum) => tablesService.updateTableStatus(tableId, status),
    onSuccess: (updated) => {
      setFeedback({
        type: 'success',
        text: `Status changed to ${TABLE_STATUS_META[updated.status].label}.`,
      });
      void invalidateDetail();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const openSessionMutation = useMutation({
    mutationFn: () =>
      tablesService.openSession(tableId, {
        guestCount: Number(guestCount) || 1,
        guestName: guestName.trim() || undefined,
        notes: sessionNotes.trim() || undefined,
      }),
    onSuccess: () => {
      setGuestName('');
      setSessionNotes('');
      setFeedback({ type: 'success', text: 'Dining session opened.' });
      void invalidateDetail();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const closeSessionMutation = useMutation({
    mutationFn: (sessionId: string) => tablesService.closeSession(tableId, sessionId),
    onSuccess: () => {
      setFeedback({ type: 'success', text: 'Dining session closed.' });
      void invalidateDetail();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const createReservationMutation = useMutation({
    mutationFn: () =>
      tablesService.createReservation(tableId, {
        customerName: resCustomerName.trim(),
        customerPhone: resCustomerPhone.trim(),
        partySize: Number(resPartySize) || 2,
        reservedFor: new Date(resTime).toISOString(),
        durationMinutes: 90,
      }),
    onSuccess: () => {
      setResCustomerName('');
      setResCustomerPhone('');
      setResTime('');
      setFeedback({ type: 'success', text: 'Reservation added.' });
      void invalidateDetail();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const reservationStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ReservationStatusEnum }) =>
      tablesService.updateReservationStatus(id, status),
    onSuccess: () => {
      setFeedback({ type: 'success', text: 'Reservation status updated.' });
      void invalidateDetail();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const regenerateQrMutation = useMutation({
    mutationFn: () => tablesService.regenerateQr(tableId),
    onSuccess: (res) => {
      setConfirmRegenOpen(false);
      setFeedback({
        type: 'success',
        text: `QR regenerated to v${res.qrVersion}. Previous printed QR codes are now invalid.`,
      });
      void invalidateDetail();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const deleteMutation = useMutation({
    mutationFn: () => tablesService.deleteTable(tableId),
    onSuccess: (res) => {
      setConfirmDeleteOpen(false);
      if (res.mode === 'deactivated') {
        setFeedback({
          type: 'success',
          text: 'Table has session or reservation history, so it was safely deactivated.',
        });
        void invalidateDetail();
      } else {
        router.push(APP_ROUTES.OWNER_TABLES);
      }
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const handleDownloadQr = async (format: 'png' | 'svg', tableNumber: string) => {
    try {
      const blob = await tablesService.downloadTableQrBlob(tableId, format);
      triggerBlobDownload(blob, `table-${tableNumber}-qr.${format}`);
    } catch (err) {
      setFeedback({ type: 'error', text: extractApiErrorMessage(err) });
    }
  };

  if (detailQuery.isLoading) {
    return (
      <ProtectedRoute requiredPermissions={[PERMISSIONS.TABLES_READ]}>
        <>
          <LoadingState label="Loading table details..." />
        </>
      </ProtectedRoute>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <ProtectedRoute requiredPermissions={[PERMISSIONS.TABLES_READ]}>
        <>
          <ErrorState
            title="Unable to load table"
            message={extractApiErrorMessage(detailQuery.error)}
            onRetry={() => void detailQuery.refetch()}
          />
        </>
      </ProtectedRoute>
    );
  }

  const { table, activeSession, upcomingReservations, recentHistory } = detailQuery.data;
  const statusMeta = TABLE_STATUS_META[table.status];
  const matchedQr = (qrQuery.data?.items ?? []).find((item) => item.id === table.id);

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.TABLES_READ]}>
      <>
        <div className="space-y-6">
          <PageHeader
            title={`Table ${table.tableNumber} — ${table.displayName}`}
            description={`${table.floor}${table.section ? ` · ${table.section.name}` : ''} · Capacity ${table.capacity} seats`}
            badge={
              <Badge variant={statusMeta.variant}>
                <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                {statusMeta.label}
              </Badge>
            }
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Link href={APP_ROUTES.OWNER_TABLES}>
                  <Button variant="outline">
                    <ArrowLeft className="h-4 w-4" />
                    All Tables
                  </Button>
                </Link>
                {canDelete && (
                  <Button variant="destructive" onClick={() => setConfirmDeleteOpen(true)}>
                    <Trash2 className="h-4 w-4" />
                    Remove Table
                  </Button>
                )}
              </div>
            }
          />

          {feedback && (
            <div
              className={
                feedback.type === 'success'
                  ? 'rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-[#10B981]'
                  : 'rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-[#EF4444]'
              }
            >
              {feedback.text}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <TableEditForm
                key={`${table.id}-${table.updatedAt}`}
                table={table}
                sections={sectionsQuery.data ?? []}
                canUpdate={canUpdate}
                onSaved={(message) => {
                  setFeedback({ type: 'success', text: message });
                  void invalidateDetail();
                }}
              />

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <CalendarClock className="h-5 w-5 text-[#8B5CF6]" />
                    Table Reservations
                  </CardTitle>
                  <CardDescription>
                    Schedule upcoming table bookings and transition guests cleanly.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  {canManageReservations && (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        createReservationMutation.mutate();
                      }}
                      className="grid gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 sm:grid-cols-2"
                    >
                      <Input
                        placeholder="Customer name *"
                        value={resCustomerName}
                        onChange={(event) => setResCustomerName(event.target.value)}
                        required
                      />
                      <Input
                        placeholder="Phone number *"
                        value={resCustomerPhone}
                        onChange={(event) => setResCustomerPhone(event.target.value)}
                        required
                      />
                      <Input
                        type="number"
                        min={1}
                        max={table.capacity * 2}
                        placeholder="Party size"
                        value={resPartySize}
                        onChange={(event) => setResPartySize(event.target.value)}
                        required
                      />
                      <Input
                        type="datetime-local"
                        value={resTime}
                        onChange={(event) => setResTime(event.target.value)}
                        required
                      />
                      <div className="sm:col-span-2 flex justify-end">
                        <Button
                          type="submit"
                          size="sm"
                          disabled={createReservationMutation.isPending}
                        >
                          {createReservationMutation.isPending ? 'Saving...' : 'Add Reservation'}
                        </Button>
                      </div>
                    </form>
                  )}

                  {upcomingReservations.length === 0 ? (
                    <p className="text-sm text-[#64748B]">
                      No upcoming reservations scheduled for this table.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E5E7EB]">
                      {upcomingReservations.map((reservation: TableReservationItem) => {
                        const resId = reservation.id ?? reservation._id ?? '';
                        const resMeta = RESERVATION_STATUS_META[reservation.status];
                        return (
                          <div
                            key={resId}
                            className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-[#111827]">
                                  {reservation.customerName}
                                </span>
                                <Badge variant={resMeta.variant}>{resMeta.label}</Badge>
                              </div>
                              <p className="text-xs text-[#64748B]">
                                {reservation.customerPhone} · {reservation.partySize} guests ·{' '}
                                {new Date(reservation.reservedFor).toLocaleString()}
                              </p>
                            </div>

                            {canManageReservations && (
                              <select
                                value={reservation.status}
                                onChange={(event) =>
                                  reservationStatusMutation.mutate({
                                    id: resId,
                                    status: event.target.value as ReservationStatusEnum,
                                  })
                                }
                                className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#111827]"
                              >
                                <option value="PENDING">Pending</option>
                                <option value="CONFIRMED">Confirmed</option>
                                <option value="SEATED">Seated</option>
                                <option value="COMPLETED">Completed</option>
                                <option value="CANCELLED">Cancelled</option>
                                <option value="NO_SHOW">No Show</option>
                              </select>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <History className="h-5 w-5 text-[#2563EB]" />
                    Table Activity History
                  </CardTitle>
                  <CardDescription>
                    Recent status changes, sessions, QR rotations, and table updates.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {historyQuery.isLoading ? (
                    <p className="text-sm text-[#64748B]">Loading activity history...</p>
                  ) : (historyQuery.data?.items ?? recentHistory).length === 0 ? (
                    <p className="text-sm text-[#64748B]">No recorded activity yet.</p>
                  ) : (
                    <>
                      <div className="space-y-3">
                        {(historyQuery.data?.items ?? recentHistory).map((log: TableActivityItem) => (
                          <div
                            key={log._id}
                            className="flex items-start justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-[#111827]">
                                {log.action.replace(/_/g, ' ')}
                              </p>
                              {(log.previousStatus || log.newStatus) && (
                                <p className="mt-0.5 text-[#64748B]">
                                  {log.previousStatus ?? '—'} → {log.newStatus ?? '—'}
                                </p>
                              )}
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1 text-[#64748B]">
                              <Clock className="h-3 w-3" />
                              {new Date(log.timestamp).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>

                      {historyQuery.data && historyQuery.data.meta.totalPages > 1 && (
                        <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-3 text-xs">
                          <span className="text-[#64748B]">
                            Page {historyQuery.data.meta.page} of{' '}
                            {historyQuery.data.meta.totalPages} ({historyQuery.data.meta.total}{' '}
                            total)
                          </span>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={historyPage <= 1 || historyQuery.isFetching}
                              onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                            >
                              Previous
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={
                                historyPage >= historyQuery.data.meta.totalPages ||
                                historyQuery.isFetching
                              }
                              onClick={() =>
                                setHistoryPage((p) =>
                                  Math.min(historyQuery.data!.meta.totalPages, p + 1)
                                )
                              }
                            >
                              Next
                            </Button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            </div>

            <div className="space-y-6">
              {canUpdate && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Live Table Status</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <select
                      value={table.status}
                      disabled={statusMutation.isPending}
                      onChange={(event) =>
                        statusMutation.mutate(event.target.value as TableStatusEnum)
                      }
                      className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm font-medium text-[#111827] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    >
                      {TABLE_STATUS_VALUES.map((status) => (
                        <option key={status} value={status}>
                          {TABLE_STATUS_META[status].label}
                        </option>
                      ))}
                    </select>
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Users className="h-4 w-4 text-[#F97316]" />
                    Dining Session
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {activeSession ? (
                    <div className="space-y-3 rounded-xl border border-orange-200 bg-orange-50/70 p-3.5 text-xs">
                      <div className="flex items-center justify-between font-semibold text-[#111827]">
                        <span>Active Session</span>
                        <Badge variant="orange">
                          {(activeSession as TableSessionRecord).guestCount} guests
                        </Badge>
                      </div>
                      {(activeSession as TableSessionRecord).guestName && (
                        <p className="text-[#111827]">
                          Guest: {(activeSession as TableSessionRecord).guestName}
                        </p>
                      )}
                      <p className="text-[#64748B]">
                        Opened {new Date((activeSession as TableSessionRecord).openedAt).toLocaleString()}
                      </p>
                      {canManageSessions && (
                        <Button
                          variant="destructive"
                          size="sm"
                          className="w-full"
                          disabled={closeSessionMutation.isPending}
                          onClick={() =>
                            closeSessionMutation.mutate(
                              (activeSession as TableSessionRecord).id ??
                                (activeSession as TableSessionRecord)._id
                            )
                          }
                        >
                          Close Dining Session
                        </Button>
                      )}
                    </div>
                  ) : canManageSessions ? (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        openSessionMutation.mutate();
                      }}
                      className="space-y-3"
                    >
                      <Input
                        type="number"
                        min={1}
                        max={table.capacity * 2}
                        placeholder="Guest count"
                        value={guestCount}
                        onChange={(event) => setGuestCount(event.target.value)}
                        required
                      />
                      <Input
                        placeholder="Guest name (optional)"
                        value={guestName}
                        onChange={(event) => setGuestName(event.target.value)}
                      />
                      <Input
                        placeholder="Notes (optional)"
                        value={sessionNotes}
                        onChange={(event) => setSessionNotes(event.target.value)}
                      />
                      <Button
                        type="submit"
                        className="w-full"
                        disabled={!table.isActive || openSessionMutation.isPending}
                      >
                        {openSessionMutation.isPending ? 'Opening...' : 'Open Session'}
                      </Button>
                    </form>
                  ) : (
                    <p className="text-xs text-[#64748B]">No active session.</p>
                  )}
                </CardContent>
              </Card>

              {canManageQr && (
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="flex items-center gap-2 text-base">
                        <QrCode className="h-4 w-4 text-[#2563EB]" />
                        Table QR Code
                      </CardTitle>
                      <Badge variant="default">v{table.qrVersion}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {matchedQr?.qrPngDataUrl ? (
                      <div className="flex flex-col items-center rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4">
                        <Image
                          src={matchedQr.qrPngDataUrl}
                          alt={`QR Code for table ${table.tableNumber}`}
                          width={176}
                          height={176}
                          unoptimized
                          className="h-44 w-44 rounded-lg bg-white p-1.5"
                        />
                        {matchedQr.qrUrl && (
                          <Link
                            href={matchedQr.qrUrl}
                            target="_blank"
                            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
                          >
                            Test Public QR Page
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-[#E5E7EB] p-6 text-center text-xs text-[#64748B]">
                        Regenerate QR to refresh preview if needed.
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleDownloadQr('png', table.tableNumber)}
                      >
                        <Download className="h-3.5 w-3.5" />
                        PNG
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleDownloadQr('svg', table.tableNumber)}
                      >
                        <Download className="h-3.5 w-3.5" />
                        SVG
                      </Button>
                    </div>

                    <Button
                      size="sm"
                      variant="secondary"
                      className="w-full"
                      onClick={() => setConfirmRegenOpen(true)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Regenerate QR Token
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>

          <Dialog open={confirmRegenOpen} onOpenChange={setConfirmRegenOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Regenerate QR Code?</DialogTitle>
                <DialogDescription>
                  This immediately invalidates all previously printed QR stickers for Table{' '}
                  {table.tableNumber} and bumps the QR version to v{table.qrVersion + 1}.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setConfirmRegenOpen(false)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  disabled={regenerateQrMutation.isPending}
                  onClick={() => regenerateQrMutation.mutate()}
                >
                  {regenerateQrMutation.isPending ? 'Regenerating...' : 'Confirm Regenerate'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Remove Table {table.tableNumber}?</DialogTitle>
                <DialogDescription>
                  If this table has dining session or reservation history, it will be safely
                  deactivated to preserve records. Otherwise it is permanently deleted.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setConfirmDeleteOpen(false)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate()}
                >
                  {deleteMutation.isPending ? 'Removing...' : 'Confirm Remove'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </>
    </ProtectedRoute>
  );
}
