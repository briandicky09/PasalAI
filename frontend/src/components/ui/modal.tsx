"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

import {
  modalOverlayTransition,
  modalTransition,
} from "@/lib/motion/variants";
import { cn } from "@/lib/utils/cn";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: "md" | "lg" | "xl" | "full";
  children: React.ReactNode;
}

const SIZE_MAP: Record<NonNullable<ModalProps["size"]>, string> = {
  md: "max-w-md",
  lg: "max-w-2xl",
  xl: "max-w-5xl",
  full: "max-w-6xl",
};

export function Modal({
  open,
  onClose,
  title,
  description,
  size = "md",
  children,
}: ModalProps): React.JSX.Element {
  React.useEffect(() => {
    if (!open) {
      return;
    }
    const handleKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="modal-backdrop"
          variants={modalOverlayTransition}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="fixed inset-0 z-50 flex items-center justify-center bg-brand-navy/45 p-2.5 backdrop-blur-[2px] sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onClose();
            }
          }}
        >
          <motion.div
            key="modal-panel"
            variants={modalTransition}
            initial="hidden"
            animate="visible"
            exit="exit"
            className={cn(
              "flex max-h-[calc(100dvh-1.25rem)] w-full flex-col overflow-hidden rounded-2xl border border-brand-border bg-white shadow-panel sm:max-h-[calc(100dvh-2rem)]",
              SIZE_MAP[size]
            )}
          >
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-brand-border px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="min-w-0">
                <h2 className="break-words text-sm font-semibold leading-snug text-brand-ink sm:text-base">
                  {title}
                </h2>
                {description && (
                  <p className="mt-0.5 break-words text-xs text-brand-muted">
                    {description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup dialog"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-brand-muted transition-colors duration-150 hover:bg-brand-surface hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
