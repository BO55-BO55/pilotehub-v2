import type { ComponentProps, ReactNode } from "react";
import { useId } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Icon } from "./icon";

/**
 * Form fields as drawn on Sign in / Create account / Verification:
 * label above (Label style), 52 px input, 12 px radius, hairline border.
 */
const inputBase =
  "block h-control w-full rounded-control border bg-white px-4 text-body text-ink-900 placeholder:text-ink-400 " +
  "transition-colors focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-200 " +
  "disabled:bg-sky-50 disabled:text-ink-400";

type FieldShellProps = {
  label: string;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
  children: (ids: { inputId: string; describedBy?: string; invalid: boolean }) => ReactNode;
};

export function FieldShell({ label, hint, error, optional, children }: FieldShellProps) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-label text-ink-900">
        {label}
        {optional ? <span className="font-normal text-ink-600"> (optional)</span> : null}
      </label>
      {children({ inputId, describedBy, invalid: !!error })}
      {hint ? (
        <p id={hintId} className="text-caption text-ink-600">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-caption text-danger-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type InputFieldProps = Omit<FieldShellProps, "children"> & ComponentProps<"input">;

export function InputField({ label, hint, error, optional, className, ...props }: InputFieldProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} optional={optional}>
      {({ inputId, describedBy, invalid }) => (
        <input
          id={inputId}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          className={cn(inputBase, invalid ? "border-danger-600" : "border-line", className)}
          {...props}
        />
      )}
    </FieldShell>
  );
}

type SelectFieldProps = Omit<FieldShellProps, "children"> &
  ComponentProps<"select"> & { placeholder?: string; options: Array<{ value: string; label: string }> };

export function SelectField({
  label,
  hint,
  error,
  optional,
  placeholder,
  options,
  className,
  ...props
}: SelectFieldProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} optional={optional}>
      {({ inputId, describedBy, invalid }) => (
        <div className="relative">
          <select
            id={inputId}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            className={cn(inputBase, "appearance-none pe-12", invalid ? "border-danger-600" : "border-line", className)}
            {...props}
          >
            {placeholder ? <option value="">{placeholder}</option> : null}
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <Icon
            icon={ChevronDown}
            size={22}
            className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-ink-600"
          />
        </div>
      )}
    </FieldShell>
  );
}

export function TextareaField({
  label,
  hint,
  error,
  optional,
  className,
  ...props
}: Omit<FieldShellProps, "children"> & ComponentProps<"textarea">) {
  return (
    <FieldShell label={label} hint={hint} error={error} optional={optional}>
      {({ inputId, describedBy, invalid }) => (
        <textarea
          id={inputId}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          className={cn(
            inputBase,
            "h-auto min-h-28 py-3",
            invalid ? "border-danger-600" : "border-line",
            className,
          )}
          {...props}
        />
      )}
    </FieldShell>
  );
}
