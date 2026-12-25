// TriviGalaxia — Camino de niveles: piezas que comparten su pantalla (#/niveles) y sus entradas (docs/NIVELES.md).
//
//   import { nextPrizeInfo, NextPrizeCard, NextPrizeLine, levelPacks, caminoHref, prizeLabel, showLevelNews } from '/js/views/niveles/comun.js';
//
//   levelPacks(ctx)                 → Promise<planetas activos> (GET /api/packs, una vez por jugador): con ellos el premio del
//                                     nivel del planeta lleva su nombre y su dibujo. Nunca lanza (sin red: lista vacía).
//   nextPrizeInfo(me, packs)        → { level, prize, rank, left, ratio } del siguiente premio, o null en el nivel 100
//   NextPrizeCard(ctx, { packs, back })   tarjeta «Siguiente premio» (Inicio): se repinta sola cuando cambia `store.me`
//   NextPrizeLine(me, { packs, back, kicker })   una línea «Siguiente premio: nivel 9 · Avatar Dino · te faltan 40 de experiencia»
//   caminoHref({ level, back })     → '#/niveles?nivel=15&volver=/tienda'
//   levelBase(level)                → { coins, gems } que da la tabla en ese nivel (para el desglose de resultados)
//   showLevelNews(ctx, news, { packs, toCamino })   la ventana «¡Novedad! El Camino de niveles» (una sola vez)
//   ProfileLevel(ctx, { packs, back })   tu perfil: rango, nivel, barra y siguiente premio (enlace al Camino)
//   profileRank(level)              → { rank, text: 'Explorador · nivel 12', badge(), icon() } para el perfil de otro jugador
//
// La tabla de premios y los rangos están en /shared/levels.js: aquí no hay ninguna lista propia.

import { h, fmtNumber, plural } from '/js/core/dom.js';
import { openModal, Button, ProgressBar, RankMedal, PrizeArt, Currency, useLevelsCss } from '/js/ui/index.js';
import { iconNode, glyph } from '/js/ui/glyphs.js';
import { guideEl } from '/js/art/guias/index.js';
import { nextPrize, rankFor, rankUpAt, trackEntry, PRIZE_TYPES } from '/shared/levels.js';
import { MAX_LEVEL, CHESTS } from '/shared/constants.js';
import { findItem } from '/shared/catalog.js';

export const POWERUP_ICON = { fifty: '50-50', freeze: 'copo', double: 'x2', shield: 'escudo', skip: 'saltar' };
export const CHEST_ICON = { wood: 'cofre-madera', silver: 'cofre-plata', gold: 'cofre-oro' };

/* ------------------------------------------------------------------ */
/* Datos                                                                */
/* ------------------------------------------------------------------ */

let packsMemo = { uid: null, promise: null };
/** Planetas activos del jugador (sin los que el profe tiene apagados), para resolver el planeta de nivel. No lanza. */
export function levelPacks(ctx, { fresh = false } = {}) {
  const uid = ctx.session.me?.id ?? null;
  if (!fresh && packsMemo.promise && packsMemo.uid === uid) return packsMemo.promise;
  const promise = ctx.api.get('/packs').then((r) => activePacks(r?.packs), () => { if (packsMemo.promise === promise) packsMemo = { uid: null, promise: null }; return []; });
  packsMemo = { uid, promise };
  return promise;
}
/** De la lista de GET /api/packs, los que cuentan para el Camino (los apagados por el profe no se regalan). */
export const activePacks = (packs) => (Array.isArray(packs) ? packs.filter((p) => p && !p.off) : []);

/** Enlace al Camino. level: nivel que se abre · back: ruta a la que vuelve su botón de atrás. */
export function caminoHref({ level = null, back = null } = {}) {
  const q = [level ? `nivel=${level}` : null, back ? `volver=${back}` : null].filter(Boolean).join('&');
  return `#/niveles${q ? `?${q}` : ''}`;
}

/**
 * El siguiente premio del jugador: { level, prize, rank (rango que se estrena o null), left (XP que falta), ratio (0..1) }.
 * null si ya está en el último nivel.
 */
export function nextPrizeInfo(me, packs) {
  if (!me || !(me.level < MAX_LEVEL)) return null;
  const prize = nextPrize(me.level, { packs });
  if (!prize) return null;
  const need = me.xpToNext ?? 0, into = me.xpInLevel ?? 0;
  return { level: prize.level, prize, rank: rankUpAt(prize.level), left: Math.max(0, need - into), ratio: need > 0 ? Math.min(1, into / need) : 0 };
}

/** Monedas y gemas que da la tabla al llegar a ese nivel ({ coins, gems }), o null fuera de 2-100. Para desgloses. */
export function levelBase(level) {
  const bundle = trackEntry(level)?.bundle;
  return bundle ? { coins: bundle.coins, gems: bundle.gems } : null;
}

