// TriviGalaxia — El final de un crucigrama: las letras doradas forman la palabra secreta y debajo va lo que se ha ganado, lo que se
// ha abierto y lo que viene después. También el momento de adivinarla antes de terminar. Con un mensaje secreto, lo que se forma es el
// mensaje, y se puede contestar o decir que no ha gustado. En un gigante se forma su frase y se da el marco, con «Ponérmelo»; en experto, una
// corona en vez de las estrellas.
//
//   const f = verSecreta(ctx, { root, board, view, onClose })                 adivinada a medias: palabra, frase y «Seguir»
//   const f = verFinal(ctx, { root, board, view, finished, nuevo, acciones }) acciones: { siguiente(play), seguir, sello(), enviar(), volver(), otra(), mirar(), contestar(), queja() }
//   f.close()

import { h, animate, countUp, fmtNumber, reducedMotion } from '/js/core/dom.js';
import { Button, iconNode, showRewards, toast } from '/js/ui/index.js';
import { secretRevealArt, helpBarArt } from '/js/art/crucigramas/tablero.js';
import { mapInfo, mapStampEl } from '/js/art/crucigramas/mapas.js';
import { cruSfx } from '/js/audio/crucigramas.js';
import { guideName } from '/js/art/guias/index.js';
import { GuideSays } from '/js/ui/guides.js';
import { guideNews } from '/js/online/guide-news.js';
import { emoteNews } from '/js/online/emote-news.js';
import { CROSSWORDS, GIANT, SEND_GESTURES } from '/shared/crosswords.js';
import { crownPic, frameCard } from './especiales.js';
import { ayudasGanadas, cofreDiario, enMapa, lotChips, playTitle, quienManda } from './comun.js';

const leer = (ctx, { word, phrase }) => ctx.tts?.speak(`${(word ?? '').toLowerCase()}. ${phrase ?? ''}`);

/** Capa con la palabra. Mientras está, el tablero de debajo no recibe ni toques ni foco. */
function capa(ctx, root, art, { onEscape }) {
  const debajo = [...root.children];
  root.append(art.el);
  for (const n of debajo) n.inert = true;
  const off = ctx.keys({ Escape: () => onEscape?.() });
  let abierta = true;
  return () => { if (!abierta) return; abierta = false; off(); ctx.tts?.cancel?.(); for (const n of debajo) n.inert = false; art.el.remove(); };
}

/** Lo que cambia en la postal cuando es un mensaje. */
function postal(view) {
  const quien = quienManda(view), { phrase } = view.board.secret;
  return view.message ? { place: quien ? `De ${quien}, para ti` : 'Para ti', phrase: phrase || `${quien ?? 'Alguien'} ha hecho este crucigrama solo para ti.` } : { phrase };
}

/** Junto a la postal, que es donde se mira de quién es: discreto, pero sin tener que buscarlo. */
function ponerQueja(ctx, art, onReport) {
  if (onReport) art.el.querySelector('.cru-secreta__abajo').append(h('button.cruc-final__queja', { type: 'button', 'on:click': () => { ctx.sfx.play('click'); onReport(); } }, 'Esto no me ha gustado'));
}

export function verSecreta(ctx, { root, board, view, onClose, onReport }) {
  const { secret } = view.board;
  const seguir = Button({ label: '¡Seguir!', size: 'lg', attrs: { 'data-autofocus': '' }, sound: 'click', onClick: () => salir() });
  const art = secretRevealArt({ word: secret.word, ...postal(view), map: view.map, stars: null, title: view.message ? '¡Lo has adivinado!' : '¡La has adivinado!', from: board.art.secretRects(), actions: [seguir] });
  const faltan = view.board.rows.filter((r) => !r.done).length;
  art.el.querySelector('.cru-secreta__abajo').after(h('p.cruc-final__linea.es-guardado', iconNode('coin'), `Te guardo el premio: termina ${faltan === 1 ? 'la fila que falta' : `las ${faltan} filas que faltan`} y es tuyo.`));
  ponerQueja(ctx, art, onReport);
  const cerrar = capa(ctx, root, art, { onEscape: () => salir() });
  function salir() { cerrar(); onClose?.(); }
  cruSfx.play('secreta', { n: secret.word.length });
  art.play().then(() => leer(ctx, secret));
  seguir.focus({ preventScroll: true });
  return { close: cerrar };
}

