import React from 'react';
import { motion } from 'framer-motion';

interface QuantraLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'icon' | 'full' | 'horizontal';
  animated?: boolean;
  className?: string;
}

export const QuantraLogo: React.FC<QuantraLogoProps> = ({
  size = 'md',
  variant = 'horizontal',
  animated = true,
  className = '',
}) => {
  // Dimensions
  const dim = {
    sm: { icon: 26, text: 'text-sm sm:text-base', sub: 'text-[9px]' },
    md: { icon: 32, text: 'text-base sm:text-xl', sub: 'text-[11px]' },
    lg: { icon: 44, text: 'text-xl sm:text-2xl', sub: 'text-xs' },
    xl: { icon: 60, text: 'text-2xl sm:text-3xl', sub: 'text-sm' },
  }[size];

  const IconSvg = (
    <div
      className={`relative flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: dim.icon, height: dim.icon }}
    >
      <img
        src="/quantra-logo.png"
        alt="Quantra Logo"
        className="w-full h-full object-cover rounded-xl shadow-sm border border-[#c98a40]/30"
      />

      {/* Optional Pulsing Telemetry Dot */}
      {animated && (
        <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
        </span>
      )}
    </div>
  );

  if (variant === 'icon') {
    return animated ? (
      <motion.div
        whileHover={{ scale: 1.05, rotate: 2 }}
        whileTap={{ scale: 0.95 }}
        className="inline-flex cursor-pointer"
      >
        {IconSvg}
      </motion.div>
    ) : (
      IconSvg
    );
  }

  return (
    <div className={`flex items-center gap-2.5 sm:gap-3 shrink-0 ${className}`}>
      {animated ? (
        <motion.div
          whileHover={{ scale: 1.06, rotate: 1.5 }}
          whileTap={{ scale: 0.96 }}
          className="cursor-pointer"
        >
          {IconSvg}
        </motion.div>
      ) : (
        IconSvg
      )}

      <div className="flex flex-col">
        <div className="flex items-center gap-1.5 leading-none">
          <span className={`font-heading font-extrabold tracking-tight text-[#0f172a] ${dim.text}`}>
            QUANTRA
          </span>
          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
            PRO
          </span>
        </div>
        <span className={`hidden sm:block font-semibold text-slate-500 tracking-tight mt-0.5 ${dim.sub}`}>
          Quantra Life OS
        </span>
      </div>
    </div>
  );
};
