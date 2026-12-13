"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { requireSection } from "@/lib/auth";
import { getNotify, sendAlert, setNotify } from "@/lib/notify";
import { setStockAlert } from "@/lib/stockAlert";
import { redirect } from "next/navigation";

export async function setStatus(form: FormData) {
  await requireSection("incidencias");
  const st = form.get("status") === "resuelta" ? "resuelta" : "abierta";
  await query("UPDATE incidents SET status = $2 WHERE id = $1", [Number(form.get("id")), st]);
  revalidatePath("/incidencias");
}

export async function saveNotes(form: FormData) {
  await requireSection("incidencias");
  await query("UPDATE incidents SET notes = $2 WHERE id = $1", [Number(form.get("id")), String(form.get("notes") ?? "").slice(0, 1000)]);
  revalidatePath("/incidencias");
}

export type NotifyState = { ok?: string; error?: string } | undefined;

/** Guarda los canales de aviso. Un campo vacio deja el valor que ya habia (para no tener que volver a pegar secretos). */
export async function saveNotify(_: NotifyState, form: FormData): Promise<NotifyState> {
  const user = await requireSection("incidencias");
  if (user.role !== "admin") return { error: "Solo el administrador puede cambiar los avisos." };
  const cur = await getNotify();
  const v = (k: string) => String(form.get(k) ?? "").trim();
  const next = {
    telegramToken: v("telegramToken") || cur.telegramToken,
    telegramChat: v("telegramChat") || cur.telegramChat,
    waPhone: v("waPhone") || cur.waPhone,
    waKey: v("waKey") || cur.waKey,
  };
  if (form.get("clearTelegram")) { next.telegramToken = ""; next.telegramChat = ""; }
  if (form.get("clearWa")) { next.waPhone = ""; next.waKey = ""; }
  await setNotify(next);
  if (form.get("test")) {
    const r = await sendAlert("✅ PRIMEPLUG: mensaje de prueba. Los avisos de incidencias llegarán aquí.");
    const parts = [
      r.telegram === null ? null : `Telegram: ${r.telegram ? "enviado" : "ha fallado"}`,
      r.whatsapp === null ? null : `WhatsApp: ${r.whatsapp ? "enviado" : "ha fallado"}`,
    ].filter(Boolean);
    revalidatePath("/incidencias");
    return parts.length ? { ok: `Guardado. ${parts.join(" · ")}` } : { error: "Guardado, pero no hay ningún canal completo para probar." };
  }
  revalidatePath("/incidencias");
  return { ok: "Guardado." };
}

/** Aviso de stock bajo (solo admin). */
export async function saveStockAlert(form: FormData) {
  const user = await requireSection("incidencias");
  if (user.role !== "admin") return;
  await setStockAlert({
    enabled: form.get("enabled") === "on",
    percent: Math.min(90, Math.max(0, Number(form.get("percent")) || 0)),
    min: Math.min(50, Math.max(0, Number(form.get("min")) || 0)),
  });
  revalidatePath("/incidencias");
  redirect("/incidencias?stock=1");
}
