// TriviGalaxia — COFRES · #/cofres
//
// Tus cofres por tipo (madera, plata, oro) y su APERTURA: el cofre tiembla, se abre con un destello y el botín sale
// pieza a pieza, en el orden de `contents` que manda el servidor. Se pueden abrir varios seguidos sin salir.
//
//   .cof
//     ScreenHeader                         (acción: «Tienda»)
//     .cof-talk                            Lumi + frase  ·  o  .cof-empty (no queda ninguno: cómo conseguir más)
//     .cof-grid                            3 tarjetas .cof-type: arte, cuántos tienes, «Abrir», qué puede tocar
//   Apertura (css .cof-open, dentro de un modal del sistema): .cof-open__chest → .cof-open__loot (RewardCard por pieza)
//
// Datos: GET /api/inventory (chests[]) · GET /api/shop (chests[].loot / howTo / price y packs para pintar planetas)
//        POST /api/inventory/chests/:id/open → { contents[], rewards, wallet }. Nada se sortea ni se calcula aquí.

import { h, useCss, fx, wait, fmtNumber, plural, animate, reducedMotion } from '/js/core/dom.js';
import { Panel, Button, LinkButton, ScreenHeader, SpeechBubble, Skeleton, RewardCard, openModal, showRewards, rewardsEmpty } from '/js/ui/index.js';
import { HelpArt } from '/js/ui/help-prize.js';
import { createGuide, chestEl, icon, coinEl, gemEl, avatarEl, frameEl, planetEl, emptyStateEl } from '/js/art/index.js';
import { line } from '/js/art/guias/frases/index.js';
import { control, onControl } from '/js/core/control.js';
import { POWERUPS } from '/shared/constants.js';
import { findItem } from '/shared/catalog.js';
import { emoteMovido } from '/js/views/coleccion/dibujo.js';
import { emoteNews } from '/js/online/emote-news.js';
import { cofreHonesto } from './tienda/piezas.js';
import { CHEST_ORDER, chestName, pl, KIND_NAMES, snapshot, applyWallet, installNavBadges, loadError, guardModal } from './inicio/comun.js';

const TONE = { wood: 'madera', silver: 'plata', gold: 'oro' };
const HOW_FALLBACK = {
  get wood() { return control.modeOn('wheel') ? 'Se gana con las misiones diarias, al subir de nivel y en la ruleta.' : 'Se gana con las misiones diarias y al subir de nivel.'; },
  silver: 'Se compra en la tienda con monedas.',
  gold: 'Se compra en la tienda con gemas y es el premio del día 7.',
};
const lootIcon = (line) => (/moneda/i.test(line) ? 'moneda' : /gema/i.test(line) ? 'gema' : /comod/i.test(line) ? 'x2' : /planeta/i.test(line) ? 'planeta' : /legendari/i.test(line) ? 'corona' : 'mochila');

/** Suma dos objetos `rewards` (para el resumen final de varios cofres). */
function mergeRewards(a, b) {
  if (!a) return structuredClone(b ?? {});
  const out = { ...a };
  for (const k of ['coins', 'gems', 'xp']) out[k] = (a[k] ?? 0) + (b?.[k] ?? 0);
  for (const k of ['levelUps', 'chests', 'items', 'packs', 'achievements', 'missions']) out[k] = [...(a[k] ?? []), ...(b?.[k] ?? [])];
  if (a.emotes || b?.emotes) out.emotes = [...(a.emotes ?? []), ...(b?.emotes ?? [])];
  out.powerups = { ...(a.powerups ?? {}) };
  for (const [id, n] of Object.entries(b?.powerups ?? {})) out.powerups[id] = (out.powerups[id] ?? 0) + n;
  if (a.helps || b?.helps) { out.helps = { ...a.helps }; for (const [id, n] of Object.entries(b?.helps ?? {})) out.helps[id] = (out.helps[id] ?? 0) + n; }
  return out;
}

