export type SectionKey =
  | "inicio"
  | "stock"
  | "productos"
  | "ofertas"
  | "categorias"
  | "pedidos"
  | "incidencias"
  | "analisis"
  | "maquinas"
  | "anuncios"
  | "appvisual"
  | "usuarios";

import type { IconName } from "@/components/Icon";

export type Section = { key: SectionKey; label: string; href: string; icon: IconName; adminOnly?: boolean };

export const SECTIONS: Section[] = [
  { key: "inicio", label: "Inicio", href: "/", icon: "house" },
  { key: "stock", label: "Stock de máquina", href: "/stock", icon: "package" },
  { key: "productos", label: "Productos", href: "/productos", icon: "bag" },
  { key: "ofertas", label: "Ofertas", href: "/ofertas", icon: "offer" },
  { key: "categorias", label: "Categorías", href: "/categorias", icon: "tags" },
  { key: "pedidos", label: "Pedidos", href: "/pedidos", icon: "receipt" },
  { key: "incidencias", label: "Incidencias", href: "/incidencias", icon: "alert" },
  { key: "analisis", label: "Análisis", href: "/analisis", icon: "chart" },
  { key: "anuncios", label: "Anuncios", href: "/anuncios", icon: "images" },
  { key: "appvisual", label: "App visual", href: "/app-visual", icon: "palette" },
  { key: "maquinas", label: "Máquinas", href: "/maquinas", icon: "monitor" },
  { key: "usuarios", label: "Usuarios", href: "/usuarios", icon: "users", adminOnly: true },
];

/** Secciones que puede tener un reponedor (las marca el admin). */
export const ASSIGNABLE = SECTIONS.filter((s) => !s.adminOnly);

export const DEFAULT_REPONEDOR: SectionKey[] = ["inicio", "stock", "pedidos", "incidencias"];
