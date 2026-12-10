"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSection } from "@/lib/auth";
import { query, tx } from "@/lib/db";
import { createLanes, newToken } from "@/lib/seed";
import { readLights } from "@/lib/lights";
import { changed } from "@/lib/changed";

const grid = (v: FormDataEntryValue | null, def: number) => Math.min(10, Math.max(1, Number(v) || def));

export async function createMachine(form: FormData) {
  await requireSection("maquinas");
  const name = String(form.get("name") ?? "").trim() || "Nueva máquina";
  const rows = grid(form.get("grid_rows"), 5);
  const cols = grid(form.get("grid_cols"), 3);
  const id = await tx(async (c) => {
    const r = await c.query(
      "INSERT INTO machines (name, code, location, grid_rows, grid_cols, token) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
      [name, String(form.get("code") ?? "").trim(), String(form.get("location") ?? "").trim(), rows, cols, newToken()]
    );
    await createLanes(c, r.rows[0].id, rows, cols);
    return r.rows[0].id as number;
  });
  changed();
  revalidatePath("/maquinas");
  redirect(`/maquinas/${id}`);
}

export async function updateMachine(form: FormData) {
  await requireSection("maquinas");
  const id = Number(form.get("id"));
  const rows = grid(form.get("grid_rows"), 5);
  const cols = grid(form.get("grid_cols"), 3);
  await tx(async (c) => {
    await c.query(
      "UPDATE machines SET name=$1, code=$2, location=$3, grid_rows=$4, grid_cols=$5 WHERE id=$6",
      [
        String(form.get("name") ?? "").trim() || "Máquina",
        String(form.get("code") ?? "").trim(),
        String(form.get("location") ?? "").trim(),
        rows,
        cols,
        id,
      ]
    );
    await createLanes(c, id, rows, cols); // anade los carriles nuevos si se amplia la cuadricula
    // y quita los que ya no existen si se reduce (los que tengan producto se quedan sin producto)
    await c.query(
      "DELETE FROM lanes WHERE machine_id = $1 AND (lane / 100 > $2 OR lane % 100 > $3)",
      [id, rows, cols]
    );
  });
  changed();
  revalidatePath(`/maquinas/${id}`);
  revalidatePath("/maquinas");
  changed();
  revalidatePath("/stock");
  redirect(`/maquinas/${id}?ok=1`);
}

export async function regenerateToken(form: FormData) {
  await requireSection("maquinas");
  const id = Number(form.get("id"));
  await query("UPDATE machines SET token = $1 WHERE id = $2", [newToken(), id]);
  changed();
  revalidatePath(`/maquinas/${id}`);
  redirect(`/maquinas/${id}?ok=1`);
}

export async function deleteMachine(form: FormData) {
  await requireSection("maquinas");
  await query("DELETE FROM machines WHERE id = $1", [Number(form.get("id"))]);
  changed();
  revalidatePath("/maquinas");
  redirect("/maquinas");
}

export async function saveLights(form: FormData) {
  await requireSection("maquinas");
  const id = Number(form.get("id"));
  const lights = readLights({
    on: form.get("on") === "on",
    mode: String(form.get("mode") ?? ""),
    brightness: Number(form.get("brightness")),
    schedule: form.get("schedule") === "on",
    offFrom: String(form.get("offFrom") ?? ""),
    offTo: String(form.get("offTo") ?? ""),
  });
  lights.updatedAt = new Date().toISOString();
  await query("UPDATE machines SET lights = $1 WHERE id = $2", [JSON.stringify(lights), id]);
  changed();
  revalidatePath(`/maquinas/${id}`);
  redirect(`/maquinas/${id}?ok=luces#luces`);
}
