import Link from "next/link";
import { requireSection } from "@/lib/auth";
import { runAnalysis, type Analysis } from "@/lib/analytics";
import { euros } from "@/lib/format";
import { Badge, Notice, PageHeader, Stat } from "@/components/ui";
import { Icon } from "@/components/Icon";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PERIODS = [7, 30, 90];
const DAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const REC: Record<string, { label: string; tone: "green" | "orange" | "red" | "blue" }> = {
  subir: { label: "Subir precio", tone: "green" },
  bajar: { label: "Bajar precio", tone: "orange" },
  revisar: { label: "Revisar", tone: "red" },
  pack: { label: "Pack", tone: "blue" },
};

function Bars({ values, labels, every = 1 }: { values: number[]; labels: string[]; every?: number }) {
  const max = Math.max(...values, 0.01);
  return (
    <div className="flex h-36 items-end gap-[3px]">
      {values.map((v, i) => (
        <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${labels[i]}: ${euros(v)}`}>
          <div className="w-full rounded-t-md bg-brand-500/80" style={{ height: `${Math.max(2, (v / max) * 100)}%` }} />
          <span className="h-3 text-[10px] leading-3 text-ink-4">{i % every === 0 ? labels[i] : ""}</span>
        </div>
      ))}
    </div>
  );
}

function Restock({ a }: { a: Analysis }) {
  if (!a.restock.length) return <p className="text-[14px] text-ink-3">No hay carriles con producto.</p>;
  return (
    <div className="space-y-2">
      {a.restock.slice(0, 8).map((r) => {
        const pct = r.capacity ? Math.round((r.stock / r.capacity) * 100) : 0;
        const urgent = r.days_left !== null && r.days_left <= 3;
        return (
          <div key={`${r.machine}-${r.lane}`} className="flex items-center gap-3 text-[14px]">
            <span className="w-12 text-ink-4">{r.lane}</span>
            <span className="min-w-0 flex-1 truncate">{r.name}</span>
            <div className="hidden h-2 w-24 overflow-hidden rounded-full bg-black/5 sm:block">
              <div className={`h-full ${pct <= 20 ? "bg-sys-red" : "bg-sys-green"}`} style={{ width: `${pct}%` }} />
            </div>
            <span className="w-14 text-right text-ink-3">
              {r.stock}/{r.capacity}
            </span>
            <span className={`w-28 text-right ${urgent ? "font-semibold text-sys-red" : "text-ink-3"}`}>
              {r.days_left === null ? "sin ventas" : r.days_left < 1 ? "hoy" : Math.round(r.days_left) === 1 ? "~1 día" : `~${Math.round(r.days_left)} días`}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default async function AnalisisPage({ searchParams }: { searchParams: Promise<{ d?: string; ejemplo?: string }> }) {
  await requireSection("analisis");
  const sp = await searchParams;
  const days = PERIODS.includes(Number(sp.d)) ? Number(sp.d) : 30;
  const demo = sp.ejemplo === "1";
  const { data: a, error } = await runAnalysis(days, demo);
  const q = (d: number, e: boolean) => `/analisis?d=${d}${e ? "&ejemplo=1" : ""}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Análisis"
        subtitle="Qué se vende más, a qué hora, qué packs funcionan y qué precios probar. Lo calcula Python con tus ventas reales: reglas de asociación, previsión de demanda y clasificación ABC. Gratis, sin servicios de pago."
      />
      <div className="flex flex-wrap items-center gap-2">
        {PERIODS.map((d) => (
          <Link key={d} href={q(d, demo)} className={d === days ? "btn-primary" : "btn-secondary"}>
            {d} días
          </Link>
        ))}
        <span className="mx-1 h-6 w-px bg-hairline" />
        <Link href={q(days, !demo)} className={demo ? "btn-primary" : "btn-secondary"}>
          <Icon name="sparkles" size={16} />
          {demo ? "Viendo datos de ejemplo" : "Ver con datos de ejemplo"}
        </Link>
      </div>
      {demo && (
        <Notice>
          Son <b>ventas inventadas</b> para que veas cómo quedará esta página cuando la máquina lleve tiempo vendiendo. Pulsa otra vez el botón para
          volver a tus datos.
        </Notice>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {a && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Facturado" value={euros(a.summary.revenue)} hint={`${euros(a.summary.per_day)} al día`} />
            <Stat label="Beneficio" value={euros(a.summary.profit)} hint="precio − coste" tone="green" />
            <Stat label="Compras" value={a.summary.orders} hint={`${a.summary.units} productos`} />
            <Stat label="Ticket medio" value={euros(a.summary.avg_ticket)} hint="por compra" />
          </div>

          <div className="card space-y-2">
            <h2 className="flex items-center gap-2 text-[17px] font-semibold">
              <Icon name="sparkles" size={18} className="text-brand-500" /> Lo importante
            </h2>
            <ul className="list-disc space-y-1 pl-5 text-[15px] text-ink-2">
              {a.insights.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card">
              <h2 className="mb-3 text-[17px] font-semibold">Productos más vendidos</h2>
              {a.top_products.length === 0 ? (
                <p className="text-[14px] text-ink-3">Sin ventas en este periodo.</p>
              ) : (
                <div className="space-y-2.5">
                  {a.top_products.map((p, i) => (
                    <div key={i} className="text-[14px]">
                      <div className="flex items-baseline gap-2">
                        <span className="w-5 text-ink-4">{i + 1}</span>
                        <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                        {p.abc && (
                          <span
                            title={p.abc === "A" ? "Clase A: de lo que más factura" : p.abc === "B" ? "Clase B" : "Clase C: factura poco"}
                            className={`rounded-md px-1.5 text-[11px] font-semibold ${p.abc === "A" ? "bg-brand-500/10 text-brand-600" : "bg-black/5 text-ink-3"}`}
                          >
                            {p.abc}
                          </span>
                        )}
                        {p.trend && p.trend !== "estable" && (
                          <span className={`text-[12px] ${p.trend === "sube" ? "text-sys-green" : "text-sys-red"}`}>{p.trend === "sube" ? "▲" : "▼"}</span>
                        )}
                        <span className="text-ink-3">{p.units} uds.</span>
                        <span className="w-20 text-right font-medium">{euros(p.revenue)}</span>
                      </div>
                      <div className="ml-7 mt-1 h-1.5 overflow-hidden rounded-full bg-black/5">
                        <div
                          className="h-full rounded-full bg-brand-500"
                          style={{ width: `${(p.units / Math.max(...a.top_products.map((x) => x.units))) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="card">
              <h2 className="mb-3 text-[17px] font-semibold">Packs más vendidos</h2>
              {a.top_packs.length === 0 ? (
                <p className="text-[14px] text-ink-3">Ningún pack vendido en este periodo.</p>
              ) : (
                <div className="space-y-2">
                  {a.top_packs.map((o, i) => (
                    <div key={i} className="flex items-baseline gap-2 text-[14px]">
                      <span className="w-5 text-ink-4">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate font-medium">{o.name}</span>
                      <span className="text-ink-3">{o.sold} {o.sold === 1 ? "vendido" : "vendidos"}</span>
                      <span className="w-20 text-right font-medium">{euros(o.revenue)}</span>
                    </div>
                  ))}
                </div>
              )}
              {a.never_sold_packs.length > 0 && (
                <p className="mt-3 text-[13px] text-ink-4">Sin ventas: {a.never_sold_packs.join(", ")}</p>
              )}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card">
              <h2 className="mb-3 text-[17px] font-semibold">Ideas de packs</h2>
              <p className="mb-3 text-[13px] text-ink-3">Productos que la gente compra juntos y todavía no tienen pack.</p>
              {a.pack_ideas.length === 0 ? (
                <p className="text-[14px] text-ink-3">Aún no hay suficientes compras de varios productos.</p>
              ) : (
                <div className="space-y-3">
                  {a.pack_ideas.map((p, i) => (
                    <div key={i} className="rounded-2xl bg-black/[0.03] p-3 text-[14px]">
                      <div className="font-medium">{p.products.join(" + ")}</div>
                      <div className="text-ink-3">
                        Juntos {p.together} veces · {p.confidence} % de las veces · {String(p.lift).replace(".", ",")}× más de lo normal
                      </div>
                      <div className="text-ink-3">
                        Sueltos {euros(p.regular)} → pack a <b className="text-ink">{euros(p.price)}</b>
                      </div>
                    </div>
                  ))}
                  <Link href="/ofertas/nueva" className="btn-secondary">
                    <Icon name="plus" size={16} /> Crear un pack
                  </Link>
                </div>
              )}
            </div>
            <div className="card">
              <h2 className="mb-3 text-[17px] font-semibold">Precios a probar</h2>
              {a.recommendations.length === 0 ? (
                <p className="text-[14px] text-ink-3">Nada que cambiar por ahora.</p>
              ) : (
                <div className="space-y-3">
                  {a.recommendations.map((r, i) => (
                    <div key={i} className="flex gap-3 text-[14px]">
                      <div className="w-28 shrink-0">
                        <Badge tone={REC[r.kind]?.tone ?? "neutral"}>{REC[r.kind]?.label ?? r.kind}</Badge>
                      </div>
                      <p className="text-ink-2">{r.text}</p>
                    </div>
                  ))}
                </div>
              )}
              <p className="mt-4 text-[12px] text-ink-4">Son sugerencias a partir de tus ventas: decide tú si las aplicas.</p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card">
              <h2 className="mb-3 text-[17px] font-semibold">Ventas por hora</h2>
              <Bars values={a.hours} labels={a.hours.map((_, h) => `${h}h`)} every={3} />
            </div>
            <div className="card">
              <h2 className="mb-3 text-[17px] font-semibold">Ventas por día de la semana</h2>
              <Bars values={a.weekdays} labels={DAYS} />
            </div>
          </div>

          <div className="card">
            <h2 className="mb-1 text-[17px] font-semibold">Previsión de los próximos 7 días</h2>
            <p className="mb-3 text-[13px] text-ink-3">Unidades que se espera vender, según la tendencia y el día de la semana.</p>
            {a.forecast.length === 0 ? (
              <p className="text-[14px] text-ink-3">Hace falta más historial de ventas.</p>
            ) : (
              <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
                {a.forecast.map((f, i) => (
                  <div key={i} className="flex items-baseline gap-2 text-[14px]">
                    <span className="min-w-0 flex-1 truncate">{f.name}</span>
                    <span className="font-medium">~{Math.round(f.next7)} uds.</span>
                    <span
                      className={`w-24 text-right text-[12px] ${f.trend === "sube" ? "text-sys-green" : f.trend === "baja" ? "text-sys-red" : "text-ink-4"}`}
                    >
                      {f.trend === "sube" ? `▲ sube ${f.trend_pct} %` : f.trend === "baja" ? `▼ baja ${Math.abs(f.trend_pct)} %` : "estable"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <h2 className="mb-1 text-[17px] font-semibold">Cuándo reponer</h2>
            <p className="mb-3 text-[13px] text-ink-3">Días que quedan hasta vaciarse cada carril, según lo que se vende.</p>
            <Restock a={a} />
          </div>
          <p className="text-center text-[12px] text-ink-4">Calculado en Python{a.engine === "numpy" ? " con numpy" : ""} · sin servicios de pago</p>
        </>
      )}
    </div>
  );
}
