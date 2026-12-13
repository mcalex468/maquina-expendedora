import Link from "next/link";
import { requireSection, can } from "@/lib/auth";
import { query } from "@/lib/db";
import { machines } from "@/lib/data";
import { euros, fecha, isOnline, RESULTS } from "@/lib/format";
import { Badge, PageHeader, SectionTitle, Stat } from "@/components/ui";

export default async function Inicio() {
  const user = await requireSection("inicio");
  const showMoney = can(user, "pedidos");

  const [ms, today, empty, days, recent] = await Promise.all([
    machines(),
    query<{ n: number; total: string; profit: string; failed: number }>(
      `SELECT count(*) FILTER (WHERE result = 'OK')::int AS n,
              coalesce(sum(price) FILTER (WHERE result = 'OK'), 0)::text AS total,
              coalesce(sum(price - cost) FILTER (WHERE result = 'OK'), 0)::text AS profit,
              count(*) FILTER (WHERE result = 'DISPENSE_FAILED')::int AS failed
         FROM sales
        WHERE (created_at AT TIME ZONE 'Europe/Madrid')::date = (now() AT TIME ZONE 'Europe/Madrid')::date`
    ),
    query<{ n: number; low: number }>(
      `SELECT count(*) FILTER (WHERE stock = 0)::int AS n,
              count(*) FILTER (WHERE stock > 0 AND stock <= greatest(1, capacity / 4))::int AS low
         FROM lanes WHERE product_id IS NOT NULL AND enabled`
    ),
    query<{ day: string; total: string; n: number }>(
      `SELECT to_char(d, 'YYYY-MM-DD') AS day,
              coalesce(sum(s.price), 0)::text AS total, count(s.id)::int AS n
         FROM generate_series((now() AT TIME ZONE 'Europe/Madrid')::date - 6,
                              (now() AT TIME ZONE 'Europe/Madrid')::date, interval '1 day') d
         LEFT JOIN sales s ON s.result = 'OK'
              AND (s.created_at AT TIME ZONE 'Europe/Madrid')::date = d::date
        GROUP BY d ORDER BY d`
    ),
    query<{ id: number; product_name: string; price: string; result: string; created_at: string; lane: number }>(
      "SELECT id, product_name, price::text, result, created_at, lane FROM sales ORDER BY created_at DESC LIMIT 6"
    ),
  ]);

  const refunds = showMoney
    ? (await query<{ n: number; total: string }>(
        "SELECT count(*)::int AS n, coalesce(sum(price), 0)::text AS total FROM sales WHERE result = 'REFUND_PENDING'"
      ))[0]
    : { n: 0, total: "0" };
  const online = ms.filter((m) => isOnline(m.last_seen)).length;
  const t = today[0];
  const max = Math.max(1, ...days.map((d) => Number(d.total)));

  return (
    <>
      <PageHeader title={`Hola, ${user.name.split(" ")[0]}`} subtitle="Resumen de hoy" />
      {refunds.n > 0 && (
        <Link href="/pedidos?resultado=REFUND_PENDING" className="mb-6 block rounded-2xl bg-sys-orange/10 px-4 py-3 text-[14px] text-[#8a4a00]">
          Hay <b>{refunds.n}</b> {refunds.n === 1 ? "producto cobrado que no cayó" : "productos cobrados que no cayeron"} ({euros(refunds.total)}). {refunds.n === 1 ? "Devuélvelo" : "Devuélvelos"} desde el portal de Nayax y márcalo aquí →
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat
          label="Máquinas online"
          value={`${online} / ${ms.length}`}
          tone={online === ms.length && ms.length > 0 ? "green" : "red"}
          hint={online < ms.length ? "Alguna máquina no está conectada" : "Todas conectadas"}
          href={can(user, "maquinas") ? "/maquinas" : undefined}
        />
        {showMoney && (
          <Stat label="Ventas de hoy" value={euros(t.total)} tone="neutral" hint={`${t.n} ${t.n === 1 ? "venta" : "ventas"} · beneficio ${euros(t.profit)}`} href="/pedidos" />
        )}
        <Stat
          label="Carriles agotados"
          value={empty[0].n}
          tone={empty[0].n > 0 ? "red" : "green"}
          hint={`${empty[0].low} con poco stock`}
          href={can(user, "stock") ? "/stock" : undefined}
        />
        <Stat
          label="Incidencias hoy"
          value={t.failed}
          tone={t.failed > 0 ? "red" : "neutral"}
          hint="Productos que no cayeron (cobro anulado)"
          href={showMoney ? "/pedidos?resultado=DISPENSE_FAILED" : undefined}
        />
      </div>

      {showMoney && (
        <div className="mt-6 grid gap-4 sm:mt-8 sm:gap-6 lg:grid-cols-5">
          <div className="card lg:col-span-3">
            <SectionTitle>Ventas de los últimos 7 días</SectionTitle>
            <div className="flex h-52 items-end gap-1.5 sm:gap-3">
              {days.map((d) => (
                <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
                  <div className="whitespace-nowrap text-[10px] font-medium text-ink-3 sm:text-[11px]">{Number(d.total) > 0 ? euros(d.total).replace(",00", "") : ""}</div>
                  <div
                    className={`w-full rounded-lg ${Number(d.total) > 0 ? "bg-gradient-to-t from-brand-600 to-brand-500" : "bg-black/[0.06]"}`}
                    style={{ height: `${Math.max(4, (Number(d.total) / max) * 160)}px` }}
                    title={`${d.n} ventas`}
                  />
                  <div className="whitespace-nowrap text-[10px] capitalize text-ink-4 sm:text-[11px]">
                    {new Date(d.day + "T12:00:00").toLocaleDateString("es-ES", { weekday: "short" }).replace(".", "")}
                    <span className="hidden sm:inline"> {new Date(d.day + "T12:00:00").getDate()}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="card lg:col-span-2">
            <SectionTitle
              action={
                <Link href="/pedidos" className="text-[14px] text-sys-blue hover:underline">
                  Ver todos
                </Link>
              }
            >
              Últimos pedidos
            </SectionTitle>
            {recent.length === 0 ? (
              <p className="text-[14px] text-ink-3">Aún no hay ventas registradas.</p>
            ) : (
              <ul className="divide-y divide-hairline/50">
                {recent.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-3 text-[14px]">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{s.product_name || `Carril ${s.lane}`}</div>
                      <div className="text-[12px] text-ink-4">{fecha(s.created_at)}</div>
                    </div>
                    <div className="text-right">
                      <div className="mb-1 font-semibold">{euros(s.price)}</div>
                      <Badge tone={RESULTS[s.result]?.tone}>{RESULTS[s.result]?.label ?? s.result}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </>
  );
}
