import Link from "next/link";
import { requireSection } from "@/lib/auth";
import { KINDS, listIncidents } from "@/lib/incidents";
import { getNotify, mask } from "@/lib/notify";
import { euros, fecha } from "@/lib/format";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { NotifyForm } from "./NotifyForm";
import { saveNotes, setStatus } from "./actions";

export const dynamic = "force-dynamic";

export default async function IncidenciasPage({ searchParams }: { searchParams: Promise<{ todas?: string }> }) {
  const user = await requireSection("incidencias");
  const sp = await searchParams;
  const all = sp.todas === "1";
  const [rows, n] = await Promise.all([listIncidents(!all), user.role === "admin" ? getNotify() : null]);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Incidencias"
        subtitle="Productos que no cayeron y avisos de clientes desde el QR de la máquina. Márcalas como resueltas cuando las soluciones."
      />
      <div className="flex gap-2">
        <Link href="/incidencias" className={!all ? "btn-primary" : "btn-secondary"}>
          Abiertas
        </Link>
        <Link href="/incidencias?todas=1" className={all ? "btn-primary" : "btn-secondary"}>
          Todas
        </Link>
      </div>
      {rows.length === 0 ? (
        <Empty>{all ? "Todavía no hay incidencias." : "No hay incidencias abiertas. ¡Todo en orden!"}</Empty>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <div key={r.id} className="card space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={r.status === "abierta" ? "red" : "green"} dot>
                  {r.status === "abierta" ? "Abierta" : "Resuelta"}
                </Badge>
                <Badge tone={r.source === "maquina" ? "orange" : "blue"}>{r.source === "maquina" ? "Detectada por la máquina" : "Aviso de cliente"}</Badge>
                <span className="text-[13px] text-ink-4">
                  {fecha(r.created_at)} · {r.machine_name ?? "Máquina desconocida"}
                </span>
              </div>
              <div className="text-[16px] font-semibold">
                {KINDS[r.kind] ?? r.kind}
                {Number(r.amount) > 0 && <span className="ml-2 text-sys-red">{euros(Number(r.amount))} cobrado</span>}
              </div>
              {r.message && <p className="text-[14px] text-ink-2">{r.message}</p>}
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-ink-3">
                {r.contact && <span>Contacto: <b className="text-ink">{r.contact}</b></span>}
                {r.order_ref && <span>Pedido: {r.order_ref.slice(0, 12)}</span>}
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <form action={saveNotes} className="flex min-w-[240px] flex-1 gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <input name="notes" defaultValue={r.notes} className="input" placeholder="Notas (p.ej. devuelto en Nayax, carril revisado)" />
                  <button className="btn-secondary">Guardar</button>
                </form>
                <form action={setStatus}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="status" value={r.status === "abierta" ? "resuelta" : "abierta"} />
                  <button className={r.status === "abierta" ? "btn-primary" : "btn-secondary"}>
                    {r.status === "abierta" ? "Marcar resuelta" : "Reabrir"}
                  </button>
                </form>
              </div>
            </div>
          ))}
        </div>
      )}
      {n && <NotifyForm tg={mask(n.telegramToken)} tgChat={mask(n.telegramChat)} wa={mask(n.waPhone)} waKey={mask(n.waKey)} />}
    </div>
  );
}
