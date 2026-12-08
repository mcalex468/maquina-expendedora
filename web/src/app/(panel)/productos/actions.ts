"use server";

import { put } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSection } from "@/lib/auth";
import { query } from "@/lib/db";

const num = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(",", ".").trim());

async function uploadImage(file: File): Promise<string> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error("Para subir fotos hay que conectar un Blob store en Vercel (Storage). Mientras tanto, pega la URL de la imagen.");
  }
  if (!file.type.startsWith("image/")) throw new Error("El archivo debe ser una imagen");
  if (file.size > 4 * 1024 * 1024) throw new Error("La imagen no puede pasar de 4 MB");
  const safe = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-");
  const blob = await put(`productos/${Date.now()}-${safe}`, file, { access: "public" });
  return blob.url;
}

export async function saveProduct(form: FormData) {
  await requireSection("productos");
  const id = Number(form.get("id") || 0);
  const back = id ? `/productos/${id}` : "/productos/nuevo";
  try {
    const name = String(form.get("name") ?? "").trim();
    const price = num(form.get("price"));
    if (!name) throw new Error("Falta el nombre");
    if (!(price > 0)) throw new Error("El precio debe ser mayor que 0");
    const cost = num(form.get("cost")) || 0;
    const vat = form.get("vat") === null || form.get("vat") === "" ? 21 : num(form.get("vat"));
    const categoryId = Number(form.get("category_id") || 0) || null;
    let image = String(form.get("image_url") ?? "").trim();
    const file = form.get("image_file");
    if (file instanceof File && file.size > 0) image = await uploadImage(file);

    const values = [
      String(form.get("code") ?? "").trim(),
      name,
      String(form.get("description") ?? "").trim(),
      price,
      cost,
      vat,
      categoryId,
      image,
      form.get("adult_only") === "on",
      form.get("active") === "on",
    ];
    if (id) {
      await query(
        `UPDATE products SET code=$1, name=$2, description=$3, price=$4, cost=$5, vat=$6, category_id=$7,
                image_url=$8, adult_only=$9, active=$10, updated_at=now() WHERE id=$11`,
        [...values, id]
      );
    } else {
      await query(
        `INSERT INTO products (code, name, description, price, cost, vat, category_id, image_url, adult_only, active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        values
      );
    }
  } catch (e) {
    redirect(`${back}?error=${encodeURIComponent((e as Error).message)}`);
  }
  revalidatePath("/productos");
  revalidatePath("/stock");
  redirect("/productos?ok=1");
}

export async function deleteProduct(form: FormData) {
  await requireSection("productos");
  const id = Number(form.get("id"));
  await query("DELETE FROM products WHERE id = $1", [id]);
  revalidatePath("/productos");
  revalidatePath("/stock");
  redirect("/productos?ok=1");
}
