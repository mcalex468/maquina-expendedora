"use server";

import { headers } from "next/headers";
import { one, query } from "@/lib/db";
import { createIncident, KINDS } from "@/lib/incidents";

export type ReportState = { ok?: boolean; error?: string } | undefined;

/** Aviso de un cliente desde el QR de la maquina (sin cuenta). Limitado por IP para evitar spam. */
export async function sendReport(_: ReportState, form: FormData): Promise<ReportState> {
  if (String(form.get("website") ?? "")) return { ok: true }; // trampa para bots
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "";
  const recent = await one<{ n: number }>(
    "SELECT count(*)::int AS n FROM incidents WHERE ip = $1 AND created_at > now() - interval '1 hour'",
    [ip]
  );
  if ((recent?.n ?? 0) >= 5) return { error: "Has enviado varios avisos seguidos. Inténtalo más tarde." };

  const kind = String(form.get("kind") ?? "");
  if (!KINDS[kind]) return { error: "Elige qué ha pasado." };
  const message = String(form.get("message") ?? "").trim();
  const contact = String(form.get("contact") ?? "").trim();
  if (!contact) return { error: "Déjanos un teléfono o email para poder devolverte el dinero." };

  const ref = String(form.get("r") ?? "").trim().slice(0, 80) || null;
  let machineId = Number(form.get("m")) || null;
  if (ref) {
    const s = await one<{ machine_id: number }>("SELECT machine_id FROM sales WHERE order_ref = $1 OR client_id = $1 LIMIT 1", [ref]);
    if (s) machineId = s.machine_id;
  }
  if (machineId) {
    const ok = await one("SELECT 1 FROM machines WHERE id = $1", [machineId]);
    if (!ok) machineId = null;
  }
  // Comparar con lo que registro el sensor de caida en esa compra
  let flag = "";
  if (ref) {
    const lines = await query<{ result: string }>("SELECT result FROM sales WHERE order_ref = $1 OR client_id = $1", [ref]);
    if (lines.length && lines.every((l) => l.result === "OK"))
      flag = "POSIBLE AVISO FALSO: el sensor registró que cayó todo en esta compra.";
    else if (!lines.length) flag = "No hay ninguna compra con ese código.";
  } else if (["no_cayo", "atascado", "cobro"].includes(kind)) {
    flag = "Aviso sin código de compra: comprueba en Pedidos si hubo algún fallo a esa hora.";
  }
  await createIncident({ machineId, source: "cliente", kind, orderRef: ref, contact, message, ip, flag });
  return { ok: true };
}
