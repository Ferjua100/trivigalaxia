// TriviGalaxia — LOS MAPAS · #/crucigramas/mapas : el álbum de sellos de Lumi. Datos: GET /api/crosswords.
import { h, mount, fx, fmtNumber } from '/js/core/dom.js';
import { Skeleton, iconNode, toast } from '/js/ui/index.js';
import { onControl } from '/js/core/control.js';
import { albumArt } from '/js/art/crucigramas/atlas.js';
import { mapInfo } from '/js/art/crucigramas/mapas.js';
import { cruSfx } from '/js/audio/crucigramas.js';
import { CROSSWORDS } from '/shared/crosswords.js';
import { crownPic, giantPic, sheetsPic, useExtraCss } from './cruci-partida/especiales.js';
import { adelantar, adelantarMapa, cruCss, estadoGigante, fallo, inicio, inicioGuardado, mapaActual, pantalla } from './cruci-partida/comun.js';

export default async function view(ctx) {
  await Promise.all([cruCss('mapas'), useExtraCss()]);
  const el = pantalla('cruc-atlas');
  let datos = inicioGuardado(ctx), pintado = null;

  function abrir(id) {
    const m = datos.maps.find((x) => x.id === id);
    if (m.open) { adelantarMapa(id); cruSfx.play('pagina'); ctx.navigate(`/crucigramas/mapas/${id}`); return; }
    ctx.sfx.play('error');
    toast(`${m.missing === 1 ? 'Te falta 1 crucigrama' : `Te faltan ${m.missing} crucigramas`} para abrir «${mapInfo(id).name}». Valen de cualquier mapa.`, { type: 'info', id: 'mapa-cerrado' });
  }
  /** Lo de más de un mapa completo: su gigante (terminado, o esperando) y las coronas que lleva. Con las veinte, el sello es de oro. */
  function extra({ id, giant, expert }) {
    const coronas = expert?.crowns ?? 0, estado = estadoGigante(giant), espera = estado === 'nuevo' || estado === 'a-medias', gold = coronas >= CROSSWORDS.perMap;
    const dicho = [giant?.stars ? `Gigante hecho, ${giant.stars} de 3 estrellas` : espera ? (estado === 'nuevo' ? 'Gigante abierto' : 'Gigante a medias') : null, coronas ? `${coronas} ${coronas === 1 ? 'corona' : 'coronas'}` : null].filter(Boolean);
    return dicho.length ? { gold, label: dicho.join(', '), nodes: h('span.cruc-sello-extra', giant?.stars ? h('span.es-gigante', sheetsPic(id, true)) : espera ? h('span.es-gigante.es-espera', giantPic(id, estado)) : null, coronas ? h('span', crownPic(true), String(coronas)) : null) } : null;
  }
  function pintar() {
    const total = datos.maps.length * CROSSWORDS.perMap;
    mount(el,
      h('header.cruc-cabeza', h('div', h('h1', 'Mapas'), h('p', 'Completa los sellos del álbum de Lumi')),
        h('div.cruc-cabeza__cifras', h('span.cru-chapa', { role: 'img', aria: { label: `${datos.done} de ${total} crucigramas hechos` } }, iconNode('check'), `${fmtNumber(datos.done)}/${total}`), h('span.cru-chapa', { role: 'img', aria: { label: `${datos.stars} estrellas` } }, iconNode('star'), `${fmtNumber(datos.stars)}/${fmtNumber(total * 3)}`))),
      albumArt(datos.maps, { current: mapaActual(datos), onOpen: abrir, extra }));
    if (!pintado) { fx.stagger([...el.querySelectorAll('.cru-atlas__hueco, .cru-porabrir > li')], { step: 35 }); adelantar(ctx, ['mapa', 'jugar']); }
    pintado = JSON.stringify(datos.maps);
  }
  async function cargar() {
    try { const d = await inicio(ctx, { fresh: true }); datos = d; if (!ctx.signal.aborted && pintado !== JSON.stringify(d.maps)) pintar(); } catch (e) {
      if (e?.name !== 'AbortError' && !ctx.signal.aborted && !pintado) mount(el, fallo(ctx, e, () => { mount(el, hueso()); cargar(); }));
    }
  }
  const hueso = () => h('div.cruc-cargando', { aria: { busy: 'true' } }, Skeleton({ width: '14rem', height: '2.6rem' }), Skeleton({ width: '100%', height: '60vh', radius: '1.6rem' }));
  if (datos) pintar(); else mount(el, hueso());
  cargar();
  onControl(ctx, cargar);
  return el;
}
