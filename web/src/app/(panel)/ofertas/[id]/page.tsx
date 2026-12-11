import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSection } from "@/lib/auth";
import { products } from "@/lib/data";
import { listOffers } from "@/lib/offers";
import { Notice, PageHeader } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { ConfirmButton } from "@/components/ConfirmButton";
import { deleteOffer, saveOffer } from "../actions";
import { OfferForm } from "./OfferForm";
import { blobMode } from "@/lib/blob";

export default async function OfertaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  await requireSection("ofertas");
  const { id } = await params;
  const { error } = await searchParams;
  const isNew = id === "nueva";
  const [offers, prods] = await Promise.all([listOffers(), products(true)]);
  const o = isNew ? null : offers.find((x) => String(x.id) === id);
  if (!isNew && !o) notFound();

  return (
    <>
      <PageHeader
        title={isNew ? "Nueva oferta" : o!.name}
        action={
          <Link href="/ofertas" className="btn-secondary">
            <Icon name="back" />
            Ofertas
          </Link>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}
      <OfferForm
        action={saveOffer}
        offer={o}
        products={prods.map((p) => ({ id: p.id, name: p.name, price: p.price }))}
        blobEnabled={blobMode()}
      />
      {o && (
        <form action={deleteOffer} className="mt-6">
          <input type="hidden" name="id" value={o.id} />
          <ConfirmButton className="btn-danger" message={`¿Borrar la oferta "${o.name}"?`}>
            Borrar oferta
          </ConfirmButton>
        </form>
      )}
    </>
  );
}
