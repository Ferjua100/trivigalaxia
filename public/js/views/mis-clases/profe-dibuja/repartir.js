// Mis clases · «Dibuja y adivina» · REPARTIR LA CLASE EN MESAS (docs/DIBUJA.md §8.2): quién ha venido, a qué se juega y con quién. Lo pinta repartirEl (views/dibuja/profe.js).
//
//   createDeal(ctx, { clase, S, teach, onBack, onNotes, onMore, onDone }) → { el, update(), destroy() }
//     S.config  lo elegido, que vive en la página: al volver a repartir sigue igual      onDone()  ya están abiertas
//
// Quien está conectado sale ya marcado, y se queda marcado aunque se le vaya la conexión un momento. Mientras no se toquen las mesas, se rehacen solas según llega la gente; en cuanto
// se cambia a alguien, se respetan, y quien llega va a la que menos tiene.
import { h } from '/js/core/dom.js';
import { Button, confirmDialog, openModal, toast } from '/js/ui/index.js';
import { Options } from '/js/views/dibuja/opciones.js';
import { repartirEl } from '/js/views/dibuja/profe.js';
import { howFor, mergeConfig } from '/shared/clasicos/dibuja/opciones.js';
import { ANY_SIGN, chips, deal, freeSigns, isOver, place, sayOf, shuffle, signName } from './datos.js';

const PANELS = ['.dib-reparto__q', '.dib-reparto__m'];

