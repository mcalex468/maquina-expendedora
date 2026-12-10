/** Estilos de la pantalla de la maquina. La app Android recibe estos colores al sincronizar. */
export type Theme = {
  key: string;
  name: string;
  description: string;
  dark: boolean;
  colors: {
    background: string;
    surface: string; // tarjetas de producto
    text: string;
    muted: string;
    accent: string; // precios, detalles
    button: string; // boton principal
    buttonText: string;
  };
};

export const THEMES: Theme[] = [
  {
    key: "primeplug",
    name: "PRIMEPLUG",
    description: "Morado noche con rosa neón, igual que los anuncios y el logo.",
    dark: true,
    colors: { background: "#0e0a1f", surface: "#1d1638", text: "#ffffff", muted: "#b3a9d9", accent: "#ff5aaa", button: "#ff2d87", buttonText: "#ffffff" },
  },
  {
    key: "noche",
    name: "Noche morada",
    description: "El estilo PRIMEPLUG de siempre: fondo oscuro y morado.",
    dark: true,
    colors: { background: "#14102a", surface: "#231c45", text: "#ffffff", muted: "#a9a3c7", accent: "#b98cff", button: "#7b3fe4", buttonText: "#ffffff" },
  },
  {
    key: "claro",
    name: "Claro",
    description: "Blanco y gris, limpio como una tienda de Apple.",
    dark: false,
    colors: { background: "#f5f5f7", surface: "#ffffff", text: "#1d1d1f", muted: "#6e6e73", accent: "#7b3fe4", button: "#1d1d1f", buttonText: "#ffffff" },
  },
  {
    key: "grafito",
    name: "Grafito",
    description: "Negro elegante con azul, ideal de noche.",
    dark: true,
    colors: { background: "#0b0b0f", surface: "#1c1c22", text: "#f5f5f7", muted: "#8e8e93", accent: "#0a84ff", button: "#0a84ff", buttonText: "#ffffff" },
  },
  {
    key: "neon",
    name: "Neón fiesta",
    description: "Rosa y cian sobre negro, para ambiente de fiesta.",
    dark: true,
    colors: { background: "#07050f", surface: "#16102c", text: "#ffffff", muted: "#b4a9d6", accent: "#22e3ff", button: "#ff2bd6", buttonText: "#ffffff" },
  },
  {
    key: "fresco",
    name: "Fresco",
    description: "Verde menta y blanco, luminoso y amable.",
    dark: false,
    colors: { background: "#f2faf6", surface: "#ffffff", text: "#0f2a1d", muted: "#5b7a6a", accent: "#0f9d6b", button: "#0f766e", buttonText: "#ffffff" },
  },
];

export const themeByKey = (k?: string) => THEMES.find((t) => t.key === k) ?? THEMES[0];

export type Layout = "carrusel" | "cuadricula" | "escaparate" | "filas";

export const LAYOUTS: { key: Layout; name: string; description: string }[] = [
  { key: "carrusel", name: "Carrusel", description: "Una fila de productos que se desliza." },
  { key: "cuadricula", name: "Cuadrícula", description: "Todos los productos a la vista." },
  { key: "escaparate", name: "Escaparate", description: "Un producto grande que va cambiando." },
  { key: "filas", name: "Filas por categoría", description: "Una fila por categoría, como en las plataformas de vídeo." },
];

/** Ajustes visuales de una maquina (se guardan en machines.ui). */
export type AppVisual = {
  theme: string;
  nightTheme: string;
  allowNightToggle: boolean;
  layout: Layout;
  autoMove: boolean;
  moveSpeed: "lento" | "normal" | "rapido";
  allowCart: boolean;
  maxCartItems: number;
  showCategories: boolean;
  logoUrl: string;
  footerImageUrl: string;
  welcome: string;
  footer: string;
  instagram: string;
  website: string;
  reviews: string;
  idleSeconds: number;
};

export function readVisual(ui: Record<string, unknown> | null | undefined): AppVisual {
  const u = ui ?? {};
  const s = (k: string, d = "") => (typeof u[k] === "string" ? (u[k] as string) : d);
  return {
    theme: s("theme", "noche"),
    nightTheme: s("nightTheme", "grafito"),
    allowNightToggle: u.allowNightToggle !== false,
    layout: LAYOUTS.some((l) => l.key === u.layout) ? (u.layout as Layout) : "carrusel",
    autoMove: u.autoMove !== false,
    moveSpeed: u.moveSpeed === "lento" || u.moveSpeed === "rapido" ? u.moveSpeed : "normal",
    allowCart: u.allowCart !== false,
    maxCartItems: Math.min(10, Math.max(1, Number(u.maxCartItems) || 5)),
    showCategories: u.showCategories !== false,
    logoUrl: s("logoUrl"),
    footerImageUrl: s("footerImageUrl"),
    welcome: s("welcome", "Bienvenido a PRIMEPLUG"),
    footer: s("footer"),
    instagram: s("instagram"),
    website: s("website"),
    reviews: s("reviews"),
    idleSeconds: Math.min(600, Math.max(10, Number(u.idleSeconds) || 45)),
  };
}
