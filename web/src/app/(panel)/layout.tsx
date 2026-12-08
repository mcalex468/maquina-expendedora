import Link from "next/link";
import { redirect } from "next/navigation";
import { can, getSession } from "@/lib/auth";
import { SECTIONS } from "@/lib/sections";
import { logout } from "../login/actions";
import { NavLinks } from "@/components/NavLinks";
import { Icon } from "@/components/Icon";
import { Wordmark } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await getSession();
  if (!user) redirect("/login");
  const links = SECTIONS.filter((s) => can(user, s.key)).map(({ href, label, icon }) => ({ href, label, icon }));
  const initials = user.name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const account = (
    <div className="flex items-center gap-3 border-t border-hairline/60 p-4">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-[13px] font-semibold text-white">
        {initials}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14px] font-medium">{user.name}</div>
        <div className="text-[12px] text-ink-4">{user.role === "admin" ? "Administrador" : "Reponedor"}</div>
      </div>
      <form action={logout}>
        <button className="rounded-full p-2 text-ink-4 transition hover:bg-black/[0.05] hover:text-ink" title="Cerrar sesión">
          <Icon name="logout" />
        </button>
      </form>
    </div>
  );

  return (
    <div className="min-h-screen md:flex">
      {/* Escritorio: barra lateral */}
      <aside className="glass sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-hairline/60 md:flex">
        <Link href="/" className="px-6 pb-6 pt-7">
          <Wordmark />
        </Link>
        <nav className="flex-1 overflow-y-auto px-3">
          <NavLinks links={links} />
        </nav>
        {account}
      </aside>

      {/* Movil: barra superior translucida con menu desplegable */}
      <details className="glass group sticky top-0 z-30 border-b border-hairline/60 md:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 [&::-webkit-details-marker]:hidden">
          <Wordmark />
          <span className="rounded-full p-2 text-ink-2 hover:bg-black/[0.05] group-open:bg-black/[0.06]">
            <Icon name="menu" size={20} />
          </span>
        </summary>
        {/* El menu se superpone al contenido en vez de empujarlo hacia abajo */}
        <div className="absolute inset-x-0 top-full max-h-[calc(100dvh-60px)] overflow-y-auto border-b border-hairline/60 bg-white shadow-lift">
          <nav className="px-3 py-3">
            <NavLinks links={links} />
          </nav>
          {account}
        </div>
      </details>

      <main className="min-w-0 flex-1 px-3.5 pb-10 pt-5 md:px-10 md:py-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
