// Claves de tiempo para rotaciones (diaria/semanal). Se puede inyectar "now" para pruebas.
let nowFn = () => new Date();
export const setNow = (fn) => { nowFn = fn; };
export const now = () => nowFn();
const pad = (n) => String(n).padStart(2, '0');
export function dayKey(d = now()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function weekKey(d = now()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${pad(Math.ceil(((t - y0) / 86400000 + 1) / 7))}`;
}
export function msUntilNextDay(d = now()) { const n = new Date(d); n.setHours(24, 0, 0, 0); return n - d; }
export function formatDuration(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min ${s % 60} s`;
}

/** Días/horas restantes hasta una fecha ISO, en texto («Quedan 39 días»). Lo usan el inicio y la tienda. */
export function timeLeftText(endIso, now = Date.now()) {
  const end = Date.parse(endIso);
  if (!Number.isFinite(end)) return '';
  const ms = end - now;
  if (ms <= 0) return '¡Termina hoy!';
  const days = Math.floor(ms / 86400000);
  if (days >= 2) return `Quedan ${days} días`;
  if (days === 1) return 'Queda 1 día';
  const hrs = Math.max(1, Math.floor(ms / 3600000));
  return hrs === 1 ? 'Queda 1 hora' : `Quedan ${hrs} horas`;
}
