"use client";

import { useState } from "react";

export function ImportButton({ test = false }: { test?: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "ok" | "error">("idle");
  const [msg, setMsg] = useState("");
  async function run() {
    setState("busy");
    setMsg("");
    try {
      const body = await fetch("/catalogo/catalogo.json", { cache: "no-store" }).then((r) => r.json());
      if (test) {
        // Modo prueba: todo visible todos los dias, productos a 0,10 y packs a 0,03
        for (const p of body.products) { p.price = 0.1; p.hiddenDays = []; }
        for (const o of body.offers) o.price = 0.03;
      }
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
      {test ? (
        <>
          <h2 className="text-[17px] font-semibold">Modo prueba</h2>
          <ul className="list-disc space-y-1 pl-5 text-[14px] text-ink-2">
            <li>Todos los productos a 0,10 € y todos los packs a 0,03 €</li>
            <li>Vapers y Hi Taste visibles todos los días (para probar el DNI)</li>
            <li>Cuando acabes, pulsa «Cargar catálogo» de arriba para volver a los precios reales</li>
          </ul>
        </>
      ) : (
      <ul className="list-disc space-y-1 pl-5 text-[14px] text-ink-2">
        <li>11 productos con foto (vapers solo los sábados)</li>
        <li>6 packs: Fiesta, Party Max, Premium, Full Power, Noche Segura y Dulce</li>
        <li>Descuento por cantidad: 2 uds. −5 %, 3 o más −10 %</li>
        <li>Los 15 carriles asignados (el stock no se toca)</li>
        <li>9 anuncios: 4 para el banner de arriba y 5 de pantalla completa (marca, Noche Segura, descuento, Recovery Gummies, City Launcher)</li>
        <li>Logo PRIMEPLUG en blanco, estilo «PRIMEPLUG» y cuadrícula de 9</li>
        <li>Los productos y ofertas de prueba se ocultan (no se borran)</li>
        <li>Precios reales y vapers solo los sábados</li>
      </ul>
      )}
      <button className={`${test ? "btn-secondary" : "btn-primary"} w-full py-3`} disabled={state === "busy"} onClick={run}>
        {state === "busy" ? "Cargando…" : test ? "Cargar modo prueba (0,10 € / 0,03 €)" : "Cargar catálogo"}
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
