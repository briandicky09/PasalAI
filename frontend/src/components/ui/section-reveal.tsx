"use client";

import * as React from "react";
import { motion } from "framer-motion";

import { DURATION, EASE_ENTER } from "@/lib/motion/variants";
import { cn } from "@/lib/utils/cn";

interface SectionRevealProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}

export function SectionReveal({
  children,
  delay = 0,
  className,
}: SectionRevealProps): React.JSX.Element {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: DURATION.reveal, delay, ease: EASE_ENTER }}
      className={cn(className)}
    >
      {children}
    </motion.div>
  );
}
