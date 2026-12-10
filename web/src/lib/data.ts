import "server-only";
import { query } from "./db";

export type Machine = {
  id: number;
  name: string;
  code: string;
  model: string;
  location: string;
  grid_rows: number;
  grid_cols: number;
  token: string;
  last_seen: string | null;
  status: { motor?: boolean; nayax?: boolean; appVersion?: string };
  ui: Record<string, string>;
  lights: Record<string, unknown>;
};

export type Category = { id: number; code: string; name: string; sort: number };

export type Product = {
  id: number;
  code: string;
  name: string;
  description: string;
  price: number;
  cost: number;
  vat: number;
  category_id: number | null;
  category_name: string | null;
  image_url: string;
  adult_only: boolean;
  active: boolean;
  hidden_days: number[];
};

export type Lane = {
  lane: number;
  product_id: number | null;
  capacity: number;
  stock: number;
  enabled: boolean;
  variant: string;
  product_name: string | null;
  image_url: string | null;
  price: number | null;
  product_active: boolean | null;
  hidden_days: number[] | null;
};

export const machines = () => query<Machine>("SELECT * FROM machines ORDER BY id");

export const categories = () => query<Category>("SELECT id, code, name, sort FROM categories ORDER BY sort, name");

export async function products(onlyActive = false): Promise<Product[]> {
  const rows = await query<Product>(
    `SELECT p.*, c.name AS category_name
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
      ${onlyActive ? "WHERE p.active" : ""}
      ORDER BY c.sort NULLS LAST, p.name`
  );
  return rows.map((p) => ({ ...p, price: Number(p.price), cost: Number(p.cost), vat: Number(p.vat) }));
}

export async function lanes(machineId: number): Promise<Lane[]> {
  const rows = await query<Lane>(
    `SELECT l.lane, l.product_id, l.capacity, l.stock, l.enabled, l.variant,
            p.name AS product_name, p.image_url, p.price, p.active AS product_active, p.hidden_days
       FROM lanes l LEFT JOIN products p ON p.id = l.product_id
      WHERE l.machine_id = $1
      ORDER BY l.lane`,
    [machineId]
  );
  return rows.map((l) => ({ ...l, price: l.price == null ? null : Number(l.price) }));
}
