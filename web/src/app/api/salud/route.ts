import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Diagnostico: dice si hay base de datos y si responde (sin mostrar claves). */
export async function GET() {
  const vars = ["DATABASE_URL", "POSTGRES_URL", "STORAGE_URL", "DATABASE_POSTGRES_URL"].filter((k) => !!process.env[k]);
  let db = "ok";
  try {
    await ensureSchema();
  } catch (e) {
    db = "ERROR: " + (e as Error).message.replace(/postgres(ql)?:\/\/[^\s]+/g, "postgres://***");
  }
  return NextResponse.json({
    variablesDeBaseDeDatos: vars.length ? vars : "NINGUNA (falta conectar Neon o hacer Redeploy)",
    baseDeDatos: db,
    blob: process.env.BLOB_READ_WRITE_TOKEN ? "conectado" : process.env.BLOB_STORE_ID ? "conectado (sin token: subidas de hasta 4 MB)" : "no conectado",
    region: process.env.VERCEL_REGION ?? "local",
  });
}
