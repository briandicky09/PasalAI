import * as React from "react";
import { cn } from "@/lib/utils/cn";

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>): React.JSX.Element {
  return (
    <div
      className={cn(
        "animate-pulse rounded-lg bg-brand-surface border border-brand-border/60",
        className
      )}
      {...props}
    />
  );
}
