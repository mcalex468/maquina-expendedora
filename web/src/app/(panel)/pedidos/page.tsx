import Link from "next/link";
import { requireSection } from "@/lib/auth";
import { machines } from "@/lib/data";
import { euros, fecha, RESULTS } from "@/lib/format";
import { listOrders, type OrderFilters } from "@/lib/orders";
import { Badge, Empty, PageHeader, Stat } from "@/components/ui";
import { Icon } from "@/components/Icon";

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

      <form className="card mb-6 grid gap-4 sm:grid-cols-5">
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
        <div className="flex items-end gap-2">
          <button className="btn-primary flex-1">Filtrar</button>
          <Link href="/pedidos" className="btn-secondary">
            Limpiar
          </Link>
        </div>
      </form>

      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <Stat label="Ventas cobradas" value={totals.ok} hint={`de ${totals.n} intentos`} />
        <Stat label="Importe" value={euros(totals.total)} />
        <Stat label="Beneficio" value={euros(totals.profit)} tone="green" hint="Precio − coste" />
        <Stat label="IVA incluido" value={euros(totals.vat)} />
      </div>

      {rows.length === 0 ? (
        <Empty>No hay pedidos con estos filtros.</Empty>
      ) : (
        <div className="card overflow-x-auto p-2">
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
                  <td className="font-medium">{r.product_name || "—"}</td>
                  <td>{r.lane ?? "—"}</td>
                  <td>{r.machine_name ?? "—"}</td>
                  <td className="text-right font-semibold">{euros(r.price)}</td>
                  <td>
                    <Badge tone={RESULTS[r.result]?.tone} dot>{RESULTS[r.result]?.label ?? r.result}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
