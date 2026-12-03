'use client';

import { useQuery } from '@tanstack/react-query';
import { Activity, Cpu, Database, HardDrive, Radio, RefreshCw } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/dashboard/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PERMISSIONS } from '@/constants/permissions';
import { extractApiErrorMessage } from '@/lib/api-client';
import { adminService } from '@/services/admin.service';

export default function SuperAdminSystemHealthPage() {
  const healthQuery = useQuery({
    queryKey: ['admin', 'system-health'],
    queryFn: () => adminService.getSystemHealth(),
    refetchInterval: 15000,
  });

  const data = healthQuery.data;

  return (
    <ProtectedRoute
      requireSuperAdmin
      requireActiveRestaurant={false}
      requiredPermissions={[PERMISSIONS.ADMIN_DASHBOARD_READ]}
    >
      <div className="space-y-6">
        <PageHeader
          title="System Health & Live Telemetry"
          description="Authentic database roundtrip ping, Node.js runtime memory, Socket.IO clients, and collection counts."
          badge={
            data && (
              <Badge variant={data.overallStatus === 'HEALTHY' ? 'green' : 'red'}>
                {data.overallStatus}
              </Badge>
            )
          }
          actions={
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void healthQuery.refetch()}
              disabled={healthQuery.isFetching}
            >
              <RefreshCw className="h-4 w-4" />
              Ping Now
            </Button>
          }
        />

        {healthQuery.isLoading ? (
          <LoadingState variant="skeleton" rows={4} />
        ) : healthQuery.error || !data ? (
          <ErrorState
            message={healthQuery.error ? extractApiErrorMessage(healthQuery.error) : undefined}
            onRetry={() => void healthQuery.refetch()}
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                title="Database Status"
                value={data.database.status.toUpperCase()}
                subtitle={
                  data.database.latencyMs !== null
                    ? `Ping latency: ${data.database.latencyMs} ms`
                    : 'Not reachable'
                }
                icon={Database}
                accent={data.database.reachable ? 'green' : 'red'}
              />
              <StatCard
                title="Heap Memory Used"
                value={`${data.runtime.memory.heapUsedMb} MB`}
                subtitle={`RSS ${data.runtime.memory.rssMb} MB / Heap ${data.runtime.memory.heapTotalMb} MB`}
                icon={HardDrive}
                accent="blue"
              />
              <StatCard
                title="API Uptime"
                value={`${Math.floor(data.runtime.uptimeSeconds / 60)}m ${
                  data.runtime.uptimeSeconds % 60
                }s`}
                subtitle={`${data.runtime.nodeVersion} · ${data.runtime.cpuCores} cores`}
                icon={Cpu}
                accent="purple"
              />
              <StatCard
                title="Socket.IO Clients"
                value={String(data.realtime.connectedSockets)}
                subtitle={data.realtime.initialized ? 'WebSocket server active' : 'Inactive'}
                icon={Radio}
                accent="orange"
              />
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#10B981]" />
                  Live MongoDB Collection Document Counts
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {Object.entries(data.collections).map(([col, count]) => (
                  <div
                    key={col}
                    className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 text-center"
                  >
                    <p className="text-xs font-semibold uppercase text-[#64748B]">{col}</p>
                    <p className="mt-1 text-2xl font-extrabold text-[#111827]">{count}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}
