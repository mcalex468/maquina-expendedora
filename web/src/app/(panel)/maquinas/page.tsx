import Link from "next/link";
import { requireSection } from "@/lib/auth";
import { machines } from "@/lib/data";
import { query } from "@/lib/db";
import { euros, fecha, isOnline } from "@/lib/format";
import { Badge, PageHeader } from "@/components/ui";
import { createMachine } from "./actions";

export default async function MaquinasPage() {
  await requireSection("maquinas");
  const [ms, stats] = await Promise.all([
    machines(),
    query<{ machine_id: number; empty: number; units: number; today: string }>(
      `SELECT m.id AS machine_id,
              (SELECT count(*)::int FROM lanes l WHERE l.machine_id = m.id AND l.product_id IS NOT NULL AND l.enabled AND l.stock = 0) AS empty,
              (SELECT coalesce(sum(stock), 0)::int FROM lanes l WHERE l.machine_id = m.id AND l.product_id IS NOT NULL) AS units,
              (SELECT coalesce(sum(price), 0)::text FROM sales s WHERE s.machine_id = m.id AND s.result = 'OK'
                  AND (s.created_at AT TIME ZONE 'Europe/Madrid')::date = (now() AT TIME ZONE 'Europe/Madrid')::date) AS today
         FROM machines m`
    ),
  ]);
  const st = new Map(stats.map((s) => [s.machine_id, s]));

  return (
    <>
      <PageHeader title="Máquinas" subtitle="Estado en directo de cada máquina. Se actualiza cada vez que la máquina se conecta." />
      <div className="grid gap-4 lg:grid-cols-2">
        {ms.map((m) => {
          const s = st.get(m.id);
          const online = isOnline(m.last_seen);
          return (
            <Link key={m.id} href={`/maquinas/${m.id}`} className="card transition hover:shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-lg font-bold">{m.name}</div>
                  <div className="text-xs text-slate-500">
                    {m.code} · {m.model} {m.location && `· ${m.location}`}
                  </div>
                </div>
                <Badge className={online ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}>
                  {online ? "Online" : "Sin conexión"}
                </Badge>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div>
                  <div className="text-xs text-slate-500">Motores</div>
                  <div className="font-semibold">{m.last_seen ? (m.status.motor ? "✅ OK" : "⚠️ Fallo") : "—"}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Nayax</div>
                  <div className="font-semibold">{m.last_seen ? (m.status.nayax ? "✅ OK" : "⚠️ Fallo") : "—"}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Unidades</div>
                  <div className="font-semibold">
                    {s?.units ?? 0} {s?.empty ? <span className="text-red-600">· {s.empty} agotados</span> : null}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Hoy</div>
                  <div className="font-semibold">{euros(s?.today)}</div>
                </div>
              </div>
              <div className="mt-3 text-xs text-slate-500">Última conexión: {fecha(m.last_seen)}</div>
            </Link>
          );
        })}
      </div>

      <details className="card mt-6 max-w-2xl">
        <summary className="cursor-pointer font-semibold">+ Añadir otra máquina</summary>
        <form action={createMachine} className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Nombre</label>
            <input name="name" required className="input" placeholder="PRIMEPLUG 2" />
          </div>
          <div>
            <label className="label">Código / número de serie</label>
            <input name="code" className="input" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Ubicación</label>
            <input name="location" className="input" placeholder="Dirección o local" />
          </div>
          <div>
            <label className="label">Filas</label>
            <input name="grid_rows" type="number" min={1} max={10} defaultValue={5} className="input" />
          </div>
          <div>
            <label className="label">Carriles por fila</label>
            <input name="grid_cols" type="number" min={1} max={10} defaultValue={10} className="input" />
          </div>
          <div className="sm:col-span-2">
            <button className="btn-primary">Crear máquina</button>
          </div>
        </form>
      </details>
    </>
  );
}
