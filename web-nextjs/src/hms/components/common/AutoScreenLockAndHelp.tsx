import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, Lock, Search, X, ShieldCheck, BookOpen, AlertTriangle, CheckCircle2, KeyRound } from 'lucide-react';
import { supabase } from '../../services/supabase';
import api from '../../services/api';

interface AutoScreenLockAndHelpProps {
  userEmail: string;
  userName: string;
  userRole: string;
  onSignOut: () => void;
}

const HELP_ARTICLES = [
  {
    id: 'reg',
    category: 'Front Desk & Registration',
    title: 'Patient Registration, Existing Patient Update & Duplicate Prevention',
    steps: [
      'Open Patient Management to register new patients or select an existing patient to update extra details (address, emergency contact, Government ID, insurance).',
      'Mobile phone numbers are checked automatically to prevent duplicate registrations.',
      'In OPD & IPD, Quick Walk-In Registration is selected by default for fast intake; switch to Existing Patient if the patient is already registered.',
    ],
  },
  {
    id: 'opd-ipd',
    category: 'Clinical Workflows',
    title: 'OPD Appointments, IPD Admissions, Transfers & 4-Point Discharge',
    steps: [
      'OPD booking displays only upcoming time slots for today and supports future-date scheduling.',
      'IPD admissions allocate available beds atomically and support ward/ICU bed transfers with handover notes.',
      'Discharges require 4-point clearance (Clinical, Nursing, Pharmacy, Billing) separated by role and zero unpaid balance unless overridden by an authorized Admin.',
    ],
  },
  {
    id: 'lab-rad',
    category: 'Diagnostics & Safety',
    title: 'Lab Reference Ranges, Critical Alerts & Radiology Contraindications',
    steps: [
      'Quantitative lab results are automatically checked against normal and critical ranges; critical values generate real-time alerts to ordering physicians.',
      'Released laboratory and radiology reports are locked and non-editable; authorized Pathologists/Radiologists/Doctors can issue versioned Amended reports with a mandatory reason.',
      'Radiology orders automatically screen for pregnancy radiation risk, pacemakers/metallic implants, contrast allergy, and gender mismatch.',
    ],
  },
  {
    id: 'pharmacy',
    category: 'Pharmacy & Medication Safety',
    title: 'High-Alert / LASA Medications, Crash Carts & Pharmacovigilance (ADR)',
    steps: [
      'E-prescriptions automatically check for empty prescriptions, duplicate drugs, pharmacological class allergy cross-reactivity (e.g., Penicillin -> Amoxicillin/Augmentin), and drug-drug interactions.',
      'High-Alert medications require independent dual-pharmacist verification at dispensing.',
      'Use Crash Carts to monitor emergency medications by care location and Medication Errors / ADR to log near-misses, errors, and adverse reactions.',
    ],
  },
  {
    id: 'billing',
    category: 'Billing & Cashier',
    title: 'Billing Desk, 4-Page IPD Final Bill Packet & Cash Denominations',
    steps: [
      'Use Bills & Invoices to generate bills, collect Cash/UPI/Card/Bank payments, and print the 4-page IPD Final Bill & Official Receipt packet.',
      'At shift close in Cashier Shift & Denominations, enter INR note/coin counts (Rs.2000 down to Rs.1) to auto-calculate physical cash and variance.',
    ],
  },
  {
    id: 'security',
    category: 'Security & Troubleshooting',
    title: 'Auto Screen Lock, Account Lockout & Access Control',
    steps: [
      'Workstations automatically lock after the configured inactivity period (default 15 minutes). Re-enter your password to resume.',
      'Accounts automatically lock after repeated failed login attempts (default 5 attempts / 30 minutes). Contact your Hospital Admin to unlock immediately.',
      'If a screen shows 403 Access Restricted, your role does not have permission for that module under Hospital RBAC least-privilege policy.',
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: 'Why is a released lab or radiology report locked?',
    a: 'Per NABH AAC.3g and AAC.4h standards, finalized reports cannot be overwritten. An authorized Doctor, Pathologist, or Radiologist must submit a formal Amended report with a reason, which creates a new version (v2+) while preserving the original.',
  },
  {
    q: 'Why was my login blocked after several wrong passwords?',
    a: 'Per NABH DOM.4c security policy, accounts lock automatically after the configured threshold of failed attempts. Wait for the lockout timer to expire or ask your Hospital Admin to reset/unlock your account.',
  },
  {
    q: 'How do I unlock the workstation after Auto Screen Lock activates?',
    a: 'Enter your staff account password on the lock overlay and click Unlock Workstation, or click Sign Out to switch users.',
  },
  {
    q: 'Why did a prescription or radiology order show a red safety alert?',
    a: 'The Clinical Decision Support engine detected an allergy cross-reactivity, drug-drug interaction, duplicate drug, or imaging contraindication (e.g., pregnancy/pacemaker). Resolve the conflict or document a clinical override reason if medically justified.',
  },
];

export const AutoScreenLockAndHelp: React.FC<AutoScreenLockAndHelpProps> = ({
  userEmail,
  userName,
  userRole,
  onSignOut,
}) => {
  const [showHelp, setShowHelp] = useState(false);
  const [helpTab, setHelpTab] = useState<'guides' | 'faq' | 'troubleshoot'>('guides');
  const [helpQuery, setHelpQuery] = useState('');

  // Auto Screen Lock (NABH DOM.4b)
  const [lockEnabled, setLockEnabled] = useState(true);
  const [lockMinutes, setLockMinutes] = useState(15);
  const [isLocked, setIsLocked] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let mounted = true;
    api
      .get('/core/security-policy/')
      .then((res) => {
        if (!mounted || !res?.data) return;
        if (typeof res.data.auto_screen_lock_enabled === 'boolean') {
          setLockEnabled(res.data.auto_screen_lock_enabled);
        }
        if (typeof res.data.auto_screen_lock_minutes === 'number' && res.data.auto_screen_lock_minutes >= 1) {
          setLockMinutes(res.data.auto_screen_lock_minutes);
        }
      })
      .catch(() => {
        // Keep safe defaults (enabled, 15 mins)
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!lockEnabled || isLocked) return;

    const resetTimer = () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        setIsLocked(true);
        setUnlockPassword('');
        setUnlockError(null);
      }, Math.max(1, lockMinutes) * 60 * 1000);
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [lockEnabled, lockMinutes, isLocked]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockPassword.trim()) {
      setUnlockError('Please enter your password to unlock.');
      return;
    }
    setUnlocking(true);
    setUnlockError(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: userEmail,
        password: unlockPassword,
      });
      if (error) {
        setUnlockError('Incorrect password. Please try again.');
        setUnlocking(false);
        return;
      }
      setIsLocked(false);
      setUnlockPassword('');
    } catch {
      setUnlockError('Unable to verify password. Please try again.');
    } finally {
      setUnlocking(false);
    }
  };

  const q = helpQuery.trim().toLowerCase();
  const filteredArticles = HELP_ARTICLES.filter(
    (a) =>
      !q ||
      a.title.toLowerCase().includes(q) ||
      a.category.toLowerCase().includes(q) ||
      a.steps.some((s) => s.toLowerCase().includes(q))
  );
  const filteredFaqs = FAQ_ITEMS.filter(
    (f) => !q || f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q)
  );

  return (
    <>
      {/* Header Buttons: Help Center + Quick Lock */}
      <button
        type="button"
        onClick={() => setShowHelp(true)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-cyan-50 text-slate-600 hover:text-cyan-700 border border-slate-200 text-xs font-medium transition"
        title="Help Center, User Guides & FAQs"
      >
        <HelpCircle className="w-3.5 h-3.5" />
        <span className="hidden md:inline">Help</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setIsLocked(true);
          setUnlockPassword('');
          setUnlockError(null);
        }}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-amber-50 text-slate-600 hover:text-amber-700 border border-slate-200 text-xs font-medium transition"
        title={`Lock Workstation (Auto-locks after ${lockMinutes} min inactivity)`}
      >
        <Lock className="w-3.5 h-3.5" />
        <span className="hidden xl:inline">Lock</span>
      </button>

      {/* Help Center Modal (NABH DOM.1b) */}
      {showHelp && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-100 text-cyan-700 flex items-center justify-center">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Merugu HMS Help Center & User Guide</h2>
                  <p className="text-xs text-slate-500">Documentation, clinical safety workflows, FAQs & troubleshooting</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-5 pt-4 pb-2 space-y-3 border-b border-slate-100">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={helpQuery}
                  onChange={(e) => setHelpQuery(e.target.value)}
                  placeholder="Search guides, FAQs, billing, lab, radiology, security..."
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
                />
              </div>
              <div className="flex gap-2">
                {(['guides', 'faq', 'troubleshoot'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setHelpTab(tab)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      helpTab === tab
                        ? 'bg-cyan-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab === 'guides' ? 'Module Guides' : tab === 'faq' ? 'FAQs' : 'Troubleshooting'}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {helpTab === 'guides' && (
                filteredArticles.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-8">No guides matched &ldquo;{helpQuery}&rdquo;.</p>
                ) : (
                  filteredArticles.map((art) => (
                    <div key={art.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-700 bg-cyan-50 border border-cyan-200 px-2 py-0.5 rounded-full">
                        {art.category}
                      </span>
                      <h3 className="text-sm font-bold text-slate-900 mt-2 mb-2">{art.title}</h3>
                      <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                        {art.steps.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  ))
                )
              )}

              {helpTab === 'faq' && (
                filteredFaqs.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-8">No FAQs matched &ldquo;{helpQuery}&rdquo;.</p>
                ) : (
                  filteredFaqs.map((item, idx) => (
                    <div key={idx} className="p-4 rounded-xl border border-slate-200 bg-white">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-cyan-600 shrink-0" />
                        {item.q}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{item.a}</p>
                    </div>
                  ))
                )
              )}

              {helpTab === 'troubleshoot' && (
                <div className="space-y-3 text-xs text-slate-700">
                  <div className="p-4 rounded-xl border border-amber-200 bg-amber-50">
                    <h4 className="font-bold text-amber-900 flex items-center gap-1.5 mb-1">
                      <AlertTriangle className="w-4 h-4" /> Form Validation or Missing Required Field
                    </h4>
                    <p>Check highlighted red fields and ensure phone numbers are 10 digits, dates are valid, and a patient or doctor is selected.</p>
                  </div>
                  <div className="p-4 rounded-xl border border-rose-200 bg-rose-50">
                    <h4 className="font-bold text-rose-900 flex items-center gap-1.5 mb-1">
                      <ShieldCheck className="w-4 h-4" /> 403 Access Restricted / Account Locked
                    </h4>
                    <p>Your account role controls which clinical and administrative APIs you can view. If locked after failed logins, wait for the lockout window ({lockMinutes}–30 mins) or contact your Hospital Administrator.</p>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                    <h4 className="font-bold text-slate-900 mb-1">IT Support & Escalation</h4>
                    <p>Active Role: <span className="font-semibold">{userRole}</span> | Auto Screen Lock: <span className="font-semibold">{lockEnabled ? `${lockMinutes} min` : 'Disabled'}</span></p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Auto Screen Lock Overlay (NABH DOM.4b) */}
      {isLocked && (
        <div className="fixed inset-0 z-[200] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-6">
            <div className="flex flex-col items-center text-center mb-5">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mb-3">
                <KeyRound className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-bold text-slate-900">Workstation Locked</h2>
              <p className="text-xs text-slate-500 mt-1">
                Session locked for patient data protection. Re-enter your password to continue.
              </p>
              <div className="mt-3 px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-medium text-slate-700">
                {userName} ({userEmail})
              </div>
            </div>

            <form onSubmit={handleUnlock} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Account Password</label>
                <input
                  type="password"
                  autoFocus
                  value={unlockPassword}
                  onChange={(e) => setUnlockPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
                />
              </div>
              {unlockError && (
                <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {unlockError}
                </p>
              )}
              <button
                type="submit"
                disabled={unlocking}
                className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-sm font-semibold transition disabled:opacity-60"
              >
                {unlocking ? 'Verifying...' : 'Unlock Workstation'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsLocked(false);
                  onSignOut();
                }}
                className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
              >
                Sign Out & Switch User
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
