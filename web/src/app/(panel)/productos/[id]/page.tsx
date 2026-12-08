import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSection } from "@/lib/auth";
import { categories, products } from "@/lib/data";
import { Notice, PageHeader } from "@/components/ui";
import { ConfirmButton } from "@/components/ConfirmButton";
import { deleteProduct, saveProduct } from "../actions";

export default async function ProductoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  await requireSection("productos");
  const { id } = await params;
  const { error } = await searchParams;
  const isNew = id === "nuevo";
  const [cats, all] = await Promise.all([categories(), products()]);
  const p = isNew ? null : all.find((x) => String(x.id) === id);
  if (!isNew && !p) notFound();
  const hasBlob = !!process.env.BLOB_READ_WRITE_TOKEN;

  return (
    <>
      <PageHeader
        title={isNew ? "Nuevo producto" : p!.name}
        action={
          <Link href="/productos" className="btn-secondary">
            ← Volver
          </Link>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}

      <form action={saveProduct} className="card max-w-2xl space-y-4">
        <input type="hidden" name="id" value={p?.id ?? ""} />
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="label">Nombre *</label>
            <input name="name" required defaultValue={p?.name} className="input" />
          </div>
          <div>
            <label className="label">Código</label>
            <input name="code" defaultValue={p?.code} className="input" placeholder="Ej. 206" />
          </div>
        </div>
        <div>
          <label className="label">Descripción (se ve en la máquina)</label>
          <textarea name="description" rows={2} defaultValue={p?.description} className="input" />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label">Precio de venta (€) *</label>
            <input name="price" required inputMode="decimal" defaultValue={p?.price ?? ""} className="input" />
          </div>
          <div>
            <label className="label">Coste (€)</label>
            <input name="cost" inputMode="decimal" defaultValue={p?.cost ?? ""} className="input" placeholder="Para calcular beneficio" />
          </div>
          <div>
            <label className="label">IVA (%)</label>
            <input name="vat" inputMode="decimal" defaultValue={p?.vat ?? 21} className="input" />
          </div>
        </div>
        <div>
          <label className="label">Categoría</label>
          <select name="category_id" defaultValue={p?.category_id ?? ""} className="input">
            <option value="">— Sin categoría —</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid items-start gap-4 sm:grid-cols-[96px_1fr]">
          <div className="h-24 w-24 overflow-hidden rounded-xl bg-brand-50">
            {p?.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.image_url} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-3xl">🖼️</div>
            )}
          </div>
          <div className="space-y-2">
            <label className="label">Foto</label>
            <input
              type="file"
              name="image_file"
              accept="image/*"
              disabled={!hasBlob}
              className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-100 file:px-3 file:py-2 file:font-semibold file:text-brand-700"
            />
            {!hasBlob && (
              <p className="text-xs text-slate-500">Para subir fotos hay que conectar un Blob store en Vercel. Mientras, puedes pegar una URL:</p>
            )}
            <input name="image_url" defaultValue={p?.image_url} className="input" placeholder="https://... (URL de la imagen)" />
          </div>
        </div>

        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="adult_only" defaultChecked={p?.adult_only} className="h-4 w-4" />
            Solo mayores de 18
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked={p?.active ?? true} className="h-4 w-4" />
            Visible en la máquina
          </label>
        </div>

        <div className="flex gap-2 pt-2">
          <button className="btn-primary">Guardar</button>
          <Link href="/productos" className="btn-secondary">
            Cancelar
          </Link>
        </div>
      </form>

      {p && (
        <form action={deleteProduct} className="mt-6 max-w-2xl">
          <input type="hidden" name="id" value={p.id} />
          <ConfirmButton
            className="btn-secondary text-red-600"
            message={`¿Borrar "${p.name}"? Los carriles que lo tengan quedarán vacíos. Si solo quieres dejar de venderlo, mejor desmarca "Visible en la máquina".`}
          >
            Borrar producto
          </ConfirmButton>
        </form>
      )}
    </>
  );
}
