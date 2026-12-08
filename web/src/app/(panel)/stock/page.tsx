import Link from "next/link";
import { requireSection, can } from "@/lib/auth";
import { lanes as getLanes, machines, products } from "@/lib/data";
import { fecha, isOnline } from "@/lib/format";
import { Badge, Empty, PageHeader, SectionTitle } from "@/components/ui";
import { query } from "@/lib/db";
import { StockGrid } from "./StockGrid";

export default async function StockPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const user = await requireSection("stock");
  const { m } = await searchParams;
  const ms = await machines();
  if (ms.length === 0) {
    return (
      <>
        <PageHeader title="Stock de máquina" />
        <Empty>
          No hay máquinas.{" "}
          {can(user, "maquinas") && (
            <Link className="text-sys-blue hover:underline" href="/maquinas">
              Añade una
            </Link>
          )}
        </Empty>
      </>
    );
  }
  const machine = ms.find((x) => String(x.id) === m) ?? ms[0];
  const [lanes, prods, history] = await Promise.all([
    getLanes(machine.id),
    products(true),
    query<{ lane: number; before: number; after: number; created_at: string; name: string | null }>(
      `SELECT r.lane, r.before, r.after, r.created_at, u.name
         FROM restocks r LEFT JOIN users u ON u.id = r.user_id
        WHERE r.machine_id = $1 ORDER BY r.created_at DESC LIMIT 15`,
      [machine.id]
    ),
  ]);

  return (
    <>
      <PageHeader
        title="Stock de máquina"
        subtitle="Toca un carril para cambiar su producto o sus unidades. Lo que ves aquí es lo que la máquina venderá."
        action={
          ms.length > 1 ? (
            <div className="flex flex-wrap gap-2">
              {ms.map((x) => (
                <Link
                  key={x.id}
                  href={`/stock?m=${x.id}`}
                  className={x.id === machine.id ? "btn-primary" : "btn-secondary"}
                >
                  {x.name}
                </Link>
              ))}
            </div>
          ) : (
            <Badge tone={isOnline(machine.last_seen) ? "green" : "red"} dot>
              {machine.name} · {isOnline(machine.last_seen) ? "Online" : "Sin conexión"}
            </Badge>
          )
        }
      />

      <StockGrid
        machineId={machine.id}
        rows={machine.grid_rows}
        cols={machine.grid_cols}
        lanes={lanes}
        products={prods.map((p) => ({ id: p.id, name: p.name, price: p.price, image: p.image_url, category: p.category_name }))}
      />

      <div className="card mt-10">
        <SectionTitle>Últimas reposiciones</SectionTitle>
        {history.length === 0 ? (
          <p className="text-[14px] text-ink-3">Todavía no hay reposiciones.</p>
        ) : (
          <div className="-mx-6 overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Carril</th>
                  <th>Antes</th>
                  <th>Después</th>
                  <th>Quién</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h, i) => (
                  <tr key={i}>
                    <td>{fecha(h.created_at)}</td>
                    <td className="font-semibold">{h.lane}</td>
                    <td>{h.before}</td>
                    <td>{h.after}</td>
                    <td>{h.name ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
