"use client";

import { useState } from "react";
import { euros } from "@/lib/format";
import { Uploader } from "@/components/Uploader";
import { Icon } from "@/components/Icon";

type P = { id: number; name: string; price: number };
type O = {
  id: number;
  name: string;
  description: string;
  price: number;
  image_url: string;
  active: boolean;
  auto_apply: boolean;
  items: { product_id: number; qty: number }[];
} | null | undefined;

export function OfferForm({
  action,
  offer,
  products,
  blobEnabled,
}: {
  action: (f: FormData) => void;
  offer: O;
  products: P[];
  blobEnabled: boolean | "client" | "server";
}) {
  const [items, setItems] = useState<{ productId: number; qty: number }[]>(
    offer?.items.map((i) => ({ productId: i.product_id, qty: i.qty })) ?? [{ productId: 0, qty: 1 }]
  );
  const [price, setPrice] = useState(offer ? String(offer.price) : "");
  const [image, setImage] = useState(offer?.image_url ?? "");
  const regular = items.reduce((a, i) => a + (products.find((p) => p.id === i.productId)?.price ?? 0) * i.qty, 0);
  const p = Number(price.replace(",", "."));
  const save = regular - (p || 0);

  return (
    <form action={action} className="card max-w-2xl space-y-6 p-8">
      <input type="hidden" name="id" value={offer?.id ?? ""} />
      <input type="hidden" name="items" value={JSON.stringify(items)} />
      <input type="hidden" name="image_url" value={image} />

      <div>
        <label className="label">Nombre de la oferta *</label>
        <input name="name" required defaultValue={offer?.name} className="input" placeholder="Ej. Pack fiesta: 2 Oxbar + Pulpos" />
      </div>
      <div>
        <label className="label">Descripción (se ve en la máquina)</label>
        <input name="description" defaultValue={offer?.description} className="input" placeholder="Ej. Llévate el pack y ahorra" />
      </div>

      <div>
        <div className="label">Productos que incluye</div>
        <div className="space-y-2">
          {items.map((it, i) => (
            <div key={i} className="flex items-center gap-2">
              <select
                className="input flex-1"
                value={it.productId || ""}
                onChange={(e) => setItems((l) => l.map((x, j) => (j === i ? { ...x, productId: Number(e.target.value) } : x)))}
              >
                <option value="">Elige un producto…</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {euros(p.price)}
                  </option>
                ))}
              </select>
              <div className="flex items-center rounded-full bg-black/[0.05]">
                <button type="button" className="px-3 py-2" onClick={() => setItems((l) => l.map((x, j) => (j === i ? { ...x, qty: Math.max(1, x.qty - 1) } : x)))}>
                  −
                </button>
                <span className="w-6 text-center text-[14px] font-semibold">{it.qty}</span>
                <button type="button" className="px-3 py-2" onClick={() => setItems((l) => l.map((x, j) => (j === i ? { ...x, qty: Math.min(10, x.qty + 1) } : x)))}>
                  +
                </button>
              </div>
              <button
                type="button"
                className="rounded-full p-2 text-ink-4 hover:bg-sys-red/10 hover:text-sys-red"
                onClick={() => setItems((l) => (l.length > 1 ? l.filter((_, j) => j !== i) : [{ productId: 0, qty: 1 }]))}
                title="Quitar"
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="mt-3 text-[14px] font-medium text-sys-blue hover:underline" onClick={() => setItems((l) => [...l, { productId: 0, qty: 1 }])}>
          + Añadir otro producto
        </button>
      </div>

      <div className="grid items-end gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Precio de la oferta (€) *</label>
          <input name="price" required inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className="input" />
        </div>
        <div className="rounded-xl bg-canvas px-4 py-2.5 text-[14px]">
          Por separado: <b>{euros(regular)}</b>
          {p > 0 && regular > 0 && (
            <span className={save > 0 ? "ml-2 text-[#1f8a3b]" : "ml-2 text-[#b35f00]"}>
              {save > 0 ? `ahorra ${euros(save)}` : "¡más caro que por separado!"}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-20 w-32 items-center justify-center overflow-hidden rounded-xl bg-canvas">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" className="h-full w-full object-cover" />
          ) : (
            <Icon name="offer" size={26} className="text-ink-4" />
          )}
        </div>
        <div className="space-y-2">
          <div className="text-[14px] font-medium">Foto de la oferta (opcional)</div>
          <div className="flex items-center gap-3">
            <Uploader folder="productos" accept="image/*" label={image ? "Cambiar" : "Subir foto"} enabled={blobEnabled} className="btn-secondary py-2" onDone={(f) => setImage(f[0]?.url ?? image)} />
            {image && (
              <button type="button" className="text-[13px] text-sys-red hover:underline" onClick={() => setImage("")}>
                Quitar
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <label className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3 text-[14px]">
          <span>
            Visible en la máquina
            <span className="block text-[12px] text-ink-4">Sale en la pestaña Ofertas</span>
          </span>
          <input type="checkbox" name="active" defaultChecked={offer?.active ?? true} className="h-5 w-5 accent-sys-green" />
        </label>
        <label className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3 text-[14px]">
          <span>
            Aplicar también en la cesta
            <span className="block text-[12px] text-ink-4">Si el cliente elige estos productos por separado, paga el precio de la oferta</span>
          </span>
          <input type="checkbox" name="auto_apply" defaultChecked={offer?.auto_apply ?? false} className="h-5 w-5 accent-sys-green" />
        </label>
      </div>

      <button className="btn-primary">Guardar oferta</button>
    </form>
  );
}