/** Suma al acumulado `seen` lo que ya se ha enseñado pieza a pieza en la ventana del cofre. */
function addSeen(seen, contents) {
  for (const c of contents ?? []) {
    if (c.type === 'coins') seen.coins += c.amount ?? 0;
    else if (c.type === 'gems') seen.gems += c.amount ?? 0;
    else if (c.type === 'powerup') seen.powerups[c.id] = (seen.powerups[c.id] ?? 0) + (c.qty ?? 1);
    else if (c.type === 'item') { if (c.duplicate) seen.coins += c.coins ?? 0; else seen.items.push(`${c.kind}:${c.id}`); }
    else if (c.type === 'pack') seen.packs.push(c.id);
    else if (c.type === 'help') { seen.helps ??= {}; seen.helps[c.id] = (seen.helps[c.id] ?? 0) + (c.qty ?? 1); }
  }
  return seen;
}
/** Lo que queda de `total` quitando lo ya celebrado en el cofre: logros, subidas de nivel, misiones… y sus monedas. */
function notSeenYet(total, seen) {
  const out = { ...total };
  out.coins = Math.max(0, (total.coins ?? 0) - seen.coins);
  out.gems = Math.max(0, (total.gems ?? 0) - seen.gems);
  out.powerups = {};
  for (const [id, n] of Object.entries(total.powerups ?? {})) { const left = n - (seen.powerups[id] ?? 0); if (left > 0) out.powerups[id] = left; }
  const items = [...seen.items];
  out.items = (total.items ?? []).filter((it) => { const i = items.indexOf(`${it.kind}:${it.id}`); if (i < 0) return true; items.splice(i, 1); return false; });
  out.packs = (total.packs ?? []).filter((id) => !seen.packs.includes(id));
  if (total.helps) { out.helps = {}; for (const [id, n] of Object.entries(total.helps)) { const left = n - (seen.helps?.[id] ?? 0); if (left > 0) out.helps[id] = left; } }
  return out;
}

