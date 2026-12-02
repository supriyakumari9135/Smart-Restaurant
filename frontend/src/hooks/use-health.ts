import { useQuery } from '@tanstack/react-query';
import { healthService } from '@/services/health.service';

export const HEALTH_QUERY_KEY = ['system', 'health'] as const;

export function useApiHealth(enabled = true) {
  return useQuery({
    queryKey: HEALTH_QUERY_KEY,
    queryFn: () => healthService.getHealth(),
    enabled,
    retry: false,
  });
}
