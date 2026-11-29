import * as React from "react";

import { cn } from "@/lib/utils/cn";

interface TypingIndicatorProps {
  label?: string;
  className?: string;
}

export function TypingIndicator({
  label,
  className,
}: TypingIndicatorProps): React.JSX.Element {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("inline-flex items-center gap-2 text-xs text-brand-muted", className)}
    >
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        <span className="pasal-typing-dot h-1.5 w-1.5 rounded-full bg-brand-muted" />
        <span className="pasal-typing-dot h-1.5 w-1.5 rounded-full bg-brand-muted" />
        <span className="pasal-typing-dot h-1.5 w-1.5 rounded-full bg-brand-muted" />
      </span>
      {label && <span>{label}</span>}
    </div>
  );
}
