export const THEME_COLORS = {
  primaryBlue: '#2563EB',
  brightBlue: '#3B82F6',
  purple: '#8B5CF6',
  pink: '#EC4899',
  orange: '#F97316',
  orangeDeep: '#EA580C',
  yellow: '#FACC15',
  green: '#10B981',
  teal: '#14B8A6',
  red: '#EF4444',
  background: '#FFFFFF',
  secondaryBackground: '#F8FAFC',
  primaryText: '#111827',
  secondaryText: '#64748B',
  border: '#E5E7EB',
} as const;

export type AccentTone = 'blue' | 'purple' | 'pink' | 'orange' | 'yellow' | 'green' | 'teal' | 'red';

export const ACCENT_STYLES: Record<
  AccentTone,
  {
    iconBg: string;
    iconText: string;
    badgeBg: string;
    badgeText: string;
    surfaceBg: string;
    surfaceBorder: string;
    border: string;
    bar: string;
  }
> = {
  orange: {
    iconBg: 'bg-[#FFE8D6]',
    iconText: 'text-[#EA580C]',
    badgeBg: 'bg-[#FFF3E8]',
    badgeText: 'text-[#EA580C]',
    surfaceBg: 'bg-[#FFF6EE]',
    surfaceBorder: 'border-[#FDE1C8]',
    border: 'border-orange-200',
    bar: 'bg-gradient-to-r from-[#FB923C] to-[#EA580C]',
  },
  blue: {
    iconBg: 'bg-[#DBEAFE]',
    iconText: 'text-[#2563EB]',
    badgeBg: 'bg-blue-50',
    badgeText: 'text-[#2563EB]',
    surfaceBg: 'bg-[#F0F7FF]',
    surfaceBorder: 'border-[#D4E6FF]',
    border: 'border-blue-200',
    bar: 'bg-gradient-to-r from-[#3B82F6] to-[#2563EB]',
  },
  green: {
    iconBg: 'bg-[#D1FAE5]',
    iconText: 'text-[#059669]',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-[#059669]',
    surfaceBg: 'bg-[#EFFCF5]',
    surfaceBorder: 'border-[#C9F2DE]',
    border: 'border-emerald-200',
    bar: 'bg-gradient-to-r from-[#34D399] to-[#059669]',
  },
  purple: {
    iconBg: 'bg-[#EDE9FE]',
    iconText: 'text-[#7C3AED]',
    badgeBg: 'bg-purple-50',
    badgeText: 'text-[#7C3AED]',
    surfaceBg: 'bg-[#F5F2FF]',
    surfaceBorder: 'border-[#E2D9FE]',
    border: 'border-purple-200',
    bar: 'bg-gradient-to-r from-[#A78BFA] to-[#7C3AED]',
  },
  yellow: {
    iconBg: 'bg-[#FEF3C7]',
    iconText: 'text-[#D97706]',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-[#B45309]',
    surfaceBg: 'bg-[#FEFCEB]',
    surfaceBorder: 'border-[#FCECA6]',
    border: 'border-amber-200',
    bar: 'bg-gradient-to-r from-[#FACC15] to-[#F59E0B]',
  },
  pink: {
    iconBg: 'bg-[#FCE7F3]',
    iconText: 'text-[#DB2777]',
    badgeBg: 'bg-pink-50',
    badgeText: 'text-[#DB2777]',
    surfaceBg: 'bg-[#FDF2F8]',
    surfaceBorder: 'border-[#FBCFE8]',
    border: 'border-pink-200',
    bar: 'bg-gradient-to-r from-[#F472B6] to-[#DB2777]',
  },
  teal: {
    iconBg: 'bg-[#CCFBF1]',
    iconText: 'text-[#0D9488]',
    badgeBg: 'bg-teal-50',
    badgeText: 'text-[#0D9488]',
    surfaceBg: 'bg-[#F0FDFA]',
    surfaceBorder: 'border-[#BDF4EA]',
    border: 'border-teal-200',
    bar: 'bg-gradient-to-r from-[#2DD4BF] to-[#0D9488]',
  },
  red: {
    iconBg: 'bg-[#FEE2E2]',
    iconText: 'text-[#DC2626]',
    badgeBg: 'bg-red-50',
    badgeText: 'text-[#DC2626]',
    surfaceBg: 'bg-[#FEF2F2]',
    surfaceBorder: 'border-[#FECACA]',
    border: 'border-red-200',
    bar: 'bg-gradient-to-r from-[#F87171] to-[#DC2626]',
  },
};
