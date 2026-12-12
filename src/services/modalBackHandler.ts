import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { useLifeOSStore } from '@/stores/lifeosStore';
import { LifeOSSection } from '@/types/lifeos';

export interface ModalRecord {
  id: string;
  onClose: () => void;
  pushedHistory: boolean;
  section: string;
}

// Global modal stack (LIFO)
const modalStack: ModalRecord[] = [];

// Flag to indicate that a popstate was initiated by our code (programmatic)
let isProgrammaticPop = false;
let isInitialized = false;
let suppressRootExitUntil = 0;
let allowNextBrowserExit = false;

// Callback registered by App.tsx to show the "Confirm Exit" modal
let onRequestExitConfirmation: (() => void) | null = null;

// Track section navigation history for root back navigation
const sectionHistory: LifeOSSection[] = [];

export function setExitConfirmationHandler(handler: (() => void) | null): void {
  onRequestExitConfirmation = handler;
}

export function confirmAppExit(): void {
  if (Capacitor.isNativePlatform()) {
    try {
      CapApp.exitApp();
    } catch (err) {
      console.warn('CapApp.exitApp failed:', err);
    }
    return;
  }

  if (typeof window !== 'undefined') {
    allowNextBrowserExit = true;
    window.history.go(-2);
  }
}

