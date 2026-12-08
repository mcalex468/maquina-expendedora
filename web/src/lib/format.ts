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

export const RESULTS: Record<string, { label: string; tone: "green" | "orange" | "red" | "neutral" }> = {
  OK: { label: "Cobrada", tone: "green" },
  DENIED: { label: "Pago denegado", tone: "orange" },
  PAY_TIMEOUT: { label: "Sin pago", tone: "neutral" },
  CANCELLED: { label: "Cancelada", tone: "neutral" },
  DISPENSE_FAILED: { label: "No cayó · anulada", tone: "red" },
  UNAVAILABLE: { label: "No disponible", tone: "neutral" },
  REFUND_PENDING: { label: "Cobrado sin entregar · devolver", tone: "orange" },
  REFUNDED: { label: "Devuelto", tone: "neutral" },
};

/** Una maquina esta online si ha sincronizado en los ultimos 3 minutos. */
export const isOnline = (lastSeen: Date | string | null) =>
  !!lastSeen && Date.now() - new Date(lastSeen).getTime() < 3 * 60 * 1000;

export const laneLabel = (row: number, col: number) => row * 100 + col;
