"use server";

import { revalidatePath } from "next/cache";
import { requireSection } from "@/lib/auth";
import { query, tx } from "@/lib/db";
import { changed } from "@/lib/changed";

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, Math.round(Number(v) || 0)));

export async function addAds(files: { url: string; kind: "image" | "video"; name: string; slot?: string }[]) {
  await requireSection("anuncios");
  const max = await query<{ m: number }>("SELECT coalesce(max(sort), 0)::int AS m FROM ads");
  let sort = max[0].m;
  for (const f of files) {
    if (!/^https:\/\//.test(f.url)) continue;
    sort += 1;
    await query("INSERT INTO ads (kind, url, title, duration_s, sort, slot) VALUES ($1,$2,$3,$4,$5,$6)", [
      f.kind === "video" ? "video" : "image",
      f.url,
      f.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 80),
      f.kind === "video" ? 0 : 8, // 0 = el video dura lo que dure
      sort,
      ["pantalla", "banner", "ambos"].includes(f.slot ?? "") ? f.slot : "ambos",
    ]);
  }
  changed();
  revalidatePath("/anuncios");
}

export async function addAdByUrl(form: FormData) {
  await requireSection("anuncios");
  const url = String(form.get("url") ?? "").trim();
  if (!/^https:\/\//.test(url)) return;
  const kind = /\.(mp4|webm|mov)(\?|$)/i.test(url) ? "video" : "image";
  await addAds([{ url, kind, name: String(form.get("title") ?? "") || "Anuncio" }]);
}

export async function updateAd(id: number, data: { title?: string; duration_s?: number; active?: boolean; slot?: string }) {
  await requireSection("anuncios");
  if (data.title !== undefined) await query("UPDATE ads SET title = $1 WHERE id = $2", [data.title.slice(0, 80), id]);
  if (data.duration_s !== undefined) await query("UPDATE ads SET duration_s = $1 WHERE id = $2", [clamp(data.duration_s, 0, 300), id]);
  if (data.active !== undefined) await query("UPDATE ads SET active = $1 WHERE id = $2", [data.active, id]);
  if (data.slot !== undefined && ["pantalla", "banner", "ambos"].includes(data.slot))
    await query("UPDATE ads SET slot = $1 WHERE id = $2", [data.slot, id]);
  changed();
  revalidatePath("/anuncios");
}

export async function moveAd(id: number, dir: -1 | 1) {
  await requireSection("anuncios");
  await tx(async (c) => {
    const { rows } = await c.query("SELECT id FROM ads ORDER BY sort, id");
    const ids: number[] = rows.map((r) => r.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    for (const [k, v] of ids.entries()) await c.query("UPDATE ads SET sort = $1 WHERE id = $2", [k + 1, v]);
  });
  changed();
  revalidatePath("/anuncios");
}

export async function deleteAd(id: number) {
  await requireSection("anuncios");
  await query("DELETE FROM ads WHERE id = $1", [id]);
  changed();
  revalidatePath("/anuncios");
}
