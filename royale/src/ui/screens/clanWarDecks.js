// Mazos de guerra (design/clan_wars/ARCHITECTURE.md §9.3): los 4 mazos de 8 cartas de las guerras de clanes.
// Funciona sin conexión (se guardan en la partida al momento). Reglas que se ven en la pantalla:
//   - solo cartas que se tienen (también las exclusivas del Camino Online que se tengan), con su nivel REAL;
//   - una carta solo puede estar en UN mazo de guerra: las que están en otro mazo dicen «En mazo 2» y, al tocarlas,
//     se pregunta si se mueven a este;
//   - «✨ Autocompletar» rellena los 4 mazos con las mejores cartas (respeta las ya puestas) y «🧹 Vaciar mazo»;
//   - [web] con un mazo completo ya se juegan las 4 batallas del día, y ninguno se cierra (net/clanWarLogic.js).
// Los mazos normales (Cartas › Mazos) no se tocan. «Volver» lleva a la pestaña Guerra del clan.
// params: { deck?: 0..3 }
import { h, clear } from '../dom.js';

const sfx = (ctx, n) => { try { ctx.audio?.play?.(n); } catch { /* sin audio */ } };
const memory = { deck: 0 };
const SIZE = 8;
const RARITY_ORDER = ['common', 'special', 'epic', 'legendary', 'mythic'];

/**
 * Pregunta al mover una carta que está en otro mazo (puro). Con el mazo actual LLENO se cambia por su última carta, y se
 * dice cuál es y adónde va (nada se mueve sin avisar).
 */
export function moveCardQuestion(name, from, to, { full = false, lastName = null } = {}) {
  const base = `«${name}» está en el Mazo ${from + 1}. Una carta solo puede estar en un mazo de guerra.`;
  if (full && lastName) return `${base} El Mazo ${to + 1} ya tiene 8 cartas: ¿la cambias por «${lastName}»? Esa carta irá al Mazo ${from + 1}.`;
  return `${base} ¿La pasas al Mazo ${to + 1}?`;
}

/** Frase del pie: cuántas batallas al día dan los mazos (puro). */
export function warDecksFootText(complete) {
  if (!complete) return 'Completa un mazo (8 cartas) para jugar batallas de guerra.';
  return `Ya puedes jugar ${complete} batallas de guerra al día, con el mazo que quieras.`;   // [web]
}

