// TriviGalaxia — El final de un crucigrama: las letras doradas forman la palabra secreta y debajo va lo que se ha ganado, lo que se
// ha abierto y lo que viene después. También el momento de adivinarla antes de terminar.
//
//   const f = verSecreta(ctx, { root, board, view, onClose })                 adivinada a medias: palabra, frase y «Seguir»
//   const f = verFinal(ctx, { root, board, view, finished, nuevo, acciones }) acciones: { siguiente(play), enviar(), volver(), otra(), mirar(), mapas() }
//   f.close()

import { h, animate, countUp, fmtNumber, reducedMotion } from '/js/core/dom.js';
import { Button, iconNode, showRewards, toast } from '/js/ui/index.js';
import { secretRevealArt, helpBarArt } from '/js/art/crucigramas/tablero.js';
import { mapInfo, mapStampEl } from '/js/art/crucigramas/mapas.js';
import { cruSfx } from '/js/audio/crucigramas.js';
import { SEND_GESTURES } from '/shared/crosswords.js';
import { lotChips, playTitle } from './comun.js';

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

export function verSecreta(ctx, { root, board, view, onClose }) {
  const { secret } = view.board;
  const seguir = Button({ label: '¡Seguir!', size: 'lg', attrs: { 'data-autofocus': '' }, sound: 'click', onClick: () => salir() });
  const art = secretRevealArt({ word: secret.word, phrase: secret.phrase, map: view.map, stars: null, title: '¡La has adivinado!', from: board.art.secretRects(), actions: [seguir] });
  const faltan = view.board.rows.filter((r) => !r.done).length;
  art.el.querySelector('.cru-secreta__abajo').after(h('p.cruc-final__linea.es-guardado', iconNode('coin'), `Te guardo el premio: termina ${faltan === 1 ? 'la fila que falta' : `las ${faltan} filas que faltan`} y es tuyo.`));
  const cerrar = capa(ctx, root, art, { onEscape: () => salir() });
  function salir() { cerrar(); onClose?.(); }
  cruSfx.play('secreta', { n: secret.word.length });
  art.play().then(() => leer(ctx, secret));
  seguir.focus({ preventScroll: true });
  return { close: cerrar };
}

/* ───────── premios ───────── */

const FUENTES = {
  welcome: 'Regalo de Lumi, para cuando te atasques', bar: 'Por terminar 3', daily: 'Por hacerlo en su día', streak: 'Por tu racha', secret: 'Por adivinar la secreta', zone: 'Por completar la zona', map: 'Por completar el mapa',
  sent: 'Por jugar con un amigo', online: 'Por jugar online', achievement: 'Por tu logro', mission: 'Por tu misión', chest: 'Del cofre',
};
const premio = (icono, clase, valor, nombre) => {
  const n = h('b.cruc-premio__n', `+${fmtNumber(valor)}`);
  return Object.assign(h('div.cruc-premio', { class: clase }, h('span.cruc-premio__icono', icono), n, h('small', nombre)), { subir: () => countUp(n, 0, valor, 900, { format: (x) => `+${fmtNumber(Math.round(x))}` }) });
};
/** Ayudas ganadas de una misma fuente, juntas y con su porqué. */
const ayuda = (lot, porque) => Object.assign(h('div.cruc-premio.es-ayuda', lotChips(lot), h('small', porque)), { subir() {} });

function detalles(f) {
  const out = [], solas = f.helps + f.told === 0;
  if (f.stars === 3) out.push(solas ? '¡Sin ninguna ayuda!' : '¡Tres estrellas!');
  else out.push(f.told ? 'Sin Susurros, consigues las 3 estrellas' : 'Con 2 ayudas o menos, consigues las 3 estrellas');
  if (f.guessed) out.push('Adivinaste la secreta');
  if (f.daily?.streak > 1) out.push(`Racha: ${f.daily.streak} días`);
  return out;
}

