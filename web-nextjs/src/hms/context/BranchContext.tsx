import React, { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';
import { Branch } from '../types';
import { useAuth } from './AuthContext';

interface BranchContextType {
  branches: Branch[];
  currentBranch: Branch | null;
  switchBranch: (branchId: string) => void;
  loading: boolean;
}

const BranchContext = createContext<BranchContextType | undefined>(undefined);

export const BranchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, staffProfile, role, activeHospital } = useAuth();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [currentBranch, setCurrentBranch] = useState<Branch | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Immediately clear stale branches from a previous user/hospital so child pages
    // never fire API requests with another hospital's branch_id during login transitions.
    let cancelled = false;
    setLoading(true);
    setBranches([]);
    setCurrentBranch(null);

    if (!user) {
      setLoading(false);
      return;
    }

    api.get<Branch[]>('/core/branches/')
      .then((res) => {
        if (cancelled) return;
        const branchList = res.data;
        setBranches(branchList);

        // Select initial branch:
        // 1. If staff profile has assigned branch, prefer that
        // 2. Otherwise default to is_main_branch = True
        // 3. Otherwise first branch
        const assignedId = staffProfile?.branch_id || staffProfile?.branch;
        if (assignedId) {
          const match = branchList.find((b) => b.id === assignedId);
          if (match) {
            setCurrentBranch(match);
            return;
          }
        }

        const main = branchList.find((b) => b.is_main_branch);
        setCurrentBranch(main || branchList[0] || null);
      })
      .catch((err) => {
        if (cancelled) return;
        console.warn('Could not load branches from API:', err);
        setBranches([]);
        setCurrentBranch(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, staffProfile?.id, activeHospital?.id]);

  // Never expose a branch belonging to a different hospital than activeHospital
  const safeCurrentBranch =
    currentBranch &&
    activeHospital?.id &&
    (currentBranch as any).hospital &&
    String((currentBranch as any).hospital) !== String(activeHospital.id)
      ? null
      : currentBranch;

  const switchBranch = (branchId: string) => {
    // Only ORG-scoped roles (SUPER_ADMIN, HOSPITAL_ADMIN, INVESTMENT_MANAGER) can switch across branches
    if (role && !['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'INVESTMENT_MANAGER'].includes(role)) {
      const assignedId = staffProfile?.branch_id || staffProfile?.branch;
      if (assignedId && branchId !== assignedId) {
        return;
      }
    }
    const selected = branches.find((b) => b.id === branchId);
    if (selected) {
      setCurrentBranch(selected);
    }
  };

  return (
    <BranchContext.Provider
      value={{
        branches,
        currentBranch: safeCurrentBranch,
        switchBranch,
        loading,
      }}
    >
      {children}
    </BranchContext.Provider>
  );
};

export const useBranch = (): BranchContextType => {
  const context = useContext(BranchContext);
  if (!context) {
    throw new Error('useBranch must be used within a BranchProvider');
  }
  return context;
};
