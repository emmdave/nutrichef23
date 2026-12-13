"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ADMIN_SECTIONS, type AdminSection } from "@/lib/roles";
import { ADMIN_ICONS, isActive } from "./nav-config";

/** Admin section links. Shows only the sections this admin's sub-role may open. */
export function AdminNav({ sections }: { sections: AdminSection[] }) {
  const pathname = usePathname();
  return (
    <ul className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
      {sections.map((key) => {
        const { label, href } = ADMIN_SECTIONS[key];
        const Icon = ADMIN_ICONS[key];
        const active = isActive(pathname, href, key === "overview");
        return (
          <li key={key} className="shrink-0">
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-input px-3 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-bright-green ${
                active ? "bg-forest-active text-white" : "text-white/75 hover:bg-white/5 hover:text-white"
              }`}
            >
              <Icon className="size-[18px]" aria-hidden />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