export default async function cofres(ctx) {
  await useCss('/css/views/cofres.css');
  const { api, session, sfx } = ctx;
  installNavBadges();

  let chests = [];           // GET /api/inventory → chests[]
  let shop = null;           // GET /api/shop (puede faltar: solo aporta textos y planetas)
  let shown = false;
  let opening = false;       // hay una sesión de apertura en marcha
  const lumi = createGuide({ size: '100%', mood: 'idle' });
  ctx.onCleanup(() => lumi.destroy());
  const bubble = SpeechBubble({ text: '¡A ver qué hay dentro!', tail: 'left' });

  const head = ScreenHeader({
    title: 'Cofres', icon: 'cofre-oro', back: '/inicio',
    actions: [Button({ label: 'Tienda', icon: 'tienda', variant: 'secondary', size: 'md', href: '#/tienda', ariaLabel: 'Conseguir más cofres en la tienda', attrs: { 'data-focus-key': 'cof-tienda' } })],
  });
  const body = h('div.cof__body', skeleton());
  const el = h('section.view--wide.cof', head, body);

  function skeleton() {
    return h('div', { aria: { busy: 'true', label: 'Cargando tus cofres' } },
      Skeleton({ variant: 'block', height: '5rem' }),
      h('div.cof-grid', { style: { marginTop: 'var(--sp-4)' } }, [0, 1, 2].map(() => Skeleton({ variant: 'block', height: '22rem' }))));
  }

  const byType = (type) => chests.filter((c) => c.type === type);
  const shopChest = (type) => { const c = shop?.chests?.find((x) => x.id === type); return c ? cofreHonesto(c, shop.packs) : null; };

  /* ================================================================ */
  /* Tarjeta de un tipo de cofre                                        */
  /* ================================================================ */
  const cards = new Map();

  function typeCard(type) {
    const info = shopChest(type);
    const art = h('div.cof-type__art', { aria: { hidden: 'true' } });
    const count = h('span.cof-type__count');
    const action = h('div.cof-type__action');
    const loot = info?.loot?.length
      ? h('div.cof-type__loot', h('h3', 'Puede tocar'), h('ul', info.loot.map((line) => h('li', icon(lootIcon(line), { size: 18 }), h('span', String(line).replace(/(\d) %/g, '$1\u00a0%'))))))
      : null;
    const card = Panel({ pad: 'sm', class: ['cof-type', `cof-type--${TONE[type]}`], aria: { label: chestName(type) } },
      h('div.cof-type__top', art, h('div.cof-type__head', h('h2.cof-type__name', chestName(type)), count)),
      action, loot);
    cards.set(type, { card, art, count, action });
    paintCard(type);
    return card;
  }

  function paintCard(type) {
    const c = cards.get(type); if (!c) return;
    const n = byType(type).length, info = shopChest(type);
    c.card.classList.toggle('is-empty', n === 0);
    c.art.replaceChildren(chestEl(type, { size: null, animated: n > 0 }));
    c.count.replaceChildren(n > 0 ? h('strong', `×${n}`) : 'No tienes ninguno');
    c.count.classList.toggle('is-some', n > 0);
    if (n > 0) {
      const btn = Button({
        label: '¡Abrir!', icon: 'candado-abierto', size: 'lg', block: true, shine: true, sound: 'clickBig', class: 'cof-type__open',
        ariaLabel: `Abrir un ${chestName(type).toLowerCase()}. Tienes ${n}`, attrs: { 'data-focus-key': `cof-abrir-${type}` },
        onClick: () => { openSession(type); },
      });
      c.action.replaceChildren(btn);
    } else {
      const how = type === 'wood' ? HOW_FALLBACK.wood : info?.howTo ?? HOW_FALLBACK[type];      // el de madera nombra la ruleta solo si está encendida
      const price = info?.price;
      c.action.replaceChildren(
        h('p.cof-type__how', how),
        price ? LinkButton({ label: 'Ir a la tienda', href: '#/tienda', class: 'cof-type__shop' })
          : type === 'wood' ? LinkButton({ label: 'Ver mis misiones', href: '#/misiones', class: 'cof-type__shop' }) : null);
    }
  }

  /* ================================================================ */
  /* Pintar la pantalla                                                 */
  /* ================================================================ */
  const topHost = h('div.cof-top');

  onControl(ctx, () => { if (!chests.length && topHost.isConnected) paintTop(); });
  function paintTop() {
    const total = chests.length;
    if (total > 0) {
      const gold = byType('gold').length;
      bubble.setText(total === 1 ? `¡Tienes un cofre sin abrir! ${line('reward', '¿Qué habrá dentro?')}`
        : gold ? `¡Tienes ${total} cofres! El de oro esconde los mejores premios…` : `¡Tienes ${total} cofres sin abrir! ¿Cuál abrimos primero?`);
      if (!shown) bubble.classList.remove('anim-pop-in');
      lumi.setMood('surprised', 2600);
      if (!topHost.querySelector('.cof-talk')) topHost.replaceChildren(h('div.cof-talk', h('div.cof-talk__lumi', lumi.el), bubble));
      return;
    }
    topHost.replaceChildren(h('div.cof-empty', { role: 'status' },
      h('div.cof-empty__art', { aria: { hidden: 'true' } }, emptyStateEl('coleccion', { size: null, animated: true })),
      h('div.cof-empty__text',
        h('h2', 'No te quedan cofres por abrir'),
        h('p', `¡Pero hay muchas formas de conseguir más! Completa las 3 misiones del día, ${control.modeOn('wheel') ? 'gira la ruleta, ' : ''}sube de nivel, llega al día 7 del calendario… o pásate por la tienda.`),
        h('div.cof-empty__actions',
          Button({ label: 'Ver misiones', icon: 'misiones', size: 'md', href: '#/misiones', attrs: { 'data-autofocus': '' } }),
          control.modeOn('wheel') ? Button({ label: 'Ruleta', icon: 'ruleta', size: 'md', variant: 'secondary', href: '#/ruleta' }) : null))));
  }

  function paint() {
    cards.clear();
    const grid = h('div.cof-grid', CHEST_ORDER.map((t) => typeCard(t)));
    paintTop();
    body.replaceChildren(topHost, grid);
    fx.stagger([topHost, ...grid.children], { step: 70 });
  }
  function repaintCounts() { for (const t of CHEST_ORDER) paintCard(t); paintTop(); }

  /* ================================================================ */
  /* Piezas del botín                                                   */
  /* ================================================================ */
  let emoteVivo = null;            // el que haya salido: al cerrar la ventana o salir otro, deja de moverse
  function lootCard(c) {
    if (c.type === 'coins') return { node: RewardCard({ art: coinEl({ size: null, animated: true }), amount: `+${fmtNumber(c.amount)}`, title: pl(c.amount, 'moneda', 'monedas'), size: 'sm' }), sound: 'coin', power: 0.8 };
    if (c.type === 'gems') return { node: RewardCard({ art: gemEl({ size: null, animated: true }), amount: `+${fmtNumber(c.amount)}`, title: pl(c.amount, 'gema', 'gemas'), size: 'sm', class: 'cof-card--gem' }), sound: 'gem', power: 1 };
    if (c.type === 'powerup') return { node: RewardCard({ art: icon(c.id, { size: null }), amount: `×${c.qty ?? 1}`, title: POWERUPS[c.id]?.name ?? 'Comodín', sub: 'Comodín', size: 'sm' }), sound: 'pop', power: 0.8 };
    if (c.type === 'item') {
      const def = findItem(c.kind, c.id);
      const art = c.kind === 'avatar' ? avatarEl(c.id, { size: null })
        : c.kind === 'frame' ? frameEl(c.id, { size: null })
          : c.kind === 'theme' && def?.colors ? h('span.reward-theme', { style: { '--c1': def.colors[1], '--c2': def.colors[2], '--c3': def.colors[3], '--c4': def.colors[4] } })
            : icon(c.kind === 'title' ? 'corona' : 'mochila', { size: null });
      const kind = KIND_NAMES[c.kind] ?? 'Objeto';
      const big = c.rarity === 'legendario' || c.rarity === 'epico';
      if (c.duplicate) {
        return {
          node: RewardCard({ art, title: c.name ?? def?.name ?? kind, rarity: c.rarity, size: 'sm', class: 'cof-card--dup', sub: h('span.cof-dup', 'Repetido', h('span.cof-dup__arrow', { aria: { hidden: 'true' } }, '→'), h('b', icon('moneda', { size: 16 }), `+${fmtNumber(c.coins ?? 0)}`)) }),
          sound: 'coin', power: 0.9,
        };
      }
      return { node: RewardCard({ art, title: c.name ?? def?.name ?? kind, rarity: c.rarity, isNew: true, sub: kind, size: 'sm', class: 'cof-card--new' }), sound: big ? 'levelUp' : 'unlock', power: big ? 1.8 : 1.2, big: true };
    }
    if (c.type === 'pack') {
      const p = shop?.packs?.find((x) => x.id === c.id);
      const art = p ? planetEl({ id: p.id, colors: p.colors, style: p.style }, { size: null, animated: true, face: true }) : icon('planeta', { size: null });
      return { node: RewardCard({ art, title: c.name ?? p?.name ?? 'Planeta', rarity: 'legendario', showRarity: false, isNew: true, sub: '¡Planeta nuevo!', size: 'sm', class: 'cof-card--new cof-card--pack' }), sound: 'levelUp', power: 2, big: true };
    }
    if (c.type === 'help') return { node: RewardCard({ art: HelpArt(c.id, { size: '100%' }), amount: `×${c.qty ?? 1}`, title: c.name, sub: 'Para crucigramas', size: 'sm' }), sound: 'pop', power: 0.8 };
    if (c.type === 'emote') {
      emoteVivo?.destroy(); emoteVivo = emoteMovido(c.id, { size: null });
      return { node: RewardCard({ art: h('span.em-burbuja.cof-emote', emoteVivo), title: c.name, rarity: c.rarity, isNew: true, sub: '¡Emote nuevo!', size: 'sm', class: 'cof-card--new' }), sound: 'levelUp', power: 1.8, big: true };
    }
    return { node: RewardCard({ art: 'regalo', title: 'Sorpresa', size: 'sm' }), sound: 'pop', power: 0.8 };
  }
  const lootLabel = (c) => (c.type === 'coins' ? plural(c.amount, 'moneda', 'monedas') : c.type === 'gems' ? plural(c.amount, 'gema', 'gemas')
    : c.type === 'powerup' ? `${c.qty ?? 1} × comodín ${POWERUPS[c.id]?.name ?? ''}`
      : c.type === 'item' ? (c.duplicate ? `${c.name} repetido: ${plural(c.coins ?? 0, 'moneda', 'monedas')} a cambio` : `${KIND_NAMES[c.kind] ?? 'Objeto'} nuevo: ${c.name}`)
        : c.type === 'pack' ? `¡Planeta nuevo: ${c.name}!` : c.type === 'help' ? `${c.qty ?? 1} × ${c.name}, para los crucigramas` : c.type === 'emote' ? `¡Emote nuevo: ${c.name}!` : 'Sorpresa');

  /* ================================================================ */
  /* Sesión de apertura (uno o varios cofres seguidos)                  */
  /* ================================================================ */
  async function openSession(firstType) {
    if (opening) return;
    const first = byType(firstType)[0];
    if (!first) return;
    opening = true;
    const before = snapshot(session.me);
    let total = null;            // suma de `rewards` de todos los cofres abiertos en esta sesión
    const seen = { coins: 0, gems: 0, powerups: {}, items: [], packs: [] };   // lo ya enseñado pieza a pieza
    let lastWallet = null;
    let skip = null;             // función para acelerar la animación en curso
    let stageBusy = false;
    let escapeAt = 0;            // desde cuándo Escape cierra (un respiro tras acabar la animación)

    const chestBox = h('div.cof-open__chest');
    const glow = h('div.cof-open__glow', { aria: { hidden: 'true' } });
    const loot = h('div.cof-open__loot', { role: 'list', aria: { label: 'Lo que había dentro' } });
    const status = h('p.cof-open__status', { role: 'status', aria: { live: 'polite' } });
    const stage = h('div.cof-open__stage', glow, chestBox, status, loot);
    const modal = guardModal(openModal({ title: chestName(first.type), content: stage, size: 'xl', dismissible: false, class: 'cof-open', sound: false }));
    const fastForward = () => skip?.();
    stage.addEventListener('pointerdown', fastForward);
    const onKey = (ev) => {
      if (!modal.isOpen) return;
      if (stageBusy && (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Escape')) { ev.preventDefault(); fastForward(); }
      else if (!stageBusy && ev.key === 'Escape' && performance.now() >= escapeAt) { ev.preventDefault(); modal.close('done'); }
    };
    document.addEventListener('keydown', onKey, true);

    /** Espera `ms`, o menos si el jugador acelera. Devuelve true si se aceleró. */
    let fast = false;
    const pause = (ms) => (fast || reducedMotion() ? wait(reducedMotion() ? Math.min(ms, 60) : 0) : new Promise((resolve) => {
      const t = setTimeout(() => { skip = null; resolve(); }, ms);
      skip = () => { fast = true; clearTimeout(t); skip = null; resolve(); };
    }));

    async function runOne(chest) {
      stageBusy = true; fast = false;
      modal.setTitle(chestName(chest.type));
      modal.setActions([h('p.cof-open__hint', 'Toca el cofre si quieres ir más rápido')]);
      stage.dataset.type = chest.type;
      stage.classList.remove('is-open', 'has-many');
      loot.replaceChildren();
      status.textContent = 'Abriendo…';
      const closed = chestEl(chest.type, { size: null, animated: false });
      chestBox.replaceChildren(closed);
      chestBox.classList.remove('is-shaking'); void chestBox.offsetWidth; chestBox.classList.add('is-shaking');
      if (!reducedMotion()) animate(chestBox, [{ transform: 'translateY(-40%) scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'spring', fill: 'none' });
      sfx.play('chestDrum');
      const t0 = performance.now();

      let res = null, error = null;
      try { res = await api.post(`/inventory/chests/${encodeURIComponent(chest.id)}/open`); }
      catch (e) { error = e; }
      if (!modal.isOpen) return 'closed';
      if (!res) {
        chestBox.classList.remove('is-shaking');
        stageBusy = false;
        const gone = ctx.api.is(error, 'not_found');
        if (gone) chests = chests.filter((c) => c.id !== chest.id);
        status.textContent = gone ? 'Ese cofre ya estaba abierto.' : error?.isNetwork ? 'No hay conexión. Tu cofre sigue aquí, sin abrir.' : `${ctx.api.messageOf(error)} Tu cofre sigue aquí, sin abrir.`;
        sfx.play('error');
        modal.setActions([
          gone ? null : Button({ label: 'Reintentar', icon: 'recargar', onClick: () => { runOne(chest); }, attrs: { 'data-autofocus': '' } }),
          Button({ label: 'Cerrar', variant: 'secondary', onClick: () => modal.close('done') }),
        ].filter(Boolean));
        modal.el.querySelector('.modal__actions .btn')?.focus();
        return 'error';
      }
      // ya es del jugador: fuera de la lista y saldos al día
      chests = chests.filter((c) => c.id !== chest.id);
      total = mergeRewards(total, res.rewards);
      addSeen(seen, res.contents);
      lastWallet = res.wallet;
      // el redoble dura un pelín aunque el servidor conteste al momento
      await pause(Math.max(0, 1050 - (performance.now() - t0)));
      if (!modal.isOpen) return 'closed';

      // ¡se abre!
      chestBox.classList.remove('is-shaking');
      sfx.play('chestOpen');
      if (!reducedMotion()) ctx.fx.flash({ opacity: 0.5, duration: 380 });
      chestBox.replaceChildren(chestEl(chest.type, { size: null, open: true, animated: true }));
      stage.classList.add('is-open');
      if (!reducedMotion()) animate(chestBox, [{ transform: 'scale(.82)' }, { transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 520, easing: 'spring', fill: 'none' });
      ctx.particles.starBurst(chestBox, { count: chest.type === 'gold' ? 26 : 16, power: chest.type === 'gold' ? 1.4 : 1 });
      if (chest.type !== 'wood') ctx.particles.confetti({ at: chestBox, count: chest.type === 'gold' ? 90 : 50 });
      status.textContent = '';
      await pause(420);

      // el botín, pieza a pieza
      const contents = res.contents ?? [];
      const said = [];
      stage.classList.toggle('has-many', contents.length > 4);
      for (const c of contents) {
        if (!modal.isOpen) return 'closed';
        const piece = lootCard(c);
        const wrap = h('div.cof-open__piece', { role: 'listitem', aria: { label: lootLabel(c) } }, piece.node);
        loot.append(wrap);
        said.push(lootLabel(c));
        if (!reducedMotion()) {
          const from = chestBox.getBoundingClientRect(), to = wrap.getBoundingClientRect();
          const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2);
          animate(wrap, [
            { transform: `translate(${dx}px, ${dy}px) scale(.2) rotate(-14deg)`, opacity: 0 },
            { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 46}px) scale(1.12) rotate(5deg)`, opacity: 1, offset: 0.6 },
            { transform: 'none', opacity: 1 },
          ], { duration: fast ? 220 : 560, easing: 'out', fill: 'none' });
        }
        sfx.play(piece.sound);
        ctx.timeout(() => { if (wrap.isConnected) ctx.particles[piece.big ? 'starBurst' : 'sparks'](wrap, { count: piece.big ? 18 : 8, power: piece.power }); }, fast ? 120 : 420);
        if (piece.big && !fast) { await pause(900); } else await pause(430);
      }
      status.textContent = contents.length ? `Dentro había: ${said.join(', ')}.` : 'Este cofre venía vacío. ¡Qué raro!';
      status.classList.add('sr-only');
      applyWallet(ctx, res.wallet);
      repaintCounts();
      stageBusy = false; skip = null; escapeAt = performance.now() + 550;

      // ¿otro?
      const next = byType(chest.type)[0] ?? CHEST_ORDER.flatMap((t) => byType(t))[0] ?? null;
      // un respiro antes de aceptar pulsaciones: quien venía aporreando Intro para acelerar no abre el siguiente sin querer
      const readyAt = performance.now() + 550;
      const ready = () => performance.now() >= readyAt;
      const doneBtn = Button({ label: next ? 'Ya está' : '¡Genial!', variant: next ? 'secondary' : 'primary', size: 'lg', onClick: () => { if (ready()) modal.close('done'); }, attrs: next ? {} : { 'data-autofocus': '' } });
      const again = next ? Button({
        label: next.type === chest.type ? 'Abrir otro' : `Abrir el ${chestName(next.type).toLowerCase().replace('cofre ', '')}`, sub: `Te ${chests.length === 1 ? 'queda 1 cofre' : `quedan ${chests.length} cofres`}`,
        icon: 'candado-abierto', size: 'lg', shine: true, sound: 'clickBig', attrs: { 'data-autofocus': '' }, onClick: () => { if (!ready()) return; status.classList.remove('sr-only'); runOne(next); },
      }) : null;
      modal.setActions([again, doneBtn].filter(Boolean));
      (again ?? doneBtn).focus({ preventScroll: true });
      return 'ok';
    }

    try {
      await runOne(first);
      await modal.closed;
    } finally {
      document.removeEventListener('keydown', onKey, true);
      emoteVivo?.destroy(); emoteVivo = null;
      opening = false;
    }
    if (ctx.signal.aborted) { if (lastWallet) applyWallet(ctx, lastWallet); return; }
    repaintCounts();
    // Cada cofre ya se ha celebrado pieza a pieza: al cerrar solo se enseña lo que NO salió en la ventana
    // (logros, subidas de nivel, misiones y lo que den). Si no hay nada más, no se repite la fiesta.
    const extra = total ? notSeenYet(total, seen) : null;
    if (extra && !rewardsEmpty(extra)) {
      const packs = new Map((shop?.packs ?? []).map((p) => [p.id, p]));
      await showRewards(extra, {
        before: { ...before, coins: (before.coins ?? 0) + seen.coins, gems: (before.gems ?? 0) + seen.gems }, title: '¡Y además!',
        render: { pack: (id) => (packs.get(id) ? planetEl(packs.get(id), { size: 150, animated: true }) : null) },
        packName: (id) => packs.get(id)?.name,
      });
    }
    await emoteNews(total, { signal: ctx.signal });      // el que haya salido, con «Ponerlo en mi rueda»
    if (total) {
      if (lastWallet) applyWallet(ctx, lastWallet);
      await session.refresh().catch(() => {});
    }
    if (ctx.signal.aborted) return;
    // lo que diga el servidor ahora (por si ha entrado algún cofre nuevo por un logro)
    await load(true);
    const focusTo = body.querySelector('.cof-type__open') ?? body.querySelector('.cof-empty__actions .btn');
    focusTo?.focus({ preventScroll: true });
  }

  /* ================================================================ */
  /* Carga                                                              */
  /* ================================================================ */
  async function load(quiet = false) {
    try {
      const [inv, sh] = await Promise.all([
        api.get('/inventory', { signal: ctx.signal }),
        shop && quiet ? shop : api.get('/shop', { signal: ctx.signal }).catch((e) => { if (e?.name === 'AbortError') throw e; return null; }),
      ]);
      chests = inv.chests ?? [];
      shop = sh ?? shop;
      if (quiet && cards.size) repaintCounts(); else paint();
    } catch (e) {
      if (e?.name === 'AbortError') return;
      if (quiet) return;
      body.replaceChildren(loadError(ctx, e, async () => { body.replaceChildren(skeleton()); await load(); }));
    }
  }
  const loaded = load();

  return {
    el,
    async onShow() {
      shown = true;
      await loaded;
      if (ctx.signal.aborted) return;
      (body.querySelector('.cof-type__open') ?? body.querySelector('[data-autofocus]'))?.focus({ preventScroll: true });
      session.refresh().catch(() => {});
    },
  };
}
