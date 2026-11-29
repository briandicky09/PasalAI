import * as React from "react";
import { cn } from "@/lib/utils/cn";

export interface PasalAiMarkProps {
  variant?: "light" | "dark";
  size?: number;
  container?: "none" | "rounded";
  className?: string;
}

export interface PasalAiLogoProps {
  variant?: "light" | "dark";
  showWordmark?: boolean;
  size?: "xs" | "sm" | "md" | "lg";
  layout?: "horizontal" | "stacked";
  iconContainer?: "none" | "rounded";
  className?: string;
}

const SIZE_CONFIG: Record<
  "xs" | "sm" | "md" | "lg",
  { mark: number; text: string; gap: string }
> = {
  xs: { mark: 20, text: "text-[15px]", gap: "gap-1.5" },
  sm: { mark: 24, text: "text-base", gap: "gap-2" },
  md: { mark: 30, text: "text-[21px]", gap: "gap-2" },
  lg: { mark: 38, text: "text-[26px]", gap: "gap-2.5" },
};

function PasalAiMarkPaths({
  primaryColor,
  accentColor,
}: {
  primaryColor: string;
  accentColor: string;
}): React.JSX.Element {
  return (
    <>
      {/* Main geometric P ribbon with 45-degree beveled stem and chamfer */}
      <path
        d="M10 58V21L25 6H38.5C50.5 6 56 13.8 56 24C56 29.2 54.4 33.4 51.8 36.2L41.8 35C45.3 32.8 46.6 29.2 46.6 24.4C46.6 19.2 43.4 16 37.2 16H20V48L10 58Z"
        fill={primaryColor}
      />
      {/* Two inner document lines inside the counter */}
      <rect x="24.5" y="20.5" width="16" height="3.8" rx="1.1" fill={primaryColor} />
      <rect x="24.5" y="27.8" width="11" height="3.8" rx="1.1" fill={primaryColor} />
      {/* Sweeping lower-right blue accent tail */}
      <path
        d="M51.8 36.2C47.8 42.4 41.6 46 33.2 47.2L24.5 58V45.4C24.5 39.2 28.4 36.2 35.8 35.6L41.8 35L51.8 36.2Z"
        fill={accentColor}
      />
    </>
  );
}

export function PasalAiMark({
  variant = "light",
  size = 28,
  container = "none",
  className,
}: PasalAiMarkProps): React.JSX.Element {
  const isRounded = container === "rounded";
  const primaryColor = isRounded || variant === "dark" ? "#FFFFFF" : "#172B4D";
  const accentColor = "#2563EB";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      {isRounded ? (
        <>
          <rect width="64" height="64" rx="14" fill="#172B4D" />
          <g transform="translate(10 10) scale(0.6875)">
            <PasalAiMarkPaths
              primaryColor="#FFFFFF"
              accentColor={accentColor}
            />
          </g>
        </>
      ) : (
        <PasalAiMarkPaths
          primaryColor={primaryColor}
          accentColor={accentColor}
        />
      )}
    </svg>
  );
}

export function PasalAiLogo({
  variant = "light",
  showWordmark = true,
  size = "md",
  layout = "horizontal",
  iconContainer = "none",
  className,
}: PasalAiLogoProps): React.JSX.Element {
  const cfg = SIZE_CONFIG[size];
  const isDarkSurface = variant === "dark";

  return (
    <span
      className={cn(
        "inline-flex select-none items-center",
        layout === "stacked" ? "flex-col gap-1.5" : cfg.gap,
        className
      )}
    >
      <PasalAiMark
        variant={variant}
        size={cfg.mark}
        container={iconContainer}
      />
      {showWordmark && (
        <span
          className={cn(
            "font-sans font-bold leading-none tracking-[-0.03em]",
            cfg.text,
            isDarkSurface ? "text-white" : "text-[#172B4D]"
          )}
        >
          Pasal<span className="text-[#2563EB]">AI</span>
        </span>
      )}
    </span>
  );
}
