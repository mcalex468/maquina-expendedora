import "server-only";
import { randomBytes } from "crypto";
import type { PoolClient } from "pg";

export const newToken = () => randomBytes(24).toString("hex");

/** Crea los carriles de una maquina (101..filas x columnas) si no existen. */
export async function createLanes(c: PoolClient, machineId: number, rows: number, cols: number) {
  for (let r = 1; r <= rows; r++) {
    for (let col = 1; col <= cols; col++) {
      await c.query(
        "INSERT INTO lanes (machine_id, lane) VALUES ($1, $2) ON CONFLICT DO NOTHING",
        [machineId, r * 100 + col]
      );
    }
  }
}

/** Datos iniciales: los mismos que tenia el panel del fabricante. */
export async function seedInitialData(c: PoolClient) {
  const { rows: existing } = await c.query("SELECT count(*)::int AS n FROM categories");
  if (existing[0].n > 0) return;

  const cats: [string, string][] = [
    ["070", "Packs"],
    ["060", "Fiesta"],
    ["050", "Comida"],
    ["040", "Aparatos electrónicos"],
    ["030", "Tecnología"],
    ["020", "Intimidad"],
    ["010", "Vapes"],
    ["000", "Pruebas"],
  ];
  const catId: Record<string, number> = {};
  for (const [i, [code, name]] of cats.entries()) {
    const r = await c.query("INSERT INTO categories (code, name, sort) VALUES ($1, $2, $3) RETURNING id", [code, name, i]);
    catId[name] = r.rows[0].id;
  }

  const products: [string, string, string, number, boolean][] = [
    ["206", "Pack Palitos + Pulpos", "Palitos + Pulpos · ahorra 0,50 €", 5, false],
    ["205", "Pack Alcoholímetro + Pulpos", "Alcoholímetro + Pulpos · ahorra 2 €", 20, false],
    ["204", "Pack 3 Oxbar 1200", "3 × Oxbar 1200 · ahorra 5,50 €", 35, true],
    ["203", "Pack 2 Oxbar 1200", "2 × Oxbar 1200 · ahorra 3 €", 24, true],
  ];
  for (const [code, name, desc, price, adult] of products) {
    await c.query(
      "INSERT INTO products (code, name, description, price, category_id, adult_only) VALUES ($1,$2,$3,$4,$5,$6)",
      [code, name, desc, price, catId["Packs"], adult]
    );
  }
  await c.query(
    "INSERT INTO products (code, name, description, price, category_id) VALUES ('000', 'Producto de prueba', 'Para probar la máquina', 1, $1)",
    [catId["Pruebas"]]
  );

  const m = await c.query(
    "INSERT INTO machines (name, code, model, location, token, ui) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
    [
      "PRIMEPLUG 1",
      "VM-M04-ES-CB94",
      "VM-M04",
      "",
      newToken(),
      JSON.stringify({
        welcome: "Bienvenido a PRIMEPLUG",
        footer: "Pago con tarjeta y móvil · Vapers solo +18",
        instagram: "@primeplugoficial",
      }),
    ]
  );
  await createLanes(c, m.rows[0].id, 5, 10);
}