export function hasOpenModals(): boolean {
  return modalStack.length > 0;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

function getCurrentSection(): LifeOSSection {
  try {
    return useLifeOSStore.getState().currentSection || 'overview';
  } catch {
    return 'overview';
  }
}

function updateUrlHash(section: string, activeModalId?: string, replace = false) {
  if (typeof window === 'undefined') return;

  const modalParam = activeModalId ? `?drawer=${encodeURIComponent(activeModalId)}` : '';
  const targetHash = `#/${section}${modalParam}`;

  if (window.location.hash !== targetHash) {
    if (replace) {
      window.history.replaceState({ section, modalId: activeModalId, quantraGuard: true }, '', targetHash);
    } else {
      window.history.pushState({ section, modalId: activeModalId, quantraGuard: true }, '', targetHash);
    }
  }
}

function ensureRootGuard(): void {
  if (typeof window === 'undefined') return;
  const section = getCurrentSection();
  const targetHash = `#/${section}`;
  window.history.pushState({ section, quantraGuard: true }, '', targetHash);
}

export function registerModal(
  rawId: string,
  onClose: () => void,
  options?: { preventUrlPush?: boolean }
): () => void {
  if (typeof window === 'undefined') return () => {};

  const id = slugify(rawId || 'drawer');
  const section = getCurrentSection();

  const existingIndex = modalStack.findIndex((m) => m.id === id);
  if (existingIndex !== -1) {
    modalStack[existingIndex].onClose = onClose;
    return () => unregisterModal(id);
  }

  const shouldPushUrl = !options?.preventUrlPush;

  if (shouldPushUrl) {
    updateUrlHash(section, id, false);
  }

  modalStack.push({
    id,
    onClose,
    pushedHistory: shouldPushUrl,
    section,
  });

  return () => unregisterModal(id);
}

export function unregisterModal(rawId: string, wasClosedByBack = false) {
  if (typeof window === 'undefined') return;

  const id = slugify(rawId || 'drawer');
  const index = modalStack.findIndex((m) => m.id === id);
  if (index === -1) return;

  const [removed] = modalStack.splice(index, 1);
  const section = getCurrentSection();

  if (removed && removed.pushedHistory && !wasClosedByBack) {
    isProgrammaticPop = true;
    suppressRootExitUntil = Date.now() + 350;
    if (window.history.length > 1) {
      window.history.back();
    } else {
      const nextActiveModal = modalStack[modalStack.length - 1];
      updateUrlHash(section, nextActiveModal?.id, true);
    }
    setTimeout(() => {
      isProgrammaticPop = false;
    }, 150);
  } else if (modalStack.length > 0) {
    const nextActiveModal = modalStack[modalStack.length - 1];
    updateUrlHash(section, nextActiveModal.id, true);
  } else {
    updateUrlHash(section, undefined, true);
  }
}

export function handleBackAction(): boolean {
  if (modalStack.length > 0) {
    const topModal = modalStack.pop();
    if (topModal) {
      suppressRootExitUntil = Date.now() + 350;
      try {
        topModal.onClose();
      } catch (err) {
        console.error('Error closing modal on back:', err);
      }

      if (topModal.pushedHistory) {
        isProgrammaticPop = true;
        if (window.history.length > 1) {
          window.history.back();
        } else {
          updateUrlHash(getCurrentSection(), undefined, true);
        }
        setTimeout(() => {
          isProgrammaticPop = false;
        }, 150);
      }
      return true;
    }
  }

  if (sectionHistory.length > 1) {
    sectionHistory.pop();
    const prevSection = sectionHistory[sectionHistory.length - 1];
    if (prevSection) {
      try {
        suppressRootExitUntil = Date.now() + 350;
        useLifeOSStore.getState().setCurrentSection(prevSection);
        updateUrlHash(prevSection, undefined, true);
        return true;
      } catch {
        // Fall through
      }
    }
  }

  return false;
}

export function syncSectionWithUrl(section: LifeOSSection) {
  if (typeof window === 'undefined') return;

  const lastRecorded = sectionHistory[sectionHistory.length - 1];
  if (lastRecorded !== section) {
    sectionHistory.push(section);
  }

  if (modalStack.length === 0) {
    updateUrlHash(section, undefined, false);
  }
}

function parseInitialHash() {
  if (typeof window === 'undefined') return;

  try {
    const hash = window.location.hash || '';
    if (!hash.startsWith('#/')) return;

    const [sectionPart] = hash.slice(2).split('?');
    const validSections: LifeOSSection[] = [
      'overview',
      'finance',
      'wellness',
      'productivity',
      'learning',
      'lifeadmin',
      'appadmin',
    ];

    if (validSections.includes(sectionPart as LifeOSSection)) {
      useLifeOSStore.getState().setCurrentSection(sectionPart as LifeOSSection);
      if (sectionHistory.length === 0 || sectionHistory[sectionHistory.length - 1] !== sectionPart) {
        sectionHistory.push(sectionPart as LifeOSSection);
      }
    }
  } catch (err) {
    console.warn('Could not parse initial hash:', err);
  }
}

export function initModalBackSystem() {
  if (isInitialized || typeof window === 'undefined') return;
  isInitialized = true;

  parseInitialHash();

  const initialSection = getCurrentSection();
  if (sectionHistory.length === 0) {
    sectionHistory.push(initialSection);
  }
  if (!window.location.hash) {
    updateUrlHash(initialSection, undefined, true);
  }
  // Push a root history guard so browser back at root triggers confirmation instead of leaving the app
  ensureRootGuard();

  // Browser / WebView popstate listener
  window.addEventListener('popstate', () => {
    if (allowNextBrowserExit) {
      allowNextBrowserExit = false;
      return;
    }

    if (isProgrammaticPop) {
      isProgrammaticPop = false;
      return;
    }

    if (modalStack.length > 0) {
      const topModal = modalStack.pop();
      if (topModal) {
        suppressRootExitUntil = Date.now() + 350;
        try {
          topModal.onClose();
        } catch (err) {
          console.error('Error executing onClose in popstate:', err);
        }
      }
      return;
    }

    if (Date.now() < suppressRootExitUntil) {
      return;
    }

    // If user navigated between sections in browser, go back cleanly
    if (sectionHistory.length > 1) {
      sectionHistory.pop();
      const prevSection = sectionHistory[sectionHistory.length - 1];
      if (prevSection) {
        useLifeOSStore.getState().setCurrentSection(prevSection);
        return;
      }
    }

    // At root with no open modals: re-push guard and ask confirmation before leaving
    ensureRootGuard();
    if (onRequestExitConfirmation) {
      onRequestExitConfirmation();
    }
  });

  // Warn before closing browser tab/window while a drawer/modal is open
  window.addEventListener('beforeunload', (e) => {
    if (modalStack.length > 0) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // Android Hardware Back Button listener via Capacitor
  if (Capacitor.isNativePlatform()) {
    try {
      CapApp.addListener('backButton', () => {
        const handled = handleBackAction();
        if (!handled) {
          if (onRequestExitConfirmation) {
            onRequestExitConfirmation();
          } else {
            CapApp.exitApp();
          }
        }
      });
    } catch (err) {
      console.warn('Could not attach Capacitor backButton listener:', err);
    }
  }
}
