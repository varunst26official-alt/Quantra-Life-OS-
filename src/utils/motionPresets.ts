import type { Variants, Transition } from 'framer-motion';

export const SPRING_SMOOTH: Transition = {
  type: 'spring',
  damping: 28,
  stiffness: 320,
  mass: 0.9,
};

export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  damping: 24,
  stiffness: 400,
};

export const STAGGER_CONTAINER: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.045,
      delayChildren: 0.02,
    },
  },
};

export const FADE_SLIDE_UP: Variants = {
  hidden: { opacity: 0, y: 12, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: SPRING_SMOOTH,
  },
};

export const TAB_PANEL_TRANSITION: Variants = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.2, ease: 'easeOut' } },
  exit: { opacity: 0, y: -6, transition: { duration: 0.14, ease: 'easeIn' } },
};
