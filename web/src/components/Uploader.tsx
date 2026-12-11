"use client";

import { upload } from "@vercel/blob/client";
import { useRef, useState } from "react";
import { Icon } from "./Icon";

/** Reduce una foto en el navegador (max. 1600 px) para que suba rapido y quepa en 4 MB. */
async function shrinkImage(f: File): Promise<File> {
  if (!f.type.startsWith("image/") || f.type === "image/gif") return f;
  const img = await createImageBitmap(f).catch(() => null);
  if (!img) return f;
  const max = 1600;
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  if (scale === 1 && f.size < 1.5 * 1024 * 1024) return f;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  // PNG se queda en PNG (puede tener transparencia, como los logos) salvo que siga pesando mucho (fotos)
  let type = f.type === "image/png" ? "image/png" : "image/jpeg";
  let blob: Blob | null = await new Promise((r) => canvas.toBlob(r, type, 0.86));
  if (blob && type === "image/png" && blob.size > 2.5 * 1024 * 1024) {
    type = "image/jpeg";
    blob = await new Promise((r) => canvas.toBlob(r, type, 0.86));
  }
  if (!blob || blob.size >= f.size) return f;
  return new File([blob], f.name.replace(/\.[a-z0-9]+$/i, type === "image/png" ? ".png" : ".jpg"), { type });
}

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
  /** true / "client": subida directa; "server": pasando por el servidor (max. 4 MB); false: sin Blob */
  enabled: boolean | "client" | "server";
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
      for (const [i, original] of files.entries()) {
        setProgress(Math.round((i / files.length) * 100));
        const f = await shrinkImage(original);
        let url: string;
        if (enabled === "server") {
          if (f.size > 4.2 * 1024 * 1024) {
            throw new Error(
              original.type.startsWith("video/")
                ? `El vídeo «${original.name}» pesa más de 4 MB. Usa uno más corto o comprimido.`
                : `«${original.name}» pesa demasiado incluso reducida.`
            );
          }
          const fd = new FormData();
          fd.append("file", f);
          fd.append("folder", folder);
          const res = await fetch("/api/subir-directo", { method: "POST", body: fd });
          const j = await res.json().catch(() => ({}));
          if (!res.ok || !j.url) throw new Error(j.error || "No se pudo subir");
          url = j.url;
        } else {
          const safe = f.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-");
          const blob = await upload(`${folder}/${safe}`, f, {
            access: "public",
            handleUploadUrl: "/api/subir",
            multipart: f.size > 20 * 1024 * 1024,
            onUploadProgress: (e) => setProgress(Math.round(((i + e.percentage / 100) / files.length) * 100)),
          });
          url = blob.url;
        }
        done.push({ url, kind: original.type.startsWith("video/") ? "video" : "image", name: original.name });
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
