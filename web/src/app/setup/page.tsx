import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { userCount } from "@/lib/auth";
import { setup } from "../login/actions";
import { AuthShell } from "@/components/AuthShell";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if ((await userCount()) > 0) redirect("/login");
  return (
    <AuthShell
      title="Bienvenido"
      subtitle="Primer arranque: crea tu cuenta de administrador. Se cargarán tus productos, categorías y la máquina."
    >
      <AuthForm
        action={setup}
        submit="Crear cuenta y empezar"
        fields={[
          { name: "name", label: "Tu nombre", autoComplete: "name" },
          { name: "email", label: "Email", type: "email", autoComplete: "email" },
          { name: "password", label: "Contraseña (mínimo 8 caracteres)", type: "password", autoComplete: "new-password" },
        ]}
      />
    </AuthShell>
  );
}
