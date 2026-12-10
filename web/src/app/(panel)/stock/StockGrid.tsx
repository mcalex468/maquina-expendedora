"use client";

import { useMemo, useState, useTransition } from "react";
import type { Lane } from "@/lib/data";
import { euros, todayMadrid } from "@/lib/format";
import { Icon } from "@/components/Icon";
import { fillLanes, saveLane } from "./actions";

type P = { id: number; name: string; price: number; image: string; category: string | null };

type Level = "ok" | "low" | "empty" | "off" | "none";

function level(l: Lane): Level {
  if (!l.product_id) return "none";
  if (!l.enabled) return "off";
  if (l.stock === 0) return "empty";
  if (l.stock <= Math.max(1, Math.floor(l.capacity / 4))) return "low";
  return "ok";
}

const LEVEL: Record<Level, { label: string; dot: string; bar: string; text: string }> = {
  ok: { label: "Bien", dot: "bg-sys-green", bar: "bg-sys-green", text: "text-ink" },
  low: { label: "Poco stock", dot: "bg-sys-orange", bar: "bg-sys-orange", text: "text-[#b35f00]" },
  empty: { label: "Agotado", dot: "bg-sys-red", bar: "bg-sys-red", text: "text-[#d70015]" },
  off: { label: "Desactivado", dot: "bg-ink-4", bar: "bg-ink-4", text: "text-ink-4" },
  none: { label: "Sin producto", dot: "bg-hairline", bar: "bg-hairline", text: "text-ink-4" },
};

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

  const visible = lanes.filter((l) => Math.floor(l.lane / 100) <= rows && l.lane % 100 <= cols);
  const assigned = visible.filter((l) => l.product_id && l.enabled);
  const units = assigned.reduce((a, l) => a + l.stock, 0);
  const capacity = assigned.reduce((a, l) => a + l.capacity, 0);
  const empty = assigned.filter((l) => l.stock === 0).length;
  const pct = capacity ? Math.round((units / capacity) * 100) : 0;

  const fill = (scope: "all" | number, label: string) => {
    if (!confirm(`¿Marcar como lleno ${label}? Cada carril con producto pasa a su capacidad máxima.`)) return;
    start(() => fillLanes(machineId, scope));
  };

  return (
    <>
      <div className="card mb-6 flex flex-wrap items-center gap-x-10 gap-y-4 max-sm:gap-x-6">
        <div>
          <div className="text-[13px] text-ink-3">Unidades</div>
          <div className="text-[28px] font-semibold tracking-tightest">
            {units}
            <span className="text-[17px] font-normal text-ink-4"> / {capacity}</span>
          </div>
        </div>
        <div className="order-last w-full sm:order-none sm:w-auto sm:min-w-48 sm:flex-1">
          <div className="mb-2 flex justify-between text-[13px] text-ink-3">
            <span>Llenado</span>
            <span className="font-medium text-ink">{pct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-black/[0.06]">
            <div className="h-full rounded-full bg-ink transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div>
          <div className="text-[13px] text-ink-3">Agotados</div>
          <div className={`text-[28px] font-semibold tracking-tightest ${empty ? "text-[#d70015]" : ""}`}>{empty}</div>
        </div>
        <button className="btn-primary order-last w-full px-6 py-3 sm:order-none sm:w-auto" disabled={pending} onClick={() => fill("all", "toda la máquina")}>
          <Icon name="check" />
          Llenar toda la máquina
        </button>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-ink-3">
        {(["ok", "low", "empty", "none"] as Level[]).map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${LEVEL[k].dot}`} />
            {LEVEL[k].label}
          </span>
        ))}
        {pending && <span className="font-medium text-sys-blue">Guardando…</span>}
      </div>

      <div className="space-y-5">
        {Array.from({ length: rows }, (_, i) => i + 1).map((r) => (
          <section key={r}>
            <div className="mb-2.5 flex items-center justify-between px-1">
              <h3 className="text-[15px] font-semibold">Fila {r}</h3>
              <button
                className="text-[13px] font-medium text-sys-blue hover:underline disabled:opacity-40"
                disabled={pending}
                onClick={() => fill(r, `la fila ${r}`)}
              >
                Llenar fila
              </button>
            </div>
            <div className="overflow-x-auto pb-1">
              <div className="grid gap-2 sm:gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(${cols > 4 ? 120 : 0}px, 1fr))` }}>
                {Array.from({ length: cols }, (_, j) => r * 100 + j + 1).map((n) => {
                  const l = byLane.get(n);
                  if (!l) return <div key={n} />;
                  const lv = level(l);
                  const st = LEVEL[lv];
                  if (lv === "none") {
                    return (
                      <button
                        key={n}
                        onClick={() => setEditing(l)}
                        className="flex min-h-[150px] flex-col rounded-2xl border border-dashed border-hairline p-3 text-left text-ink-4 transition hover:border-ink-4 hover:bg-white"
                      >
                        <span className="text-[12px] font-semibold">{n}</span>
                        <span className="m-auto flex flex-col items-center gap-1 text-[13px]">
                          <Icon name="plus" size={20} />
                          Asignar
                        </span>
                      </button>
                    );
                  }
                  return (
                    <button
                      key={n}
                      onClick={() => setEditing(l)}
                      className={`flex min-h-[150px] min-w-0 flex-col rounded-2xl bg-white p-2.5 sm:min-h-[176px] sm:p-3 text-left shadow-soft transition duration-200 hover:-translate-y-0.5 hover:shadow-lift ${
                        lv === "off" ? "opacity-50" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-semibold text-ink-4">{n}</span>
                        <span className={`h-2 w-2 rounded-full ${st.dot}`} title={st.label} />
                      </div>
                      <div className="my-2 flex h-12 items-center sm:h-16 justify-center overflow-hidden rounded-xl bg-canvas">
                        {l.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={l.image_url} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <Icon name="image" size={22} className="text-ink-4" />
                        )}
                      </div>
                      <div className="line-clamp-2 break-words text-[12px] font-medium leading-tight sm:text-[13px]">{l.product_name}</div>
                      {l.variant && <div className="truncate text-[11px] font-medium text-brand-600">{l.variant}</div>}
                      {(l.product_active === false || (l.hidden_days ?? []).includes(todayMadrid())) && (
                        <span className="mt-1 w-fit rounded-full bg-sys-orange/15 px-2 py-0.5 text-[11px] font-medium text-[#b35f00]">
                          {l.product_active === false ? "Oculto" : "Oculto hoy"}
                        </span>
                      )}
                      <div className="mt-auto pt-2">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-1">
                          <span className={`text-[16px] font-semibold sm:text-[17px] ${st.text}`}>
                            {l.stock}
                            <span className="text-[13px] font-normal text-ink-4">/{l.capacity}</span>
                          </span>
                          {l.price != null && <span className="text-[11px] text-ink-4 sm:text-[12px]">{euros(l.price)}</span>}
                        </div>
                        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-black/[0.06]">
                          <div className={`h-full rounded-full ${st.bar}`} style={{ width: `${l.capacity ? (l.stock / l.capacity) * 100 : 0}%` }} />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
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
  onSave: (i: { productId: number | null; capacity: number; stock: number; enabled: boolean; variant: string }) => void;
  pending: boolean;
}) {
  const [productId, setProductId] = useState<number | null>(lane.product_id);
  const [capacity, setCapacity] = useState(lane.capacity);
  const [stock, setStock] = useState(lane.stock);
  const [enabled, setEnabled] = useState(lane.enabled);
  const [variant, setVariant] = useState(lane.variant ?? "");
  const product = products.find((p) => p.id === productId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-[28px] bg-white p-6 shadow-lift sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <div>
            <div className="text-[13px] text-ink-4">Carril</div>
            <h2 className="text-[24px] font-semibold tracking-tightest">{lane.lane}</h2>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-black/[0.05] text-ink-3 hover:bg-black/[0.08]"
            aria-label="Cerrar"
          >
            ×
          </button>
        </div>

        <label className="label">Producto</label>
        <select
          className="input"
          value={productId ?? ""}
          onChange={(e) => setProductId(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">Sin producto (carril vacío)</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {euros(p.price)}
            </option>
          ))}
        </select>
        {product?.category && <p className="mt-1.5 text-[12px] text-ink-4">Categoría: {product.category}</p>}
        {productId && (
          <div className="mt-4">
            <label className="label">Sabor o variante (opcional)</label>
            <input className="input" value={variant} onChange={(e) => setVariant(e.target.value)} placeholder="Fresa, Mango, Menta…" maxLength={40} />
            <p className="mt-1.5 text-[12px] text-ink-4">
              Si el mismo producto está en varios carriles, el cliente elige el carril por este nombre (también en los packs). Si lo dejas vacío, verá «Carril 301».
            </p>
          </div>
        )}

        {productId && (
          <>
            <div className="mt-5">
              <label className="label">Unidades en el carril</label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-black/[0.05] text-[22px] hover:bg-black/[0.08]"
                  onClick={() => setStock((s) => Math.max(0, s - 1))}
                >
                  −
                </button>
                <div className="flex-1 text-center">
                  <span className="text-[40px] font-semibold tracking-tightest">{stock}</span>
                  <span className="text-[17px] text-ink-4"> / {capacity}</span>
                </div>
                <button
                  type="button"
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-black/[0.05] text-[22px] hover:bg-black/[0.08]"
                  onClick={() => setStock((s) => Math.min(capacity, s + 1))}
                >
                  +
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" className="btn-secondary" onClick={() => setStock(capacity)}>
                  Lleno
                </button>
                <button type="button" className="btn-secondary" onClick={() => setStock(0)}>
                  Vacío
                </button>
              </div>
            </div>
            <div className="mt-5">
              <label className="label">Capacidad máxima del carril</label>
              <input
                type="number"
                min={1}
                max={99}
                className="input"
                value={capacity}
                onChange={(e) => {
                  const c = Math.max(1, Number(e.target.value) || 1);
                  setCapacity(c);
                  setStock((s) => Math.min(s, c));
                }}
              />
            </div>
          </>
        )}

        <label className="mt-5 flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3 text-[14px]">
          <span>
            Carril activo
            <span className="block text-[12px] text-ink-4">Desactívalo si el motor está averiado</span>
          </span>
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="h-5 w-5 accent-sys-green" />
        </label>

        <div className="mt-6 grid grid-cols-2 gap-2">
          <button className="btn-secondary py-3" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn-primary py-3"
            disabled={pending}
            onClick={() => onSave({ productId, capacity, stock: Math.min(stock, capacity), enabled, variant })}
          >
            {pending ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
