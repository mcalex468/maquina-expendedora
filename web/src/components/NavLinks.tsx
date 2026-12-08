"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./Icon";

export function NavLinks({ links }: { links: { href: string; label: string; icon: IconName }[] }) {
  const path = usePathname();
  return (
    <ul className="space-y-0.5">
      {links.map((l) => {
        const active = l.href === "/" ? path === "/" : path === l.href || path.startsWith(l.href + "/");
        return (
          <li key={l.href}>
            <Link
              href={l.href}
              onClick={(e) => {
                // cierra el menu movil al navegar
                (e.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open");
              }}
              className={`flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] transition ${
                active ? "bg-black/[0.06] font-semibold text-ink" : "text-ink-3 hover:bg-black/[0.035] hover:text-ink"
              }`}
            >
              <Icon name={l.icon} className={active ? "text-brand-500" : ""} />
              {l.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
