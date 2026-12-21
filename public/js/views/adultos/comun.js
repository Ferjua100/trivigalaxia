// TriviGalaxia — piezas comunes de las secciones de la zona de adultos.
//
//   SecHead({ icon, title, text })                 cabecera de sección (h2 + explicación)
//   const nota = SaveNote();  nota.saving(); nota.ok('Guardado'); nota.error('No se ha guardado')   línea de estado con aria-live
//   failBox(ctx, e, retry)                          error amable con «Reintentar»
//   loadingBox(rows)                                esqueleto de carga
//   Facts([{ icon, title, text }])                  lista de datos con icono (explicaciones)
//   gameDayOf(iso)                                  día de juego (Madrid) de una fecha ISO
//   fmtDate(iso, { time })                          «20 de diciembre de 2026» / «20 dic, 17:30»
//   downloadJson(nombre, datos)                     descarga un archivo .json generado aquí
//   pinResetPending(user, at) · markPinResetSeen(user, at) · fmtWhen(iso)   aviso de «PIN cambiado con el código»

import { h, fx } from '/js/core/dom.js';
import { Button, EmptyState, Panel, Skeleton, SkeletonRows } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';

export function SecHead(o = {}) {
  return h('header.adultos-sec__head',
    o.icon ? h('span.adultos-sec__icon', icon(o.icon, { size: 34 })) : null,
    h('div.adultos-sec__titles', h('h2.adultos-sec__title', { tabindex: '-1' }, o.title), o.text ? h('p.adultos-sec__text', o.text) : null),
    o.action ? h('div.adultos-sec__action', o.action) : null);
}

export function SaveNote(initial = '') {
  const el = h('p.adultos-save', { role: 'status', aria: { live: 'polite' } }, initial || null);
  const set = (state, msg, ico) => {
    el.className = `adultos-save is-${state}`;
    el.replaceChildren(...(ico ? [icon(ico, { size: 20 })] : []), h('span', msg));
    if (state === 'ok' || state === 'error') fx.popIn(el, { duration: 300 });
  };
  el.saving = (msg = 'Guardando…') => set('saving', msg, 'reloj');
  el.ok = (msg = 'Guardado') => set('ok', msg, 'check');
  el.error = (msg = 'No se ha podido guardar. Inténtalo de nuevo.') => set('error', msg, 'info');
  el.info = (msg) => set('info', msg, 'info');
  el.clear = () => { el.className = 'adultos-save'; el.replaceChildren(); };
  return el;
}

export function failBox(ctx, e, retry, o = {}) {
  const net = e?.isNetwork;
  return EmptyState({
    kind: net ? 'conexion' : 'error', size: o.size ?? 170, class: 'adultos-fail',
    title: o.title ?? (net ? 'Sin conexión' : 'No hemos podido cargar esto'),
    text: net ? 'Comprueba la conexión a internet y vuelve a intentarlo.' : ctx.api.messageOf(e),
    action: retry ? Button({ label: 'Reintentar', icon: 'recargar', onClick: retry }) : null,
  });
}

export function loadingBox(rows = 3, o = {}) {
  return h('div.adultos-loading', { role: 'status', aria: { busy: 'true', label: o.label ?? 'Cargando' } },
    o.tiles ? h('div.adultos-tiles', Array.from({ length: o.tiles }, () => Skeleton({ variant: 'card', height: '5.2rem' }))) : null,
    Panel({ pad: 'md' }, SkeletonRows({ rows })));
}

export function Facts(items = [], o = {}) {
  return h('ul', { class: ['adultos-facts', o.class] }, items.filter(Boolean).map((it) => h('li.adultos-facts__item',
    h('span.adultos-facts__icon', typeof it.icon === 'string' ? icon(it.icon, { size: 30 }) : it.icon),
    h('div.adultos-facts__text', it.title ? h('b.adultos-facts__title', it.title) : null, it.text ? h('span', it.text) : null, it.extra ?? null))));
}

const MADRID_DAY = (() => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }); } catch { return null; } })();
export function gameDayOf(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return MADRID_DAY ? MADRID_DAY.format(d) : d.toISOString().slice(0, 10);
}

export function fmtDate(iso, o = {}) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return o.time
    ? d.toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function downloadJson(filename, data) {
  const text = JSON.stringify(data, null, 2);
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }));
  const a = h('a', { href: url, download: filename, hidden: true });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return text.length;
}

export const gradeName = (g) => (Number(g) >= 1 && Number(g) <= 6 ? `${g}.º de primaria` : 'Curso sin indicar');

/** «21 de diciembre de 2026, a las 10:32». */
export function fmtWhen(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${fmtDate(iso)}, a las ${d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
}

// Aviso «el PIN se cambió con el código de recuperación» (GET /adults/status → pinResetAt, docs/API.md §17.1).
// Como el niño vio ese código al registrarse, se avisa en la entrada hasta que, en este navegador, se crea un código
// de recuperación nuevo después de ese cambio (entonces el anterior ya no vale y el aviso deja de tener sentido).
const RESET_SEEN_KEY = 'tg.adultos.pinResetVisto';
const resetKey = (user) => `${RESET_SEEN_KEY}:${String(user ?? '').toLocaleLowerCase('es')}`;
export function pinResetPending(user, at) {
  if (!at) return false;
  try { return localStorage.getItem(resetKey(user)) !== at; } catch { return true; }
}
export function markPinResetSeen(user, at) {
  if (!at) return;
  try { localStorage.setItem(resetKey(user), at); } catch { /* almacenamiento no disponible */ }
}
