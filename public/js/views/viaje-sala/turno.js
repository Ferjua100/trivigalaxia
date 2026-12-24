// TriviGalaxia · «El Gran Viaje» · TARJETA DE TURNO: de quién es, qué está pasando y, si me toca, mis botones.
//
//   TurnCard(env, v) → { el, who(i), update(game, you), rolling(i), die(números), travelling(i, camino), idle(texto), destroy() }
//     update()   al acabar las animaciones: pinta lo que toca en game.phase. Quien no juega ve qué se está esperando, sin botones
//
// Mis destinos salen en el mapa y aquí, con la misma letra. Los calcula el servidor (now.options); reachable() solo dice en cuáles se juega
// un emblema. Al pulsar, la tarjeta se queda quieta hasta la respuesta: un segundo toque no hace nada. La sorpresa del mapa avisa en cada
// botón de a dónde llevará después («El tren te llevará a Cronos»). Antes de tirar, lo importante es el número que hace falta (aviso.js): se dice
// aquí, sale en el mapa junto a cada estación y, si un truco del dado lo consigue, su botón es lo que más se ve.
import { h, mount, animate, reducedMotion } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { avatarUse, cellName, diceEl, planetChooser, reachable, shapeEl, shortName, twinHints } from '/js/art/tablero.js';
import { LEVERS, itemNumbers, trainAhead } from '/shared/tablero/mecanicas.js';
import { Clock, enterError } from './comun.js';
import { ItemButton, TwoDice, itemShot } from '/js/views/viaje-minis/objetos.js';
import { itemEl, dieFaceEl } from '/js/art/viaje/objetos.js';
import { goalsFrom, sayNumbers, stepsTo } from './aviso.js';

const WAIT = { turno: 'Va a tirar el dado…', numero: 'Elige uno de los dos dados…', destino: 'Elige a dónde va…', palanca: 'Decide por dónde irá el tren…', planeta: 'Elige un planeta…' };
const upper = (t) => t[0].toUpperCase() + t.slice(1);

