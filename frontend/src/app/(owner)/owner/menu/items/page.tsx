'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LayoutGrid, List, Plus, UtensilsCrossed } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { OwnerLayout } from '@/components/layouts/owner-layout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PERMISSIONS } from '@/constants/permissions';
import { APP_ROUTES } from '@/constants/routes';
import { FoodItemForm, MenuItemCard } from '@/features/menu/components/food-item-components';
import { MenuFilters, MenuSearchBar } from '@/features/menu/components/menu-statistics-card';
import { useMenuRealtimeSync } from '@/hooks/use-menu-socket';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { menuService } from '@/services/menu.service';
import { restaurantService } from '@/services/restaurant.service';
import { DietaryType, ItemAvailabilityStatus, MenuItemSummary } from '@/types/phase4';

export default function OwnerMenuItemsPage() {
  useMenuRealtimeSync();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();

  const canCreate = hasPermission(PERMISSIONS.MENU_CREATE);
  const canEdit = hasPermission(PERMISSIONS.MENU_UPDATE);
  const canDelete = hasPermission(PERMISSIONS.MENU_DELETE);
  const canPublish = hasPermission(PERMISSIONS.MENU_PUBLISH);
  const canToggleAvail = hasPermission(PERMISSIONS.MENU_AVAILABILITY_UPDATE);

  const [viewMode, setViewMode] = React.useState<'grid' | 'list'>('grid');
  const [search, setSearch] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');
  const [dietaryType, setDietaryType] = React.useState<'' | DietaryType>('');
  const [availabilityStatus, setAvailabilityStatus] = React.useState<'' | ItemAvailabilityStatus>(
    ''
  );
  const [sort, setSort] = React.useState<
    'displayOrder' | 'price_asc' | 'price_desc' | 'popularity' | 'newest'
  >('displayOrder');

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<MenuItemSummary | null>(null);
  const [feedback, setFeedback] = React.useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const itemsQuery = useQuery({
    queryKey: ['menu-items', { search, categoryId, dietaryType, availabilityStatus, sort }],
    queryFn: () =>
      menuService.listItems({
        search: search.trim() || undefined,
        categoryId: categoryId || undefined,
        dietaryType: dietaryType || undefined,
        availabilityStatus: availabilityStatus || undefined,
        sort,
        limit: 100,
      }),
  });

  const categoriesQuery = useQuery({
    queryKey: ['menu-categories'],
    queryFn: () => menuService.listCategories(),
  });

  const addonsQuery = useQuery({
    queryKey: ['menu-addon-groups'],
    queryFn: () => menuService.listAddonGroups(),
  });

  const restaurantSettingsQuery = useQuery({
    queryKey: ['restaurant-settings'],
    queryFn: () => restaurantService.getSettings(),
  });

  const invalidateAll = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['menu-items'] }),
      queryClient.invalidateQueries({ queryKey: ['menu-categories'] }),
      queryClient.invalidateQueries({ queryKey: ['menu-preview'] }),
    ]);
  }, [queryClient]);

  const availabilityMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ItemAvailabilityStatus }) =>
      menuService.updateItemAvailability(id, { status }),
    onSuccess: (updated) => {
      setFeedback({
        type: 'success',
        text: `${updated.name} marked ${updated.availabilitySettings.status.replace(/_/g, ' ')}.`,
      });
      void invalidateAll();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const publishMutation = useMutation({
    mutationFn: ({ id, value }: { id: string; value: boolean }) =>
      menuService.updateItemPublish(id, value),
    onSuccess: () => void invalidateAll(),
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const bestsellerMutation = useMutation({
    mutationFn: ({ id, value }: { id: string; value: boolean }) =>
      menuService.updateItemBestseller(id, value),
    onSuccess: () => void invalidateAll(),
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => menuService.duplicateItem(id),
    onSuccess: (copy) => {
      setFeedback({ type: 'success', text: `Duplicated as draft "${copy.name}".` });
      void invalidateAll();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => menuService.deleteItem(id),
    onSuccess: () => {
      setFeedback({ type: 'success', text: 'Food item deleted.' });
      void invalidateAll();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const items = itemsQuery.data?.items ?? [];
  const categories = categoriesQuery.data?.items ?? [];
  const addonGroups = addonsQuery.data ?? [];
  const currency = restaurantSettingsQuery.data?.general?.currency ?? 'USD';

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.MENU_READ]}>
      <OwnerLayout>
        <div className="space-y-6">
          <PageHeader
            title="Food Items Catalog"
            description="Create dishes with photos, nutrition, preparation times, add-on customizations, and live stock status."
            badge={<Badge variant="orange">{items.length} Dishes</Badge>}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-xl border border-[#E5E7EB] bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`rounded-lg p-1.5 ${
                      viewMode === 'grid'
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#64748B] hover:text-[#111827]'
                    }`}
                    title="Grid view"
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={`rounded-lg p-1.5 ${
                      viewMode === 'list'
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#64748B] hover:text-[#111827]'
                    }`}
                    title="List view"
                  >
                    <List className="h-4 w-4" />
                  </button>
                </div>

                {canCreate && (
                  <Button
                    disabled={categories.length === 0}
                    onClick={() => {
                      setEditingItem(null);
                      setFormOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Add Food Item
                  </Button>
                )}
              </div>
            }
          />

          {categories.length === 0 && !categoriesQuery.isLoading && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
              <span>Create at least one menu category before adding food items.</span>
              <Link href={APP_ROUTES.OWNER_MENU_CATEGORIES}>
                <Button size="sm" variant="outline">
                  Create Category
                </Button>
              </Link>
            </div>
          )}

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
            <CardContent className="space-y-4 p-4 sm:p-5">
              <MenuSearchBar value={search} onChange={setSearch} />
              <MenuFilters
                categories={categories}
                categoryId={categoryId}
                dietaryType={dietaryType}
                availabilityStatus={availabilityStatus}
                sort={sort}
                onCategoryChange={setCategoryId}
                onDietaryChange={setDietaryType}
                onAvailabilityChange={setAvailabilityStatus}
                onSortChange={setSort}
              />
            </CardContent>
          </Card>

          {itemsQuery.isLoading ? (
            <LoadingState label="Loading food items..." />
          ) : itemsQuery.isError ? (
            <ErrorState
              title="Unable to load food items"
              message={extractApiErrorMessage(itemsQuery.error)}
              onRetry={() => void itemsQuery.refetch()}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={UtensilsCrossed}
              title="No dishes found"
              description="Add dishes to your menu with rich photography, veg/non-veg badges, and customizable add-ons."
              action={
                canCreate && categories.length > 0 ? (
                  <Button
                    onClick={() => {
                      setEditingItem(null);
                      setFormOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Create First Dish
                  </Button>
                ) : undefined
              }
            />
          ) : viewMode === 'list' ? (
            <div className="space-y-3">
              {items.map((item) => (
                <MenuItemCard
                  key={item.id}
                  item={item}
                  view="list"
                  currency={currency}
                  canEdit={canEdit}
                  canDelete={canDelete}
                  canPublish={canPublish}
                  canToggleAvailability={canToggleAvail}
                  onEdit={(target) => {
                    setEditingItem(target);
                    setFormOpen(true);
                  }}
                  onDelete={(target) => {
                    if (window.confirm(`Delete "${target.name}"?`)) {
                      deleteMutation.mutate(target.id);
                    }
                  }}
                  onDuplicate={(target) => duplicateMutation.mutate(target.id)}
                  onTogglePublish={(target) =>
                    publishMutation.mutate({ id: target.id, value: !target.isPublished })
                  }
                  onToggleBestseller={(target) =>
                    bestsellerMutation.mutate({ id: target.id, value: !target.isBestseller })
                  }
                  onChangeAvailability={(target, status) =>
                    availabilityMutation.mutate({ id: target.id, status })
                  }
                />
              ))}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map((item) => (
                <MenuItemCard
                  key={item.id}
                  item={item}
                  view="grid"
                  currency={currency}
                  canEdit={canEdit}
                  canDelete={canDelete}
                  canPublish={canPublish}
                  canToggleAvailability={canToggleAvail}
                  onEdit={(target) => {
                    setEditingItem(target);
                    setFormOpen(true);
                  }}
                  onDelete={(target) => {
                    if (window.confirm(`Delete "${target.name}"?`)) {
                      deleteMutation.mutate(target.id);
                    }
                  }}
                  onDuplicate={(target) => duplicateMutation.mutate(target.id)}
                  onTogglePublish={(target) =>
                    publishMutation.mutate({ id: target.id, value: !target.isPublished })
                  }
                  onToggleBestseller={(target) =>
                    bestsellerMutation.mutate({ id: target.id, value: !target.isBestseller })
                  }
                  onChangeAvailability={(target, status) =>
                    availabilityMutation.mutate({ id: target.id, status })
                  }
                />
              ))}
            </div>
          )}

          <Dialog open={formOpen} onOpenChange={setFormOpen}>
            <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
              <DialogHeader>
                <DialogTitle>
                  {editingItem ? `Edit "${editingItem.name}"` : 'Create New Food Item'}
                </DialogTitle>
                <DialogDescription>
                  Complete basic details, upload photos, assign customization add-on groups, and preview the guest card.
                </DialogDescription>
              </DialogHeader>
              <FoodItemForm
                key={editingItem?.id ?? 'new-food-item'}
                initialItem={editingItem}
                categories={categories}
                addonGroups={addonGroups}
                currency={currency}
                onCancel={() => setFormOpen(false)}
                onSuccess={() => {
                  setFormOpen(false);
                  setFeedback({
                    type: 'success',
                    text: editingItem ? 'Food item saved.' : 'Food item created.',
                  });
                  void invalidateAll();
                }}
              />
            </DialogContent>
          </Dialog>
        </div>
      </OwnerLayout>
    </ProtectedRoute>
  );
}
