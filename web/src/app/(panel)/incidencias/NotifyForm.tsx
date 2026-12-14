"use client";

import { useActionState } from "react";
import { saveNotify, type NotifyState } from "./actions";

export function NotifyForm({ tg, tgChat, wa, waKey }: { tg: string; tgChat: string; wa: string; waKey: string }) {
  const [state, action, pending] = useActionState<NotifyState, FormData>(saveNotify, undefined);
  return (
    <form action={action} className="card space-y-5">
      <div>
        <h2 className="text-[17px] font-semibold">Avisos a tu móvil</h2>
        <p className="mt-1 text-[14px] text-ink-3">
          Cuando un producto no cae o un cliente avisa por el QR, te llega un mensaje. Puedes usar WhatsApp, Telegram o los dos.
        </p>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-3 rounded-2xl bg-black/[0.03] p-4">
          <div className="font-medium">WhatsApp {wa && <span className="text-[13px] text-sys-green">· activo ({wa})</span>}</div>
          <ol className="list-decimal space-y-1 pl-5 text-[13px] text-ink-3">
            <li>Guarda en tu móvil el contacto de CallMeBot que indica callmebot.com (sección WhatsApp).</li>
            <li>Envíale por WhatsApp: <b>I allow callmebot to send me messages</b></li>
            <li>Te contestará con tu <b>apikey</b>. Pégala aquí con tu número (con +34).</li>
          </ol>
          <input name="waPhone" className="input" placeholder={wa ? "Número guardado (déjalo vacío para no cambiarlo)" : "+34 600 000 000"} />
          <input name="waKey" className="input" placeholder={waKey ? `apikey guardada (${waKey})` : "apikey"} />
          {wa && (
            <label className="flex items-center gap-2 text-[13px] text-ink-3">
              <input type="checkbox" name="clearWa" /> Quitar WhatsApp
            </label>
          )}
        </div>
        <div className="space-y-3 rounded-2xl bg-black/[0.03] p-4">
          <div className="font-medium">Telegram {tg && <span className="text-[13px] text-sys-green">· activo</span>}</div>
          <ol className="list-decimal space-y-1 pl-5 text-[13px] text-ink-3">
            <li>En Telegram habla con <b>@BotFather</b>, escribe /newbot y copia el <b>token</b>.</li>
            <li>Abre tu bot nuevo, pulsa <b>Iniciar</b> y escríbele «hola».</li>
            <li>
              Pega el token y pulsa <b>«Detectar mi chat»</b>: el Id se rellena solo (o búscalo con @userinfobot).
            </li>
          </ol>
          <input name="telegramToken" className="input" placeholder={tg ? `Token guardado (${tg})` : "Token del bot"} />
          <input name="telegramChat" className="input" placeholder={tgChat ? `Chat guardado (${tgChat})` : "Id del chat (o pulsa Detectar)"} />
          <button className="btn-secondary w-full" name="detect" value="1" disabled={pending}>
            Detectar mi chat y enviar prueba
          </button>
          {tg && (
            <label className="flex items-center gap-2 text-[13px] text-ink-3">
              <input type="checkbox" name="clearTelegram" /> Quitar Telegram
            </label>
          )}
        </div>
      </div>
      {state?.ok && <p className="text-[14px] font-medium text-sys-green">{state.ok}</p>}
      {state?.error && <p className="text-[14px] font-medium text-sys-red">{state.error}</p>}
      <div className="flex flex-wrap gap-3">
        <button className="btn-primary" disabled={pending}>Guardar</button>
        <button className="btn-secondary" name="test" value="1" disabled={pending}>
          Guardar y enviar mensaje de prueba
        </button>
      </div>
    </form>
  );
}
