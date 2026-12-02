import type { LucideIcon } from 'lucide-react';

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
  accentColor?: 'blue' | 'purple' | 'pink' | 'orange' | 'green';
}

export interface BreadcrumbItem {
  label: string;
  href?: string;
}
