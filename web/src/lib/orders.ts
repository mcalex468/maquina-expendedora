import "server-only";
import { query } from "./db";

export type OrderFilters = { desde?: string; hasta?: string; maquina?: string; resultado?: string };

export type OrderRow = {
  id: number;
  created_at: string;
  machine_name: string | null;
  lane: number | null;
  product_name: string;
  price: string;
  cost: string;
  vat: string;
  result: string;
  order_ref: string | null;
  offer_name: string;
};

const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Construye el WHERE de los pedidos a partir de los filtros (fechas en hora de Madrid). */
function where(f: OrderFilters): { sql: string; params: unknown[] } {
  const parts: string[] = [];
  const params: unknown[] = [];
  if (isDate(f.desde)) {
    params.push(f.desde);
    parts.push(`(s.created_at AT TIME ZONE 'Europe/Madrid')::date >= $${params.length}::date`);
  }
  if (isDate(f.hasta)) {
    params.push(f.hasta);
    parts.push(`(s.created_at AT TIME ZONE 'Europe/Madrid')::date <= $${params.length}::date`);
  }
  if (f.maquina && /^\d+$/.test(f.maquina)) {
    params.push(Number(f.maquina));
    parts.push(`s.machine_id = $${params.length}`);
  }
  if (f.resultado && /^[A-Z_]+$/.test(f.resultado)) {
    params.push(f.resultado);
    parts.push(`s.result = $${params.length}`);
  }
  return { sql: parts.length ? `WHERE ${parts.join(" AND ")}` : "", params };
}

export async function listOrders(f: OrderFilters, limit = 100, offset = 0) {
  const w = where(f);
  const rows = await query<OrderRow>(
    `SELECT s.id, s.created_at, m.name AS machine_name, s.lane, s.product_name,
            s.price::text, s.cost::text, s.vat::text, s.result, s.order_ref, s.offer_name
       FROM sales s LEFT JOIN machines m ON m.id = s.machine_id
       ${w.sql}
      ORDER BY s.created_at DESC
      LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
    w.params
  );
  const totals = await query<{ n: number; ok: number; total: string; profit: string; vat: string }>(
    `SELECT count(*)::int AS n,
            count(*) FILTER (WHERE s.result = 'OK')::int AS ok,
            coalesce(sum(s.price) FILTER (WHERE s.result = 'OK'), 0)::text AS total,
            coalesce(sum(s.price - s.cost) FILTER (WHERE s.result = 'OK'), 0)::text AS profit,
            coalesce(sum(s.price - s.price / (1 + s.vat / 100)) FILTER (WHERE s.result = 'OK'), 0)::text AS vat
       FROM sales s ${w.sql}`,
    w.params
  );
  return { rows, totals: totals[0] };
}
