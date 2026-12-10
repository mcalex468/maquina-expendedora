import "server-only";
import { revalidateTag } from "next/cache";

/**
 * Avisa a las maquinas de que hay cambios: la app pregunta cada 30 s a /api/device/rev
 * (sin tocar la base de datos) y, si cambio, sincroniza al momento.
 */
export function changed() {
  revalidateTag("device-rev");
}
