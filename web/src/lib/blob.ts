import "server-only";

/**
 * Como se puede subir al Blob de Vercel:
 * - "client": hay BLOB_READ_WRITE_TOKEN -> el navegador sube directo (archivos grandes, videos).
 * - "server": el Blob esta conectado sin token (solo BLOB_STORE_ID, autenticacion OIDC de Vercel)
 *   -> se sube pasando por el servidor (maximo ~4 MB; las fotos se reducen antes en el navegador).
 * - false: no hay Blob conectado.
 */
export type BlobMode = "client" | "server" | false;

export function blobMode(): BlobMode {
  if (process.env.BLOB_READ_WRITE_TOKEN) return "client";
  if (process.env.BLOB_STORE_ID) return "server";
  return false;
}