/** Nombre corto de un premio, para los rótulos pequeños del Camino: «Avatar Dino», «150 monedas», «2 comodines». */
export function prizeLabel(prize) {
  if (!prize) return '';
  if (prize.type === 'coins') return `${fmtNumber(prize.amount)} monedas`;
  if (prize.type === 'powerups') return prize.count === 1 ? '1 comodín' : `${prize.count} comodines`;
  if (prize.type === 'title') return `«${prize.name}»`;
  return prize.text;
}
/** «te faltan 40 de experiencia» (en minúscula, para encadenar). */
export const leftText = (left) => `te ${left === 1 ? 'falta' : 'faltan'} ${fmtNumber(left)} de experiencia`;

/* ------------------------------------------------------------------ */
/* «Siguiente premio»                                                   */
/* ------------------------------------------------------------------ */

/**
 * Tarjeta «Siguiente premio» (Inicio): dibujo del premio, nivel, lo que falta y barra. Es un enlace al Camino.
 * o: { packs, back = '/inicio', class } · Métodos: set(me, packs) (repinta) · se repinta sola al cambiar `store.me`.
 */
export function NextPrizeCard(ctx, o = {}) {
  useLevelsCss();
  let packs = o.packs ?? null;
  const el = h('a.niv-next', { class: o.class, href: caminoHref({ back: o.back ?? '/inicio' }), 'data-focus-key': 'niv-siguiente', 'on:click': () => ctx.sfx.play('click') });
  let sig = '';
  el.set = (me = ctx.session.me, newPacks) => {
    if (newPacks !== undefined) packs = newPacks;
    if (!me) return el;
    const info = nextPrizeInfo(me, packs);
    const now = JSON.stringify([me.level, me.xpInLevel, me.xpToNext, info?.prize.text]);
    if (now === sig) return el;
    sig = now;
    const rank = rankFor(me.level);
    if (!info) {
      el.setAttribute('aria-label', `Camino de niveles. Has llegado al nivel ${me.level}, el último. Eres ${rank?.name ?? 'Leyenda'}.`);
      el.replaceChildren(
        h('span.niv-next__art', { aria: { hidden: 'true' } }, RankMedal(me.level, { size: null, number: true, animated: true })),
        h('span.niv-next__body', h('span.niv-next__kicker', 'Camino de niveles'), h('span.niv-next__name', '¡Has llegado al final!'), h('span.niv-next__left', `Nivel ${me.level} · ${rank?.name ?? ''}`)),
        h('span.niv-next__go', { aria: { hidden: 'true' } }, glyph('next')));
      return el;
    }
    el.setAttribute('aria-label', `Siguiente premio: nivel ${info.level}, ${info.prize.text}${info.rank ? ` y rango ${info.rank.name}` : ''}. ${cap(leftText(info.left))}. Ver el Camino de niveles`);
    const bar = ProgressBar({ value: info.ratio, color: 'xp', size: 'sm', shine: false, ariaLabel: 'Experiencia del nivel' });
    el.replaceChildren(
      h('span.niv-next__art', { class: { 'niv-next__art--rank': !!info.rank }, aria: { hidden: 'true' } }, PrizeArt(info.prize, { size: null, animated: true })),
      h('span.niv-next__body',
        h('span.niv-next__kicker.niv-next__kicker--long', 'Siguiente premio', h('span.niv-next__lvl', `Nivel ${info.level}`)),
        h('span.niv-next__kicker.niv-next__kicker--short', `Premio del nivel ${info.level}`),
        h('span.niv-next__name', info.prize.text),
        info.rank ? h('span.niv-next__rank', RankMedal(info.level, { size: null }), `¡Y rango ${info.rank.name}!`) : null,
        bar,
        h('span.niv-next__left', info.left >= 1000 ? `Faltan ${fmtNumber(info.left)} de experiencia` : cap(leftText(info.left)))),
      h('span.niv-next__go', { aria: { hidden: 'true' } }, glyph('next')));
    return el;
  };
  el.set();
  ctx.onCleanup(ctx.store.subscribe('me', (me) => { if (me) el.set(me); }));
  return el;
}

/**
 * Una línea con lo que falta para el siguiente premio (resultados, final de una batalla): enlace al Camino.
 * o: { packs, back, kicker = 'Siguiente premio', class } → <a class="niv-line">, o null si no hay siguiente premio.
 */