/* ───────── premios ───────── */

const premio = (icono, clase, valor, nombre) => {
  const n = h('b.cruc-premio__n', `+${fmtNumber(valor)}`);
  return Object.assign(h('div.cruc-premio', { class: clase }, h('span.cruc-premio__icono', icono), n, h('small', nombre)), { subir: () => countUp(n, 0, valor, 900, { format: (x) => `+${fmtNumber(Math.round(x))}` }) });
};
/** Todas las ayudas ganadas, en una tarjeta y con su porqué: una por cada fuente no daba tiempo a leerlas. */
const ayuda = ({ lot, why: porque }) => Object.assign(h('div.cruc-premio.es-ayuda', lotChips(lot), h('small', porque)), { subir() {} });

function detalles(f, view, nuevo) {
  if (f.crown) return [`${f.crown.count} de ${f.crown.total} coronas ${enMapa(mapInfo(view.map).name)}`];
  const out = [], solas = f.helps + f.told === 0, gigante = view.kind === 'giant';
  if (f.stars === 3) out.push(solas ? '¡Sin ninguna ayuda!' : '¡Tres estrellas!');
  else out.push(f.told ? 'Sin Susurros, consigues las 3 estrellas' : `Con ${gigante ? GIANT.stars3 : 2} ayudas o menos, consigues las 3 estrellas`);
  if (f.guessed) out.push(view.message ? 'Adivinaste el mensaje' : gigante ? 'Adivinaste la frase' : 'Adivinaste la secreta');
  if (nuevo && f.daily?.onTime && f.daily.nextChestIn) out.push(cofreDiario(f.daily.nextChestIn, true));      // al volver otro día ya no faltarían esos
  return out;
}

/** Lo que se ha abierto o completado: cinta grande, una por cosa. */
function cintas(f, view) {
  const out = [], zonas = mapInfo(view.map)?.zones ?? [];
  const cinta = (dibujo, titulo, texto) => h('div.cruc-cinta', h('span.cruc-cinta__dibujo', { aria: { hidden: 'true' } }, dibujo), h('span', h('b', titulo), h('small', texto)));
  // el mapa completo tiene su propio momento, justo después (./mapa-completo.js)
  if (f.zoneDone && !f.mapDone) out.push(cinta(iconNode('bandera'), '¡Zona completa!', zonas[view.zone - 1] ?? ''));
  if (f.openedZone) out.push(cinta(iconNode('llave'), '¡Zona nueva abierta!', zonas[f.openedZone - 1] ?? ''));
  for (const id of f.openedMaps ?? []) { const foto = h('span.cruc-cinta__sello'); mapStampEl(id).then((s) => foto.append(s)).catch(() => {}); out.push(cinta(foto, '¡Mapa nuevo abierto!', mapInfo(id)?.name ?? '')); }
  return out;
}

