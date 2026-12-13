import "server-only";
import { one, query } from "./db";
import { sendAlert } from "./notify";

/** Aviso de stock bajo: cuando un carril baja de este nivel se manda un mensaje (una vez, hasta que se reponga). */
export type StockAlert = { enabled: boolean; percent: number; min: number };
const DEF: StockAlert = { enabled: true, percent: 20, min: 2 };

export async function getStockAlert(): Promise<StockAlert> {
  const row = await one<{ value: string }>("SELECT value FROM app_settings WHERE key = 'stock_alert'");
  try {
    const v = row ? JSON.parse(row.value) : {};
    return {
      enabled: v.enabled ?? DEF.enabled,
      percent: Math.min(90, Math.max(0, Number(v.percent ?? DEF.percent))),
      min: Math.min(50, Math.max(0, Number(v.min ?? DEF.min))),
    };
  } catch {
    return DEF;
  }
}

export async function setStockAlert(a: StockAlert) {
  await query(
    "INSERT INTO app_settings (key, value) VALUES ('stock_alert', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
    [JSON.stringify(a)]
  );
}

const BASE = process.env.PUBLIC_URL || "https://primeplug-panel.vercel.app";
const LIMIT = "GREATEST($2::int, CEIL(l.capacity * $3::numeric / 100))::int";

/** Revisa los carriles de una maquina: avisa de los que acaban de quedarse bajos y rearma los ya repuestos. */
export async function checkStock(machineId: number) {
  const cfg = await getStockAlert();
  // repuestos: se pueden volver a avisar la proxima vez
  await query(`UPDATE lanes l SET low_alert = false WHERE l.machine_id = $1 AND l.low_alert AND l.stock > ${LIMIT}`, [
    machineId,
    cfg.min,
    cfg.percent,
  ]);
  if (!cfg.enabled) return;
  const rows = await query<{ lane: number; stock: number; capacity: number; name: string | null; variant: string }>(
    `UPDATE lanes l SET low_alert = true
       FROM products p
      WHERE l.machine_id = $1 AND l.enabled AND l.product_id = p.id AND p.active AND NOT l.low_alert AND l.stock <= ${LIMIT}
      RETURNING l.lane, l.stock, l.capacity, p.name, l.variant`,
    [machineId, cfg.min, cfg.percent]
  );
  if (!rows.length) return;
  const m = await one<{ name: string; location: string | null }>("SELECT name, location FROM machines WHERE id = $1", [machineId]);
  rows.sort((a, b) => a.stock - b.stock || a.lane - b.lane);
  const lines = rows.map(
    (r) =>
      `• Carril ${r.lane}: ${r.name ?? "producto"}${r.variant ? ` ${r.variant}` : ""} → ${r.stock === 0 ? "AGOTADO" : `quedan ${r.stock} de ${r.capacity}`}`
  );
  await sendAlert(
    [`📦 PRIMEPLUG: hay que reponer en ${m?.name ?? "la máquina"}${m?.location ? ` (${m.location})` : ""}`, ...lines, `Ver stock: ${BASE}/stock`].join("\n")
  );
}
