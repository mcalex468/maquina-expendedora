import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSession();
  if (!user || user.role !== "admin") return NextResponse.json({ error: "Solo el administrador" }, { status: 403 });
  return NextResponse.json(await query("SELECT id, name FROM machines ORDER BY id"));
}