/** Comparación con el amigo que lo envió (en un mensaje no la hay: no lo ha jugado), y un gesto para contestarle. */
function amigos(ctx, f, mensaje) {
  return (f.sent ?? []).filter((s) => s.from && (s.result || (mensaje && s.gesture == null))).map((s) => {
    const nombre = s.from.username ?? s.from.name ?? 'Tu amigo';
    const lado = (quien, r) => h('div.cruc-duo__lado', h('b', quien), h('span.cruc-duo__estrellas', { role: 'img', aria: { label: `${r.stars} de 3 estrellas` } }, [1, 2, 3].map((n) => h('i', { class: n <= r.stars ? 'es-ganada' : '' }, iconNode('star')))), h('small', r.helps + r.told ? `${r.helps + r.told} ${r.helps + r.told === 1 ? 'ayuda' : 'ayudas'}` : 'sin ayudas'));
    const gestos = h('div.cruc-duo__gestos', { role: 'group', aria: { label: `Contesta a ${nombre}` } }, SEND_GESTURES.map((g, i) => h('button.cruc-gesto', { type: 'button', 'on:click': async (e) => {
      ctx.sfx.play('pop');
      for (const b of gestos.children) { b.disabled = true; b.classList.toggle('es-elegido', b === e.currentTarget); }
      try { await ctx.api.post(`/crosswords/sends/${s.id}/gesture`, { i }); } catch (err) { if (err?.name === 'AbortError') return; for (const b of gestos.children) { b.disabled = false; b.classList.remove('es-elegido'); } toast('No se ha podido enviar. Prueba otra vez.', { type: 'error' }); }
    } }, g)));
    if (!s.result) return h('div.cruc-duo', h('p.cruc-duo__pide', `Mándale un gesto a ${nombre}`), gestos);
    return h('div.cruc-duo', h('div.cruc-duo__cara', lado('Tú', f), h('span.cruc-duo__contra', { aria: { hidden: 'true' } }, 'y'), lado(nombre, s.result)), s.gesture == null ? gestos : null);
  });
}

/** Lo que tiene pasos propios (nivel, logros, misiones, cofres…): se enseña con la secuencia de siempre, sin repetir monedas ni experiencia. */
export function especiales(r = {}) {
  const x = { ...r, coins: 0, xp: 0, powerups: r.powerups ?? {}, helps: undefined };   // las ayudas ya salen en la lista de premios
  const hay = x.gems > 0 || ['levelUps', 'achievements', 'missions', 'chests', 'items', 'packs'].some((k) => x[k]?.length) || Object.values(x.powerups).some((n) => n > 0);
  return hay ? x : null;
}

/** Monedas y gemas que tenía justo antes de lo que enseña esa secuencia (las de este final ya se han visto). */
export function antes(f, x) {
  const suma = (k) => (x.levelUps ?? []).reduce((n, lu) => n + (lu.rewards?.[k] ?? 0), 0);
  return { coins: Math.max(0, (f.wallet?.coins ?? 0) - suma('coins')), gems: Math.max(0, (f.wallet?.gems ?? 0) - (x.gems ?? 0) - suma('gems')) };
}

/**
 * @param {{ root: HTMLElement, board: object, view: object, finished: object, nuevo: boolean, acciones: object }} o
 *   acciones.seguir: { play, name } del nivel que toca en su mapa, tras uno que no es de un mapa · acciones.sello(): acaba de completar un mapa
 *   nuevo: acaba de terminarlo (con vuelo de letras y premios que suben); si no, solo enseña cómo quedó
 */
