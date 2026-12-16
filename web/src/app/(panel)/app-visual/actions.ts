"use server";

import { revalidatePath } from "next/cache";
import { requireSection } from "@/lib/auth";
import { query } from "@/lib/db";
import { layoutKey, themeKey, type AppVisual } from "@/lib/themes";
import { changed } from "@/lib/changed";

const url = (v: string) => (/^https:\/\//.test(v.trim()) ? v.trim().slice(0, 500) : "");
const text = (v: string, n = 120) => String(v ?? "").trim().slice(0, n);

export async function saveVisual(machineId: number, v: AppVisual) {
  await requireSection("appvisual");
  const clean: AppVisual = {
    theme: themeKey(v.theme),
    nightTheme: themeKey(v.nightTheme),
    allowNightToggle: !!v.allowNightToggle,
    layout: layoutKey(v.layout),
    autoMove: !!v.autoMove,
    moveSpeed: v.moveSpeed === "lento" || v.moveSpeed === "rapido" ? v.moveSpeed : "normal",
    allowCart: !!v.allowCart,
    maxCartItems: Math.min(15, Math.max(1, Math.round(Number(v.maxCartItems) || 5))),
    showCategories: !!v.showCategories,
    logoUrl: url(v.logoUrl),
    footerLogoUrl: url(v.footerLogoUrl),
    logoTint: !!v.logoTint,
    footerImageUrl: url(v.footerImageUrl),
    welcome: text(v.welcome),
    footer: text(v.footer),
    instagram: text(v.instagram, 60),
    website: url(v.website) || text(v.website, 120),
    reviews: url(v.reviews),
    qrLabel: text(v.qrLabel, 30),
    legalName: text(v.legalName, 80),
    legalNif: text(v.legalNif, 20),
    legalAddress: text(v.legalAddress, 140),
    legalPhone: text(v.legalPhone, 30),
    idleSeconds: Math.min(600, Math.max(10, Math.round(Number(v.idleSeconds) || 45))),
    bannerSeconds: Math.min(60, Math.max(3, Math.round(Number(v.bannerSeconds) || 6))),
  };
  await query("UPDATE machines SET ui = ui || $1::jsonb WHERE id = $2", [JSON.stringify(clean), machineId]);
  changed();
  revalidatePath("/app-visual");
  revalidatePath("/anuncios");
}
