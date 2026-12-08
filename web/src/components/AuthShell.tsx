import { Wordmark } from "./ui";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-4">
      <div className="w-full max-w-[400px]">
        <div className="mb-8 text-center">
          <Wordmark className="text-[26px]" />
        </div>
        <div className="card p-8">
          <h1 className="text-[26px] font-semibold tracking-tightest">{title}</h1>
          <p className="mb-6 mt-1.5 text-[15px] text-ink-3">{subtitle}</p>
          {children}
        </div>
        <p className="mt-6 text-center text-[12px] text-ink-4">Panel de gestión de máquinas expendedoras</p>
      </div>
    </main>
  );
}
