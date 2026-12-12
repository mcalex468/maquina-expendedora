"use client";

import { useActionState } from "react";
import { sendReport, type ReportState } from "./actions";

export function ReportForm({ m, r, kinds }: { m: string; r: string; kinds: [string, string][] }) {
  const [state, action, pending] = useActionState<ReportState, FormData>(sendReport, undefined);
  if (state?.ok)
    return (
      <div className="space-y-3 text-center">
        <div className="text-[44px]">✅</div>
        <h2 className="text-[20px] font-semibold">¡Gracias! Hemos recibido tu aviso</h2>
        <p className="text-[15px] text-ink-3">
          Lo revisamos lo antes posible. Si se te cobró algo que no recibiste, te lo devolvemos a la misma tarjeta.
        </p>
      </div>
    );
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="m" value={m} />
      <input type="hidden" name="r" value={r} />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <div>
        <label className="label">¿Qué ha pasado?</label>
        <div className="space-y-2">
          {kinds.map(([k, label], i) => (
            <label key={k} className="flex cursor-pointer items-center gap-3 rounded-xl border border-hairline px-4 py-3 text-[15px]">
              <input type="radio" name="kind" value={k} defaultChecked={i === 0} required />
              {label}
            </label>
          ))}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="message">
          Cuéntanos algo más (opcional)
        </label>
        <textarea id="message" name="message" rows={3} maxLength={1000} className="input" placeholder="Producto, hora aproximada…" />
      </div>
      <div>
        <label className="label" htmlFor="contact">
          Tu teléfono o email
        </label>
        <input id="contact" name="contact" maxLength={120} required className="input" placeholder="Para avisarte y devolverte el dinero" />
      </div>
      {r && <p className="text-[13px] text-ink-4">Código de tu compra: {r.slice(0, 12)}</p>}
      {state?.error && <p className="text-[14px] font-medium text-sys-red">{state.error}</p>}
      <button className="btn-primary w-full py-3" disabled={pending}>
        {pending ? "Enviando…" : "Enviar aviso"}
      </button>
      <p className="text-center text-[12px] text-ink-4">Solo usamos tus datos para resolver este aviso.</p>
    </form>
  );
}
