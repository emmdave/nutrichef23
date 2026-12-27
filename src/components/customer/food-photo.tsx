import Image from "next/image";
import { UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/cn";
import { supabaseUrl } from "@/lib/supabase/env";

// Warm tints from the design canvas, used while a chef has no photo.
const TINTS = ["bg-[#ead9c2]", "bg-[#d9e4cf]", "bg-[#f1e4c6]", "bg-[#e6dccf]"];

function tintFor(seed: string) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
}

/** Only photos in our own Supabase Storage are shown; anything else falls back to the tint. */
export function isOwnPhoto(src: string | null | undefined): src is string {
  if (!src || !supabaseUrl) return false;
  try {
    const url = new URL(src);
    return url.origin === new URL(supabaseUrl).origin && url.pathname.startsWith("/storage/v1/object/public/");
  } catch {
    return false;
  }
}

/**
 * A dish or kitchen photo that fills its box. Give the box its size with className.
 * `seed` (an id) picks the placeholder tint so neighbours differ.
 */
export function FoodPhoto({
  src,
  alt,
  seed,
  sizes,
  priority = false,
  className,
  iconClassName,
  tint,
}: {
  src: string | null | undefined;
  alt: string;
  seed: string;
  sizes: string;
  priority?: boolean;
  className?: string;
  iconClassName?: string;
  /** Placeholder colour class to use instead of the warm tints (Fruit & Blend pastels). */
  tint?: string;
}) {
  return (
    <div className={cn("relative overflow-hidden", isOwnPhoto(src) ? "bg-sunken" : (tint ?? tintFor(seed)), className)}>
      {isOwnPhoto(src) ? (
        <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover" />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center text-ink/25">
          <UtensilsCrossed className={cn("size-6", iconClassName)} aria-hidden />
        </span>
      )}
    </div>
  );
}
