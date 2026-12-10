"use server";

import { revalidatePath } from "next/cache";
import { requireSection } from "@/lib/auth";
import { tx } from "@/lib/db";
import { changed } from "@/lib/changed";

export type LaneInput = {
  productId: number | null;
  capacity: number;
  stock: number;
  enabled: boolean;
  variant?: string;
};

const clampInt = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(v) || 0)));

/** Guarda la configuracion de un carril (producto, capacidad, stock, activo). */
export async function saveLane(machineId: number, lane: number, input: LaneInput) {
  const user = await requireSection("stock");
  const capacity = clampInt(input.capacity, 1, 99);
  const stock = clampInt(input.stock, 0, capacity);
  await tx(async (c) => {
    const prev = await c.query("SELECT stock FROM lanes WHERE machine_id = $1 AND lane = $2 FOR UPDATE", [machineId, lane]);
    if (prev.rowCount === 0) throw new Error("Carril no encontrado");
    await c.query(
      `UPDATE lanes SET product_id = $3, capacity = $4, stock = $5, enabled = $6, variant = $7, updated_at = now()
        WHERE machine_id = $1 AND lane = $2`,
      [machineId, lane, input.productId, capacity, input.productId ? stock : 0, input.enabled, String(input.variant ?? "").trim().slice(0, 40)]
    );
    const before = prev.rows[0].stock as number;
    const after = input.productId ? stock : 0;
    if (before !== after) {
      await c.query("INSERT INTO restocks (machine_id, user_id, lane, before, after) VALUES ($1,$2,$3,$4,$5)", [
        machineId,
        user.id,
        lane,
        before,
        after,
      ]);
    }
  });
  changed();
  revalidatePath("/stock");
  revalidatePath("/");
}

/**
 * Llena carriles hasta su capacidad. scope: "all" = maquina entera, un numero = fila (1..n),
 * o una lista de carriles concretos.
 */
export async function fillLanes(machineId: number, scope: "all" | number | number[]) {
  const user = await requireSection("stock");
  await tx(async (c) => {
    let where = "machine_id = $1 AND product_id IS NOT NULL AND enabled AND stock < capacity";
    const params: unknown[] = [machineId];
    if (scope !== "all") {
      if (Array.isArray(scope)) {
        params.push(scope);
        where += ` AND lane = ANY($2::int[])`;
      } else {
        params.push(scope * 100, scope * 100 + 99);
        where += ` AND lane BETWEEN $2 AND $3`;
      }
    }
    const { rows } = await c.query(`SELECT lane, stock, capacity FROM lanes WHERE ${where} FOR UPDATE`, params);
    for (const r of rows) {
      await c.query("UPDATE lanes SET stock = capacity, updated_at = now() WHERE machine_id = $1 AND lane = $2", [
        machineId,
        r.lane,
      ]);
      await c.query("INSERT INTO restocks (machine_id, user_id, lane, before, after) VALUES ($1,$2,$3,$4,$5)", [
        machineId,
        user.id,
        r.lane,
        r.stock,
        r.capacity,
      ]);
    }
  });
  changed();
  revalidatePath("/stock");
  revalidatePath("/");
}
