import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Geist, Geist_Mono } from 'next/font/google';

import { CrmClientsProvider } from '@/lib/crm/use-crm-clients';
import { AuthSessionProvider } from '@/components/session-provider';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'NovaAxis',
  description: 'NovaAxis website',
  icons: {
    icon: '/Favicon.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        <AuthSessionProvider>
          <CrmClientsProvider>
            {children}
          </CrmClientsProvider>
        </AuthSessionProvider>
      </body>
    </html>
  );
}
