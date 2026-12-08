"use server";

import { revalidatePath } from "next/cache";
import { requireSection } from "@/lib/auth";
import { query } from "@/lib/db";
import { LAYOUTS, THEMES, type AppVisual } from "@/lib/themes";

const url = (v: string) => (/^https:\/\//.test(v.trim()) ? v.trim().slice(0, 500) : "");
const text = (v: string, n = 120) => String(v ?? "").trim().slice(0, n);

export async function saveVisual(machineId: number, v: AppVisual) {
  await requireSection("appvisual");
  const keys = THEMES.map((t) => t.key);
  const clean: AppVisual = {
    theme: keys.includes(v.theme) ? v.theme : "noche",
    nightTheme: keys.includes(v.nightTheme) ? v.nightTheme : "grafito",
    allowNightToggle: !!v.allowNightToggle,
    layout: LAYOUTS.some((l) => l.key === v.layout) ? v.layout : "carrusel",
    autoMove: !!v.autoMove,
    moveSpeed: v.moveSpeed === "lento" || v.moveSpeed === "rapido" ? v.moveSpeed : "normal",
    allowCart: !!v.allowCart,
    maxCartItems: Math.min(10, Math.max(1, Math.round(Number(v.maxCartItems) || 5))),
    showCategories: !!v.showCategories,
    logoUrl: url(v.logoUrl),
    footerImageUrl: url(v.footerImageUrl),
    welcome: text(v.welcome),
    footer: text(v.footer),
    instagram: text(v.instagram, 60),
    website: url(v.website) || text(v.website, 120),
    reviews: url(v.reviews),
    idleSeconds: Math.min(600, Math.max(10, Math.round(Number(v.idleSeconds) || 45))),
  };
  await query("UPDATE machines SET ui = ui || $1::jsonb WHERE id = $2", [JSON.stringify(clean), machineId]);
  revalidatePath("/app-visual");
  revalidatePath("/anuncios");
}
