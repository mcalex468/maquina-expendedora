"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({ links }: { links: { href: string; label: string; icon: string }[] }) {
  const path = usePathname();
  return (
    <ul className="space-y-1">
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
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                active ? "bg-brand-500 text-white" : "text-brand-100 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span aria-hidden>{l.icon}</span>
              {l.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
