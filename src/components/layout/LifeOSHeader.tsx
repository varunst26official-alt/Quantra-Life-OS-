import React, { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/stores/authStore';
import { useFinanceStore } from '@/stores/financeStore';
import { useLifeOSStore } from '@/stores/lifeosStore';
import { useTourStore } from '@/stores/tourStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { DataSettingsModal } from '@/components/settings/DataSettingsModal';
import { Currency } from '@/types/finance';
import { CURRENCY_CONFIGS } from '@/utils/formatters';
import { QuantraLogo } from '@/components/ui/QuantraLogo';
import {
  Bell,
  ChevronDown,
  LogOut,
  Sparkles,
  Trash2,
  DollarSign,
  ShieldCheck,
  ShieldAlert,
  Compass,
  HardDrive,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export const LifeOSHeader: React.FC = () => {
  const { user, logout } = useAuthStore();
  const { currency, setCurrency, resetToFreshPortfolio } = useFinanceStore();
  const { setIsAiModalOpen, setCurrentSection } = useLifeOSStore();
  const { startTour, resetTour } = useTourStore();
  const { storageMode } = usePreferencesStore();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isCurrencyOpen, setIsCurrencyOpen] = useState(false);
  const [isDataSettingsOpen, setIsDataSettingsOpen] = useState(false);
  const profileDropdownRef = useRef<HTMLDivElement | null>(null);
  const currencyDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isProfileOpen && !isCurrencyOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        isProfileOpen &&
        profileDropdownRef.current &&
        target &&
        !profileDropdownRef.current.contains(target)
      ) {
        setIsProfileOpen(false);
      }
      if (
        isCurrencyOpen &&
        currencyDropdownRef.current &&
        target &&
        !currencyDropdownRef.current.contains(target)
      ) {
        setIsCurrencyOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsProfileOpen(false);
        setIsCurrencyOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isProfileOpen, isCurrencyOpen]);
  const isSuperAdmin = user?.email?.toLowerCase().trim() === 'admin@quantra.io';

  const userInitials = user?.fullName
    ? user.fullName
        .split(' ')
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'LO';

  return (
    <header className="h-[68px] sm:h-[72px] bg-white border-b border-[#e4e9f1] px-2.5 sm:px-7 pt-[env(safe-area-inset-top,0px)] flex items-center justify-between sticky top-0 z-30 select-none w-full max-w-full min-w-0">
      {/* Brand Identity - Quantra */}
      <QuantraLogo size="md" variant="horizontal" animated={true} />

      {/* Header Actions */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {/* Super Admin Status Pill */}
        {isSuperAdmin && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-amber-400 font-extrabold text-[11px] sm:text-xs shadow-xs">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
            <span className="tracking-wide">ROOT GOVERNANCE</span>
          </div>
        )}

        {/* Retail-only Header Actions */}
        {!isSuperAdmin && (
          <>
            {/* Adaptive AI Life Blueprint Generator Button */}
            <button
              id="tour-adaptive-blueprint"
              onClick={() => setIsAiModalOpen(true)}
              className="hidden sm:flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-[#17365d] to-[#2c527e] text-white hover:from-[#132c4d] hover:to-[#24456b] text-xs font-extrabold transition-colors shadow-sm shadow-[#17365d]/20 cursor-pointer shrink-0 focus-visible:ring-2 focus-visible:ring-[#9e783e] focus-visible:outline-none touch-manipulation"
              title="Adaptive LifeOS Blueprint Engine"
              aria-label="Open Adaptive LifeOS Blueprint Engine"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#a47b3c]" aria-hidden="true" />
              <span>AI Blueprint</span>
            </button>

            {/* Guided Walkthrough Tour Button */}
            <button
              onClick={startTour}
              className="flex items-center gap-1 px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-[#a47b3c]/35 bg-[#faf6ef] text-[#866632] hover:bg-[#f5eee3] hover:border-[#a47b3c] text-xs font-bold transition-colors shadow-xs cursor-pointer group shrink-0 focus-visible:ring-2 focus-visible:ring-[#9e783e] focus-visible:outline-none touch-manipulation"
              title="Take an Interactive Guided Tour of Quantra Life OS"
              aria-label="Take an Interactive Guided Tour"
            >
              <Compass className="w-3.5 h-3.5 text-[#a47b3c] group-hover:rotate-45 transition-transform duration-300 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline font-extrabold text-[11px] sm:text-xs">Tour</span>
            </button>
          </>
        )}

        {/* Currency Switcher */}
        <div ref={currencyDropdownRef} className="relative shrink-0" id="tour-currency-switcher">
          <button
            onClick={() => {
              setIsCurrencyOpen(!isCurrencyOpen);
              setIsProfileOpen(false);
            }}
            className="flex items-center gap-1 px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-[#e4e9f1] bg-white hover:bg-[#f5f7fb] text-xs font-bold text-[#243047] transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#9e783e] focus-visible:outline-none touch-manipulation"
            aria-label="Change Display Currency"
          >
            <DollarSign className="w-3.5 h-3.5 text-[#a47b3c]" aria-hidden="true" />
            <span className="text-[11px] sm:text-xs tabular-nums">{currency}</span>
            <ChevronDown className="hidden sm:inline w-3 h-3 text-[#6f7c91]" aria-hidden="true" />
          </button>

          <AnimatePresence>
            {isCurrencyOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                className="absolute right-0 mt-2 w-36 rounded-2xl bg-white border border-[#e4e9f1] shadow-xl p-1.5 z-50 text-xs font-semibold"
              >
                {(['INR', 'USD', 'AED'] as Currency[]).map((c) => (
                  <button
                    key={c}
                    onClick={() => {
                      setCurrency(c);
                      setIsCurrencyOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-xl transition-all cursor-pointer flex items-center justify-between ${
                      currency === c
                        ? 'bg-[#f5eee3] text-[#a47b3c] font-bold'
                        : 'text-[#243047] hover:bg-[#f5f7fb]'
                    }`}
                  >
                    <span>{c}</span>
                    <span className="text-[11px] font-mono text-[#6f7c91]">
                      {CURRENCY_CONFIGS[c].symbol}
                    </span>
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Notifications Button (Visible on tablet & desktop) */}
        <button
          onClick={() => alert('No new notifications. All schedules are on track.')}
          className="hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#e4e9f1] bg-white hover:bg-[#f5f7fb] text-xs font-bold text-[#243047] transition-all cursor-pointer shrink-0"
          title="Notifications"
        >
          <Bell className="w-3.5 h-3.5 text-[#6f7c91]" />
          <span className="hidden lg:inline">Notifications</span>
          <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
        </button>

        {/* User Profile Dropdown Button */}
        <div ref={profileDropdownRef} className="relative shrink-0">
          <button
            onClick={() => {
              setIsProfileOpen(!isProfileOpen);
              setIsCurrencyOpen(false);
            }}
            data-testid="user-profile-button"
            title="User Profile & Synchronization"
            className="flex items-center gap-1 px-1.5 sm:px-2.5 py-1.5 rounded-xl border border-[#e4e9f1] bg-white hover:bg-[#f5f7fb] text-xs font-bold text-[#243047] transition-all cursor-pointer"
          >
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#e9eef6] text-[#17365d] flex items-center justify-center font-extrabold text-[11px] sm:text-xs">
              {userInitials}
            </div>
            <span className="hidden md:inline font-bold text-[#243047]">
              {user?.fullName?.split(' ')[0] || 'My Profile'}
            </span>
            <ChevronDown className="hidden sm:inline w-3 h-3 text-[#6f7c91]" />
          </button>

          <AnimatePresence>
            {isProfileOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                className="absolute right-0 mt-2 w-64 rounded-2xl bg-white border border-[#e4e9f1] shadow-xl p-2 z-50 text-xs font-semibold"
              >
                <div className="p-3 border-b border-[#e4e9f1]">
                  <div className="font-extrabold text-[#243047] text-sm">
                    {user?.fullName || 'Investor'}
                  </div>
                  <div className="text-[11px] text-[#6f7c91] truncate font-medium">
                    {user?.email || 'user@lifeos.app'}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#e5f5ef] text-[#16836b] text-[10px] font-bold">
                      <ShieldCheck className="w-3 h-3" />
                      <span>{user?.investorType || 'RETAIL'} Tier</span>
                    </div>
                    {/* Mobile Notification Status Pill */}
                    <div className="md:hidden inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                      <span>Schedules active</span>
                    </div>
                  </div>
                </div>

                <div className="py-1">
                  {user?.email?.toLowerCase().trim() === 'admin@quantra.io' && (
                    <button
                      onClick={() => {
                        setIsProfileOpen(false);
                        setCurrentSection('appadmin');
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-slate-700 hover:bg-[#f5f7fb] transition-all cursor-pointer flex items-center gap-2"
                    >
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                      <span>Application Admin Page</span>
                    </button>
                  )}

                  {!isSuperAdmin && (
                    <>
                      <button
                        data-testid="open-data-settings-btn"
                        onClick={() => {
                          setIsProfileOpen(false);
                          setIsDataSettingsOpen(true);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl text-slate-700 hover:bg-[#f5f7fb] transition-all cursor-pointer flex items-center justify-between gap-2"
                      >
                        <span className="flex items-center gap-2">
                          <HardDrive className="w-3.5 h-3.5 text-[#17365d]" />
                          <span>Data & Storage Settings</span>
                        </span>
                        <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700">
                          {storageMode === 'LOCAL_ONLY'
                            ? 'Device'
                            : storageMode === 'GOOGLE_DRIVE'
                            ? 'Drive'
                            : 'Cloud'}
                        </span>
                      </button>

                      <button
                        onClick={() => {
                          setIsProfileOpen(false);
                          resetTour();
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl text-slate-700 hover:bg-[#f5f7fb] transition-all cursor-pointer flex items-center gap-2"
                      >
                        <Compass className="w-3.5 h-3.5 text-[#a47b3c]" />
                        <span>Restart LifeOS Tour</span>
                      </button>

                      <button
                        onClick={() => {
                          resetToFreshPortfolio(user?.fullName);
                          setIsProfileOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl text-slate-700 hover:bg-[#f5f7fb] transition-all cursor-pointer flex items-center gap-2"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                        <span>Reset to Fresh (₹0 Portfolio)</span>
                      </button>
                    </>
                  )}
                </div>

                <div className="pt-1 border-t border-[#e4e9f1]">
                  <button
                    onClick={() => {
                      setIsProfileOpen(false);
                      logout();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 transition-all cursor-pointer flex items-center gap-2 font-bold"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Data & Storage Settings Bottom Sheet / Modal */}
      <DataSettingsModal
        isOpen={isDataSettingsOpen}
        onClose={() => setIsDataSettingsOpen(false)}
      />
    </header>
  );
};
