import React, { useState } from 'react';
import {
  Building2,
  UserCheck,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useBranch } from '../../context/BranchContext';
import { authService } from '../../services/api';
import { parseApiError } from '../../utils/errorHandler';

interface HospitalAccountSecurityCardProps {
  variant?: 'light' | 'dark';
}

export const HospitalAccountSecurityCard: React.FC<HospitalAccountSecurityCardProps> = ({
  variant = 'light',
}) => {
  const { activeHospital, userProfile, staffProfile, role, memberships } = useAuth();
  const { branches, currentBranch } = useBranch();

  const mainBranch =
    branches.find((b) => b.is_main_branch) || currentBranch || branches[0] || null;
  const activeMembership = memberships.find((m) => m.hospital_id === activeHospital?.id) || memberships[0];

  const roleDisplay =
    activeMembership?.role_display ||
    (role === 'HOSPITAL_ADMIN'
      ? 'Hospital Admin'
      : role === 'SUPER_ADMIN'
      ? 'Super Admin'
      : role?.replace(/_/g, ' ') || 'Staff');

  const adminName =
    userProfile?.full_name ||
    `${userProfile?.first_name || ''} ${userProfile?.last_name || ''}`.trim() ||
    'Administrator';

  const employeeId =
    staffProfile?.employee_id || activeMembership?.employee_id || 'N/A';

  // Change Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);

    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirm password do not match.');
      return;
    }

    setSavingPw(true);
    try {
      const res = await authService.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setPwSuccess(res.message || 'Password changed successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPwError(err?.response?.data?.error || parseApiError(err).message);
    } finally {
      setSavingPw(false);
    }
  };

  const isDark = variant === 'dark';
  const cardCls = isDark
    ? 'rounded-2xl bg-slate-900 border border-slate-800 p-5 shadow-sm'
    : 'rounded-2xl bg-white border border-slate-200 p-5 shadow-xs';
  const labelCls = isDark ? 'text-[11px] text-slate-400 font-medium' : 'text-[11px] text-slate-500 font-medium';
  const valCls = isDark ? 'text-xs sm:text-sm font-bold text-white' : 'text-xs sm:text-sm font-bold text-slate-900';
  const inputCls = isDark
    ? 'w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-cyan-500'
    : 'w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-cyan-600';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Hospital & Admin Account Details */}
      <div className={`${cardCls} space-y-4`}>
        <div className="flex items-center justify-between gap-3 border-b border-slate-200/20 pb-3">
          <div className="flex items-center gap-3">
            {activeHospital?.logo_url ? (
              <img
                src={activeHospital.logo_url}
                alt={activeHospital.name}
                className="w-11 h-11 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-600 shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
            )}
            <div>
              <h2 className={`text-base font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Hospital &amp; Admin Account Profile
              </h2>
              <p className="text-[11px] text-slate-500">
                Verified tenant identity and logged-in administrator details
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 text-[10px] font-bold shrink-0">
            <ShieldCheck className="w-3 h-3" /> Active
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className={labelCls}>Hospital Name</div>
            <div className={valCls}>{activeHospital?.name || 'N/A'}</div>
          </div>
          <div>
            <div className={labelCls}>Hospital Code</div>
            <div className={`${valCls} font-mono text-cyan-600`}>{activeHospital?.code || 'N/A'}</div>
          </div>
          <div className="sm:col-span-2">
            <div className={labelCls}>Main Branch</div>
            <div className={valCls}>
              {mainBranch ? `${mainBranch.name} (${mainBranch.code})` : 'N/A'}
            </div>
          </div>
          <div>
            <div className={labelCls}>Admin Name</div>
            <div className={`${valCls} flex items-center gap-1.5`}>
              <UserCheck className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
              <span>{adminName}</span>
            </div>
          </div>
          <div>
            <div className={labelCls}>Role</div>
            <div className={valCls}>
              {roleDisplay} {role ? `(${role})` : ''}
            </div>
          </div>
          <div>
            <div className={labelCls}>Employee ID</div>
            <div className={`${valCls} font-mono`}>{employeeId}</div>
          </div>
          <div>
            <div className={labelCls}>Login Email</div>
            <div className={`${valCls} font-mono break-all`}>{userProfile?.email || 'N/A'}</div>
          </div>
        </div>
      </div>

      {/* Change Password Card */}
      <div className={`${cardCls} space-y-4`}>
        <div className="flex items-center justify-between border-b border-slate-200/20 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className={`text-base font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Change Password
              </h2>
              <p className="text-[11px] text-slate-500">
                Update your login password securely (synced immediately with Auth)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowPasswords(!showPasswords)}
            className="text-xs text-slate-400 hover:text-cyan-600 inline-flex items-center gap-1 font-medium"
          >
            {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showPasswords ? 'Hide' : 'Show'}</span>
          </button>
        </div>

        {pwError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 text-xs flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{pwError}</span>
          </div>
        )}

        {pwSuccess && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 text-xs flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{pwSuccess}</span>
          </div>
        )}

        <form onSubmit={handleChangePassword} className="space-y-3">
          <div>
            <label className={`block text-xs font-semibold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              Current Password *
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={`block text-xs font-semibold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                New Password *
              </label>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 characters"
                className={inputCls}
              />
            </div>
            <div>
              <label className={`block text-xs font-semibold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                Confirm New Password *
              </label>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className={inputCls}
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={savingPw}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold shadow-sm transition disabled:opacity-50"
            >
              {savingPw ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
              <span>{savingPw ? 'Updating Password...' : 'Update Password'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
