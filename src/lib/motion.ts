import type { Transition, Variants } from 'framer-motion';

export const MOTION_DURATION = {
  fast: 0.16,
  normal: 0.22,
  slow: 0.28,
} as const;

export const easeOutCurve: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const snappySpring: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 34,
  mass: 0.8,
};

export const pillSpring: Transition = {
  type: 'spring',
  stiffness: 460,
  damping: 36,
};

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: MOTION_DURATION.fast, ease: easeOutCurve },
  },
};

export const slideUp: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: MOTION_DURATION.normal, ease: easeOutCurve },
  },
};

export const pageTransition: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: MOTION_DURATION.normal, ease: easeOutCurve },
  },
};

export const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.04,
      delayChildren: 0.02,
    },
  },
};

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: MOTION_DURATION.normal, ease: easeOutCurve },
  },
};
