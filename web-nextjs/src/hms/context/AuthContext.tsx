import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../services/supabase';
import { nativePreferences } from '../services/nativeBridge';
import {
  authService,
  CurrentUserResponse,
  HospitalMembershipSummary,
  ActiveHospitalSummary,
} from '../services/api';
import { UserProfile, StaffProfile, PatientProfile, UserRole } from '../types';

import i18n from '../i18n/i18n';

interface AuthContextType {
  user: any | null;
  userProfile: UserProfile | null;
  staffProfile: StaffProfile | null;
  patientProfile: PatientProfile | null;
  role: UserRole | null;
  isPlatformSuperAdmin: boolean;
  memberships: HospitalMembershipSummary[];
  activeHospital: ActiveHospitalSummary | null;
  requiresHospitalSelection: boolean;
  permissions: string[];
  allowedModules: string[];
  hasCustomModules: boolean;
  loading: boolean;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<CurrentUserResponse | null>;
  switchHospital: (hospitalId: string) => Promise<boolean>;
  updateUserLanguage: (newLang: string) => Promise<void>;
  updateDutyStatus: (onDuty?: boolean) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<any | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [staffProfile, setStaffProfile] = useState<StaffProfile | null>(null);
  const [patientProfile, setPatientProfile] = useState<PatientProfile | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [isPlatformSuperAdmin, setIsPlatformSuperAdmin] = useState<boolean>(false);
  const [memberships, setMemberships] = useState<HospitalMembershipSummary[]>([]);
  const [activeHospital, setActiveHospital] = useState<ActiveHospitalSummary | null>(null);
  const [requiresHospitalSelection, setRequiresHospitalSelection] = useState<boolean>(false);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [allowedModules, setAllowedModules] = useState<string[]>([]);
  const [hasCustomModules, setHasCustomModules] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const isLoggingOutRef = useRef(false);

  const fetchProfile = async (): Promise<CurrentUserResponse | null> => {
    try {
      const data = await authService.getCurrentUser();
      if (data.is_initialized && data.user) {
        setUserProfile(data.user);
        setRole(data.role as UserRole);
        setIsPlatformSuperAdmin(Boolean(data.is_platform_super_admin));
        setMemberships(data.memberships || []);
        setActiveHospital(data.active_hospital || null);
        setRequiresHospitalSelection(Boolean(data.requires_hospital_selection));
        setPermissions(data.permissions || []);
        setAllowedModules(data.allowed_modules || Object.keys(data.module_permissions || {}));
        setHasCustomModules(Boolean(data.has_custom_modules));
        setStaffProfile(data.staff_profile || null);
        setPatientProfile(data.patient_profile || null);

        if (data.active_hospital?.id && !data.requires_hospital_selection) {
          try {
            localStorage.setItem('hms_active_hospital_id', data.active_hospital.id);
          } catch {}
        }

        // Restore individual user's saved language preference if none chosen yet in session
        const sessionLang = localStorage.getItem('hms_language_preference');
        const userLang = data.user.preferred_language || sessionLang || 'en';
        if (i18n.language !== userLang) {
          await i18n.changeLanguage(userLang);
        }
        try {
          localStorage.setItem('hms_language_preference', userLang);
        } catch (e) {
          // Ignore
        }
      }
      return data;
    } catch (err) {
      console.warn('Unable to retrieve user profile from backend:', err);
      return null;
    }
  };

  const updateUserLanguage = async (newLang: string) => {
    await i18n.changeLanguage(newLang);
    try {
      localStorage.setItem('hms_language_preference', newLang);
    } catch (e) {}

    if (userProfile) {
      setUserProfile((prev) => (prev ? { ...prev, preferred_language: newLang } : null));
      try {
        await authService.updatePreferences({ preferred_language: newLang });
      } catch (err) {
        console.warn('Failed to persist language preference to backend:', err);
      }
    }
  };

  useEffect(() => {
    // Check initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchProfile().finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        // Avoid redundant /auth/me/ refetch on background tab-focus token refreshes if profile is already loaded
        if (event === 'TOKEN_REFRESHED' && userProfile?.supabase_user_id === session.user.id) {
          setLoading(false);
          return;
        }
        await fetchProfile();
      } else {
        setUserProfile(null);
        setStaffProfile(null);
        setPatientProfile(null);
        setRole(null);
        setPermissions([]);
        setAllowedModules([]);
        setHasCustomModules(false);
      }
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const logout = async () => {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;
    try {
      // 1. Terminate session server-side so old JWTs cannot be reused on shared workstations
      await authService.logoutSession();
      // 2. Revoke Supabase session globally
      await supabase.auth.signOut({ scope: 'global' }).catch(() => supabase.auth.signOut());
      await nativePreferences.clearSensitiveSession();
      try {
        localStorage.removeItem('hms_active_hospital_id');
      } catch {}
      setUser(null);
      setUserProfile(null);
      setStaffProfile(null);
      setPatientProfile(null);
      setRole(null);
      setIsPlatformSuperAdmin(false);
      setMemberships([]);
      setActiveHospital(null);
      setRequiresHospitalSelection(false);
      setPermissions([]);
      setAllowedModules([]);
      setHasCustomModules(false);
    } finally {
      isLoggingOutRef.current = false;
    }
  };

  // Automatic 30-minute inactivity sign-out safeguard for shared hospital workstations
  useEffect(() => {
    if (!user) return;
    const IDLE_LIMIT_MS = 30 * 60 * 1000;
    let timer = window.setTimeout(() => {
      logout();
    }, IDLE_LIMIT_MS);

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        logout();
      }, IDLE_LIMIT_MS);
    };

    const events: (keyof WindowEventMap)[] = ['mousemove', 'keydown', 'click', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [user]);

  const switchHospital = async (hospitalId: string): Promise<boolean> => {
    try {
      await authService.switchHospital(hospitalId);
      localStorage.setItem('hms_active_hospital_id', hospitalId);
      await fetchProfile();
      window.dispatchEvent(new CustomEvent('hms_hospital_switched', { detail: { hospitalId } }));
      return true;
    } catch (err) {
      console.error('Failed to switch hospital:', err);
      return false;
    }
  };

  const refreshProfile = async () => {
    return await fetchProfile();
  };

  const updateDutyStatus = async (onDuty?: boolean): Promise<boolean> => {
    try {
      const res = await authService.toggleDutyStatus(onDuty);
      if (res && res.staff_profile) {
        setStaffProfile(res.staff_profile);
        window.dispatchEvent(new CustomEvent('hms_staff_duty_changed', { detail: res }));
        return res.is_on_duty;
      }
      return false;
    } catch (err) {
      console.error('Failed to update duty status:', err);
      throw err;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        staffProfile,
        patientProfile,
        role,
        isPlatformSuperAdmin,
        memberships,
        activeHospital,
        requiresHospitalSelection,
        permissions,
        allowedModules,
        hasCustomModules,
        loading,
        logout,
        refreshProfile,
        switchHospital,
        updateUserLanguage,
        updateDutyStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
