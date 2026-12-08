/**
 * Tira LED de la maquina (controlador TongLai en /dev/ttyS0).
 * La web solo guarda lo que el usuario quiere; la app de la maquina lo traduce a los bytes del controlador.
 */
export type LightMode = { key: string; name: string; group: "Color fijo" | "Efectos"; swatch: string };

export const LIGHT_MODES: LightMode[] = [
  { key: "arcoiris", name: "Arcoíris (respiración)", group: "Efectos", swatch: "conic-gradient(#ff3b30,#ff9500,#ffcc00,#34c759,#0a84ff,#af52de,#ff3b30)" },
  { key: "multicolor", name: "Multicolor (respiración)", group: "Efectos", swatch: "linear-gradient(135deg,#ff2d55,#5e5ce6,#30d158)" },
  { key: "flujo1", name: "Flujo 1", group: "Efectos", swatch: "linear-gradient(90deg,#0a84ff,#64d2ff,#0a84ff)" },
  { key: "flujo2", name: "Flujo 2", group: "Efectos", swatch: "linear-gradient(90deg,#bf5af2,#ff375f,#bf5af2)" },
  { key: "marquesina1a", name: "Marquesina 1A", group: "Efectos", swatch: "repeating-linear-gradient(90deg,#ffd60a 0 6px,#1d1d1f 6px 12px)" },
  { key: "marquesina1b", name: "Marquesina 1B", group: "Efectos", swatch: "repeating-linear-gradient(90deg,#1d1d1f 0 6px,#ffd60a 6px 12px)" },
  { key: "marquesina2a", name: "Marquesina 2A", group: "Efectos", swatch: "repeating-linear-gradient(90deg,#64d2ff 0 6px,#1d1d1f 6px 12px)" },
  { key: "marquesina2b", name: "Marquesina 2B", group: "Efectos", swatch: "repeating-linear-gradient(90deg,#1d1d1f 0 6px,#64d2ff 6px 12px)" },
  { key: "rojo", name: "Rojo", group: "Color fijo", swatch: "#ff3b30" },
  { key: "verde", name: "Verde", group: "Color fijo", swatch: "#34c759" },
  { key: "azul", name: "Azul", group: "Color fijo", swatch: "#0a84ff" },
  { key: "hielo", name: "Azul hielo", group: "Color fijo", swatch: "#9be7ff" },
  { key: "blanco", name: "Blanco", group: "Color fijo", swatch: "#ffffff" },
  { key: "amarillo", name: "Amarillo", group: "Color fijo", swatch: "#ffd60a" },
  { key: "rosa", name: "Rosa", group: "Color fijo", swatch: "#ffb3c7" },
];

export type Lights = {
  on: boolean; // interruptor general
  mode: string;
  brightness: number; // 0-100
  schedule: boolean; // apagado automatico por horario
  offFrom: string; // "02:00"
  offTo: string; // "08:00"
  updatedAt: string;
};

export const DEFAULT_LIGHTS: Lights = {
  on: true,
  mode: "arcoiris",
  brightness: 100,
  schedule: false,
  offFrom: "02:00",
  offTo: "08:00",
  updatedAt: "",
};

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function readLights(raw: unknown): Lights {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const b = Number(r.brightness);
  return {
    on: typeof r.on === "boolean" ? r.on : DEFAULT_LIGHTS.on,
    mode: LIGHT_MODES.some((m) => m.key === r.mode) ? String(r.mode) : DEFAULT_LIGHTS.mode,
    brightness: Number.isFinite(b) ? Math.min(100, Math.max(0, Math.round(b))) : DEFAULT_LIGHTS.brightness,
    schedule: typeof r.schedule === "boolean" ? r.schedule : DEFAULT_LIGHTS.schedule,
    offFrom: HHMM.test(String(r.offFrom)) ? String(r.offFrom) : DEFAULT_LIGHTS.offFrom,
    offTo: HHMM.test(String(r.offTo)) ? String(r.offTo) : DEFAULT_LIGHTS.offTo,
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : "",
  };
}

const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** ¿Deben estar encendidas a esta hora (minutos desde medianoche, hora de Madrid)? Igual que en la app. */
export function lightsOnAt(l: Lights, minuteOfDay: number): boolean {
  if (!l.on) return false;
  if (!l.schedule) return true;
  const from = mins(l.offFrom);
  const to = mins(l.offTo);
  if (from === to) return true;
  const inOff = from < to ? minuteOfDay >= from && minuteOfDay < to : minuteOfDay >= from || minuteOfDay < to;
  return !inOff;
}
