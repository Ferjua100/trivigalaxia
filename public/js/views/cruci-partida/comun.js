// TriviGalaxia — piezas comunes de las pantallas de crucigramas (cruci-inicio, cruci-mapas, cruci-mapa, cruci-diario y cruci-partida).
//
//   await cruCss('inicio');                    las hojas del arte, las comunes y la suya
//   const data = await inicio(ctx)             GET /api/crosswords, recordado un momento: volver a una pantalla la pinta al instante
//   olvidar()                                  tras terminar uno: lo recordado ya no vale
//   lotText({ letter: 2 })                     «2 Linternas» · playName(play)   «El barrio · Nivel 3»
//   adelantar(ctx, ['jugar', 'mapa'])          con esta pantalla ya puesta, va bajando las siguientes: al tocar solo faltan los datos
//   adelantarMapa('magia')                     ya se sabe qué mapa se va a abrir: baja su dibujo y su gigante a la vez que la pantalla
//   fallo(ctx, error, reintentar)              pantalla de error, o de «descansando» si el profe los ha apagado

import { h, useCss } from '/js/core/dom.js';
import { Button, EmptyState, RestingState } from '/js/ui/index.js';
import { offReason } from '/js/core/control.js';
import { router } from '/js/core/router.js';
import { CRU_MAPS_CSS, mapInfo } from '/js/art/crucigramas/mapas.js';
import { askGiant, askMap } from '/js/art/crucigramas/adelantar.js';
import { CRU_ATLAS_CSS } from '/js/art/crucigramas/atlas.js';
import { CRU_BOARD_CSS } from '/js/art/crucigramas/tablero.js';
import { CRU_DAILY_CSS } from '/js/art/crucigramas/diario.js';
import { helpIconEl } from '/js/art/crucigramas/iconos.js';
import { CROSSWORDS, HELP_IDS, parsePuzzleId } from '/shared/crosswords.js';
import { diaTexto, lotText } from './textos.js';
import * as textos from './textos.js';      // lo nuevo, por aquí: una pestaña abierta con la versión anterior tiene textos.js en memoria (docs/CLIENT.md §4.10 quater)

export const cruCss = (...names) => Promise.all(['/js/art/art.css', CRU_MAPS_CSS, CRU_ATLAS_CSS, CRU_BOARD_CSS, CRU_DAILY_CSS, '/css/views/cruci-comun.css', ...names.map((n) => `/css/views/cruci-${n}.css`)].map(useCss));

/* ───────── ir por delante ───────── */

const LEJOS = { jugar: ['/crucigramas/jugar/x', '/css/cruci-board.css', '/css/views/cruci-partida.css'], mapa: ['/crucigramas/mapas/x', '/css/views/cruci-mapa.css'] };
const adelantadas = new Set();
/**
 * Con una pantalla ya puesta y quieta, baja las que casi seguro vienen después. Cada archivo se pregunta al servidor aunque esté guardado, y unos
 * esperan a otros: sin esto, el primer crucigrama tardaba segundos en salir por una fila de esperas, no por lo que pesa.
 * @param {Array<'jugar'|'mapa'>} que
 * @param {number} [espera] ms desde que se ve la pantalla: que lo suyo (y la ventana del día nuevo) vaya siempre primero
 */
export function adelantar(ctx, que, espera = 500) {
  const ir = () => {
    if (ctx.signal.aborted || globalThis.navigator?.onLine === false) return;
    for (const k of que) { if (adelantadas.has(k)) continue; adelantadas.add(k); const [ruta, ...hojas] = LEJOS[k]; hojas.forEach(useCss); router.preload(ruta).then((bien) => { if (!bien) adelantadas.delete(k); }, () => {}); }
  };
  ctx.timeout(() => (globalThis.requestIdleCallback ? requestIdleCallback(ir, { timeout: 1500 }) : ir()), espera);
}
export function adelantarMapa(map) { askMap(map); askGiant(map); }

/* ───────── datos ───────── */

