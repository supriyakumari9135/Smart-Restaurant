'use client';

import {
  BarChart3,
  Bell,
  Building2,
  ChefHat,
  ClipboardList,
  CreditCard,
  Eye,
  FolderKanban,
  HandPlatter,
  Layers,
  LayoutDashboard,
  MailPlus,
  MessageSquareHeart,
  QrCode,
  Receipt,
  ScanQrCode,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  UserCircle2,
  Users,
  UtensilsCrossed,
  Wifi,
} from 'lucide-react';
import * as React from 'react';
import { StatusBadge } from '@/components/common/status-badge';
import { Breadcrumb } from '@/components/navigation/breadcrumb';
import { Header } from '@/components/navigation/header';
import { Sidebar } from '@/components/navigation/sidebar';
import { PERMISSIONS } from '@/constants/permissions';
import { APP_ROUTES } from '@/constants/routes';
import { useApiHealth } from '@/hooks/use-health';
import { useAuth } from '@/lib/auth-provider';
import { BreadcrumbItem, NavItem } from '@/types/navigation';

interface OwnerLayoutProps {
  children: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  pageTitle?: string;
}

export function OwnerLayout({
  children,
  breadcrumbs,
  pageTitle,
}: OwnerLayoutProps) {
  const { data: healthData, isError } = useApiHealth();
  const { isAuthenticated, activeMembership, hasPermission } = useAuth();

  const navItems: NavItem[] = React.useMemo(() => {
    if (!isAuthenticated) {
      return [
        {
          label: 'Overview Preview',
          href: APP_ROUTES.PREVIEW_DASHBOARD,
          icon: LayoutDashboard,
          accentColor: 'blue',
        },
        {
          label: 'Tables & QR',
          href: APP_ROUTES.PREVIEW_TABLES,
          icon: QrCode,
          badge: '12',
          accentColor: 'green',
        },
        {
          label: 'Kitchen KDS',
          href: APP_ROUTES.KITCHEN,
          icon: ChefHat,
          badge: 'Live',
          accentColor: 'orange',
        },
        {
          label: 'QR Menu Preview',
          href: APP_ROUTES.CUSTOMER_MENU,
          icon: Smartphone,
          accentColor: 'pink',
        },
      ];
    }

    const items: NavItem[] = [
      {
        label: 'Owner Dashboard',
        href: APP_ROUTES.OWNER_DASHBOARD,
        icon: LayoutDashboard,
        accentColor: 'blue',
      },
      {
        label: 'Restaurant Profile',
        href: APP_ROUTES.OWNER_RESTAURANT_PROFILE,
        icon: Building2,
        accentColor: 'purple',
      },
    ];

    if (hasPermission(PERMISSIONS.TABLES_READ)) {
      items.push({
        label: 'Tables & Floor',
        href: APP_ROUTES.OWNER_TABLES,
        icon: QrCode,
        accentColor: 'green',
      });
    }

    if (hasPermission(PERMISSIONS.SECTIONS_READ)) {
      items.push({
        label: 'Dining Sections',
        href: APP_ROUTES.OWNER_DINING_SECTIONS,
        icon: Layers,
        accentColor: 'orange',
      });
    }

    if (hasPermission(PERMISSIONS.QR_MANAGE)) {
      items.push({
        label: 'QR Management',
        href: APP_ROUTES.OWNER_QR_MANAGEMENT,
        icon: ScanQrCode,
        accentColor: 'pink',
      });
    }

    if (hasPermission(PERMISSIONS.ORDERS_READ)) {
      items.push({
        label: 'Live Orders',
        href: APP_ROUTES.OWNER_ORDERS,
        icon: ClipboardList,
        accentColor: 'blue',
      });
    }

    if (hasPermission(PERMISSIONS.KITCHEN_READ)) {
      items.push({
        label: 'Kitchen KDS',
        href: APP_ROUTES.KITCHEN_DASHBOARD,
        icon: ChefHat,
        accentColor: 'orange',
      });
    }

    if (hasPermission(PERMISSIONS.TABLES_READ)) {
      items.push({
        label: 'Service Requests',
        href: APP_ROUTES.OWNER_SERVICE_REQUESTS,
        icon: HandPlatter,
        accentColor: 'pink',
      });
    }

    if (hasPermission(PERMISSIONS.MENU_READ)) {
      items.push(
        {
          label: 'Menu Overview',
          href: APP_ROUTES.OWNER_MENU,
          icon: UtensilsCrossed,
          accentColor: 'blue',
        },
        {
          label: 'Menu Categories',
          href: APP_ROUTES.OWNER_MENU_CATEGORIES,
          icon: FolderKanban,
          accentColor: 'purple',
        },
        {
          label: 'Food Items',
          href: APP_ROUTES.OWNER_MENU_ITEMS,
          icon: ChefHat,
          accentColor: 'orange',
        },
        {
          label: 'Add-on Groups',
          href: APP_ROUTES.OWNER_MENU_ADDONS,
          icon: Sparkles,
          accentColor: 'pink',
        },
        {
          label: 'Menu Availability',
          href: APP_ROUTES.OWNER_MENU_SETTINGS,
          icon: SlidersHorizontal,
          accentColor: 'green',
        },
        {
          label: 'Menu Preview',
          href: APP_ROUTES.OWNER_MENU_PREVIEW,
          icon: Eye,
          accentColor: 'purple',
        }
      );
    }

    if (hasPermission(PERMISSIONS.USERS_READ)) {
      items.push({
        label: 'Team Members',
        href: APP_ROUTES.OWNER_TEAM,
        icon: Users,
        accentColor: 'blue',
      });
    }

    if (hasPermission(PERMISSIONS.USERS_INVITE)) {
      items.push({
        label: 'Invitations',
        href: APP_ROUTES.OWNER_INVITATIONS,
        icon: MailPlus,
        accentColor: 'orange',
      });
    }

    if (hasPermission(PERMISSIONS.BILLING_READ)) {
      items.push(
        {
          label: 'Billing & Invoices',
          href: APP_ROUTES.OWNER_BILLING,
          icon: Receipt,
          accentColor: 'green',
        },
        {
          label: 'Payments',
          href: APP_ROUTES.OWNER_PAYMENTS,
          icon: CreditCard,
          accentColor: 'purple',
        },
        {
          label: 'Subscription',
          href: APP_ROUTES.OWNER_SUBSCRIPTION,
          icon: Sparkles,
          accentColor: 'orange',
        }
      );
    }

    if (hasPermission(PERMISSIONS.ANALYTICS_READ)) {
      items.push({
        label: 'Analytics',
        href: APP_ROUTES.OWNER_ANALYTICS,
        icon: BarChart3,
        accentColor: 'blue',
      });
    }

    if (hasPermission(PERMISSIONS.REVIEWS_READ)) {
      items.push({
        label: 'Guest Reviews',
        href: APP_ROUTES.OWNER_REVIEWS,
        icon: MessageSquareHeart,
        accentColor: 'pink',
      });
    }

    if (hasPermission(PERMISSIONS.WIFI_MANAGE)) {
      items.push({
        label: 'Guest Wi-Fi',
        href: APP_ROUTES.OWNER_WIFI,
        icon: Wifi,
        accentColor: 'green',
      });
    }

    if (hasPermission(PERMISSIONS.NOTIFICATIONS_READ)) {
      items.push({
        label: 'Notifications',
        href: APP_ROUTES.OWNER_NOTIFICATIONS,
        icon: Bell,
        accentColor: 'orange',
      });
    }

    items.push(
      {
        label: 'My Profile',
        href: APP_ROUTES.OWNER_PROFILE,
        icon: UserCircle2,
        accentColor: 'pink',
      },
      {
        label: 'Settings',
        href: APP_ROUTES.OWNER_SETTINGS,
        icon: Settings,
        accentColor: 'purple',
      }
    );

    return items;
  }, [isAuthenticated, hasPermission]);

  const resolvedTitle =
    pageTitle ??
    activeMembership?.restaurantName ??
    'Saffron & Oak Bistro — Preview';

  const resolvedBreadcrumbs: BreadcrumbItem[] =
    breadcrumbs ?? [
      {
        label: activeMembership?.restaurantName ?? 'Owner Suite',
        href: isAuthenticated ? APP_ROUTES.OWNER_DASHBOARD : APP_ROUTES.PREVIEW_DASHBOARD,
      },
      { label: 'Workspace' },
    ];

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8FAFC] text-[#111827] print:h-auto print:overflow-visible">
      <div className="print:hidden flex h-full shrink-0">
        <Sidebar
          items={navItems}
          subtitle={activeMembership?.restaurantName ?? 'Owner Suite'}
          footerCard={
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
                <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
                Multi-Tenant Isolation
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[#64748B]">
                {activeMembership
                  ? `Scoped to ${activeMembership.restaurantName} (${activeMembership.role}).`
                  : 'Phase 1 UI Preview using mock metrics.'}
              </p>
            </div>
          }
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto print:overflow-visible">
        <div className="print:hidden">
          <Header
            leftSlot={<Breadcrumb items={resolvedBreadcrumbs} />}
            rightSlot={
              <div className="hidden items-center gap-2 md:flex">
                <span className="text-xs font-medium text-[#64748B]">{resolvedTitle}</span>
                {healthData?.success ? (
                  <StatusBadge status="connected" label="API Connected" />
                ) : isError ? (
                  <StatusBadge status="pending" label="Offline Mode" />
                ) : null}
              </div>
            }
          />
        </div>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 print:p-0">
          <div className="mx-auto max-w-7xl space-y-6 print:max-w-none">{children}</div>
        </main>
      </div>
    </div>
  );
}
