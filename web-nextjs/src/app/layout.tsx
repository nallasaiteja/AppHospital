import type { Metadata } from 'next';
import '../hms/index.css';

export const metadata: Metadata = {
  title: 'Merugu Global — AURA Hospital Management System',
  description:
    'Multi-Tenant Hospital Management SaaS — Clinical EMR, OPD/IPD, Pharmacy, Lab, Billing, PM-JAY, DHIS2 & ABDM v3.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900 font-sans antialiased min-h-screen">
        {children}
      </body>
    </html>
  );
}
