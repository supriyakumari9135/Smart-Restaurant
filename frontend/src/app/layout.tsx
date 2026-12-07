import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { AppProviders } from '@/lib/providers';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const viewport: Viewport = {
  themeColor: '#F97316',
};

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://www.restroonly.co.in'
  ),
  title: {
    default: 'Restroonly — Complete Restaurant Management Platform',
    template: '%s | Restroonly',
  },
  description:
    'Manage restaurant operations, QR ordering, digital menus, kitchen workflows, staff, subscriptions and analytics with Restroonly.',
  applicationName: 'Restroonly',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/logo.png',
    shortcut: '/logo.png',
    apple: '/logo.png',
  },
  appleWebApp: {
    capable: true,
    title: 'Restroonly',
    statusBarStyle: 'default',
  },
  openGraph: {
    title: 'Restroonly — Complete Restaurant Management Platform',
    description:
      'One Platform. Complete Restaurant Management. Unify QR ordering, digital menus, kitchen workflows, tables, billing, and analytics.',
    siteName: 'Restroonly',
    type: 'website',
    images: ['/logo.png'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Restroonly — Complete Restaurant Management Platform',
    description:
      'Manage restaurant operations, QR ordering, digital menus, kitchen workflows, staff, subscriptions and analytics with Restroonly.',
    images: ['/logo.png'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={inter.variable}>
      <body className="min-h-screen bg-white font-sans text-[#111827] antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
