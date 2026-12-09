'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  CalendarClock,
  Stethoscope,
  BedDouble,
  FlaskConical,
  ScanLine,
  Pill,
  ShoppingBag,
  ReceiptIndianRupee,
  Landmark,
  BarChart3,
  Briefcase,
  Wrench,
  Globe2,
  Tv,
  Languages,
  Crown,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  Eye,
} from 'lucide-react';
import { canRoleAccess, ROLE_MATRIX, type StaffRole } from '@/config/rbac';

const NAV_GROUPS = [
  {
    title: 'Command Center',
    items: [
      { href: '/dashboard', label: 'Control Center', icon: LayoutDashboard },
      { href: '/platform-admin', label: 'Platform Super Admin', icon: Crown },
      { href: '/analytics/opd', label: 'OPD Census & Revenue', icon: BarChart3 },
    ],
  },
  {
    title: 'Clinical Care',
    items: [
      { href: '/clinical/patients', label: 'Patients & MRN', icon: Users },
      { href: '/clinical/opd', label: 'OPD & Token Queue', icon: CalendarClock },
      { href: '/clinical/emr', label: 'Doctor & Nurse EMR', icon: Stethoscope },
      { href: '/clinical/ipd', label: 'IPD Wards, Beds & OT', icon: BedDouble },
      { href: '/lounge-tv', label: 'OPD Lounge TV', icon: Tv },
      { href: '/voice-translation', label: 'Voice Translation', icon: Languages },
    ],
  },
  {
    title: 'Diagnostics & Pharmacy',
    items: [
      { href: '/diagnostics/lab', label: 'Laboratory & Pathology', icon: FlaskConical },
      { href: '/diagnostics/radiology', label: 'Radiology & Imaging', icon: ScanLine },
      { href: '/pharmacy', label: 'Pharmacy & Batches', icon: Pill },
      { href: '/inventory', label: 'Inventory & GRN', icon: ShoppingBag },
    ],
  },
  {
    title: 'Finance, HR & Compliance',
    items: [
      { href: '/finance/billing', label: 'Billing & PM-JAY ₹5L', icon: ReceiptIndianRupee },
      { href: '/finance/ledger', label: 'General Ledger & P&L', icon: Landmark },
      { href: '/hr', label: 'HR & Payroll', icon: Briefcase },
      { href: '/operations/assets', label: 'Biomedical Assets', icon: Wrench },
      { href: '/abdm', label: 'ABHA, ABDM & DHIS2', icon: Globe2 },
    ],
  },
];

export function WorkspaceShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeRole, setActiveRole] = useState<StaffRole>('SUPER_ADMIN');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isOnDuty, setIsOnDuty] = useState(true);

  useEffect(() => {
    const raw = sessionStorage.getItem('merugu_auth');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed.activeRole && ROLE_MATRIX[parsed.activeRole as StaffRole]) {
          setActiveRole(parsed.activeRole as StaffRole);
          setIsAuthenticated(true);
          return;
        }
      } catch {
        // ignore
      }
    }
    const previewRole = sessionStorage.getItem('merugu_preview_role') as StaffRole | null;
    if (previewRole && ROLE_MATRIX[previewRole]) {
      setActiveRole(previewRole);
    }
  }, []);

  const roleMeta = ROLE_MATRIX[activeRole] || ROLE_MATRIX.SUPER_ADMIN;

  const filteredGroups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => canRoleAccess(activeRole, i.href)),
  })).filter((g) => g.items.length > 0);

  const navContent = (
    <div className="flex flex-col h-full">
      <div className="px-4 py-4 border-b border-slate-200 flex items-center justify-between">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-600 to-blue-700 text-white flex items-center justify-center font-black">
            M
          </div>
          <div>
            <div className="text-sm font-extrabold text-slate-900 leading-none">Merugu AURA</div>
            <div className="text-[10px] font-semibold text-cyan-700 mt-0.5">
              {roleMeta.label} &bull; {roleMeta.scope}
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Role Preview Selector when browsing without a live JWT */}
      {!isAuthenticated && (
        <div className="px-3 pt-3 pb-2 border-b border-slate-100 bg-slate-50">
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
            Preview Role Menu (22 Roles)
          </label>
          <select
            value={activeRole}
            onChange={(e) => {
              const r = e.target.value as StaffRole;
              setActiveRole(r);
              sessionStorage.setItem('merugu_preview_role', r);
            }}
            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800"
          >
            {(Object.keys(ROLE_MATRIX) as StaffRole[])
              .filter((r) => r !== 'PATIENT')
              .map((r) => (
                <option key={r} value={r}>
                  {ROLE_MATRIX[r].label} ({ROLE_MATRIX[r].scope})
                </option>
              ))}
          </select>
        </div>
      )}

      <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
        {filteredGroups.map((group) => (
          <div key={group.title}>
            <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {group.title}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                      active
                        ? 'bg-cyan-50 text-cyan-800 border border-cyan-200'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-slate-200 space-y-2">
        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
          <span className="font-semibold text-slate-600">Clinical Shift</span>
          <button
            type="button"
            onClick={() => setIsOnDuty((v) => !v)}
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
              isOnDuty
                ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                : 'bg-amber-50 text-amber-800 border-amber-300'
            }`}
          >
            {isOnDuty ? '● On Duty' : '● Off Duty'}
          </button>
        </div>
        <Link
          href="/patient/login"
          className="block text-center w-full py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold"
        >
          Patient Portal
        </Link>
        <Link
          href="/staff/login"
          onClick={() => sessionStorage.removeItem('merugu_auth')}
          className="flex items-center justify-center gap-2 w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <aside className="hidden lg:block w-64 bg-white border-r border-slate-200 shrink-0 sticky top-0 h-screen">
        {navContent}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setDrawerOpen(false)} />
          <div className="relative w-72 max-w-[82vw] bg-white h-full shadow-2xl z-10">{navContent}</div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">{title}</h1>
              {subtitle && <p className="text-[11px] text-slate-500 truncate">{subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {roleMeta.readOnly && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                <Eye className="w-3.5 h-3.5" /> Read-Only
              </span>
            )}
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              {roleMeta.label}
            </span>
          </div>
        </header>

        <main className="p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
