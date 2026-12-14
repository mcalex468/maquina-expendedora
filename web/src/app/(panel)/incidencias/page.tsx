import Link from "next/link";
import { requireSection } from "@/lib/auth";
import { KINDS, listIncidents, salesByRef } from "@/lib/incidents";
import { getNotify, mask } from "@/lib/notify";
import { euros, fecha } from "@/lib/format";
import { Badge, Empty, Notice, PageHeader } from "@/components/ui";
import { NotifyForm } from "./NotifyForm";
import { saveNotes, saveStockAlert, setStatus } from "./actions";
import { getStockAlert } from "@/lib/stockAlert";

export const dynamic = "force-dynamic";

export default async function IncidenciasPage({ searchParams }: { searchParams: Promise<{ todas?: string; stock?: string }> }) {
  const user = await requireSection("incidencias");
  const sp = await searchParams;
  const all = sp.todas === "1";
  const [rows, n] = await Promise.all([listIncidents(!all), user.role === "admin" ? getNotify() : null]);
  const sales = await salesByRef(rows.map((r) => r.order_ref ?? ""));
  const sa = user.role === "admin" ? await getStockAlert() : null;
  const RES: Record<string, [string, string]> = {
    OK: ["✅", "cayó (sensor)"],
    REFUND_PENDING: ["❌", "NO cayó · cobrado, devolver"],
    REFUNDED: ["↩️", "NO cayó · ya devuelto"],
    DISPENSE_FAILED: ["❌", "NO cayó · no cobrado"],
  };
  return (
    <div className="space-y-6">
      <PageHeader
        title="Incidencias"
        subtitle="Productos que no cayeron, avisos de clientes desde el QR y avisos de stock bajo. Márcalas como resueltas cuando las soluciones."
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
                {r.notes.startsWith("POSIBLE AVISO FALSO") && <Badge tone="red">Posible aviso falso</Badge>}
                <span className="text-[13px] text-ink-4">
                  {fecha(r.created_at)} · {r.machine_name ?? "Máquina desconocida"}
                </span>
              </div>
              <div className="text-[16px] font-semibold">
                {KINDS[r.kind] ?? r.kind}
                {Number(r.amount) > 0 && <span className="ml-2 text-sys-red">{euros(Number(r.amount))} cobrado</span>}
              </div>
              {r.message && <p className="text-[14px] text-ink-2">{r.message}</p>}
              {r.order_ref && sales.get(r.order_ref) && (
                <div className="rounded-xl bg-black/[0.03] px-4 py-3 text-[13px]">
                  <div className="mb-1 font-medium text-ink-2">Lo que registró la máquina en esta compra:</div>
                  {sales.get(r.order_ref)!.map((l, i) => (
                    <div key={i} className="flex flex-wrap gap-x-2">
                      <span>{RES[l.result]?.[0] ?? "•"}</span>
                      <span className="font-medium">{l.product_name || "Producto"}</span>
                      <span className="text-ink-4">carril {l.lane ?? "?"} · {euros(Number(l.price))}</span>
                      <span className={l.result === "OK" ? "text-sys-green" : "text-sys-red"}>{RES[l.result]?.[1] ?? l.result}</span>
                    </div>
                  ))}
                </div>
              )}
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
      {sp.stock && <Notice tone="ok">Aviso de stock guardado.</Notice>}
      {sa && (
        <form action={saveStockAlert} className="card space-y-4">
          <div>
            <h2 className="text-[17px] font-semibold">Aviso de stock bajo</h2>
            <p className="mt-1 text-[14px] text-ink-3">
              Cuando un carril baja de este nivel te llega un mensaje con lo que hay que reponer (una sola vez por carril, hasta que lo repongas).
              Usa los mismos canales de abajo.
            </p>
          </div>
          <label className="flex items-center gap-2 text-[14px] font-medium">
            <input type="checkbox" name="enabled" defaultChecked={sa.enabled} className="h-5 w-5 accent-[#34c759]" /> Activado
          </label>
          <div className="flex flex-wrap items-center gap-2 text-[14px] text-ink-2">
            Avisar cuando quede el
            <input name="percent" type="number" min={0} max={90} defaultValue={sa.percent} className="input w-20 !py-1.5 text-center" />% o menos,
            o
            <input name="min" type="number" min={0} max={50} defaultValue={sa.min} className="input w-20 !py-1.5 text-center" />
            unidades o menos.
          </div>
          <p className="text-[13px] text-ink-4">
            Ejemplo: con 20 % y 2 uds., un carril de 15 avisa al quedar 3; uno de 8 avisa al quedar 2.
          </p>
          <button className="btn-primary">Guardar</button>
        </form>
      )}
      {n && <NotifyForm tg={mask(n.telegramToken)} tgChat={mask(n.telegramChat)} wa={mask(n.waPhone)} waKey={mask(n.waKey)} />}
    </div>
  );
}
