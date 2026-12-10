import "server-only";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { randomBytes } from "crypto";
import { one, query } from "./db";
import { SECTIONS, type SectionKey } from "./sections";

export const COOKIE = "pp_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 dias

export type SessionUser = {
  id: number;
  email: string;
  name: string;
  role: "admin" | "reponedor";
  permissions: SectionKey[];
};

let secretCache: Uint8Array | null = null;

/** Clave para firmar sesiones: se genera sola la primera vez y se guarda en la base de datos. */
async function secret(): Promise<Uint8Array> {
  if (secretCache) return secretCache;
  let row = await one<{ value: string }>("SELECT value FROM app_settings WHERE key = 'auth_secret'");
  if (!row) {
    const value = randomBytes(32).toString("hex");
    await query("INSERT INTO app_settings (key, value) VALUES ('auth_secret', $1) ON CONFLICT (key) DO NOTHING", [value]);
    row = await one<{ value: string }>("SELECT value FROM app_settings WHERE key = 'auth_secret'");
  }
  secretCache = new TextEncoder().encode(row!.value);
  return secretCache;
}

export const hashPassword = (p: string) => bcrypt.hash(p, 12);
export const checkPassword = (p: string, h: string) => bcrypt.compare(p, h);

export async function startSession(userId: number) {
  const v = await one<{ session_version: number }>("SELECT session_version FROM users WHERE id = $1", [userId]);
  const token = await new SignJWT({ uid: userId, sv: v?.session_version ?? 1 })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(await secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function getSession(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, await secret());
    const u = await one<{ id: number; email: string; name: string; role: string; permissions: string[]; active: boolean; session_version: number }>(
      "SELECT id, email, name, role, permissions, active, session_version FROM users WHERE id = $1",
      [payload.uid]
    );
    // Cuenta desactivada o contrasena cambiada: la sesion deja de valer en todos los dispositivos
    if (!u || !u.active || (payload.sv ?? 1) !== u.session_version) return null;
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role === "admin" ? "admin" : "reponedor",
      permissions: u.permissions as SectionKey[],
    };
  } catch {
    return null;
  }
}

export function can(user: SessionUser, section: SectionKey): boolean {
  if (user.role === "admin") return true;
  const s = SECTIONS.find((x) => x.key === section);
  if (!s || s.adminOnly) return false;
  return user.permissions.includes(section);
}

/** Para paginas y acciones: exige sesion y permiso a la seccion. */
export async function requireSection(section: SectionKey): Promise<SessionUser> {
  const user = await getSession();
  if (!user) redirect("/login");
  if (!can(user, section)) {
    const first = SECTIONS.find((s) => can(user, s.key));
    redirect(first && first.key !== section ? first.href : "/sin-permiso");
  }
  return user;
}

export async function userCount(): Promise<number> {
  const r = await one<{ n: string }>("SELECT count(*)::text AS n FROM users");
  return Number(r?.n ?? 0);
}

/** Intentos fallidos: 5 por email o 20 por IP en 15 minutos bloquean la entrada un rato. */
export async function loginBlocked(email: string, ip: string): Promise<boolean> {
  const r = await one<{ e: string; i: string }>(
    `SELECT
       count(*) FILTER (WHERE email = $1)::text AS e,
       count(*) FILTER (WHERE ip = $2 AND $2 <> '')::text AS i
     FROM login_attempts WHERE NOT ok AND created_at > now() - interval '15 minutes'`,
    [email, ip]
  );
  return Number(r?.e ?? 0) >= 5 || Number(r?.i ?? 0) >= 20;
}

export async function recordLogin(email: string, ip: string, ok: boolean) {
  await query("INSERT INTO login_attempts (email, ip, ok) VALUES ($1, $2, $3)", [email, ip, ok]);
  if (ok) await query("DELETE FROM login_attempts WHERE email = $1 AND NOT ok", [email]);
  // limpieza
  await query("DELETE FROM login_attempts WHERE created_at < now() - interval '30 days'");
}