export function verFinal(ctx, { root, board, view, finished: f, nuevo, acciones }) {
  const { secret } = view.board, { crown } = f, gigante = view.kind === 'giant';
  const paga = nuevo && (f.rewards.coins > 0 || f.rewards.xp > 0);
  const premios = nuevo ? [
    f.rewards.coins > 0 ? premio(iconNode('coin'), 'es-monedas', f.rewards.coins, f.rewards.coins === 1 ? 'moneda' : 'monedas') : null,
    f.rewards.xp > 0 ? premio(iconNode('bolt'), 'es-xp', f.rewards.xp, 'experiencia') : null,
    f.helpsWon.length ? ayuda(ayudasGanadas(f.helpsWon)) : null,
  ].filter(Boolean) : [];
  // subir de nivel, un logro… se enseña solo, cuando ha dado tiempo a leer lo demás; y si se pulsa antes un botón, delante de irse
  // el marco del gigante se da aquí mismo, con su botón: que no salga otra vez en esa secuencia
  let pendiente = nuevo ? especiales({ ...f.rewards, ...(f.frame ? { items: (f.rewards.items ?? []).filter((x) => x.id !== f.frame) } : {}) }) : null, quejando = false;      // a quien se está quejando no le salta encima un logro
  let guia = nuevo && !acciones.sello && (f.rewards.guides?.length || f.rewards.emotes?.length) ? f.rewards : null;          // si toca sello, el guía o el emote esperan a después del sello
  async function ensenarEspeciales() {
    const x = pendiente, g = guia; pendiente = guia = null;
    if (!x && !g) return;
    if (x) await showRewards(x, { signal: ctx.signal, title: '¡Y además…!', before: antes(f, x) });
    if (g && !ctx.signal.aborted) { await guideNews(g); await emoteNews(g, { signal: ctx.signal }); }
    if (art.el.isConnected) (siguiente ?? volver).focus({ preventScroll: true });
  }
  const conPremios = (fn) => async () => { await ensenarEspeciales(); if (!ctx.signal.aborted && art.el.isConnected) fn(); };
  const siguiente = acciones.contestar ? Button({ label: 'Contestar', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: conPremios(() => acciones.contestar()) }) : f.next && acciones.siguiente ? Button({ label: 'Siguiente', size: 'lg', iconRight: 'next', attrs: { 'data-autofocus': '' }, onClick: conPremios(() => acciones.siguiente(f.next)) })
    : acciones.sello ? Button({ label: crown ? '¡A por el sello de oro!' : '¡A por el sello!', size: 'lg', iconRight: 'next', attrs: { 'data-autofocus': '' }, onClick: conPremios(() => acciones.sello()) })      // el último del mapa
      : acciones.seguir ? Button({ label: `Seguir ${enMapa(acciones.seguir.name)}`, size: 'lg', iconRight: 'next', attrs: { 'data-autofocus': '' }, onClick: conPremios(() => acciones.siguiente(acciones.seguir.play)) }) : null;
  const salir = conPremios(() => (acciones.sello ?? acciones.volver)());      // nadie se va sin ver su sello
  const volver = Button({ label: acciones.volverTexto ?? 'Volver', size: siguiente ? 'sm' : 'lg', variant: siguiente ? 'ghost' : 'primary', sound: 'back', attrs: siguiente ? {} : { 'data-autofocus': '' }, onClick: salir });
  const abierto = nuevo ? cintas(f, view) : [];
  const enviar = acciones.enviar ? Button({ label: 'Enviar a un amigo', size: 'sm', variant: 'info', icon: 'amigos', class: 'cruc-final__enviar', onClick: () => acciones.enviar() }) : null;
  const panel = h('div.cruc-final',
    nuevo ? GuideSays(f.stars === 3 || f.mapDone ? 'win' : 'end') : null,
    h('p.cruc-final__linea', detalles(f, view, nuevo).map((t) => h('span', t))),
    // también al volver a mirarlo (recargó justo al terminar, por ejemplo) si aún no lo lleva puesto
    f.frame && (nuevo || ctx.session.me?.equipped?.frame !== f.frame) ? frameCard(ctx, view.map, { onPut: () => { ctx.timeout(() => { if (art.el.isConnected && !quejando) ensenarEspeciales(); }, 1100); } }) : null,
    premios.length ? h('div.cruc-premios', premios) : null,
    nuevo && !paga ? h('p.cruc-final__nota', f.own * 2 < f.rows ? (gigante ? `${guideName()} te ha dicho muchas filas. Repítelo con menos Susurros y ganas el marco.` : `${guideName()} te ha dicho muchas filas: esta vez no hay monedas.`)
      : crown ? 'Esta corona ya la tenías.' : view.message || (f.first && f.sent?.length) ? `Esta vez no hay monedas: las dan los ${CROSSWORDS.sentPaidPerDay} primeros envíos de cada día.` : 'Ya lo habías terminado. ¡Con más estrellas ganas más monedas!') : null,
    nuevo && f.coinsCapped ? h('p.cruc-final__nota', 'Hoy ya has ganado muchísimas monedas. ¡Mañana, más!') : null,
    abierto, amigos(ctx, f, !!view.message),
    // la barra de ayudas solo cuando hay sitio para leerla; recién cobrada, ya se ve arriba lo que ha dado
    nuevo && f.first && f.bar && !abierto.length && !f.mapDone && !f.helpsWon.some((w) => w.source === 'bar') ? h('div.cruc-final__barra', helpBarArt(f.bar)) : null);
  const extras = h('div.cruc-final__extras',
    Button({ label: 'Ver el tablero', size: 'sm', variant: 'ghost', icon: 'zoom', onClick: conPremios(() => { cerrar(); acciones.mirar(); }) }),
    nuevo || !acciones.otra ? null : Button({ label: 'Jugar otra vez', size: 'sm', variant: 'ghost', icon: 'recargar', onClick: () => acciones.otra() }));
  const art = secretRevealArt({ word: secret.word, ...postal(view), map: view.map, stars: crown ? null : f.stars, title: view.message ? '¡El mensaje secreto!' : !nuevo ? playTitle(view).title : f.daily?.onTime ? '¡El de hoy, hecho!' : gigante ? '¡Gigante terminado!' : crown?.new ? '¡Corona conseguida!' : '¡Crucigrama terminado!', from: nuevo ? board.art.secretRects() : [], actions: [acciones.sello ? null : volver, enviar, siguiente].filter(Boolean) });
  art.el.classList.add('cruc-con-final');
  const corona = crown ? h('div.cruc-final__corona', { role: 'img', aria: { label: crown.new ? 'Has ganado una corona' : 'Corona ganada' } }, crownPic(true)) : null;
  if (corona) art.el.querySelector('.cru-secreta__abajo').before(corona);
  art.el.querySelector('.cru-secreta__abajo').after(panel);
  panel.after(extras);
  ponerQueja(ctx, art, acciones.queja && (() => { quejando = true; acciones.queja(); }));
  const cerrar = capa(ctx, root, art, { onEscape: salir });
  (siguiente ?? volver).focus({ preventScroll: true });

  if (nuevo) {
    cruSfx.play('secreta', { n: secret.word.length });
    art.play().then(() => { if (!ctx.signal.aborted && art.el.isConnected) leer(ctx, secret); });
    if (corona) {
      const cae = reducedMotion() ? 0 : 1000 + secret.word.length * 110;
      if (!reducedMotion()) animate(corona, [{ transform: 'translateY(-160%) scale(1.5) rotate(-14deg)', opacity: 0 }, { transform: 'translateY(8%) scale(1.1, .88)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], { duration: 560, delay: cae, easing: 'cubic-bezier(.4,0,.5,1)', fill: 'backwards' });
      ctx.timeout(() => cruSfx.play('sello'), cae + 380);
    }
    // las piezas del final entran una detrás de otra cuando la palabra ya está formada
    const espera = reducedMotion() ? 0 : 1200 + secret.word.length * 110, piezas = [...panel.children, extras];
    // por turnos: cuantas más hay, más se espera entre una y otra, para que dé tiempo a leerlas
    const turno = piezas.length > 5 ? 420 : piezas.length > 4 ? 300 : 140;
    piezas.forEach((n, i) => { if (!reducedMotion()) animate(n, [{ transform: 'translateY(18px) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 360, delay: espera + i * turno, easing: 'back', fill: 'backwards' }); });
    // con un marco nuevo, primero el marco: lo demás espera a que se lo ponga o pulse un botón (y si no hace nada, a que lo haya mirado un buen rato)
    ctx.timeout(() => { if (art.el.isConnected && !quejando) ensenarEspeciales(); }, (f.frame ? 20_000 : 0) + espera + 1200 + piezas.length * (turno + 600));
    premios.forEach((p, i) => ctx.timeout(() => { p.subir(); if (p.classList.contains('es-ayuda')) cruSfx.play('ganada'); else if (p.classList.contains('es-monedas')) ctx.sfx.play('coin'); }, espera + 160 + i * 230));
    if (f.stars === 3 && !crown) ctx.timeout(() => ctx.sfx.play('star', { index: 2 }), espera - 200 > 0 ? espera - 200 : 0);
  }
  return { close: cerrar, el: art.el };
}
