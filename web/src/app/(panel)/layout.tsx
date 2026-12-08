import Link from "next/link";
import { redirect } from "next/navigation";
import { can, getSession } from "@/lib/auth";
import { SECTIONS } from "@/lib/sections";
import { logout } from "../login/actions";
import { NavLinks } from "@/components/NavLinks";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await getSession();
  if (!user) redirect("/login");
  const links = SECTIONS.filter((s) => can(user, s.key)).map(({ href, label, icon }) => ({ href, label, icon }));

  const footer = (
    <div className="border-t border-white/10 p-4 text-sm">
      <div className="font-semibold text-white">{user.name}</div>
      <div className="text-xs text-brand-200">{user.role === "admin" ? "Administrador" : "Reponedor"}</div>
      <form action={logout} className="mt-3">
        <button className="text-xs font-semibold text-brand-200 underline hover:text-white">Cerrar sesión</button>
      </form>
    </div>
  );

  return (
    <div className="min-h-screen md:flex">
      {/* Escritorio: barra lateral */}
      <aside className="hidden w-64 shrink-0 flex-col bg-brand-900 md:flex">
        <Link href="/" className="px-6 py-6 text-2xl font-black tracking-widest text-white">
          PRIMEPLUG
        </Link>
        <nav className="flex-1 px-3">
          <NavLinks links={links} />
        </nav>
        {footer}
      </aside>

      {/* Movil: barra superior con menu desplegable */}
      <details className="group sticky top-0 z-20 bg-brand-900 md:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3">
          <span className="text-xl font-black tracking-widest text-white">PRIMEPLUG</span>
          <span className="rounded-lg bg-white/10 px-3 py-1 text-sm font-semibold text-white">Menú</span>
        </summary>
        <nav className="px-3 pb-3">
          <NavLinks links={links} />
        </nav>
        {footer}
      </details>

      <main className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}
