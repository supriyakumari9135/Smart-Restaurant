'use client';

import { ArrowDown, ArrowUp, Edit3, Plus, Sparkles, Trash2 } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { extractApiErrorMessage } from '@/lib/api-client';
import { menuService } from '@/services/menu.service';
import { AddonGroupItem, AddonOptionItem, AddonSelectionType } from '@/types/phase4';

export function AddonSelectorPreview({
  groups,
  currency = 'USD',
}: {
  groups: {
    id: string;
    name: string;
    description?: string;
    selectionType: AddonSelectionType;
    minSelections: number;
    maxSelections: number;
    isRequired: boolean;
    options: {
      id: string;
      name: string;
      description?: string;
      price: number;
      isAvailable: boolean;
    }[];
  }[];
  currency?: string;
}) {
  const [selectedByGroup, setSelectedByGroup] = React.useState<Record<string, string[]>>({});

  if (groups.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
        No customization groups attached yet.
      </div>
    );
  }

  const toggleOption = (
    groupId: string,
    optionId: string,
    selectionType: AddonSelectionType,
    maxSelections: number
  ) => {
    setSelectedByGroup((prev) => {
      const current = prev[groupId] ?? [];
      if (selectionType === 'SINGLE') {
        return { ...prev, [groupId]: [optionId] };
      }
      if (current.includes(optionId)) {
        return { ...prev, [groupId]: current.filter((id) => id !== optionId) };
      }
      if (current.length >= maxSelections) {
        return prev;
      }
      return { ...prev, [groupId]: [...current, optionId] };
    });
  };

  return (
    <div className="space-y-4">
      {groups.map((group) => {
        const chosen = selectedByGroup[group.id] ?? [];
        return (
          <div
            key={group.id}
            className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3.5"
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-[#111827]">{group.name}</p>
                {group.description && (
                  <p className="text-xs text-[#64748B]">{group.description}</p>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <Badge variant={group.isRequired ? 'orange' : 'neutral'}>
                  {group.isRequired ? 'Required' : 'Optional'}
                </Badge>
                <Badge variant="purple">
                  {group.selectionType === 'SINGLE'
                    ? 'Choose 1'
                    : `Up to ${group.maxSelections}`}
                </Badge>
              </div>
            </div>

            <div className="space-y-1.5">
              {group.options.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">No options defined in this group yet.</p>
              ) : (
                group.options.map((opt) => {
                  const isChecked = chosen.includes(opt.id);
                  return (
                    <label
                      key={opt.id}
                      className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-xs transition-colors ${
                        !opt.isAvailable
                          ? 'cursor-not-allowed border-[#E5E7EB] bg-white/50 text-[#94A3B8]'
                          : isChecked
                            ? 'border-[#2563EB] bg-blue-50/70 text-[#111827]'
                            : 'border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type={group.selectionType === 'SINGLE' ? 'radio' : 'checkbox'}
                          name={`addon-${group.id}`}
                          disabled={!opt.isAvailable}
                          checked={isChecked}
                          onChange={() =>
                            toggleOption(
                              group.id,
                              opt.id,
                              group.selectionType,
                              group.maxSelections
                            )
                          }
                          className="h-3.5 w-3.5 accent-[#2563EB]"
                        />
                        <span className="font-medium">
                          {opt.name}
                          {!opt.isAvailable && ' (Unavailable)'}
                        </span>
                      </div>
                      <span className="font-semibold text-[#2563EB]">
                        {opt.price > 0 ? `+${currency} ${opt.price.toFixed(2)}` : 'Included'}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function AddonGroupCard({
  group,
  canManage,
  onEditGroup,
  onDeleteGroup,
  onAddOption,
  onEditOption,
  onDeleteOption,
  onMoveOption,
}: {
  group: AddonGroupItem;
  canManage: boolean;
  onEditGroup: (group: AddonGroupItem) => void;
  onDeleteGroup: (group: AddonGroupItem) => void;
  onAddOption: (group: AddonGroupItem) => void;
  onEditOption: (group: AddonGroupItem, option: AddonOptionItem) => void;
  onDeleteOption: (group: AddonGroupItem, option: AddonOptionItem) => void;
  onMoveOption: (group: AddonGroupItem, option: AddonOptionItem, direction: -1 | 1) => void;
}) {
  return (
    <Card className="card-surface-hover">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4 text-[#EC4899]" />
                {group.name}
              </CardTitle>
              <Badge variant={group.selectionType === 'SINGLE' ? 'default' : 'purple'}>
                {group.selectionType}
              </Badge>
              <Badge variant={group.isRequired ? 'orange' : 'neutral'}>
                {group.isRequired ? 'Required' : 'Optional'}
              </Badge>
              <Badge variant={group.isActive ? 'green' : 'red'}>
                {group.isActive ? 'Active' : 'Inactive'}
              </Badge>
            </div>
            <CardDescription className="mt-1 text-xs">
              {group.description || 'Reusable dish customization group'} · Min {group.minSelections} /
              Max {group.maxSelections} · {group.options.length} options
            </CardDescription>
          </div>

          {canManage && (
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="outline" onClick={() => onAddOption(group)}>
                <Plus className="h-3.5 w-3.5" />
                Add Option
              </Button>
              <Button size="sm" variant="secondary" onClick={() => onEditGroup(group)}>
                <Edit3 className="h-3.5 w-3.5" />
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onDeleteGroup(group)}>
                <Trash2 className="h-3.5 w-3.5 text-[#EF4444]" />
              </Button>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent>
        {group.options.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#F8FAFC] p-4 text-center text-xs text-[#64748B]">
            No customization options added yet. Add options like &ldquo;Small&rdquo;,
            &ldquo;Extra Cheese&rdquo;, or &ldquo;Medium Spice&rdquo;.
          </div>
        ) : (
          <div className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-[#F8FAFC]/60">
            {group.options.map((opt, idx) => (
              <div
                key={opt.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#111827]">{opt.name}</span>
                  <Badge variant={opt.isAvailable ? 'green' : 'red'}>
                    {opt.isAvailable ? 'Available' : 'Unavailable'}
                  </Badge>
                  {opt.description && <span className="text-[#64748B]">· {opt.description}</span>}
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#2563EB]">
                    {opt.price > 0 ? `+${opt.price.toFixed(2)}` : 'Free (0)'}
                  </span>

                  {canManage && (
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={idx === 0}
                        onClick={() => onMoveOption(group, opt, -1)}
                      >
                        <ArrowUp className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={idx === group.options.length - 1}
                        onClick={() => onMoveOption(group, opt, 1)}
                      >
                        <ArrowDown className="h-3 w-3" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => onEditOption(group, opt)}>
                        <Edit3 className="h-3 w-3" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => onDeleteOption(group, opt)}>
                        <Trash2 className="h-3 w-3 text-[#EF4444]" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function AddonGroupForm({
  initialGroup,
  onSuccess,
  onCancel,
}: {
  initialGroup?: AddonGroupItem | null;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = React.useState(initialGroup?.name ?? '');
  const [description, setDescription] = React.useState(initialGroup?.description ?? '');
  const [selectionType, setSelectionType] = React.useState<AddonSelectionType>(
    initialGroup?.selectionType ?? 'SINGLE'
  );
  const [isRequired, setIsRequired] = React.useState(initialGroup?.isRequired ?? false);
  const [minSelections, setMinSelections] = React.useState(
    String(initialGroup?.minSelections ?? 0)
  );
  const [maxSelections, setMaxSelections] = React.useState(
    String(initialGroup?.maxSelections ?? 1)
  );
  const [isActive, setIsActive] = React.useState(initialGroup?.isActive ?? true);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    const resolvedMax = selectionType === 'SINGLE' ? 1 : Math.max(1, Number(maxSelections) || 1);
    const resolvedMin = isRequired
      ? Math.max(1, Number(minSelections) || 1)
      : Math.max(0, Number(minSelections) || 0);

    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || undefined,
        selectionType,
        minSelections: Math.min(resolvedMin, resolvedMax),
        maxSelections: resolvedMax,
        isRequired,
        isActive,
      };
      if (initialGroup) {
        await menuService.updateAddonGroup(initialGroup.id, payload);
      } else {
        await menuService.createAddonGroup(payload);
      }
      onSuccess();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-[#111827]">Group Name *</label>
        <Input
          placeholder="e.g. Choose Size, Extra Toppings, Spice Level"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-[#111827]">Description</label>
        <Input
          placeholder="Optional guidance for customers"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#111827]">Selection Type</label>
          <select
            value={selectionType}
            onChange={(event) => {
              const next = event.target.value as AddonSelectionType;
              setSelectionType(next);
              if (next === 'SINGLE') {
                setMaxSelections('1');
              } else if (Number(maxSelections) <= 1) {
                setMaxSelections('3');
              }
            }}
            className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm text-[#111827]"
          >
            <option value="SINGLE">SINGLE</option>
            <option value="MULTIPLE">MULTIPLE</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#111827]">Min Selections</label>
          <Input
            type="number"
            min={isRequired ? 1 : 0}
            max={50}
            value={minSelections}
            onChange={(event) => setMinSelections(event.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#111827]">Max Selections</label>
          <Input
            type="number"
            min={1}
            max={50}
            disabled={selectionType === 'SINGLE'}
            value={selectionType === 'SINGLE' ? '1' : maxSelections}
            onChange={(event) => setMaxSelections(event.target.value)}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-4">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#111827]">
          <input
            type="checkbox"
            checked={isRequired}
            onChange={(event) => {
              const checked = event.target.checked;
              setIsRequired(checked);
              if (checked && Number(minSelections) < 1) {
                setMinSelections('1');
              }
            }}
            className="h-4 w-4 accent-[#2563EB]"
          />
          Required customization
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#111827]">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            className="h-4 w-4 accent-[#2563EB]"
          />
          Active group
        </label>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#EF4444]">
          {error}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Saving...' : initialGroup ? 'Save Group' : 'Create Group'}
        </Button>
      </div>
    </form>
  );
}

export function AddonOptionForm({
  groupId,
  initialOption,
  onSuccess,
  onCancel,
}: {
  groupId: string;
  initialOption?: AddonOptionItem | null;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = React.useState(initialOption?.name ?? '');
  const [description, setDescription] = React.useState(initialOption?.description ?? '');
  const [price, setPrice] = React.useState(String(initialOption?.price ?? 0));
  const [isAvailable, setIsAvailable] = React.useState(initialOption?.isAvailable ?? true);
  const [displayOrder, setDisplayOrder] = React.useState(
    String(initialOption?.displayOrder ?? 0)
  );
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || undefined,
        price: Math.max(0, Number(price) || 0),
        isAvailable,
        displayOrder: Number(displayOrder) || 0,
      };
      if (initialOption) {
        await menuService.updateAddonOption(groupId, initialOption.id, payload);
      } else {
        await menuService.createAddonOption(groupId, payload);
      }
      onSuccess();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-[#111827]">Option Name *</label>
        <Input
          placeholder="e.g. Large, Extra Cheese, Spicy"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#111827]">Additional Price *</label>
          <Input
            type="number"
            min={0}
            step="0.01"
            required
            value={price}
            onChange={(event) => setPrice(event.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#111827]">Display Order</label>
          <Input
            type="number"
            min={0}
            value={displayOrder}
            onChange={(event) => setDisplayOrder(event.target.value)}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-[#111827]">Description (Optional)</label>
        <Input
          placeholder="12-inch hand-tossed crust"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </div>

      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#111827]">
        <input
          type="checkbox"
          checked={isAvailable}
          onChange={(event) => setIsAvailable(event.target.checked)}
          className="h-4 w-4 accent-[#2563EB]"
        />
        Option currently available
      </label>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#EF4444]">
          {error}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Saving...' : initialOption ? 'Save Option' : 'Add Option'}
        </Button>
      </div>
    </form>
  );
}
