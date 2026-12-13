import "server-only";
import { createHash } from "node:crypto";
import { query } from "./db";

/** Lo que devuelve la funcion Python /api/analisis (web/api/analisis.py). */
export type Analysis = {
  summary: {
    revenue: number;
    profit: number;
    units: number;
    orders: number;
    avg_ticket: number;
    per_day: number;
    tests_ignored: number;
    days: number;
  };
  top_products: {
    name: string;
    units: number;
    revenue: number;
    profit: number;
    margin: number;
    share: number;
    per_week: number;
    abc?: "A" | "B" | "C";
    next7?: number;
    trend?: "sube" | "baja" | "estable";
    trend_pct?: number;
  }[];
  top_packs: { name: string; sold: number; revenue: number }[];
  never_sold_packs: string[];
  hours: number[];
  weekdays: number[];
  pack_ideas: { products: string[]; together: number; confidence: number; lift: number; regular: number; price: number; text: string }[];
  forecast: { name: string; next7: number; trend_pct: number; trend: "sube" | "baja" | "estable" }[];
  engine: string;
  recommendations: { kind: "subir" | "bajar" | "revisar" | "pack"; name: string; text: string }[];
  restock: { machine: string; lane: number; name: string; stock: number; capacity: number; per_day: number; days_left: number | null }[];
  insights: string[];
  demo: boolean;
};

/** Reune las ventas, productos, packs y carriles del periodo para enviarlos al analisis en Python. */
export async function collectData(days: number) {
  const [products, offers, items, sales, lanes] = await Promise.all([
    query<{ id: number; name: string; price: string; cost: string; category: string | null; adult_only: boolean }>(
      `SELECT p.id, p.name, p.price::text, p.cost::text, c.name AS category, p.adult_only
         FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.active`
    ),
    query<{ id: number; name: string; price: string }>("SELECT id, name, price::text FROM offers WHERE active"),
    query<{ offer_id: number; product_id: number; qty: number }>("SELECT offer_id, product_id, qty FROM offer_items"),
    query<{
      product_id: number | null;
      product_name: string;
      price: string;
      cost: string;
      offer_id: number | null;
      offer_name: string;
      ref: string;
      created_at: string;
      lane: number | null;
      machine_id: number | null;
      result: string;
    }>(
      `SELECT product_id, product_name, price::text, cost::text, offer_id, offer_name,
              coalesce(order_ref, client_id, id::text) AS ref, created_at, lane, machine_id, result
         FROM sales WHERE created_at > now() - make_interval(days => $1) ORDER BY id LIMIT 50000`,
      [days]
    ),
    query<{ machine: string; machine_id: number; lane: number; product_id: number | null; name: string | null; stock: number; capacity: number }>(
      `SELECT m.name AS machine, l.machine_id, l.lane, l.product_id, p.name, l.stock, l.capacity
         FROM lanes l JOIN machines m ON m.id = l.machine_id LEFT JOIN products p ON p.id = l.product_id
        WHERE l.enabled AND l.product_id IS NOT NULL`
    ),
  ]);
  return {
    days,
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      price: Number(p.price),
      cost: Number(p.cost),
      category: p.category ?? "",
      adult: p.adult_only,
    })),
    offers: offers.map((o) => ({
      id: o.id,
      name: o.name,
      price: Number(o.price),
      items: items.filter((i) => i.offer_id === o.id).map((i) => ({ product_id: i.product_id, qty: i.qty })),
    })),
    sales: sales.map((s) => ({
      product_id: s.product_id,
      name: s.product_name,
      price: Number(s.price),
      cost: Number(s.cost),
      offer_id: s.offer_id,
      offer_name: s.offer_name,
      ref: s.ref,
      at: new Date(s.created_at).toISOString(),
      lane: s.lane,
      machine_id: s.machine_id,
      result: s.result,
    })),
    lanes: lanes.map((l) => ({ ...l, name: l.name ?? "" })),
  };
}

function baseUrl() {
  if (process.env.ANALISIS_URL) return process.env.ANALISIS_URL.replace(/\/$/, "");
  if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL)
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return process.env.PUBLIC_URL || "http://localhost:3000";
}

export function internalKey() {
  const secret = process.env.AUTH_SECRET || "";
  return createHash("sha256").update(`${secret}:analisis`).digest("hex");
}

/** Llama a la funcion Python. Devuelve el analisis o un mensaje de error para mostrar. */
export async function runAnalysis(days: number, demo: boolean): Promise<{ data?: Analysis; error?: string }> {
  const payload = demo ? { demo: true, days } : await collectData(days);
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 40_000);
  try {
    const r = await fetch(`${baseUrl()}/api/analisis`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": internalKey() },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: ctl.signal,
    });
    if (!r.ok) return { error: `El análisis no respondió bien (código ${r.status}).` };
    return { data: (await r.json()) as Analysis };
  } catch {
    return { error: "No se pudo conectar con el análisis en Python. Vuelve a intentarlo en un momento." };
  } finally {
    clearTimeout(t);
  }
}
