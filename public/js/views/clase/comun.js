// TriviGalaxia — MODO CLASE (profesor): utilidades comunes del panel, el informe y la pantalla de proyección.

import { h } from '/js/core/dom.js';
import { glyph, ANSWER_SHAPES, PictureThumb } from '/js/ui/index.js';
import { control } from '/js/core/control.js';
import { DIFFICULTIES, DIFFICULTY_IDS } from '/shared/constants.js';

export const DIFF_NAME = { auto: 'Automática', ...Object.fromEntries(DIFFICULTY_IDS.map((d) => [d, DIFFICULTIES[d].name])) };
export const DIFF_GRADES = { auto: 'según el curso de cada alumno', 1: '1.º y 2.º', 2: '3.º y 4.º', 3: '5.º y 6.º', 4: 'retarse: más allá de 6.º, para los que van sobrados' };
/** Opciones de dificultad para un Segmented: Fácil, Media, Difícil, Experto y Auto (al final), sin las apagadas en el Panel del profe. */
export const diffChoices = (DifficultyIcon) => [...control.difficulties(), 'auto'].map((d) => ({ value: d, label: d === 'auto' ? 'Auto' : DIFF_NAME[d], icon: DifficultyIcon(d) }));
export const PACE_NAME = { auto: 'Automático', manual: 'Lo paso yo' };
export const LETTERS = ['A', 'B', 'C', 'D'];
export const shortPack = (name) => String(name ?? '').replace(/^Planeta\s+/i, '');

/**
 * Dirección de unión que se proyecta (sin protocolo ni «#», más fácil de dictar y teclear en el aula) y enlace completo
 * para el QR. El servidor sirve la aplicación en /unirse y /unirse/CÓDIGO, y app.js las pasa a #/unirse/CÓDIGO al arrancar.
 */
export const joinAddress = () => `${location.host}/unirse`;
export const joinLink = (code) => `${location.origin}/unirse/${code}`;

const DATE = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid' });
const TIME = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
/** «20 dic 2026 · 17:06» */
export function fmtDateTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${DATE.format(d).replace('.', '')} · ${TIME.format(d)}`;
}
/** Porcentaje que ya viene del servidor (0-100, con un decimal) → «72 %». */
export const pct = (p) => (p == null ? '–' : `${Math.round(p)} %`);
/** Milisegundos medios del servidor → «6,3 s». */
export const secs = (ms) => (ms == null ? '–' : `${(ms / 1000).toFixed(1).replace('.', ',')} s`);
/** «35 min», «1 h 5 min», «48 s» */
export function duration(ms) {
  const s = Math.round((ms ?? 0) / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export const reportTitle = (r) => (r?.title?.trim() ? r.title.trim() : `Clase ${r?.roomCode ?? ''}`.trim());

/** Forma + color de una opción (0-3) o V/F, para informes y barras. */
export function optionBadge(i, { size } = {}) {
  if (typeof i === 'boolean') return h('span', { class: ['clase-opt', i ? 'clase-opt--true' : 'clase-opt--false', size && `clase-opt--${size}`], aria: { hidden: 'true' } }, glyph(i ? 'check' : 'cross'));
  return h('span', { class: ['clase-opt', `clase-opt--${'abcd'[i] ?? 'a'}`, size && `clase-opt--${size}`], aria: { hidden: 'true' } }, glyph(ANSWER_SHAPES[i] ?? 'circle'));
}
/** Lo mismo y, si las respuestas son dibujos, con el suyo al lado. q: { optionImages } */
export function optionMark(q, i, o) {
  const img = typeof i === 'number' ? q.optionImages?.[i] : null;
  return img ? h('span.optmark', optionBadge(i, o), PictureThumb(img, { size: 'xs', decorative: true })) : optionBadge(i, o);
}
/** Texto de una respuesta: índice → opción; booleano → Verdadero/Falso. */
export const optionText = (q, a) => (a == null ? '' : typeof a === 'boolean' ? (a ? 'Verdadero' : 'Falso') : q.options?.[a] ?? '');

/** Última configuración usada para crear una clase (este navegador). */
const CFG_KEY = 'tg:clase:config:v1';
export function loadLastConfig() { try { return JSON.parse(localStorage.getItem(CFG_KEY) ?? 'null') ?? {}; } catch { return {}; } }
export function saveLastConfig(cfg) { try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch { /* modo privado */ } }

/** Preferencias de proyección: { rank: 'top5' | 'all' | 'hidden', who: boolean, badges: boolean (insignias de rango; por defecto, sí) } */
const VIEW_KEY = 'tg:clase:proyeccion:v1';
export function loadViewPrefs() { try { return { rank: 'top5', ...(JSON.parse(localStorage.getItem(VIEW_KEY) ?? 'null') ?? {}) }; } catch { return { rank: 'top5' }; } }
export function saveViewPrefs(p) { try { localStorage.setItem(VIEW_KEY, JSON.stringify(p)); } catch { /* */ } }
