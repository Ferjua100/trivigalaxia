// TriviGalaxia — tarjeta de recompensa y SECUENCIA DE RECOMPENSAS.
//
// Toda acción del servidor que da premios devuelve el objeto `rewards` uniforme (SPEC §7):
//   { coins, gems, xp, levelUps: [{ level, rewards }], powerups: { id: n }, chests: [id], items: [{ kind, id }],
//     packs: [id], achievements: [{ id, name, icon, tier }], missions: [{ id, name?, title?, ... }], helps: { letter: n } }
//
//   import { showRewards, rewardsEmpty, RewardCard, RewardChips } from '/js/ui/index.js';
//   await showRewards(res.rewards, {
//     before: { xp: me.xp, coins: me.coins, gems: me.gems },     // totales ANTES de la recompensa (para barras y contadores)
//     render: {                                                  // arte a medida (todo opcional: por defecto se usa /js/art)
//       pack: (id) => planetEl(packs[id], { size: 150 }),        // el planeta necesita sus datos: conviene pasarlo siempre
//       item: ({ kind, id, def }) => avatarEl(id),               // def = entrada del catálogo (findItem); null → arte por defecto
//       chest: (id) => chestEl(id), achievement: (a) => ..., powerup: (id) => ..., mascot: () => ...,
//     },
//     packName: (id) => packs[id].name,
//   });
// La secuencia va por pasos (monedas → gemas → XP con barra → subidas de nivel a pantalla completa → logros →
// misiones → comodines → cofres → objetos → planetas). Se avanza con clic, Intro o Espacio; «Saltar» la cierra.
// Resuelve cuando el jugador termina. NO modifica store.me: tras ella, refresca el jugador desde el servidor.
// Cada subida de nivel enseña lo que da ese nivel (monedas, gemas, comodines, cofres, objetos, planeta), el rango que se
// estrena si toca («¡Nuevo rango: Explorador!», docs/NIVELES.md) y, en la última, el siguiente premio del Camino.
//
//   PrizeArt(premio, { size: 96, animated })   dibujo de un premio del Camino (los de levelPrizes/nextPrize de /shared/levels.js)

import { h, animate, countUp, fmtNumber, fmtSigned, wait, reducedMotion, toNode } from '../core/dom.js';
import { keys } from '../core/keys.js';
import { sfx } from '../audio/sfx.js';
import { particles } from '../fx/particles.js';
import { flash } from '../fx/screen.js';
import { levelFromXp, POWERUPS, CHESTS, MAX_LEVEL } from '/shared/constants.js';
import { findItem, RARITIES } from '/shared/catalog.js';
import { rankUpAt, nextPrize, levelPrizes } from '/shared/levels.js';
import { glyph, iconNode } from './glyphs.js';
import { Button } from './button.js';
import { Currency } from './currency.js';
import { XpBar, levelBadgeSvg, RankMedal, useLevelsCss } from './progress.js';
import { RarityTag, Badge } from './status.js';
import { safeArt } from '../core/art.js';
import { HelpArt, helpDesc, helpEntries, helpName } from './help-prize.js';

// Arte por defecto: si /js/art está cargado (la app lo carga al arrancar) se usa solo; `opts.render` lo sustituye
// pieza a pieza, y si una función devuelve null/undefined se cae aquí y, en último caso, al emoji o marcador.
const POWERUP_ICONS = { fifty: '50-50', freeze: 'copo', double: 'x2', shield: 'escudo', skip: 'saltar' };
const CHEST_ICONS = { wood: 'cofre-madera', silver: 'cofre-plata', gold: 'cofre-oro' };
const DEFAULT_RENDER = {
  item: ({ kind, id, def }) => (kind === 'avatar' ? safeArt('avatarEl', id, { size: 150, animated: true })
    : kind === 'frame' ? safeArt('frameEl', id, { size: 150, animated: true })
    : kind === 'theme' && def?.colors ? h('span.reward-theme', { style: { '--c1': def.colors[1], '--c2': def.colors[2], '--c3': def.colors[3], '--c4': def.colors[4] } })
    : null),
  chest: (id) => safeArt('chestEl', id, { size: 160, animated: true }),
  powerup: (id) => safeArt('icon', POWERUP_ICONS[id], { size: 72 }),
  mascot: () => safeArt('guideEl', { size: 120, mood: 'celebrate', animated: true }),
  // logro: insignia metálica con su emoji/icono y nivel (bronce/plata/oro)
  achievement: (a) => safeArt('badgeEl', a.icon ?? 'logros', TIER_KEYS[a.tier] ?? null, { size: 132, animated: true }),
};
/** Mezcla render del llamante con los de por defecto (cada función: la del llamante y, si no da nada, la de por defecto). */
function withDefaults(render = {}) {
  const out = {};
  for (const k of new Set([...Object.keys(DEFAULT_RENDER), ...Object.keys(render ?? {})])) {
    out[k] = (...a) => { let v = null; try { v = render?.[k]?.(...a) ?? null; } catch (e) { console.warn('[recompensas] render.' + k, e); } return v ?? DEFAULT_RENDER[k]?.(...a) ?? null; };
  }
  return out;
}

