"use client";

import { useEffect, useState, useTransition } from "react";
import { Moon, Sun, AtSign, Globe, Star } from "lucide-react";
import { LAYOUTS, THEMES, themeByKey, type AppVisual } from "@/lib/themes";
import { euros } from "@/lib/format";
import { Uploader } from "@/components/Uploader";
import { saveVisual } from "./actions";

type PP = { name: string; price: number; image: string; soldOut: boolean };

export function VisualEditor({
  machineId,
  initial,
  products,
  categories,
  ad,
  blobEnabled,
}: {
  machineId: number;
  initial: AppVisual;
  products: PP[];
  categories: string[];
  ad: { url: string; kind: string } | null;
  blobEnabled: boolean;
}) {
  const [v, setV] = useState<AppVisual>(initial);
  const [night, setNight] = useState(false);
  const [screen, setScreen] = useState<"venta" | "reposo">("venta");
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);
  const set = <K extends keyof AppVisual>(k: K, val: AppVisual[K]) => {
    setSaved(false);
    setV((p) => ({ ...p, [k]: val }));
  };
  const dirty = JSON.stringify(v) !== JSON.stringify(initial) && !saved;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
      {/* ------------------------------------------------ ajustes */}
      <div className="space-y-6">
        <section className="card">
          <h2 className="text-[17px] font-semibold">Estilo</h2>
          <p className="mb-4 text-[13px] text-ink-3">El estilo de la pantalla de venta.</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {THEMES.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => set("theme", t.key)}
                className={`rounded-2xl border-2 p-3 text-left transition ${
                  v.theme === t.key ? "border-sys-blue" : "border-transparent bg-canvas hover:border-hairline"
                }`}
              >
                <div className="mb-3 flex h-16 items-end gap-1.5 rounded-xl p-2" style={{ background: t.colors.background }}>
                  <span className="h-8 flex-1 rounded-md" style={{ background: t.colors.surface }} />
                  <span className="h-8 flex-1 rounded-md" style={{ background: t.colors.surface }} />
                  <span className="h-4 w-8 rounded-full" style={{ background: t.colors.button }} />
                </div>
                <div className="text-[14px] font-semibold">{t.name}</div>
                <div className="text-[12px] leading-snug text-ink-3">{t.description}</div>
              </button>
            ))}
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3 text-[14px]">
              <span>
                Botón día / noche
                <span className="block text-[12px] text-ink-4">El cliente puede cambiar a modo noche</span>
              </span>
              <input
                type="checkbox"
                checked={v.allowNightToggle}
                onChange={(e) => set("allowNightToggle", e.target.checked)}
                className="h-5 w-5 accent-sys-green"
              />
            </label>
            <div>
              <label className="label">Estilo del modo noche</label>
              <select className="input" value={v.nightTheme} onChange={(e) => set("nightTheme", e.target.value)} disabled={!v.allowNightToggle}>
                {THEMES.filter((t) => t.dark).map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3 text-[14px]">
              <span>
                Pestañas de categorías
                <span className="block text-[12px] text-ink-4">Packs, Vapes, Fiesta…</span>
              </span>
              <input
                type="checkbox"
                checked={v.showCategories}
                onChange={(e) => set("showCategories", e.target.checked)}
                className="h-5 w-5 accent-sys-green"
              />
            </label>
          </div>
        </section>

        <section className="card">
          <h2 className="text-[17px] font-semibold">Presentación de los productos</h2>
          <p className="mb-4 text-[13px] text-ink-3">Cómo se colocan los productos en la pantalla.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {LAYOUTS.map((l) => (
              <button
                key={l.key}
                type="button"
                onClick={() => set("layout", l.key)}
                className={`flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition ${
                  v.layout === l.key ? "border-sys-blue" : "border-transparent bg-canvas hover:border-hairline"
                }`}
              >
                <LayoutIcon kind={l.key} />
                <span>
                  <span className="block text-[14px] font-semibold">{l.name}</span>
                  <span className="block text-[12px] leading-snug text-ink-3">{l.description}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3 text-[14px]">
              <span>
                Movimiento automático
                <span className="block text-[12px] text-ink-4">Los productos se mueven solos mientras nadie toca</span>
              </span>
              <input type="checkbox" checked={v.autoMove} onChange={(e) => set("autoMove", e.target.checked)} className="h-5 w-5 accent-sys-green" />
            </label>
            <div>
              <label className="label">Velocidad</label>
              <div className="grid grid-cols-3 gap-1 rounded-full bg-canvas p-1">
                {(["lento", "normal", "rapido"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    disabled={!v.autoMove}
                    onClick={() => set("moveSpeed", k)}
                    className={`rounded-full py-2 text-[13px] font-medium transition disabled:opacity-40 ${
                      v.moveSpeed === k ? "bg-white shadow-soft" : "text-ink-3"
                    }`}
                  >
                    {k === "lento" ? "Lento" : k === "normal" ? "Normal" : "Rápido"}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="card">
          <h2 className="text-[17px] font-semibold">Cesta</h2>
          <p className="mb-4 text-[13px] text-ink-3">El cliente puede elegir varios productos y pagarlos de una vez.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3 text-[14px]">
              <span>
                Permitir varios productos
                <span className="block text-[12px] text-ink-4">Si no, cada compra es de un producto</span>
              </span>
              <input type="checkbox" checked={v.allowCart} onChange={(e) => set("allowCart", e.target.checked)} className="h-5 w-5 accent-sys-green" />
            </label>
            <div>
              <label className="label">Máximo de productos por compra</label>
              <input
                type="number"
                min={1}
                max={10}
                disabled={!v.allowCart}
                className="input"
                value={v.maxCartItems}
                onChange={(e) => set("maxCartItems", Number(e.target.value))}
              />
            </div>
          </div>
        </section>

        <section className="card space-y-5">
          <div>
            <h2 className="text-[17px] font-semibold">Logo e imágenes</h2>

            <p className="text-[13px] text-ink-3">El logo sale arriba centrado; la imagen del pie, abajo a la izquierda.</p>
          </div>
          <ImageField
            label="Logo (arriba, centrado)"
            hint="PNG con fondo transparente, unos 600 × 200 px"
            value={v.logoUrl}
            onChange={(u) => set("logoUrl", u)}
            blobEnabled={blobEnabled}
          />
          <ImageField
            label="Imagen del pie (abajo a la izquierda)"
            hint="Por ejemplo los logos de pago o un sello, unos 400 × 120 px"
            value={v.footerImageUrl}
            onChange={(u) => set("footerImageUrl", u)}
            blobEnabled={blobEnabled}
          />
        </section>

        <section className="card">
          <h2 className="mb-4 text-[17px] font-semibold">Textos y enlaces</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label">Mensaje de bienvenida (si no hay logo)</label>
              <input className="input" value={v.welcome} onChange={(e) => set("welcome", e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className="label">Texto del pie</label>
              <input
                className="input"
                value={v.footer}
                onChange={(e) => set("footer", e.target.value)}
                placeholder="Pago con tarjeta y móvil · Vapers solo +18"
              />
            </div>
            <div>
              <label className="label">Instagram</label>
              <input className="input" value={v.instagram} onChange={(e) => set("instagram", e.target.value)} placeholder="@primeplugoficial" />
            </div>
            <div>
              <label className="label">Web oficial</label>
              <input className="input" value={v.website} onChange={(e) => set("website", e.target.value)} placeholder="https://primeplug.es" />
            </div>
            <div className="sm:col-span-2">
              <label className="label">Enlace para dejar reseña (se muestra como código QR)</label>
              <input className="input" value={v.reviews} onChange={(e) => set("reviews", e.target.value)} placeholder="https://g.page/r/…" />
            </div>
            <div>
              <label className="label">Segundos sin tocar hasta mostrar anuncios</label>
              <input
                type="number"
                min={10}
                max={600}
                className="input"
                value={v.idleSeconds}
                onChange={(e) => set("idleSeconds", Number(e.target.value))}
              />
            </div>
          </div>
        </section>

        <div className="sticky bottom-4 z-10 flex items-center justify-end gap-3 rounded-full bg-white/80 p-2 pl-5 shadow-lift backdrop-blur">
          <span className="mr-auto text-[13px] text-ink-3">
            {saved ? "Guardado. La máquina lo aplicará en su próxima conexión." : dirty ? "Tienes cambios sin guardar" : "Sin cambios"}
          </span>
          <button
            className="btn-secondary"
            disabled={!dirty || pending}
            onClick={() => {
              setV(initial);
              setSaved(false);
            }}
          >
            Deshacer
          </button>
          <button
            className="btn-primary"
            disabled={!dirty || pending}
            onClick={() =>
              start(async () => {
                await saveVisual(machineId, v);
                setSaved(true);
              })
            }
          >
            {pending ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>

      {/* ------------------------------------------------ vista previa */}
      <div className="lg:sticky lg:top-10 lg:self-start">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-[13px] font-medium text-ink-3">Vista previa</span>
          <div className="flex gap-1 rounded-full bg-black/[0.05] p-1">
            {(["venta", "reposo"] as const).map((k) => (
              <button
                key={k}
                onClick={() => setScreen(k)}
                className={`rounded-full px-3 py-1 text-[12px] font-medium ${screen === k ? "bg-white shadow-soft" : "text-ink-3"}`}
              >
                {k === "venta" ? "Venta" : "Anuncios"}
              </button>
            ))}
          </div>
        </div>
        <Preview v={v} night={night} setNight={setNight} products={products} categories={categories} screen={screen} ad={ad} />
      </div>
    </div>
  );
}

function ImageField({
  label,
  hint,
  value,
  onChange,
  blobEnabled,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (u: string) => void;
  blobEnabled: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex h-20 w-40 items-center justify-center overflow-hidden rounded-xl bg-[repeating-conic-gradient(#eee_0_25%,#fff_0_50%)] bg-[length:16px_16px]">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="text-[12px] text-ink-4">Sin imagen</span>
        )}
      </div>
      <div className="min-w-56 flex-1 space-y-2">
        <div className="text-[14px] font-medium">{label}</div>
        <div className="text-[12px] text-ink-4">{hint}</div>
        <div className="flex flex-wrap items-center gap-2">
          <Uploader
            folder="visual"
            accept="image/*"
            label={value ? "Cambiar" : "Subir imagen"}
            enabled={blobEnabled}
            className="btn-secondary py-2"
            onDone={(f) => onChange(f[0]?.url ?? value)}
          />
          {value && (
            <button type="button" className="text-[13px] text-sys-red hover:underline" onClick={() => onChange("")}>
              Quitar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Preview({
  v,
  night,
  setNight,
  products,
  categories,
  screen,
  ad,
}: {
  v: AppVisual;
  night: boolean;
  setNight: (b: boolean) => void;
  products: PP[];
  categories: string[];
  screen: "venta" | "reposo";
  ad: { url: string; kind: string } | null;
}) {
  const t = themeByKey(night && v.allowNightToggle ? v.nightTheme : v.theme).colors;
  const list = products.length
    ? products
    : [
        { name: "Producto de ejemplo", price: 5, image: "", soldOut: false },
        { name: "Otro producto", price: 20, image: "", soldOut: false },
        { name: "Tercer producto", price: 24, image: "", soldOut: true },
      ];

  return (
    <div className="mx-auto w-[300px] rounded-[38px] bg-ink p-2.5 shadow-lift">
      <div className="relative flex aspect-[9/16] flex-col overflow-hidden rounded-[30px]" style={{ background: t.background, color: t.text }}>
        {screen === "reposo" ? (
          ad ? (
            ad.kind === "video" ? (
              <video src={ad.url} className="h-full w-full object-cover" muted loop autoPlay playsInline />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={ad.url} alt="" className="h-full w-full object-cover" />
            )
          ) : (
            <div className="m-auto px-6 text-center text-[12px]" style={{ color: t.muted }}>
              Aquí rotarán tus anuncios cuando nadie toque la pantalla. Súbelos en la sección Anuncios.
            </div>
          )
        ) : (
          <>
            {/* cabecera */}
            <div className="relative flex items-center justify-center px-4 pb-2 pt-5">
              {v.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={v.logoUrl} alt="" className="h-8 max-w-[60%] object-contain" />
              ) : (
                <span className="text-[15px] font-bold tracking-wide">{v.welcome || "PRIMEPLUG"}</span>
              )}
              {v.allowNightToggle && (
                <button
                  onClick={() => setNight(!night)}
                  className="absolute right-4 flex h-7 w-7 items-center justify-center rounded-full"
                  style={{ background: t.surface, color: t.muted }}
                  title="Día / noche"
                >
                  {night ? <Sun size={14} /> : <Moon size={14} />}
                </button>
              )}
            </div>

            {/* categorias */}
            {v.showCategories && (
              <div className="flex gap-1.5 overflow-hidden px-4 py-2">
                {["Todo", ...categories.slice(0, 4)].map((c, i) => (
                  <span
                    key={c}
                    className="shrink-0 rounded-full px-2.5 py-1 text-[9px] font-semibold"
                    style={i === 0 ? { background: t.button, color: t.buttonText } : { background: t.surface, color: t.muted }}
                  >
                    {c}
                  </span>
                ))}
              </div>
            )}

            {/* productos */}
            <Products v={v} t={t} list={list} categories={categories} />

            {/* pie */}
            <div className="flex items-end justify-between gap-2 px-4 pb-4 pt-2">
              <div className="min-w-0">
                {v.footerImageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={v.footerImageUrl} alt="" className="mb-1 h-6 max-w-[110px] object-contain object-left" />
                )}
                {v.footer && (
                  <div className="text-[8px] leading-tight" style={{ color: t.muted }}>
                    {v.footer}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-0.5 text-[8px]" style={{ color: t.muted }}>
                {v.instagram && (
                  <span className="flex items-center gap-1">
                    <AtSign size={9} /> {v.instagram}
                  </span>
                )}
                {v.website && (
                  <span className="flex items-center gap-1">
                    <Globe size={9} /> {v.website.replace(/^https?:\/\//, "")}
                  </span>
                )}
                {v.reviews && (
                  <span className="flex items-center gap-1">
                    <Star size={9} /> Déjanos tu reseña
                  </span>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const SPEED = { lento: 1.6, normal: 1, rapido: 0.6 } as const;
type Colors = ReturnType<typeof themeByKey>["colors"];

function Card({ p, t, wide }: { p: PP; t: Colors; wide?: boolean }) {
  return (
    <div className={`flex shrink-0 flex-col rounded-2xl p-2 ${wide ? "w-[150px]" : ""} ${p.soldOut ? "opacity-40" : ""}`} style={{ background: t.surface }}>
      <div className="mb-1.5 aspect-square overflow-hidden rounded-xl" style={{ background: t.background }}>
        {p.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.image} alt="" className="h-full w-full object-cover" />
        )}
      </div>
      <div className="line-clamp-2 text-[9px] font-semibold leading-tight">{p.name}</div>
      <div className="mt-auto pt-1 text-[12px] font-bold" style={{ color: t.accent }}>
        {p.soldOut ? "Agotado" : euros(p.price)}
      </div>
    </div>
  );
}

function Products({ v, t, list, categories }: { v: AppVisual; t: Colors; list: PP[]; categories: string[] }) {
  const [idx, setIdx] = useState(0);
  const k = SPEED[v.moveSpeed];
  useEffect(() => {
    if (v.layout !== "escaparate" || !v.autoMove) return;
    const id = setInterval(() => setIdx((i) => (i + 1) % list.length), 2800 * k);
    return () => clearInterval(id);
  }, [v.layout, v.autoMove, k, list.length]);

  // lista repetida para que el desplazamiento continuo no se corte
  const repeat = (l: PP[]) => {
    const half = Array.from({ length: Math.max(1, Math.ceil(4 / l.length)) }, () => l).flat();
    return [...half, ...half];
  };
  const anim = (dur: number, rev = false) =>
    v.autoMove
      ? { className: rev ? "pp-marquee-rev" : "pp-marquee", style: { ["--pp-speed" as string]: `${dur * k}s` } as React.CSSProperties }
      : { className: "", style: {} as React.CSSProperties };

  if (v.layout === "escaparate") {
    const i = idx % list.length;
    const p = list[i];
    return (
      <div className="flex flex-1 flex-col px-4 py-2">
        <div key={i} className="pp-show flex flex-1 flex-col rounded-3xl p-3" style={{ background: t.surface }}>
          <div className="flex-1 overflow-hidden rounded-2xl" style={{ background: t.background }}>
            {p.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.image} alt="" className="h-full w-full object-cover" />
            )}
          </div>
          <div className="mt-2 text-[13px] font-semibold">{p.name}</div>
          <div className="flex items-center justify-between">
            <span className="text-[18px] font-bold" style={{ color: t.accent }}>
              {euros(p.price)}
            </span>
            <span className="rounded-full px-3 py-1 text-[9px] font-semibold" style={{ background: t.button, color: t.buttonText }}>
              Comprar
            </span>
          </div>
        </div>
        <div className="mt-2 flex justify-center gap-1">
          {list.map((_, j) => (
            <span
              key={j}
              className="h-1 rounded-full transition-all"
              style={{ width: j === i ? 14 : 4, background: j === i ? t.accent : t.muted }}
            />
          ))}
        </div>
      </div>
    );
  }

  if (v.layout === "filas") {
    const names = categories.length ? categories.slice(0, 3) : ["Packs", "Vapes", "Fiesta"];
    return (
      <div className="flex-1 space-y-2 overflow-hidden py-2">
        {names.map((c, r) => {
          const shifted = list.slice(r % list.length).concat(list.slice(0, r % list.length));
          const a = anim(16 + r * 5, r % 2 === 1);
          return (
            <div key={c}>
              <div className="px-4 pb-1 text-[10px] font-semibold">{c}</div>
              <div className="overflow-hidden pl-4">
                <div className={`flex w-max gap-2 ${a.className}`} style={a.style}>
                  {(v.autoMove ? repeat(shifted) : shifted).map((p, j) => (
                    <div key={j} className="w-[78px]">
                      <Card p={p} t={t} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (v.layout === "cuadricula") {
    return (
      <div className="flex-1 overflow-hidden px-4 py-2">
        <div className="grid grid-cols-2 content-start gap-2">
          {list.slice(0, 6).map((p, i) => (
            <div key={`${i}-${v.autoMove}`} className={v.autoMove ? "pp-show" : ""} style={v.autoMove ? { animationDelay: `${i * 0.12}s` } : undefined}>
              <Card p={p} t={t} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // carrusel
  const a = anim(18);
  return (
    <div className="flex flex-1 flex-col justify-center overflow-hidden py-2 pl-4">
      <div className={`flex w-max gap-2 ${a.className}`} style={a.style}>
        {(v.autoMove ? repeat(list) : list).map((p, i) => (
          <Card key={i} p={p} t={t} wide />
        ))}
      </div>
    </div>
  );
}

function LayoutIcon({ kind }: { kind: string }) {
  const box = "rounded-[3px] bg-ink-4/60";
  return (
    <span className="flex h-12 w-10 shrink-0 flex-col justify-center gap-0.5 rounded-lg bg-white p-1 shadow-soft">
      {kind === "carrusel" && (
        <span className="flex gap-0.5">
          <span className={`h-5 w-3 ${box}`} />
          <span className={`h-5 w-3 ${box}`} />
          <span className={`h-5 w-1.5 ${box}`} />
        </span>
      )}
      {kind === "cuadricula" && (
        <span className="grid grid-cols-2 gap-0.5">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} className={`h-2.5 ${box}`} />
          ))}
        </span>
      )}
      {kind === "escaparate" && <span className={`h-8 w-full ${box}`} />}
      {kind === "filas" &&
        [0, 1, 2].map((i) => (
          <span key={i} className="flex gap-0.5">
            <span className={`h-2.5 w-2.5 ${box}`} />
            <span className={`h-2.5 w-2.5 ${box}`} />
            <span className={`h-2.5 w-2 ${box}`} />
          </span>
        ))}
    </span>
  );
}
