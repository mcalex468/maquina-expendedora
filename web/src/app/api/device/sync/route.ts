import { after, NextResponse, type NextRequest } from "next/server";
import { createIncident } from "@/lib/incidents";
import { checkStock } from "@/lib/stockAlert";
import { one, query, tx } from "@/lib/db";
import { readVisual, themeByKey } from "@/lib/themes";
import { readLights } from "@/lib/lights";
import { getQtyDiscount } from "@/lib/discount";

export const dynamic = "force-dynamic";

/**
 * Sincronizacion de la app de la maquina (cada ~30 s y tras cada venta).
 *
 * POST /api/device/sync   Authorization: Bearer <clave de la maquina>
 * Envia:  { appVersion, status: { motor, nayax }, sales: [{ id, lane, price, result, laneEmpty, createdAt, orderRef?, offerId? }] }
 *         Un pago con varios productos (cesta u oferta) llega como varias lineas con el mismo orderRef.
 *         REFUND_PENDING = linea cobrada que no cayo (hay que devolverla desde el portal de Nayax).
 * Recibe: { machine, visual, lights, themes: { day, night }, ads, offers, categories, lanes: [{ lane, enabled, capacity, stock, product }], ackSales, serverTime }
 *
 * Las ventas se aplican ANTES de devolver el stock, asi la maquina nunca recibe un stock viejo.
 * Cada venta lleva un id unico generado en la maquina: si se reenvia, no se cuenta dos veces.
 */

const RESULTS = new Set(["OK", "DENIED", "PAY_TIMEOUT", "CANCELLED", "DISPENSE_FAILED", "UNAVAILABLE", "REFUND_PENDING"]);

type SaleIn = {
  id?: string;
  lane?: number;
  price?: number;
  result?: string;
  laneEmpty?: boolean;
  createdAt?: string;
  orderRef?: string;
  offerId?: number;
};

