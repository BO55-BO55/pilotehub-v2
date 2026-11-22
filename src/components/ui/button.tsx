import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Figma: "Button" — Type = Primary | Secondary | Tonal, State = Default | Pressed | Disabled.
 * 52 px tall (comfortable tap target), 12 px radius.
 * `size="compact"` (40 px) matches the compact buttons used inside sheets and rows.
 */
export type ButtonVariant = "primary" | "secondary" | "tonal" | "ghost" | "danger";
export type ButtonSize = "default" | "compact";

const base =
  "inline-flex select-none items-center justify-center gap-2 rounded-control text-label transition-colors " +
  "disabled:pointer-events-none aria-disabled:pointer-events-none";

const sizes: Record<ButtonSize, string> = {
  default: "h-control px-6",
  compact: "h-10 px-4",
};

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-blue-600 text-white active:bg-blue-700 hover:bg-blue-700 disabled:bg-line disabled:text-ink-400 aria-disabled:bg-line aria-disabled:text-ink-400",
  secondary:
    "border-[1.5px] border-line bg-white text-ink-900 active:bg-sky-50 hover:bg-sky-50 disabled:text-ink-400 aria-disabled:text-ink-400",
  tonal:
    "bg-sky-100 text-blue-700 active:bg-sky-200 hover:bg-sky-200 disabled:bg-sky-50 disabled:text-ink-400 aria-disabled:bg-sky-50 aria-disabled:text-ink-400",
  ghost: "text-blue-600 hover:bg-sky-50 active:bg-sky-100 disabled:text-ink-400",
  danger:
    "bg-danger-600 text-white hover:opacity-90 active:opacity-80 disabled:bg-line disabled:text-ink-400",
};

export function buttonClasses({
  variant = "primary",
  size = "default",
  block = false,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  className?: string;
}) {
  return cn(base, sizes[size], variants[variant], block && "w-full", className);
}

type CommonProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  /** Shows a spinner and blocks interaction while an action is pending. */
  loading?: boolean;
  icon?: ReactNode;
};

export function Button({
  variant,
  size,
  block,
  loading,
  icon,
  className,
  children,
  disabled,
  type = "button",
  ...props
}: CommonProps & ComponentProps<"button">) {
  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, block, className })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Spinner /> : icon}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant,
  size,
  block,
  icon,
  className,
  children,
  ...props
}: Omit<CommonProps, "loading"> & ComponentProps<typeof Link>) {
  return (
    <Link className={buttonClasses({ variant, size, block, className })} {...props}>
      {icon}
      {children}
    </Link>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-4 animate-spin rounded-pill border-2 border-current border-r-transparent",
        className,
      )}
    />
  );
}
