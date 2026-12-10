"use client";

import { useState } from "react";

export function ImportButton() {
  const [state, setState] = useState<"idle" | "busy" | "ok" | "error">("idle");
  const [msg, setMsg] = useState("");
  async function run() {
    setState("busy");
    setMsg("");
    try {
      const body = await fetch("/catalogo/catalogo.json", { cache: "no-store" }).then((r) => r.json());
      const machines = await fetch("/api/admin/maquinas").then((r) => r.json());
      body.lanes.machineId = machines[0]?.id;
      if (!body.lanes.machineId) throw new Error("No hay ninguna máquina creada");
      const res = await fetch("/api/admin/importar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await res.json();
      if (!res.ok || !j.ok) throw new Error(j.error || "Error al cargar");
      setState("ok");
      setMsg(`${Object.keys(j.products).length} productos, ${Object.keys(j.offers).length} packs, ${j.lanes?.length ?? 0} carriles y ${j.ads ?? 0} anuncios cargados.`);
    } catch (e) {
      setState("error");
      setMsg((e as Error).message);
    }
  }
  return (
    <div className="card max-w-xl space-y-4">
      <ul className="list-disc space-y-1 pl-5 text-[14px] text-ink-2">
        <li>11 productos con foto (vapers solo los sábados)</li>
        <li>6 packs: Fiesta, Party Max, Premium, Full Power, Noche Segura y Dulce</li>
        <li>Descuento por cantidad: 2 uds. −5 %, 3 o más −10 %</li>
        <li>Los 15 carriles asignados (el stock no se toca)</li>
        <li>9 anuncios: 4 para el banner de arriba y 5 de pantalla completa (marca, Noche Segura, descuento, Recovery Gummies, City Launcher)</li>
        <li>Logo PRIMEPLUG en blanco, estilo «PRIMEPLUG» y cuadrícula de 9</li>
        <li>Los productos y ofertas de prueba se ocultan (no se borran)</li>
      </ul>
      <button className="btn-primary w-full py-3" disabled={state === "busy"} onClick={run}>
        {state === "busy" ? "Cargando…" : "Cargar catálogo"}
      </button>
      {msg && <p className={`text-[14px] font-medium ${state === "ok" ? "text-sys-green" : "text-sys-red"}`}>{msg}</p>}
      {state === "ok" && (
        <a href="/stock" className="btn-secondary w-full">
          Ver Stock de máquina
        </a>
      )}
    </div>
  );
}
