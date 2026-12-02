'use client';

import { CheckCircle2, Clock, QrCode, Sparkles, Users } from 'lucide-react';
import * as React from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { SearchBar } from '@/components/common/search-bar';
import { StatusBadge } from '@/components/common/status-badge';
import { StatCard } from '@/components/dashboard/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { TableCard } from '@/features/tables/components/table-card';
import { TABLES_PREVIEW } from '@/features/tables/mock-data';
import { cn, formatCurrency } from '@/lib/utils';
import { TablePreview, TableStatus } from '@/types/domain';

const STATUS_FILTERS: { id: 'all' | TableStatus; label: string }[] = [
  { id: 'all', label: 'All Tables' },
  { id: 'available', label: 'Available' },
  { id: 'occupied', label: 'Occupied' },
  { id: 'reserved', label: 'Reserved' },
  { id: 'cleaning', label: 'Cleaning' },
];

export default function TableManagementPage() {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | TableStatus>('all');
  const [selectedTable, setSelectedTable] = React.useState<TablePreview | null>(null);

  const counts = React.useMemo(() => {
    return {
      available: TABLES_PREVIEW.filter((t) => t.status === 'available').length,
      occupied: TABLES_PREVIEW.filter((t) => t.status === 'occupied').length,
      reserved: TABLES_PREVIEW.filter((t) => t.status === 'reserved').length,
      cleaning: TABLES_PREVIEW.filter((t) => t.status === 'cleaning').length,
    };
  }, []);

  const filteredTables = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return TABLES_PREVIEW.filter((table) => {
      const matchesStatus = statusFilter === 'all' || table.status === statusFilter;
      const matchesQuery =
        !query ||
        table.tableNumber.toLowerCase().includes(query) ||
        table.zone.toLowerCase().includes(query) ||
        table.qrCodeId.toLowerCase().includes(query);
      return matchesStatus && matchesQuery;
    });
  }, [searchQuery, statusFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Table & QR Management"
        description="Monitor live floor capacity, color-coded table states, and table QR identifiers (Mock Preview)."
        badge={<Badge variant="green">12 QR Tables Active</Badge>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Available Tables"
          value={String(counts.available)}
          subtitle="Ready for walk-ins"
          icon={CheckCircle2}
          accent="green"
        />
        <StatCard
          title="Occupied Tables"
          value={String(counts.occupied)}
          subtitle="Active dining sessions"
          icon={Users}
          accent="orange"
        />
        <StatCard
          title="Reserved"
          value={String(counts.reserved)}
          subtitle="Upcoming bookings"
          icon={Sparkles}
          accent="purple"
        />
        <StatCard
          title="Needs Cleaning"
          value={String(counts.cleaning)}
          subtitle="Turnaround in progress"
          icon={Clock}
          accent="yellow"
        />
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              onClick={() => setStatusFilter(filter.id)}
              className={cn(
                'rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors',
                statusFilter === filter.id
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'bg-[#F8FAFC] text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#111827]'
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>

        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search table, zone, QR ID..."
          className="w-full sm:w-64"
        />
      </div>

      {/* Tables Grid */}
      {filteredTables.length === 0 ? (
        <EmptyState
          title="No tables match your filter"
          description="Adjust the status pill or clear the search box to see all dining zones."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredTables.map((table) => (
            <TableCard key={table.id} table={table} onSelect={setSelectedTable} />
          ))}
        </div>
      )}

      {/* Inspect Table & QR Modal */}
      <Dialog open={Boolean(selectedTable)} onOpenChange={() => setSelectedTable(null)}>
        <DialogContent>
          {selectedTable && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2.5">
                  <DialogTitle>Table {selectedTable.tableNumber}</DialogTitle>
                  <StatusBadge status={selectedTable.status} />
                </div>
                <DialogDescription>
                  {selectedTable.zone} • Capacity {selectedTable.capacity} guests
                </DialogDescription>
              </DialogHeader>

              <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-6 text-center">
                <div className="flex h-28 w-28 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-white shadow-xs">
                  <QrCode className="h-16 w-16 text-[#2563EB]" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#111827]">{selectedTable.qrCodeId}</p>
                  <p className="text-xs text-[#64748B]">
                    Signed table QR token generation connects in Phase 2
                  </p>
                </div>
              </div>

              {selectedTable.currentOrderTotal !== undefined && (
                <div className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-4 py-3 text-sm">
                  <span className="text-[#64748B]">Active Session Check</span>
                  <span className="font-bold text-[#111827]">
                    {formatCurrency(selectedTable.currentOrderTotal)}
                  </span>
                </div>
              )}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setSelectedTable(null)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
