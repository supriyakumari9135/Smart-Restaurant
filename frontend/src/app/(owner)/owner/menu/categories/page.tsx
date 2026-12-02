'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderKanban, Plus } from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { SearchBar } from '@/components/common/search-bar';
import { OwnerLayout } from '@/components/layouts/owner-layout';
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
import {
  CategoryForm,
  MenuCategoryCard,
} from '@/features/menu/components/category-components';
import { useMenuRealtimeSync } from '@/hooks/use-menu-socket';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { menuService } from '@/services/menu.service';
import { MenuCategoryItem } from '@/types/phase4';

export default function OwnerMenuCategoriesPage() {
  useMenuRealtimeSync();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canManage = hasPermission(PERMISSIONS.MENU_CATEGORIES_MANAGE);

  const [search, setSearch] = React.useState('');
  const [formModalOpen, setFormModalOpen] = React.useState(false);
  const [editingCategory, setEditingCategory] = React.useState<MenuCategoryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<MenuCategoryItem | null>(null);
  const [reassignId, setReassignId] = React.useState('');
  const [archiveItems, setArchiveItems] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const categoriesQuery = useQuery({
    queryKey: ['menu-categories', { search }],
    queryFn: () => menuService.listCategories({ search: search.trim() || undefined }),
  });

  const refresh = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['menu-categories'] }),
      queryClient.invalidateQueries({ queryKey: ['menu-items'] }),
    ]);
  }, [queryClient]);

  const statusMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: { isActive?: boolean; isPublished?: boolean };
    }) => menuService.updateCategoryStatus(id, payload),
    onSuccess: () => {
      void refresh();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const reorderMutation = useMutation({
    mutationFn: (orderedIds: string[]) => menuService.reorderCategories(orderedIds),
    onSuccess: () => {
      setFeedback({ type: 'success', text: 'Category order updated.' });
      void refresh();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const deleteMutation = useMutation({
    mutationFn: ({
      id,
      reassignCategoryId,
      archive,
    }: {
      id: string;
      reassignCategoryId?: string;
      archive?: boolean;
    }) =>
      menuService.deleteCategory(id, {
        reassignCategoryId: reassignCategoryId || undefined,
        archiveItems: archive || undefined,
      }),
    onSuccess: () => {
      setDeleteTarget(null);
      setReassignId('');
      setArchiveItems(false);
      setFeedback({ type: 'success', text: 'Category deleted cleanly.' });
      void refresh();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const categories = categoriesQuery.data?.items ?? [];

  const handleMove = (target: MenuCategoryItem, direction: -1 | 1) => {
    const idx = categories.findIndex((c) => c.id === target.id);
    const nextIdx = idx + direction;
    if (idx < 0 || nextIdx < 0 || nextIdx >= categories.length) return;
    const ids = categories.map((c) => c.id);
    const [moved] = ids.splice(idx, 1);
    ids.splice(nextIdx, 0, moved);
    reorderMutation.mutate(ids);
  };

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.MENU_READ]}>
      <OwnerLayout>
        <div className="space-y-6">
          <PageHeader
            title="Menu Categories"
            description="Organize your digital menu sections, set ordering, upload covers, and publish cleanly."
            badge={<Badge variant="purple">{categories.length} Categories</Badge>}
            actions={
              canManage && (
                <Button
                  onClick={() => {
                    setEditingCategory(null);
                    setFormModalOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Create Category
                </Button>
              )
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
              <button type="button" onClick={() => setFeedback(null)} className="text-xs underline">
                Dismiss
              </button>
            </div>
          )}

          <Card>
            <CardContent className="p-4">
              <SearchBar
                value={search}
                onChange={setSearch}
                placeholder="Search categories by name or description..."
              />
            </CardContent>
          </Card>

          {categoriesQuery.isLoading ? (
            <LoadingState label="Loading menu categories..." />
          ) : categoriesQuery.isError ? (
            <ErrorState
              title="Unable to load categories"
              message={extractApiErrorMessage(categoriesQuery.error)}
              onRetry={() => void categoriesQuery.refetch()}
            />
          ) : categories.length === 0 ? (
            <EmptyState
              icon={FolderKanban}
              title="No menu categories yet"
              description="Create categories such as Starters, Pizza, Main Course, Beverages, and Desserts."
              action={
                canManage ? (
                  <Button
                    onClick={() => {
                      setEditingCategory(null);
                      setFormModalOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Create First Category
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {categories.map((cat, idx) => (
                <MenuCategoryCard
                  key={cat.id}
                  category={cat}
                  canManage={canManage}
                  isFirst={idx === 0}
                  isLast={idx === categories.length - 1}
                  onEdit={(target) => {
                    setEditingCategory(target);
                    setFormModalOpen(true);
                  }}
                  onDelete={(target) => {
                    setDeleteTarget(target);
                    setReassignId('');
                    setArchiveItems(false);
                  }}
                  onToggleActive={(target) =>
                    statusMutation.mutate({ id: target.id, payload: { isActive: !target.isActive } })
                  }
                  onTogglePublished={(target) =>
                    statusMutation.mutate({
                      id: target.id,
                      payload: { isPublished: !target.isPublished },
                    })
                  }
                  onMove={handleMove}
                />
              ))}
            </div>
          )}

          <Dialog open={formModalOpen} onOpenChange={setFormModalOpen}>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>
                  {editingCategory ? `Edit "${editingCategory.name}"` : 'Create Menu Category'}
                </DialogTitle>
                <DialogDescription>
                  Categories organize dishes into scrollable menu tabs for guests.
                </DialogDescription>
              </DialogHeader>
              <CategoryForm
                key={editingCategory?.id ?? 'new-category'}
                initialCategory={editingCategory}
                onCancel={() => setFormModalOpen(false)}
                onSuccess={() => {
                  setFormModalOpen(false);
                  setFeedback({
                    type: 'success',
                    text: editingCategory ? 'Category updated.' : 'Category created.',
                  });
                  void refresh();
                }}
              />
            </DialogContent>
          </Dialog>

          <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>
                  Delete Category {deleteTarget ? `"${deleteTarget.name}"` : ''}?
                </DialogTitle>
                <DialogDescription>
                  {deleteTarget && deleteTarget.itemCount > 0
                    ? `This category has ${deleteTarget.itemCount} assigned dish(es). Choose another category to move them into, or archive them so dishes are never silently lost.`
                    : 'This category has no food items and can be safely removed.'}
                </DialogDescription>
              </DialogHeader>

              {deleteTarget && deleteTarget.itemCount > 0 && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#111827]">
                      Reassign items to category:
                    </label>
                    <select
                      value={reassignId}
                      disabled={archiveItems}
                      onChange={(event) => setReassignId(event.target.value)}
                      className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm text-[#111827]"
                    >
                      <option value="">Select replacement category...</option>
                      {categories
                        .filter((c) => c.id !== deleteTarget.id)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#111827]">
                    <input
                      type="checkbox"
                      checked={archiveItems}
                      onChange={(event) => {
                        setArchiveItems(event.target.checked);
                        if (event.target.checked) setReassignId('');
                      }}
                      className="h-4 w-4 accent-[#EF4444]"
                    />
                    Or archive all {deleteTarget.itemCount} dishes instead
                  </label>
                </div>
              )}

              <DialogFooter>
                <Button variant="outline" onClick={() => setDeleteTarget(null)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  disabled={
                    deleteMutation.isPending ||
                    Boolean(deleteTarget && deleteTarget.itemCount > 0 && !reassignId && !archiveItems)
                  }
                  onClick={() =>
                    deleteTarget &&
                    deleteMutation.mutate({
                      id: deleteTarget.id,
                      reassignCategoryId: reassignId || undefined,
                      archive: archiveItems,
                    })
                  }
                >
                  {deleteMutation.isPending ? 'Deleting...' : 'Confirm Delete'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </OwnerLayout>
    </ProtectedRoute>
  );
}
