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
    description: "Morado noche con rosa neón, como el logo y los anuncios.",
    dark: true,
    colors: { background: "#0e0a1f", surface: "#1d1638", text: "#ffffff", muted: "#b3a9d9", accent: "#ff5aaa", button: "#ff2d87", buttonText: "#ffffff" },
  },
  {
    key: "morado-noche",
    name: "Morado tecnológico",
    description: "Índigo oscuro con violeta. Moderno y tranquilo.",
    dark: true,
    colors: { background: "#1e1b4b", surface: "#2b2768", text: "#f3f0ff", muted: "#c4bcf5", accent: "#a78bfa", button: "#8b5cf6", buttonText: "#ffffff" },
  },
  {
    key: "petroleo",
    name: "Petróleo",
    description: "Azul petróleo oscuro con verde agua.",
    dark: true,
    colors: { background: "#12343f", surface: "#1f4e5f", text: "#ffffff", muted: "#a0d8d0", accent: "#7fe0d0", button: "#3aa394", buttonText: "#ffffff" },
  },
  {
    key: "morado-claro",
    name: "Lavanda",
    description: "Blanco lavanda con violeta. Luminoso y limpio.",
    dark: false,
    colors: { background: "#f3f0ff", surface: "#ffffff", text: "#1e1b4b", muted: "#6b6699", accent: "#7c3aed", button: "#5b21b6", buttonText: "#ffffff" },
  },
  {
    key: "menta",
    name: "Salud y bienestar",
    description: "Verde agua y blanco. Fresco y amable.",
    dark: false,
    colors: { background: "#e8f5f3", surface: "#ffffff", text: "#1f4e5f", muted: "#5d8590", accent: "#2f9c8c", button: "#1f4e5f", buttonText: "#ffffff" },
  },
];

/** Nombres antiguos -> estilo nuevo (para maquinas ya configuradas). */
const OLD_THEMES: Record<string, string> = { noche: "morado-noche", claro: "morado-claro", grafito: "petroleo", neon: "primeplug", fresco: "menta" };
export const themeKey = (k?: string) => (k && OLD_THEMES[k]) || (THEMES.some((t) => t.key === k) ? k! : "primeplug");
export const themeByKey = (k?: string) => THEMES.find((t) => t.key === themeKey(k)) ?? THEMES[0];

export type Layout = "cuadricula" | "dosfilas" | "fila";

export const LAYOUTS: { key: Layout; name: string; description: string }[] = [
  { key: "cuadricula", name: "Cuadrícula de 9", description: "3 × 3 productos a la vista. Si hay más, baja sola despacio." },
  { key: "dosfilas", name: "Dos filas", description: "Dos filas de productos que se deslizan de lado." },
  { key: "fila", name: "Una fila grande", description: "Productos grandes, uno tras otro, que pasan solos." },
];
const OLD_LAYOUTS: Record<string, Layout> = { carrusel: "fila", escaparate: "fila", filas: "dosfilas" };
export const layoutKey = (k: unknown): Layout =>
  LAYOUTS.some((l) => l.key === k) ? (k as Layout) : OLD_LAYOUTS[String(k)] ?? "cuadricula";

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
  footerLogoUrl: string; // logo pequeno del pie (centro)
  logoTint: boolean; // pintar los logos del color del texto (para logos de un solo color)
  footerImageUrl: string;
  welcome: string;
  footer: string;
  instagram: string;
  website: string;
  reviews: string; // enlace del QR del pie (Linktree, Instagram, resenas...)
  qrLabel: string;
  // Datos legales obligatorios en la maquina (Ley 7/1996 art. 50; Codi de consum art. 224-2)
  legalName: string;
  legalNif: string;
  legalAddress: string;
  legalPhone: string;
  idleSeconds: number;
  bannerSeconds: number;
};

export function readVisual(ui: Record<string, unknown> | null | undefined): AppVisual {
  const u = ui ?? {};
  const s = (k: string, d = "") => (typeof u[k] === "string" ? (u[k] as string) : d);
  return {
    theme: themeKey(s("theme", "primeplug")),
    nightTheme: themeKey(s("nightTheme", "morado-noche")),
    allowNightToggle: u.allowNightToggle !== false,
    layout: layoutKey(u.layout),
    autoMove: u.autoMove !== false,
    moveSpeed: u.moveSpeed === "lento" || u.moveSpeed === "rapido" ? u.moveSpeed : "normal",
    allowCart: u.allowCart !== false,
    maxCartItems: Math.min(15, Math.max(1, Number(u.maxCartItems) || 5)),
    showCategories: u.showCategories !== false,
    logoUrl: s("logoUrl"),
    footerLogoUrl: s("footerLogoUrl"),
    logoTint: u.logoTint !== false,
    footerImageUrl: s("footerImageUrl"),
    welcome: s("welcome", "Bienvenido a PRIMEPLUG"),
    footer: s("footer"),
    instagram: s("instagram"),
    website: s("website"),
    reviews: s("reviews"),
    qrLabel: s("qrLabel", "Síguenos"),
    legalName: s("legalName", "PRIMEPLUG TECH SOLUTIONS S.L."),
    legalNif: s("legalNif"),
    legalAddress: s("legalAddress", "C/ Lepant, 270, bajos"),
    legalPhone: s("legalPhone", "602 626 584"),
    idleSeconds: Math.min(600, Math.max(10, Number(u.idleSeconds) || 45)),
    bannerSeconds: Math.min(60, Math.max(3, Number(u.bannerSeconds) || 6)),
  };
}
