import { one, query } from "@/lib/db";

/** Descuento por comprar varios productos en la cesta (no se acumula con packs). */
export type QtyDiscount = { enabled: boolean; tiers: { min: number; pct: number }[] };

export const DEFAULT_QTY: QtyDiscount = { enabled: false, tiers: [{ min: 2, pct: 5 }, { min: 3, pct: 10 }] };

export function readQty(raw: unknown): QtyDiscount {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const tiers = Array.isArray(r.tiers)
    ? (r.tiers as { min: unknown; pct: unknown }[])
        .map((t) => ({ min: Math.round(Number(t.min)), pct: Math.round(Number(t.pct) * 10) / 10 }))
        .filter((t) => t.min >= 2 && t.pct > 0 && t.pct < 100)
        .sort((a, b) => a.min - b.min)
    : DEFAULT_QTY.tiers;
  return { enabled: !!r.enabled, tiers };
}

export async function getQtyDiscount(): Promise<QtyDiscount> {
  const row = await one<{ value: string }>("SELECT value FROM app_settings WHERE key = 'qty_discount'");
  try {
    return readQty(row ? JSON.parse(row.value) : DEFAULT_QTY);
  } catch {
    return DEFAULT_QTY;
  }
}

export async function setQtyDiscount(d: QtyDiscount) {
  await query(
    "INSERT INTO app_settings (key, value) VALUES ('qty_discount', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
    [JSON.stringify(readQty(d))]
  );
}