export async function POST(req: NextRequest) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return NextResponse.json({ error: "Falta la clave de la máquina" }, { status: 401 });
  const machine = await one<{ id: number; name: string; ui: Record<string, string>; lights: Record<string, unknown> }>(
    "SELECT id, name, ui, lights FROM machines WHERE token = $1",
    [token]
  );
  if (!machine) return NextResponse.json({ error: "Clave de máquina no válida" }, { status: 401 });

  let body: { appVersion?: string; status?: { motor?: boolean; nayax?: boolean }; sales?: SaleIn[] } = {};
  try {
    body = await req.json();
  } catch {
    // cuerpo vacio: solo pide datos
  }

  const ack: string[] = [];
  // productos cobrados (o intentados) que no cayeron: se avisa al responsable
  const failed: { ref: string; name: string; price: number; charged: boolean }[] = [];
  const sales = Array.isArray(body.sales) ? body.sales.slice(0, 200) : [];

  await tx(async (c) => {
    for (const s of sales) {
      if (!s?.id || typeof s.id !== "string" || !RESULTS.has(String(s.result))) continue;
      const lane = Number(s.lane) || null;
      const created = s.createdAt && !Number.isNaN(Date.parse(s.createdAt)) ? new Date(s.createdAt) : new Date();
      const info = lane
        ? (
            await c.query(
              `SELECT p.id, p.name, p.cost, p.vat FROM lanes l JOIN products p ON p.id = l.product_id
                WHERE l.machine_id = $1 AND l.lane = $2`,
              [machine.id, lane]
            )
          ).rows[0]
        : undefined;
      const offerId = Number(s.offerId) || null;
      const offerName = offerId
        ? ((await c.query("SELECT name FROM offers WHERE id = $1", [offerId])).rows[0]?.name ?? "")
        : "";
      const ins = await c.query(
        `INSERT INTO sales (machine_id, client_id, lane, product_id, product_name, price, cost, vat, result, created_at,
                            order_ref, offer_id, offer_name)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         ON CONFLICT (client_id) DO NOTHING RETURNING id`,
        [
          machine.id,
          s.id.slice(0, 80),
          lane,
          info?.id ?? null,
          info?.name ?? "",
          Number(s.price) || 0,
          info?.cost ?? 0,
          info?.vat ?? 21,
          s.result,
          created,
          s.orderRef ? String(s.orderRef).slice(0, 80) : null,
          offerName ? offerId : null,
          offerName,
        ]
      );
      ack.push(s.id);
      if (ins.rowCount && (s.result === "DISPENSE_FAILED" || s.result === "REFUND_PENDING")) {
        failed.push({
          ref: s.orderRef ? String(s.orderRef).slice(0, 80) : s.id.slice(0, 80),
          name: info?.name ?? `carril ${lane ?? "?"}`,
          price: Number(s.price) || 0,
          charged: s.result === "REFUND_PENDING",
        });
      }
      if (ins.rowCount && lane) {
        if (s.result === "OK") {
          await c.query(
            "UPDATE lanes SET stock = greatest(stock - 1, 0), updated_at = now() WHERE machine_id = $1 AND lane = $2",
            [machine.id, lane]
          );
        }
        // Si no cayo NO se pone el stock a 0: puede ser un atasco. La venta queda en Pedidos como fallida
        // y el reponedor revisa el carril y corrige el stock si hace falta.
      }
    }
    await c.query("UPDATE machines SET last_seen = now(), status = $2 WHERE id = $1", [
      machine.id,
      JSON.stringify({
        motor: !!body.status?.motor,
        nayax: !!body.status?.nayax,
        appVersion: String(body.appVersion ?? "").slice(0, 20),
      }),
    ]);
  });

  // stock bajo: aviso al movil (una vez por carril hasta que se reponga)
  after(() => checkStock(machine.id).catch(() => {}));

  if (failed.length) {
    const byRef = new Map<string, typeof failed>();
    for (const f of failed) byRef.set(f.ref, [...(byRef.get(f.ref) ?? []), f]);
    after(async () => {
      for (const [ref, fs] of byRef) {
        const charged = fs.filter((f) => f.charged);
        await createIncident({
          machineId: machine.id,
          source: "maquina",
          kind: "no_cayo",
          orderRef: ref,
          amount: charged.reduce((a, f) => a + f.price, 0),
          message:
            "No cayó: " +
            fs
              .map((f) => `${f.name} (${f.price.toFixed(2).replace(".", ",")} €, ${f.charged ? "COBRADO: devolver en Nayax" : "no cobrado"})`)
              .join("; ") +
            ". Revisa si el carril está atascado o vacío.",
        }).catch(() => {});
      }
    });
  }

  const [lanes, categories, ads, offers, offerItems] = await Promise.all([
    query<{
      lane: number;
      enabled: boolean;
      capacity: number;
      stock: number;
      variant: string;
      id: number;
      code: string;
      name: string;
      description: string;
      price: string;
      adult_only: boolean;
      image_url: string;
      category_id: number | null;
      hidden_days: number[];
    }>(
      `SELECT l.lane, l.enabled, l.capacity, l.stock, l.variant,
              p.id, p.code, p.name, p.description, p.price::text, p.adult_only, p.image_url, p.category_id, p.hidden_days
         FROM lanes l JOIN products p ON p.id = l.product_id
        WHERE l.machine_id = $1 AND p.active
        ORDER BY l.lane`,
      [machine.id]
    ),
    query<{ id: number; name: string; sort: number }>("SELECT id, name, sort FROM categories ORDER BY sort, name"),
    query<{ id: number; kind: string; url: string; duration_s: number; slot: string }>(
      "SELECT id, kind, url, duration_s, slot FROM ads WHERE active ORDER BY sort, id"
    ),
    query<{ id: number; name: string; description: string; price: string; image_url: string; auto_apply: boolean }>(
      "SELECT id, name, description, price::text, image_url, auto_apply FROM offers WHERE active ORDER BY sort, id"
    ),
    query<{ offer_id: number; product_id: number; qty: number }>(
      "SELECT oi.offer_id, oi.product_id, oi.qty FROM offer_items oi JOIN products p ON p.id = oi.product_id AND p.active"
    ),
  ]);
  const visual = readVisual(machine.ui);

  return NextResponse.json({
    machine: { id: machine.id, name: machine.name },
    visual,
    lights: readLights(machine.lights),
    qtyDiscount: await getQtyDiscount(),
    themes: { day: themeByKey(visual.theme), night: themeByKey(visual.nightTheme) },
    ads: ads.map((a) => ({ id: a.id, kind: a.kind, url: a.url, durationS: a.duration_s, slot: a.slot })),
    offers: offers.map((o) => ({
      id: o.id,
      name: o.name,
      description: o.description,
      price: Number(o.price),
      imageUrl: o.image_url,
      autoApply: o.auto_apply,
      items: offerItems.filter((i) => i.offer_id === o.id).map((i) => ({ productId: i.product_id, qty: i.qty })),
    })),
    categories,
    lanes: lanes.map((l) => ({
      lane: l.lane,
      enabled: l.enabled,
      capacity: l.capacity,
      stock: l.stock,
      variant: l.variant ?? "",
      product: {
        id: l.id,
        code: l.code,
        name: l.name,
        description: l.description,
        price: Number(l.price),
        adultOnly: l.adult_only,
        imageUrl: l.image_url,
        categoryId: l.category_id,
        hiddenDays: l.hidden_days, // 0 = domingo; la maquina lo comprueba con su reloj
      },
    })),
    ackSales: ack,
    serverTime: new Date().toISOString(),
  });
}
