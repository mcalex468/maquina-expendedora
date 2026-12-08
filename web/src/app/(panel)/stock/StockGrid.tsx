"use client";

import { useMemo, useState, useTransition } from "react";
import type { Lane } from "@/lib/data";
import { euros } from "@/lib/format";
import { fillLanes, saveLane } from "./actions";

type P = { id: number; name: string; price: number; image: string; category: string | null };

function tone(l: Lane) {
  if (!l.product_id) return "border-dashed border-slate-300 bg-slate-50 text-slate-400";
  if (!l.enabled) return "border-slate-300 bg-slate-100 text-slate-500 opacity-60";
  if (l.stock === 0) return "border-red-300 bg-red-50";
  if (l.stock <= Math.max(1, Math.floor(l.capacity / 4))) return "border-amber-300 bg-amber-50";
  return "border-emerald-300 bg-emerald-50";
}

function bar(l: Lane) {
  if (!l.product_id || l.capacity === 0) return null;
  const pct = Math.round((l.stock / l.capacity) * 100);
  const color = l.stock === 0 ? "bg-red-500" : pct <= 25 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white">
      <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function StockGrid({
  machineId,
  rows,
  cols,
  lanes,
  products,
}: {
  machineId: number;
  rows: number;
  cols: number;
  lanes: Lane[];
  products: P[];
}) {
  const [editing, setEditing] = useState<Lane | null>(null);
  const [pending, start] = useTransition();
  const byLane = useMemo(() => new Map(lanes.map((l) => [l.lane, l])), [lanes]);

  const assigned = lanes.filter((l) => l.product_id && l.enabled);
  const units = assigned.reduce((a, l) => a + l.stock, 0);
  const capacity = assigned.reduce((a, l) => a + l.capacity, 0);
  const empty = assigned.filter((l) => l.stock === 0).length;

  const fill = (scope: "all" | number, label: string) => {
    if (!confirm(`¿Marcar como LLENO ${label}? (cada carril con producto pasa a su capacidad máxima)`)) return;
    start(() => fillLanes(machineId, scope));
  };

  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <div className="card py-3">
          <div className="text-xs text-slate-500">Unidades en máquina</div>
          <div className="text-2xl font-bold">
            {units} <span className="text-base font-medium text-slate-400">/ {capacity}</span>
          </div>
        </div>
        <div className="card py-3">
          <div className="text-xs text-slate-500">Llenado</div>
          <div className="text-2xl font-bold">{capacity ? Math.round((units / capacity) * 100) : 0}%</div>
        </div>
        <div className="card py-3">
          <div className="text-xs text-slate-500">Carriles agotados</div>
          <div className={`text-2xl font-bold ${empty ? "text-red-600" : "text-emerald-600"}`}>{empty}</div>
        </div>
        <button className="btn-primary h-full min-h-14 text-base" disabled={pending} onClick={() => fill("all", "toda la máquina")}>
          ✅ Llenar toda la máquina
        </button>
      </div>

      <div className="mb-3 flex flex-wrap gap-3 text-xs text-slate-600">
        <span>🟩 bien</span>
        <span>🟨 poco stock</span>
        <span>🟥 agotado</span>
        <span>⬜ sin producto</span>
        {pending && <span className="font-semibold text-brand-600">Guardando...</span>}
      </div>

      <div className="space-y-4">
        {Array.from({ length: rows }, (_, i) => i + 1).map((r) => (
          <div key={r} className="card p-3">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-semibold">Fila {r}</h3>
              <button className="btn-secondary px-3 py-1 text-xs" disabled={pending} onClick={() => fill(r, `la fila ${r}`)}>
                Llenar fila
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {Array.from({ length: cols }, (_, j) => r * 100 + j + 1).map((n) => {
                const l = byLane.get(n);
                if (!l) return null;
                return (
                  <button
                    key={n}
                    onClick={() => setEditing(l)}
                    className={`w-28 shrink-0 rounded-xl border-2 p-2 text-left transition hover:shadow-md ${tone(l)}`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                      <span>{n}</span>
                      {!l.enabled && <span>OFF</span>}
                    </div>
                    {l.product_id ? (
                      <>
                        {l.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={l.image_url} alt="" className="my-1 h-10 w-full rounded object-cover" />
                        ) : (
                          <div className="my-1 h-10" />
                        )}
                        <div className="line-clamp-2 h-8 text-xs font-semibold leading-4 text-slate-800">{l.product_name}</div>
                        <div className="mt-1 text-sm font-bold text-slate-900">
                          {l.stock}/{l.capacity}
                        </div>
                        {bar(l)}
                      </>
                    ) : (
                      <div className="flex h-24 items-center justify-center text-xs">+ asignar</div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <LaneEditor
          lane={editing}
          products={products}
          onClose={() => setEditing(null)}
          onSave={(input) =>
            start(async () => {
              await saveLane(machineId, editing.lane, input);
              setEditing(null);
            })
          }
          pending={pending}
        />
      )}
    </>
  );
}

function LaneEditor({
  lane,
  products,
  onClose,
  onSave,
  pending,
}: {
  lane: Lane;
  products: P[];
  onClose: () => void;
  onSave: (i: { productId: number | null; capacity: number; stock: number; enabled: boolean }) => void;
  pending: boolean;
}) {
  const [productId, setProductId] = useState<number | null>(lane.product_id);
  const [capacity, setCapacity] = useState(lane.capacity);
  const [stock, setStock] = useState(lane.stock);
  const [enabled, setEnabled] = useState(lane.enabled);
  const product = products.find((p) => p.id === productId);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Carril {lane.lane}</h2>
          <button onClick={onClose} className="text-2xl leading-none text-slate-400 hover:text-slate-700" aria-label="Cerrar">
            ×
          </button>
        </div>

        <label className="label">Producto</label>
        <select
          className="input mb-1"
          value={productId ?? ""}
          onChange={(e) => setProductId(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">— Sin producto (carril vacío) —</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {euros(p.price)}
            </option>
          ))}
        </select>
        {product?.category && <p className="mb-3 text-xs text-slate-500">Categoría: {product.category}</p>}

        {productId && (
          <>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <label className="label">Capacidad</label>
                <input
                  type="number"
                  min={1}
                  max={99}
                  className="input"
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                />
              </div>
              <div>
                <label className="label">Unidades ahora</label>
                <div className="flex items-center gap-1">
                  <button type="button" className="btn-secondary px-3" onClick={() => setStock((s) => Math.max(0, s - 1))}>
                    −
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={capacity}
                    className="input text-center"
                    value={stock}
                    onChange={(e) => setStock(Number(e.target.value))}
                  />
                  <button type="button" className="btn-secondary px-3" onClick={() => setStock((s) => Math.min(capacity, s + 1))}>
                    +
                  </button>
                </div>
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <button type="button" className="btn-secondary flex-1" onClick={() => setStock(capacity)}>
                Lleno ({capacity})
              </button>
              <button type="button" className="btn-secondary flex-1" onClick={() => setStock(0)}>
                Vacío (0)
              </button>
            </div>
          </>
        )}

        <label className="mt-4 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="h-4 w-4" />
          Carril activo (desmárcalo si el motor está averiado)
        </label>

        <div className="mt-5 flex gap-2">
          <button className="btn-secondary flex-1" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn-primary flex-1"
            disabled={pending}
            onClick={() => onSave({ productId, capacity, stock: Math.min(stock, capacity), enabled })}
          >
            {pending ? "Guardando..." : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
