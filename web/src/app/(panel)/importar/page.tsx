import { requireSection } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { ImportButton } from "./ImportButton";

export default async function ImportarPage() {
  const user = await requireSection("maquinas");
  return (
    <>
      <PageHeader
        title="Cargar catálogo"
        subtitle="Carga de una vez los productos, packs, descuento por cantidad y carriles preparados para PRIMEPLUG 1 (lista de precios de diciembre)."
      />
      {user.role === "admin" ? (
        <div className="space-y-6">
          <div className="card max-w-xl border border-sys-red/40 text-[14px] text-ink-2">
            <b className="text-sys-red">Cuidado:</b> estos botones vuelven a poner el catálogo de diciembre tal cual (un solo producto por vaper, precios y carriles). Si ya has separado los vapers por sabor o has cambiado precios a mano, <b>no los pulses</b>: perderías esos cambios.
          </div>
          <ImportButton />
          <ImportButton test />
        </div>
      ) : <p className="text-ink-3">Solo el administrador puede cargar el catálogo.</p>}
    </>
  );
}
