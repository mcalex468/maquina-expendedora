import Link from "next/link";
import { requireSection } from "@/lib/auth";
import { categories, lanes as getLanes, machines } from "@/lib/data";
import { query } from "@/lib/db";
import { readVisual } from "@/lib/themes";
import { Empty, PageHeader } from "@/components/ui";
import { VisualEditor } from "./VisualEditor";
import { blobMode } from "@/lib/blob";

export default async function AppVisualPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await requireSection("appvisual");
  const { m } = await searchParams;
  const ms = await machines();
  if (!ms.length) {
    return (
      <>
        <PageHeader title="App visual" />
        <Empty>No hay máquinas.</Empty>
      </>
    );
  }
  const machine = ms.find((x) => String(x.id) === m) ?? ms[0];
  const [lanes, cats, firstAd] = await Promise.all([
    getLanes(machine.id),
    categories(),
    query<{ url: string; kind: string; slot: string }>("SELECT url, kind, slot FROM ads WHERE active ORDER BY sort, id LIMIT 12"),
  ]);
  const products = lanes
    .filter((l) => l.product_id && l.enabled)
    .map((l) => ({ name: l.product_name ?? "", price: l.price ?? 0, image: l.image_url ?? "", soldOut: l.stock === 0 }));

  return (
    <>
      <PageHeader
        title="App visual"
        subtitle="Cómo se ve la pantalla de la máquina. Los cambios llegan a la máquina en menos de un minuto."
        action={
          ms.length > 1 ? (
            <div className="flex flex-wrap gap-2">
              {ms.map((x) => (
                <Link key={x.id} href={`/app-visual?m=${x.id}`} className={x.id === machine.id ? "btn-primary" : "btn-secondary"}>
                  {x.name}
                </Link>
              ))}
            </div>
          ) : undefined
        }
      />
      <VisualEditor
        machineId={machine.id}
        initial={readVisual(machine.ui)}
        products={products}
        categories={cats.map((c) => c.name)}
        ads={firstAd}
        blobEnabled={blobMode()}
      />
    </>
  );
}
