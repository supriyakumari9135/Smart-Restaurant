import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { AppProviders } from '@/lib/providers';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'Smart Restaurant OS — Digital Restaurant Operating Platform',
  description:
    'Multi-tenant SaaS restaurant operating platform unifying QR dining menus, kitchen display systems, table operations, staff workflows, and real-time analytics.',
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
