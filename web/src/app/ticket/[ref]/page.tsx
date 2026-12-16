import { one, query } from "@/lib/db";
import { readVisual } from "@/lib/themes";
import { PrintButton } from "./PrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tiquet / Ticket · PRIMEPLUG", robots: { index: false } };

type Line = { product_name: string; price: string; result: string; created_at: string; machine_id: number };

const eur = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR" });

/** Comprobante de compra (Codi de consum de Catalunya, art. 224-2): se abre con el QR de la pantalla de "Gracias". */
export default async function TicketPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref: raw } = await params;
  const ref = String(raw ?? "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 80);
  const lines = ref
    ? await query<Line>(
        "SELECT product_name, price::text, result, created_at, machine_id FROM sales WHERE order_ref = $1 ORDER BY id",
        [ref]
      )
    : [];

  if (!lines.length) {
    return (
      <main className="mx-auto max-w-md p-6 text-center">
        <meta httpEquiv="refresh" content="5" />
        <h1 className="mt-10 text-[22px] font-semibold">Generant el tiquet… / Generando el ticket…</h1>
        <p className="mt-3 text-[15px] text-ink-3">
          Espera uns segons, la pàgina s&apos;actualitzarà sola. / Espera unos segundos, la página se actualizará sola.
        </p>
        <p className="mt-6 text-[13px] text-ink-4">Codi / Código: {ref || "—"}</p>
      </main>
    );
  }

  const m = await one<{ name: string; location: string | null; ui: Record<string, unknown> }>(
    "SELECT name, location, ui FROM machines WHERE id = $1",
    [lines[0].machine_id]
  );
  const v = readVisual(m?.ui);
  const date = new Date(lines[0].created_at).toLocaleString("es-ES", { timeZone: "Europe/Madrid", dateStyle: "short", timeStyle: "short" });
  const paid = lines.filter((l) => l.result === "OK" || l.result === "REFUND_PENDING");
  const total = paid.reduce((a, l) => a + Number(l.price), 0);
  const refund = lines.filter((l) => l.result === "REFUND_PENDING" || l.result === "REFUNDED").reduce((a, l) => a + Number(l.price), 0);

  return (
    <main className="mx-auto max-w-md p-4 sm:p-8">
      <div className="rounded-3xl bg-white p-6 shadow-soft print:shadow-none">
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="PRIMEPLUG" className="mx-auto h-7 w-auto" />
          <h1 className="mt-4 text-[18px] font-semibold">Tiquet de compra / Ticket de compra</h1>
        </div>
        <div className="mt-4 space-y-0.5 text-center text-[13px] text-ink-3">
          <div className="font-medium text-ink">{v.legalName}</div>
          {v.legalNif && <div>NIF {v.legalNif}</div>}
          {v.legalAddress && <div>{v.legalAddress}</div>}
          {v.legalPhone && <div>Tel. {v.legalPhone}</div>}
        </div>
        <div className="mt-5 flex justify-between border-y border-hairline py-2 text-[13px] text-ink-3">
          <span>{date}</span>
          <span>Codi / Código: {ref}</span>
        </div>
        <div className="mt-3 space-y-2 text-[15px]">
          {lines.map((l, i) => {
            const ok = l.result === "OK";
            return (
              <div key={i} className="flex justify-between gap-3">
                <span className={ok ? "" : "text-ink-3"}>
                  {l.product_name || "Producte / Producto"}
                  {!ok && (
                    <span className="block text-[12px] text-sys-red">
                      {l.result === "DISPENSE_FAILED"
                        ? "No lliurat · no cobrat / No entregado · no cobrado"
                        : l.result === "REFUNDED"
                          ? "No lliurat · retornat / No entregado · devuelto"
                          : "No lliurat · es retornarà / No entregado · se devolverá"}
                    </span>
                  )}
                </span>
                <span className={ok ? "font-medium" : "text-ink-4 line-through"}>{eur(Number(l.price))}</span>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex justify-between border-t border-hairline pt-3 text-[17px] font-semibold">
          <span>Total</span>
          <span>{eur(total)}</span>
        </div>
        {refund > 0 && (
          <div className="mt-1 flex justify-between text-[13px] text-sys-red">
            <span>A retornar / A devolver</span>
            <span>{eur(refund)}</span>
          </div>
        )}
        <p className="mt-3 text-[12px] text-ink-4">IVA inclòs / IVA incluido · Pagament amb targeta o mòbil / Pago con tarjeta o móvil</p>
        <p className="mt-1 text-[12px] text-ink-4">{m?.name}{m?.location ? ` · ${m.location}` : ""}</p>
        <PrintButton />
      </div>
    </main>
  );
}
