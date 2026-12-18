import type { InputHTMLAttributes, ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

type BoxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: ReactNode;
  description?: ReactNode;
};

/** On/off toggle (menu item available, open for orders, admin settings). A native checkbox underneath. */
export function Switch({
  label,
  description,
  hideLabel = false,
  onDark = false,
  className,
  ...rest
}: BoxProps & { hideLabel?: boolean; /** On the green "open for orders" card: bright green track. */ onDark?: boolean }) {
  return (
    <label className={cn("flex cursor-pointer items-center gap-3", className)}>
      <span className={cn("min-w-0 flex-1", hideLabel && "sr-only")}>
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {description ? <span className="block text-xs text-muted">{description}</span> : null}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" {...rest} />
      <span
        aria-hidden
        className={cn(
          "relative h-7 w-[46px] shrink-0 rounded-full bg-switch-off transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 peer-disabled:opacity-50 after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-[18px]",
          onDark ? "peer-checked:bg-bright-green peer-focus-visible:ring-bright-green peer-focus-visible:ring-offset-primary" : "peer-checked:bg-primary peer-focus-visible:ring-primary",
        )}
      />
    </label>
  );
}

/** Checkbox with a label (verification checklist, bulk select). */
export function Checkbox({ label, description, className, ...input }: BoxProps) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-2.5", className)}>
      <input type="checkbox" className="peer sr-only" {...input} />
      <span
        aria-hidden
        className="mt-px flex size-5 shrink-0 items-center justify-center rounded-[6px] border-[1.5px] border-field-border bg-card text-white transition-colors peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2 peer-disabled:opacity-50 [&>svg]:opacity-0 peer-checked:[&>svg]:opacity-100"
      >
        <Check className="size-3.5" strokeWidth={3} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {description ? <span className="block text-xs text-muted">{description}</span> : null}
      </span>
    </label>
  );
}

/**
 * A large selectable option: payment method (Card / Bank transfer), delivery time, a time slot.
 * Use type="radio" with a shared name for one-of-many; the whole card is the hit area.
 */
export function ChoiceCard({
  label,
  description,
  trailing,
  icon,
  type = "radio",
  className,
  ...input
}: BoxProps & { trailing?: ReactNode; icon?: ReactNode; type?: "radio" | "checkbox" }) {
  return (
    <label className={cn("group relative block cursor-pointer", className)}>
      <input type={type} className="peer sr-only" {...input} />
      <span className="flex min-h-12 items-center gap-3 rounded-input border border-border bg-card px-3.5 py-2.5 transition-colors peer-checked:border-2 peer-checked:border-primary peer-checked:bg-mint/50 peer-checked:px-[13px] peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2 peer-disabled:cursor-not-allowed peer-disabled:opacity-50">
        {type === "radio" ? (
          <span
            aria-hidden
            className="flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-field-border bg-card group-has-checked:border-primary after:size-2.5 after:rounded-full after:bg-primary after:opacity-0 group-has-checked:after:opacity-100"
          />
        ) : null}
        {icon}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">{label}</span>
          {description ? <span className="block text-xs text-muted">{description}</span> : null}
        </span>
        {trailing ? <span className="shrink-0 text-xs text-muted">{trailing}</span> : null}
      </span>
    </label>
  );
}
