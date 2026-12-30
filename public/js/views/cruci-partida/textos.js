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

/* ───────── gigantes y experto (docs/CRUCIGRAMAS.md §13) ───────── */

/** El mapa de una jugada, en el camino en el que se juega: el de un experto se abre en experto. null si no es de un mapa. */
export const rutaMapa = (where) => (['map', 'giant', 'expert'].includes(where?.kind) ? `/crucigramas/mapas/${where.map}${where.kind === 'expert' ? '?nivel=experto' : ''}` : null);
/** El nivel de experto que toca: el que dejó a medias o, si no, el primero sin corona después de `n`, dando la vuelta; null si las tiene todas (o si no está abierto). */
export const siguienteCorona = (levels, n = 0) => { const faltan = [...levels.slice(n), ...levels.slice(0, n)].filter((l) => l.expert && !l.expert.crown); return faltan.find((l) => l.expert.started) ?? faltan[0] ?? null; };
/** ¿Cómo está el gigante de un mapa? 'cerrado' | 'nuevo' (abierto y sin tocar) | 'a-medias' | 'hecho'; null si ese mapa no lo tiene. */
export const estadoGigante = (giant) => (!giant ? null : !giant.open ? 'cerrado' : giant.stars ? 'hecho' : giant.started ? 'a-medias' : 'nuevo');
/** Gigantes abiertos y sin terminar, los que están a medias primero. Los que un profe solo tiene abiertos por serlo no se anuncian hasta que empieza uno. */
export const gigantesPorHacer = (maps) => maps.filter((m) => ['a-medias', 'nuevo'].includes(estadoGigante(m.giant)) && (m.giant.started || !m.giant.byTeacher)).sort((a, b) => b.giant.started - a.giant.started);
export const faltanFilas = (n) => (n === 1 ? 'Te falta 1 fila' : `Te faltan ${n} filas`);
export const faltanCrucigramas = (n) => (n === 1 ? 'te falta 1' : `te faltan ${n}`);
/**
 * Lo que propone el botón del mapa: { que: 'nivel' | 'gigante' | 'corona', play, n, started }, o null si no queda nada. En el camino normal, el
 * nivel que dejó a medias o el siguiente; con los 20 hechos, el gigante si falta; y después, las coronas. Tu guía espera en ese mismo nivel (mapArt).
 */
export function loQueToca({ map, levels }, { experto = false } = {}) {
  const nivel = experto ? null : levels.find((l) => l.open && l.started && !l.stars) ?? siguienteDe(levels), corona = siguienteCorona(levels), estado = estadoGigante(map.giant);
  if (nivel) return { que: 'nivel', play: nivel.play, n: nivel.n, started: nivel.started };
  if (!experto && (estado === 'nuevo' || estado === 'a-medias')) return { que: 'gigante', play: map.giant.play, n: null, started: map.giant.started };
  return corona ? { que: 'corona', play: corona.expert.play, n: corona.n, started: corona.expert.started } : null;
}

/** ¿No ha terminado todavía ninguno, ni de mapa, ni del día, ni de un amigo? (el primero da ayudas y mueve la barra) */
export const primeraVez = (data) => !data.done && data.daily?.status !== 'done' && !data.bar?.at && HELP_IDS.every((k) => !data.bag?.[k]);

/* ───────── textos ───────── */

/** El nombre de un mapa dentro de una frase: «en el barrio», «en la isla pirata» · «al barrio», «a la isla pirata». */
export const enMapa = (name) => `en ${name.replace(/^(El|La) /, (a) => a.toLowerCase())}`;
export const alMapa = (name) => `a ${name}`.replace(/^a El /, 'al ').replace(/^a La /, 'a la ');
/** «del barrio», «de la isla pirata». */
export const deMapa = (name) => `de ${name}`.replace(/^de El /, 'del ').replace(/^de La /, 'de la ');

export const HELP_TEXT = {
  letter: { one: 'Linterna', many: 'Linternas', gen: 'una', does: 'Destapa una letra' },
  column: { one: 'Llave', many: 'Llaves', gen: 'una', does: 'Destapa una letra de la palabra secreta' },
  sweep: { one: 'Escoba', many: 'Escobas', gen: 'una', does: 'Quita del teclado letras que no están' },
  word: { one: 'Susurro', many: 'Susurros', gen: 'un', get does() { return `${guideName()} te dice una palabra`; } },
};
export const helpName = (kind, n = 1) => (n === 1 ? HELP_TEXT[kind].one : HELP_TEXT[kind].many);
const une = new Intl.ListFormat('es', { type: 'conjunction' });
export const lotText = (lot) => une.format(HELP_IDS.filter((k) => lot?.[k]).map((k) => (lot[k] === 1 ? `${HELP_TEXT[k].gen} ${helpName(k)}` : `${lot[k]} ${helpName(k, lot[k])}`)));

/** Lo que falta para el cofre del crucigrama del día (`nextChestIn`), sabiendo si el de hoy ya está hecho. */
export function cofreDiario(faltan, hecho) {
  if (hecho && faltan === CROSSWORDS.dailyStreakEvery) return '¡Cofre conseguido!';
  if (!hecho && faltan === 1) return '¡Hoy toca cofre!';
  return `Te ${faltan === 1 ? 'falta' : 'faltan'} ${faltan} para el cofre`;
}

/** De dónde sale cada ayuda ganada: sola, y dentro de una lista. */
const FUENTES = {
  get welcome() { return [`Regalo de ${guideName()}, para cuando te atasques`, `regalo de ${guideName()}`]; }, bar: ['Por terminar 3'], daily: ['Por hacer el de hoy'], streak: [`Por tus ${CROSSWORDS.dailyStreakEvery} crucigramas del día`], secret: ['Por adivinar la secreta'], zone: ['Por completar la zona'], map: ['Por completar el mapa'],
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
