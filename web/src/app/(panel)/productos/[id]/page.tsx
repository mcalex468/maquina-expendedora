import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSection } from "@/lib/auth";
import { categories, products } from "@/lib/data";
import { Notice, PageHeader } from "@/components/ui";
import { DAYS, WEEK } from "@/lib/format";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Icon } from "@/components/Icon";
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
            <Icon name="back" />
            Productos
          </Link>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}

      <form action={saveProduct} className="card max-w-2xl space-y-5 p-8">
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
          <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl bg-canvas">
            {p?.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.image_url} alt="" className="h-full w-full object-cover" />
            ) : (
              <Icon name="image" size={26} className="text-ink-4" />
            )}
          </div>
          <div className="space-y-2">
            <label className="label">Foto</label>
            <input
              type="file"
              name="image_file"
              accept="image/*"
              disabled={!hasBlob}
              className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-black/[0.05] file:px-4 file:py-2 file:text-[13px] file:font-medium file:text-ink"
            />
            {!hasBlob && (
              <p className="text-[12px] text-ink-4">Para subir fotos hay que conectar un Blob store en Vercel. Mientras, puedes pegar una URL:</p>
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

        <div>
          <div className="label">Ocultar automáticamente estos días</div>
          <div className="flex flex-wrap gap-2">
            {WEEK.map((d) => (
              <label key={d} className="cursor-pointer">
                <input type="checkbox" name={`day_${d}`} defaultChecked={p?.hidden_days.includes(d)} className="peer sr-only" />
                <span className="inline-block rounded-full bg-black/[0.05] px-3.5 py-1.5 text-[13px] font-medium text-ink-3 transition peer-checked:bg-ink peer-checked:text-white">
                  {DAYS[d].slice(0, 3)}
                </span>
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-[12px] text-ink-4">Esos días no aparece en la máquina (hora de Madrid). Útil, por ejemplo, para quitar los +18 los viernes.</p>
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
            className="btn-danger"
            message={`¿Borrar "${p.name}"? Los carriles que lo tengan quedarán vacíos. Si solo quieres dejar de venderlo, mejor desmarca "Visible en la máquina".`}
          >
            Borrar producto
          </ConfirmButton>
        </form>
      )}
    </>
  );
}
