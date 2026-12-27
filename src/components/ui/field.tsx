import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/cn";

const control =
  "w-full min-w-0 rounded-input border border-border bg-card px-3.5 text-[15px] font-medium text-ink outline-none transition-colors placeholder:font-normal placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:bg-background disabled:text-muted aria-invalid:border-danger aria-invalid:focus:ring-danger/20";

/** Class names for a bare text input, for the rare case Field doesn't fit. */
export const inputClasses = cn(control, "min-h-12");

type FieldProps = {
  label: string;
  /** Short help under the label, such as a format ("e.g. 0801 234 5678"). */
  hint?: ReactNode;
  error?: string | null;
  /** Hide the label visually but keep it for screen readers (search boxes). */
  hideLabel?: boolean;
  className?: string;
  children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode;
};

/** Label + control + hint/error, wired together for screen readers. */
export function Field({ label, hint, error, hideLabel, className, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className={cn("text-[13px] font-bold text-ink", hideLabel && "sr-only")}>
        {label}
      </label>
      {hint ? (
        <p id={hintId} className="-mt-1 text-xs text-muted">
          {hint}
        </p>
      ) : null}
      {children({ id, describedBy, invalid: Boolean(error) })}
      {error ? (
        <p id={errorId} role="alert" className="text-xs font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  hideLabel?: boolean;
  /** Fixed text before the value, such as "+234" or "₦". */
  prefix?: ReactNode;
  /** Fixed text after the value, such as "%" or "km". */
  suffix?: ReactNode;
  wrapperClassName?: string;
};

export function TextField({ label, hint, error, hideLabel, prefix, suffix, className, wrapperClassName, ...input }: TextFieldProps) {
  return (
    <Field label={label} hint={hint} error={error} hideLabel={hideLabel} className={wrapperClassName}>
      {({ id, describedBy, invalid }) =>
        prefix || suffix ? (
          <div
            className={cn(
              "flex min-h-12 items-stretch overflow-hidden rounded-input border bg-card transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20",
              invalid ? "border-danger" : "border-border",
            )}
          >
            {prefix ? <Affix>{prefix}</Affix> : null}
            <input
              id={id}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              className={cn("min-w-0 flex-1 bg-transparent px-3.5 text-[15px] font-medium text-ink outline-none placeholder:font-normal placeholder:text-muted/70", className)}
              {...input}
            />
            {suffix ? <Affix>{suffix}</Affix> : null}
          </div>
        ) : (
          <input id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} className={cn(inputClasses, className)} {...input} />
        )
      }
    </Field>
  );
}

function Affix({ children }: { children: ReactNode }) {
  return <span className="flex items-center bg-background px-3 text-[13px] font-bold text-muted">{children}</span>;
}

type TextAreaFieldProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> & {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  hideLabel?: boolean;
  wrapperClassName?: string;
};

export function TextAreaField({ label, hint, error, hideLabel, className, wrapperClassName, rows = 3, ...rest }: TextAreaFieldProps) {
  return (
    <Field label={label} hint={hint} error={error} hideLabel={hideLabel} className={wrapperClassName}>
      {({ id, describedBy, invalid }) => (
        <textarea
          id={id}
          rows={rows}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          className={cn(control, "py-3 leading-relaxed", className)}
          {...rest}
        />
      )}
    </Field>
  );
}

type SelectFieldProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "id"> & {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  hideLabel?: boolean;
  wrapperClassName?: string;
  children: ReactNode;
};

export function SelectField({ label, hint, error, hideLabel, className, wrapperClassName, children, ...rest }: SelectFieldProps) {
  return (
    <Field label={label} hint={hint} error={error} hideLabel={hideLabel} className={wrapperClassName}>
      {({ id, describedBy, invalid }) => (
        <div className="relative">
          <select
            id={id}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            className={cn(control, "min-h-12 appearance-none pr-10", className)}
            {...rest}
          >
            {children}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
        </div>
      )}
    </Field>
  );
}

/** Home / admin search box: 52px, magnifier on the left, label for screen readers only. */
export function SearchField({
  label,
  className,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string }) {
  return (
    <label
      className={cn(
        "flex min-h-[52px] items-center gap-2.5 rounded-card border border-border bg-card px-4 text-muted transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20",
        className,
      )}
    >
      <Search className="size-5 shrink-0" aria-hidden />
      <span className="sr-only">{label}</span>
      <input type="search" className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted" {...rest} />
    </label>
  );
}
