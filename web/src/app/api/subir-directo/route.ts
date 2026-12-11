import { put } from "@vercel/blob";
import { NextResponse, type NextRequest } from "next/server";
import { can, getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/webm", "video/quicktime"];

/** Subida pasando por el servidor (cuando el Blob esta conectado sin token de lectura/escritura). */
export async function POST(req: NextRequest) {
  const user = await getSession();
  if (!user || !(can(user, "anuncios") || can(user, "appvisual") || can(user, "productos") || can(user, "ofertas"))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const form = await req.formData();
  const file = form.get("file");
  const folder = String(form.get("folder") ?? "");
  if (!(file instanceof File) || !file.size) return NextResponse.json({ error: "Falta el archivo" }, { status: 400 });
  if (!["anuncios", "visual", "productos"].includes(folder)) return NextResponse.json({ error: "Carpeta no permitida" }, { status: 400 });
  if (!TYPES.includes(file.type)) return NextResponse.json({ error: "Solo imágenes (JPG, PNG, WebP) o vídeos MP4" }, { status: 400 });
  if (file.size > 4.3 * 1024 * 1024) return NextResponse.json({ error: "El archivo pasa de 4 MB" }, { status: 400 });
  const safe = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-");
  try {
    const blob = await put(`${folder}/${safe}`, file, { access: "public", addRandomSuffix: true, contentType: file.type });
    return NextResponse.json({ url: blob.url });
  } catch (e) {
    return NextResponse.json({ error: "No se pudo guardar: " + (e as Error).message }, { status: 500 });
  }
}
