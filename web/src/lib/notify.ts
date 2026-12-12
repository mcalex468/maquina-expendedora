import { one, query } from "@/lib/db";

/**
 * Avisos al movil del responsable cuando hay una incidencia.
 * - Telegram: un bot propio (token de @BotFather) y el chat al que escribe.
 * - WhatsApp: CallMeBot (gratis; el numero tiene que dar de alta su clave en callmebot.com).
 * Los secretos se guardan en app_settings y nunca se devuelven enteros al navegador.
 */
export type NotifySettings = {
  telegramToken: string;
  telegramChat: string;
  waPhone: string;
  waKey: string;
};

const EMPTY: NotifySettings = { telegramToken: "", telegramChat: "", waPhone: "", waKey: "" };

export async function getNotify(): Promise<NotifySettings> {
  const row = await one<{ value: string }>("SELECT value FROM app_settings WHERE key = 'notify'");
  try {
    const v = row ? JSON.parse(row.value) : {};
    return {
      telegramToken: String(v.telegramToken ?? ""),
      telegramChat: String(v.telegramChat ?? ""),
      waPhone: String(v.waPhone ?? ""),
      waKey: String(v.waKey ?? ""),
    };
  } catch {
    return EMPTY;
  }
}

export async function setNotify(n: NotifySettings) {
  await query(
    "INSERT INTO app_settings (key, value) VALUES ('notify', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
    [JSON.stringify(n)]
  );
}

/** Para mostrar en pantalla sin ensenar el secreto entero. */
export function mask(s: string) {
  if (!s) return "";
  return s.length <= 6 ? "••••" : `${s.slice(0, 3)}••••${s.slice(-3)}`;
}

async function withTimeout(url: string, init?: RequestInit) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(url, { ...init, signal: ctl.signal, cache: "no-store" });
    return r.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

/** Envia el texto por los canales configurados. Devuelve que canales funcionaron. Nunca lanza error. */
export async function sendAlert(text: string): Promise<{ telegram: boolean | null; whatsapp: boolean | null }> {
  const n = await getNotify().catch(() => EMPTY);
  const msg = text.slice(0, 1500);
  const tasks: [Promise<boolean> | null, Promise<boolean> | null] = [null, null];
  if (n.telegramToken && n.telegramChat) {
    tasks[0] = withTimeout(`https://api.telegram.org/bot${encodeURIComponent(n.telegramToken)}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: n.telegramChat, text: msg, disable_web_page_preview: true }),
    });
  }
  if (n.waPhone && n.waKey) {
    const phone = n.waPhone.replace(/[^\d+]/g, "");
    tasks[1] = withTimeout(
      `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(msg)}&apikey=${encodeURIComponent(n.waKey)}`
    );
  }
  const [tg, wa] = await Promise.all([tasks[0] ?? Promise.resolve(null), tasks[1] ?? Promise.resolve(null)]);
  return { telegram: tg, whatsapp: wa };
}
