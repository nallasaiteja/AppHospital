import type { Metadata, Viewport } from 'next';
import '../hms/index.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#0891b2',
};

export const metadata: Metadata = {
  title: 'Merugu Global - AURA Hospital Management System',
  description:
    'Multi-Tenant Hospital Management SaaS - Clinical EMR, OPD/IPD, Pharmacy, Lab, Billing, PM-JAY, DHIS2 & ABDM v3.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/favicon.svg',
    apple: '/apple-touch-icon.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="overflow-x-hidden">
      <body className="bg-slate-50 text-slate-900 font-sans antialiased min-h-dvh overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}