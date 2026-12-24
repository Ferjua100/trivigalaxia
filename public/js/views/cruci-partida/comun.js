// TriviGalaxia — piezas comunes de las pantallas de crucigramas (cruci-inicio, cruci-mapas, cruci-mapa, cruci-diario y cruci-partida).
//
//   await cruCss('inicio');                    las hojas del arte, las comunes y la suya
//   const data = await inicio(ctx)             GET /api/crosswords, recordado un momento: volver a una pantalla la pinta al instante
//   olvidar()                                  tras terminar uno: lo recordado ya no vale
//   lotText({ letter: 2 })                     «2 Linternas» · playName(play)   «El barrio · Nivel 3»
//   fallo(ctx, error, reintentar)              pantalla de error, o de «descansando» si el profe los ha apagado

import { h, useCss } from '/js/core/dom.js';
import { Button, RestingState } from '/js/ui/index.js';
import { offReason } from '/js/core/control.js';
import { errorState } from '/js/views/modos/comun.js';
import { CRU_MAPS_CSS, mapInfo } from '/js/art/crucigramas/mapas.js';
import { CRU_ATLAS_CSS } from '/js/art/crucigramas/atlas.js';
import { CRU_BOARD_CSS } from '/js/art/crucigramas/tablero.js';
import { CRU_DAILY_CSS } from '/js/art/crucigramas/diario.js';
import { helpIconEl } from '/js/art/crucigramas/iconos.js';
import { CROSSWORDS, HELP_IDS, parsePuzzleId } from '/shared/crosswords.js';
import { diaTexto, lotText } from './textos.js';

export const cruCss = (...names) => Promise.all(['/js/art/art.css', CRU_MAPS_CSS, CRU_ATLAS_CSS, CRU_BOARD_CSS, CRU_DAILY_CSS, '/css/views/cruci-comun.css', ...names.map((n) => `/css/views/cruci-${n}.css`)].map(useCss));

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

/** Título y línea pequeña de una jugada, a partir de su PlayView (o de { play, map, n, kind }). */
export function playTitle(v) {
  const info = mapInfo(v.map), where = parsePuzzleId(v.puzzle ?? v.play);
  if (v.kind === 'daily' || where?.kind === 'daily') return { title: 'El de cada día', sub: diaTexto(v.day ?? where.day) };
  if (v.kind === 'sent') return { title: v.sent?.from ? `De ${v.sent.from.username ?? v.sent.from.name ?? v.sent.from}` : 'De un amigo', sub: info?.name ?? '' };
  const n = v.n ?? where?.n;
  return { title: info?.name ?? 'Crucigrama', sub: `Nivel ${n}${info ? ` · ${info.zones[Math.ceil(n / CROSSWORDS.perZone) - 1]}` : ''}` };
}
export const playName = (v) => { const t = playTitle(v); return `${t.title} · ${t.sub}`; };

/* ───────── piezas ───────── */

/** Pantalla con el fondo propio de los crucigramas. */
export const pantalla = (cls, ...children) => h('section.view--wide.cruc', { class: cls }, children);

export function fallo(ctx, error, retry) {
  if (offReason(error)) return RestingState(ctx, { title: 'Los crucigramas están descansando', actions: Button({ label: 'Ir al inicio', icon: 'casa', href: '#/inicio', attrs: { 'data-autofocus': '' } }) });
  return errorState(ctx, error, retry);
}
