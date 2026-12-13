import "server-only";
import { query } from "./db";

export type OfferItem = { product_id: number; qty: number; name: string; price: number; adult: boolean };
export type Offer = {
  id: number;
  name: string;
  description: string;
  price: number;
  image_url: string;
  active: boolean;
  auto_apply: boolean;
  items: OfferItem[];
  regular: number; // suma de precios sueltos
  available: number; // cuantas veces se puede vender con el stock actual (todas las maquinas)
  adult: boolean; // lleva algun producto +18
};

export async function listOffers(): Promise<Offer[]> {
  const [offers, items, stock] = await Promise.all([
    query<{ id: number; name: string; description: string; price: string; image_url: string; active: boolean; auto_apply: boolean }>(
      "SELECT id, name, description, price::text, image_url, active, auto_apply FROM offers ORDER BY sort, id"
    ),
    query<{ offer_id: number; product_id: number; qty: number; name: string; price: string; adult_only: boolean }>(
      `SELECT oi.offer_id, oi.product_id, oi.qty, p.name, p.price::text, p.adult_only
         FROM offer_items oi JOIN products p ON p.id = oi.product_id ORDER BY p.name`
    ),
    query<{ product_id: number; stock: number }>(
      "SELECT product_id, sum(stock)::int AS stock FROM lanes WHERE product_id IS NOT NULL AND enabled GROUP BY product_id"
    ),
  ]);
  const st = new Map(stock.map((s) => [s.product_id, s.stock]));
  return offers.map((o) => {
    const its = items
      .filter((i) => i.offer_id === o.id)
      .map((i) => ({ product_id: i.product_id, qty: i.qty, name: i.name, price: Number(i.price), adult: i.adult_only }));
    const regular = its.reduce((a, i) => a + i.price * i.qty, 0);
    const available = its.length ? Math.min(...its.map((i) => Math.floor((st.get(i.product_id) ?? 0) / i.qty))) : 0;
    return { ...o, price: Number(o.price), items: its, regular, available, adult: its.some((i) => i.adult) };
  });
}
