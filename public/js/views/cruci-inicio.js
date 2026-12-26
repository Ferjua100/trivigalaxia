// TriviGalaxia — INICIO DE CRUCIGRAMAS · #/crucigramas
//
// Lo primero, seguir jugando: lo que quedó a medias o el nivel que toca, con un solo botón. Después, el de cada día con su racha,
// las ayudas que se van ganando y, a un toque, mapas, amigos y online.
// Datos: GET /api/crosswords (recordado: al volver se pinta al instante y se pone al día por detrás) y los niveles del mapa que toca.
//
//   .cruc-inicio
//     .cruc-hero       escena del mapa · nivel que toca · «¡Seguir!»
//     .cruc-aviso-gig  el gigante que se acaba de abrir (o a medias), mientras no sea lo que ya propone el hero (docs/CRUCIGRAMAS.md §13.9)
//     .cruc-dia        el de hoy, con la racha
//     .cruc-bolsa      ayudas guardadas y barra de «cada 3»
//     .cruc-puertas    amigos · online
//     .cruc-tira       los mapas, deslizando

import { h, mount, fx } from '/js/core/dom.js';
import { Button, Skeleton, iconNode } from '/js/ui/index.js';
import { onControl } from '/js/core/control.js';
import { applyMapPalette, mapInfo, mapSceneEl } from '/js/art/crucigramas/mapas.js';
import { putStamp } from '/js/art/crucigramas/estampa.js';
import { helpBarArt } from '/js/art/crucigramas/tablero.js';
import { helpIconEl, mapIconEl } from '/js/art/crucigramas/iconos.js';
import { guideMapEl } from '/js/art/guias/gorros.js';
import { GuideSwitch } from '/js/ui/guides.js';
import { line } from '/js/art/guias/frases/index.js';
import { monthArtEl } from '/js/art/crucigramas/diario.js';
import { CROSSWORDS, HELP_IDS } from '/shared/crosswords.js';
import { adelantar, adelantarMapa, cruCss, deMapa, diaTexto, estadoGigante, fallo, gigantesPorHacer, helpName, inicio, inicioGuardado, mapaActual, pantalla, siguienteDe } from './cruci-partida/comun.js';
import { openHelps } from './cruci-partida/ayudas.js';
import { crownPic, expertLook, framePic, giantPic, goToGiant, useExtraCss } from './cruci-partida/especiales.js';
import { CommonPrizes } from './inicio/premios.js';
import * as hw from './inicio/deberes.js';      // con «* as»: una pestaña de la versión publicada tiene este módulo sin `homeworkCss`

