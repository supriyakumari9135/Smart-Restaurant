'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, FolderKanban, Plus, SlidersHorizontal, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
import { PERMISSIONS } from '@/constants/permissions';
import { APP_ROUTES } from '@/constants/routes';
import { MenuItemCard } from '@/features/menu/components/food-item-components';
import {
  MenuFilters,
  MenuSearchBar,
  MenuStatisticsCard,
} from '@/features/menu/components/menu-statistics-card';
import { useMenuRealtimeSync } from '@/hooks/use-menu-socket';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { menuService } from '@/services/menu.service';
import { restaurantService } from '@/services/restaurant.service';
import { DietaryType, ItemAvailabilityStatus, MenuItemSummary } from '@/types/phase4';

export default function OwnerMenuDashboardPage() {
  useMenuRealtimeSync();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();

  const canCreate = hasPermission(PERMISSIONS.MENU_CREATE);
  const canUpdate = hasPermission(PERMISSIONS.MENU_UPDATE);
  const canDelete = hasPermission(PERMISSIONS.MENU_DELETE);
  const canPublish = hasPermission(PERMISSIONS.MENU_PUBLISH);
  const canToggleAvail = hasPermission(PERMISSIONS.MENU_AVAILABILITY_UPDATE);
  const canCategories = hasPermission(PERMISSIONS.MENU_CATEGORIES_MANAGE);
  const canAddons = hasPermission(PERMISSIONS.MENU_ADDONS_MANAGE);

  const [search, setSearch] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');
  const [dietaryType, setDietaryType] = React.useState<'' | DietaryType>('');
  const [availabilityStatus, setAvailabilityStatus] = React.useState<'' | ItemAvailabilityStatus>(
    ''
  );
  const [feedback, setFeedback] = React.useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const itemsQuery = useQuery({
    queryKey: ['menu-items', { search, categoryId, dietaryType, availabilityStatus }],
    queryFn: () =>
      menuService.listItems({
        search: search.trim() || undefined,
        categoryId: categoryId || undefined,
        dietaryType: dietaryType || undefined,
        availabilityStatus: availabilityStatus || undefined,
        limit: 100,
      }),
  });

  const categoriesQuery = useQuery({
    queryKey: ['menu-categories'],
    queryFn: () => menuService.listCategories(),
  });

  const settingsQuery = useQuery({
    queryKey: ['menu-settings'],
    queryFn: () => menuService.getMenuSettings(),
  });

  const restaurantSettingsQuery = useQuery({
    queryKey: ['restaurant-settings'],
    queryFn: () => restaurantService.getSettings(),
  });

  const invalidateAll = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['menu-items'] }),
      queryClient.invalidateQueries({ queryKey: ['menu-categories'] }),
      queryClient.invalidateQueries({ queryKey: ['menu-settings'] }),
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
    onSuccess: (updated) => {
      setFeedback({
        type: 'success',
        text: `${updated.name} ${updated.isPublished ? 'published' : 'moved to drafts'}.`,
      });
      void invalidateAll();
    },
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
      setFeedback({ type: 'success', text: `Created draft copy "${copy.name}".` });
      void invalidateAll();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => menuService.deleteItem(id),
    onSuccess: () => {
      setFeedback({ type: 'success', text: 'Menu item removed.' });
      void invalidateAll();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const currency = restaurantSettingsQuery.data?.general?.currency ?? 'USD';
  const menuState = settingsQuery.data;
  const stats = itemsQuery.data?.stats ?? {
    totalItems: 0,
    publishedItems: 0,
    availableItems: 0,
    soldOutItems: 0,
    bestsellers: 0,
    totalCategories: 0,
  };
  const items = itemsQuery.data?.items ?? [];
  const categories = categoriesQuery.data?.items ?? [];

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.MENU_READ]}>
      <OwnerLayout>
        <div className="space-y-6">
          <PageHeader
            title="Digital Menu Studio"
            description="Manage categories, food dishes, add-on customizations, live availability, and customer menu publishing."
            badge={
              menuState && (
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant={menuState.restaurantStatus === 'OPEN' ? 'green' : 'red'}>
                    {menuState.restaurantStatus}
                  </Badge>
                  {menuState.busyMode && <Badge variant="orange">Busy Mode</Badge>}
                  {menuState.ordersPaused && <Badge variant="yellow">Orders Paused</Badge>}
                </div>
              )
            }
            actions={
              <div className="flex flex-wrap items-center gap-2">
                {canCategories && (
                  <Link href={APP_ROUTES.OWNER_MENU_CATEGORIES}>
                    <Button variant="outline">
                      <FolderKanban className="h-4 w-4" />
                      Manage Categories
                    </Button>
                  </Link>
                )}
                {canAddons && (
                  <Link href={APP_ROUTES.OWNER_MENU_ADDONS}>
                    <Button variant="outline">
                      <Sparkles className="h-4 w-4" />
                      Manage Add-ons
                    </Button>
                  </Link>
                )}
                <Link href={APP_ROUTES.OWNER_MENU_SETTINGS}>
                  <Button variant="outline">
                    <SlidersHorizontal className="h-4 w-4" />
                    Availability
                  </Button>
                </Link>
                <Link href={APP_ROUTES.OWNER_MENU_PREVIEW}>
                  <Button variant="secondary">
                    <Eye className="h-4 w-4" />
                    Preview Menu
                  </Button>
                </Link>
                {canCreate && (
                  <Link href={`${APP_ROUTES.OWNER_MENU_ITEMS}?create=1`}>
                    <Button>
                      <Plus className="h-4 w-4" />
                      Add New Item
                    </Button>
                  </Link>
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
              <button type="button" onClick={() => setFeedback(null)} className="text-xs underline">
                Dismiss
              </button>
            </div>
          )}

          <MenuStatisticsCard stats={stats} />

          <Card>
            <CardContent className="space-y-4 p-4 sm:p-5">
              <MenuSearchBar value={search} onChange={setSearch} />
              <MenuFilters
                categories={categories}
                categoryId={categoryId}
                dietaryType={dietaryType}
                availabilityStatus={availabilityStatus}
                onCategoryChange={setCategoryId}
                onDietaryChange={setDietaryType}
                onAvailabilityChange={setAvailabilityStatus}
              />
            </CardContent>
          </Card>

          {itemsQuery.isLoading ? (
            <LoadingState label="Loading menu catalog..." />
          ) : itemsQuery.isError ? (
            <ErrorState
              title="Unable to load menu catalog"
              message={extractApiErrorMessage(itemsQuery.error)}
              onRetry={() => void itemsQuery.refetch()}
            />
          ) : items.length === 0 ? (
            <EmptyState
              title="No food items match your filters"
              description="Start by creating categories like Pizza, Starters, and Beverages, then add dishes."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Link href={APP_ROUTES.OWNER_MENU_CATEGORIES}>
                    <Button variant="outline">Manage Categories</Button>
                  </Link>
                  {canCreate && (
                    <Link href={`${APP_ROUTES.OWNER_MENU_ITEMS}?create=1`}>
                      <Button>Add First Food Item</Button>
                    </Link>
                  )}
                </div>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map((item: MenuItemSummary) => (
                <MenuItemCard
                  key={item.id}
                  item={item}
                  currency={currency}
                  canEdit={canUpdate}
                  canDelete={canDelete}
                  canPublish={canPublish}
                  canToggleAvailability={canToggleAvail}
                  onEdit={() => {
                    router.push(`${APP_ROUTES.OWNER_MENU_ITEMS}?edit=${item.id}`);
                  }}
                  onDelete={(target) => {
                    if (window.confirm(`Delete "${target.name}" from your menu?`)) {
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
        </div>
      </OwnerLayout>
    </ProtectedRoute>
  );
}
