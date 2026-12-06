import * as React from "react";
import { cn } from "@/lib/utils/cn";

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps): React.JSX.Element {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col items-center justify-center rounded-xl border border-dashed border-brand-border bg-brand-surface/60 px-4 py-8 text-center sm:px-6 sm:py-10",
        className
      )}
    >
      {icon && (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-brand-border bg-white text-brand-navy shadow-sm">
          {icon}
        </div>
      )}
      <h3 className="break-words text-sm font-semibold text-brand-ink">{title}</h3>
      <p className="mt-1 max-w-md break-words text-xs leading-relaxed text-brand-muted">
        {description}
      </p>
      {action && <div className="mt-4 max-w-full">{action}</div>}
    </div>
  );
}
