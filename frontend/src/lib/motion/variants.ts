import type { Variants } from "framer-motion";

export const EASE_ENTER: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const EASE_STANDARD: [number, number, number, number] = [0.2, 0, 0, 1];

export const DURATION = {
  fast: 0.16,
  normal: 0.22,
  page: 0.26,
  reveal: 0.3,
} as const;

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.2, ease: EASE_STANDARD },
  },
};

export const fadeInUp: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.24, ease: EASE_ENTER },
  },
};

export const subtleScale: Variants = {
  hidden: { opacity: 0, scale: 0.985 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: { duration: 0.2, ease: EASE_ENTER },
  },
};

export const staggerContainer: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.04,
      delayChildren: 0.02,
    },
  },
};

export const modalOverlayTransition: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.18, ease: EASE_STANDARD },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.15, ease: EASE_STANDARD },
  },
};

export const modalTransition: Variants = {
  hidden: { opacity: 0, scale: 0.98, y: 4 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.2, ease: EASE_ENTER },
  },
  exit: {
    opacity: 0,
    scale: 0.985,
    y: 2,
    transition: { duration: 0.15, ease: EASE_STANDARD },
  },
};

export const dropdownTransition: Variants = {
  hidden: { opacity: 0, y: -6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.18, ease: EASE_ENTER },
  },
  exit: {
    opacity: 0,
    y: -4,
    transition: { duration: 0.14, ease: EASE_STANDARD },
  },
};

export const drawerTransition: Variants = {
  hidden: { opacity: 0, x: -16 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.2, ease: EASE_ENTER },
  },
  exit: {
    opacity: 0,
    x: -12,
    transition: { duration: 0.16, ease: EASE_STANDARD },
  },
};

export const pageTransition: Variants = {
  hidden: { opacity: 0, y: 6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: DURATION.page, ease: EASE_ENTER },
  },
};

export const messageTransition: Variants = {
  hidden: { opacity: 0, y: 6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.2, ease: EASE_ENTER },
  },
};
