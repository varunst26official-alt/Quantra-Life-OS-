import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, Sparkles, CheckCircle2 } from 'lucide-react';

interface AppLaunchSplashProps {
  mode: 'opening' | 'signing-in';
  userName?: string;
  onComplete?: () => void;
}

const SIGNIN_STEPS = [
  'Unlocking Encrypted Local Vault',
  'Hydrating Financial & Wellness Ledgers',
  'Activating On-Device Quantrix AI',
];

export const AppLaunchSplash: React.FC<AppLaunchSplashProps> = ({
  mode,
  userName,
  onComplete,
}) => {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (mode === 'opening') {
      const t = setTimeout(() => onComplete?.(), 3000);
      return () => clearTimeout(t);
    }
    const t1 = setTimeout(() => setStepIdx(1), 950);
    const t2 = setTimeout(() => setStepIdx(2), 1950);
    const t3 = setTimeout(() => onComplete?.(), 3000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [mode, onComplete]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.03 }}
      transition={{ duration: 0.32, ease: 'easeOut' }}
      className="fixed inset-0 z-[11000] flex flex-col items-center justify-center bg-gradient-to-br from-[#0e223d] via-[#17365d] to-[#0a182b] text-white px-6 overflow-hidden select-none"
    >
      {/* Ambient Radial Glows */}
      <motion.div
        animate={{ scale: [1, 1.15, 1], opacity: [0.22, 0.38, 0.22] }}
        transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute w-80 h-80 rounded-full bg-[#b27635]/30 blur-3xl pointer-events-none"
      />
      <motion.div
        animate={{ scale: [1.1, 0.95, 1.1], opacity: [0.18, 0.3, 0.18] }}
        transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -bottom-16 -right-12 w-72 h-72 rounded-full bg-[#16836b]/25 blur-3xl pointer-events-none"
      />

      {/* Center Logo + Orbital Ring */}
      <div className="relative flex flex-col items-center text-center max-w-xs w-full">
        <div className="relative flex items-center justify-center w-28 h-28 mb-5">
          {/* Outer Rotating Precision Ring */}
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 8, repeat: Infinity, ease: 'linear' }}
            className="absolute inset-0 rounded-full border-2 border-dashed border-[#e5b869]/45"
          />
          {/* Inner Counter-Rotating Accent Ring */}
          <motion.div
            animate={{ rotate: -360 }}
            transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}
            className="absolute inset-2 rounded-full border border-[#16836b]/45"
          />

          {/* Logo Reveal */}
          <motion.div
            initial={{ scale: 0.6, opacity: 0, rotate: -10 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 20 }}
            className="relative z-10 w-20 h-20 rounded-2xl overflow-hidden border border-[#e5b869]/45 shadow-2xl flex items-center justify-center"
          >
            <img
              src="/quantra-logo.png"
              alt="Quantra Logo"
              className="w-full h-full object-cover"
            />
          </motion.div>
        </div>

        {/* Brand Title */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.18, duration: 0.35 }}
          className="space-y-1"
        >
          <div className="flex items-center justify-center gap-2">
            <h1 className="text-2xl font-heading font-extrabold tracking-tight text-white">
              QUANTRA
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#b27635]/30 text-[#f3cb82] border border-[#e5b869]/40">
              LIFE OS
            </span>
          </div>
          <p className="text-xs text-slate-300 font-medium">
            {mode === 'opening'
              ? 'Personal Wealth, Wellness & Operations Command'
              : `Welcome back${userName ? `, ${userName}` : ''}`}
          </p>
        </motion.div>

        {/* Progress / Signing-In Status */}
        {mode === 'opening' ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="mt-7 w-52 space-y-2"
          >
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <motion.div
                initial={{ width: '0%' }}
                animate={{ width: '100%' }}
                transition={{ duration: 2.7, ease: [0.22, 1, 0.36, 1] }}
                className="h-full rounded-full bg-gradient-to-r from-[#b27635] via-[#e5b869] to-[#16836b]"
              />
            </div>
            <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-300 font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-[#e5b869]" />
              <span>Initializing Encrypted Workspace...</span>
            </div>
          </motion.div>
        ) : (
          <div className="mt-6 w-full space-y-2 text-left bg-white/5 border border-white/10 rounded-2xl p-3.5 backdrop-blur-sm">
            {SIGNIN_STEPS.map((label, idx) => {
              const done = idx < stepIdx || (idx === stepIdx && stepIdx === 2);
              const active = idx === stepIdx && stepIdx < 2;
              return (
                <motion.div
                  key={label}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: idx <= stepIdx ? 1 : 0.35, x: 0 }}
                  transition={{ duration: 0.25 }}
                  className="flex items-center gap-2.5 text-xs"
                >
                  {done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : active ? (
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                      className="w-4 h-4 rounded-full border-2 border-[#e5b869] border-t-transparent shrink-0"
                    />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0" />
                  )}
                  <span className={idx <= stepIdx ? 'text-white font-semibold' : 'text-slate-400'}>
                    {label}
                  </span>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </motion.div>
  );
};
