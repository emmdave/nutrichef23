import { cn } from "@/lib/cn";

const sizes = { sm: "size-8 text-xs", md: "size-10 text-[13px]", lg: "size-14 text-lg", xl: "size-16 text-xl" };
const tones = {
  primary: "bg-primary text-white",
  mint: "bg-mint text-primary",
  dark: "bg-ink text-white",
  attention: "bg-attention-soft text-attention-ink",
  neutral: "bg-neutral-soft text-ink",
};

/** Two letters from a name: "Amara Obi" → "AO". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return ((parts[0][0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/**
 * Round initials badge for people and kitchens. No photo upload yet; when profile photos land,
 * add an `src` prop here rather than a new component.
 */
export function Avatar({
  name,
  size = "md",
  tone = "primary",
  shape = "circle",
  className,
}: {
  name: string;
  size?: keyof typeof sizes;
  tone?: keyof typeof tones;
  /** "rounded" for the dietitian card's square-ish badge. */
  shape?: "circle" | "rounded";
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center font-extrabold",
        shape === "circle" ? "rounded-full" : "rounded-button",
        sizes[size],
        tones[tone],
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
