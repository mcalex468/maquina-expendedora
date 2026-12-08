"use client";

import { upload } from "@vercel/blob/client";
import { useRef, useState } from "react";
import { Icon } from "./Icon";

/**
 * Boton para subir imagenes o videos al Blob store. Devuelve las URLs con onDone.
 * Si no hay Blob conectado, muestra un aviso.
 */
export function Uploader({
  folder,
  accept,
  multiple = false,
  label = "Subir archivo",
  enabled,
  onDone,
  className = "btn-primary",
}: {
  folder: "anuncios" | "visual" | "productos";
  accept: string;
  multiple?: boolean;
  label?: string;
  enabled: boolean;
  onDone: (files: { url: string; kind: "image" | "video"; name: string }[]) => void | Promise<void>;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");

  if (!enabled) {
    return (
      <p className="rounded-xl bg-sys-orange/10 px-3 py-2 text-[13px] text-[#8a4a00]">
        Para subir archivos, conecta un <b>Blob</b> en Vercel (Storage → Create → Blob) y vuelve a desplegar.
      </p>
    );
  }

  async function onPick(list: FileList | null) {
    if (!list?.length) return;
    setError("");
    const done: { url: string; kind: "image" | "video"; name: string }[] = [];
    try {
      const files = Array.from(list);
      for (const [i, f] of files.entries()) {
        const safe = f.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-");
        const blob = await upload(`${folder}/${safe}`, f, {
          access: "public",
          handleUploadUrl: "/api/subir",
          multipart: f.size > 20 * 1024 * 1024,
          onUploadProgress: (e) => setProgress(Math.round(((i + e.percentage / 100) / files.length) * 100)),
        });
        done.push({ url: blob.url, kind: f.type.startsWith("video/") ? "video" : "image", name: f.name });
      }
      await onDone(done);
    } catch (e) {
      setError((e as Error).message || "No se pudo subir");
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      <input ref={input} type="file" accept={accept} multiple={multiple} hidden onChange={(e) => onPick(e.target.files)} />
      <button type="button" className={className} disabled={progress !== null} onClick={() => input.current?.click()}>
        <Icon name="plus" />
        {progress !== null ? `Subiendo… ${progress}%` : label}
      </button>
      {error && <p className="mt-2 text-[13px] text-sys-red">{error}</p>}
    </div>
  );
}
