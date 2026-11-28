import * as React from "react";
import { cn } from "@/lib/utils/cn";

interface FieldWrapperProps {
  label?: string;
  htmlFor?: string;
  hint?: string;
  error?: string | null;
}

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement>,
    FieldWrapperProps {}

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement>,
    FieldWrapperProps {}

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement>,
    FieldWrapperProps {}

const BASE_CONTROL_CLASSES =
  "w-full rounded-lg border border-brand-border bg-white px-3.5 py-2 text-sm text-brand-ink placeholder:text-brand-muted/70 transition-colors focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/15 disabled:cursor-not-allowed disabled:bg-brand-surface disabled:opacity-70";

export function Input({
  label,
  htmlFor,
  hint,
  error,
  id,
  className,
  ...props
}: InputProps): React.JSX.Element {
  const inputId = id ?? htmlFor;
  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-medium text-brand-ink"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={cn(
          BASE_CONTROL_CLASSES,
          error && "border-rose-300 focus:border-rose-500 focus:ring-rose-500/15",
          className
        )}
        {...props}
      />
      {error ? (
        <p className="text-xs text-rose-700">{error}</p>
      ) : hint ? (
        <p className="text-xs text-brand-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Textarea({
  label,
  htmlFor,
  hint,
  error,
  id,
  className,
  ...props
}: TextareaProps): React.JSX.Element {
  const inputId = id ?? htmlFor;
  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-medium text-brand-ink"
        >
          {label}
        </label>
      )}
      <textarea
        id={inputId}
        className={cn(
          BASE_CONTROL_CLASSES,
          "min-h-[84px] resize-y",
          error && "border-rose-300 focus:border-rose-500 focus:ring-rose-500/15",
          className
        )}
        {...props}
      />
      {error ? (
        <p className="text-xs text-rose-700">{error}</p>
      ) : hint ? (
        <p className="text-xs text-brand-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Select({
  label,
  htmlFor,
  hint,
  error,
  id,
  className,
  children,
  ...props
}: SelectProps): React.JSX.Element {
  const inputId = id ?? htmlFor;
  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-medium text-brand-ink"
        >
          {label}
        </label>
      )}
      <select
        id={inputId}
        className={cn(
          BASE_CONTROL_CLASSES,
          error && "border-rose-300 focus:border-rose-500 focus:ring-rose-500/15",
          className
        )}
        {...props}
      >
        {children}
      </select>
      {error ? (
        <p className="text-xs text-rose-700">{error}</p>
      ) : hint ? (
        <p className="text-xs text-brand-muted">{hint}</p>
      ) : null}
    </div>
  );
}
