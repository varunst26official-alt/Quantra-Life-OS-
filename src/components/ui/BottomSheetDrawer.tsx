import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useDragControls, PanInfo } from 'framer-motion';
import { X } from 'lucide-react';
import { useModalDismiss } from '@/hooks/useModalDismiss';

export interface BottomSheetDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  modalId?: string;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: string; // e.g. 'max-w-lg', 'max-w-2xl', 'max-w-3xl'
  zIndex?: string; // default 'z-[9999]'
  className?: string;
  bodyClassName?: string;
  headerRight?: React.ReactNode;
  dataTestId?: string;
  hideCloseButton?: boolean;
}

export const BottomSheetDrawer: React.FC<BottomSheetDrawerProps> = ({
  isOpen,
  onClose,
  modalId,
  title,
  subtitle,
  icon,
  badge,
  children,
  footer,
  maxWidth = 'max-w-xl',
  zIndex = 'z-[9999]',
  className = '',
  bodyClassName = 'p-5 sm:p-6 space-y-4',
  headerRight,
  dataTestId,
  hideCloseButton = false,
}) => {
  const dragControls = useDragControls();
  const resolvedModalId =
    modalId || (typeof title === 'string' ? title : 'drawer');
  useModalDismiss(
    isOpen,
    onClose,
    resolvedModalId
  );

  // Lock body scroll when drawer is open
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 110 || info.velocity.y > 480) {
      onClose();
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          data-testid={dataTestId}
          role="dialog"
          aria-modal="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className={`fixed inset-0 ${zIndex} flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/55 backdrop-blur-xs cursor-pointer overflow-hidden`}
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.55 }}
            onDragEnd={handleDragEnd}
            initial={{ opacity: 0, y: 72, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: '100%', scale: 0.98 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className={`w-full ${maxWidth} h-[88dvh] max-h-[calc(100dvh-3.5rem)] sm:h-auto sm:min-h-[75vh] sm:max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-[#e8e0d1] bg-white shadow-2xl overflow-hidden cursor-default ${className}`}
          >
            {/* Top Drag Bar Handle (Pull down to close) */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              title="Pull down to close"
              className="shrink-0 pt-3 pb-1.5 bg-white flex justify-center cursor-grab active:cursor-grabbing touch-none select-none"
            >
              <div className="w-12 h-1.5 bg-slate-300 hover:bg-slate-400 transition-colors rounded-full" />
            </div>

            {/* Header Zone (Also draggable to pull down & close) */}
            {(title || icon || !hideCloseButton) && (
              <div
                onPointerDown={(e) => {
                  const target = e.target as HTMLElement | null;
                  if (target && target.closest('button, input, select, a')) return;
                  dragControls.start(e);
                }}
                className="shrink-0 px-5 sm:px-6 py-3 sm:py-4 border-b border-[#e8e0d1] flex items-center justify-between gap-3 bg-white touch-none select-none"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {icon && (
                    <div className="shrink-0 p-2.5 rounded-2xl bg-[#9e783e]/15 text-[#9e783e]">
                      {icon}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {title && (
                        <h3 className="text-base sm:text-lg font-extrabold text-[#243047] truncate">
                          {title}
                        </h3>
                      )}
                      {badge}
                    </div>
                    {subtitle && (
                      <p className="text-[11px] sm:text-xs text-[#6f7c91] font-medium truncate mt-0.5">
                        {subtitle}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {headerRight}
                  {!hideCloseButton && (
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Close drawer"
                      className="p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-[#faf8f5] transition-colors cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Scrollable Body Zone */}
            <div className={`flex-1 min-h-0 overflow-y-auto overscroll-contain ${bodyClassName}`}>
              {children}
            </div>

            {/* Sticky Footer Zone */}
            {footer && (
              <div className="shrink-0 px-5 sm:px-6 py-3.5 border-t border-[#e8e0d1] bg-white pb-safe-bottom pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:pb-4 z-10">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
