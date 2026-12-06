import * as React from "react";
import { cn } from "@/lib/utils/cn";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export function Card({
  interactive = false,
  className,
  ...props
}: CardProps): React.JSX.Element {
  return (
    <div
      className={cn(
        "min-w-0 rounded-xl border border-brand-border bg-white shadow-sm",
        interactive
          ? "transition-[border-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-[2px] hover:border-brand-navy/30 hover:shadow-md"
          : "transition-[border-color,box-shadow] duration-200 ease-out",
        className
      )}
      {...props}
    />
  );
}
