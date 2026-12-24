// TriviGalaxia — crucigramas: textos y cuentas de las pantallas, sin nada de página (los prueba tests/unit/crucigramas-pantallas.test.js).
// Las pantallas lo importan desde ./comun.js.

import { CROSSWORDS, HELP_IDS } from '/shared/crosswords.js';

/** Nivel recién terminado, para que dé un bote al volver a su mapa. */
const HECHO = 'tg:cruci:hecho';
export const marcarHecho = (play) => { try { sessionStorage.setItem(HECHO, play); } catch { /* modo privado */ } };
export function recienHecho() { try { const v = sessionStorage.getItem(HECHO); sessionStorage.removeItem(HECHO); return v; } catch { return null; } }

/** El primero abierto y sin hacer de un mapa, después de `n` (y si no, desde el principio). */
export const siguienteDe = (levels, n = 0) => [...levels.slice(n), ...levels.slice(0, n)].find((l) => l.open && !l.stars) ?? null;
/** Mapa por el que va: el de lo que dejó a medias o, si no, el primero abierto que le falta por completar. */
export const mapaActual = (data) => (data.resume?.kind === 'map' ? data.resume.map : data.maps.find((m) => m.open && m.done < CROSSWORDS.perMap)?.id ?? data.maps[0]?.id);

/* ───────── textos ───────── */

export const HELP_TEXT = {
  letter: { one: 'Linterna', many: 'Linternas', gen: 'una', does: 'Destapa una letra' },
  column: { one: 'Llave', many: 'Llaves', gen: 'una', does: 'Destapa una letra de la palabra secreta' },
  sweep: { one: 'Escoba', many: 'Escobas', gen: 'una', does: 'Quita del teclado letras que no están' },
  word: { one: 'Susurro', many: 'Susurros', gen: 'un', does: 'Lumi te dice una palabra' },
};
export const helpName = (kind, n = 1) => (n === 1 ? HELP_TEXT[kind].one : HELP_TEXT[kind].many);
const une = new Intl.ListFormat('es', { type: 'conjunction' });
export const lotText = (lot) => une.format(HELP_IDS.filter((k) => lot?.[k]).map((k) => (lot[k] === 1 ? `${HELP_TEXT[k].gen} ${helpName(k)}` : `${lot[k]} ${helpName(k, lot[k])}`)));

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const diaTexto = (day) => { const [, m, d] = day.split('-').map(Number); return `${d} de ${MESES[m - 1]}`; };
