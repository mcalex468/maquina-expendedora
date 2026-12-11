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
          <ImportButton />
          <ImportButton test />
        </div>
      ) : <p className="text-ink-3">Solo el administrador puede cargar el catálogo.</p>}
    </>
  );
}
