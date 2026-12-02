'use client';

import { useQuery } from '@tanstack/react-query';
import { Edit2, Layers, Plus, Power, Trash2 } from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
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
import { Input } from '@/components/ui/input';
import { PERMISSIONS } from '@/constants/permissions';
import { USER_ROLES } from '@/constants/roles';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { diningSectionsService } from '@/services/dining-sections.service';
import { DiningSectionItem } from '@/types/phase3';

const SECTION_COLORS = ['#2563EB', '#8B5CF6', '#EC4899', '#F97316', '#10B981', '#FACC15'];

export default function DiningSectionsPage() {
  const { activeMembership, hasPermission } = useAuth();
  const canManage = hasPermission(PERMISSIONS.SECTIONS_MANAGE);

  const { data: sections = [], isLoading, error, refetch } = useQuery({
    queryKey: ['dining-sections', activeMembership?.restaurantId],
    queryFn: () => diningSectionsService.listSections(),
    enabled: Boolean(activeMembership?.restaurantId),
  });

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<DiningSectionItem | null>(null);
  const [name, setName] = React.useState('');
  const [floor, setFloor] = React.useState('Ground Floor');
  const [description, setDescription] = React.useState('');
  const [color, setColor] = React.useState('#2563EB');
  const [displayOrder, setDisplayOrder] = React.useState('0');
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const [deletingSection, setDeletingSection] = React.useState<DiningSectionItem | null>(null);
  const [reassignTargetId, setReassignTargetId] = React.useState('');
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setFloor('Ground Floor');
    setDescription('');
    setColor('#2563EB');
    setDisplayOrder('0');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (section: DiningSectionItem) => {
    setEditing(section);
    setName(section.name);
    setFloor(section.floor);
    setDescription(section.description ?? '');
    setColor(section.color);
    setDisplayOrder(String(section.displayOrder));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await diningSectionsService.updateSection(editing.id, {
          name,
          floor,
          description: description || undefined,
          color,
          displayOrder: Number(displayOrder) || 0,
        });
      } else {
        await diningSectionsService.createSection({
          name,
          floor,
          description: description || undefined,
          color,
          displayOrder: Number(displayOrder) || 0,
        });
      }
      setModalOpen(false);
      await refetch();
    } catch (err) {
      setFormError(extractApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (section: DiningSectionItem) => {
    try {
      await diningSectionsService.updateSectionStatus(section.id, !section.isActive);
      await refetch();
    } catch (err) {
      setFormError(extractApiErrorMessage(err));
    }
  };

  const handleDelete = async () => {
    if (!deletingSection) return;
    setDeleteError(null);
    try {
      await diningSectionsService.deleteSection(
        deletingSection.id,
        reassignTargetId || undefined
      );
      setDeletingSection(null);
      setReassignTargetId('');
      await refetch();
    } catch (err) {
      setDeleteError(extractApiErrorMessage(err));
    }
  };

  return (
    <ProtectedRoute
      allowedRoles={[USER_ROLES.OWNER, USER_ROLES.MANAGER, USER_ROLES.WAITER]}
      requiredPermissions={[PERMISSIONS.SECTIONS_READ]}
    >
      <div className="space-y-6">
        <PageHeader
          title="Floor & Dining Sections"
          description="Organize your restaurant floor into distinct zones like Main Dining, Rooftop, or VIP."
          badge={<Badge variant="orange">{sections.length} Sections</Badge>}
          actions={
            canManage && (
              <Button onClick={openCreateModal}>
                <Plus className="h-4 w-4" />
                Add Dining Section
              </Button>
            )
          }
        />

        {isLoading ? (
          <LoadingState variant="skeleton" rows={3} />
        ) : error ? (
          <ErrorState message={extractApiErrorMessage(error)} onRetry={() => void refetch()} />
        ) : sections.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="No dining sections created yet"
            description="Create sections such as Main Dining, Rooftop, or Patio to group your tables."
            action={
              canManage ? (
                <Button onClick={openCreateModal}>
                  <Plus className="h-4 w-4" />
                  Create First Section
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sections.map((section) => (
              <Card
                key={section.id}
                className="card-surface-hover overflow-hidden"
                style={{ borderTop: `4px solid ${section.color}` }}
              >
                <CardContent className="space-y-4 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[#111827]">{section.name}</h3>
                      <p className="text-xs font-medium text-[#64748B]">{section.floor}</p>
                    </div>
                    <StatusBadge
                      status={section.isActive ? 'available' : 'cancelled'}
                      label={section.isActive ? 'Active' : 'Inactive'}
                    />
                  </div>

                  {section.description && (
                    <p className="text-xs text-[#64748B]">{section.description}</p>
                  )}

                  <div className="flex items-center justify-between rounded-xl bg-[#F8FAFC] px-3.5 py-2.5 text-xs">
                    <span className="text-[#64748B]">Assigned Tables</span>
                    <span className="font-bold text-[#111827]">
                      {section.tableCount} total ({section.activeTableCount} active)
                    </span>
                  </div>

                  {canManage && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-3">
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEditModal(section)}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void handleToggleActive(section)}
                        >
                          <Power className="h-3.5 w-3.5" />
                          {section.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-[#EF4444]"
                        onClick={() => {
                          setDeletingSection(section);
                          setReassignTargetId('');
                          setDeleteError(null);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Create / Edit Modal */}
        <Dialog open={modalOpen} onOpenChange={setModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editing ? `Edit ${editing.name}` : 'Create Dining Section'}
              </DialogTitle>
              <DialogDescription>
                Group tables by floor and dining zone for fast floor filtering.
              </DialogDescription>
            </DialogHeader>

            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-[#EF4444]">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#111827]">Section Name</label>
                <Input
                  required
                  placeholder="Main Dining"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#111827]">Floor</label>
                  <Input
                    required
                    placeholder="Ground Floor"
                    value={floor}
                    onChange={(e) => setFloor(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#111827]">Display Order</label>
                  <Input
                    type="number"
                    min={0}
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#111827]">Accent Color</label>
                <div className="flex items-center gap-2">
                  {SECTION_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`h-7 w-7 rounded-full border-2 ${
                        color === c ? 'border-[#111827] scale-110' : 'border-white'
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Select color ${c}`}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#111827]">
                  Description (Optional)
                </label>
                <Input
                  placeholder="Window booths and central dining area"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving...' : editing ? 'Save Section' : 'Create Section'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Delete Section Confirmation & Safe Reassignment */}
        <Dialog open={Boolean(deletingSection)} onOpenChange={() => setDeletingSection(null)}>
          <DialogContent>
            {deletingSection && (
              <>
                <DialogHeader>
                  <DialogTitle>Delete {deletingSection.name}</DialogTitle>
                  <DialogDescription>
                    {deletingSection.activeTableCount > 0
                      ? `This section currently has ${deletingSection.activeTableCount} active table(s). Choose another active section to safely reassign them before deletion.`
                      : 'Are you sure you want to delete this dining section?'}
                  </DialogDescription>
                </DialogHeader>

                {deleteError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-[#EF4444]">
                    {deleteError}
                  </div>
                )}

                {deletingSection.activeTableCount > 0 && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#111827]">
                      Reassign Active Tables To
                    </label>
                    <select
                      value={reassignTargetId}
                      onChange={(e) => setReassignTargetId(e.target.value)}
                      className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm"
                    >
                      <option value="">Select destination section...</option>
                      {sections
                        .filter((s) => s.id !== deletingSection.id && s.isActive)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.floor})
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDeletingSection(null)}
                  >
                    Cancel
                  </Button>
                  <Button type="button" variant="destructive" onClick={() => void handleDelete()}>
                    Confirm Delete
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </ProtectedRoute>
  );
}
