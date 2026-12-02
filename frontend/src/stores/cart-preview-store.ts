'use client';

import { create } from 'zustand';
import { MenuItemPreview } from '@/types/domain';

export interface CartPreviewItem {
  item: MenuItemPreview;
  quantity: number;
}

interface CartPreviewState {
  items: CartPreviewItem[];
  addItem: (item: MenuItemPreview) => void;
  decrementItem: (itemId: string) => void;
  clearCart: () => void;
}

export const useCartPreviewStore = create<CartPreviewState>((set) => ({
  items: [],
  addItem: (item) =>
    set((state) => {
      const existing = state.items.find((entry) => entry.item.id === item.id);
      if (existing) {
        return {
          items: state.items.map((entry) =>
            entry.item.id === item.id
              ? { ...entry, quantity: entry.quantity + 1 }
              : entry
          ),
        };
      }
      return { items: [...state.items, { item, quantity: 1 }] };
    }),
  decrementItem: (itemId) =>
    set((state) => ({
      items: state.items
        .map((entry) =>
          entry.item.id === itemId
            ? { ...entry, quantity: entry.quantity - 1 }
            : entry
        )
        .filter((entry) => entry.quantity > 0),
    })),
  clearCart: () => set({ items: [] }),
}));
