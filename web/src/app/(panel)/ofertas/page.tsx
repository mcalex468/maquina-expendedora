import Link from "next/link";
import { requireSection } from "@/lib/auth";
import { listOffers } from "@/lib/offers";
import { euros } from "@/lib/format";
import { Badge, Empty, Notice, PageHeader } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { getQtyDiscount } from "@/lib/discount";
import { saveQtyDiscount, setAdultOffersVisible } from "./actions";

export default async function OfertasPage({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  await requireSection("ofertas");
  const { ok } = await searchParams;
  const offers = await listOffers();
  const qd = await getQtyDiscount();
  const rows = [0, 1, 2].map((i) => qd.tiers[i] ?? { min: "", pct: "" });

  return (
    <>
      <PageHeader
        title="Ofertas"
        subtitle="Packs con un precio especial. Al pagarlos, la máquina suelta cada producto desde su carril."
        action={
          <Link href="/ofertas/nueva" className="btn-primary">
            <Icon name="plus" />
            Nueva oferta
          </Link>
        }
      />
      {ok && (
        <Notice tone="ok">
          {ok === "descuento" ? "Descuento por cantidad guardado." : ok === "adultos" ? "Packs +18 actualizados." : "Oferta guardada."}
        </Notice>
      )}
      {offers.some((o) => o.adult) && (
        <div className="mb-6 flex w-full items-center gap-1.5 rounded-full bg-white p-1 shadow-soft sm:w-fit">
          <span className="whitespace-nowrap pl-3 pr-1 text-[13px] text-ink-3">Packs +18</span>
          <form action={setAdultOffersVisible} className="flex-1 sm:flex-none">
            <input type="hidden" name="show" value="0" />
            <button className="btn-secondary w-full whitespace-nowrap !px-4 !py-1.5">Ocultar todos</button>
          </form>
          <form action={setAdultOffersVisible} className="flex-1 sm:flex-none">
            <input type="hidden" name="show" value="1" />
            <button className="btn-secondary w-full whitespace-nowrap !px-4 !py-1.5">Mostrar todos</button>
          </form>
        </div>
      )}

      <form action={saveQtyDiscount} className="card mb-6 max-w-3xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-semibold">Descuento por cantidad</h2>
            <p className="mt-1 text-[13px] text-ink-3">
              Al comprar varios productos en la cesta. No se acumula con los packs: la máquina aplica lo que más le conviene al cliente.
            </p>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-[14px] font-medium">
            <input type="checkbox" name="enabled" defaultChecked={qd.enabled} className="h-5 w-5 accent-[#34c759]" />
            Activado
          </label>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {rows.map((t, i) => (
            <div key={i} className="flex items-center gap-2 rounded-2xl bg-canvas px-3 py-2 text-[14px]">
              <span className="text-ink-3">Desde</span>
              <input name={`min${i}`} type="number" min={2} defaultValue={t.min} className="input w-16 !px-2 !py-1.5 text-center" />
              <span className="text-ink-3">uds.</span>
              <input name={`pct${i}`} type="number" min={0} max={90} step={0.5} defaultValue={t.pct} className="input w-16 !px-2 !py-1.5 text-center" />
              <span className="text-ink-3">%</span>
            </div>
          ))}
        </div>
        <button className="btn-primary mt-4">Guardar descuento</button>
      </form>
      {offers.length === 0 ? (
        <Empty>
          Aún no hay ofertas. Crea una, por ejemplo «2 Oxbar + Pulpos por 26 €», y aparecerá en la máquina en una pestaña de Ofertas.
        </Empty>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {offers.map((o) => {
            const save = o.regular - o.price;
            return (
              <Link
                key={o.id}
                href={`/ofertas/${o.id}`}
                className={`card flex flex-col transition duration-300 hover:-translate-y-0.5 hover:shadow-lift ${o.active ? "" : "opacity-60"}`}
              >
                <div className="mb-4 flex h-32 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-brand-100 to-canvas">
                  {o.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={o.image_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Icon name="offer" size={34} className="text-brand-500" />
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {!o.active && <Badge>Oculta</Badge>}
                  {o.adult && <Badge tone="red">+18</Badge>}
                  {o.auto_apply && <Badge tone="blue">Automática en la cesta</Badge>}
                  {o.available === 0 ? <Badge tone="red">Sin stock</Badge> : <Badge tone="green">Quedan {o.available}</Badge>}
                </div>
                <div className="mt-2 text-[17px] font-semibold">{o.name}</div>
                <ul className="mt-1 text-[13px] text-ink-3">
                  {o.items.map((i) => (
                    <li key={i.product_id}>
                      {i.qty} × {i.name}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto flex items-baseline gap-2 pt-3">
                  <span className="text-[22px] font-semibold tracking-tightest">{euros(o.price)}</span>
                  {save > 0 && (
                    <>
                      <span className="text-[13px] text-ink-4 line-through">{euros(o.regular)}</span>
                      <span className="text-[13px] font-medium text-[#1f8a3b]">ahorra {euros(save)}</span>
                    </>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
