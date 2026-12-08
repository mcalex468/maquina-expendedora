"use client";

import { useState } from "react";
import { LIGHT_MODES, lightsOnAt, type Lights } from "@/lib/lights";

function Switch({ name, checked, onChange, label }: { name: string; checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4">
      <span className="text-[15px] font-medium">{label}</span>
      <input type="checkbox" name={name} checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden
        className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors ${checked ? "bg-sys-green" : "bg-hairline"}`}
      >
        <span
          className={`absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-soft transition-all ${checked ? "left-[22px]" : "left-[2px]"}`}
        />
      </span>
    </label>
  );
}

export function LightsForm({ id, initial, action }: { id: number; initial: Lights; action: (f: FormData) => Promise<void> }) {
  const [l, setL] = useState(initial);
  const set = (p: Partial<Lights>) => setL((x) => ({ ...x, ...p }));
  const now = new Date();
  const madrid = new Date(now.toLocaleString("en-US", { timeZone: "Europe/Madrid" }));
  const onNow = lightsOnAt(l, madrid.getHours() * 60 + madrid.getMinutes());
  const mode = LIGHT_MODES.find((m) => m.key === l.mode) ?? LIGHT_MODES[0];

  return (
    <form action={action} className="card max-w-3xl scroll-mt-20 space-y-6 p-8" id="luces">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div>
          <h2 className="text-[17px] font-semibold">Luces</h2>
          <p className="mt-1 text-[14px] text-ink-3">
            La tira LED de la máquina. Los cambios llegan a la máquina en su próxima conexión (como mucho 15 minutos).
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-[13px] text-ink-3">
          <span
            className="h-5 w-5 rounded-full ring-1 ring-hairline"
            style={{ background: onNow ? mode.swatch : "#1d1d1f", opacity: onNow ? Math.max(0.35, l.brightness / 100) : 1 }}
          />
          {onNow ? "Ahora encendidas" : "Ahora apagadas"}
        </div>
      </div>

      <Switch name="on" label="Luces encendidas" checked={l.on} onChange={(on) => set({ on })} />

      <fieldset disabled={!l.on} className="space-y-6 transition-opacity disabled:opacity-40">
        {(["Efectos", "Color fijo"] as const).map((g) => (
          <div key={g}>
            <div className="label">{g}</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {LIGHT_MODES.filter((m) => m.group === g).map((m) => (
                <label
                  key={m.key}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-[13px] leading-tight transition sm:gap-3 sm:text-[14px] ${
                    l.mode === m.key ? "border-ink bg-canvas" : "border-hairline hover:bg-canvas"
                  }`}
                >
                  <input type="radio" name="mode" value={m.key} checked={l.mode === m.key} onChange={() => set({ mode: m.key })} className="sr-only" />
                  <span className="h-6 w-6 shrink-0 rounded-full ring-1 ring-hairline" style={{ background: m.swatch }} />
                  {m.name}
                </label>
              ))}
            </div>
          </div>
        ))}

        <div>
          <div className="label flex justify-between">
            <span>Brillo</span>
            <span className="tabular-nums">{l.brightness} %</span>
          </div>
          <input
            type="range"
            name="brightness"
            min={0}
            max={100}
            step={5}
            value={l.brightness}
            onChange={(e) => set({ brightness: Number(e.target.value) })}
            className="w-full accent-ink"
          />
        </div>

        <div className="space-y-4 rounded-2xl bg-canvas p-5">
          <Switch name="schedule" label="Apagar automáticamente por horario" checked={l.schedule} onChange={(schedule) => set({ schedule })} />
          <div className={`grid gap-3 sm:grid-cols-2 ${l.schedule ? "" : "pointer-events-none opacity-40"}`}>
            <div>
              <label className="label">Apagar a las</label>
              <input type="time" name="offFrom" value={l.offFrom} onChange={(e) => set({ offFrom: e.target.value })} className="input" />
            </div>
            <div>
              <label className="label">Encender a las</label>
              <input type="time" name="offTo" value={l.offTo} onChange={(e) => set({ offTo: e.target.value })} className="input" />
            </div>
          </div>
          <p className="text-[13px] text-ink-3">Hora de España. La máquina usa su propio reloj, así que el horario funciona aunque se quede sin internet.</p>
        </div>
      </fieldset>
      {!l.on && (
        <>
          <input type="hidden" name="mode" value={l.mode} />
          <input type="hidden" name="brightness" value={l.brightness} />
          <input type="hidden" name="offFrom" value={l.offFrom} />
          <input type="hidden" name="offTo" value={l.offTo} />
          {l.schedule && <input type="hidden" name="schedule" value="on" />}
        </>
      )}

      <button className="btn-primary">Guardar luces</button>
    </form>
  );
}