export function NextPrizeLine(me, o = {}) {
  const info = nextPrizeInfo(me, o.packs);
  if (!info) return null;
  useLevelsCss();
  return h('a.niv-line', { class: o.class, href: caminoHref({ back: o.back }), aria: { label: `${o.kicker ?? 'Siguiente premio'}: nivel ${info.level}, ${info.prize.text}. ${cap(leftText(info.left))}. Ver el Camino de niveles` } },
    h('span.niv-line__art', { aria: { hidden: 'true' } }, PrizeArt(info.prize, { size: null })),
    h('span.niv-line__text',
      h('span.niv-line__kicker', `${o.kicker ?? 'Siguiente premio'} · nivel ${info.level}`),
      h('b', info.prize.text),
      h('span.niv-line__left', cap(leftText(info.left)))),
    h('span.niv-line__go', { aria: { hidden: 'true' } }, glyph('next')));
}
const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/* ------------------------------------------------------------------ */
/* Perfil                                                               */
/* ------------------------------------------------------------------ */

/**
 * Tu perfil: insignia de rango con el nivel, nombre del rango, barra de experiencia y siguiente premio. Es un enlace al
 * Camino. o: { packs, back = '/perfil' } · Método: set(me, packs) · se repinta sola al cambiar `store.me`.
 */
export function ProfileLevel(ctx, o = {}) {
  useLevelsCss();
  let packs = o.packs ?? null;
  const el = h('a.niv-profile', { href: caminoHref({ back: o.back ?? '/perfil' }), 'data-focus-key': 'niv-perfil', 'on:click': () => ctx.sfx.play('click') });
  let sig = '';
  el.set = (me = ctx.session.me, newPacks) => {
    if (newPacks !== undefined) packs = newPacks;
    if (!me) return el;
    const info = nextPrizeInfo(me, packs), rank = rankFor(me.level);
    const now = JSON.stringify([me.level, me.xpInLevel, me.xpToNext, info?.prize.text]);
    if (now === sig || !rank) return el;
    sig = now;
    el.style.setProperty('--rk', rank.colors[0]);
    el.setAttribute('aria-label', `Nivel ${me.level}, rango ${rank.name}. ${info ? `Siguiente premio: ${info.prize.text}, en el nivel ${info.level}. ${cap(leftText(info.left))}. ` : ''}Ver el Camino de niveles`);
    el.replaceChildren(
      h('span.niv-profile__badge', { aria: { hidden: 'true' } }, RankMedal(me.level, { size: null, number: true, animated: true })),
      h('span.niv-profile__body',
        h('span.niv-profile__head', h('b.niv-profile__rank', rank.name), h('span.niv-profile__nums', me.xpToNext > 0 ? `${fmtNumber(me.xpInLevel ?? 0)} / ${fmtNumber(me.xpToNext)} XP` : 'Nivel máximo')),
        ProgressBar({ value: me.xpToNext > 0 ? Math.min(1, (me.xpInLevel ?? 0) / me.xpToNext) : 1, color: 'xp', size: 'sm', shine: false, ariaLabel: 'Experiencia del nivel' }),
        h('span.niv-profile__next', info ? ['Siguiente premio: ', h('b', info.prize.text)] : '¡Has llegado al final del Camino!')),
      h('span.niv-profile__go', { aria: { hidden: 'true' } }, glyph('next')));
    return el;
  };
  el.set();
  ctx.onCleanup(ctx.store.subscribe('me', (me) => { if (me) el.set(me); }));
  return el;
}

/** Perfil de otro jugador: la insignia de su rango con el nivel (para ponerla sobre el avatar) y el texto «Explorador · nivel 12». */
export function profileRank(level) {
  const rank = rankFor(level);
  if (!rank) return null;
  useLevelsCss();
  return { rank, text: `${rank.name} · nivel ${level}`, badge: () => RankMedal(level, { size: null, number: true }), icon: () => { const svg = RankMedal(level, { size: null }); svg?.setAttribute('aria-hidden', 'true'); return svg; } };   // icon: decorativo, va junto a `text`
}

/* ------------------------------------------------------------------ */
/* «¡Novedad! El Camino de niveles»                                     */
/* ------------------------------------------------------------------ */

const MAX_NEWS_ITEMS = 6;       // objetos que se nombran en la novedad; el resto, «y N más» (están todos en el Camino)

/** Lo recibido en el ajuste, en fichas con su dibujo: monedas, gemas, comodines, cofres y objetos. */
export function newsChips(rewards = {}) {
  const out = [];
  if (rewards.coins > 0) out.push(Currency({ kind: 'coin', value: rewards.coins, size: 'md' }));
  if (rewards.gems > 0) out.push(Currency({ kind: 'gem', value: rewards.gems, size: 'md' }));
  const pw = Object.values(rewards.powerups ?? {}).reduce((sum, n) => sum + (n > 0 ? n : 0), 0);
  if (pw > 0) out.push(h('span.chip', iconNode(POWERUP_ICON[Object.keys(rewards.powerups).find((id) => rewards.powerups[id] > 0)] ?? 'regalo'), plural(pw, 'comodín', 'comodines')));
  const chests = rewards.chests ?? [];
  for (const id of [...new Set(chests)]) { const n = chests.filter((c) => c === id).length; out.push(h('span.chip', iconNode(CHEST_ICON[id] ?? 'cofre-madera'), n > 1 ? `${CHESTS[id]?.name ?? 'Cofre'} ×${n}` : (CHESTS[id]?.name ?? 'Cofre'))); }
  return out;
}