export default async function view(ctx) {
  await Promise.all([cruCss('inicio'), useExtraCss(), hw.homeworkCss?.()]);
  const el = pantalla('cruc-inicio');
  const premios = CommonPrizes(ctx);       // premio diario, misiones, cofres y logros: son de la cuenta, no de un juego
  const deberes = hw.HomeworkStrip(ctx);       // sus deberes, si está en una clase
  let datos = inicioGuardado(ctx), toca = null, pintado = false;

  /** Con todo lo normal hecho: el primer gigante que falte y, si no, un mapa en el que queden coronas. */
  function voluntario() {
    const [g] = gigantesPorHacer(datos.maps), m = g ?? datos.maps.find((x) => x.expert?.open && x.expert.crowns < CROSSWORDS.perMap);
    return m ? { map: m.id, gigante: g ? g.giant : null } : null;
  }

  const jugar = (play) => ctx.navigate(`/crucigramas/jugar/${play}`);
  const verMapa = (map, nivel = '') => { adelantarMapa(map); ctx.navigate(`/crucigramas/mapas/${map}${nivel}`); };

  /* ───────── seguir jugando ───────── */
  function hero() {
    const d = datos, nuevo = d.done === 0 && !d.resume, extra = d.resume || toca ? null : voluntario(), map = d.resume?.map ?? toca?.map ?? extra?.map ?? mapaActual(d), info = mapInfo(map);
    const suyo = d.maps.find((m) => m.id === map), aMedias = d.resume;
    let titulo, texto, boton, sigue;
    if (aMedias) {
      const { rowsDone, rows, kind, n } = aMedias;
      titulo = kind === 'daily' ? 'El de cada día' : kind === 'sent' ? (aMedias.message ? 'Un mensaje secreto para ti' : 'El que te ha enviado un amigo') : kind === 'giant' ? `El gigante ${deMapa(info.name)}` : info.name;
      texto = `${kind === 'map' ? `Nivel ${n} · ` : kind === 'expert' ? `Experto · Nivel ${n} · ` : ''}${rowsDone} de ${rows} filas hechas`;
      boton = '¡Seguir!'; sigue = () => jugar(aMedias.play);
    } else if (toca) {
      titulo = info.name; texto = nuevo ? 'Escribe las palabras y descubre la que se esconde en la columna dorada' : `Nivel ${toca.n} · ${info.zones[toca.zone - 1]}`;
      boton = nuevo ? '¡Empezar!' : '¡Jugar!'; sigue = () => jugar(toca.play);
    } else if (extra?.gigante) {
      titulo = `El gigante ${deMapa(info.name)}`; texto = extra.gigante.started ? 'Es enorme: va en dos hojas' : 'Es enorme, y ganas un marco para tu avatar'; boton = extra.gigante.started ? '¡Seguir!' : '¡Jugar!'; sigue = () => goToGiant(ctx, { map, giant: extra.gigante, go: () => jugar(extra.gigante.play) });
    } else if (extra) {
      titulo = info.name; texto = `Nivel experto · ${suyo.expert.crowns} de ${CROSSWORDS.perMap} coronas`; boton = 'Ver el mapa'; sigue = () => verMapa(map, '?nivel=experto');
    } else { titulo = info.name; texto = `${suyo?.done ?? 0} de ${CROSSWORDS.perMap} hechos`; boton = 'Ver el mapa'; sigue = () => verMapa(map); }
    const escena = h('div.cruc-hero__escena', { aria: { hidden: 'true' } });
    mapSceneEl(map, { animated: false }).then((s) => escena.append(s)).catch(() => {});
    const node = h('section.cruc-hero', { aria: { label: 'Seguir jugando' } }, escena,
      h('div.cruc-hero__lumi', { aria: { hidden: 'true' } }, guideMapEl(map, { size: null, mood: 'wave', animated: true })), GuideSwitch({ class: 'cruc-hero__cambiar' }),
      h('div.cruc-hero__cuerpo',
        h('p.cruc-hero__antes', nuevo ? line('hello', '¡Hola! Soy Lumi. ¿Jugamos?') : aMedias ? 'Lo dejaste a medias' : 'Te toca'),
        h('h1.cruc-hero__titulo', mapIconEl(map, { size: null }), titulo), h('p.cruc-hero__texto', texto),
        !nuevo && suyo && !extra && (!aMedias || aMedias.kind === 'map') ? h('div.cruc-hero__avance', { role: 'img', aria: { label: `${suyo.done} de ${CROSSWORDS.perMap} de este mapa` } }, h('i', { style: { '--v': suyo.done / CROSSWORDS.perMap } }), h('b', `${suyo.done}/${CROSSWORDS.perMap}`)) : null,
        h('div.cruc-hero__botones', Button({ label: boton, size: 'lg', class: 'cruc-hero__jugar', attrs: { 'data-autofocus': '', 'data-focus-key': 'seguir' }, onClick: sigue }),
          aMedias || !toca || nuevo ? null : Button({ label: 'Ver el mapa', size: 'sm', variant: 'ghost', onClick: () => verMapa(map) }))));
    if (aMedias?.kind === 'expert' || (extra && !extra.gigante)) expertLook(node, map); else applyMapPalette(node, map);
    return node;
  }

  /* ───────── un gigante esperando ───────── */
  /** Se acaba de abrir, o lo dejó a medias por otra cosa. Si el botón grande ya lleva a él, no se repite. */
  function gigante() {
    const todos = gigantesPorHacer(datos.maps), propuesto = datos.resume?.kind === 'giant' ? datos.resume.map : datos.resume || toca ? null : voluntario()?.map;
    const libres = todos.filter((m) => m.id !== propuesto), [m] = libres;
    if (!m) return null;
    const { giant } = m, nombre = mapInfo(m.id).name, mas = libres.length - 1;
    return h('section.cruc-aviso-gig', { aria: { label: 'Crucigrama gigante' } }, h('span.cruc-aviso-gig__dibujo', { aria: { hidden: 'true' } }, giantPic(m.id, estadoGigante(giant))),
      h('div.cruc-aviso-gig__texto', h('h2', giant.started ? 'Tu gigante te espera' : '¡Gigante abierto!'), h('p', `El gigante ${deMapa(nombre)}${mas ? ` y ${mas} más` : ''}`)),
      giant.stars ? null : h('span.cruc-aviso-gig__marco', { role: 'img', aria: { label: 'Ganas este marco' } }, framePic(ctx, m.id)),
      Button({ label: giant.started ? 'Seguir' : 'Jugar', size: 'md', attrs: { 'data-focus-key': 'gigante' }, onClick: () => goToGiant(ctx, { map: m.id, giant, go: () => jugar(giant.play) }) }));
  }

  /* ───────── el de cada día ───────── */
  function diario() {
    const { daily } = datos;
    if (!daily) return null;
    const { status, streak, nextChestIn, day, play, stars } = daily, hecho = status === 'done', mes = Number(day.split('-')[1]);
    const racha = streak.current;
    return h('section.cruc-dia.cruc-papel', { class: { 'es-hecho': hecho }, aria: { label: 'El crucigrama de cada día' } },
      h('div.cruc-dia__dibujo', { aria: { hidden: 'true' } }, monthArtEl(mes), h('span.cruc-dia__num', String(Number(day.split('-')[2])))),
      h('div.cruc-dia__cuerpo', h('h2', hecho ? '¡El de hoy, hecho!' : 'El de hoy'),
        h('p', hecho ? `${stars} de 3 estrellas. Mañana sale otro.` : status === 'started' ? 'Lo tienes a medias' : `${diaTexto(day)} · en «${mapInfo(daily.map).name}»`),
        h('p.cruc-dia__racha', iconNode('racha'), racha ? `${racha} ${racha === 1 ? 'día seguido' : 'días seguidos'}. ` : '', nextChestIn === 1 && !hecho ? '¡Hoy toca cofre!' : `Cofre en ${nextChestIn} ${nextChestIn === 1 ? 'día' : 'días'}`)),
      h('div.cruc-dia__botones', hecho ? null : Button({ label: status === 'started' ? 'Seguir' : 'Jugar', size: 'md', attrs: { 'data-focus-key': 'hoy' }, onClick: () => jugar(play) }),
        Button({ label: 'Calendario', size: 'sm', variant: hecho ? 'primary' : 'paper', icon: 'calendario', onClick: () => ctx.navigate('/crucigramas/diario') })));
  }

  /* ───────── ayudas ───────── */
  function bolsa() {
    const { bag, bar } = datos;
    return h('section.cruc-bolsa', { aria: { label: 'Tus ayudas' } },
      h('div.cruc-bolsa__fila', HELP_IDS.map((k) => h('span.cruc-bolsa__una', { class: { 'es-cero': !bag[k] }, role: 'img', aria: { label: `${bag[k]} ${helpName(k, bag[k])}` } }, helpIconEl(k, { size: null }), h('b', String(bag[k])), h('small', helpName(k, 2))))),
      helpBarArt(bar),
      Button({ label: 'Cómo conseguir más', size: 'sm', variant: 'ghost', attrs: { 'data-focus-key': 'ayudas' }, onClick: () => openHelps(ctx, { onBag: (b) => { datos = { ...datos, bag: b }; pintar(); } }) }));
  }

  /* ───────── amigos, online y mapas ───────── */
  const puerta = ({ icon, title, text, to, badge, off }) => h('button.cruc-puerta', { type: 'button', class: { 'es-apagada': off }, 'on:click': () => { ctx.sfx.play('click'); ctx.navigate(to); } },
    h('span.cruc-puerta__icono', { aria: { hidden: 'true' } }, iconNode(icon)), h('span.cruc-puerta__texto', h('b', title), h('small', text)), badge ? h('span.cruc-puerta__aviso', { aria: { label: `${badge} sin ver` } }, String(badge)) : null);
  function puertas() {
    const { sends, online } = datos;
    return h('div.cruc-puertas',
      puerta({ icon: 'amigos', title: 'De tus amigos', text: sends ? (sends === 1 ? 'Tienes uno nuevo' : `Tienes ${sends} nuevos`) : 'Envíales un crucigrama o un mensaje secreto', to: '/crucigramas/envios', badge: sends }),
      puerta({ icon: 'online', title: 'Online', text: online.on ? (online.canRooms ? 'Carreras y crucigramas a dúo' : 'Pide permiso a tu familia para jugar') : 'Tu profe lo ha apagado por ahora', to: '/crucigramas/online', off: !online.on }));
  }
  function tira() {
    const abiertos = datos.maps.filter((m) => m.open), cerrado = datos.maps.find((m) => !m.open), actual = mapaActual(datos);
    const uno = (m) => {
      const info = mapInfo(m.id), foto = h('span.cruc-tira__foto', { aria: { hidden: 'true' } });
      putStamp(foto, m.id);
      if (!m.open) foto.append(iconNode('candado'));
      const n = h('button.cruc-tira__mapa', { type: 'button', class: { 'es-cerrado': !m.open, 'es-actual': m.id === actual }, 'on:click': () => { ctx.sfx.play('click'); if (m.open) verMapa(m.id); else ctx.navigate('/crucigramas/mapas'); } }, foto, h('b', info.name), h('small', m.open ? [`${m.done}/${CROSSWORDS.perMap}`, m.expert?.crowns ? h('span.cruc-tira__coronas', { role: 'img', aria: { label: `, ${m.expert.crowns} ${m.expert.crowns === 1 ? 'corona' : 'coronas'}` } }, crownPic(true), String(m.expert.crowns)) : null] : m.missing === 1 ? 'Te falta 1' : `Te faltan ${m.missing}`));
      applyMapPalette(n, m.id);
      return h('li', n);
    };
    return h('section.cruc-tira', { aria: { label: 'Mapas' } }, h('div.cruc-cabeza', h('h2', 'Tus mapas'), Button({ label: 'Ver todos', size: 'sm', variant: 'ghost', attrs: { 'data-focus-key': 'mapas' }, onClick: () => ctx.navigate('/crucigramas/mapas') })), h('ol.cruc-tira__lista', [...abiertos, cerrado].filter(Boolean).map(uno)));
  }

  function pintar() {
    const lado = h('div.cruc-inicio__lado', diario(), bolsa(), premios.el);
    mount(el, deberes.el, h('div.cruc-inicio__rejilla', h('div.cruc-inicio__centro', hero(), gigante(), puertas(), tira()), lado));
    const lista = el.querySelector('.cruc-tira__lista'), aqui = lista?.querySelector('.es-actual');
    requestAnimationFrame(() => { if (aqui?.isConnected) lista.scrollLeft = aqui.offsetLeft - (lista.clientWidth - aqui.offsetWidth) / 2; });      // con muchos mapas, la tira empieza por el suyo
    if (!pintado) { pintado = true; fx.stagger([...el.querySelectorAll('.cruc-hero, .cruc-aviso-gig, .cruc-dia, .cruc-bolsa, .cruc-puertas, .cruc-tira')]); adelantar(ctx, ['jugar', 'mapa'], 2500); }
  }

  /** El nivel que toca en el mapa por el que va. Si no se sabe, el botón lleva al mapa. */
  async function queToca() {
    if (datos.resume) return null;
    const map = mapaActual(datos);
    try { const r = await ctx.api.get(`/crosswords/maps/${map}`, { signal: ctx.signal, retries: 0 }); const l = siguienteDe(r.levels); return l ? { ...l, map } : null; } catch { return null; }
  }
  async function cargar(fresh) {
    try {
      const d = await inicio(ctx, { fresh });
      const antes = JSON.stringify([datos, toca]);
      datos = d; toca = await queToca();
      if (ctx.signal.aborted || (pintado && antes === JSON.stringify([datos, toca]))) return;
      pintar();
    } catch (e) { if (e?.name !== 'AbortError' && !ctx.signal.aborted && !pintado) mount(el, fallo(ctx, e, () => { mount(el, hueso()); cargar(true); })); }
  }
  const hueso = () => h('div.cruc-cargando', { aria: { busy: 'true' } }, Skeleton({ width: '100%', height: '17rem', radius: '1.6rem' }), Skeleton({ width: '100%', height: '8rem', radius: '1.4rem' }), Skeleton({ width: '100%', height: '8rem', radius: '1.4rem' }));

  // con lo recordado se pinta ya, y enseguida se pone al día
  if (datos?.resume) pintar(); else mount(el, hueso());
  cargar(true);
  onControl(ctx, () => cargar(true));
  deberes.paint();
  deberes.load().catch(() => {});       // sin conexión se queda con lo que se sabía
  return el;
}
