import * as React from "react";
import { cn } from "@/lib/utils/cn";

interface PasalAiLogoProps {
  variant?: "light" | "dark";
  showWordmark?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const MARK_SIZES: Record<"sm" | "md" | "lg", number> = {
  sm: 24,
  md: 28,
  lg: 34,
};

export function PasalAiLogo({
  variant = "light",
  showWordmark = true,
  size = "md",
  className,
}: PasalAiLogoProps): React.JSX.Element {
  const iconSize = MARK_SIZES[size];
  const isDarkSurface = variant === "dark";

  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="32"
          height="32"
          rx="7"
          fill={isDarkSurface ? "#FFFFFF" : "#172B4D"}
        />
        <path
          d="M9.5 8.5H18.5L22.5 12.5V23.5H9.5V8.5Z"
          stroke={isDarkSurface ? "#172B4D" : "#FFFFFF"}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M18 8.5V13H22.5"
          stroke={isDarkSurface ? "#172B4D" : "#FFFFFF"}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M12.5 16H19.5"
          stroke={isDarkSurface ? "#64748B" : "#CBD5E1"}
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <path
          d="M12.5 19.5H16.5"
          stroke={isDarkSurface ? "#64748B" : "#CBD5E1"}
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <rect
          x="19.5"
          y="19"
          width="4.5"
          height="4.5"
          rx="1.1"
          fill={isDarkSurface ? "#172B4D" : "#FFFFFF"}
        />
      </svg>
      {showWordmark && (
        <span
          className={cn(
            "font-sans font-semibold tracking-tight",
            size === "sm" && "text-base",
            size === "md" && "text-lg",
            size === "lg" && "text-xl",
            isDarkSurface ? "text-white" : "text-brand-ink"
          )}
        >
          Pasal<span className={isDarkSurface ? "text-slate-300" : "text-brand-muted"}>AI</span>
        </span>
      )}
    </span>
  );
}
