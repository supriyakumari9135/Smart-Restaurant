'use client';

import { CheckCircle2, Layers } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { extractApiErrorMessage } from '@/lib/api-client';
import { tablesService } from '@/services/tables.service';
import { DiningSectionItem } from '@/types/phase3';

interface BulkCreateTablesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sections: DiningSectionItem[];
  onCreated: () => void;
}

export function BulkCreateTablesModal({
  open,
  onOpenChange,
  sections,
  onCreated,
}: BulkCreateTablesModalProps) {
  const [startNumber, setStartNumber] = React.useState('1');
  const [endNumber, setEndNumber] = React.useState('10');
  const [prefix, setPrefix] = React.useState('T-');
  const [defaultCapacity, setDefaultCapacity] = React.useState('4');
  const [floor, setFloor] = React.useState('Ground Floor');
  const [sectionId, setSectionId] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [summary, setSummary] = React.useState<{
    createdCount: number;
    skippedCount: number;
  } | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setSummary(null);
    try {
      const res = await tablesService.bulkCreateTables({
        startNumber: Number(startNumber),
        endNumber: Number(endNumber),
        prefix,
        zeroPad: true,
        defaultCapacity: Number(defaultCapacity) || 4,
        floor,
        sectionId: sectionId || undefined,
      });
      setSummary({ createdCount: res.createdCount, skippedCount: res.skippedCount });
      onCreated();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-[#2563EB]" />
            Bulk Table Creation
          </DialogTitle>
          <DialogDescription>
            Generate a range of tables with unique QR tokens. Existing table numbers are safely
            skipped without overwriting.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-[#EF4444]">
            {error}
          </div>
        )}

        {summary && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-[#10B981]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Created {summary.createdCount} table(s); skipped {summary.skippedCount} existing.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Prefix</label>
              <Input value={prefix} onChange={(e) => setPrefix(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Start #</label>
              <Input
                type="number"
                min={1}
                value={startNumber}
                onChange={(e) => setStartNumber(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">End #</label>
              <Input
                type="number"
                min={1}
                value={endNumber}
                onChange={(e) => setEndNumber(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Default Capacity</label>
              <Input
                type="number"
                min={1}
                max={50}
                value={defaultCapacity}
                onChange={(e) => setDefaultCapacity(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Floor</label>
              <Input value={floor} onChange={(e) => setFloor(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">
              Dining Section (Optional)
            </label>
            <select
              value={sectionId}
              onChange={(e) => {
                setSectionId(e.target.value);
                const found = sections.find((s) => s.id === e.target.value);
                if (found) setFloor(found.floor);
              }}
              className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm"
            >
              <option value="">No specific section</option>
              {sections
                .filter((s) => s.isActive)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.floor})
                  </option>
                ))}
            </select>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Generating Tables...' : 'Create Tables'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
