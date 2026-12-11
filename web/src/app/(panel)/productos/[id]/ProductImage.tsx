"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Uploader } from "@/components/Uploader";

/** Foto del producto: se elige del ordenador o del movil (se reduce sola) y se guarda su URL en el formulario. */
export function ProductImage({ initial, mode }: { initial: string; mode: boolean | "client" | "server" }) {
  const [url, setUrl] = useState(initial);
  const [manual, setManual] = useState(false);
  return (
    <div className="grid items-start gap-4 sm:grid-cols-[96px_1fr]">
      <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl bg-white ring-1 ring-hairline">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="h-full w-full object-contain p-1" />
        ) : (
          <Icon name="image" size={26} className="text-ink-4" />
        )}
      </div>
      <div className="space-y-2">
        <label className="label">Foto</label>
        <input type="hidden" name="image_url" value={url} />
        <div className="flex flex-wrap items-center gap-2">
          <Uploader
            folder="productos"
            accept="image/*"
            label={url ? "Cambiar foto" : "Elegir foto"}
            enabled={mode}
            className="btn-secondary py-2"
            onDone={(f) => f[0] && setUrl(f[0].url)}
          />
          {url && (
            <button type="button" className="btn-secondary py-2 text-sys-red" onClick={() => setUrl("")}>
              Quitar
            </button>
          )}
        </div>
        <button type="button" className="text-[12px] text-ink-4 underline" onClick={() => setManual(!manual)}>
          {manual ? "Ocultar" : "o pegar la dirección de una imagen"}
        </button>
        {manual && <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />}
      </div>
    </div>
  );
}