const TIER_KEYS = { bronce: 'bronce', plata: 'plata', oro: 'oro', bronze: 'bronce', silver: 'plata', gold: 'oro', 1: 'bronce', 2: 'plata', 3: 'oro' };
const KIND_NAMES = { avatar: 'Avatar', frame: 'Marco', theme: 'Tema', title: 'Título' };
const TIER_NAMES = { bronce: 'Bronce', plata: 'Plata', oro: 'Oro', bronze: 'Bronce', silver: 'Plata', gold: 'Oro', 1: 'Bronce', 2: 'Plata', 3: 'Oro' };

/** ¿El objeto rewards no trae nada que enseñar? */
export function rewardsEmpty(r) {
  if (!r) return true;
  return !(r.coins > 0 || r.gems > 0 || r.xp > 0 || r.levelUps?.length || r.chests?.length || r.items?.length || r.packs?.length
    || r.achievements?.length || r.missions?.length || (r.powerups && Object.values(r.powerups).some((n) => n > 0)) || helpEntries(r.helps).length);
}

/**
 * Tarjeta de recompensa.
 * o: { art: nodo|emoji|glifo, amount (número o texto: '+150', '×2'), title, sub, rarity ('comun'...'legendario'), isNew, size: 'md'|'sm' }
 */
export function RewardCard(o = {}) {
  return h('div', { class: ['reward-card', o.rarity ? `reward-card--${o.rarity}` : null, o.size === 'sm' ? 'reward-card--sm' : null, o.class] },
    o.isNew ? h('span.reward-card__new', Badge({ text: 'Nuevo', variant: 'new' })) : null,
    h('div.reward-card__art', iconNode(o.art ?? 'regalo')),
    o.amount != null ? h('div.reward-card__amount', typeof o.amount === 'number' ? fmtSigned(o.amount) : o.amount) : null,
    o.title ? h('div.reward-card__title', o.title) : null,
    o.rarity && o.showRarity !== false ? RarityTag(o.rarity) : null,
    o.sub ? h('div.reward-card__sub', o.sub) : null);
}

/**
 * Dibujo de un PREMIO del Camino de niveles: recibe un premio de `levelPrizes` / `nextPrize` (/shared/levels.js):
 * { type: 'avatar'|'frame'|'theme'|'title'|'coins'|'gems'|'powerups'|'chest'|'planet', ... } y lo dibuja `prizeEl` (art/ranks.js):
 * siempre un <svg> cuadrado. Si fallara al dibujar, queda el icono del regalo.
 * o: { size = 96 (px | cadena CSS | null = lo decide el CSS), animated = false,
 *      title (texto accesible; sin él es decorativo: ponlo solo si el nombre del premio no está escrito al lado) }
 */
export function PrizeArt(prize, o = {}) {
  if (!prize) return null;
  const size = o.size === undefined ? 96 : o.size;
  // ojo: sin `title`, prizeEl pondría el texto del premio; '' lo deja decorativo y el lector no lo dice dos veces
  return safeArt('prizeEl', prize, { size, animated: !!o.animated, title: o.title || '' }) ?? safeArt('icon', 'regalo', { size });
}

/** Cofre dibujado con CSS (marcador hasta que llegue el arte). id: 'wood' | 'silver' | 'gold' */
export function ChestPlaceholder(id = 'wood') {
  return h('div', { class: ['chest-ph', `chest-ph--${id}`], aria: { hidden: 'true' } }, h('div.chest-ph__lid'), h('div.chest-ph__base'), h('div.chest-ph__lock'));
}

