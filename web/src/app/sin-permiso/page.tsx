import { logout } from "../login/actions";

export default function NoPermission() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card max-w-md text-center">
        <h1 className="text-[22px] font-semibold">Sin acceso</h1>
        <p className="mt-2 text-[14px] text-ink-3">Tu usuario no tiene ninguna sección asignada. Pide al administrador que te dé acceso.</p>
        <form action={logout} className="mt-5">
          <button className="btn-secondary">Salir</button>
        </form>
      </div>
    </main>
  );
}
