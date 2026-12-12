import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';

export interface CustomSelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  icon?: React.ReactNode;
}

interface CustomSelectProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options: Array<CustomSelectOption<T>>;
  placeholder?: string;
  leadingIcon?: React.ReactNode;
  className?: string;
  buttonClassName?: string;
  disabled?: boolean;
  ariaLabel?: string;
  dataTestId?: string;
}

export function CustomSelect<T extends string = string>({
  value,
  onChange,
  options,
  placeholder = 'Select an option...',
  leadingIcon,
  className = '',
  buttonClassName = '',
  disabled = false,
  ariaLabel,
  dataTestId,
}: CustomSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selected = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        data-testid={dataTestId}
        onClick={() => !disabled && setOpen((v) => !v)}
        className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border transition-all text-left text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          open
            ? 'border-[#9e783e] bg-white ring-2 ring-[#9e783e]/20 text-[#243047]'
            : 'border-[#e4e9f1] bg-[#fafbfe] hover:bg-white hover:border-slate-300 text-[#243047]'
        } ${buttonClassName}`}
      >
        <span className="flex items-center gap-2 min-w-0 flex-1">
          {(selected?.icon || leadingIcon) && (
            <span className="shrink-0 text-[#9e783e] flex items-center">
              {selected?.icon || leadingIcon}
            </span>
          )}
          <span className={`truncate ${selected ? 'text-[#243047]' : 'text-slate-400 font-semibold'}`}>
            {selected ? selected.label : placeholder}
          </span>
        </span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.18 }}
          className="shrink-0 text-slate-400"
        >
          <ChevronDown className="w-4 h-4" />
        </motion.span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ type: 'spring', damping: 26, stiffness: 380 }}
            className="absolute left-0 right-0 mt-1.5 z-[120] rounded-2xl bg-white border border-[#e4e9f1] shadow-2xl p-1.5 max-h-64 overflow-y-auto overscroll-contain space-y-0.5"
          >
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#faf6ef] text-[#866632] font-extrabold'
                      : 'text-[#243047] hover:bg-slate-50 font-semibold'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {opt.icon && (
                      <span
                        className={`shrink-0 flex items-center ${
                          isSelected ? 'text-[#9e783e]' : 'text-slate-400'
                        }`}
                      >
                        {opt.icon}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{opt.label}</div>
                      {opt.description && (
                        <div className="text-[10px] text-slate-500 font-normal truncate mt-0.5">
                          {opt.description}
                        </div>
                      )}
                    </div>
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#9e783e] shrink-0" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