/**
 * Resumen estático en fila (para pantallas de resultados, misiones, tienda...): «🪙 +120  💎 +2  ⚡ +80 XP ...».
 * o: { size: 'sm'|'md', class } → <div class="rchips">
 */
export function RewardChips(rewards = {}, o = {}) {
  const out = [];
  const size = o.size ?? 'md';
  if (rewards.coins > 0) out.push(Currency({ kind: 'coin', value: rewards.coins, size, plain: false }));
  if (rewards.gems > 0) out.push(Currency({ kind: 'gem', value: rewards.gems, size }));
  if (rewards.xp > 0) out.push(Currency({ kind: 'xp', value: rewards.xp, size, label: 'Experiencia' }));
  for (const [id, n] of Object.entries(rewards.powerups ?? {})) if (n > 0) out.push(h('span.chip', iconNode(POWERUPS[id] ? id : 'regalo'), `${POWERUPS[id]?.name ?? id} ×${n}`));
  for (const [kind, n] of helpEntries(rewards.helps)) out.push(h('span.chip', HelpArt(kind, { size: '1.4em' }), `${helpName(kind)} ×${n}`));
  for (const id of rewards.chests ?? []) out.push(h('span.chip', iconNode(CHEST_ICONS[id] ?? 'cofre'), CHESTS[id]?.name ?? 'Cofre'));
  return h('div.rchips', { class: [size === 'sm' ? 'rchips--sm' : null, o.class] }, out);
}

/* ------------------------------------------------------------------ */
/* La secuencia                                                         */
/* ------------------------------------------------------------------ */

