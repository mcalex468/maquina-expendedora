export type SectionKey =
  | "inicio"
  | "stock"
  | "productos"
  | "categorias"
  | "pedidos"
  | "maquinas"
  | "usuarios";

export type Section = { key: SectionKey; label: string; href: string; icon: string; adminOnly?: boolean };

export const SECTIONS: Section[] = [
  { key: "inicio", label: "Inicio", href: "/", icon: "🏠" },
  { key: "stock", label: "Stock de máquina", href: "/stock", icon: "📦" },
  { key: "productos", label: "Productos", href: "/productos", icon: "🛍️" },
  { key: "categorias", label: "Categorías", href: "/categorias", icon: "🏷️" },
  { key: "pedidos", label: "Pedidos", href: "/pedidos", icon: "🧾" },
  { key: "maquinas", label: "Máquinas", href: "/maquinas", icon: "🖥️" },
  { key: "usuarios", label: "Usuarios", href: "/usuarios", icon: "👥", adminOnly: true },
];

/** Secciones que puede tener un reponedor (las marca el admin). */
export const ASSIGNABLE = SECTIONS.filter((s) => !s.adminOnly);

export const DEFAULT_REPONEDOR: SectionKey[] = ["inicio", "stock", "pedidos"];
