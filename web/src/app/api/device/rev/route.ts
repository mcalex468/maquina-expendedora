import { unstable_cache } from "next/cache";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Numero de version de los datos: cambia cada vez que alguien guarda algo en la web.
 * Esta en la cache de Vercel, asi que la maquina puede preguntarlo cada 30 s sin despertar la base de datos.
 */
const rev = unstable_cache(async () => String(Date.now()), ["device-rev"], { tags: ["device-rev"] });

export async function GET() {
  return NextResponse.json({ rev: await rev() }, { headers: { "Cache-Control": "no-store" } });
}