/** Lo que se ha abierto o completado: cinta grande, una por cosa. */
function cintas(f, view) {
  const out = [], zonas = mapInfo(view.map)?.zones ?? [];
  const cinta = (dibujo, titulo, texto) => h('div.cruc-cinta', h('span.cruc-cinta__dibujo', { aria: { hidden: 'true' } }, dibujo), h('span', h('b', titulo), h('small', texto)));
  if (f.mapDone) out.push(cinta(iconNode('trofeo'), '¡Mapa completo!', `Has terminado los 20 de «${mapInfo(view.map)?.name}»`));
  else if (f.zoneDone) out.push(cinta(iconNode('bandera'), '¡Zona completa!', zonas[view.zone - 1] ?? ''));
  if (f.openedZone) out.push(cinta(iconNode('llave'), '¡Zona nueva abierta!', zonas[f.openedZone - 1] ?? ''));
  for (const id of f.openedMaps ?? []) { const foto = h('span.cruc-cinta__sello'); mapStampEl(id).then((s) => foto.append(s)).catch(() => {}); out.push(cinta(foto, '¡Mapa nuevo abierto!', mapInfo(id)?.name ?? '')); }
  return out;
}

/** Comparación con el amigo que lo envió, y un gesto para contestarle. */
function amigos(ctx, f) {
  return (f.sent ?? []).filter((s) => s.from && s.result).map((s) => {
    const nombre = s.from.username ?? s.from.name ?? 'Tu amigo';
    const lado = (quien, r) => h('div.cruc-duo__lado', h('b', quien), h('span.cruc-duo__estrellas', { role: 'img', aria: { label: `${r.stars} de 3 estrellas` } }, [1, 2, 3].map((n) => h('i', { class: n <= r.stars ? 'es-ganada' : '' }, iconNode('star')))), h('small', r.helps + r.told ? `${r.helps + r.told} ${r.helps + r.told === 1 ? 'ayuda' : 'ayudas'}` : 'sin ayudas'));
    const gestos = h('div.cruc-duo__gestos', { role: 'group', aria: { label: `Contesta a ${nombre}` } }, SEND_GESTURES.map((g, i) => h('button.cruc-gesto', { type: 'button', 'on:click': async (e) => {
      ctx.sfx.play('pop');
      for (const b of gestos.children) { b.disabled = true; b.classList.toggle('es-elegido', b === e.currentTarget); }
      try { await ctx.api.post(`/crosswords/sends/${s.id}/gesture`, { i }); } catch (err) { if (err?.name === 'AbortError') return; for (const b of gestos.children) { b.disabled = false; b.classList.remove('es-elegido'); } toast('No se ha podido enviar. Prueba otra vez.', { type: 'error' }); }
    } }, g)));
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
function antes(f, x) {
  const suma = (k) => (x.levelUps ?? []).reduce((n, lu) => n + (lu.rewards?.[k] ?? 0), 0);
  return { coins: Math.max(0, (f.wallet?.coins ?? 0) - suma('coins')), gems: Math.max(0, (f.wallet?.gems ?? 0) - (x.gems ?? 0) - suma('gems')) };
}

/**
 * @param {{ root: HTMLElement, board: object, view: object, finished: object, nuevo: boolean, acciones: object }} o
 *   nuevo: acaba de terminarlo (con vuelo de letras y premios que suben); si no, solo enseña cómo quedó
 */
export function verFinal(ctx, { root, board, view, finished: f, nuevo, acciones }) {
  const { secret } = view.board;
  const paga = nuevo && (f.rewards.coins > 0 || f.rewards.xp > 0);
  const premios = nuevo ? [
    f.rewards.coins > 0 ? premio(iconNode('coin'), 'es-monedas', f.rewards.coins, f.rewards.coins === 1 ? 'moneda' : 'monedas') : null,
    f.rewards.xp > 0 ? premio(iconNode('bolt'), 'es-xp', f.rewards.xp, 'experiencia') : null,
    ...f.helpsWon.map(({ source, lot }) => ayuda(lot, FUENTES[source] ?? '¡Para ti!')),
  ].filter(Boolean) : [];
  const siguiente = f.next && acciones.siguiente ? Button({ label: 'Siguiente', size: 'lg', iconRight: 'next', attrs: { 'data-autofocus': '' }, onClick: () => acciones.siguiente(f.next) })
    : f.mapDone && acciones.mapas ? Button({ label: 'Otro mapa', size: 'lg', iconRight: 'next', attrs: { 'data-autofocus': '' }, onClick: () => acciones.mapas() }) : null;   // el último del mapa: a por otro
  const volver = Button({ label: acciones.volverTexto ?? 'Volver', size: siguiente ? 'sm' : 'lg', variant: siguiente ? 'ghost' : 'primary', sound: 'back', attrs: siguiente ? {} : { 'data-autofocus': '' }, onClick: () => acciones.volver() });
  const panel = h('div.cruc-final',
    h('p.cruc-final__linea', detalles(f).map((t) => h('span', t))),
    premios.length ? h('div.cruc-premios', premios) : null,
    nuevo && !paga ? h('p.cruc-final__nota', f.own * 2 < f.rows ? 'Lumi te ha dicho muchas filas: esta vez no hay monedas.' : 'Ya lo habías terminado. ¡Con más estrellas ganas más monedas!') : null,
    nuevo && f.coinsCapped ? h('p.cruc-final__nota', 'Hoy ya has ganado muchísimas monedas. ¡Mañana, más!') : null,
    nuevo ? cintas(f, view) : null, amigos(ctx, f),
    nuevo && f.first ? h('div.cruc-final__barra', helpBarArt(f.bar)) : null);
  const extras = h('div.cruc-final__extras',
    acciones.enviar ? Button({ label: 'Enviar a un amigo', size: 'sm', variant: 'info', icon: 'amigos', onClick: () => acciones.enviar() }) : null,
    Button({ label: 'Ver el tablero', size: 'sm', variant: 'ghost', icon: 'zoom', onClick: () => { cerrar(); acciones.mirar(); } }),
    nuevo || !acciones.otra ? null : Button({ label: 'Jugar otra vez', size: 'sm', variant: 'ghost', icon: 'recargar', onClick: () => acciones.otra() }));
  const art = secretRevealArt({ word: secret.word, phrase: secret.phrase, map: view.map, stars: f.stars, title: !nuevo ? playTitle(view).title : f.daily?.onTime ? '¡El de hoy, hecho!' : '¡Crucigrama terminado!', from: nuevo ? board.art.secretRects() : [], actions: [volver, siguiente].filter(Boolean) });
  art.el.classList.add('cruc-con-final');
  art.el.querySelector('.cru-secreta__abajo').after(panel);
  panel.after(extras);
  const cerrar = capa(ctx, root, art, { onEscape: () => acciones.volver() });
  (siguiente ?? volver).focus({ preventScroll: true });

  if (nuevo) {
    cruSfx.play('secreta', { n: secret.word.length });
    art.play().then(async () => {
      if (ctx.signal.aborted || !art.el.isConnected) return;
      leer(ctx, secret);
      const x = especiales(f.rewards);
      if (!x) return;
      await new Promise((r) => ctx.timeout(r, 1500));
      if (!ctx.signal.aborted && art.el.isConnected) { await showRewards(x, { signal: ctx.signal, title: '¡Y además…!', before: antes(f, x) }); if (art.el.isConnected) (siguiente ?? volver).focus({ preventScroll: true }); }
    });
    // las piezas del final entran una detrás de otra cuando la palabra ya está formada
    const espera = reducedMotion() ? 0 : 1200 + secret.word.length * 110;
    [...panel.children, extras].forEach((n, i) => { if (!reducedMotion()) animate(n, [{ transform: 'translateY(18px) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 360, delay: espera + i * 120, easing: 'back', fill: 'backwards' }); });
    premios.forEach((p, i) => ctx.timeout(() => { p.subir(); if (p.classList.contains('es-ayuda')) cruSfx.play('ganada'); else if (p.classList.contains('es-monedas')) ctx.sfx.play('coin'); }, espera + 160 + i * 230));
    if (f.stars === 3) ctx.timeout(() => ctx.sfx.play('star', { index: 2 }), espera - 200 > 0 ? espera - 200 : 0);
  }
  return { close: cerrar, el: art.el };
}
