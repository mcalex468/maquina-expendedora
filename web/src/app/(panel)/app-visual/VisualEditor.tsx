"use client";

import { useEffect, useState, useTransition } from "react";
import { ShoppingCart } from "lucide-react";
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
  ads,
  blobEnabled,
}: {
  machineId: number;
  initial: AppVisual;
  products: PP[];
  categories: string[];
  ads: { url: string; kind: string; slot: string }[];
  blobEnabled: boolean | "client" | "server";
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
          <p className="mb-4 text-[13px] text-ink-3">
            El estilo de la pantalla de venta.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {THEMES.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => set("theme", t.key)}
                className={`rounded-2xl border-2 p-3 text-left transition ${
                  v.theme === t.key
                    ? "border-sys-blue"
                    : "border-transparent bg-canvas hover:border-hairline"
                }`}
              >
                <div
                  className="mb-3 flex h-16 items-end gap-1.5 rounded-xl p-2"
                  style={{ background: t.colors.background }}
                >
                  <span
                    className="h-8 flex-1 rounded-md"
                    style={{ background: t.colors.surface }}
                  />
                  <span
                    className="h-8 flex-1 rounded-md"
                    style={{ background: t.colors.surface }}
                  />
                  <span
                    className="h-4 w-8 rounded-full"
                    style={{ background: t.colors.button }}
                  />
                </div>
                <div className="text-[14px] font-semibold">{t.name}</div>
                <div className="text-[12px] leading-snug text-ink-3">
                  {t.description}
                </div>
              </button>
            ))}
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3 text-[14px]">
              <span>
                Botón día / noche
                <span className="block text-[12px] text-ink-4">
                  El cliente puede cambiar a modo noche
                </span>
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
              <select
                className="input"
                value={v.nightTheme}
                onChange={(e) => set("nightTheme", e.target.value)}
                disabled={!v.allowNightToggle}
              >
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
                <span className="block text-[12px] text-ink-4">
                  Todo, Packs, Vapers, Fiesta…
                </span>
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
          <h2 className="text-[17px] font-semibold">
            Presentación de los productos
          </h2>
          <p className="mb-4 text-[13px] text-ink-3">
            Cómo se colocan los productos en la pantalla.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {LAYOUTS.map((l) => (
              <button
                key={l.key}
                type="button"
                onClick={() => set("layout", l.key)}
                className={`flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition ${
                  v.layout === l.key
                    ? "border-sys-blue"
                    : "border-transparent bg-canvas hover:border-hairline"
                }`}
              >
                <LayoutIcon kind={l.key} />
                <span>
                  <span className="block text-[14px] font-semibold">
                    {l.name}
                  </span>
                  <span className="block text-[12px] leading-snug text-ink-3">
                    {l.description}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3 text-[14px]">
              <span>
                Movimiento automático
                <span className="block text-[12px] text-ink-4">
                  Los productos se mueven solos mientras nadie toca
                </span>
              </span>
              <input
                type="checkbox"
                checked={v.autoMove}
                onChange={(e) => set("autoMove", e.target.checked)}
                className="h-5 w-5 accent-sys-green"
              />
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
                    {k === "lento"
                      ? "Lento"
                      : k === "normal"
                        ? "Normal"
                        : "Rápido"}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="card">
          <h2 className="text-[17px] font-semibold">Cesta</h2>
          <p className="mb-4 text-[13px] text-ink-3">
            El cliente puede elegir varios productos y pagarlos de una vez.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3 text-[14px]">
              <span>
                Permitir varios productos
                <span className="block text-[12px] text-ink-4">
                  Si no, cada compra es de un producto
                </span>
              </span>
              <input
                type="checkbox"
                checked={v.allowCart}
                onChange={(e) => set("allowCart", e.target.checked)}
                className="h-5 w-5 accent-sys-green"
              />
            </label>
            <div>
              <label className="label">Máximo de productos por compra</label>
              <input
                type="number"
                min={1}
                max={15}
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

            <p className="text-[13px] text-ink-3">
              Arriba va el banner de anuncios (si no hay, sale el logo). Abajo:
              imagen del pie a la izquierda, logo en el centro y QR a la
              derecha.
            </p>
          </div>
          <ImageField
            label="Logo grande (en el banner si no hay anuncios)"
            hint="PNG con fondo transparente, unos 600 × 200 px"
            value={v.logoUrl}
            onChange={(u) => set("logoUrl", u)}
            blobEnabled={blobEnabled}
          />
          <ImageField
            label="Logo pequeño (pie, en el centro)"
            hint="El icono, por ejemplo «pd». PNG con fondo transparente"
            value={v.footerLogoUrl}
            onChange={(u) => set("footerLogoUrl", u)}
            blobEnabled={blobEnabled}
          />
          <label className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3 text-[14px]">
            <span>
              Pintar los logos del color del texto
              <span className="block text-[12px] text-ink-4">Blanco en estilos oscuros y oscuro en los claros (para logos de un solo color)</span>
            </span>
            <input type="checkbox" checked={v.logoTint} onChange={(e) => set("logoTint", e.target.checked)} className="h-5 w-5 accent-sys-green" />
          </label>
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
              <input
                className="input"
                value={v.instagram}
                onChange={(e) => set("instagram", e.target.value)}
                placeholder="@primeplugoficial"
              />
            </div>
            <div>
              <label className="label">Web oficial</label>
              <input
                className="input"
                value={v.website}
                onChange={(e) => set("website", e.target.value)}
                placeholder="https://primeplug.es"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label">
                Enlace del código QR (abajo a la derecha)
              </label>
              <input
                className="input"
                value={v.reviews}
                onChange={(e) => set("reviews", e.target.value)}
                placeholder="https://linktr.ee/primeplug · Instagram · reseñas de Google"
              />
            </div>
            <div className="sm:col-span-2 mt-2 rounded-2xl bg-black/[0.03] p-4">
              <div className="mb-1 text-[15px] font-semibold">Datos legales (obligatorios)</div>
              <p className="mb-3 text-[13px] text-ink-3">
                Salen pequeños abajo a la derecha. La ley obliga a mostrar quién vende y una dirección y teléfono para reclamaciones.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label">Razón social</label>
                  <input className="input" value={v.legalName} onChange={(e) => set("legalName", e.target.value)} placeholder="PRIMEPLUG TECH SOLUTIONS S.L." />
                </div>
                <div>
                  <label className="label">NIF / CIF</label>
                  <input className="input" value={v.legalNif} onChange={(e) => set("legalNif", e.target.value)} placeholder="B12345678" />
                </div>
                <div>
                  <label className="label">Dirección para reclamaciones</label>
                  <input className="input" value={v.legalAddress} onChange={(e) => set("legalAddress", e.target.value)} placeholder="C/ ..., 08172 Sant Cugat del Vallès" />
                </div>
                <div>
                  <label className="label">Teléfono de reclamaciones</label>
                  <input className="input" value={v.legalPhone} onChange={(e) => set("legalPhone", e.target.value)} placeholder="600 000 000" />
                </div>
              </div>
            </div>
            <div>
              <label className="label">Texto bajo el QR</label>
              <input
                className="input"
                value={v.qrLabel}
                onChange={(e) => set("qrLabel", e.target.value)}
                placeholder="Síguenos"
              />
            </div>
            <div>
              <label className="label">
                Segundos de cada anuncio del banner
              </label>
              <input
                type="number"
                min={3}
                max={60}
                className="input"
                value={v.bannerSeconds}
                onChange={(e) => set("bannerSeconds", Number(e.target.value))}
              />
            </div>
            <div>
              <label className="label">
                Segundos sin tocar hasta mostrar anuncios
              </label>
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
            {saved
              ? "Guardado. La máquina lo aplicará en menos de un minuto."
              : dirty
                ? "Tienes cambios sin guardar"
                : "Sin cambios"}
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
          <span className="text-[13px] font-medium text-ink-3">
            Vista previa
          </span>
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
        <Preview
          v={v}
          night={night}
          setNight={setNight}
          products={products}
          categories={categories}
          screen={screen}
          ads={ads}
        />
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
  blobEnabled: boolean | "client" | "server";
}) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex h-20 w-40 items-center justify-center overflow-hidden rounded-xl bg-[repeating-conic-gradient(#eee_0_25%,#fff_0_50%)] bg-[length:16px_16px]">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={value}
            alt=""
            className="max-h-full max-w-full object-contain"
          />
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
            <button
              type="button"
              className="text-[13px] text-sys-red hover:underline"
              onClick={() => onChange("")}
            >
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
  ads,
}: {
  v: AppVisual;
  night: boolean;
  setNight: (b: boolean) => void;
  products: PP[];
  categories: string[];
  screen: "venta" | "reposo";
  ads: { url: string; kind: string; slot: string }[];
}) {
  const t = themeByKey(
    night && v.allowNightToggle ? v.nightTheme : v.theme,
  ).colors;
  const list = products.length
    ? products
    : Array.from({ length: 6 }, (_, i) => ({
        name: `Producto ${i + 1}`,
        price: 2.5 + i,
        image: "",
        soldOut: i === 4,
      }));
  const banners = ads.filter((a) => a.slot !== "pantalla");
  const full = ads.find((a) => a.slot !== "banner") ?? null;
  const [bi, setBi] = useState(0);
  useEffect(() => {
    if (banners.length < 2) return;
    const id = setInterval(
      () => setBi((i) => (i + 1) % banners.length),
      v.bannerSeconds * 1000,
    );
    return () => clearInterval(id);
  }, [banners.length, v.bannerSeconds]);
  const banner = banners.length ? banners[bi % banners.length] : null;

  return (
    <div className="mx-auto w-[300px] rounded-[38px] bg-ink p-2.5 shadow-lift">
      <div
        className="relative flex aspect-[9/16] flex-col overflow-hidden rounded-[30px]"
        style={{ background: t.background, color: t.text }}
      >
        {screen === "reposo" ? (
          full ? (
            full.kind === "video" ? (
              <video
                src={full.url}
                className="h-full w-full object-cover"
                muted
                loop
                autoPlay
                playsInline
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={full.url}
                alt=""
                className="h-full w-full object-cover"
              />
            )
          ) : (
            <div
              className="m-auto px-6 text-center text-[12px]"
              style={{ color: t.muted }}
            >
              Aquí rotarán tus anuncios de pantalla completa cuando nadie toque
              la pantalla.
            </div>
          )
        ) : (
          <>
            {/* banner de anuncios (o logo si no hay) */}
            <div className="px-3 pt-3">
              <div
                className="relative aspect-[5/2] overflow-hidden rounded-2xl"
                style={{ background: t.surface }}
              >
                {banner ? (
                  banner.kind === "video" ? (
                    <video
                      key={banner.url}
                      src={banner.url}
                      className="pp-show h-full w-full object-cover"
                      muted
                      loop
                      autoPlay
                      playsInline
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={banner.url}
                      src={banner.url}
                      alt=""
                      className="pp-show h-full w-full object-cover"
                    />
                  )
                ) : v.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={v.logoUrl}
                    alt=""
                    className="m-auto h-full max-w-[70%] object-contain p-4"
                  />
                ) : (
                  <div
                    className="flex h-full items-center justify-center text-[10px]"
                    style={{ color: t.muted }}
                  >
                    Banner de anuncios
                  </div>
                )}
                {banners.length > 1 && (
                  <div className="absolute bottom-1.5 left-0 right-0 flex justify-center gap-1">
                    {banners.map((_, j) => (
                      <span
                        key={j}
                        className="h-1 rounded-full bg-white transition-all"
                        style={{
                          width: j === bi % banners.length ? 10 : 4,
                          opacity: j === bi % banners.length ? 1 : 0.5,
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* categorias */}
            {v.showCategories && (
              <div className="flex gap-1.5 overflow-hidden px-3 py-2">
                {[
                  "Todo",
                  "Ofertas",
                  ...categories.filter((c) => c !== "Packs").slice(0, 3),
                ].map((c, i) => (
                  <span
                    key={c}
                    className="shrink-0 rounded-full px-2.5 py-1 text-[9px] font-semibold"
                    style={
                      i === 0
                        ? { background: t.button, color: t.buttonText }
                        : { background: t.surface, color: t.muted }
                    }
                  >
                    {c}
                  </span>
                ))}
              </div>
            )}

            <Products v={v} t={t} list={list} />

            {/* franja: cesta */}
            {v.allowCart && (
              <div
                className="mx-3 mt-1 flex items-center gap-2 rounded-2xl px-3 py-1.5"
                style={{ background: t.surface }}
              >
                <span className="flex-1 text-[8px] font-semibold leading-tight">
                  2 productos · 7,40 €
                </span>
                {v.allowCart && (
                  <>
                    <span
                      className="relative flex h-6 w-6 items-center justify-center rounded-full"
                      style={{ background: t.background }}
                    >
                      <ShoppingCart size={11} />
                      <span
                        className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center rounded-full text-[6px] font-bold"
                        style={{ background: t.button, color: t.buttonText }}
                      >
                        2
                      </span>
                    </span>
                    <span
                      className="rounded-full px-2 py-1 text-[8px] font-bold"
                      style={{ background: t.button, color: t.buttonText }}
                    >
                      Pagar
                    </span>
                  </>
                )}
              </div>
            )}

            {/* pie: imagen | logo + texto | QR */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 pb-3 pt-2">
              <div className="flex min-w-0 flex-col items-start gap-1">
                {v.allowNightToggle && (
                  <MiniSwitch night={night} onClick={() => setNight(!night)} />
                )}
                {v.footerImageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={v.footerImageUrl}
                    alt=""
                    className="h-5 max-w-full object-contain object-left"
                  />
                )}
              </div>
              <div className="flex max-w-[110px] flex-col items-center text-center">
                {v.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={v.logoUrl}
                    alt=""
                    className="h-4 max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[10px] font-bold tracking-wide">
                    PRIMEPLUG
                  </span>
                )}
                {(v.footer || v.instagram) && (
                  <span
                    className="mt-0.5 text-[7px] leading-tight"
                    style={{ color: t.muted }}
                  >
                    {v.footer || v.instagram}
                  </span>
                )}
              </div>
              <div className="flex flex-col items-end">
                {v.reviews && (
                  <>
                    <span className="grid h-9 w-9 grid-cols-5 gap-[1px] rounded bg-white p-[3px]">
                      {Array.from({ length: 25 }, (_, i) => (
                        <span
                          key={i}
                          className={(i * 7) % 3 ? "bg-black" : "bg-white"}
                        />
                      ))}
                    </span>
                    <span
                      className="mt-0.5 text-[7px]"
                      style={{ color: t.muted }}
                    >
                      {v.qrLabel}
                    </span>
                  </>
                )}
                {(v.legalName || v.legalPhone) && (
                  <span className="mt-0.5 block text-right text-[5px] leading-[7px]" style={{ color: t.muted }}>
                    {[v.legalName, v.legalNif && `NIF ${v.legalNif}`].filter(Boolean).join(" · ")}
                    {v.legalAddress && <br />}
                    {v.legalAddress}
                    {v.legalPhone && <br />}
                    {v.legalPhone && `Reclamacions / Reclamaciones: ${v.legalPhone}`}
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

/** Interruptor dia/noche como en la maquina ("theme-checkbox" de cuzpq, uiverse.io, MIT). */
function MiniSwitch({ night, onClick }: { night: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Día / noche"
      className="relative h-6 w-12 rounded-full ring-1 ring-black/10 transition-colors duration-[400ms]"
      style={{ background: night ? "#2a2a2a" : "#efefef" }}
    >
      <span
        className="absolute top-[3px] h-[18px] w-[18px] rounded-full transition-all duration-[400ms]"
        style={{ left: night ? 27 : 3, background: night ? "#efefef" : "#2a2a2a" }}
      />
    </button>
  );
}

const SPEED = { lento: 1.6, normal: 1, rapido: 0.6 } as const;
type Colors = ReturnType<typeof themeByKey>["colors"];

function Card({ p, t, big }: { p: PP; t: Colors; big?: boolean }) {
  return (
    <div
      className={`flex h-full flex-col rounded-xl p-1.5 ${p.soldOut ? "opacity-40" : ""}`}
      style={{ background: t.surface }}
    >
      <div className="mb-1 aspect-square overflow-hidden rounded-lg bg-white">
        {p.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={p.image}
            alt=""
            className="h-full w-full object-contain p-1"
          />
        )}
      </div>
      <div
        className={`line-clamp-2 font-semibold leading-tight ${big ? "text-[11px]" : "text-[8px]"}`}
      >
        {p.name}
      </div>
      <div
        className={`mt-auto pt-0.5 font-bold ${big ? "text-[15px]" : "text-[10px]"}`}
        style={{ color: t.accent }}
      >
        {p.soldOut ? "Agotado" : euros(p.price)}
      </div>
    </div>
  );
}

function Products({ v, t, list }: { v: AppVisual; t: Colors; list: PP[] }) {
  const k = SPEED[v.moveSpeed];
  // lista repetida para que el desplazamiento continuo no se corte
  const repeat = (l: PP[]) => {
    const half = Array.from(
      { length: Math.max(1, Math.ceil(5 / l.length)) },
      () => l,
    ).flat();
    return [...half, ...half];
  };
  const anim = (dur: number, rev = false) =>
    v.autoMove
      ? {
          className: rev ? "pp-marquee-rev" : "pp-marquee",
          style: {
            ["--pp-speed" as string]: `${dur * k}s`,
          } as React.CSSProperties,
        }
      : { className: "", style: {} as React.CSSProperties };

  if (v.layout === "dosfilas") {
    const half = Math.ceil(list.length / 2);
    const rows = [
      list.slice(0, half),
      list.slice(half).length ? list.slice(half) : list,
    ];
    return (
      <div className="flex flex-1 flex-col justify-center gap-2 overflow-hidden py-1">
        {rows.map((r, i) => {
          const a = anim(14 + i * 4, i === 1);
          return (
            <div key={i} className="overflow-hidden pl-3">
              <div
                className={`flex w-max gap-1.5 ${a.className}`}
                style={a.style}
              >
                {(v.autoMove ? repeat(r) : r).map((p, j) => (
                  <div key={j} className="w-[80px]">
                    <Card p={p} t={t} />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (v.layout === "fila") {
    const a = anim(20);
    return (
      <div className="flex flex-1 flex-col justify-center overflow-hidden py-1 pl-3">
        <div className={`flex w-max gap-2 ${a.className}`} style={a.style}>
          {(v.autoMove ? repeat(list) : list).map((p, i) => (
            <div key={i} className="w-[150px]">
              <Card p={p} t={t} big />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // cuadricula de 9: si hay mas, baja sola
  const many = list.length > 9;
  return (
    <div className="relative flex-1 overflow-hidden px-3 py-1">
      <div
        className={`grid grid-cols-3 content-start gap-1.5 ${many && v.autoMove ? "pp-scroll" : ""}`}
        style={
          many && v.autoMove
            ? ({
                ["--pp-speed" as string]: `${18 * k}s`,
              } as React.CSSProperties)
            : undefined
        }
      >
        {(many && v.autoMove ? [...list, ...list] : list.slice(0, 9)).map(
          (p, i) => (
            <Card key={i} p={p} t={t} />
          ),
        )}
      </div>
    </div>
  );
}

function LayoutIcon({ kind }: { kind: string }) {
  const box = "rounded-[3px] bg-ink-4/60";
  return (
    <span className="flex h-12 w-10 shrink-0 flex-col justify-center gap-0.5 rounded-lg bg-white p-1 shadow-soft">
      {kind === "cuadricula" && (
        <span className="grid grid-cols-3 gap-0.5">
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} className={`h-2 ${box}`} />
          ))}
        </span>
      )}
      {kind === "dosfilas" &&
        [0, 1].map((i) => (
          <span key={i} className="flex gap-0.5">
            <span className={`h-3.5 w-2.5 ${box}`} />
            <span className={`h-3.5 w-2.5 ${box}`} />
            <span className={`h-3.5 w-1.5 ${box}`} />
          </span>
        ))}
      {kind === "fila" && (
        <span className="flex gap-0.5">
          <span className={`h-7 w-5 ${box}`} />
          <span className={`h-7 w-2 ${box}`} />
        </span>
      )}
    </span>
  );
}
