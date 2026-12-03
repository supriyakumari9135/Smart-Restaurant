'use client';

import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as React from 'react';
import { BrandLogo } from '@/components/common/brand-logo';
import { ACCENT_STYLES } from '@/constants/theme';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/ui-store';
import { NavItem } from '@/types/navigation';

interface SidebarProps {
  items: NavItem[];
  subtitle?: string;
  footerCard?: React.ReactNode;
}

export function Sidebar({ items, subtitle = 'Owner Suite', footerCard }: SidebarProps) {
  const pathname = usePathname();
  const { isSidebarCollapsed, toggleSidebar, isMobileMenuOpen, setMobileMenuOpen } =
    useUiStore();

  // Close mobile drawer automatically on route changes so overlays never block clicks
  React.useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname, setMobileMenuOpen]);

  const activeHref = React.useMemo(() => {
    const matches = items.filter(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
    );
    if (matches.length === 0) return '';
    return matches.sort((a, b) => b.href.length - a.href.length)[0].href;
  }, [items, pathname]);

  const renderLinks = (collapsed: boolean) => (
    <nav
      className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4"
      aria-label="Sidebar Navigation"
    >
      {items.map((item) => {
        const isActive = item.href === activeHref;
        const Icon = item.icon;
        const accent = ACCENT_STYLES[item.accentColor ?? 'blue'];

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileMenuOpen(false)}
            title={collapsed ? item.label : undefined}
            className={cn(
              'group relative flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150',
              isActive
                ? cn(accent.surfaceBg, 'text-[#111827] font-semibold ring-1', accent.surfaceBorder, 'shadow-2xs')
                : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#111827]'
            )}
          >
            <span className="flex items-center gap-3 min-w-0">
              <span
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors',
                  isActive
                    ? cn(accent.iconBg, accent.iconText)
                    : 'bg-[#F8FAFC] text-[#64748B] group-hover:bg-white group-hover:text-[#111827]'
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              {!collapsed && <span className="truncate">{item.label}</span>}
            </span>
            {!collapsed && item.badge && (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                  accent.badgeBg,
                  accent.badgeText
                )}
              >
                {item.badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex lg:h-full lg:flex-col lg:shrink-0 border-r border-[#E5E7EB] bg-white transition-all duration-200',
          isSidebarCollapsed ? 'w-20' : 'w-64'
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#E5E7EB] px-4">
          <BrandLogo compact={isSidebarCollapsed} subtitle={subtitle} />
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#64748B] transition-colors hover:bg-[#F8FAFC] hover:text-[#111827]"
          >
            {isSidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        {renderLinks(isSidebarCollapsed)}

        {!isSidebarCollapsed && footerCard && (
          <div className="border-t border-[#E5E7EB] p-4">{footerCard}</div>
        )}
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-[#111827]/35 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-[#E5E7EB] bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-[#E5E7EB] px-4">
              <BrandLogo subtitle={subtitle} />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation drawer"
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#111827]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderLinks(false)}
            {footerCard && <div className="border-t border-[#E5E7EB] p-4">{footerCard}</div>}
          </aside>
        </div>
      )}
    </>
  );
}
