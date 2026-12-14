import { one, query } from "@/lib/db";
import { sendAlert } from "@/lib/notify";

export const KINDS: Record<string, string> = {
  no_cayo: "No cayó el producto",
  atascado: "Se quedó atascado",
  cobro: "Me cobró y no recibí nada / cobro de más",
  equivocado: "Salió otro producto",
  pantalla: "La pantalla o el pago no funciona",
  otro: "Otro problema",
};

export type IncidentIn = {
  machineId: number | null;
  source: "cliente" | "maquina";
  kind: string;
  orderRef?: string | null;
  contact?: string;
  message?: string;
  amount?: number;
  ip?: string;
  /** Nota automatica (p.ej. "el sensor dice que cayo todo"): se guarda en notas y va en el aviso. */
  flag?: string;
};

const BASE = process.env.PUBLIC_URL || "https://primeplug-panel.vercel.app";

export async function createIncident(i: IncidentIn): Promise<number> {
  const row = await one<{ id: number }>(
    `INSERT INTO incidents (machine_id, source, kind, order_ref, contact, message, amount, ip, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [
      i.machineId,
      i.source,
      i.kind.slice(0, 40),
      i.orderRef ? i.orderRef.slice(0, 80) : null,
      (i.contact ?? "").slice(0, 120),
      (i.message ?? "").slice(0, 1000),
      Math.max(0, Number(i.amount) || 0),
      (i.ip ?? "").slice(0, 60),
      i.flag ?? "",
    ]
  );
  const m = i.machineId
    ? await one<{ name: string; location: string | null }>("SELECT name, location FROM machines WHERE id = $1", [i.machineId]).catch(
        () => null
      )
    : null;
  const lines = [
    i.source === "maquina" ? "⚠️ PRIMEPLUG: la máquina detectó un fallo" : "📩 PRIMEPLUG: un cliente avisa de un problema",
    `Máquina: ${m?.name ?? "desconocida"}${m?.location ? ` (${m.location})` : ""}`,
    `Qué pasa: ${KINDS[i.kind] ?? i.kind}`,
    i.amount ? `Importe: ${Number(i.amount).toFixed(2).replace(".", ",")} €` : "",
    i.orderRef ? `Pedido: ${i.orderRef}` : "",
    i.message ? `Mensaje: ${i.message}` : "",
    i.contact ? `Contacto: ${i.contact}` : "",
    i.flag ? `⚠️ ${i.flag}` : "",
    `Ver: ${BASE}/incidencias`,
  ].filter(Boolean);
  await sendAlert(lines.join("\n"));
  return row!.id;
}

export type IncidentRow = {
  id: number;
  created_at: string;
  machine_name: string | null;
  source: string;
  kind: string;
  order_ref: string | null;
  contact: string;
  message: string;
  amount: string;
  status: string;
  notes: string;
};

export async function listIncidents(onlyOpen: boolean, limit = 100) {
  return query<IncidentRow>(
    `SELECT i.id, i.created_at, m.name AS machine_name, i.source, i.kind, i.order_ref, i.contact, i.message,
            i.amount::text, i.status, i.notes
       FROM incidents i LEFT JOIN machines m ON m.id = i.machine_id
      ${onlyOpen ? "WHERE i.status = 'abierta'" : ""}
      ORDER BY i.created_at DESC LIMIT ${Number(limit)}`
  );
}

export type SaleLine = { order_ref: string; product_name: string; lane: number | null; price: string; result: string; created_at: string };

/** Lo que registro la maquina (sensor de caida) para cada compra, para comparar con lo que dice el cliente. */
export async function salesByRef(refs: string[]): Promise<Map<string, SaleLine[]>> {
  const map = new Map<string, SaleLine[]>();
  const uniq = [...new Set(refs.filter(Boolean))];
  if (!uniq.length) return map;
  const rows = await query<SaleLine>(
    `SELECT coalesce(order_ref, client_id) AS order_ref, product_name, lane, price::text, result, created_at
       FROM sales WHERE order_ref = ANY($1) OR client_id = ANY($1) ORDER BY id`,
    [uniq]
  );
  for (const r of rows) map.set(r.order_ref, [...(map.get(r.order_ref) ?? []), r]);
  return map;
}
