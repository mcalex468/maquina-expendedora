import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSection } from "@/lib/auth";
import { query } from "@/lib/db";
import { Notice, PageHeader } from "@/components/ui";
import { ConfirmButton } from "@/components/ConfirmButton";
import { changed } from "@/lib/changed";

async function save(form: FormData) {
  "use server";
  await requireSection("categorias");
  const id = Number(form.get("id") || 0);
  const name = String(form.get("name") ?? "").trim();
  const code = String(form.get("code") ?? "").trim();
  const sort = Number(form.get("sort") || 0);
  if (!name) return;
  try {
    if (id) await query("UPDATE categories SET name=$1, code=$2, sort=$3 WHERE id=$4", [name, code, sort, id]);
    else await query("INSERT INTO categories (name, code, sort) VALUES ($1,$2,$3)", [name, code, sort]);
  } catch {
    redirect("/categorias?error=1");
  }
  changed();
  revalidatePath("/categorias");
  redirect("/categorias?ok=1");
}

/** Guarda todas las categorias de la lista de una vez (boton "Guardar cambios"). */
async function saveAll(form: FormData) {
  "use server";
  await requireSection("categorias");
  const ids = form.getAll("ids").map(Number).filter(Boolean);
  try {
    for (const id of ids) {
      const name = String(form.get(`name_${id}`) ?? "").trim();
      if (!name) continue;
      await query("UPDATE categories SET name=$1, code=$2, sort=$3 WHERE id=$4", [
        name,
        String(form.get(`code_${id}`) ?? "").trim(),
        Number(form.get(`sort_${id}`) || 0),
        id,
      ]);
    }
  } catch {
    redirect("/categorias?error=1");
  }
  changed();
  revalidatePath("/categorias");
  redirect("/categorias?ok=1");
}

async function remove(form: FormData) {
  "use server";
  await requireSection("categorias");
  await query("DELETE FROM categories WHERE id = $1", [Number(form.get("id"))]);
  changed();
  revalidatePath("/categorias");
}

export default async function CategoriasPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  await requireSection("categorias");
  const sp = await searchParams;
  const cats = await query<{ id: number; code: string; name: string; sort: number; n: number }>(
    `SELECT c.id, c.code, c.name, c.sort, count(p.id)::int AS n
       FROM categories c LEFT JOIN products p ON p.category_id = c.id
      GROUP BY c.id ORDER BY c.sort, c.name`
  );
  return (
    <>
      <PageHeader title="Categorías" subtitle="En la máquina aparecerán como pestañas para filtrar productos. El orden más bajo sale primero." />
      {sp.ok && <Notice tone="ok">Categorías guardadas.</Notice>}
      {sp.error && <Notice tone="error">No se pudo guardar. Revisa que no haya dos categorías con el mismo código.</Notice>}
      <div className="card max-w-3xl">
        <form id="cats" action={saveAll} />
        <div className="space-y-2">
          {cats.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-2 border-b border-hairline/50 pb-3">
              <input form="cats" type="hidden" name="ids" value={c.id} />
              <input form="cats" name={`sort_${c.id}`} type="number" defaultValue={c.sort} className="input w-16 sm:w-20" title="Orden" />
              <input form="cats" name={`code_${c.id}`} defaultValue={c.code} className="input order-3 w-24 sm:order-none" placeholder="Código" />
              <input
                form="cats"
                name={`name_${c.id}`}
                defaultValue={c.name}
                className="input w-[calc(100%-4.5rem)] sm:w-auto sm:min-w-40 sm:flex-1"
              />
              <span className="order-4 flex-1 whitespace-nowrap text-[12px] text-ink-4 sm:order-none sm:w-24 sm:flex-none">
                {c.n} {c.n === 1 ? "producto" : "productos"}
              </span>
              <form action={remove} className="order-6 sm:order-none">
                <input type="hidden" name="id" value={c.id} />
                <ConfirmButton
                  className="btn-danger !px-3 !py-1.5"
                  message={`¿Borrar la categoría "${c.name}"? Sus productos quedarán sin categoría.`}
                >
                  Borrar
                </ConfirmButton>
              </form>
            </div>
          ))}
        </div>
        {cats.length > 0 && (
          <button form="cats" className="btn-primary mt-4 w-full sm:w-auto">
            Guardar cambios
          </button>
        )}
        <h3 className="mt-8 text-[15px] font-semibold">Añadir categoría</h3>
        <form action={save} className="mt-2 flex flex-wrap items-center gap-2">
          <input name="sort" type="number" defaultValue={cats.length} className="input w-16 sm:w-20" title="Orden" />
          <input name="code" className="input order-3 w-24 sm:order-none" placeholder="Código" />
          <input name="name" required className="input w-[calc(100%-4.5rem)] sm:w-auto sm:min-w-40 sm:flex-1" placeholder="Nueva categoría" />
          <button className="btn-primary order-4 flex-1 sm:order-none sm:flex-none">Añadir</button>
        </form>
      </div>
    </>
  );
}
