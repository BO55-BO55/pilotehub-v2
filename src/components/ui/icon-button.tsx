import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { AssetIcon, type AssetIconName } from "./asset-icon";
import { Icon } from "./icon";

/**
 * 44 px hit area around a 24 px icon (Figma: "Top bars — 60 px; 44 px hit areas").
 * `variant="outlined"` is the 52 px bordered square used in the document action bar.
 */
type Variant = "plain" | "outlined";

const variantClasses: Record<Variant, string> = {
  plain: "size-hit rounded-control text-ink-900 hover:bg-sky-50 active:bg-sky-100",
  outlined:
    "size-control rounded-control border-[1.5px] border-line bg-white text-ink-900 hover:bg-sky-50 active:bg-sky-100",
};

type Common = { icon: LucideIcon; label: string; variant?: Variant; flipInRtl?: boolean; pressed?: boolean };

export function IconButton({
  icon,
  label,
  variant = "plain",
  flipInRtl,
  pressed,
  className,
  type = "button",
  ...props
}: Common & Omit<ComponentProps<"button">, "children">) {
  return (
    <button
      type={type}
      aria-label={label}
      aria-pressed={pressed}
      className={cn(
        "inline-flex items-center justify-center transition-colors disabled:text-ink-400",
        variantClasses[variant],
        pressed && "text-blue-600",
        className,
      )}
      {...props}
    >
      <Icon icon={icon} flipInRtl={flipInRtl} fill={pressed ? "currentColor" : "none"} />
    </button>
  );
}

export function IconLink({
  icon,
  label,
  variant = "plain",
  flipInRtl,
  className,
  ...props
}: Omit<Common, "pressed"> & Omit<ComponentProps<typeof Link>, "children">) {
  return (
    <Link
      aria-label={label}
      className={cn("inline-flex items-center justify-center transition-colors", variantClasses[variant], className)}
      {...props}
    >
      <Icon icon={icon} flipInRtl={flipInRtl} />
    </Link>
  );
}

/** IconLink drawing a Figma asset icon (see AssetIcon) instead of a Lucide icon. */
export function AssetIconLink({
  asset,
  label,
  variant = "plain",
  className,
  ...props
}: { asset: AssetIconName; label: string; variant?: Variant } & Omit<ComponentProps<typeof Link>, "children">) {
  return (
    <Link
      aria-label={label}
      className={cn("inline-flex items-center justify-center transition-colors", variantClasses[variant], className)}
      {...props}
    >
      <AssetIcon name={asset} />
    </Link>
  );
}
