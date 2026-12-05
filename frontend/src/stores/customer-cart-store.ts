'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DietaryType, MenuItemType } from '@/types/phase4';
import { CartAddonGroupSelection, CustomerCartEntry, SelectedVariantSnapshot } from '@/types/phase5';

export function buildCartContextKey(restaurantSlug: string, qrToken: string): string {
  return `${restaurantSlug.trim().toLowerCase()}::${qrToken.trim()}`;
}

export function buildCartItemIdentityKey(
  menuItemId: string,
  selectedAddons: CartAddonGroupSelection[],
  specialInstructions?: string,
  variantId?: string
): string {
  const normalizedAddons = [...selectedAddons]
    .map((group) => ({
      addonGroupId: group.addonGroupId,
      optionIds: [...group.options.map((o) => o.optionId)].sort(),
    }))
    .filter((g) => g.optionIds.length > 0)
    .sort((a, b) => a.addonGroupId.localeCompare(b.addonGroupId));

  const normalizedNotes = (specialInstructions ?? '').trim().toLowerCase();
  return `${menuItemId}::${variantId ?? 'base'}::${JSON.stringify(normalizedAddons)}::${normalizedNotes}`;
}

function computeUnitPrice(
  basePrice: number,
  selectedAddons: CartAddonGroupSelection[],
  selectedVariant?: SelectedVariantSnapshot
): number {
  const effectiveBase = selectedVariant ? selectedVariant.price : basePrice;
  const addonsTotal = selectedAddons.reduce(
    (sum, group) => sum + group.options.reduce((gSum, opt) => gSum + opt.optionPrice, 0),
    0
  );
  return Number((effectiveBase + addonsTotal).toFixed(2));
}

export interface AddCartItemInput {
  menuItemId: string;
  itemName: string;
  itemImage: string | null;
  dietaryType: DietaryType;
  itemType: MenuItemType;
  basePrice: number;
  selectedVariant?: SelectedVariantSnapshot;
  quantity: number;
  selectedAddons: CartAddonGroupSelection[];
  specialInstructions?: string;
}

interface ScopedCartData {
  sessionId?: string | null;
  items: CustomerCartEntry[];
  customerName: string;
  customerPhone: string;
  orderInstructions: string;
  lastOrderAccessToken?: string;
  lastOrderNumber?: string;
}

const EMPTY_SCOPED_CART: ScopedCartData = {
  sessionId: null,
  items: [],
  customerName: '',
  customerPhone: '',
  orderInstructions: '',
};

interface CustomerCartStoreState {
  cartsByContext: Record<string, ScopedCartData>;
  syncSession: (contextKey: string, sessionId: string | null, isValid: boolean) => void;
  addItem: (contextKey: string, input: AddCartItemInput) => void;
  updateEntry: (contextKey: string, previousCartKey: string, input: AddCartItemInput) => void;
  incrementItem: (contextKey: string, cartKey: string) => void;
  decrementItem: (contextKey: string, cartKey: string) => void;
  removeItem: (contextKey: string, cartKey: string) => void;
  updateItemInstructions: (contextKey: string, cartKey: string, notes: string) => void;
  setCheckoutDraft: (
    contextKey: string,
    draft: Partial<Pick<ScopedCartData, 'customerName' | 'customerPhone' | 'orderInstructions'>>
  ) => void;
  setLastOrder: (
    contextKey: string,
    order: { orderAccessToken: string; orderNumber: string }
  ) => void;
  clearCart: (contextKey: string) => void;
}

