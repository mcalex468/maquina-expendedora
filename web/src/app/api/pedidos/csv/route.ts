import { NextResponse, type NextRequest } from "next/server";
import { can, getSession } from "@/lib/auth";
import { listOrders } from "@/lib/orders";
import { RESULTS } from "@/lib/format";

export const dynamic = "force-dynamic";

/** Exporta pedidos a CSV con ";" y BOM para que Excel en español lo abra bien. */
export async function GET(req: NextRequest) {
  const user = await getSession();
  if (!user || !can(user, "pedidos")) return new NextResponse("No autorizado", { status: 401 });
  const p = req.nextUrl.searchParams;
  const { rows } = await listOrders(
    {
      desde: p.get("desde") ?? undefined,
      hasta: p.get("hasta") ?? undefined,
      maquina: p.get("maquina") ?? undefined,
      resultado: p.get("resultado") ?? undefined,
    },
    100000,
    0
  );
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const dec = (v: string) => Number(v).toFixed(2).replace(".", ",");
  const lines = [
    ["Fecha", "Máquina", "Carril", "Producto", "Importe", "Coste", "IVA %", "Resultado"].join(";"),
    ...rows.map((r) =>
      [
        new Date(r.created_at).toLocaleString("es-ES", { timeZone: "Europe/Madrid" }),
        r.machine_name,
        r.lane,
        r.product_name,
        dec(r.price),
        dec(r.cost),
        dec(r.vat),
        RESULTS[r.result]?.label ?? r.result,
      ]
        .map(esc)
        .join(";")
    ),
  ];
  const body = "﻿" + lines.join("\r\n");
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="pedidos-primeplug.csv"`,
    },
  });
}
