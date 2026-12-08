import Link from "next/link";
import { requireSection } from "@/lib/auth";
import { products } from "@/lib/data";
import { query } from "@/lib/db";
import { euros } from "@/lib/format";
import { Badge, Empty, Notice, PageHeader } from "@/components/ui";
import { Icon } from "@/components/Icon";

export default async function ProductosPage({ searchParams }: { searchParams: Promise<{ ok?: string; q?: string }> }) {
  await requireSection("productos");
  const { ok, q } = await searchParams;
  const [all, stock] = await Promise.all([
    products(),
    query<{ product_id: number; stock: string; lanes: string }>(
      "SELECT product_id, sum(stock)::text AS stock, string_agg(lane::text, ', ' ORDER BY lane) AS lanes FROM lanes WHERE product_id IS NOT NULL GROUP BY product_id"
    ),
  ]);
  const st = new Map(stock.map((s) => [s.product_id, s]));
  const term = (q ?? "").toLowerCase();
  const list = term ? all.filter((p) => `${p.name} ${p.code} ${p.category_name}`.toLowerCase().includes(term)) : all;

  return (
    <>
      <PageHeader
        title="Productos"
        subtitle="Lo que se vende en la máquina. Para ponerlos en un carril, ve a Stock de máquina."
        action={
          <Link href="/productos/nuevo" className="btn-primary">
            <Icon name="plus" />
            Nuevo producto
          </Link>
        }
      />
      {ok && <Notice tone="ok">Cambios guardados.</Notice>}
      <form className="relative mb-6 max-w-sm">
        <Icon name="search" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
        <input name="q" defaultValue={q} placeholder="Buscar" className="input pl-10" />
      </form>

      {list.length === 0 ? (
        <Empty>No hay productos.</Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => {
            const s = st.get(p.id);
            const margin = p.price > 0 && p.cost > 0 ? Math.round(((p.price - p.cost) / p.price) * 100) : null;
            return (
              <Link key={p.id} href={`/productos/${p.id}`} className="card flex gap-4 p-4 transition duration-300 hover:-translate-y-0.5 hover:shadow-lift">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-canvas">
                  {p.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.image_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Icon name="image" size={26} className="text-ink-4" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1">
                    {!p.active && <Badge>Oculto</Badge>}
                    {p.adult_only && <Badge tone="red">+18</Badge>}
                    {p.category_name && <Badge>{p.category_name}</Badge>}
                  </div>
                  <div className="mt-1.5 truncate text-[15px] font-semibold">{p.name}</div>
                  <div className="text-[12px] text-ink-4">Código {p.code || "—"}</div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-[17px] font-semibold">{euros(p.price)}</span>
                    {margin !== null && <span className="text-[12px] text-[#1f8a3b]">margen {margin}%</span>}
                  </div>
                  <div className="mt-0.5 text-[12px] text-ink-4">
                    {s ? `${s.stock} uds · carriles ${s.lanes}` : "No está en ningún carril"}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
