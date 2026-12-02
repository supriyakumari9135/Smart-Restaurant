interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const DEFAULT_PUBLIC_MENU_TTL_MS = 15_000; // Short 15s TTL to avoid stale sold-out states

class MenuCacheService {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly restaurantKeyIndex = new Map<string, Set<string>>();

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) {
      return null;
    }
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value as T;
  }

  set<T>(restaurantId: string, key: string, value: T, ttlMs = DEFAULT_PUBLIC_MENU_TTL_MS): void {
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
    const keys = this.restaurantKeyIndex.get(restaurantId) ?? new Set<string>();
    keys.add(key);
    this.restaurantKeyIndex.set(restaurantId, keys);
  }

  invalidateRestaurant(restaurantId: string): void {
    const keys = this.restaurantKeyIndex.get(restaurantId);
    if (!keys) {
      return;
    }
    for (const key of keys) {
      this.store.delete(key);
    }
    this.restaurantKeyIndex.delete(restaurantId);
  }

  clearAll(): void {
    this.store.clear();
    this.restaurantKeyIndex.clear();
  }
}

export const menuCacheService = new MenuCacheService();
