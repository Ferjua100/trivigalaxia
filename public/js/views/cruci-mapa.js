// TriviGalaxia — UN MAPA · #/crucigramas/mapas/:map : su escena, el camino de veinte niveles y Lumi esperando en el siguiente.
// Datos: GET /api/crosswords/maps/:map. Al volver de una partida, el nivel recién hecho da un bote.
//
// Al final del camino está su gigante, y arriba se cambia entre Normal y Experto (docs/CRUCIGRAMAS.md §13.9). En experto la dirección lleva
// `?nivel=experto`: así, al volver de una partida se vuelve a este mismo sitio. Lo que un mapa todavía no tiene (`null`) no se enseña.
import { h, mount } from '/js/core/dom.js';
import { Button, Skeleton, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { onControl } from '/js/core/control.js';
import { mapArt, mapTitleArt } from '/js/art/crucigramas/atlas.js';
import { applyMapPalette, mapInfo } from '/js/art/crucigramas/mapas.js';
import { cruSfx } from '/js/audio/crucigramas.js';
import { CROSSWORDS, parsePuzzleId } from '/shared/crosswords.js';
import { adelantar, adelantarMapa, cruCss, fallo, faltanCrucigramas, loQueToca, recienHecho } from './cruci-partida/comun.js';
import { crownPic, expertLook, firstTime, goToGiant, openExtra, useExtraCss } from './cruci-partida/especiales.js';

export default async function view(ctx) {
  const { map } = ctx.params, info = mapInfo(map), pedir = () => ctx.api.get(`/crosswords/maps/${map}`, { signal: ctx.signal });
  // todo a la vez: hojas de estilo, datos, dibujo y gigante. Uno detrás de otro eran siete esperas, y el gigante era la última
  let primera = null;
  if (info) { adelantarMapa(map); primera = pedir(); primera.catch(() => { /* lo cuenta cargar() */ }); }
  await Promise.all([cruCss('mapa'), useExtraCss()]);
  if (!info) { ctx.navigate('/crucigramas/mapas', { replace: true }); return h('section.view--full'); }
  ctx.setTitle(info.name);
  const barra = h('header.cruc-mapa__barra'), cuerpo = h('div.cruc-mapa__cuerpo', Skeleton({ width: '100%', height: '100%', radius: '0' }));
  const el = h('section.view--full.cruc-mapa', barra, cuerpo);
  let experto = ctx.query.nivel === 'experto', datos = null, pieza = null;
  const vestir = () => { el.classList.remove('es-experto'); if (experto) expertLook(el, map); else applyMapPalette(el, map); };
  vestir();
  const volver = () => ctx.navigate('/crucigramas/mapas'), jugar = (play) => { ctx.sfx.play('select'); ctx.navigate(`/crucigramas/jugar/${play}`); };
  const flecha = h('button.cruc-mapa__volver', { type: 'button', aria: { label: 'Todos los mapas' }, 'on:click': () => { ctx.sfx.play('back'); volver(); } }, icon('atras', { size: null }));
  mount(barra, flecha, mapTitleArt({ map }));
  ctx.keys({ Escape: volver });

  /* ───────── el gigante ───────── */
  const gigante = ({ giant }) => giant && { ...giant, onOpen: () => { if (giant.open) { goToGiant(ctx, { map, giant, go: () => jugar(giant.play) }); return; } ctx.sfx.play('pop'); openExtra(ctx, { que: 'gigante', map, info: giant }); } };

  /* ───────── Normal · Experto ───────── */
  function niveles({ expert }) {
    if (!expert) return null;
    const uno = (que, texto, dibujo) => h('button.cruc-niveles__uno', { type: 'button', class: { 'es-este': (que === 'experto') === experto, 'es-cerrado': que === 'experto' && !expert.open }, dataset: { focusKey: `nivel-${que}` },
      aria: { pressed: String((que === 'experto') === experto), label: que === 'experto' && !expert.open ? `Experto, cerrado: ${faltanCrucigramas(expert.missing)}` : texto },
      'on:click': () => {
        if (que === 'experto' && !expert.open) { ctx.sfx.play('pop'); openExtra(ctx, { que, map, info: expert }); return; }
        if ((que === 'experto') === experto) return;
        cruSfx.play('pagina'); cambiar(que === 'experto');
      } }, dibujo, h('span', texto));
    return h('div.cruc-niveles', { role: 'group', aria: { label: 'Nivel del mapa' } }, uno('normal', 'Normal'), uno('experto', 'Experto', h('span.cruc-niveles__dibujo', { aria: { hidden: 'true' } }, expert.open ? crownPic(true) : icon('candado', { size: null }))));
  }
  /** La dirección cambia sin cargar otra pantalla: volver de una partida, o recargar, deja en el mismo nivel. */
  const direccion = (a) => history.replaceState(history.state, '', `#/crucigramas/mapas/${map}${a ? '?nivel=experto' : ''}`);
  function cambiar(a) {
    experto = a; direccion(a);
    pintar(datos);
    barra.querySelector('.cruc-niveles .es-este')?.focus({ preventScroll: true });
    if (a && !datos.map.expert.crowns && firstTime(ctx, 'experto')) openExtra(ctx, { que: 'experto', map, info: datos.map.expert });
  }

  function pintar(todo) {
    const { map: m, levels } = datos = todo;
    if (experto && !m.expert?.open) experto = false;      // una dirección guardada, o un mapa al que le han quitado el experto
    vestir();
    const hecho = parsePuzzleId(recienHecho() ?? ''), suyo = hecho?.map === map ? hecho : null, abrir = (n) => {
      const l = levels[n - 1];
      if (experto) { jugar(l.expert.play); return; }
      if (l.open) { jugar(l.play); return; }
      const antes = m.zones[l.zone - 2], faltan = Math.max(1, CROSSWORDS.donePerZone - (antes?.done ?? 0));
      ctx.sfx.play('error'); pieza.pop(n);
      toast(antes?.open ? `${faltan === 1 ? 'Te falta 1 nivel' : `Te faltan ${faltan} niveles`} de «${info.zones[l.zone - 2]}» para abrir esta zona.` : 'Esta zona se abre al avanzar en la anterior.', { type: 'info', id: 'zona-cerrada' });
    };
    const grande = experto ? null : gigante(m);
    pieza = mapArt({ map, levels, zones: m.zones, onOpen: abrir, giant: grande, crown: experto ? crownPic : null });
    if (grande) pieza.giant.el.dataset.focusKey = 'gigante';
    const toca = loQueToca(todo, { experto });
    // [entero, y más corto para el móvil tumbado]. Las coronas, desde el camino normal, se van a ganar al mapa de noche: allí se explica y se elige
    const aCoronas = toca?.que === 'corona' && !experto, texto = toca && (toca.que === 'gigante' ? [toca.started ? 'Volver al gigante' : 'Jugar el gigante', 'Gigante'] : aCoronas ? ['Ganar coronas', 'Coronas'] : [`${toca.started ? 'Seguir' : 'Jugar'} el ${toca.n}`]);
    const pulsar = () => { if (aCoronas) { cruSfx.play('pagina'); cambiar(true); } else if (toca.que === 'gigante') goToGiant(ctx, { map, giant: m.giant, go: () => ctx.navigate(`/crucigramas/jugar/${toca.play}`) }); else ctx.navigate(`/crucigramas/jugar/${toca.play}`); };
    mount(barra, flecha, mapTitleArt({ map, done: m.done, stars: m.stars, crowns: experto ? m.expert.crowns : null }), niveles(m),
      toca ? Button({ label: texto[1] ? h('span', h('span.cruc-mapa__largo', texto[0]), h('span.cruc-mapa__corto', texto[1])) : texto[0], ariaLabel: texto[0], icon: aCoronas ? 'corona' : 'jugar', class: 'cruc-mapa__jugar', attrs: { 'data-autofocus': '' }, onClick: pulsar }) : null);
    barra.classList.toggle('con-niveles', !!m.expert);
    mount(cuerpo, pieza.el);
    colocar(() => {
      // con el camino hecho, lo que queda por ver es el gigante
      const alSiguiente = (suave) => (grande && toca?.que === 'gigante' ? pieza.toGiant(suave) : pieza.center(undefined, suave));
      if (suyo?.kind === 'giant' && grande) { pieza.toGiant(); ctx.timeout(() => { pieza.giant.pop(); cruSfx.play('sello'); }, 420); } else if (suyo && (suyo.kind === 'expert') === experto && suyo.n) {
        // primero, el sello en lo que acaba de hacer; luego la vista va al siguiente
        pieza.center(suyo.n); ctx.timeout(() => { pieza.pop(suyo.n); cruSfx.play('sello'); }, 420); ctx.timeout(() => alSiguiente(true), 1250);
      } else alSiguiente(false);
    });
  }
  /** Con la pantalla ya puesta: antes no se sabe cuánto mide y no se puede deslizar hasta el nivel. */
  function colocar(fn) { requestAnimationFrame(() => { if (ctx.signal.aborted) return; if (cuerpo.isConnected && cuerpo.clientWidth) fn(); else colocar(fn); }); }
  async function cargar() {
    const pedido = primera ?? pedir(); primera = null;
    try { const r = await pedido; if (!ctx.signal.aborted) { pintar(r); adelantar(ctx, ['jugar']); } } catch (e) {
      if (e?.name === 'AbortError' || ctx.signal.aborted) return;
      if (e?.code === 'locked' && e.details?.reason === 'map') { toast(e.message, { type: 'info' }); ctx.navigate('/crucigramas/mapas', { replace: true }); return; }
      mount(cuerpo, h('div.cruc-mapa__fallo', fallo(ctx, e, cargar)));
    }
  }
  cargar();
  onControl(ctx, cargar);
  return el;
}
