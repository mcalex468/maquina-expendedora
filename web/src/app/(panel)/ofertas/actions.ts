"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSection } from "@/lib/auth";
import { query, tx } from "@/lib/db";
import { setQtyDiscount } from "@/lib/discount";
import { changed } from "@/lib/changed";

export async function saveOffer(form: FormData) {
  await requireSection("ofertas");
  const id = Number(form.get("id") || 0);
  const back = id ? `/ofertas/${id}` : "/ofertas/nueva";
  let newId = id;
  try {
    const name = String(form.get("name") ?? "").trim();
    const price = Number(String(form.get("price") ?? "").replace(",", "."));
    const items = (JSON.parse(String(form.get("items") || "[]")) as { productId: number; qty: number }[])
      .filter((i) => i.productId > 0)
      .map((i) => ({ productId: Math.round(i.productId), qty: Math.min(10, Math.max(1, Math.round(i.qty) || 1)) }));
    if (!name) throw new Error("Falta el nombre de la oferta");
    if (!(price > 0)) throw new Error("El precio debe ser mayor que 0");
    if (!items.length) throw new Error("Añade al menos un producto a la oferta");
    if (new Set(items.map((i) => i.productId)).size !== items.length) throw new Error("Hay un producto repetido: sube su cantidad en vez de añadirlo dos veces");
    const image = String(form.get("image_url") ?? "").trim();
    const values = [
      name,
      String(form.get("description") ?? "").trim(),
      price,
      /^https:\/\//.test(image) ? image : "",
      form.get("active") === "on",
      form.get("auto_apply") === "on",
    ];
    newId = await tx(async (c) => {
      let oid = id;
      if (id) {
        await c.query(
          "UPDATE offers SET name=$1, description=$2, price=$3, image_url=$4, active=$5, auto_apply=$6 WHERE id=$7",
          [...values, id]
        );
      } else {
        const r = await c.query(
          "INSERT INTO offers (name, description, price, image_url, active, auto_apply) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
          values
        );
        oid = r.rows[0].id;
      }
      await c.query("DELETE FROM offer_items WHERE offer_id = $1", [oid]);
      for (const i of items) {
        await c.query("INSERT INTO offer_items (offer_id, product_id, qty) VALUES ($1,$2,$3)", [oid, i.productId, i.qty]);
      }
      return oid;
    });
  } catch (e) {
    redirect(`${back}?error=${encodeURIComponent((e as Error).message)}`);
  }
  changed();
  revalidatePath("/ofertas");
  redirect(`/ofertas?ok=${newId}`);
}

export async function deleteOffer(form: FormData) {
  await requireSection("ofertas");
  await query("DELETE FROM offers WHERE id = $1", [Number(form.get("id"))]);
  changed();
  revalidatePath("/ofertas");
  redirect("/ofertas");
}

/** Ocultar o mostrar de golpe todos los packs que llevan algun producto +18. */
export async function setAdultOffersVisible(form: FormData) {
  await requireSection("ofertas");
  await query(
    `UPDATE offers SET active = $1
      WHERE id IN (SELECT oi.offer_id FROM offer_items oi JOIN products p ON p.id = oi.product_id WHERE p.adult_only)`,
    [form.get("show") === "1"]
  );
  changed();
  revalidatePath("/ofertas");
  redirect("/ofertas?ok=adultos");
}

export async function saveQtyDiscount(form: FormData) {
  await requireSection("ofertas");
  const tiers = [0, 1, 2]
    .map((i) => ({ min: Number(form.get(`min${i}`)), pct: Number(String(form.get(`pct${i}`) ?? "").replace(",", ".")) }))
    .filter((t) => t.min >= 2 && t.pct > 0);
  await setQtyDiscount({ enabled: form.get("enabled") === "on", tiers });
  changed();
  revalidatePath("/ofertas");
  redirect("/ofertas?ok=descuento");
}
