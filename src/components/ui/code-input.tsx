"use client";

import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";

/**
 * One box per digit, for the 6-digit sign-in code and the rider's 4-digit delivery code.
 * Typing moves forward, Backspace moves back, and pasting a whole code fills every box.
 */
export function CodeInput({
  length,
  value,
  onChange,
  label,
  name,
  invalid = false,
  disabled = false,
  autoFocus = false,
  className,
}: {
  length: 4 | 6;
  value: string;
  onChange: (value: string) => void;
  /** Says what the code is, e.g. "Delivery code". Each box is read as "Delivery code, digit 2 of 4". */
  label: string;
  /** Adds a hidden input with the full code, for plain form posts. */
  name?: string;
  invalid?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  function setAt(index: number, digit: string) {
    const next = digits.slice();
    next[index] = digit;
    onChange(next.join("").slice(0, length));
  }

  function focus(index: number) {
    refs.current[Math.max(0, Math.min(length - 1, index))]?.focus();
  }

  function onInput(index: number, raw: string) {
    const clean = raw.replace(/\D/g, "");
    if (!clean) return setAt(index, "");
    if (clean.length > 1) return fill(clean, index);
    setAt(index, clean);
    focus(index + 1);
  }

  function fill(clean: string, from = 0) {
    const next = digits.slice();
    for (let i = 0; i < clean.length && from + i < length; i++) next[from + i] = clean[i];
    onChange(next.join(""));
    focus(Math.min(length - 1, from + clean.length));
  }

  function onKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      e.preventDefault();
      setAt(index - 1, "");
      focus(index - 1);
    } else if (e.key === "ArrowLeft") focus(index - 1);
    else if (e.key === "ArrowRight") focus(index + 1);
  }

  function onPaste(e: ClipboardEvent<HTMLInputElement>) {
    const clean = e.clipboardData.getData("text").replace(/\D/g, "");
    if (!clean) return;
    e.preventDefault();
    fill(clean.slice(0, length));
  }

  return (
    <div role="group" aria-label={label} className={cn("flex gap-2", length === 4 && "gap-3", className)}>
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={digit}
          onChange={(e) => onInput(i, e.target.value)}
          onKeyDown={(e) => onKeyDown(i, e)}
          onPaste={onPaste}
          onFocus={(e) => e.target.select()}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          // A code is at most `length` digits; allow a full paste into any box.
          maxLength={length}
          disabled={disabled}
          autoFocus={autoFocus && i === 0}
          aria-label={`${label}, digit ${i + 1} of ${length}`}
          aria-invalid={invalid || undefined}
          className={cn(
            "h-14 rounded-button border bg-card text-center text-[22px] font-extrabold text-ink outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60",
            length === 4 ? "w-[52px]" : "w-11 min-w-0 flex-1 sm:flex-none",
            invalid ? "border-danger" : digit ? "border-primary" : "border-field-border",
          )}
        />
      ))}
      {name ? <input type="hidden" name={name} value={value} /> : null}
    </div>
  );
}