function buildSteps(r, o) {
  const steps = [];
  const R = withDefaults(o.render);
  const cardsStep = (kicker, title, cards, extra = {}) => ({ kind: 'cards', kicker, title, cards, ...extra });

  if (r.coins > 0) steps.push({ kind: 'currency', currency: 'coin', amount: r.coins, kicker: 'Has ganado', unit: r.coins === 1 ? 'moneda' : 'monedas' });
  // las gemas suelen venir de logros, del jefe o de subir de nivel: nada de «¡Qué suerte!» (suena a azar); quien
  // las da por azar (ruleta, cofres) puede pasar su propio texto en opts.gemsKicker
  if (r.gems > 0) steps.push({ kind: 'currency', currency: 'gem', amount: r.gems, kicker: o.gemsKicker ?? '¡Gemas para ti!', unit: r.gems === 1 ? 'gema' : 'gemas' });
  if (r.xp > 0) steps.push({ kind: 'xp', amount: r.xp });
  const ups = r.levelUps ?? [];
  ups.forEach((lu, k) => steps.push({ kind: 'level', level: lu.level, rewards: lu.rewards ?? {}, last: k === ups.length - 1 }));
  const ach = r.achievements ?? [];
  for (let i = 0; i < ach.length; i += 3) {
    const group = ach.slice(i, i + 3);
    steps.push(cardsStep(group.length > 1 ? '¡Logros conseguidos!' : '¡Logro conseguido!', group.length === 1 ? group[0].name : `${group.length} logros nuevos`,
      group.map((a) => RewardCard({ art: R.achievement?.(a) ?? a.icon ?? 'logros', ...(group.length === 1 ? { title: a.tier ? `Medalla de ${String(TIER_NAMES[a.tier] ?? a.tier).toLowerCase()}` : 'Logro', sub: a.desc ?? a.description ?? null } : { title: a.name, sub: a.tier ? (TIER_NAMES[a.tier] ?? String(a.tier)) : null }), rarity: { oro: 'legendario', gold: 'legendario', 3: 'legendario', plata: 'raro', silver: 'raro', 2: 'raro' }[a.tier] ?? 'comun', showRarity: false })),
      { sound: 'achievement', burst: true }));
  }
  const mis = r.missions ?? [];
  if (mis.length) {
    steps.push(cardsStep(mis.length > 1 ? '¡Misiones completadas!' : '¡Misión completada!', mis.length === 1 ? (mis[0].name ?? mis[0].title ?? mis[0].text ?? 'Misión') : `${mis.length} misiones`,
      mis.slice(0, 4).map((m) => RewardCard({ art: m.icon ?? 'misiones', title: mis.length === 1 ? '¡Bien hecho!' : (m.name ?? m.title ?? m.text ?? 'Misión'), size: mis.length > 2 ? 'sm' : 'md' })), { sound: 'achievement' }));
  }
  const pw = Object.entries(r.powerups ?? {}).filter(([, n]) => n > 0);
  if (pw.length) {
    steps.push(cardsStep('Para tus partidas', pw.length === 1 ? 'Comodín nuevo' : 'Comodines nuevos',
      pw.map(([id, n]) => RewardCard({ art: R.powerup?.(id) ?? POWERUPS[id]?.icon ?? 'regalo', amount: `×${n}`, title: POWERUPS[id]?.name ?? id, sub: POWERUPS[id]?.desc, size: pw.length > 2 ? 'sm' : 'md' })), { sound: 'powerup' }));
  }
  const helps = helpEntries(r.helps);
  if (helps.length) {
    steps.push(cardsStep('Para tus crucigramas', helps.length === 1 && helps[0][1] === 1 ? 'Ayuda nueva' : 'Ayudas nuevas',
      helps.map(([kind, n]) => RewardCard({ art: HelpArt(kind), amount: `×${n}`, title: helpName(kind), sub: helpDesc(kind), size: helps.length > 2 ? 'sm' : 'md' })), { sound: 'powerup' }));
  }
  const chests = r.chests ?? [];
  if (chests.length) {
    steps.push(cardsStep('¡A tu colección!', chests.length === 1 ? (CHESTS[chests[0]]?.name ?? 'Cofre') : `${chests.length} cofres`,
      chests.map((id) => RewardCard({ art: R.chest?.(id) ?? ChestPlaceholder(id), title: chests.length === 1 ? '¡Cofre nuevo!' : (CHESTS[id]?.name ?? 'Cofre'), sub: 'Ábrelo en «Cofres»', rarity: { wood: 'comun', silver: 'raro', gold: 'legendario' }[id], showRarity: false })),
      { sound: 'unlock', burst: true }));
  }
  for (const it of r.items ?? []) {
    const def = findItem(it.kind, it.id);
    const rarity = def?.rarity ?? 'comun';
    steps.push({
      kind: 'item', kicker: `¡${KIND_NAMES[it.kind] ?? 'Objeto'} nuevo!`, title: def?.name ?? it.id, rarity,
      art: R.item?.({ ...it, def }) ?? (it.kind === 'title' ? 'corona' : it.kind === 'avatar' ? 'perfil' : 'mochila'),
      text: it.duplicate ? 'Ya lo tenías: se convierte en monedas.' : `Equípalo en tu colección.`,
    });
  }
  // planetas: los que trae r.packs y los que se abren al subir de nivel (vienen dentro de levelUps[].rewards.packs)
  const packIds = [...new Set([...(r.packs ?? []), ...(r.levelUps ?? []).flatMap((lu) => lu?.rewards?.packs ?? [])])];
  for (const id of packIds) {
    steps.push({ kind: 'item', kicker: '¡Planeta desbloqueado!', title: o.packName?.(id) ?? 'Planeta nuevo', rarity: 'legendario', art: R.pack?.(id) ?? 'planeta', text: 'Ya puedes jugar con sus preguntas.', big: true, sound: 'unlock' });
  }
  return steps;
}

/**
 * Presenta `rewards` por pasos animados a pantalla completa. Devuelve Promise<boolean> (false si no había nada).
 * opts: { before: { xp, coins, gems }, render: { item, pack, chest, achievement, powerup, mascot }, packName(id),
 *         packs (lista de GET /api/packs, opcional: con ella «siguiente premio» nombra el planeta de nivel),
 *         title ('¡Recompensas!'), finalLabel ('¡Genial!'), skippable=true, onStep(step, i, total),
 *         gemsKicker ('¡Gemas para ti!': rótulo del paso de gemas; p. ej. '¡Qué suerte!' en ruleta y cofres),
 *         signal (AbortSignal: al abortarse la secuencia se cierra al momento, sin sonidos, y la promesa resuelve true) }
 */