export const useCustomerCartStore = create<CustomerCartStoreState>()(
  persist(
    (set) => ({
      cartsByContext: {},

      syncSession: (contextKey, sessionId, isValid) =>
        set((state) => {
          const current = state.cartsByContext[contextKey];
          if (!isValid || !sessionId) {
            if (!current || (current.items.length === 0 && !current.lastOrderAccessToken && !current.sessionId)) {
              return state;
            }
            return {
              cartsByContext: {
                ...state.cartsByContext,
                [contextKey]: { ...EMPTY_SCOPED_CART, sessionId: null },
              },
            };
          }

          if (current?.sessionId === sessionId) {
            return state;
          }

          // Fresh session started on same permanent QR -> reset any previous guest's cart & order token
          if (current?.sessionId && current.sessionId !== sessionId) {
            return {
              cartsByContext: {
                ...state.cartsByContext,
                [contextKey]: { ...EMPTY_SCOPED_CART, sessionId },
              },
            };
          }

          // First time associating an active sessionId with current pre-existing draft
          return {
            cartsByContext: {
              ...state.cartsByContext,
              [contextKey]: {
                ...(current ?? EMPTY_SCOPED_CART),
                sessionId,
              },
            },
          };
        }),

      addItem: (contextKey, input) =>
        set((state) => {
          const current = state.cartsByContext[contextKey] ?? EMPTY_SCOPED_CART;
          const cartKey = buildCartItemIdentityKey(
            input.menuItemId,
            input.selectedAddons,
            input.specialInstructions,
            input.selectedVariant?.variantId
          );
          const unitPrice = computeUnitPrice(
            input.basePrice,
            input.selectedAddons,
            input.selectedVariant
          );
          const existing = current.items.find((entry) => entry.cartKey === cartKey);

          const nextItems = existing
            ? current.items.map((entry) =>
                entry.cartKey === cartKey
                  ? { ...entry, quantity: Math.min(50, entry.quantity + input.quantity) }
                  : entry
              )
            : [
                ...current.items,
                {
                  cartKey,
                  menuItemId: input.menuItemId,
                  itemName: input.itemName,
                  itemImage: input.itemImage,
                  dietaryType: input.dietaryType,
                  itemType: input.itemType,
                  basePrice: input.basePrice,
                  selectedVariant: input.selectedVariant,
                  quantity: Math.min(50, Math.max(1, input.quantity)),
                  selectedAddons: input.selectedAddons,
                  unitPrice,
                  specialInstructions: input.specialInstructions?.trim() || undefined,
                },
              ];

          return {
            cartsByContext: {
              ...state.cartsByContext,
              [contextKey]: {
                ...current,
                items: nextItems,
              },
            },
          };
        }),

      updateEntry: (contextKey, previousCartKey, input) =>
        set((state) => {
          const current = state.cartsByContext[contextKey] ?? EMPTY_SCOPED_CART;
          const nextCartKey = buildCartItemIdentityKey(
            input.menuItemId,
            input.selectedAddons,
            input.specialInstructions,
            input.selectedVariant?.variantId
          );
          const unitPrice = computeUnitPrice(
            input.basePrice,
            input.selectedAddons,
            input.selectedVariant
          );

          const withoutPrevious = current.items.filter((e) => e.cartKey !== previousCartKey);
          const matchingTarget = withoutPrevious.find((e) => e.cartKey === nextCartKey);

          const nextItems = matchingTarget
            ? withoutPrevious.map((e) =>
                e.cartKey === nextCartKey
                  ? { ...e, quantity: Math.min(50, e.quantity + input.quantity) }
                  : e
              )
            : [
                ...withoutPrevious,
                {
                  cartKey: nextCartKey,
                  menuItemId: input.menuItemId,
                  itemName: input.itemName,
                  itemImage: input.itemImage,
                  dietaryType: input.dietaryType,
                  itemType: input.itemType,
                  basePrice: input.basePrice,
                  selectedVariant: input.selectedVariant,
                  quantity: Math.min(50, Math.max(1, input.quantity)),
                  selectedAddons: input.selectedAddons,
                  unitPrice,
                  specialInstructions: input.specialInstructions?.trim() || undefined,
                },
              ];

          return {
            cartsByContext: {
              ...state.cartsByContext,
              [contextKey]: {
                ...current,
                items: nextItems,
              },
            },
          };
        }),

      incrementItem: (contextKey, cartKey) =>
        set((state) => {
          const current = state.cartsByContext[contextKey] ?? EMPTY_SCOPED_CART;
          return {
            cartsByContext: {
              ...state.cartsByContext,
              [contextKey]: {
                ...current,
                items: current.items.map((entry) =>
                  entry.cartKey === cartKey
                    ? { ...entry, quantity: Math.min(50, entry.quantity + 1) }
                    : entry
                ),
              },
            },
          };
        }),

      decrementItem: (contextKey, cartKey) =>
        set((state) => {
          const current = state.cartsByContext[contextKey] ?? EMPTY_SCOPED_CART;
          return {
            cartsByContext: {
              ...state.cartsByContext,
              [contextKey]: {
                ...current,
                items: current.items
                  .map((entry) =>
                    entry.cartKey === cartKey
                      ? { ...entry, quantity: entry.quantity - 1 }
                      : entry
                  )
                  .filter((entry) => entry.quantity > 0),
              },
            },
          };
        }),

      removeItem: (contextKey, cartKey) =>
        set((state) => {
          const current = state.cartsByContext[contextKey] ?? EMPTY_SCOPED_CART;
          return {
            cartsByContext: {
              ...state.cartsByContext,
              [contextKey]: {
                ...current,
                items: current.items.filter((entry) => entry.cartKey !== cartKey),
              },
            },
          };
        }),

      updateItemInstructions: (contextKey, cartKey, notes) =>
        set((state) => {
          const current = state.cartsByContext[contextKey] ?? EMPTY_SCOPED_CART;
          const target = current.items.find((entry) => entry.cartKey === cartKey);
          if (!target) return state;

          const nextKey = buildCartItemIdentityKey(
            target.menuItemId,
            target.selectedAddons,
            notes
          );
          const others = current.items.filter((entry) => entry.cartKey !== cartKey);
          const colliding = others.find((entry) => entry.cartKey === nextKey);

          const nextItems = colliding
            ? others.map((entry) =>
                entry.cartKey === nextKey
                  ? { ...entry, quantity: Math.min(50, entry.quantity + target.quantity) }
                  : entry
              )
            : [
                ...others,
                {
                  ...target,
                  cartKey: nextKey,
                  specialInstructions: notes.trim() || undefined,
                },
              ];

          return {
            cartsByContext: {
              ...state.cartsByContext,
              [contextKey]: {
                ...current,
                items: nextItems,
              },
            },
          };
        }),

      setCheckoutDraft: (contextKey, draft) =>
        set((state) => {
          const current = state.cartsByContext[contextKey] ?? EMPTY_SCOPED_CART;
          return {
            cartsByContext: {
              ...state.cartsByContext,
              [contextKey]: {
                ...current,
                ...draft,
              },
            },
          };
        }),

      setLastOrder: (contextKey, order) =>
        set((state) => {
          const current = state.cartsByContext[contextKey] ?? EMPTY_SCOPED_CART;
          return {
            cartsByContext: {
              ...state.cartsByContext,
              [contextKey]: {
                ...current,
                lastOrderAccessToken: order.orderAccessToken,
                lastOrderNumber: order.orderNumber,
              },
            },
          };
        }),

      clearCart: (contextKey) =>
        set((state) => {
          const current = state.cartsByContext[contextKey];
          return {
            cartsByContext: {
              ...state.cartsByContext,
              [contextKey]: {
                ...EMPTY_SCOPED_CART,
                lastOrderAccessToken: current?.lastOrderAccessToken,
                lastOrderNumber: current?.lastOrderNumber,
              },
            },
          };
        }),
    }),
    {
      name: 'smart-restaurant-customer-cart-v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ cartsByContext: state.cartsByContext }),
    }
  )
);

export const DEFAULT_EMPTY_CART: ScopedCartData = EMPTY_SCOPED_CART;