export function TurnCard(env, v) {
  const { ctx, br } = env;
  const avatar = h('span.tb-turn__avatar'), name = h('p.tb-turn__who'), slot = h('div.tb-turn__slot'), msg = h('p.tb-turn__msg'), acts = h('div.tb-turn__acts'), extra = h('div.via-turno__extra');
  const clock = Clock({ label: 'Tiempo para decidir', urgent: (s) => { if (mine) ctx.sfx.play('tickUrgent', { n: s }); } });
  const el = h('section.tb-turn.via-turno', { aria: { label: 'Turno' } }, h('div.tb-turn__row', avatar, name), slot, msg, acts, extra, clock.el);
  let shown = -2, mine = false, item = null, shot = '', chooser = null, key = '', sent = false, unlock = 0;

  /* ---------- piezas ---------- */
  const focusIn = (box, was) => { if (was) box.querySelector('button:not([disabled])')?.focus({ preventScroll: true }); };
  /* con teclado, lo que me toca pulsar coge el foco; si no me toca, solo se recoloca si se había quedado en nada */
  const lost = (box) => { const a = document.activeElement; return v.keys && (!a || a === document.body || box.contains(a) || (mine && box === acts && !a.closest('[role=dialog], [role=alertdialog]'))); };
  function put(box, nodes) { const was = lost(box); mount(box, nodes); focusIn(box, was); }
  const tile = (label, text, icon) => h('div.tb-now', h('span.tb-now__ico', { aria: { hidden: 'true' } }, icon), h('span.tb-now__txt', h('small', label), h('b', text)));
  function here(i = shown) {
    const p = v.pawns[i], c = p && v.spec().cells[p.cell];
    if (!c) return null;
    return tile(c.id === v.plan.start && !p.emblems.length && !p.points ? 'Sale de' : 'Está en', `${c.kind === 'station' ? 'Estación ' : ''}${v.nameOf(c)}`, v.iconOf(c));
  }
  /* ---------- el número que hace falta ---------- */
  const goalsOf = (i = shown) => (v.pawns[i] ? goalsFrom(v.spec(), v.pawns[i], { quick: v.quick }) : { near: [], far: null });
  const goalName = (o) => (o.star ? 'Gran Estrella' : shortName(o.pack));
  /** Lo que hay a tiro, con su número en grande; si no hay nada, a cuántos saltos queda lo más cercano. */
  function targets(i = shown) {
    const { near, far } = goalsOf(i);
    if (near.length) return h(`div.via-metas.via-metas--${Math.min(3, near.length)}`, near.map((o) => h('div.via-meta', { dataset: { valen: o.all.join(' ') }, role: 'img', aria: { label: `Con ${sayNumbers(o)}, ${goalName(o)}` } },
      h('span.via-meta__n', { aria: { hidden: 'true' } }, o.faces.map((t) => h('b', t))), h('span.via-meta__t', { aria: { hidden: 'true' } }, h('small', `Con ${sayNumbers(o)}`), h('b', `¡${goalName(o)}!`)))));
    return far ? tile('Lo más cerca', `${goalName(far)}, a ${far.steps} ${far.steps === 1 ? 'salto' : 'saltos'}`, far.star ? v.icon('star', { size: null }) : v.icon('station', { pack: far.pack, size: null })) : here(i);
  }
  /** Lo que ha salido: se queda encendida la meta que se ha clavado. */
  const mark = (numbers) => acts.querySelectorAll('.via-meta').forEach((m) => { const yes = numbers.some((n) => m.dataset.valen.split(' ').includes(String(n))); m.classList.toggle('es-justa', yes); m.classList.toggle('es-otra', !yes); });
  const say = (text) => { if (msg.textContent !== text) msg.textContent = text; };
  const chip = (n) => h('span.tb-die', { role: 'img', aria: { label: `Dado: un ${n}` } }, String(n));
  const big = (label, onClick, act) => Button({ label, size: 'lg', block: true, shine: true, class: 'via-tirar', sound: 'clickBig', dataset: { act }, onClick });
  const choice = ({ cls = '', ico, sub, label, aria, go, act, flag = false }) => h(`button.tb-dest.tb-choice${cls}`, { type: 'button', aria: { label: aria ?? label }, dataset: { act }, 'on:click': go }, h('span.tb-dest__ico', { aria: { hidden: 'true' } }, ico), h('span.tb-dest__txt', h('b', label), h(flag ? 'small.tb-dest__flag' : 'small', sub)));
  /** Medio segundo sin aceptar toques: quien seguía pulsando «Tirar» no elige sin querer. */
  function settle(box) { box.classList.add('is-locked'); clearTimeout(unlock); unlock = setTimeout(() => box.classList.remove('is-locked'), 550); return box; }

  /** Manda una jugada. Todo quieto hasta que conteste el servidor. */
  async function send(action, data) {
    if (sent) return;
    sent = true; el.classList.add('es-enviado'); item?.close?.();
    try { await br.act(action, data); } catch (e) { enterError(ctx, e, env.go); } finally {
      // si ha servido, la partida ya va por otra fase y update() lo ha limpiado; si no, se puede volver a pulsar
      sent = false; el.classList.remove('es-enviado');
    }
  }

  /* ---------- a dónde se llega ---------- */
  const reach = (n) => { const p = v.pawns[v.index]; return reachable(v.spec(), p.cell, n, { emblems: p.emblems, stops: v.quick }).map((o) => ({ id: o.id, path: o.path, name: v.nameOf(v.spec().cells[o.id]), emblem: !!o.emblem })); };
  function light(options, onPick) {
    const view = v.cam.view(), flag = 13.2 * (document.documentElement.classList.contains('large-text') ? 1.2 : 1) / (view.unit || 1);
    v.board.setLit(v.pawns[v.index].cell, options, onPick ?? (() => {}), { view, flag });
  }
  let lit = null;                      // lo iluminado de verdad (lo de `destino`), para volver tras un vistazo
  function preview(n) {
    if (n == null) { if (lit) { light(lit.options, lit.pick); v.frame(lit.options); } else { v.board.clearLit(); v.frame(); } return; }
    const p = v.pawns[v.index], options = reachable(v.spec(), p.cell, n, { emblems: p.emblems, stops: v.quick });
    v.frame(options); light(options, null);
  }
  /** A dónde me llevará después la sorpresa del mapa si acabo el turno ahí: la frase entera y, para el botón, solo el sitio. */
  function carry(cell) {
    try { const p = v.surprise.preview(cell); v.surprise.preview(null); return p && p.cell !== cell ? { text: p.text, short: `Luego, ${p.sure === false ? `¿${v.nameOf(v.spec().cells[p.cell])}?` : v.nameOf(v.spec().cells[p.cell])}` } : null; } catch { return null; }
  }

  /* ---------- lo mío en cada fase ---------- */
  function mineTurn(game) {
    const { now } = game, p = v.pawns[v.index];
    if (now.final) { say('¡A por la pregunta final!'); put(slot, null); put(acts, here()); return; }
    v.board.setDice(null); v.board.onRoll = () => send('roll');
    if (now.retry) {
      const pack = v.packOf(now.retry), cell = v.spec().cells[p.cell];
      say(now.brought ? `¡Estás en la estación ${shortName(pack)}!` : `Sigues en la estación ${shortName(pack)}.`);
      put(slot, h('span.tb-turn__here', { aria: { hidden: 'true' } }, v.iconOf(cell)));
      put(acts, settle(h('div.tb-dests.tb-choices',
        choice({ cls: '.is-emblem', ico: v.icon('station', { pack, size: null }), sub: '¡Emblema!', flag: true, label: now.brought ? '¡A por el emblema!' : 'Volver a intentarlo', aria: `${now.brought ? 'A por el emblema' : 'Volver a intentarlo'}: una pregunta de ${shortName(pack)}`, act: 'reintentar', go: () => send('retry') }),
        choice({ cls: '.is-roll', ico: diceEl({ size: null, value: 5 }), sub: 'Sigues el viaje', label: 'Tirar el dado', act: 'tirar', go: () => send('roll') }))));
      return;
    }
    const { near } = goalsOf();
    say(near.length ? (near.some((o) => o.star) ? '¡La tienes a tiro!' : near.length > 1 ? '¡Clava uno de estos!' : '¡A por ese número!') : v.hasAll(p) ? '¡Ve a la Gran Estrella!' : 'Pulsa para tirar.');
    put(slot, big('Tirar el dado', () => send('roll'), 'tirar'));
    put(acts, targets());
  }
  function mineNumber(game) {
    const { numbers } = game.now;
    say('¿Con cuál te quedas?'); put(slot, null);
    const list = (n) => { const goals = reach(n).filter((o) => o.emblem).map((o) => o.name); return goals.length ? `Llegas a ${v.names(goals)}` : 'Usar este dado'; };
    try { const two = TwoDice({ numbers, reach, onPreview: preview, onPick: (n) => send('number', { n }) }); put(acts, settle(two.el)); } catch {
      put(acts, settle(h('div.tb-dests.tb-choices', numbers.map((n) => choice({ ico: diceEl({ size: null, value: n }), label: `Un ${n}`, sub: list(n), act: `numero-${n}`, go: () => send('number', { n }) })))));
    }
  }
  const rank = (o) => { const c = v.spec().cells[o.id]; return c.star ? 0 : o.emblem ? 1 : c.arm != null ? 2 : c.kind === 'comet' ? 3 : c.kind === 'lumi' ? 4 : c.kind === 'worm' ? 6 : 5; };
  /** «A 3 de Cronos»: para elegir bien entre dos casillas corrientes, lo que falta desde cada una. */
  function leaves(c) { const next = stepsTo(v.spec(), c.id, v.pawns[v.index]); return next && !next.star ? `A ${next.steps} de ${shortName(next.pack)}` : 'Casilla'; }
  let ask = '';
  function dest(o, i, all, twins) {
    const c = v.spec().cells[o.id], text = c.star ? 'Gran Estrella' : v.shortOf(c), twin = twins[o.id], many = all.length > 1, letter = 'ABCDEF'[i], after = carry(o.id);
    const kind = c.kind === 'station' && !o.emblem ? 'Ya la tienes' : c.arm != null ? v.words.arm : { station: 'Estación', planet: leaves(c), comet: 'Tiras otra vez', worm: 'Remolino', lumi: 'Tú eliges', star: 'Final' }[c.kind];
    const go = () => send('go', { to: o.id });
    const b = h(`button.tb-dest.tb-dest--${c.kind}`, { type: 'button', class: { 'is-twin': !!twin, 'is-emblem': !!o.emblem }, style: { 'animation-delay': `${i * 70}ms` }, dataset: { casilla: o.id },
      aria: { label: `${many ? `Opción ${letter}: ` : ''}${kind}, ${c.kind === 'worm' ? cellName(c) : text}${twin ? `, ${twin}` : ''}${o.emblem ? '. ¡Emblema!' : ''}${after ? `. ${after.text}` : ''}` }, 'on:click': go },
    many ? h('span.tb-dest__key', { aria: { hidden: 'true' } }, letter) : null, h('span.tb-dest__ico', { aria: { hidden: 'true' } }, v.iconOf(c)),
    h('span.tb-dest__txt', o.emblem ? h('small.tb-dest__flag', '¡Emblema!') : h('small', twin ? upper(twin) : kind), h('b', text), after ? h('small.via-luego', after.short) : null));
    const hot = (on) => { if (after) say(on ? after.text : ask); v.board.setHot(on ? o.id : null); try { v.surprise.preview(on ? o.id : null); } catch { /* sin sorpresa */ } };
    b.addEventListener('pointerenter', () => hot(true)); b.addEventListener('pointerleave', () => hot(false));
    b.addEventListener('focus', () => { hot(true); if (v.cam.on && b.matches(':focus-visible')) v.cam.fit([v.pawns[v.index].cell, o.id]); }); b.addEventListener('blur', () => hot(false));
    return b;
  }
  function mineDest(game) {
    const { now } = game, p = v.pawns[v.index], known = new Map(reachable(v.spec(), p.cell, now.n, { emblems: p.emblems, stops: v.quick }).map((o) => [o.id, o]));
    const options = now.options.map((o) => ({ ...known.get(o.id), ...o })).sort((a, b) => rank(a) - rank(b) || a.path.length - b.path.length);
    const just = !v.quick && options.some((o) => o.emblem);
    say(ask = just ? `¡Justo, un ${now.n}! ¿A dónde vas?` : now.comet ? `¡Otra tirada: un ${now.n}! ¿A dónde vas?` : `¡Un ${now.n}! ¿A dónde vas?`);
    put(slot, chip(now.n));
    const pick = (id) => { if (!acts.querySelector('.is-locked') && options.some((o) => o.id === id)) send('go', { to: id }); }, twins = twinHints(v.spec(), p.cell, options);
    put(acts, settle(h(`div.tb-dests.tb-dests--${Math.min(6, options.length)}`, options.map((o, i, all) => dest(o, i, all, twins)))));
    lit = { options, pick };
    v.frame(options); light(options, pick); v.setGoals(options);
    if (options.some((o) => o.stop)) v.tip('parar');
  }
  function mineLever(game) {
    v.tip('palanca'); say('¡Tú mandas! ¿Por dónde va el tren?'); put(slot, null);
    const at = game.trip.train.at, spec = v.spec();
    // a qué estaciones irá con la palanca a cada lado
    const next = (lever) => { const s = trainAhead({ at, lever }, 30).map((id) => spec.cells[id]).filter((c) => c.kind === 'station'); return s[0] ? `Hacia ${shortName(s[0].pack)}` : ''; };
    put(acts, settle(h('div.tb-dests.tb-choices', LEVERS.map((lever) => choice({ cls: game.now.lever === lever ? '.es-ahora' : '', ico: v.leverIcon(lever), label: v.leverName(lever), sub: `${next(lever)}${game.now.lever === lever ? ' · Está así' : ''}`, act: `palanca-${lever}`, go: () => send('lever', { lever }) })))));
  }
  function minePlanet(game) {
    say('Elige el planeta de tu pregunta.'); put(slot, null); put(acts, here());
    chooser = planetChooser(v.app, { packs: game.now.packs.map(v.packOf).filter(Boolean), player: v.pawns[v.index] });
    const own = chooser;
    chooser.then((pack) => { if (chooser === own) { chooser = null; ctx.sfx.play('pop'); send('planet', { packId: pack.id }); } });
  }
  /** La pieza de elegir planeta no se cierra desde fuera: si se acaba el tiempo, se pulsa sola y no se mira qué ha salido. */
  function closeChooser() { if (!chooser) return; chooser = null; v.app.querySelector('.tb-pick__opt')?.click(); }

  /* ---------- mi objeto ---------- */
  function paintItem(game) {
    const p = v.pawns[v.index], on = mine && p?.item && ['turno', 'destino'].includes(game.phase) && !game.now?.final && !game.now?.item;
    if (!on) { item?.destroy?.(); item = null; shot = ''; mount(extra); return; }
    const state = { item: p.item, phase: game.phase, roll: game.now.roll ?? null, numbers: itemNumbers(p.item, game.now.roll ?? 0), used: false };
    try {
      if (!item) { item = ItemButton({ reach, onPreview: preview, onUse: useItem }); mount(extra, h('div.via-salva__sitio'), item.el); shot = ''; }
      item.update(state);
      saver(itemShot({ ...state, reach, goals: goalsOf().near.filter((o) => !o.star).map(goalName), exact: !v.quick }));
    } catch (e) { console.warn('[El Gran Viaje] objeto', e); item = null; mount(extra); }
  }

  const useItem = ({ id, n }) => send('item', n == null ? { id } : { id, n });
  /** El truco que salva la tirada: un botón que se ve desde lejos y lo usa de una vez («¡Con Empujón llegas justo a Cronos!»). */
  function saver(s) {
    const now = s ? `${s.id}/${s.n}/${s.text}` : '', box = extra.querySelector('.via-salva__sitio');
    if (now === shot || !box) return;
    shot = now;
    if (!s) { mount(box); return; }
    const look = (on) => { if (s.n) preview(on ? s.n : null); };
    const b = h('button.via-salva', { type: 'button', dataset: { act: 'salvar' }, 'on:click': () => { ctx.sfx.play('powerup'); useItem(s); }, 'on:pointerenter': (e) => { if (e.pointerType === 'mouse') look(true); }, 'on:pointerleave': (e) => { if (e.pointerType === 'mouse' && !sent) look(false); } },
      h('span.via-salva__ico', { aria: { hidden: 'true' } }, itemEl(s.id, { title: null })), h('span.via-salva__t', s.text), s.n ? h('span.via-salva__n', { aria: { hidden: 'true' } }, dieFaceEl(s.n, { gold: true })) : null);
    mount(box, b); v.say(s.text);
    if (!reducedMotion()) animate(b, [{ transform: 'scale(.7)', opacity: 0 }, { transform: 'scale(1.07)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'out' });
  }

  function clear() { closeChooser(); lit = null; v.board.clearLit(); v.board.onRoll = null; v.setGoals([]); try { v.surprise.preview(null); } catch { /* nada */ } }

  const api = {
    el,
    /** De quién es el turno: su cara, su nombre y, si soy yo, bien claro. */
    who(i) {
      if (shown === i && !api.dirty) return;
      shown = i; api.dirty = false;
      const p = v.pawns[i];
      mine = i === v.index && i != null;
      el.classList.toggle('es-mio', mine); el.hidden = !p;
      if (!p) return;
      el.style.setProperty('--pc', p.color);
      mount(avatar, avatarUse(p.avatar), shapeEl(p, { size: null }));
      mount(name, mine ? h('b', '¡Te toca!') : [h('span', 'Le toca a'), h('b', p.name)]);
      name.classList.toggle('is-long', !mine && p.name.length > 9);
      put(slot, null); put(acts, targets(i)); mount(extra); item?.destroy?.(); item = null; say(''); clock.set(null);
      if (mine && !reducedMotion()) animate(el, [{ transform: 'scale(1)' }, { transform: 'scale(1.03)' }, { transform: 'none' }], { duration: 420, easing: 'out' });
    },
    update(game) {
      const now = `${game.id}:${game.seq}`, again = key === now;
      clock.set(['turno', 'numero', 'destino', 'palanca', 'planeta'].includes(game.phase) ? game : null);
      if (again) { paintItem(game); return; }
      key = now; clear(); el.dataset.phase = game.phase === 'destino' && mine ? 'elige' : game.phase;
      const p = v.pawns[shown];
      if (!p) return;
      if (mine) {
        ({ turno: mineTurn, numero: mineNumber, destino: mineDest, palanca: mineLever, planeta: minePlanet })[game.phase]?.(game);
      } else {
        const off = !br.room?.players.find((x) => x.id === p.id)?.connected;
        say(off ? 'Se le ha cortado la conexión. ¡Le esperamos!' : game.phase === 'turno' && game.now?.retry ? `Puede jugar por el emblema de ${shortName(v.packOf(game.now.retry))}.` : (WAIT[game.phase] ?? ''));
        put(slot, game.phase === 'destino' ? chip(game.now.n) : game.phase === 'numero' ? game.now.numbers.map(chip) : null);
        if (!acts.firstChild || game.phase === 'turno') put(acts, targets());
        if (game.phase === 'destino') mark([game.now.n]);
      }
      paintItem(game);
    },
    /** Durante las animaciones no se decide nada. */
    rolling() { clear(); mount(extra); put(slot, h('span.tb-die.tb-die--wait', { aria: { hidden: 'true' } }, '?')); say('El dado rueda…'); clock.set(null); put(acts, targets()); },
    die(numbers) { put(slot, numbers.map(chip)); mark(numbers); say(numbers.length > 1 ? `Un ${numbers[0]} y un ${numbers[1]}` : `¡Un ${numbers[0]}!`); },
    travelling(i, path) { clear(); mount(extra); clock.set(null); const c = v.spec().cells[path.at(-1)]; if (!c) return; say(path.length === 1 ? '1 salto…' : `${path.length} saltos…`); put(acts, tile('Viaja a', c.star ? 'Gran Estrella' : `${c.kind === 'station' ? 'Estación ' : ''}${v.nameOf(c)}`, v.iconOf(c))); },
    idle(text) { clear(); key = ''; clock.set(null); mount(extra); item?.destroy?.(); item = null; if (el.querySelector('button')) { if (slot.querySelector('button')) put(slot, null); put(acts, here()); } if (text != null) say(text); if (el.dataset.phase === 'elige') el.dataset.phase = 'moviendo'; },
    /** Entre un turno y otro pasa algo de todos (el tren, la ronda…): ya no le toca a nadie, y la tarjeta lo dice sin quitarse del sitio. */
    between(title, text = '') {
      if (el.hidden) return;
      api.idle(); mine = false; api.dirty = true; el.classList.remove('es-mio'); el.dataset.phase = 'entre';
      name.classList.toggle('is-long', title.length > 16); mount(name, h('span', title)); put(slot, null); put(acts, null); say(text);
    },
    /** El tablero se ha rehecho: se vuelve a pintar todo. */
    redo() { key = ''; api.dirty = true; },
    get mine() { return mine; },
    destroy() { closeChooser(); clearTimeout(unlock); clock.destroy(); item?.destroy?.(); },
  };
  return api;
}
