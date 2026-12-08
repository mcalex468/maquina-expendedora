const eur = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

export const euros = (v: number | string | null | undefined) => eur.format(Number(v ?? 0));

export const fecha = (d: Date | string | null | undefined) =>
  d
    ? new Date(d).toLocaleString("es-ES", {
        timeZone: "Europe/Madrid",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

export const RESULTS: Record<string, { label: string; color: string }> = {
  OK: { label: "Cobrada", color: "bg-emerald-100 text-emerald-800" },
  DENIED: { label: "Pago denegado", color: "bg-amber-100 text-amber-800" },
  PAY_TIMEOUT: { label: "Sin pago", color: "bg-slate-100 text-slate-700" },
  CANCELLED: { label: "Cancelada", color: "bg-slate-100 text-slate-700" },
  DISPENSE_FAILED: { label: "No cayó (anulada)", color: "bg-red-100 text-red-800" },
  UNAVAILABLE: { label: "Máquina no disponible", color: "bg-slate-100 text-slate-700" },
};

/** Una maquina esta online si ha sincronizado en los ultimos 3 minutos. */
export const isOnline = (lastSeen: Date | string | null) =>
  !!lastSeen && Date.now() - new Date(lastSeen).getTime() < 3 * 60 * 1000;

export const laneLabel = (row: number, col: number) => row * 100 + col;