export default {
  id: 'clanWarDecks', title: 'Mazos de guerra', showTopBar: false, showNav: false,

  mount(root, params = {}, ctx) {
    this.ctx = ctx; this.root = root; this.alive = true;
    const n = ctx.clanWar?.deckCount || 4;
    if (Number.isInteger(params?.deck) && params.deck >= 0 && params.deck < n) memory.deck = params.deck;
    if (memory.deck >= n) memory.deck = 0;
    root.classList.add('cl-root', 'cw-ed-root');
    this.render();
  },

  unmount() { this.alive = false; this.root?.classList.remove('cl-root', 'cw-ed-root'); },

  back() { sfx(this.ctx, 'click'); this.ctx.router.go('clan', { tab: 'war' }, { replace: true }); },

  render() {
    const { ctx, root } = this;
    const war = ctx.clanWar;
    const content = ctx.content;
    const save = ctx.store.get();
    const decks = war.decks();
    const cur = memory.deck;
    const deck = decks[cur];
    const levelOf = (id) => Number(save.cards?.[id]?.level) || 1;
    const mini = (def, o = {}) => ctx.ui.cardView.renderCardMini(def, { level: levelOf(def.id), ...o });
    const keepScroll = root.querySelector('.cw-ed-pool')?.scrollTop || 0;
    const again = () => { if (this.alive) this.render(); };
    const toast = (text, icon = 'ℹ️', type = 'info') => { try { ctx.ui.toast?.show(text, { icon, type, duration: 2600 }); } catch { /* nada */ } };
    // Mazos gastados hoy: no se pueden cambiar hasta mañana (si no, sus cartas se jugarían dos veces el mismo día).
    const lockedDeck = (i) => { try { return !!war.deckLocked?.(i); } catch { return false; } };
    const locked = lockedDeck(cur);
    const MSG = war.messages || {};
    const sayLocked = (text) => { sfx(ctx, 'error'); toast(text, '🔒', 'warn'); };

    // Pestañas «Mazo 1..4» con cuántas cartas llevan.
    const tabs = h('div.cw-ed-tabs', { role: 'tablist', 'aria-label': 'Mazos de guerra' }, decks.map((d, i) => h(`button.cw-ed-tab${i === cur ? '.on' : ''}${d.length === SIZE ? '.is-full' : ''}${lockedDeck(i) ? '.is-locked' : ''}`, {
      role: 'tab', 'aria-selected': String(i === cur), dataset: { deck: String(i), count: String(d.length), locked: String(lockedDeck(i)) },
      onclick: () => { if (i === cur) return; sfx(ctx, 'tap'); memory.deck = i; again(); } },
    h('b', {}, `Mazo ${i + 1}`), h('small', {}, lockedDeck(i) ? '🔒 Usado hoy' : d.length === SIZE ? '✔ Completo' : `${d.length}/${SIZE}`))));

    // Los 8 huecos del mazo: tocar una carta la quita.
    const defs = deck.map((id) => content.cardsById?.[id]).filter(Boolean);
    const avg = defs.length ? (defs.reduce((a, c) => a + (Number(c.cost) || 0), 0) / defs.length).toFixed(1).replace('.', ',') : '—';
    const slots = h('div.cw-ed-slots', {}, Array.from({ length: SIZE }, (_, i) => {
      const def = defs[i];
      if (!def) return h('div.cw-ed-slot.is-empty', { dataset: { slot: String(i) }, 'aria-label': `Hueco ${i + 1} vacío` }, h('span', { 'aria-hidden': 'true' }, '+'));
      if (locked) return h('button.cw-ed-slot.is-locked', { type: 'button', dataset: { slot: String(i), card: def.id }, 'aria-label': `${def.name}: este mazo ya se usó hoy`,
        onclick: () => sayLocked(MSG.deckLocked) }, mini(def), h('small.cw-ed-slot-name', {}, def.name));
      return h('button.cw-ed-slot', { type: 'button', dataset: { slot: String(i), card: def.id }, 'aria-label': `Quitar ${def.name} del mazo`, title: 'Toca para quitarla',
        onclick: () => { sfx(ctx, 'tap'); war.removeCard(cur, i); again(); } }, mini(def), h('small.cw-ed-slot-name', {}, def.name));
    }));
    const auto = h('button.btn.btn-purple.cw-ed-auto', { onclick: () => {
      sfx(ctx, 'unlock');
      war.autoFill();
      const c = war.dailyBattles();
      toast(c ? `¡Listo! ${warDecksFootText(c)}` : 'Todavía no tienes 8 cartas para un mazo.', '✨', c ? 'success' : 'warn');
      again();
    } }, '✨ Autocompletar');
    // [web] El mazo con el que juega siempre, si no comparte cartas con otro mazo de guerra
    const mio = (() => { const ids = (save.decks?.list?.[save.decks.active] ?? []).filter(Boolean); return !deck.length && !locked && ids.length === SIZE && ids.every((id) => war.cardDeck(id) < 0) ? ids : null; })();
    const usa = mio && h('button.btn.btn-green.cw-ed-mine', { onclick: () => { sfx(ctx, 'unlock'); mio.forEach((id, i) => war.setCard(cur, i, id)); again(); } }, '🃏 Usar mi mazo');
    const wipe = h('button.btn.cw-ed-clear', { disabled: !deck.length || locked, title: locked ? MSG.deckLocked : deck.length ? '' : 'Este mazo ya está vacío',
      onclick: () => { sfx(ctx, 'click'); war.clearDeck(cur); again(); } }, '🧹 Vaciar mazo');
    const deckBox = h('div.cw-ed-deck', {},
      h('div.cw-ed-deck-head', {}, h('h2', {}, `Mazo ${cur + 1}`), h('span.cw-chip', {}, `${deck.length}/${SIZE} cartas`), h('span.cw-chip', {}, `⚡ Coste medio: ${avg}`),
        locked ? h('span.cw-chip.cw-ed-locked', {}, '🔒 Usado hoy') : null),
      slots,
      h('div.cw-ed-actions', {}, usa, auto, mio ? null : wipe),
      h('p.cw-ed-foot', { role: 'status' }, warDecksFootText(war.dailyBattles())));

    // Mis cartas: las libres primero; las de este mazo y las de otros mazos, marcadas.
    const owned = (content.cards || []).filter((c) => !c.token && (ctx.cards?.isOwned ? ctx.cards.isOwned(c.id) : !!save.cards?.[c.id]));
    const where = (id) => war.cardDeck(id);
    const rar = (c) => { const i = RARITY_ORDER.indexOf(c.rarity); return i < 0 ? 0 : i; };
    const order = (c) => { const w = where(c.id); return w === -1 ? 0 : w === cur ? 2 : 1; };
    owned.sort((a, b) => order(a) - order(b) || (a.cost || 0) - (b.cost || 0) || rar(a) - rar(b) || String(a.name).localeCompare(String(b.name), 'es'));
    const add = (def) => {
      const w = where(def.id);
      if (locked) { sayLocked(MSG.deckLocked); return; }
      if (w >= 0 && w !== cur && lockedDeck(w)) { sayLocked(MSG.cardLocked); return; }
      if (w === cur) { sfx(ctx, 'tap'); war.removeCard(cur, war.decks()[cur].indexOf(def.id)); again(); return; }
      const put = () => {
        const d = war.decks()[cur];
        if (d.length >= SIZE && w === -1) { sfx(ctx, 'error'); toast('Este mazo ya tiene 8 cartas. Toca una carta del mazo para quitarla.', '🃏', 'warn'); return; }
        sfx(ctx, 'deploy');
        // Mazo lleno y la carta viene de otro mazo: se cambia por la última (que pasa al otro mazo).
        war.setCard(cur, Math.min(d.length, SIZE - 1), def.id);
        again();
      };
      if (w === -1) { put(); return; }
      sfx(ctx, 'tap');
      const now = war.decks()[cur];
      const full = now.length >= SIZE;
      const last = full ? content.cardsById?.[now[SIZE - 1]] : null;
      ctx.ui.modal.confirm(full ? '¿Cambiar una carta por otra?' : '¿Mover a este mazo?', moveCardQuestion(def.name, w, cur, { full, lastName: last?.name || null }),
        { okLabel: full ? 'Sí, cambiar' : 'Sí, mover', cancelLabel: 'Cancelar' }).then((ok) => { if (ok && this.alive) put(); });
    };
    const pool = h('div.cw-ed-pool', {}, owned.length ? owned.map((def) => {
      const w = where(def.id);
      const tag = w === cur ? 'En este mazo' : w >= 0 ? `${lockedDeck(w) ? '🔒 ' : ''}En mazo ${w + 1}` : null;
      return h(`button.cw-ed-card${w === cur ? '.is-here' : w >= 0 ? '.is-other' : ''}`, { type: 'button', dataset: { card: def.id, where: String(w) },
        'aria-label': `${def.name}, nivel ${levelOf(def.id)}${tag ? `, ${tag.toLowerCase()}` : ''}`, onclick: () => add(def) },
      mini(def), h('small.cw-ed-card-name', {}, def.name), tag ? h('span.cw-ed-tag', {}, tag) : null);
    }) : h('p.cl-empty-line', {}, 'Todavía no tienes cartas. ¡Abre cofres para conseguirlas!'));

    clear(root);
    root.append(h('div.cl-page.cw-ed-page', {},
      h('div.cl-head', {},
        h('button.btn.btn-small.ol-back.cl-back.cw-ed-back', { 'aria-label': 'Volver', onclick: () => this.back() }, '◀ Volver'),
        h('div.cl-head-text', {}, h('h1.cl-title', {}, h('span', { 'aria-hidden': 'true' }, '⚔️'), ' Mazos de guerra'),
          h('p.cl-sub', {}, 'Cada carta, solo en un mazo. Juegas con el nivel de tus cartas.'))),
      tabs,
      h('div.cw-ed-main', {}, deckBox,
        h('div.cw-ed-poolbox', {}, h('h3', {}, `Mis cartas (${owned.length})`), h('p.ol-dim.cw-ed-hint', {}, locked ? MSG.deckLocked : 'Toca una carta para ponerla en el mazo. Toca una carta del mazo para quitarla.'), pool))));
    const np = root.querySelector('.cw-ed-pool'); if (np) np.scrollTop = keepScroll;
  },
};
