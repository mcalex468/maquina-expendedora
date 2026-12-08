import Link from "next/link";
import { requireSection } from "@/lib/auth";
import { listOffers } from "@/lib/offers";
import { euros } from "@/lib/format";
import { Badge, Empty, Notice, PageHeader } from "@/components/ui";
import { Icon } from "@/components/Icon";

export default async function OfertasPage({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  await requireSection("ofertas");
  const { ok } = await searchParams;
  const offers = await listOffers();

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
      {ok && <Notice tone="ok">Oferta guardada.</Notice>}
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
