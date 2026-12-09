'use client';

import dynamic from 'next/dynamic';

const AuraClientHost = dynamic(() => import('@/components/AuraClientHost'), {
  ssr: false,
  loading: () => (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm font-semibold text-slate-500">
      Loading Merugu AURA Hospital Cloud...
    </div>
  ),
});

export default function CatchAllHmsPage() {
  return <AuraClientHost />;
}
