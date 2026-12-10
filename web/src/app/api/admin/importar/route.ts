import { put } from "@vercel/blob";
import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { setQtyDiscount } from "@/lib/discount";
import { changed } from "@/lib/changed";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Carga masiva del catalogo (solo admin, con la sesion de la web).
 * Se puede llamar varias veces: categorias por nombre, productos por codigo y ofertas por nombre se actualizan.
 *
 * { categories?: [{name, code?, sort?}],
 *   products?: [{code, name, price, cost?, description?, category?, adultOnly?, hiddenDays?, active?, image?: {base64, type}}],
 *   offers?: [{name, price, description?, autoApply?, sort?, items: [{code, qty}], image?: {base64, type}}],
 *   lanes?: {machineId, assign: {"101": {code, capacity?, stock?}}} }
 */
type Img = { base64: string; type?: string };

async function upload(folder: string, name: string, img?: Img): Promise<string | null> {
  if (!img?.base64) return null;
  const type = img.type || "image/jpeg";
  const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
  const safe = name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "img";
  const blob = await put(`${folder}/${safe}.${ext}`, Buffer.from(img.base64, "base64"), {
    access: "public",
    contentType: type,
    addRandomSuffix: true,
  });
  return blob.url;
}

export async function POST(req: NextRequest) {
  const user = await getSession();
  if (!user || user.role !== "admin") return NextResponse.json({ error: "Solo el administrador" }, { status: 403 });
  const body = await req.json();
  const out: Record<string, unknown> = {};

  // ---- categorias
  const catIds = new Map<string, number>();
  for (const c of (await query<{ id: number; name: string }>("SELECT id, name FROM categories"))) catIds.set(c.name.toLowerCase(), c.id);
  for (const c of body.categories ?? []) {
    const key = String(c.name).toLowerCase();
    const id = catIds.get(key);
    if (id) await query("UPDATE categories SET code = COALESCE($2, code), sort = COALESCE($3, sort) WHERE id = $1", [id, c.code ?? null, c.sort ?? null]);
    else {
      const r = await one<{ id: number }>("INSERT INTO categories (name, code, sort) VALUES ($1, $2, $3) RETURNING id", [c.name, c.code ?? "", c.sort ?? 0]);
      catIds.set(key, r!.id);
    }
  }
  out.categories = Object.fromEntries(catIds);

  // ---- productos
  const prodIds: Record<string, number> = {};
  for (const p of body.products ?? []) {
    const url = p.imageUrl || (await upload("productos", p.code + "-" + p.name, p.image));
    const cat = p.category ? catIds.get(String(p.category).toLowerCase()) ?? null : null;
    const ex = await one<{ id: number }>("SELECT id FROM products WHERE code = $1 ORDER BY id LIMIT 1", [p.code]);
    const vals = [p.code, p.name, p.description ?? "", p.price, p.cost ?? 0, cat, !!p.adultOnly, p.active ?? true, p.hiddenDays ?? []];
    if (ex) {
      await query(
        `UPDATE products SET code=$1, name=$2, description=$3, price=$4, cost=$5, category_id=$6, adult_only=$7, active=$8,
         hidden_days=$9, image_url = COALESCE($10, image_url), updated_at = now() WHERE id = $11`,
        [...vals, url, ex.id]
      );
      prodIds[p.code] = ex.id;
    } else {
      const r = await one<{ id: number }>(
        `INSERT INTO products (code, name, description, price, cost, category_id, adult_only, active, hidden_days, image_url)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [...vals, url ?? ""]
      );
      prodIds[p.code] = r!.id;
    }
  }
  const byCode = async (code: string) =>
    prodIds[code] ?? (await one<{ id: number }>("SELECT id FROM products WHERE code = $1 ORDER BY id LIMIT 1", [code]))?.id;
  out.products = prodIds;

  // ---- ofertas
  const offerIds: Record<string, number> = {};
  for (const o of body.offers ?? []) {
    const url = o.imageUrl || (await upload("productos", "oferta-" + o.name, o.image));
    const ex = await one<{ id: number }>("SELECT id FROM offers WHERE lower(name) = lower($1) LIMIT 1", [o.name]);
    let id: number;
    if (ex) {
      id = ex.id;
      await query(
        "UPDATE offers SET name=$1, description=$2, price=$3, auto_apply=$4, sort=$5, active=true, image_url = COALESCE($6, image_url) WHERE id=$7",
        [o.name, o.description ?? "", o.price, !!o.autoApply, o.sort ?? 0, url, id]
      );
      await query("DELETE FROM offer_items WHERE offer_id = $1", [id]);
    } else {
      id = (await one<{ id: number }>(
        "INSERT INTO offers (name, description, price, auto_apply, sort, image_url) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
        [o.name, o.description ?? "", o.price, !!o.autoApply, o.sort ?? 0, url ?? ""]
      ))!.id;
    }
    for (const it of o.items ?? []) {
      const pid = await byCode(it.code);
      if (pid) await query("INSERT INTO offer_items (offer_id, product_id, qty) VALUES ($1,$2,$3) ON CONFLICT (offer_id, product_id) DO UPDATE SET qty = EXCLUDED.qty", [id, pid, it.qty ?? 1]);
    }
    offerIds[o.name] = id;
  }
  out.offers = offerIds;

  // ---- carriles
  if (body.lanes?.machineId) {
    const mid = Number(body.lanes.machineId);
    const done: number[] = [];
    for (const [lane, a] of Object.entries(body.lanes.assign ?? {}) as [string, { code: string; capacity?: number; stock?: number }][]) {
      const pid = a.code ? await byCode(a.code) : null;
      await query(
        `UPDATE lanes SET product_id = $3, capacity = COALESCE($4, capacity), stock = COALESCE($5, stock), enabled = true, updated_at = now()
         WHERE machine_id = $1 AND lane = $2`,
        [mid, Number(lane), pid ?? null, a.capacity ?? null, a.stock ?? null]
      );
      done.push(Number(lane));
    }
    out.lanes = done;
  }
  // ---- ocultar lo que no venga en la carga (productos y ofertas de prueba)
  if (body.hideOthers) {
    const codes = (body.products ?? []).map((p: { code: string }) => p.code);
    const names = (body.offers ?? []).map((o: { name: string }) => String(o.name).toLowerCase());
    await query("UPDATE products SET active = false, updated_at = now() WHERE NOT (code = ANY($1::text[]))", [codes]);
    await query("UPDATE offers SET active = false WHERE NOT (lower(name) = ANY($1::text[]))", [names]);
    if (body.lanes?.machineId)
      await query("UPDATE lanes SET product_id = NULL WHERE machine_id = $1 AND NOT (lane = ANY($2::int[]))", [
        Number(body.lanes.machineId),
        Object.keys(body.lanes.assign ?? {}).map(Number),
      ]);
  }
  if (body.qtyDiscount) await setQtyDiscount(body.qtyDiscount);

  // ---- anuncios (por URL; no se repiten)
  if (Array.isArray(body.ads)) {
    let n = 0;
    for (const a of body.ads as { url: string; kind?: string; title?: string; durationS?: number; sort?: number; slot?: string }[]) {
      const slot = ["pantalla", "banner", "ambos"].includes(a.slot ?? "") ? a.slot : "ambos";
      const ex = await one<{ id: number }>("SELECT id FROM ads WHERE url = $1", [a.url]);
      if (ex) await query("UPDATE ads SET active = true, title = $2, duration_s = $3, sort = $4, slot = $5 WHERE id = $1", [ex.id, a.title ?? "", a.durationS ?? 8, a.sort ?? 0, slot]);
      else await query("INSERT INTO ads (kind, url, title, duration_s, sort, slot) VALUES ($1,$2,$3,$4,$5,$6)", [a.kind ?? "image", a.url, a.title ?? "", a.durationS ?? 8, a.sort ?? 0, slot]);
      n++;
    }
    out.ads = n;
  }
  // ---- App visual: solo las claves que vengan (no pisa el resto)
  if (body.visual && body.lanes?.machineId) {
    await query("UPDATE machines SET ui = ui || $1::jsonb WHERE id = $2", [JSON.stringify(body.visual), Number(body.lanes.machineId)]);
    out.visual = Object.keys(body.visual);
  }
  changed();
  return NextResponse.json({ ok: true, ...out });
}
