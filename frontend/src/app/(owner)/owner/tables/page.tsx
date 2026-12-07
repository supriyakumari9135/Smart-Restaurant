'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Armchair,
  CalendarClock,
  CheckCircle2,
  DoorOpen,
  Layers,
  Plus,
  QrCode,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { SearchBar } from '@/components/common/search-bar';
import { StatCard } from '@/components/dashboard/stat-card';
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
import { BulkCreateTablesModal } from '@/features/tables/components/bulk-create-tables-modal';
import { TABLE_STATUS_META } from '@/features/tables/table-status';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { diningSectionsService } from '@/services/dining-sections.service';
import { tablesService } from '@/services/tables.service';
import {
  DiningTableItem,
  TABLE_STATUS_VALUES,
  TableSessionRecord,
  TableStatusEnum,
} from '@/types/phase3';

function QuickOpenSessionForm({
  table,
  onClose,
  onSuccess,
}: {
  table: DiningTableItem;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [guestCount, setGuestCount] = React.useState(
    String(Math.min(Math.max(table.capacity, 1), 4))
  );
  const [guestName, setGuestName] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  const openMutation = useMutation({
    mutationFn: () =>
      tablesService.openSession(table.id, {
        guestCount: Number(guestCount) || 1,
        guestName: guestName.trim() || undefined,
        notes: notes.trim() || undefined,
      }),
    onSuccess: () => {
      onSuccess();
      onClose();
    },
    onError: (err) => {
      setError(extractApiErrorMessage(err));
    },
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        openMutation.mutate();
      }}
      className="space-y-4"
    >
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-[#111827]">Guest Count</label>
        <Input
          type="number"
          min={1}
          max={Math.max(table.capacity * 2, 20)}
          required
          value={guestCount}
          onChange={(event) => setGuestCount(event.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-[#111827]">Guest Name (Optional)</label>
        <Input
          placeholder="e.g. Aarav Patel"
          value={guestName}
          onChange={(event) => setGuestName(event.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-[#111827]">Session Notes</label>
        <Input
          placeholder="Window seat request, birthday, allergies..."
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
      </div>
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#EF4444]">
          {error}
        </div>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={openMutation.isPending}>
          {openMutation.isPending ? 'Opening...' : 'Open Session'}
        </Button>
      </DialogFooter>
    </form>
  );
}

function QuickOpenSessionDialog({
  table,
  onClose,
  onSuccess,
}: {
  table: DiningTableItem | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  return (
    <Dialog open={Boolean(table)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Open Dining Session {table ? `— Table ${table.tableNumber}` : ''}
          </DialogTitle>
          <DialogDescription>
            Seat guests and start an active dining session with automatic expiry tracking.
          </DialogDescription>
        </DialogHeader>
        {table && (
          <QuickOpenSessionForm
            key={table.id}
            table={table}
            onClose={onClose}
            onSuccess={onSuccess}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function OwnerTablesPage() {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canCreate = hasPermission(PERMISSIONS.TABLES_CREATE);
  const canUpdate = hasPermission(PERMISSIONS.TABLES_UPDATE);
  const canDelete = hasPermission(PERMISSIONS.TABLES_DELETE);
  const canManageSessions = hasPermission(PERMISSIONS.SESSIONS_MANAGE);
  const canManageQr = hasPermission(PERMISSIONS.QR_MANAGE);

  const [search, setSearch] = React.useState('');
  const [floorFilter, setFloorFilter] = React.useState('');
  const [sectionFilter, setSectionFilter] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'' | TableStatusEnum>('');
  const [bulkOpen, setBulkOpen] = React.useState(false);
  const [sessionModalTable, setSessionModalTable] = React.useState<DiningTableItem | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<DiningTableItem | null>(null);
  const [feedback, setFeedback] = React.useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const tablesQuery = useQuery({
    queryKey: ['owner-tables', { search, floorFilter, sectionFilter, statusFilter }],
    queryFn: () =>
      tablesService.listTables({
        limit: 100,
        search: search.trim() || undefined,
        floor: floorFilter || undefined,
        sectionId: sectionFilter || undefined,
        status: statusFilter || undefined,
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

  const activeSessionsQuery = useQuery({
    queryKey: ['active-table-sessions'],
    queryFn: () => tablesService.listActiveSessions(),
  });

  const refreshAll = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['owner-tables'] }),
      queryClient.invalidateQueries({ queryKey: ['table-floors'] }),
      queryClient.invalidateQueries({ queryKey: ['active-table-sessions'] }),
      queryClient.invalidateQueries({ queryKey: ['dining-sections'] }),
      queryClient.invalidateQueries({ queryKey: ['qr-management-tables'] }),
    ]);
  }, [queryClient]);

  const deleteTableMutation = useMutation({
    mutationFn: (table: DiningTableItem) => tablesService.deleteTable(table.id, true),
    onSuccess: (_res, table) => {
      setDeleteTarget(null);
      setFeedback({
        type: 'success',
        text: `Table ${table.tableNumber} and its QR code were permanently deleted.`,
      });
      void refreshAll();
    },
    onError: (err) => {
      setDeleteTarget(null);
      setFeedback({ type: 'error', text: extractApiErrorMessage(err) });
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TableStatusEnum }) =>
      tablesService.updateTableStatus(id, status),
    onSuccess: (updated) => {
      setFeedback({
        type: 'success',
        text: `Table ${updated.tableNumber} marked as ${TABLE_STATUS_META[updated.status].label}.`,
      });
      void refreshAll();
    },
    onError: (err) => {
      setFeedback({ type: 'error', text: extractApiErrorMessage(err) });
    },
  });

  const closeSessionMutation = useMutation({
    mutationFn: ({ tableId, sessionId }: { tableId: string; sessionId: string }) =>
      tablesService.closeSession(tableId, sessionId),
    onSuccess: (res) => {
      setFeedback({
        type: 'success',
        text: `Session closed. Table status updated to ${TABLE_STATUS_META[res.tableStatus].label}.`,
      });
      void refreshAll();
    },
    onError: (err) => {
      setFeedback({ type: 'error', text: extractApiErrorMessage(err) });
    },
  });

  const startAllSessionsMutation = useMutation({
    mutationFn: async () => {
      const currentTables = tablesQuery.data?.items ?? [];
      const currentSessions = activeSessionsQuery.data ?? [];
      const activeIds = new Set(currentSessions.map((s) => s.tableId));
      const targets = currentTables.filter((t) => t.isActive && !activeIds.has(t.id));
      if (targets.length === 0) {
        return { started: 0, total: 0 };
      }
      const results = await Promise.allSettled(
        targets.map((t) => tablesService.openSession(t.id, { guestCount: t.capacity || 2 }))
      );
      const started = results.filter((r) => r.status === 'fulfilled').length;
      return { started, total: targets.length };
    },
    onSuccess: ({ started, total }) => {
      setFeedback({
        type: 'success',
        text:
          total === 0
            ? 'All active tables already have an open dining session.'
            : `Started dining sessions for ${started} of ${total} table(s).`,
      });
      void refreshAll();
    },
    onError: (err) => {
      setFeedback({ type: 'error', text: extractApiErrorMessage(err) });
    },
  });

  const markAllAvailableMutation = useMutation({
    mutationFn: async () => {
      const currentTables = tablesQuery.data?.items ?? [];
      const targets = currentTables.filter((t) => t.isActive && t.status !== 'AVAILABLE');
      if (targets.length === 0) {
        return { updated: 0, total: 0 };
      }
      const results = await Promise.allSettled(
        targets.map((t) => tablesService.updateTableStatus(t.id, 'AVAILABLE'))
      );
      const updated = results.filter((r) => r.status === 'fulfilled').length;
      return { updated, total: targets.length };
    },
    onSuccess: ({ updated, total }) => {
      setFeedback({
        type: 'success',
        text:
          total === 0
            ? 'All active tables are already marked as Available.'
            : `Marked ${updated} of ${total} table(s) as Available.`,
      });
      void refreshAll();
    },
    onError: (err) => {
      setFeedback({ type: 'error', text: extractApiErrorMessage(err) });
    },
  });

  const closeAllSessionsMutation = useMutation({
    mutationFn: async () => {
      const currentSessions = activeSessionsQuery.data ?? [];
      if (currentSessions.length === 0) {
        return { closed: 0, skipped: 0, total: 0 };
      }
      const results = await Promise.allSettled(
        currentSessions.map((s) =>
          tablesService.closeSession(s.tableId, s.id ?? s._id ?? '')
        )
      );
      const closed = results.filter((r) => r.status === 'fulfilled').length;
      const skipped = results.length - closed;
      return { closed, skipped, total: currentSessions.length };
    },
    onSuccess: ({ closed, skipped, total }) => {
      setFeedback({
        type: skipped > 0 && closed === 0 ? 'error' : 'success',
        text:
          total === 0
            ? 'No active dining sessions to close.'
            : skipped > 0
              ? `Closed ${closed} of ${total} session(s). ${skipped} skipped (active order or unpaid bill).`
              : `Closed all ${closed} active dining session(s).`,
      });
      void refreshAll();
    },
    onError: (err) => {
      setFeedback({ type: 'error', text: extractApiErrorMessage(err) });
    },
  });

  const tables = React.useMemo(() => tablesQuery.data?.items ?? [], [tablesQuery.data]);
  const sections = React.useMemo(() => sectionsQuery.data ?? [], [sectionsQuery.data]);
  const floors = React.useMemo(() => floorsQuery.data ?? [], [floorsQuery.data]);
  const activeSessions = React.useMemo(
    () => activeSessionsQuery.data ?? [],
    [activeSessionsQuery.data]
  );

  const summary = React.useMemo(() => {
    const total = tables.length;
    const available = tables.filter((t) => t.status === 'AVAILABLE' && t.isActive).length;
    const occupied = tables.filter((t) =>
      ['OCCUPIED', 'ORDERING', 'SERVING', 'BILL_REQUESTED'].includes(t.status)
    ).length;
    const totalSeats = tables.reduce((acc, t) => acc + (t.isActive ? t.capacity : 0), 0);
    return { total, available, occupied, totalSeats };
  }, [tables]);

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.TABLES_READ]}>
      <>
        <div className="space-y-6">
          <PageHeader
            title="Table Management"
            description="Monitor live table availability, manage floor sections, open dining sessions, and access QR cards."
            badge={<Badge variant="purple">{summary.total} Tables</Badge>}
            actions={
              <div className="flex flex-wrap items-center gap-2.5">
                {canManageSessions && tables.length > 0 && (
                  <>
                    <Button
                      variant="outline"
                      disabled={startAllSessionsMutation.isPending}
                      onClick={() => startAllSessionsMutation.mutate()}
                    >
                      <Users className="h-4 w-4 text-[#2563EB]" />
                      {startAllSessionsMutation.isPending ? 'Starting...' : 'Start All Sessions'}
                    </Button>
                    {activeSessions.length > 0 && (
                      <Button
                        variant="outline"
                        disabled={closeAllSessionsMutation.isPending}
                        onClick={() => closeAllSessionsMutation.mutate()}
                      >
                        <XCircle className="h-4 w-4 text-[#EF4444]" />
                        {closeAllSessionsMutation.isPending
                          ? 'Closing...'
                          : 'Close All Sessions'}
                      </Button>
                    )}
                  </>
                )}
                {canUpdate && tables.length > 0 && (
                  <Button
                    variant="outline"
                    disabled={markAllAvailableMutation.isPending}
                    onClick={() => markAllAvailableMutation.mutate()}
                  >
                    <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                    {markAllAvailableMutation.isPending ? 'Updating...' : 'Make All Available'}
                  </Button>
                )}
                {canManageQr && (
                  <Link href={APP_ROUTES.OWNER_QR_MANAGEMENT}>
                    <Button variant="outline">
                      <QrCode className="h-4 w-4" />
                      QR Center
                    </Button>
                  </Link>
                )}
                <Link href={APP_ROUTES.OWNER_DINING_SECTIONS}>
                  <Button variant="outline">
                    <Layers className="h-4 w-4" />
                    Sections
                  </Button>
                </Link>
                {canCreate && (
                  <>
                    <Button variant="secondary" onClick={() => setBulkOpen(true)}>
                      <Sparkles className="h-4 w-4" />
                      Bulk Create
                    </Button>
                    <Link href={APP_ROUTES.OWNER_TABLES_CREATE}>
                      <Button>
                        <Plus className="h-4 w-4" />
                        Add Table
                      </Button>
                    </Link>
                  </>
                )}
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

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Visible Tables"
              value={String(summary.total)}
              subtitle={`${summary.totalSeats} active seats`}
              icon={Armchair}
              accent="blue"
            />
            <StatCard
              title="Available Now"
              value={String(summary.available)}
              subtitle="Ready for walk-ins"
              icon={CheckCircle2}
              accent="green"
            />
            <StatCard
              title="Occupied / Dining"
              value={String(summary.occupied)}
              subtitle={`${activeSessions.length} active sessions`}
              icon={Users}
              accent="orange"
            />
            <StatCard
              title="Floors & Zones"
              value={String(floors.length)}
              subtitle={`${sections.filter((s) => s.isActive).length} active sections`}
              icon={Layers}
              accent="purple"
            />
          </div>

          <Card>
            <CardContent className="p-4 sm:p-5">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
                <SearchBar
                  value={search}
                  onChange={setSearch}
                  placeholder="Search table number, name, floor..."
                  className="xl:col-span-2"
                />

                <select
                  value={floorFilter}
                  onChange={(event) => setFloorFilter(event.target.value)}
                  className="h-11 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm text-[#111827] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  aria-label="Filter by floor"
                >
                  <option value="">All Floors ({floors.length})</option>
                  {floors.map((floor) => (
                    <option key={floor.floor} value={floor.floor}>
                      {floor.floor} ({floor.available}/{floor.total} free)
                    </option>
                  ))}
                </select>

                <select
                  value={sectionFilter}
                  onChange={(event) => setSectionFilter(event.target.value)}
                  className="h-11 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm text-[#111827] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  aria-label="Filter by dining section"
                >
                  <option value="">All Sections</option>
                  {sections.map((section) => (
                    <option key={section.id} value={section.id}>
                      {section.name} ({section.floor})
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value as '' | TableStatusEnum)}
                  className="h-11 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm text-[#111827] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  aria-label="Filter by table status"
                >
                  <option value="">All Statuses</option>
                  {TABLE_STATUS_VALUES.map((status) => (
                    <option key={status} value={status}>
                      {TABLE_STATUS_META[status].label}
                    </option>
                  ))}
                </select>
              </div>
            </CardContent>
          </Card>

          {tablesQuery.isLoading ? (
            <LoadingState label="Loading dining tables..." />
          ) : tablesQuery.isError ? (
            <ErrorState
              title="Unable to load tables"
              message={extractApiErrorMessage(tablesQuery.error)}
              onRetry={() => void tablesQuery.refetch()}
            />
          ) : tables.length === 0 ? (
            <EmptyState
              icon={Armchair}
              title="No dining tables match your filters"
              description="Add tables individually or generate an entire numbered dining zone in seconds."
              action={
                canCreate ? (
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button variant="outline" onClick={() => setBulkOpen(true)}>
                      <Sparkles className="h-4 w-4" />
                      Bulk Create Tables
                    </Button>
                    <Link href={APP_ROUTES.OWNER_TABLES_CREATE}>
                      <Button>
                        <Plus className="h-4 w-4" />
                        Create First Table
                      </Button>
                    </Link>
                  </div>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {tables.map((table) => {
                const statusMeta = TABLE_STATUS_META[table.status];
                return (
                  <Card key={table.id} className="card-surface-hover flex flex-col justify-between">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-9 min-w-9 items-center justify-center rounded-xl bg-blue-50 px-2.5 text-sm font-bold text-[#2563EB]">
                              {table.tableNumber}
                            </span>
                            <div>
                              <CardTitle className="text-base">{table.displayName}</CardTitle>
                              <CardDescription className="text-xs">
                                {table.floor}
                                {table.section ? ` · ${table.section.name}` : ''}
                              </CardDescription>
                            </div>
                          </div>
                        </div>
                        <Badge variant={statusMeta.variant}>
                          <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                          {statusMeta.label}
                        </Badge>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] px-3 py-2 text-xs text-[#64748B]">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#111827]">
                          <Users className="h-3.5 w-3.5 text-[#2563EB]" />
                          Seats {table.capacity}
                        </span>
                        <span>QR v{table.qrVersion}</span>
                        {table.section && (
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: table.section.color }}
                            />
                            {table.section.name}
                          </span>
                        )}
                      </div>

                      {table.activeSession && (
                        <div className="rounded-xl border border-orange-200/80 bg-orange-50/70 px-3 py-2 text-xs">
                          <div className="flex items-center justify-between font-semibold text-[#111827]">
                            <span>Active Session ({table.activeSession.guestCount} guests)</span>
                            <span>
                              {new Date(table.activeSession.openedAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>
                      )}

                      {canUpdate && (
                        <div className="flex items-center gap-2">
                          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                          <select
                            value={table.status}
                            disabled={statusMutation.isPending}
                            onChange={(event) =>
                              statusMutation.mutate({
                                id: table.id,
                                status: event.target.value as TableStatusEnum,
                              })
                            }
                            aria-label={`Change status for table ${table.tableNumber}`}
                            className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#111827] focus:border-[#2563EB] focus:outline-none"
                          >
                            {TABLE_STATUS_VALUES.map((status) => (
                              <option key={status} value={status}>
                                {TABLE_STATUS_META[status].label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        {canManageSessions &&
                          (table.activeSession ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={closeSessionMutation.isPending}
                              onClick={() =>
                                closeSessionMutation.mutate({
                                  tableId: table.id,
                                  sessionId: table.activeSession!.id,
                                })
                              }
                            >
                              <XCircle className="h-3.5 w-3.5 text-[#EF4444]" />
                              Close Session
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={!table.isActive}
                              onClick={() => setSessionModalTable(table)}
                            >
                              <DoorOpen className="h-3.5 w-3.5 text-[#10B981]" />
                              Open Session
                            </Button>
                          ))}

                        <div className="ml-auto flex items-center gap-1.5">
                          <Link href={`/owner/tables/${table.id}`}>
                            <Button size="sm" variant="default">
                              Manage Table
                            </Button>
                          </Link>
                          {canDelete && (
                            <Button
                              size="sm"
                              variant="outline"
                              title={`Delete Table ${table.tableNumber}`}
                              aria-label={`Delete Table ${table.tableNumber}`}
                              disabled={deleteTableMutation.isPending}
                              onClick={() => setDeleteTarget(table)}
                              className="h-8 w-8 border-red-200 p-0 text-[#EF4444] hover:border-red-300 hover:bg-red-50 hover:text-[#DC2626]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <CalendarClock className="h-5 w-5 text-[#F97316]" />
                    Active Dining Sessions
                  </CardTitle>
                  <CardDescription>
                    Live seated tables across all floors with quick session closure.
                  </CardDescription>
                </div>
                <Badge variant="orange">{activeSessions.length} Active</Badge>
              </div>
            </CardHeader>
            <CardContent>
              {activeSessions.length === 0 ? (
                <p className="text-sm text-[#64748B]">
                  No active dining sessions right now. Open a session from any available table card.
                </p>
              ) : (
                <div className="divide-y divide-[#E5E7EB]">
                  {activeSessions.map((session: TableSessionRecord) => {
                    const sessionId = session.id ?? session._id;
                    return (
                      <div
                        key={sessionId}
                        className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[#111827]">
                              Table {session.tableNumber ?? session.tableId}
                            </span>
                            {session.floor && <Badge variant="neutral">{session.floor}</Badge>}
                            <Badge variant="orange">{session.guestCount} guests</Badge>
                          </div>
                          <p className="text-xs text-[#64748B]">
                            {session.guestName ? `${session.guestName} · ` : ''}
                            Opened {new Date(session.openedAt).toLocaleString()} · Expires{' '}
                            {new Date(session.expiresAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <Link href={`/owner/tables/${session.tableId}`}>
                            <Button size="sm" variant="outline">
                              View Table
                            </Button>
                          </Link>
                          {canManageSessions && (
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={closeSessionMutation.isPending}
                              onClick={() =>
                                closeSessionMutation.mutate({
                                  tableId: session.tableId,
                                  sessionId,
                                })
                              }
                            >
                              Close Session
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <BulkCreateTablesModal
            open={bulkOpen}
            onOpenChange={setBulkOpen}
            sections={sections}
            onCreated={() => void refreshAll()}
          />

          <QuickOpenSessionDialog
            table={sessionModalTable}
            onClose={() => setSessionModalTable(null)}
            onSuccess={() => {
              setFeedback({ type: 'success', text: 'Dining session opened.' });
              void refreshAll();
            }}
          />

          <Dialog
            open={Boolean(deleteTarget)}
            onOpenChange={(open) => {
              if (!open && !deleteTableMutation.isPending) {
                setDeleteTarget(null);
              }
            }}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  Permanently Delete Table {deleteTarget?.tableNumber}?
                </DialogTitle>
                <DialogDescription>
                  This will permanently remove{' '}
                  <span className="font-semibold text-[#111827]">
                    {deleteTarget?.displayName || `Table ${deleteTarget?.tableNumber}`}
                  </span>{' '}
                  and automatically delete its QR code so it can no longer be scanned.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={deleteTableMutation.isPending}
                  onClick={() => setDeleteTarget(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={deleteTableMutation.isPending || !deleteTarget}
                  onClick={() => {
                    if (deleteTarget) {
                      deleteTableMutation.mutate(deleteTarget);
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {deleteTableMutation.isPending ? 'Deleting...' : 'Delete Permanently'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </>
    </ProtectedRoute>
  );
}
