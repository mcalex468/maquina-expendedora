"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { checkPassword, endSession, hashPassword, loginBlocked, recordLogin, startSession, userCount } from "@/lib/auth";
import { one, tx } from "@/lib/db";
import { seedInitialData } from "@/lib/seed";

export type FormState = { error?: string } | undefined;

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "";
  if (await loginBlocked(email, ip)) {
    return { error: "Demasiados intentos fallidos. Espera 15 minutos y vuelve a probar." };
  }
  const u = await one<{ id: number; password_hash: string; active: boolean }>(
    "SELECT id, password_hash, active FROM users WHERE email = $1",
    [email]
  );
  // Comparar siempre (aunque el email no exista) para no dar pistas por el tiempo de respuesta
  const ok = await checkPassword(password, u?.password_hash ?? "$2a$12$abcdefghijklmnopqrstuuIRLhCbmdbbq8l1pg5fDgSBhyzk.PHSC");
  if (!u || !u.active || !ok) {
    await recordLogin(email, ip, false);
    return { error: "Email o contraseña incorrectos" };
  }
  await recordLogin(email, ip, true);
  await startSession(u.id);
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

/** Primer arranque: crea la cuenta de administrador y carga los datos iniciales. */
export async function setup(_: FormState, form: FormData): Promise<FormState> {
  if ((await userCount()) > 0) redirect("/login");
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!name || !email.includes("@")) return { error: "Pon tu nombre y un email válido" };
  if (password.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres" };
  const hash = await hashPassword(password);
  const id = await tx(async (c) => {
    // Evita que dos personas creen a la vez la cuenta de administrador
    await c.query("SELECT pg_advisory_xact_lock(424242)");
    const n = await c.query("SELECT count(*)::int AS n FROM users");
    if (n.rows[0].n > 0) return null;
    const r = await c.query(
      "INSERT INTO users (email, name, password_hash, role) VALUES ($1, $2, $3, 'admin') RETURNING id",
      [email, name, hash]
    );
    await seedInitialData(c);
    return r.rows[0].id as number;
  });
  if (id == null) redirect("/login");
  await startSession(id);
  redirect("/");
}
