'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Sparkles } from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { OwnerLayout } from '@/components/layouts/owner-layout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PERMISSIONS } from '@/constants/permissions';
import {
  AddonGroupCard,
  AddonGroupForm,
  AddonOptionForm,
  AddonSelectorPreview,
} from '@/features/menu/components/addon-components';
import { useMenuRealtimeSync } from '@/hooks/use-menu-socket';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { menuService } from '@/services/menu.service';
import { restaurantService } from '@/services/restaurant.service';
import { AddonGroupItem, AddonOptionItem } from '@/types/phase4';

export default function OwnerMenuAddonsPage() {
  useMenuRealtimeSync();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canManage = hasPermission(PERMISSIONS.MENU_ADDONS_MANAGE);

  const [groupModalOpen, setGroupModalOpen] = React.useState(false);
  const [editingGroup, setEditingGroup] = React.useState<AddonGroupItem | null>(null);
  const [optionContext, setOptionContext] = React.useState<{
    group: AddonGroupItem;
    option: AddonOptionItem | null;
  } | null>(null);
  const [feedback, setFeedback] = React.useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const addonsQuery = useQuery({
    queryKey: ['menu-addon-groups'],
    queryFn: () => menuService.listAddonGroups(),
  });

  const restaurantSettingsQuery = useQuery({
    queryKey: ['restaurant-settings'],
    queryFn: () => restaurantService.getSettings(),
  });

  const refresh = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['menu-addon-groups'] }),
      queryClient.invalidateQueries({ queryKey: ['menu-items'] }),
    ]);
  }, [queryClient]);

  const deleteGroupMutation = useMutation({
    mutationFn: (id: string) => menuService.deleteAddonGroup(id),
    onSuccess: () => {
      setFeedback({ type: 'success', text: 'Add-on group removed.' });
      void refresh();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const deleteOptionMutation = useMutation({
    mutationFn: ({ groupId, optionId }: { groupId: string; optionId: string }) =>
      menuService.deleteAddonOption(groupId, optionId),
    onSuccess: () => {
      setFeedback({ type: 'success', text: 'Add-on option deleted.' });
      void refresh();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const moveOptionMutation = useMutation({
    mutationFn: async ({
      group,
      option,
      direction,
    }: {
      group: AddonGroupItem;
      option: AddonOptionItem;
      direction: -1 | 1;
    }) => {
      const idx = group.options.findIndex((o) => o.id === option.id);
      const swapIdx = idx + direction;
      if (idx < 0 || swapIdx < 0 || swapIdx >= group.options.length) return;
      const other = group.options[swapIdx];
      await Promise.all([
        menuService.updateAddonOption(group.id, option.id, { displayOrder: swapIdx }),
        menuService.updateAddonOption(group.id, other.id, { displayOrder: idx }),
      ]);
    },
    onSuccess: () => void refresh(),
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const groups = addonsQuery.data ?? [];
  const currency = restaurantSettingsQuery.data?.general?.currency ?? 'USD';

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.MENU_READ]}>
      <OwnerLayout>
        <div className="space-y-6">
          <PageHeader
            title="Add-on Groups & Customizations"
            description="Create reusable sizes, extra toppings, spice levels, and cheese modifiers that attach cleanly across menu items."
            badge={<Badge variant="pink">{groups.length} Groups</Badge>}
            actions={
              canManage && (
                <Button
                  onClick={() => {
                    setEditingGroup(null);
                    setGroupModalOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  New Add-on Group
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

          {addonsQuery.isLoading ? (
            <LoadingState label="Loading customization groups..." />
          ) : addonsQuery.isError ? (
            <ErrorState
              title="Unable to load add-on groups"
              message={extractApiErrorMessage(addonsQuery.error)}
              onRetry={() => void addonsQuery.refetch()}
            />
          ) : groups.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="No customization groups created yet"
              description="Build groups such as Choose Pizza Size (SINGLE, Required) or Extra Toppings (MULTIPLE, Max 3)."
              action={
                canManage ? (
                  <Button
                    onClick={() => {
                      setEditingGroup(null);
                      setGroupModalOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Create First Add-on Group
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="space-y-4 lg:col-span-2">
                {groups.map((group) => (
                  <AddonGroupCard
                    key={group.id}
                    group={group}
                    canManage={canManage}
                    onEditGroup={(target) => {
                      setEditingGroup(target);
                      setGroupModalOpen(true);
                    }}
                    onDeleteGroup={(target) => {
                      if (
                        window.confirm(
                          `Delete "${target.name}" and detach it from any dishes?`
                        )
                      ) {
                        deleteGroupMutation.mutate(target.id);
                      }
                    }}
                    onAddOption={(targetGroup) =>
                      setOptionContext({ group: targetGroup, option: null })
                    }
                    onEditOption={(targetGroup, targetOption) =>
                      setOptionContext({ group: targetGroup, option: targetOption })
                    }
                    onDeleteOption={(targetGroup, targetOption) => {
                      if (window.confirm(`Remove option "${targetOption.name}"?`)) {
                        deleteOptionMutation.mutate({
                          groupId: targetGroup.id,
                          optionId: targetOption.id,
                        });
                      }
                    }}
                    onMoveOption={(targetGroup, targetOption, dir) =>
                      moveOptionMutation.mutate({
                        group: targetGroup,
                        option: targetOption,
                        direction: dir,
                      })
                    }
                  />
                ))}
              </div>

              <div className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Interactive Customer Preview</CardTitle>
                    <CardDescription className="text-xs">
                      Test SINGLE and MULTIPLE selection constraints live as diners will experience them.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <AddonSelectorPreview
                      groups={groups.filter((g) => g.isActive)}
                      currency={currency}
                    />
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          <Dialog open={groupModalOpen} onOpenChange={setGroupModalOpen}>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>
                  {editingGroup ? `Edit "${editingGroup.name}"` : 'Create Add-on Group'}
                </DialogTitle>
                <DialogDescription>
                  Define selection rules (SINGLE vs MULTIPLE) and minimum/maximum bounds.
                </DialogDescription>
              </DialogHeader>
              <AddonGroupForm
                key={editingGroup?.id ?? 'new-addon-group'}
                initialGroup={editingGroup}
                onCancel={() => setGroupModalOpen(false)}
                onSuccess={() => {
                  setGroupModalOpen(false);
                  setFeedback({
                    type: 'success',
                    text: editingGroup ? 'Add-on group updated.' : 'Add-on group created.',
                  });
                  void refresh();
                }}
              />
            </DialogContent>
          </Dialog>

          <Dialog
            open={Boolean(optionContext)}
            onOpenChange={(open) => !open && setOptionContext(null)}
          >
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>
                  {optionContext?.option
                    ? `Edit "${optionContext.option.name}"`
                    : `Add Option to "${optionContext?.group.name ?? ''}"`}
                </DialogTitle>
                <DialogDescription>
                  Configure option pricing and live availability.
                </DialogDescription>
              </DialogHeader>
              {optionContext && (
                <AddonOptionForm
                  key={optionContext.option?.id ?? `new-opt-${optionContext.group.id}`}
                  groupId={optionContext.group.id}
                  initialOption={optionContext.option}
                  onCancel={() => setOptionContext(null)}
                  onSuccess={() => {
                    setOptionContext(null);
                    setFeedback({
                      type: 'success',
                      text: optionContext.option ? 'Option updated.' : 'Option added.',
                    });
                    void refresh();
                  }}
                />
              )}
            </DialogContent>
          </Dialog>
        </div>
      </OwnerLayout>
    </ProtectedRoute>
  );
}