const FRESCO = 20_000;
let guardado = null;                       // { uid, data, at }
export const olvidar = () => { if (guardado) guardado.at = 0; };
/** Lo último que se sabe del inicio (aunque sea de hace un rato), para pintar sin esperar; null si nada. */
export const inicioGuardado = (ctx) => (guardado && guardado.uid === ctx.session.me?.id ? guardado.data : null);
export async function inicio(ctx, { fresh = false } = {}) {
  const uid = ctx.session.me?.id;
  if (!fresh && guardado?.uid === uid && Date.now() - guardado.at < FRESCO) return guardado.data;
  const data = await ctx.api.get('/crosswords', { signal: ctx.signal });
  guardado = { uid, data, at: Date.now() };
  return data;
}
/** La bolsa de ayudas ha cambiado (compra, partida): se apunta en lo recordado. */
export const apuntarBolsa = (bag) => { if (guardado && bag) guardado.data = { ...guardado.data, bag }; };

/* ───────── textos (los que no tocan la página, en ./textos.js) ───────── */

export * from './textos.js';
/** Fichas pequeñas con lo que trae un lote: icono y cantidad. */
export const lotChips = (lot) => h('span.cruc-lote', { role: 'img', aria: { label: lotText(lot) } }, HELP_IDS.filter((k) => lot?.[k]).map((k) => h('span.cruc-lote__una', helpIconEl(k, { size: null }), h('b', `×${lot[k]}`))));

/** Apodo de quien ha enviado el crucigrama, o null si ya no está. */
export const quienManda = (v) => (v.sent?.from ? v.sent.from.username ?? v.sent.from.name ?? v.sent.from : null);
/** Título y línea pequeña de una jugada, a partir de su PlayView (o de { play, map, n, kind }). */
export function playTitle(v) {
  const info = mapInfo(v.map), where = parsePuzzleId(v.puzzle ?? v.play);
  if (v.kind === 'daily' || where?.kind === 'daily') return { title: 'El de cada día', sub: diaTexto(v.day ?? where.day) };
  if (v.message) return { title: quienManda(v) ? `Un mensaje de ${quienManda(v)}` : 'Un mensaje secreto', sub: v.board?.done || v.message.text ? '¡Descubierto!' : 'Descubre qué te quiere decir' };
  if (v.kind === 'sent') return { title: v.sent?.from ? `De ${v.sent.from.username ?? v.sent.from.name ?? v.sent.from}` : 'De un amigo', sub: info?.name ?? '' };
  if (where?.kind === 'giant') return { title: info && textos.deMapa ? `El gigante ${textos.deMapa(info.name)}` : 'Crucigrama gigante', sub: 'En dos hojas' };
  const n = v.n ?? where?.n;
  if (where?.kind === 'expert') return { title: info?.name ?? 'Crucigrama', sub: `Experto · Nivel ${n}` };
  return { title: info?.name ?? 'Crucigrama', sub: `Nivel ${n}${info ? ` · ${info.zones[Math.ceil(n / CROSSWORDS.perZone) - 1]}` : ''}` };
}
export const playName = (v) => { const t = playTitle(v); return `${t.title} · ${t.sub}`; };

/* ───────── piezas ───────── */

/** Pantalla con el fondo propio de los crucigramas. */
export const pantalla = (cls, ...children) => h('section.view--wide.cruc', { class: cls }, children);

export function fallo(ctx, error, retry) {
  if (offReason(error)) return RestingState(ctx, { title: 'Los crucigramas están descansando', actions: Button({ label: 'Ir al inicio', icon: 'casa', href: '#/inicio', attrs: { 'data-autofocus': '' } }) });
  // como el de modos/comun.js, pero aquí: importarlo de allí bajaba 29 KB del Trivial para no usarlos
  const sinRed = error?.isNetwork, nuestro = error?.status >= 500 || error?.status == null;
  return EmptyState({
    kind: sinRed ? 'conexion' : 'error', size: 180, title: sinRed ? 'No hay conexión' : 'Algo no ha salido bien',
    text: sinRed ? 'Comprueba tu conexión y vuelve a intentarlo.' : nuestro ? 'No es culpa tuya. Vuelve a intentarlo en un momento.' : ctx.api.messageOf?.(error) ?? 'Vuelve a intentarlo en un momento.',
    action: Button({ label: 'Reintentar', icon: 'recargar', onClick: retry, attrs: { 'data-autofocus': '' } }),
  });
}
