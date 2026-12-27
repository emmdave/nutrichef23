import type { ReactNode, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/**
 * Admin table pieces. Wraps the table so it scrolls sideways on small screens
 * instead of pushing the page wider. Give `label` so screen readers name the table.
 */
export function DataTable({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("relative overflow-x-auto", className)}>
      <table className="w-full border-collapse text-[13px]">
        <caption className="sr-only">{label}</caption>
        {children}
      </table>
    </div>
  );
}

export function Th({ className, ...rest }: ThHTMLAttributes<HTMLTableCellElement>) {
  return <th scope="col" className={cn("border-b border-border px-3.5 py-2.5 text-left text-xs font-bold whitespace-nowrap text-muted", className)} {...rest} />;
}

export function Td({ className, ...rest }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("border-b border-divider px-3.5 py-3 align-middle whitespace-nowrap text-ink", className)} {...rest} />;
}

/** Table row; `highlight` tints a row that needs attention or is selected. */
export function Tr({ highlight, className, children }: { highlight?: "selected" | "attention"; className?: string; children: ReactNode }) {
  return (
    <tr className={cn("[&:last-child>td]:border-b-0", highlight === "selected" && "bg-mint/40", highlight === "attention" && "bg-orange-soft/60", className)}>
      {children}
    </tr>
  );
}
