import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { getSession, userCount } from "@/lib/auth";
import { login } from "./actions";
import { AuthShell } from "@/components/AuthShell";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if ((await userCount()) === 0) redirect("/setup");
  if (await getSession()) redirect("/");
  return (
    <AuthShell title="Entrar" subtitle="Panel de tus máquinas PRIMEPLUG">
      <AuthForm
        action={login}
        submit="Entrar"
        fields={[
          { name: "email", label: "Email", type: "email", autoComplete: "email" },
          { name: "password", label: "Contraseña", type: "password", autoComplete: "current-password" },
        ]}
      />
    </AuthShell>
  );
}

