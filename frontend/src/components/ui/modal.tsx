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
          className="fixed inset-0 z-50 flex items-center justify-center bg-brand-navy/45 p-4 backdrop-blur-[2px]"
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
              "w-full overflow-hidden rounded-2xl border border-brand-border bg-white shadow-panel",
              SIZE_MAP[size]
            )}
          >
            <div className="flex items-start justify-between gap-4 border-b border-brand-border px-6 py-4">
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold text-brand-ink">
                  {title}
                </h2>
                {description && (
                  <p className="mt-0.5 text-xs text-brand-muted">
                    {description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup dialog"
                className="rounded-lg p-1.5 text-brand-muted transition-colors duration-150 hover:bg-brand-surface hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[85vh] overflow-y-auto px-6 py-5">
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
