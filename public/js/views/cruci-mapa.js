// TriviGalaxia — UN MAPA · #/crucigramas/mapas/:map : su escena, el camino de veinte niveles y Lumi esperando en el siguiente.
// Datos: GET /api/crosswords/maps/:map. Al volver de una partida, el nivel recién hecho da un bote.
import { h, mount } from '/js/core/dom.js';
import { Button, Skeleton, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { onControl } from '/js/core/control.js';
import { mapArt, mapTitleArt } from '/js/art/crucigramas/atlas.js';
import { applyMapPalette, mapInfo } from '/js/art/crucigramas/mapas.js';
import { cruSfx } from '/js/audio/crucigramas.js';
import { CROSSWORDS, parsePuzzleId } from '/shared/crosswords.js';
import { cruCss, fallo, recienHecho } from './cruci-partida/comun.js';

export default async function view(ctx) {
  await cruCss('mapa');
  const { map } = ctx.params, info = mapInfo(map);
  if (!info) { ctx.navigate('/crucigramas/mapas', { replace: true }); return h('section.view--full'); }
  ctx.setTitle(info.name);
  const barra = h('header.cruc-mapa__barra'), cuerpo = h('div.cruc-mapa__cuerpo', Skeleton({ width: '100%', height: '100%', radius: '0' }));
  const el = h('section.view--full.cruc-mapa', barra, cuerpo);
  applyMapPalette(el, map);
  const volver = () => ctx.navigate('/crucigramas/mapas');
  const flecha = h('button.cruc-mapa__volver', { type: 'button', aria: { label: 'Todos los mapas' }, 'on:click': () => { ctx.sfx.play('back'); volver(); } }, icon('atras', { size: null }));
  mount(barra, flecha, mapTitleArt({ map }));
  ctx.keys({ Escape: volver });
  let pieza = null;

  function pintar({ map: m, levels }) {
    const hecho = parsePuzzleId(recienHecho() ?? ''), abrir = (n) => {
      const l = levels[n - 1];
      if (l.open) { ctx.sfx.play('select'); ctx.navigate(`/crucigramas/jugar/${l.play}`); return; }
      const antes = m.zones[l.zone - 2], faltan = Math.max(1, CROSSWORDS.donePerZone - (antes?.done ?? 0));
      ctx.sfx.play('error'); pieza.pop(n);
      toast(antes?.open ? `${faltan === 1 ? 'Te falta 1 nivel' : `Te faltan ${faltan} niveles`} de «${info.zones[l.zone - 2]}» para abrir esta zona.` : 'Esta zona se abre al avanzar en la anterior.', { type: 'info', id: 'zona-cerrada' });
    };
    pieza = mapArt({ map, levels, zones: m.zones, onOpen: abrir });
    const toca = levels.find((l) => l.n === pieza.current);
    mount(barra, flecha, mapTitleArt({ map, done: m.done, stars: m.stars }),
      toca ? Button({ label: `${toca.started ? 'Seguir' : 'Jugar'} el ${toca.n}`, icon: 'jugar', class: 'cruc-mapa__jugar', attrs: { 'data-autofocus': '' }, onClick: () => abrir(toca.n) }) : null);
    mount(cuerpo, pieza.el);
    colocar(() => {
      if (hecho?.map === map) {
        // primero, el sello en lo que acaba de hacer; luego la vista va al siguiente
        pieza.center(hecho.n); ctx.timeout(() => { pieza.pop(hecho.n); cruSfx.play('sello'); }, 420); ctx.timeout(() => pieza.center(undefined, true), 1250);
      } else pieza.center();
    });
  }
  /** Con la pantalla ya puesta: antes no se sabe cuánto mide y no se puede deslizar hasta el nivel. */
  function colocar(fn) { requestAnimationFrame(() => { if (ctx.signal.aborted) return; if (cuerpo.isConnected && cuerpo.clientWidth) fn(); else colocar(fn); }); }
  async function cargar() {
    try { const r = await ctx.api.get(`/crosswords/maps/${map}`, { signal: ctx.signal }); if (!ctx.signal.aborted) pintar(r); } catch (e) {
      if (e?.name === 'AbortError' || ctx.signal.aborted) return;
      if (e?.code === 'locked' && e.details?.reason === 'map') { toast(e.message, { type: 'info' }); ctx.navigate('/crucigramas/mapas', { replace: true }); return; }
      mount(cuerpo, h('div.cruc-mapa__fallo', fallo(ctx, e, cargar)));
    }
  }
  cargar();
  onControl(ctx, cargar);
  return el;
}
