import { AuthShell } from "@/components/AuthShell";
import { KINDS } from "@/lib/incidents";
import { ReportForm } from "./ReportForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Avisar de un problema · PRIMEPLUG" };

/** Pagina publica a la que lleva el QR de la maquina: ?m=<maquina>&r=<codigo de la compra> */
export default async function ReportarPage({ searchParams }: { searchParams: Promise<{ m?: string; r?: string }> }) {
  const sp = await searchParams;
  const m = String(Number(sp.m) || "");
  const r = String(sp.r ?? "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 80);
  const kinds = Object.entries(KINDS);
  if (r) kinds.sort(([a], [b]) => (a === "no_cayo" ? -1 : b === "no_cayo" ? 1 : 0));
  return (
    <AuthShell title="¿Algún problema?" subtitle="Cuéntanos qué ha pasado con la máquina y lo solucionamos.">
      <ReportForm m={m} r={r} kinds={kinds} />
    </AuthShell>
  );
}
