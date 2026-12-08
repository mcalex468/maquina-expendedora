import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSection } from "@/lib/auth";
import { machines } from "@/lib/data";
import { fecha, isOnline } from "@/lib/format";
import { Badge, Notice, PageHeader } from "@/components/ui";
import { ConfirmButton } from "@/components/ConfirmButton";
import { deleteMachine, regenerateToken, updateMachine } from "../actions";

export default async function MaquinaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string }>;
}) {
  await requireSection("maquinas");
  const { id } = await params;
  const { ok } = await searchParams;
  const m = (await machines()).find((x) => String(x.id) === id);
  if (!m) notFound();
  const online = isOnline(m.last_seen);
  const ui = m.ui ?? {};

  return (
    <>
      <PageHeader
        title={m.name}
        subtitle={`Última conexión: ${fecha(m.last_seen)}${m.status.appVersion ? ` · app ${m.status.appVersion}` : ""}`}
        action={
          <div className="flex items-center gap-3">
            <Badge tone={online ? "green" : "red"} dot>
              {online ? "Online" : "Sin conexión"}
            </Badge>
            <Link href={`/stock?m=${m.id}`} className="btn-secondary">
              Ver stock
            </Link>
          </div>
        }
      />
      {ok && <Notice tone="ok">Cambios guardados.</Notice>}

      <form action={updateMachine} className="card max-w-3xl space-y-5 p-8">
        <input type="hidden" name="id" value={m.id} />
        <h2 className="text-[17px] font-semibold">Datos de la máquina</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Nombre</label>
            <input name="name" defaultValue={m.name} className="input" />
          </div>
          <div>
            <label className="label">Código / número de serie</label>
            <input name="code" defaultValue={m.code} className="input" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Ubicación</label>
            <input name="location" defaultValue={m.location} className="input" />
          </div>
          <div>
            <label className="label">Filas</label>
            <input name="grid_rows" type="number" min={1} max={10} defaultValue={m.grid_rows} className="input" />
          </div>
          <div>
            <label className="label">Carriles por fila</label>
            <input name="grid_cols" type="number" min={1} max={10} defaultValue={m.grid_cols} className="input" />
          </div>
        </div>

        <h2 className="pt-3 text-[17px] font-semibold">Textos de la pantalla</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label">Mensaje de bienvenida</label>
            <input name="welcome" defaultValue={ui.welcome} className="input" placeholder="Bienvenido a PRIMEPLUG" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Pie de pantalla</label>
            <input name="footer" defaultValue={ui.footer} className="input" placeholder="Pago con tarjeta y móvil · Vapers solo +18" />
          </div>
          <div>
            <label className="label">Instagram</label>
            <input name="instagram" defaultValue={ui.instagram} className="input" placeholder="@primeplugoficial" />
          </div>
          <div>
            <label className="label">Web oficial</label>
            <input name="website" defaultValue={ui.website} className="input" placeholder="https://..." />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Enlace para dejar reseña</label>
            <input name="reviews" defaultValue={ui.reviews} className="input" placeholder="https://g.page/r/..." />
          </div>
        </div>
        <button className="btn-primary">Guardar</button>
      </form>

      <div className="card mt-6 max-w-3xl p-8">
        <h2 className="text-[17px] font-semibold">Conexión de la app de la máquina</h2>
        <p className="mt-1 text-[14px] text-ink-3">
          La app de la máquina usa esta clave para conectarse a la web. Se pone una sola vez en la app (Administración → Ajustes).
        </p>
        <div className="mt-4 select-all break-all rounded-2xl bg-canvas p-4 font-mono text-[13px] text-ink-2">{m.token}</div>
        <form action={regenerateToken} className="mt-3">
          <input type="hidden" name="id" value={m.id} />
          <ConfirmButton
            className="btn-secondary"
            message="Si cambias la clave, la máquina dejará de conectarse hasta que pongas la nueva en la app. ¿Seguro?"
          >
            Generar clave nueva
          </ConfirmButton>
        </form>
      </div>

      <form action={deleteMachine} className="mt-6">
        <input type="hidden" name="id" value={m.id} />
        <ConfirmButton
          className="btn-danger"
          message={`¿Borrar la máquina "${m.name}" y todos sus carriles? Las ventas se conservan.`}
        >
          Borrar máquina
        </ConfirmButton>
      </form>
    </>
  );
}
