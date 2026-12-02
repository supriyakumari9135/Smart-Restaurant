'use client';

import { create } from 'zustand';

export interface OnboardingDraft {
  name: string;
  email: string;
  phone: string;
  restaurantType: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  tableCount: string;
  description: string;
  logo: string;
}

interface OnboardingState {
  draft: OnboardingDraft;
  updateDraft: (partial: Partial<OnboardingDraft>) => void;
  resetDraft: () => void;
}

const INITIAL_DRAFT: OnboardingDraft = {
  name: '',
  email: '',
  phone: '',
  restaurantType: 'Casual Dining',
  street: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'United States',
  tableCount: '12',
  description: '',
  logo: '',
};

export const useOnboardingStore = create<OnboardingState>((set) => ({
  draft: INITIAL_DRAFT,
  updateDraft: (partial) =>
    set((state) => ({
      draft: { ...state.draft, ...partial },
    })),
  resetDraft: () => set({ draft: INITIAL_DRAFT }),
}));
