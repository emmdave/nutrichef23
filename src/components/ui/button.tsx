import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "accent" | "dark" | "danger" | "ghost" | "link";
export type ButtonSize = "sm" | "md" | "lg" | "xl";

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60 aria-disabled:pointer-events-none aria-disabled:opacity-60";

const variants: Record<ButtonVariant, string> = {
  // Main green action: Pay, Accept delivery, Verify and continue.
  primary: "bg-primary text-primary-foreground hover:bg-primary/90",
  // White with a border: Decline, Log out, Schedule for later.
  secondary: "border border-border bg-card text-ink hover:bg-background",
  // Bright green on dark green: Get started, Withdraw.
  accent: "bg-bright-green text-[#0b2a1c] hover:bg-bright-green/90 focus-visible:ring-bright-green focus-visible:ring-offset-forest",
  // Near-black: Navigate, Start blending, selected filter.
  dark: "bg-ink text-white hover:bg-ink/90",
  // Red outline: Reject, Cancel & refund.
  danger: "border border-border bg-card text-danger hover:bg-danger-soft",
  // No box: Edit my application, Delete account.
  ghost: "text-primary hover:bg-mint",
  link: "h-auto px-0 text-primary underline-offset-4 hover:underline",
};

// Heights from the canvas: 34 (table actions), 40 (card actions), 48 (in-card), 56 (screen CTA).
const sizes: Record<ButtonSize, string> = {
  sm: "min-h-[34px] rounded-[10px] px-3 text-xs",
  md: "min-h-10 rounded-input px-4 text-[13px]",
  lg: "min-h-12 rounded-button px-4 text-sm",
  xl: "min-h-14 rounded-cta px-5 text-base",
};

export type ButtonStyle = { variant?: ButtonVariant; size?: ButtonSize; block?: boolean; className?: string };

/** Class names for anything that should look like a button (links, form submit buttons). */
export function buttonClasses({ variant = "primary", size = "lg", block = false, className }: ButtonStyle = {}) {
  return cn(base, variants[variant], variant === "link" ? "" : sizes[size], block && "w-full", className);
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  ButtonStyle & { loading?: boolean; icon?: ReactNode; iconEnd?: ReactNode };

export function Button({
  variant,
  size,
  block,
  className,
  loading = false,
  icon,
  iconEnd,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, size, block, className })}
      {...rest}
    >
      {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
      {iconEnd}
    </button>
  );
}

type ButtonLinkProps = ComponentProps<typeof Link> & ButtonStyle & { icon?: ReactNode; iconEnd?: ReactNode };

/** A link styled as a button. Use for navigation; use Button for actions. */
export function ButtonLink({ variant, size, block, className, icon, iconEnd, children, ...rest }: ButtonLinkProps) {
  return (
    <Link className={buttonClasses({ variant, size, block, className })} {...rest}>
      {icon}
      {children}
      {iconEnd}
    </Link>
  );
}

export type IconButtonTone = "outline" | "plain" | "soft" | "primary";

const iconTones: Record<IconButtonTone, string> = {
  // Header buttons: notifications, cart, back, call rider.
  outline: "border border-border bg-card text-ink hover:bg-background",
  // On a photo: back / favourite over the cover image.
  plain: "bg-card text-ink hover:bg-background",
  // Nutri screens.
  soft: "bg-neutral-soft text-ink hover:bg-sunken",
  // Add-to-cart plus.
  primary: "bg-primary text-primary-foreground hover:bg-primary/90",
};

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  /** Read by screen readers; also shown as the tooltip. */
  label: string;
  tone?: IconButtonTone;
  size?: "sm" | "md";
  children: ReactNode;
};

export function iconButtonClasses({ tone = "outline", size = "md", className }: { tone?: IconButtonTone; size?: "sm" | "md"; className?: string } = {}) {
  return cn(
    "relative inline-flex shrink-0 items-center justify-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50",
    size === "md" ? "size-11 rounded-button" : "size-9 rounded-input",
    iconTones[tone],
    className,
  );
}

/** Square icon-only button (44px, or 36px for "sm"). */
export function IconButton({ label, tone, size, className, type = "button", children, ...rest }: IconButtonProps) {
  return (
    <button type={type} aria-label={label} title={label} className={iconButtonClasses({ tone, size, className })} {...rest}>
      {children}
    </button>
  );
}

/** Icon-only link with the same look as IconButton. */
export function IconLink({
  label,
  tone,
  size,
  className,
  children,
  ...rest
}: Omit<ComponentProps<typeof Link>, "children"> & { label: string; tone?: IconButtonTone; size?: "sm" | "md"; children: ReactNode }) {
  return (
    <Link aria-label={label} title={label} className={iconButtonClasses({ tone, size, className })} {...rest}>
      {children}
    </Link>
  );
}
