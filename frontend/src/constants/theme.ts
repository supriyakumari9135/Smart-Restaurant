export const THEME_COLORS = {
  primaryBlue: '#2563EB',
  brightBlue: '#3B82F6',
  purple: '#8B5CF6',
  pink: '#EC4899',
  orange: '#F97316',
  yellow: '#FACC15',
  green: '#10B981',
  red: '#EF4444',
  background: '#FFFFFF',
  secondaryBackground: '#F8FAFC',
  primaryText: '#111827',
  secondaryText: '#64748B',
  border: '#E5E7EB',
} as const;

export type AccentTone = 'blue' | 'purple' | 'pink' | 'orange' | 'yellow' | 'green' | 'red';

export const ACCENT_STYLES: Record<
  AccentTone,
  { iconBg: string; iconText: string; badgeBg: string; badgeText: string; border: string; bar: string }
> = {
  blue: {
    iconBg: 'bg-blue-50',
    iconText: 'text-[#2563EB]',
    badgeBg: 'bg-blue-50',
    badgeText: 'text-[#2563EB]',
    border: 'border-blue-200',
    bar: 'bg-[#2563EB]',
  },
  purple: {
    iconBg: 'bg-purple-50',
    iconText: 'text-[#8B5CF6]',
    badgeBg: 'bg-purple-50',
    badgeText: 'text-[#8B5CF6]',
    border: 'border-purple-200',
    bar: 'bg-[#8B5CF6]',
  },
  pink: {
    iconBg: 'bg-pink-50',
    iconText: 'text-[#EC4899]',
    badgeBg: 'bg-pink-50',
    badgeText: 'text-[#EC4899]',
    border: 'border-pink-200',
    bar: 'bg-[#EC4899]',
  },
  orange: {
    iconBg: 'bg-orange-50',
    iconText: 'text-[#F97316]',
    badgeBg: 'bg-orange-50',
    badgeText: 'text-[#F97316]',
    border: 'border-orange-200',
    bar: 'bg-[#F97316]',
  },
  yellow: {
    iconBg: 'bg-yellow-50',
    iconText: 'text-amber-600',
    badgeBg: 'bg-yellow-50',
    badgeText: 'text-amber-700',
    border: 'border-yellow-200',
    bar: 'bg-[#FACC15]',
  },
  green: {
    iconBg: 'bg-emerald-50',
    iconText: 'text-[#10B981]',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-[#10B981]',
    border: 'border-emerald-200',
    bar: 'bg-[#10B981]',
  },
  red: {
    iconBg: 'bg-red-50',
    iconText: 'text-[#EF4444]',
    badgeBg: 'bg-red-50',
    badgeText: 'text-[#EF4444]',
    border: 'border-red-200',
    bar: 'bg-[#EF4444]',
  },
};
