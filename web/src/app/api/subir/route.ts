import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse, type NextRequest } from "next/server";
import { can, getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Da permiso al navegador para subir un archivo directamente al Blob store
 * (asi se pueden subir videos grandes sin pasar por el servidor).
 */
export async function POST(req: NextRequest) {
  const body = (await req.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        const user = await getSession();
        if (!user || !(can(user, "anuncios") || can(user, "appvisual") || can(user, "productos") || can(user, "ofertas"))) {
          throw new Error("No autorizado");
        }
        if (!/^(anuncios|visual|productos)\//.test(pathname)) throw new Error("Carpeta no permitida");
        return {
          allowedContentTypes: ["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/webm", "video/quicktime"],
          maximumSizeInBytes: 200 * 1024 * 1024, // 200 MB
          addRandomSuffix: true,
        };
      },
    });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
