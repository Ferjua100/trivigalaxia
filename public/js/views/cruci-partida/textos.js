// TriviGalaxia — crucigramas: textos y cuentas de las pantallas, sin nada de página (los prueba tests/unit/crucigramas-pantallas.test.js).
// Las pantallas lo importan desde ./comun.js.

import { CROSSWORDS, HELP_IDS } from '/shared/crosswords.js';
import { guideName } from '/js/art/guias/index.js';

/** Nivel recién terminado, para que dé un bote al volver a su mapa. */
const HECHO = 'tg:cruci:hecho';
export const marcarHecho = (play) => { try { sessionStorage.setItem(HECHO, play); } catch { /* modo privado */ } };
export function recienHecho() { try { const v = sessionStorage.getItem(HECHO); sessionStorage.removeItem(HECHO); return v; } catch { return null; } }

/**
 * El final de una respuesta de la partida. Suele venir en `finished`; si aquella respuesta se perdió por el camino, o se terminó en otra
 * pestaña, lo que llega después es un tablero hecho sin `finished`: entonces vale el guardado (`last`). undefined si aún no está terminado
 * y null si lo está pero no se sabe con qué premio.
 */
export const finalDe = (r) => r.finished ?? (r.board.done ? r.last ?? null : undefined);

/** El primero abierto y sin hacer de un mapa, después de `n` (y si no, desde el principio). */
export const siguienteDe = (levels, n = 0) => [...levels.slice(n), ...levels.slice(0, n)].find((l) => l.open && !l.stars) ?? null;
/** Mapa por el que va: el de lo que dejó a medias o, si no, el primero abierto que le falta por completar. */
export const mapaActual = (data) => (data.resume?.kind === 'map' ? data.resume.map : data.maps.find((m) => m.open && m.done < CROSSWORDS.perMap)?.id ?? data.maps[0]?.id);

/** ¿No ha terminado todavía ninguno, ni de mapa, ni del día, ni de un amigo? (el primero da ayudas y mueve la barra) */
export const primeraVez = (data) => !data.done && data.daily?.status !== 'done' && !data.bar?.at && HELP_IDS.every((k) => !data.bag?.[k]);

/* ───────── textos ───────── */

/** El nombre de un mapa dentro de una frase: «en el barrio», «en la isla pirata» · «al barrio», «a la isla pirata». */
export const enMapa = (name) => `en ${name.replace(/^(El|La) /, (a) => a.toLowerCase())}`;
export const alMapa = (name) => `a ${name}`.replace(/^a El /, 'al ').replace(/^a La /, 'a la ');

export const HELP_TEXT = {
  letter: { one: 'Linterna', many: 'Linternas', gen: 'una', does: 'Destapa una letra' },
  column: { one: 'Llave', many: 'Llaves', gen: 'una', does: 'Destapa una letra de la palabra secreta' },
  sweep: { one: 'Escoba', many: 'Escobas', gen: 'una', does: 'Quita del teclado letras que no están' },
  word: { one: 'Susurro', many: 'Susurros', gen: 'un', get does() { return `${guideName()} te dice una palabra`; } },
};
export const helpName = (kind, n = 1) => (n === 1 ? HELP_TEXT[kind].one : HELP_TEXT[kind].many);
const une = new Intl.ListFormat('es', { type: 'conjunction' });
export const lotText = (lot) => une.format(HELP_IDS.filter((k) => lot?.[k]).map((k) => (lot[k] === 1 ? `${HELP_TEXT[k].gen} ${helpName(k)}` : `${lot[k]} ${helpName(k, lot[k])}`)));

/** De dónde sale cada ayuda ganada: sola, y dentro de una lista. */
const FUENTES = {
  welcome: ['Regalo de Lumi, para cuando te atasques', 'regalo de Lumi'], bar: ['Por terminar 3'], daily: ['Por hacerlo en su día'], streak: ['Por tu racha'], secret: ['Por adivinar la secreta'], zone: ['Por completar la zona'], map: ['Por completar el mapa'],
  sent: ['Por jugar con un amigo'], online: ['Por jugar online'], achievement: ['Por tu logro'], mission: ['Por tu misión'], chest: ['Del cofre'],
};
/** Todas las ayudas ganadas de una vez, juntas: { lot, why } («Por terminar 3 y por tu logro»); null si no hay. */
export function ayudasGanadas(won = []) {
  if (!won.length) return null;
  const lot = {};
  for (const { lot: uno } of won) for (const k of HELP_IDS) if (uno?.[k]) lot[k] = (lot[k] ?? 0) + uno[k];
  const de = [...new Set(won.map((w) => w.source))].filter((s) => FUENTES[s]).map((s) => FUENTES[s]);
  if (de.length < 2) return { lot, why: de[0]?.[0] ?? '¡Para ti!' };
  const lista = une.format(de.map(([sola, dentro]) => dentro ?? sola[0].toLowerCase() + sola.slice(1)));
  return { lot, why: lista[0].toUpperCase() + lista.slice(1) };
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const diaTexto = (day) => { const [, m, d] = day.split('-').map(Number); return `${d} de ${MESES[m - 1]}`; };
