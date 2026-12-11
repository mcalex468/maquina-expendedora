"use client";

import { useTransition } from "react";
import { Uploader } from "@/components/Uploader";
import { Empty } from "@/components/ui";
import { addAdByUrl, addAds, deleteAd, moveAd, updateAd } from "./actions";

export type Ad = { id: number; kind: "image" | "video"; url: string; title: string; duration_s: number; active: boolean; slot: string };

const SLOTS = [
  { key: "banner", label: "Banner de arriba" },
  { key: "pantalla", label: "Pantalla completa" },
  { key: "ambos", label: "Los dos" },
];

export function AdsManager({ ads, blobEnabled }: { ads: Ad[]; blobEnabled: boolean | "client" | "server" }) {
  const [pending, start] = useTransition();
  const active = ads.filter((a) => a.active);
  const total = active.reduce((s, a) => s + (a.kind === "video" ? 15 : a.duration_s), 0);

  return (
    <>
      <div className="card mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[17px] font-semibold">
            {active.length} {active.length === 1 ? "anuncio activo" : "anuncios activos"}
          </div>
          <div className="text-[13px] text-ink-3">
            {active.length ? `Una vuelta completa dura unos ${total} s` : "Sin anuncios, la máquina muestra el catálogo siempre"}
          </div>
        </div>
        <Uploader
          folder="anuncios"
          accept="image/*,video/mp4,video/webm,video/quicktime"
          multiple
          label="Subir imágenes o vídeos"
          enabled={blobEnabled}
          onDone={(files) => addAds(files)}
        />
      </div>

      {ads.length === 0 ? (
        <Empty>
          Todavía no hay anuncios. Para el banner de arriba usa imágenes horizontales (1000 × 400); para la pantalla completa en reposo, verticales (1080 × 1920). También vídeos MP4.
        </Empty>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {ads.map((a, i) => (
            <div key={a.id} className={`card overflow-hidden p-0 transition ${a.active ? "" : "opacity-50"}`}>
              <div className={`relative w-full bg-ink ${a.slot === "banner" ? "aspect-[5/2]" : "aspect-[9/16] max-h-80"}`}>
                {a.kind === "video" ? (
                  <video src={a.url} className="h-full w-full object-cover" muted loop autoPlay playsInline />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.url} alt="" className="h-full w-full object-cover" />
                )}
                <span className="absolute left-3 top-3 rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
                  {i + 1} · {a.kind === "video" ? "Vídeo" : "Imagen"}
                </span>
              </div>
              <div className="space-y-3 p-4">
                <input
                  defaultValue={a.title}
                  onBlur={(e) => e.target.value !== a.title && start(() => updateAd(a.id, { title: e.target.value }))}
                  className="input py-2 font-medium"
                  placeholder="Nombre del anuncio"
                />
                <div className="grid grid-cols-3 gap-1 rounded-full bg-canvas p-1">
                  {SLOTS.map((sl) => (
                    <button
                      key={sl.key}
                      disabled={pending}
                      onClick={() => sl.key !== a.slot && start(() => updateAd(a.id, { slot: sl.key }))}
                      className={`rounded-full px-1 py-1.5 text-[11px] font-medium leading-tight transition ${a.slot === sl.key ? "bg-white shadow-soft" : "text-ink-3"}`}
                    >
                      {sl.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-3">
                  {a.kind === "image" ? (
                    <label className="flex items-center gap-2 text-[13px] text-ink-3">
                      Duración
                      <input
                        type="number"
                        min={2}
                        max={300}
                        defaultValue={a.duration_s}
                        onBlur={(e) => start(() => updateAd(a.id, { duration_s: Number(e.target.value) }))}
                        className="input w-20 py-1.5 text-center"
                      />
                      s
                    </label>
                  ) : (
                    <span className="text-[13px] text-ink-3">Se reproduce entero</span>
                  )}
                  <label className="flex items-center gap-2 text-[13px]">
                    <input
                      type="checkbox"
                      checked={a.active}
                      onChange={(e) => start(() => updateAd(a.id, { active: e.target.checked }))}
                      className="h-5 w-5 accent-sys-green"
                    />
                    Activo
                  </label>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex gap-1">
                    <button
                      className="btn-secondary px-3 py-1.5"
                      disabled={pending || i === 0}
                      onClick={() => start(() => moveAd(a.id, -1))}
                      title="Antes"
                    >
                      ↑
                    </button>
                    <button
                      className="btn-secondary px-3 py-1.5"
                      disabled={pending || i === ads.length - 1}
                      onClick={() => start(() => moveAd(a.id, 1))}
                      title="Después"
                    >
                      ↓
                    </button>
                  </div>
                  <button
                    className="btn-danger px-3 py-1.5"
                    disabled={pending}
                    onClick={() => confirm("¿Borrar este anuncio?") && start(() => deleteAd(a.id))}
                  >
                    Borrar
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <details className="card mt-8 max-w-2xl">
        <summary className="cursor-pointer text-[15px] font-medium text-sys-blue">Añadir desde una dirección web</summary>
        <form action={addAdByUrl} className="mt-4 flex flex-wrap gap-2">
          <input name="url" required placeholder="https://… (imagen o .mp4)" className="input min-w-64 flex-1" />
          <input name="title" placeholder="Nombre" className="input w-40" />
          <button className="btn-primary">Añadir</button>
        </form>
      </details>
    </>
  );
}
