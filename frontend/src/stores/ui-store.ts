'use client';

import { create } from 'zustand';

interface UiState {
  isSidebarCollapsed: boolean;
  isMobileMenuOpen: boolean;
  waiterActiveTab: 'serving' | 'requests' | 'tasks' | 'alerts';
  waiterAlertCount: number;
  kitchenActiveCount: number;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileMenuOpen: (open: boolean) => void;
  setWaiterActiveTab: (tab: 'serving' | 'requests' | 'tasks' | 'alerts') => void;
  setWaiterAlertCount: (count: number) => void;
  setKitchenActiveCount: (count: number) => void;
}

export const useUiStore = create<UiState>((set) => ({
  isSidebarCollapsed: false,
  isMobileMenuOpen: false,
  waiterActiveTab: 'serving',
  waiterAlertCount: 0,
  kitchenActiveCount: 0,
  toggleSidebar: () => set((state) => ({ isSidebarCollapsed: !state.isSidebarCollapsed })),
  setSidebarCollapsed: (collapsed) => set({ isSidebarCollapsed: collapsed }),
  setMobileMenuOpen: (open) => set({ isMobileMenuOpen: open }),
  setWaiterActiveTab: (tab) => set({ waiterActiveTab: tab }),
  setWaiterAlertCount: (count) => set({ waiterAlertCount: count }),
  setKitchenActiveCount: (count) => set({ kitchenActiveCount: count }),
}));