export function createDeal(ctx, { clase, S, teach, onBack, onNotes, onMore, onDone }) {
  const el = h('div.dib-hueco'), says = h('p.sr-only', { role: 'status' }), box = h('div.dib-hueco', el, says), chosen = new Map(), seen = new Set();
  let order = shuffle(S.members.map((m) => m.id)), plan = [], free = true, pick = null, busy = false, painted = '';
  const person = (id) => S.cls.people.find((p) => p.id === id);
  const allowed = (m) => person(m.id)?.allowed ?? m.allowed;
  const isHere = (m) => allowed(m) && (chosen.get(m.id) ?? seen.has(m.id));
  const hereIds = () => S.members.filter(isHere).map((m) => m.id);
  const tiles = (m) => howFor(S.config, S.group.grade, m.how) === 'tiles';

  /** Las mesas, según quién hay ahora. */
  function arrange() {
    for (const p of S.cls.people) if (p.online && !p.busy) seen.add(p.id); else if (p.busy) seen.delete(p.id);      // en el torneo de ajedrez: no puede venir
    for (const m of S.members) if (!order.includes(m.id)) order.push(m.id);
    const ids = hereIds();
    if (free) plan = deal(order.filter((id) => ids.includes(id)), S.config); else plan = place(plan, ids, { solo: true });
    if (!plan.some((t) => t.includes(pick))) pick = null;
  }
  function props() {
    arrange();
    const signs = freeSigns(S.cls.tables.filter((t) => t.phase !== 'lobby').map((t) => t.sign), plan.length), names = plan.map((_, i) => signName(signs[i], 'nueva')), said = sayOf(plan, S.config, names), never = S.play === 'never';
    return {
      clase, back: S.cls.tables.length ? 'Las mesas' : clase, notes: S.cls.notes, pick, minutes: S.config.minutes, timed: S.config.mode !== 'duo', game: chips(S.config, S), hasLast: Boolean(S.last?.tables?.length),
      people: S.members.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, frame: m.frame, allowed: allowed(m), online: Boolean(person(m.id)?.online), busy: Boolean(person(m.id)?.busy), here: isHere(m), tiles: tiles(m) })),
      tables: plan.map((ids, i) => ({ icon: signs[i] ?? ANY_SIGN, name: names[i], ids })), ready: said.ready && !never && !busy,
      say: never ? 'Has puesto que tu clase no puede jugar nunca. Cámbialo en «Más».' : said.say,
    };
  }
  /** @param {string|null} to  a qué botón va el foco: el `data-k`. Si no se dice, al que lo tenía */
  function paint(to = null) {
    const o = props(), key = JSON.stringify(o);
    if (key === painted && to === null) return;
    painted = key;
    const had = el.contains(document.activeElement) ? document.activeElement.dataset.k ?? 'volver' : null, tops = PANELS.map((x) => el.querySelector(x)?.scrollTop ?? 0);
    el.replaceChildren(repartirEl({
      ...o, onBack, onNotes, onMore,
      onConfig: chooseGame,
      onMinutes(minutes, k) { set({ minutes }); paint(k ?? null); },
      onHere(id, on) { chosen.set(id, on); ctx.sfx.play(on ? 'toggleOn' : 'toggleOff'); paint(); },
      onPick(id) { const was = pick; pick = id; ctx.sfx.play('select'); paint(`m-${id ?? was}`); say(id === null ? '' : `¿A qué mesa va ${nameOf(id)}?`); },
      onMove(id, i) { free = false; plan = plan.map((t, j) => (j === i ? [...t, id] : t.filter((x) => x !== id))).filter((t) => t.length); pick = null; ctx.sfx.play('whoosh'); paint(`m-${id}`); say(`${nameOf(id)}, a la mesa ${o.tables[i].name}.`); },
      onTiles: putHow,
      onAgain() { free = true; order = shuffle(order); pick = null; paint(); say('Mesas nuevas.'); },
      onLast: bringLast, onOpen: open,
    }));
    PANELS.forEach((x, i) => { const node = el.querySelector(x); if (node) node.scrollTop = tops[i]; });
    const k = to ?? had;
    if (k !== null) (el.querySelector(`[data-k="${k}"]:not(:disabled)`) ?? el.querySelector('[data-k="repartir"]:not(:disabled)') ?? el.querySelector('[data-k="volver"]')).focus({ preventScroll: false });
  }
  const say = (text) => { says.textContent = text; };
  const nameOf = (id) => S.members.find((m) => m.id === id)?.name ?? '';
  function set(patch) { S.config = mergeConfig(S.config, patch).config; }

  async function putHow(id) {
    const m = S.members.find((x) => x.id === id), was = m.how;
    m.how = tiles(m) ? 'write' : 'tiles'; paint();
    try { await ctx.api.patch(`/draw/groups/${S.group.id}/members/${id}`, { how: m.how }); } catch (e) { m.how = was; paint(); toast.error(ctx.api.messageOf(e), { id: 'dib-profe' }); }
  }
  function bringLast() {
    const ids = hereIds(), old = S.last.tables.map((t) => t.filter((id) => ids.includes(id))).filter((t) => t.length);
    if (!old.length) { toast('Hoy no ha venido nadie de los que jugaron la última vez.', { type: 'info', id: 'dib-profe' }); return; }
    free = false; plan = place(old, ids); pick = null; paint(); say('Las mesas de la última vez.');
  }
  function chooseGame() {
    const before = S.config.mode + S.config.teams, options = Options({ config: S.config, subjects: S.subjects, lists: S.lists, own: S.group.grade, onChange: set });
    const m = openModal({ title: '¿A qué jugáis?', size: 'xl', class: 'dib-cambiar', content: options.el, actions: [Button({ label: '¡Vale!', size: 'lg', onClick: () => { m.close(); } })], onClose: () => { if (S.config.mode + S.config.teams !== before) free = true; paint('cambiar'); } });
  }
  async function open() {
    if (busy) return;
    const playing = S.cls.tables.filter((t) => t.phase !== 'lobby' && !isOver(t)).length;
    if (playing && !(await confirmDialog({ title: '¿Repartir otra vez?', message: playing === 1 ? 'Hay una mesa jugando. Sigue hasta que acabe, y entonces a cada cual le sale su mesa nueva.' : `Hay ${playing} mesas jugando. Siguen hasta que acaben, y entonces a cada cual le sale su mesa nueva.`, confirmLabel: '¡Repartir!', cancelLabel: 'Déjalo' }))) return;
    busy = true; paint('volver');
    // las que aún no han empezado se quedarían vacías: fuera
    for (const t of S.cls.tables.filter((x) => x.phase === 'lobby')) await teach('close', { code: t.code }, { quiet: true });
    const done = await teach('open', { config: S.config, tables: plan });
    busy = false;
    if (!done) { paint('repartir'); return; }
    S.last = { config: S.config, tables: plan }; ctx.sfx.play('join'); onDone();
  }
  ctx.keys({ Escape: () => { if (pick === null || !box.isConnected) return false; const id = pick; pick = null; paint(`m-${id}`); return true; } });
  paint();
  return { el: box, update: () => paint(), destroy() {} };
}
