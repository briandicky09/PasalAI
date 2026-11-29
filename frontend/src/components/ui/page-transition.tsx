"use client";

import * as React from "react";
import { motion } from "framer-motion";

import { pageTransition } from "@/lib/motion/variants";
import { cn } from "@/lib/utils/cn";

interface PageTransitionProps {
  children: React.ReactNode;
  routeKey?: string;
  className?: string;
}

export function PageTransition({
  children,
  routeKey,
  className,
}: PageTransitionProps): React.JSX.Element {
  return (
    <motion.div
      key={routeKey}
      variants={pageTransition}
      initial="hidden"
      animate="visible"
      className={cn(className)}
    >
      {children}
    </motion.div>
  );
}
