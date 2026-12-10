import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hashPassword, requireSection } from "@/lib/auth";
import { query } from "@/lib/db";
import { ASSIGNABLE, DEFAULT_REPONEDOR, SECTIONS } from "@/lib/sections";
import { Badge, Notice, PageHeader } from "@/components/ui";

const pickPerms = (form: FormData) => ASSIGNABLE.map((s) => s.key).filter((k) => form.get(`perm_${k}`) === "on");

async function createUser(form: FormData) {
  "use server";
  await requireSection("usuarios");
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const name = String(form.get("name") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const role = form.get("role") === "admin" ? "admin" : "reponedor";
  if (!email.includes("@") || !name) redirect("/usuarios?error=" + encodeURIComponent("Pon nombre y email válido"));
  if (password.length < 8) redirect("/usuarios?error=" + encodeURIComponent("La contraseña debe tener al menos 8 caracteres"));
  const exists = await query("SELECT 1 FROM users WHERE email = $1", [email]);
  if (exists.length) redirect("/usuarios?error=" + encodeURIComponent("Ya existe un usuario con ese email"));
  await query("INSERT INTO users (email, name, password_hash, role, permissions) VALUES ($1,$2,$3,$4,$5)", [
    email,
    name,
    await hashPassword(password),
    role,
    pickPerms(form),
  ]);
  revalidatePath("/usuarios");
  redirect("/usuarios?ok=1");
}

async function updateUser(form: FormData) {
  "use server";
  const me = await requireSection("usuarios");
  const id = Number(form.get("id"));
  const role = form.get("role") === "admin" ? "admin" : "reponedor";
  const active = form.get("active") === "on";
  if (id === me.id && (role !== "admin" || !active)) {
    redirect("/usuarios?error=" + encodeURIComponent("No puedes quitarte el rol de admin ni desactivarte a ti mismo"));
  }
  await query("UPDATE users SET name=$1, role=$2, permissions=$3, active=$4, session_version = session_version + (CASE WHEN active AND NOT $4 THEN 1 ELSE 0 END) WHERE id=$5", [
    String(form.get("name") ?? "").trim(),
    role,
    pickPerms(form),
    active,
    id,
  ]);
  const password = String(form.get("password") ?? "");
  if (password) {
    if (password.length < 8) redirect("/usuarios?error=" + encodeURIComponent("La contraseña nueva debe tener al menos 8 caracteres"));
    // Al cambiar la contrasena se cierran sus sesiones abiertas
    await query("UPDATE users SET password_hash=$1, session_version = session_version + 1 WHERE id=$2", [await hashPassword(password), id]);
  }
  revalidatePath("/usuarios");
  redirect("/usuarios?ok=1");
}

function Perms({ selected, disabled }: { selected: string[]; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      {ASSIGNABLE.map((s) => (
        <label key={s.key} className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" name={`perm_${s.key}`} defaultChecked={selected.includes(s.key)} disabled={disabled} className="h-4 w-4" />
          {s.label}
        </label>
      ))}
    </div>
  );
}

export default async function UsuariosPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const me = await requireSection("usuarios");
  const { ok, error } = await searchParams;
  const users = await query<{ id: number; email: string; name: string; role: string; permissions: string[]; active: boolean }>(
    "SELECT id, email, name, role, permissions, active FROM users ORDER BY role, name"
  );

  return (
    <>
      <PageHeader
        title="Usuarios"
        subtitle="Admin ve todo. A cada reponedor le marcas qué secciones puede ver (por ejemplo, solo Stock de máquina)."
      />
      {ok && <Notice tone="ok">Cambios guardados.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      <div className="space-y-4">
        {users.map((u) => (
          <form key={u.id} action={updateUser} className="card space-y-3">
            <input type="hidden" name="id" value={u.id} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold">
                  {u.name} {u.id === me.id && <span className="text-[12px] font-normal text-ink-4">(tú)</span>}
                </div>
                <div className="text-[13px] text-ink-4">{u.email}</div>
              </div>
              <div className="flex gap-2">
                <Badge tone={u.role === "admin" ? "brand" : "neutral"}>
                  {u.role === "admin" ? "Admin" : "Reponedor"}
                </Badge>
                {!u.active && <Badge tone="red">Desactivado</Badge>}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="label">Nombre</label>
                <input name="name" defaultValue={u.name} className="input" />
              </div>
              <div>
                <label className="label">Rol</label>
                <select name="role" defaultValue={u.role} className="input">
                  <option value="reponedor">Reponedor</option>
                  <option value="admin">Admin (ve todo)</option>
                </select>
              </div>
              <div>
                <label className="label">Contraseña nueva</label>
                <input name="password" type="password" className="input" placeholder="Dejar vacío para no cambiar" autoComplete="new-password" />
              </div>
            </div>
            <div>
              <div className="label">Secciones que ve (si es reponedor)</div>
              <Perms selected={u.permissions} />
            </div>
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="active" defaultChecked={u.active} className="h-4 w-4" />
                Puede entrar
              </label>
              <button className="btn-secondary">Guardar</button>
            </div>
          </form>
        ))}
      </div>

      <form action={createUser} className="card mt-6 max-w-3xl space-y-3">
        <h2 className="text-[17px] font-semibold">Nuevo usuario</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Nombre</label>
            <input name="name" required className="input" />
          </div>
          <div>
            <label className="label">Email</label>
            <input name="email" type="email" required className="input" />
          </div>
          <div>
            <label className="label">Contraseña</label>
            <input name="password" type="password" required minLength={8} className="input" autoComplete="new-password" />
          </div>
          <div>
            <label className="label">Rol</label>
            <select name="role" className="input" defaultValue="reponedor">
              <option value="reponedor">Reponedor</option>
              <option value="admin">Admin (ve todo)</option>
            </select>
          </div>
        </div>
        <div>
          <div className="label">Secciones que ve</div>
          <Perms selected={DEFAULT_REPONEDOR} />
        </div>
        <button className="btn-primary">Crear usuario</button>
        <p className="text-[12px] text-ink-4">
          Secciones disponibles: {SECTIONS.map((s) => s.label).join(", ")}. «Usuarios» solo la ven los admin.
        </p>
      </form>
    </>
  );
}
