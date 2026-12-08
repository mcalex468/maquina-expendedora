import Link from "next/link";
import { requireSection } from "@/lib/auth";
import { machines } from "@/lib/data";
import { euros, fecha, RESULTS } from "@/lib/format";
import { listOrders, type OrderFilters } from "@/lib/orders";
import { Badge, Empty, PageHeader, Stat } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";

async function markRefunded(form: FormData) {
  "use server";
  await requireSection("pedidos");
  await query("UPDATE sales SET result = 'REFUNDED' WHERE id = $1 AND result = 'REFUND_PENDING'", [Number(form.get("id"))]);
  revalidatePath("/pedidos");
  revalidatePath("/");
}

const PAGE = 50;

export default async function PedidosPage({ searchParams }: { searchParams: Promise<OrderFilters & { p?: string }> }) {
  await requireSection("pedidos");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.p || 1));
  const filters: OrderFilters = { desde: sp.desde, hasta: sp.hasta, maquina: sp.maquina, resultado: sp.resultado };
  const [{ rows, totals }, ms] = await Promise.all([listOrders(filters, PAGE, (page - 1) * PAGE), machines()]);
  const qs = (extra: Record<string, string>) =>
    new URLSearchParams(
      Object.entries({ ...filters, ...extra }).filter(([, v]) => v) as [string, string][]
    ).toString();
  const pages = Math.max(1, Math.ceil(totals.n / PAGE));

  return (
    <>
      <PageHeader
        title="Pedidos"
        subtitle="Cada intento de compra en la máquina. Solo se cobran los marcados como «Cobrada»."
        action={
          <a href={`/api/pedidos/csv?${qs({})}`} className="btn-secondary">
            <Icon name="download" />
            Exportar a Excel
          </a>
        }
      />

      <form className="card mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5 sm:gap-4">
        <div>
          <label className="label">Desde</label>
          <input type="date" name="desde" defaultValue={sp.desde} className="input" />
        </div>
        <div>
          <label className="label">Hasta</label>
          <input type="date" name="hasta" defaultValue={sp.hasta} className="input" />
        </div>
        <div>
          <label className="label">Máquina</label>
          <select name="maquina" defaultValue={sp.maquina ?? ""} className="input">
            <option value="">Todas</option>
            {ms.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Resultado</label>
          <select name="resultado" defaultValue={sp.resultado ?? ""} className="input">
            <option value="">Todos</option>
            {Object.entries(RESULTS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2 flex items-end gap-2 sm:col-span-1">
          <button className="btn-primary flex-1">Filtrar</button>
          <Link href="/pedidos" className="btn-secondary">
            Limpiar
          </Link>
        </div>
      </form>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <Stat label="Ventas cobradas" value={totals.ok} hint={`de ${totals.n} intentos`} />
        <Stat label="Importe" value={euros(totals.total)} />
        <Stat label="Beneficio" value={euros(totals.profit)} tone="green" hint="Precio − coste" />
        <Stat label="IVA incluido" value={euros(totals.vat)} />
      </div>

      {rows.length === 0 ? (
        <Empty>No hay pedidos con estos filtros.</Empty>
      ) : (
        <>
        {/* Movil: lista */}
        <ul className="card divide-y divide-hairline/60 py-1 sm:hidden">
          {rows.map((r) => (
            <li key={r.id} className="py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[15px] font-medium leading-snug">{r.product_name || "—"}</div>
                  {r.offer_name && <div className="text-[12px] text-brand-600">{`Oferta: ${r.offer_name}`}</div>}
                  {!r.offer_name && r.order_ref && <div className="text-[12px] text-ink-4">Cesta de varios productos</div>}
                  <div className="mt-0.5 text-[12px] text-ink-4">
                    {fecha(r.created_at)} · carril {r.lane ?? "—"}
                    {ms.length > 1 && r.machine_name ? ` · ${r.machine_name}` : ""}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-[15px] font-semibold">{euros(r.price)}</div>
                  <div className="mt-1">
                    <Badge tone={RESULTS[r.result]?.tone}>{RESULTS[r.result]?.label ?? r.result}</Badge>
                  </div>
                </div>
              </div>
              {r.result === "REFUND_PENDING" && (
                <form action={markRefunded} className="mt-2">
                  <input type="hidden" name="id" value={r.id} />
                  <button className="btn-secondary w-full !py-2 text-[13px]">Ya lo he devuelto en Nayax</button>
                </form>
              )}
            </li>
          ))}
        </ul>
        <div className="card hidden overflow-x-auto p-2 sm:block">
          <table className="table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Producto</th>
                <th>Carril</th>
                <th>Máquina</th>
                <th className="text-right">Importe</th>
                <th>Resultado</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap">{fecha(r.created_at)}</td>
                  <td>
                    <div className="font-medium">{r.product_name || "—"}</div>
                    {r.offer_name && <div className="text-[12px] text-brand-600">{`Oferta: ${r.offer_name}`}</div>}
                    {!r.offer_name && r.order_ref && <div className="text-[12px] text-ink-4">Cesta de varios productos</div>}
                  </td>
                  <td>{r.lane ?? "—"}</td>
                  <td>{r.machine_name ?? "—"}</td>
                  <td className="text-right font-semibold">{euros(r.price)}</td>
                  <td>
                    <Badge tone={RESULTS[r.result]?.tone} dot>{RESULTS[r.result]?.label ?? r.result}</Badge>
                    {r.result === "REFUND_PENDING" && (
                      <form action={markRefunded} className="mt-1">
                        <input type="hidden" name="id" value={r.id} />
                        <button className="text-[12px] text-sys-blue hover:underline">Ya lo he devuelto en Nayax</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}

      {pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3 text-sm">
          {page > 1 && (
            <Link className="btn-secondary" href={`/pedidos?${qs({ p: String(page - 1) })}`}>
              ← Anterior
            </Link>
          )}
          <span>
            Página {page} de {pages}
          </span>
          {page < pages && (
            <Link className="btn-secondary" href={`/pedidos?${qs({ p: String(page + 1) })}`}>
              Siguiente →
            </Link>
          )}
        </div>
      )}
    </>
  );
}