/**
 * La ventana de la novedad, para quien ya jugaba: qué es el Camino, su rango y lo que ha recibido. La da por vista en el
 * servidor al cerrarla (POST /api/me/level-news/seen), así no vuelve a salir. Devuelve una promesa con 'camino' si
 * el jugador pulsa «Ver mi Camino» (quien llama navega), o undefined.
 * news: { fromLevel, toLevel, rewards } (notices.levelNews de GET /api/me) · o: { toCamino = true (ofrece ir a verlo), packs }
 */
export async function showLevelNews(ctx, news, o = {}) {
  if (!news) return undefined;
  await useLevelsCss();
  const me = ctx.session.me ?? {};
  // Si ha jugado antes de ver la novedad puede ir ya por un nivel más alto que el del ajuste: la insignia y el rango son los
  // de ahora, y la frase lo dice («¡Del nivel 9 al 10, y ya vas por el 11!»).
  const level = Math.max(news.toLevel ?? 1, me.level ?? 1);
  const rank = rankFor(level);
  const rw = news.rewards ?? {};
  // los avatares, delante: si no caben todos («y N más»), que se vea lo que más ilusión hace
  const order = ['avatar', 'frame', 'theme', 'title'];
  const items = (rw.items ?? []).map((it) => ({ ...it, def: findItem(it.kind, it.id) })).filter((it) => it.def)
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const chips = newsChips(rw);
  const grew = Number.isFinite(news.fromLevel) && news.toLevel > news.fromLevel;
  const gifts = chips.length || items.length;

  const content = h('div.niv-news',
    h('p.niv-news__lead', 'Ahora cada nivel tiene su premio y, cada diez niveles, subes de rango.'),
    h('div.niv-news__rank',
      h('span.niv-news__badge', { aria: { hidden: 'true' } }, RankMedal(level, { size: null, number: true, animated: true })),
      h('span.niv-news__who',
        h('small', 'Tu rango'), h('b', rank?.name ?? ''),
        h('span', !grew ? `Estás en el nivel ${level}` : level > news.toLevel ? `¡Del nivel ${news.fromLevel} al ${news.toLevel}, y ya vas por el ${level}!` : `¡Has subido del nivel ${news.fromLevel} al ${news.toLevel}!`))),
    gifts
      ? h('div.niv-news__gifts', { role: 'group', aria: { label: 'Tus regalos' } },
        h('p.niv-news__label', 'Por los niveles que ya tenías, te llevas:'),
        chips.length ? h('div.niv-news__chips', chips) : null,
        items.length ? h('ul.niv-news__items', items.slice(0, MAX_NEWS_ITEMS).map((it) => h('li',
          h('span.niv-news__item-art', { aria: { hidden: 'true' } }, PrizeArt({ type: it.kind, kind: it.kind, id: it.id }, { size: null })),
          h('span', h('small', PRIZE_TYPES[it.kind] ?? 'Objeto'), h('b', it.def.name)))),
          items.length > MAX_NEWS_ITEMS ? h('li.niv-news__more', `y ${items.length - MAX_NEWS_ITEMS} más`) : null) : null)
      : h('p.niv-news__label', 'Mira todo lo que te espera en el Camino.'));

  const modal = openModal({
    title: '¡Novedad! El Camino de niveles', size: 'md', class: 'niv-news-modal',
    hero: guideEl({ size: 88, mood: 'celebrate', animated: true }),
    content,
    actions: o.toCamino === false
      ? [Button({ label: '¡Genial!', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: () => modal.close('ok') })]
      : [Button({ label: 'Luego', variant: 'ghost', onClick: () => modal.close('later') }),
        Button({ label: 'Ver mi Camino', iconRight: 'next', shine: true, sound: 'clickBig', attrs: { 'data-autofocus': '' }, onClick: () => modal.close('camino') })],
  });
  ctx.sfx.play('achievement');
  // Se da por vista al cerrarla (con cualquiera de sus botones, la X o Escape), no al aparecer: si el niño cierra o recarga la
  // pestaña con la ventana delante, sin leerla, vuelve a salir la próxima vez. Los regalos ya los tiene en cualquier caso.
  return modal.closed.then((how) => { ctx.session.levelNewsSeen(); return how; });
}
