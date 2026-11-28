"use client";

import * as React from "react";
import { MotionConfig } from "framer-motion";

export function AppMotionProvider({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