export function showRewards(rewards, opts = {}) {
  if (rewardsEmpty(rewards)) return Promise.resolve(false);
  const steps = buildSteps(rewards, opts);
  if (steps.some((st) => st.kind === 'level')) useLevelsCss();
  const before = { xp: 0, coins: 0, gems: 0, ...(opts.before ?? {}) };

  return new Promise((resolve) => {
    const prevFocus = document.activeElement;
    const coinsC = Currency({ kind: 'coin', value: before.coins, compact: true });
    const gemsC = Currency({ kind: 'gem', value: before.gems, compact: true });
    const wallet = h('div.rewards__wallet', coinsC, gemsC);
    const stage = h('div.rewards__stage', { aria: { live: 'polite' } });
    const dots = h('div.rewards__dots', { aria: { hidden: 'true' } }, steps.map(() => h('i')));
    const nextBtn = Button({ label: 'Continuar', size: 'lg', sound: false, onClick: () => advance() });
    const hint = h('div.rewards__hint', 'Toca la pantalla o pulsa Intro');
    const skip = opts.skippable === false || steps.length < 3 ? null : Button({ label: 'Saltar', variant: 'ghost', size: 'sm', class: 'rewards__skip', sound: 'back', onClick: (e) => { e.stopPropagation(); finish(); } });
    const el = h('div.rewards', { role: 'dialog', tabindex: '-1', aria: { modal: 'true', label: opts.title ?? 'Recompensas' } },
      h('div.rewards__rays', { aria: { hidden: 'true' } }), skip, wallet, stage, h('div.rewards__foot', nextBtn, steps.length > 1 ? dots : null, hint));

    let i = -1, busy = false, done = false, skipWait = null, ctrl = new AbortController();
    const app = document.getElementById('app');
    const popLayer = keys.pushLayer();
    keys.bind({ Enter: () => advance(), ' ': () => advance(), Escape: () => { if (skip) finish(); } });

    el.addEventListener('click', (e) => { if (e.target.closest('button')) return; advance(); });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') { // trampa de foco mínima: solo hay 1-2 botones
        const f = [skip, nextBtn].filter(Boolean); const a = document.activeElement; const idx = f.indexOf(a);
        e.preventDefault(); f[(idx + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
      }
    });

    function finish() {
      if (done) return; done = true;
      ctrl.abort(); popLayer();
      app?.removeAttribute('inert');
      particles.clear();
      animate(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'in' }).finished.then(() => {
        el.remove();
        try { if (prevFocus?.isConnected) prevFocus.focus({ preventScroll: true }); } catch { /* */ }
        resolve(true);
      });
    }
    // cierre desde fuera (p. ej. la sala online pasa a otra fase): inmediato y sin el clic de «Continuar»
    if (opts.signal) {
      if (opts.signal.aborted) queueMicrotask(finish);
      else opts.signal.addEventListener('abort', () => finish(), { once: true, signal: ctrl.signal });
    }

    function advance() {
      if (done) return;
      if (busy) { skipWait?.(); return; }      // un toque durante la animación la acelera
      if (i >= steps.length - 1) { sfx.play('click'); finish(); return; }
      sfx.play('click');
      show(i + 1);
    }

    /** espera que se puede saltar con un toque */
    const pause = (ms) => new Promise((res) => { if (reducedMotion()) return res(); const t = setTimeout(done2, ms); function done2() { clearTimeout(t); skipWait = null; res(); } skipWait = done2; });

    async function show(n) {
      i = n; busy = true;
      const st = steps[n];
      opts.onStep?.(st, n, steps.length);
      [...dots.children].forEach((d, k) => { d.classList.toggle('is-on', k === n); d.classList.toggle('is-past', k < n); });
      nextBtn.setLabel(n === steps.length - 1 ? (opts.finalLabel ?? '¡Genial!') : 'Continuar');
      nextBtn.style.visibility = 'hidden'; hint.style.visibility = 'hidden';
      el.classList.toggle('has-rays', st.kind === 'level' || st.kind === 'item' || !!st.burst);
      if (stage.childNodes.length && !reducedMotion()) await animate(stage, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.9)' }], { duration: 140, easing: 'in' }).finished;
      stage.replaceChildren();
      stage.classList.remove('rewards__stage--prize');
      animate(stage, [{ opacity: 1, transform: 'none' }], { duration: 1 });
      try { await RUN[st.kind](st); } catch (e) { if (e?.name !== 'AbortError') console.error('[rewards]', e); }
      if (done) return;
      busy = false; skipWait = null;
      nextBtn.style.visibility = ''; hint.style.visibility = '';
      animate(nextBtn, [{ opacity: 0, transform: 'translateY(18px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'spring' });
      try { nextBtn.focus({ preventScroll: true }); } catch { /* */ }
    }

    const pop = (node, delay = 0, o = {}) => animate(node, [{ opacity: 0, transform: 'scale(.4) translateY(20px)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay, easing: 'spring', fill: 'backwards', ...o });
    const head = (kicker, title) => [kicker ? h('div.rewards__kicker', kicker) : null, title ? h('div.rewards__title', title) : null];

    const RUN = {
      async currency(st) {
        const counter = st.currency === 'coin' ? coinsC : gemsC;
        const num = h('span', '0');
        const big = h('div', { class: ['rewards__big', `rewards__big--${st.currency}`] }, glyph(st.currency), h('span.rewards__amount', h('span', '+'), num));
        const kicker = h('div.rewards__kicker', st.kicker);
        const unit = h('div.rewards__text', st.unit);
        stage.append(kicker, big, unit);
        pop(big); animate(kicker, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
        sfx.play(st.currency === 'coin' ? 'coinRain' : 'gem');
        if (st.currency === 'coin' && st.amount >= 100) particles.coinRain({ count: Math.min(46, 12 + Math.round(st.amount / 12)) });
        await Promise.all([countUp(num, 0, st.amount, Math.min(1500, 500 + st.amount * 3)), pause(650)]);
        animate(big, [{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 320, fill: 'none' });
        await counter.collect(big.firstChild, st.amount);
        await pause(200);
      },
      async xp(st) {
        const num = h('span', '0');
        const big = h('div.rewards__big.rewards__big--xp', glyph('bolt'), h('span.rewards__amount', h('span', '+'), num, h('span', { style: { fontSize: '.5em', marginLeft: '.25em' } }, 'XP')));
        const bar = XpBar({ totalXp: before.xp, size: 'lg', class: 'rewards__xp' });
        stage.append(h('div.rewards__kicker', 'Experiencia'), big, bar);
        pop(big); pop(bar, 140);
        sfx.play('xp');
        await Promise.all([countUp(num, 0, st.amount, 800), pause(700)]);
        await particles.flyCoins(big.firstChild, bar.badgeEl, { kind: 'xp', count: Math.min(12, 4 + Math.round(st.amount / 25)), size: 26 });
        await bar.animateTo(before.xp + st.amount, {
          msPerLevel: 850,
          onLevelUp: async () => { sfx.play('combo', { level: 6 }); particles.starBurst(bar.badgeEl, { count: 10, color: '#B58CFF' }); await pause(380); },
        });
        const info = levelFromXp(before.xp + st.amount);
        const coming = info.xpToNext > 0 ? nextPrize(info.level) : null;
        if (info.xpToNext > 0) stage.append(h('div.rewards__text', `Te faltan ${fmtNumber(info.xpToNext - info.xpInLevel)} de experiencia para el nivel ${info.level + 1}${coming ? `: ${coming.text}` : ''}`));
        await pause(350);
      },
      async level(st) {
        const lr = st.rewards ?? {};
        // rango nuevo (niveles 10, 20… 90): la insignia del rango ocupa el sitio de la roseta y lo dice el rótulo
        const rank = rankUpAt(st.level);
        const rankArt = rank ? RankMedal(st.level, { size: null, animated: true }) : null;       // sin número: el rótulo lo taparía, y el nivel lo dice el texto
        if (rankArt) rankArt.classList.add('levelup__badge');
        const badge = rankArt
          ? h('div.levelup.levelup--rank', h('div.levelup__burst'), rankArt, h('span.levelup__ribbon', '¡Rango nuevo!'))
          : h('div.levelup', h('div.levelup__burst'), (() => { const s = levelBadgeSvg(); s.setAttribute('class', 'levelup__badge'); return s; })(), h('span.levelup__num', String(st.level)), h('span.levelup__ribbon', '¡Nivel nuevo!'));
        const mascot = withDefaults(opts.render).mascot();
        // El premio principal del nivel (docs/NIVELES.md §2.1), en grande: es lo que el niño venía persiguiendo en el Camino.
        // Solo si de verdad lo ha recibido ahora (un cosmético que ya tenía o un planeta apagado no vienen en `rewards`);
        // las bolsas de monedas y de gemas ya se ven en sus contadores.
        const main = levelPrizes(st.level, { packs: opts.packs })?.main ?? null;
        const got = !main ? false
          : ['avatar', 'frame', 'theme', 'title'].includes(main.type) ? (lr.items ?? []).some((it) => it.kind === main.kind && it.id === main.id)
            : main.type === 'planet' ? !!main.packId && (lr.packs ?? []).includes(main.packId)
              : main.type === 'chest' ? (lr.chests ?? []).includes(main.chest)
                : main.type === 'powerups' ? Object.keys(main.powerups ?? {}).every((id) => (lr.powerups?.[id] ?? 0) >= main.powerups[id]) : false;
        const hero = got
          ? h('div.rewards__prize', h('span.rewards__prize-art', { aria: { hidden: 'true' } }, PrizeArt(main, { size: null, animated: true })),
            h('span', h('small', 'Tu premio'), h('b', main.text)))
          : null;
        const isHero = { item: (it) => got && it.kind === main.kind && it.id === main.id, pack: (id) => got && main.type === 'planet' && id === main.packId };
        let heroChest = got && main.type === 'chest' ? main.chest : null;          // un solo cofre va en grande; si el nivel diera dos iguales, el otro sigue en su pastilla
        const chips = [];
        if (lr.coins > 0) chips.push(Currency({ kind: 'coin', value: lr.coins, size: 'md' }));
        if (lr.gems > 0) chips.push(Currency({ kind: 'gem', value: lr.gems, size: 'md' }));
        for (const [id, n] of Object.entries(got && main.type === 'powerups' ? {} : lr.powerups ?? (lr.powerup ? { [lr.powerup]: 1 } : {}))) if (n > 0) chips.push(h('span.chip', iconNode(POWERUPS[id] ? id : 'regalo'), `${POWERUPS[id]?.name ?? id} ×${n}`));
        for (const id of lr.chests ?? (lr.chest ? [lr.chest] : [])) if (id === heroChest) heroChest = null; else chips.push(h('span.chip', iconNode(CHEST_ICONS[id] ?? 'cofre'), CHESTS[id]?.name ?? 'Cofre'));
        for (const it of lr.items ?? []) {
          if (isHero.item(it)) continue;
          const def = findItem(it.kind, it.id);
          const art = it.kind === 'avatar' || it.kind === 'frame' ? PrizeArt({ type: it.kind, kind: it.kind, id: it.id }, { size: null }) : null;
          chips.push(h('span.chip.chip--accent', art, `${KIND_NAMES[it.kind] ?? 'Objeto'}: ${def?.name ?? it.id}`));
        }
        for (const id of lr.packs ?? []) if (!isHero.pack(id)) chips.push(h('span.chip.chip--accent', iconNode('planeta'), opts.packName?.(id) ?? 'Planeta nuevo'));
        const row = chips.length ? h('div.row.row--wrap.row--center', { style: { gap: '1rem 1.2rem', marginTop: '.6rem' } }, chips) : null;
        const top = st.level >= MAX_LEVEL;                     // el final del Camino no es un nivel más
        const title = h('div.rewards__title', rank ? `¡Nuevo rango: ${rank.name}!` : top ? `¡Nivel ${st.level}: fin del Camino!` : `¡Has subido al nivel ${st.level}!`);
        const sub = rank ? h('div.rewards__text', `Has subido al nivel ${st.level}. ¡Estrenas insignia!`) : top ? h('div.rewards__text', '¡Lo has conseguido todo, Leyenda de la galaxia!') : null;
        if (hero) { badge.classList.add('levelup--with-prize'); stage.classList.add('rewards__stage--prize'); }
        // el siguiente premio del Camino, solo en la última subida (si se suben varios niveles de golpe)
        const coming = st.last ? nextPrize(st.level, { packs: opts.packs }) : null;
        const next = coming
          ? h('div.rewards__next', h('span.rewards__next-art', { aria: { hidden: 'true' } }, PrizeArt(coming, { size: null })),
            h('span', h('small', `Siguiente premio · nivel ${coming.level}`), h('b', coming.text)))
          : null;
        // ojo: Element.append convierte null en el texto «null»; solo se añaden los nodos que existen
        stage.append(...[mascot ? h('div.rewards__mascot', { aria: { hidden: 'true' } }, toNode(mascot)) : null, badge, title, sub, hero, row, next].filter(Boolean));
        sfx.play('levelUp');
        flash({ color: '#fff', opacity: 0.55, duration: 500 });
        animate(badge, [{ opacity: 0, transform: 'scale(.1) rotate(-200deg)' }, { opacity: 1, transform: 'scale(1.18) rotate(8deg)', offset: 0.6 }, { opacity: 1, transform: 'none' }], { duration: 820, easing: 'out' });
        animate(title, [{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 420, easing: 'spring', fill: 'backwards' });
        if (sub) animate(sub, [{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: 560, fill: 'backwards' });
        if (hero) { animate(hero, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.08)', offset: 0.7 }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 620, easing: 'out', fill: 'backwards' }); setTimeout(() => { if (!done && hero.isConnected) particles.starBurst(hero.firstChild, { count: 10, power: 0.8 }); }, 900); }
        if (row) pop(row, hero ? 900 : 700);
        if (next) animate(next, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: hero ? 1200 : 1000, easing: 'out', fill: 'backwards' });
        setTimeout(() => { if (!done) { particles.confetti({ count: 120 }); particles.fireworks({ bursts: 4 }); } }, 380);
        await pause(1300);
        if (lr.coins > 0) coinsC.collect(row?.firstChild ?? badge, lr.coins);
        if (lr.gems > 0) gemsC.collect(row?.children[lr.coins > 0 ? 1 : 0] ?? badge, lr.gems);
        await pause(500);
      },
      async cards(st) {
        const cards = h('div.rewards__cards', st.cards);
        stage.append(...head(st.kicker, st.title).filter(Boolean), cards);
        sfx.play(st.sound ?? 'achievement');
        st.cards.forEach((c, k) => {
          animate(c, [{ opacity: 0, transform: 'translateY(60px) scale(.5) rotate(-8deg)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: 120 + k * 150, easing: 'spring', fill: 'backwards' });
          if (st.burst) setTimeout(() => { if (!done && c.isConnected) particles.starBurst(c, { count: 8, power: 0.8 }); }, 420 + k * 150);
        });
        await pause(600 + st.cards.length * 150);
      },
      async item(st) {
        const color = RARITIES[st.rarity]?.color ?? '#fff';
        const art = h('div.reward-card__art', { style: { width: st.big ? 'clamp(9rem, 34vw, 13rem)' : 'clamp(7.5rem, 28vw, 10.5rem)', height: st.big ? 'clamp(9rem, 34vw, 13rem)' : 'clamp(7.5rem, 28vw, 10.5rem)', fontSize: st.big ? '8rem' : '6rem', '--rar': color } }, iconNode(st.art));
        const tag = RarityTag(st.rarity);
        const title = h('div.rewards__title', st.title);
        stage.append(...[h('div.rewards__kicker', st.kicker), art, title, st.big ? null : tag, st.text ? h('div.rewards__text', st.text) : null].filter(Boolean));
        // anticipación: aparece pequeño, tiembla... y ¡pum!
        if (!reducedMotion()) {
          sfx.play('chestDrum');
          title.style.opacity = '0'; tag.style.opacity = '0';
          await animate(art, [
            { opacity: 0, transform: 'scale(.2)', filter: 'brightness(0) blur(6px)' },
            { opacity: 1, transform: 'scale(.55) rotate(-6deg)', filter: 'brightness(0) blur(2px)', offset: 0.25 },
            { transform: 'scale(.6) rotate(6deg)', filter: 'brightness(0)', offset: 0.45 },
            { transform: 'scale(.66) rotate(-6deg)', filter: 'brightness(0)', offset: 0.65 },
            { transform: 'scale(.72) rotate(5deg)', filter: 'brightness(0)', offset: 0.85 },
            { opacity: 1, transform: 'scale(.76)', filter: 'brightness(0)' },
          ], { duration: 1050, easing: 'linear', fill: 'both' }).finished;
          if (done) return;
          flash({ color, opacity: 0.5, duration: 450 });
          animate(art, [{ transform: 'scale(.76)', filter: 'brightness(3)' }, { transform: 'scale(1.2)', filter: 'brightness(1.4)', offset: 0.4 }, { transform: 'scale(1)', filter: 'none' }], { duration: 560, easing: 'out', fill: 'both' });
          title.style.opacity = ''; tag.style.opacity = '';
          pop(title, 80); pop(tag, 200);
        }
        sfx.play(st.sound ?? 'chestOpen');
        particles.starBurst(art, { count: st.rarity === 'legendario' ? 22 : 14, power: st.rarity === 'legendario' ? 1.4 : 1, color });
        if (st.rarity === 'legendario' || st.rarity === 'epico') particles.confetti({ count: 90 });
        await pause(700);
      },
    };

    (document.getElementById('overlay-root') ?? document.body).appendChild(el);
    app?.setAttribute('inert', '');
    animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 240 });
    el.focus({ preventScroll: true });
    void wait;
    show(0);
  });
}
