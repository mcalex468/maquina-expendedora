import Link from "next/link";
import { requireSection } from "@/lib/auth";
import { products } from "@/lib/data";
import { query } from "@/lib/db";
import { DAYS, euros, visibleToday, WEEK } from "@/lib/format";
import { setAdultVisible, toggleProduct } from "./actions";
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
      <div className="mb-6 flex flex-wrap items-center gap-3">
      <form className="relative w-full sm:max-w-sm sm:flex-1">
        <Icon name="search" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
        <input name="q" defaultValue={q} placeholder="Buscar" className="input pl-10" />
      </form>
        {all.some((p) => p.adult_only) && (
          <div className="flex w-full items-center gap-1.5 rounded-full bg-white p-1 shadow-soft sm:w-auto">
            <span className="whitespace-nowrap pl-3 pr-1 text-[13px] text-ink-3">+18</span>
            <form action={setAdultVisible} className="flex-1 sm:flex-none">
              <input type="hidden" name="show" value="0" />
              <button className="btn-secondary w-full whitespace-nowrap !px-4 !py-1.5">Ocultar todos</button>
            </form>
            <form action={setAdultVisible} className="flex-1 sm:flex-none">
              <input type="hidden" name="show" value="1" />
              <button className="btn-secondary w-full whitespace-nowrap !px-4 !py-1.5">Mostrar todos</button>
            </form>
          </div>
        )}
      </div>

      {list.length === 0 ? (
        <Empty>No hay productos.</Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => {
            const s = st.get(p.id);
            const margin = p.price > 0 && p.cost > 0 ? Math.round(((p.price - p.cost) / p.price) * 100) : null;
            return (
              <div key={p.id} className={`card relative p-0 transition duration-300 hover:-translate-y-0.5 hover:shadow-lift ${visibleToday(p) ? "" : "opacity-60"}`}>
              <Link href={`/productos/${p.id}`} className="flex gap-3 p-3 pr-16 sm:gap-4 sm:p-4">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-canvas sm:h-24 sm:w-24">
                  {p.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.image_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Icon name="image" size={26} className="text-ink-4" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1">
                    {!p.active && <Badge tone="orange">Oculto</Badge>}
                    {p.active && !visibleToday(p) && <Badge tone="orange">Oculto hoy</Badge>}
                    {p.hidden_days.length > 0 && (
                      <Badge tone="blue">{`Se oculta: ${WEEK.filter((d) => p.hidden_days.includes(d)).map((d) => DAYS[d].slice(0, 3)).join(", ")}`}</Badge>
                    )}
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
              <form action={toggleProduct} className="absolute right-4 top-4">
                <input type="hidden" name="id" value={p.id} />
                <button
                  title={p.active ? "Ocultar en la máquina" : "Mostrar en la máquina"}
                  className={`relative h-7 w-12 rounded-full transition ${p.active ? "bg-sys-green" : "bg-black/15"}`}
                >
                  <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${p.active ? "left-[22px]" : "left-0.5"}`} />
                </button>
              </form>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
