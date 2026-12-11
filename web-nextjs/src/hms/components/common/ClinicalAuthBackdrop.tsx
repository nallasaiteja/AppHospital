import React from 'react';

export const ClinicalAuthBackdrop: React.FC<{ variant?: 'staff' | 'patient' }> = ({
  variant = 'staff',
}) => {
  const pulseColor = variant === 'patient' ? '#0d9488' : '#0891b2';
  const gridColor = variant === 'patient' ? '#14b8a6' : '#0284c7';

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
      {/* Porcelain-white to icy-cyan studio gradient (1A) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            variant === 'patient'
              ? 'linear-gradient(135deg, #ffffff 0%, #f0fdfa 48%, #ecfeff 100%)'
              : 'linear-gradient(135deg, #ffffff 0%, #ecfeff 48%, #eff6ff 100%)',
        }}
      />

      {/* Precision MedTech Hexagon Lattice + Medical Cross Coordinates (1C) with soft center fade */}
      <svg
        className="absolute inset-0 w-full h-full opacity-[0.16]"
        xmlns="http://www.w3.org/2000/svg"
        style={{
          maskImage: 'radial-gradient(ellipse 75% 75% at 50% 50%, transparent 18%, black 85%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 75% 75% at 50% 50%, transparent 18%, black 85%)',
        }}
      >
        <defs>
          <pattern
            id="merugu-medtech-hex"
            width="64"
            height="56"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M16 2 L48 2 L62 28 L48 54 L16 54 L2 28 Z"
              fill="none"
              stroke={gridColor}
              strokeWidth="0.9"
            />
            <path
              d="M32 23 v10 M27 28 h10"
              stroke={pulseColor}
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#merugu-medtech-hex)" />
      </svg>

      {/* Two Soft 3D Frosted Glass Orbs in Opposite Corners (1A) */}
      <div
        className="absolute -top-24 -left-20 w-72 h-72 sm:w-96 sm:h-96 rounded-full blur-2xl opacity-50"
        style={{
          background:
            'radial-gradient(circle at 35% 35%, rgba(34,211,238,0.42), rgba(14,165,233,0.08) 68%, transparent)',
        }}
      />
      <div
        className="absolute -bottom-28 -right-20 w-80 h-80 sm:w-[28rem] sm:h-[28rem] rounded-full blur-2xl opacity-50"
        style={{
          background:
            'radial-gradient(circle at 60% 60%, rgba(59,130,246,0.34), rgba(6,182,212,0.10) 68%, transparent)',
        }}
      />
      {/* Subtle crisp glass ring accents */}
      <div className="absolute top-6 left-4 sm:top-12 sm:left-10 w-20 h-20 sm:w-36 sm:h-36 rounded-full border border-cyan-300/45 bg-white/25 backdrop-blur-xs shadow-inner" />
      <div className="absolute bottom-6 right-4 sm:bottom-12 sm:right-12 w-24 h-24 sm:w-44 sm:h-44 rounded-full border border-blue-300/40 bg-white/25 backdrop-blur-xs shadow-inner" />

      {/* Glowing Animated Clinical ECG Heartbeat Wave (1A) */}
      <svg
        className="absolute inset-x-0 top-[14%] sm:top-1/2 sm:-translate-y-1/2 w-full h-24 sm:h-36 opacity-45 sm:opacity-35"
        viewBox="0 0 1200 120"
        preserveAspectRatio="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="ecg-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={pulseColor} stopOpacity="0.1" />
            <stop offset="25%" stopColor={pulseColor} stopOpacity="0.85" />
            <stop offset="50%" stopColor="#2563eb" stopOpacity="0.45" />
            <stop offset="75%" stopColor={pulseColor} stopOpacity="0.85" />
            <stop offset="100%" stopColor={pulseColor} stopOpacity="0.1" />
          </linearGradient>
        </defs>
        <path
          className="merugu-ecg-wave"
          d="M0,60 L210,60 L235,60 L250,26 L266,94 L284,12 L302,78 L318,60 L580,60 L605,60 L620,28 L636,92 L654,14 L672,76 L688,60 L930,60 L955,60 L970,26 L986,94 L1004,12 L1022,78 L1038,60 L1200,60"
          fill="none"
          stroke="url(#ecg-grad)"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};