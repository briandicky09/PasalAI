import * as React from "react";
import { cn } from "@/lib/utils/cn";

type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info";

const TONE_DOTS: Record<BadgeTone, string | null> = {
  neutral: null,
  success: "bg-[#2F5D46]",
  warning: "bg-[#8A6D3B]",
  danger: "bg-[#9F1239]",
  info: "bg-brand-navy",
};

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

export function Badge({
  tone = "neutral",
  className,
  children,
  ...props
}: BadgeProps): React.JSX.Element {
  const dotClass = TONE_DOTS[tone];

  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 whitespace-normal break-words rounded-[4px] border border-brand-border bg-brand-surface px-2 py-0.5 text-left text-[11px] font-medium text-brand-ink",
        className
      )}
      {...props}
    >
      {dotClass && (
        <span
          aria-hidden="true"
          className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotClass)}
        />
      )}
      {children}
    </span>
  );
}
