import React from 'react';

export const LiveEcgStrip: React.FC<{ accent?: 'cyan' | 'teal' }> = ({ accent = 'cyan' }) => {
  const color = accent === 'teal' ? '#0d9488' : '#0891b2';
  return (
    <div className="w-full h-9 sm:h-10 flex items-center justify-center my-1.5 sm:my-2 overflow-hidden" aria-hidden="true">
      <svg
        className="w-full h-full"
        viewBox="0 0 420 44"
        preserveAspectRatio="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="merugu-strip-ecg" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={color} stopOpacity="0.08" />
            <stop offset="22%" stopColor={color} stopOpacity="0.95" />
            <stop offset="50%" stopColor="#2563eb" stopOpacity="1" />
            <stop offset="78%" stopColor={color} stopOpacity="0.95" />
            <stop offset="100%" stopColor={color} stopOpacity="0.08" />
          </linearGradient>
        </defs>
        <path
          className="merugu-ecg-wave-fast"
          d="M0,24 L78,24 L92,24 L100,11 L108,37 L117,5 L126,31 L134,24 L245,24 L259,24 L267,11 L275,37 L284,5 L293,31 L301,24 L420,24"
          fill="none"
          stroke="url(#merugu-strip-ecg)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};