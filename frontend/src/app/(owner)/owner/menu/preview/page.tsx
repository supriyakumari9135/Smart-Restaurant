'use client';

import { useQuery } from '@tanstack/react-query';
import { Eye, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { OwnerLayout } from '@/components/layouts/owner-layout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PERMISSIONS } from '@/constants/permissions';
import { APP_ROUTES } from '@/constants/routes';
import { MenuPreview } from '@/features/menu/components/menu-preview';
import { useMenuRealtimeSync } from '@/hooks/use-menu-socket';
import { extractApiErrorMessage } from '@/lib/api-client';
import { menuService } from '@/services/menu.service';

export default function OwnerMenuPreviewPage() {
  const [includeUnpublished, setIncludeUnpublished] = React.useState(false);

  const previewQuery = useQuery({
    queryKey: ['menu-preview', { includeUnpublished }],
    queryFn: () => menuService.getMenuPreview({ includeUnpublished }),
  });

  useMenuRealtimeSync({ publicSlug: previewQuery.data?.restaurant.slug });

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.MENU_READ]}>
      <OwnerLayout>
        <div className="space-y-6">
          <PageHeader
            title="Customer Menu Preview"
            description="Live read-only simulation of your QR-scanned digital menu using real restaurant catalog data."
            badge={
              <Badge variant="purple">
                <Eye className="h-3 w-3" />
                Live Sync
              </Badge>
            }
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-medium text-[#111827]">
                  <input
                    type="checkbox"
                    checked={includeUnpublished}
                    onChange={(event) => setIncludeUnpublished(event.target.checked)}
                    className="h-3.5 w-3.5 accent-[#2563EB]"
                  />
                  Include unpublished drafts
                </label>
                <Link href={APP_ROUTES.OWNER_MENU_SETTINGS}>
                  <Button variant="outline" size="sm">
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Availability
                  </Button>
                </Link>
              </div>
            }
          />

          {previewQuery.isLoading ? (
            <LoadingState label="Rendering live customer menu preview..." />
          ) : previewQuery.isError || !previewQuery.data ? (
            <ErrorState
              title="Preview unavailable"
              message={extractApiErrorMessage(previewQuery.error)}
              onRetry={() => void previewQuery.refetch()}
            />
          ) : (
            <MenuPreview menu={previewQuery.data} />
          )}
        </div>
      </OwnerLayout>
    </ProtectedRoute>
  );
}
