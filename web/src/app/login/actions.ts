"use server";

import { redirect } from "next/navigation";
import { checkPassword, endSession, hashPassword, startSession, userCount } from "@/lib/auth";
import { one, tx } from "@/lib/db";
import { seedInitialData } from "@/lib/seed";

export type FormState = { error?: string } | undefined;

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const u = await one<{ id: number; password_hash: string; active: boolean }>(
    "SELECT id, password_hash, active FROM users WHERE email = $1",
    [email]
  );
  if (!u || !u.active || !(await checkPassword(password, u.password_hash))) {
    return { error: "Email o contraseña incorrectos" };
  }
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
    const r = await c.query(
      "INSERT INTO users (email, name, password_hash, role) VALUES ($1, $2, $3, 'admin') RETURNING id",
      [email, name, hash]
    );
    await seedInitialData(c);
    return r.rows[0].id as number;
  });
  await startSession(id);
  redirect("/");
}
