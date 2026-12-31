// Clásicos · AJEDREZ · EL FINAL (docs/AJEDREZ.md §12 y §14.4): quién gana y por qué, el tablero como ha quedado, dos o tres cosas ciertas de tu partida, lo que te llevas y ¡Otra!
// Con la forma de clasicos-sala/final.js.
//
//   ChessFinal(env, { live }) → { el, update(room | null), onEmote(msg), destroy() }     env: { ctx, code, go, exit, streak, tables? }. live: se acaba de ver la última jugada
//   openMate(moves, { host, under: [lo que queda debajo], onClose }) → { close() }      «Haz tú el mate»: la posición de antes del final. Vale cualquier mate y no se cobra
//
// Quien pierde no lee «has perdido»: lee quién ha ganado, lo que ha hecho y puede buscar el mate. update(null): la sala se ha cerrado, y los resultados se quedan.
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, RewardChips, iconNode, showRewards } from '/js/ui/index.js';
import { createGuide, guideEl } from '/js/art/index.js';
import { line } from '/js/art/guias/frases/index.js';
import { emoteNews } from '/js/online/emote-news.js';
import { guideNews } from '/js/online/guide-news.js';
import { isBigReward } from '/js/views/inicio/comun.js';
import { podiumEl } from '/js/art/clasicos/portada.js';
import { piezaEl } from '/js/art/clasicos/ajedrez.js';
import { tables as live$ } from '/js/online/tables-client.js';
import { LIMITS } from '/shared/clasicos/online.js';
import { UNPAID } from '/shared/clasicos/ajedrez/opciones.js';
import { replay } from '/shared/clasicos/ajedrez/partida.js';
import { legalFrom, toFen } from '/shared/clasicos/ajedrez/reglas.js';
import { hintsOf, openStep, tryStep } from '/shared/clasicos/ajedrez/aprender.js';
import { Bubble, avatarOf, emoteBar, enterError } from '../clasicos/comun.js';
import { boardPrefs, mountBoard } from './tablero.js';
import { chessSfx } from './sonido.js';
import { dialogKeys } from './teclado.js';
import { createVoice, colorAt, ending, facts, follow, nameAt } from './voz.js';
import { openReplay } from './repasar.js';
import { round } from './piezas.js';

const css = () => { for (const f of ['/css/views/clasicos.css', '/css/views/clasicos-sala.css', '/css/views/ajedrez-mesa.css', '/css/views/ajedrez-tablero.css', '/js/art/clasicos/ajedrez.css']) void useCss(f); };

/** Monedas y gemas que tenía antes de lo que da subir de nivel o un logro: lo demás ya lo ha visto en «Te llevas». */
function before(me, { gems = 0, levelUps = [] } = {}) {
  const up = (key) => levelUps.reduce((n, x) => n + (x.rewards?.[key] ?? 0), 0);
  return { coins: Math.max(0, (me?.coins ?? 0) - up('coins')), gems: Math.max(0, (me?.gems ?? 0) - gems - up('gems')) };
}
/** «Nora 2 · Leo 1», o «Vais 1 a 1». Desde la segunda; solo la ven quienes están en la mesa. */
function tally(room) {
  const [a, b] = [...room.people].filter((p) => p.seat !== null).sort((x, y) => (y.wins ?? 0) - (x.wins ?? 0)); if (!a || !b || (a.wins ?? 0) + (b.wins ?? 0) < 2) return '';
  if (a.wins === b.wins) return room.you.seat === null ? `Van ${a.wins} a ${b.wins}` : `Vais ${a.wins} a ${b.wins}. ¿La del desempate?`;
  return `${a.name} ${a.wins} · ${b.name} ${b.wins}`;
}

export function ChessFinal(env, { live = false } = {}) {
  css();
  const { ctx } = env, tables = env.tables ?? live$, first = tables.room, { final, people, you } = first, seat = you.seat, mine = final.you, juego = follow(first.state.moves ?? ''), over$ = ending(first, juego), { title, sub, won, draw, mate } = over$, news = new AbortController();
  let room = first, over = false, dead = false, sending = false, layer = null;
  const person = (s) => people.find((p) => p.seat === s), moves = juego.hist.length;
  const lost = seat !== null && final.winners.length > 0 && !won;
  // en el torneo, quien no gana lee lo mismo que en su sala: «¡Bien jugado!», y debajo quién ha ganado (docs/TORNEO-AJEDREZ.md §6.5)
  const head = first.batch && lost ? '¡Bien jugado!' : title, under = first.batch && lost ? [title, sub].filter(Boolean).join('. ') : sub;

  /* ---------- quién gana ---------- */
  const tallyEl = h('p.fi-cuenta', { hidden: true }), faces = final.winners.length ? final.winners.map(person) : draw ? [person(0), person(1)] : [];
  const podium = faces.some(Boolean) ? h('div.cla-podio', { aria: { hidden: 'true' } }, podiumEl(faces.filter(Boolean).map(avatarOf))) : h('div.cla-podio.es-nadie', { aria: { hidden: 'true' } }, guideEl({ size: null, mood: 'happy', animated: true }));

  /* ---------- lo que te llevas y lo que dice la guía ---------- */
  const said = h('div.cla-premio__dice'), rewards = mine?.rewards, any = rewards && (rewards.coins || rewards.gems || rewards.xp), why = mine?.paid?.why ? UNPAID[mine.paid.why] : '';
  const words = !mine ? '¡Qué partida! ¿Te sientas en la siguiente?' : won ? line('win', '¡Qué final! Enhorabuena.') : lost && mate ? `¡Buena partida! ¿Buscas el mate de ${nameAt(first, final.winners[0])}?` : draw ? '¡Qué cerca! Nadie gana y nadie pierde.' : over$.saved ? 'La tenéis en Partidas. ¡Hasta la próxima!' : final.reason === 'nostart' ? '¿Lo intentáis otra vez?' : first.batch ? '¡Vaya partida!' : line('end', '¡Vaya partida! ¿Otra?');
  mount(said, Bubble(words));
  const find = lost && mate ? Button({ label: 'Haz tú el mate', icon: 'cerebro', variant: 'success', dataset: { act: 'mate' }, onClick: () => { if (!layer) layer = openMate(juego.moves, { host: el, under: inside, onClose: () => { layer = null; } }); } }) : null;
  const prize = h('section.cla-panel.cla-premio.fi-premio', { aria: { label: 'Lo que te llevas' } }, h('span.cla-premio__guia', { aria: { hidden: 'true' } }, guideEl({ size: null, mood: won ? 'celebrate' : 'happy', animated: true })),
    h('div', said, find, any ? h('div.cla-premio__f', h('span', 'Te llevas'), RewardChips(rewards)) : null, why ? h('p.cla-fino', why) : null));

  /* ---------- el tablero y tu partida ---------- */
  const site = h('div.fi-tab'), prefs = boardPrefs();
  const board = moves ? mountBoard(site, { readOnly: true, flip: seat !== null && colorAt(first, seat) === 'b', theme: prefs.theme, coords: prefs.letters ? undefined : false, sfx: false }) : null;
  board?.set({ pos: juego.pos, last: juego.last, attackers: juego.checkers }, { animate: false });
  const good = seat === null ? [] : facts(first, juego, seat), result = final.winners.length ? (colorAt(first, final.winners[0]) === 'w' ? '1-0' : '0-1') : draw ? '1/2-1/2' : null;
  const see = Button({ label: 'Ver la partida', icon: 'ojo', variant: 'info', dataset: { act: 'ver' }, onClick: () => {
    if (layer) return;
    const n = Math.ceil(moves / 2);
    layer = openReplay({ moves: juego.moves, white: person(first.state.white) ?? { name: 'Alguien' }, black: person(1 - first.state.white) ?? { name: 'Alguien' }, flip: seat !== null && colorAt(first, seat) === 'b', result, date: new Date().toISOString(), host: el, under: inside, sub: `${final.winners.length ? `Ganó ${nameAt(first, final.winners[0])}` : draw ? 'Tablas: un empate' : 'Guardada'} · ${n} ${n === 1 ? 'jugada' : 'jugadas'}`, end: sub, onClose: () => { layer = null; } });
  } });
  const recap = moves ? h('section.cla-panel.fi-repaso', site, h('div.fi-t', h('h2', seat === null ? 'La partida' : 'Tu partida'), good.length ? h('ul', good.map((x) => h('li', h('span', { aria: { hidden: 'true' } }, piezaEl(x.piece, { title: false })), h('b', x.text)))) : h('p.cla-fino', 'Se puede ver paso a paso.')), h('div.fi-b', see)) : null;

  /* ---------- ¡Otra! ---------- */
  const status = h('p.cla-final__estado', { role: 'status' }), emotes = emoteBar(ctx, { variant: 'compact', anchor: (id) => (final.winners.some((s) => person(s)?.id === id) ? podium : null), avoid: '.cla-final h1, .fi-tab, .cla-premio__dice' });
  // En una mesa de torneo (`room.batch`, docs/TORNEO-AJEDREZ.md §7.1) no hay «¡Otra!»: en su sitio va lo que ha sacado («+1 punto»; con el cuadro hecho, `env.batch.wins`: «3 partidas
  // ganadas») y se sigue con el torneo (`env.batch.go`, o salir). env.batch: { wins?: number, go?: () => void }
  const batch = first.batch ? env.batch ?? {} : null, got = !batch ? '' : Number.isInteger(batch.wins) ? `${batch.wins} ${batch.wins === 1 ? 'partida ganada' : 'partidas ganadas'}` : won ? '+1 punto' : draw ? '+½ punto' : '';
  const again = batch ? Button({ label: 'Seguir', icon: 'jugar', size: 'lg', shine: true, sound: 'clickBig', dataset: { act: 'seguir' }, attrs: { 'data-autofocus': '' }, onClick: () => (batch.go ? batch.go() : env.exit()) })
    : Button({ label: '¡Otra!', icon: 'recargar', size: 'lg', shine: true, sound: 'clickBig', dataset: { act: 'otra' }, attrs: { 'data-autofocus': '' }, onClick: () => { want(!wants()); } });
  const leave = Button({ label: 'Salir', variant: 'secondary', size: 'lg', sound: 'back', dataset: { act: 'salir' }, onClick: () => env.exit() });
  if (first.batch) leave.hidden = Boolean(env.batch?.go);      // en el torneo se sigue; salir de él está en su pantalla
  const wants = () => [...room.people, ...room.watching].some((p) => p.id === room.you.id && p.again);
  async function want(yes) {
    if (sending || over) return;
    sending = true;
    try { await tables.again(yes); } catch (e) { enterError(ctx, e, env.go); } finally { sending = false; if (!dead) paint(); }
  }
  function paint() {
    if (batch) { emotes.el.hidden = over || room.you.seat === null; if (status.textContent !== got) status.textContent = got; return; }
    const here = [...room.people, ...room.watching].filter((p) => p.id !== room.you.id && p.connected !== false), yes = here.filter((p) => p.again).map((p) => p.name), left = room.clock?.kind === 'again' ? Math.ceil(tables.left(room.clock.endsAt) / 1000) : null, on = wants();
    again.hidden = over; emotes.el.hidden = over || room.you.seat === null;
    if (again.dataset.on !== String(on)) { again.dataset.on = String(on); again.setLabel(on ? '¡Vale!' : '¡Otra!'); again.setAttribute('aria-pressed', String(on)); again.setAttribute('aria-label', on ? 'Otra: has dicho que sí. Toca para cambiarlo' : '¡Otra!'); }
    const others = yes.length ? `${yes.join(' y ')} ${yes.length === 1 ? 'quiere' : 'quieren'} otra` : '';
    const text = over ? 'Esta sala ya se ha cerrado.' : left !== null ? `${on || !others ? '' : `${others}. `}Empieza en ${Math.max(0, left)}…` : !here.length ? 'Ya no queda nadie más en la sala.' : on ? 'Esperando a la otra persona…' : others;
    if (status.textContent !== text) status.textContent = text;
    status.setAttribute('aria-live', left !== null && left < room.clock.ms / 1000 - 1 ? 'off' : 'polite');
    const count = over ? '' : tally(room);
    tallyEl.hidden = !count; if (tallyEl.textContent !== count) tallyEl.textContent = count;
  }
  const ticking = setInterval(() => { if (room.clock?.kind === 'again') paint(); }, 250);

  const inside = [h('div.cla-final__in',
    h('div.cla-final__podio', h('h1', { tabindex: '-1' }, head), under ? h('p.cla-final__sub', under) : null, podium, tallyEl, mine || !recap ? prize : h('section.cla-panel.cla-premio.fi-premio', h('span.cla-premio__guia', { aria: { hidden: 'true' } }, guideEl({ size: null, mood: 'happy', animated: true })), h('div', said))),
    recap ? h('div.cla-final__lado', recap) : null),
  h('footer.cla-pie', emotes.el, status, leave, again)];
  const el = h('div.cla-final.fi', { class: { 'es-ganar': won, 'es-corta': !recap, 'con-mate': !!find } }, h('span.cla-final__rayos', { aria: { hidden: 'true' } }), inside);
  paint();

  /* ---------- ceremonia ---------- */
  // lo que tenía antes de «¡Y además…!»: lo de acabar ya se ha visto arriba, y sin esto el contador saldría de cero
  const walletBefore = Promise.resolve(ctx.session.refresh()).catch(() => null).then(() => before(ctx.session.me, rewards ?? {}));
  if (live && won) ctx.timeout(() => { if (!dead) ctx.fx?.confetti?.(); }, 250);
  ctx.timeout(async () => {
    if (dead || !rewards || !live) return;
    if (isBigReward(rewards)) await showRewards({ ...rewards, coins: 0, xp: 0 }, { signal: news.signal, title: '¡Y además…!', before: await walletBefore });
    if (!dead && !news.signal.aborted) { await guideNews(rewards, { signal: news.signal }); emoteNews(rewards, { signal: news.signal }); }
  }, 2600);
  const played = (env.streak = live ? (env.streak ?? 0) + 1 : env.streak ?? 1);
  if (played === LIMITS.breakAfter) ctx.timeout(() => { if (!dead) mount(said, Bubble('¡Qué rato más bueno! ¿Un descansito?')); }, 3200);

  return {
    el,
    update(next) {
      if (next) room = next; else over = true;
      if (room.clock?.kind === 'again' && layer && wants()) { layer.close(); layer = null; }          // empieza otra: que no pille mirando
      paint();
    },
    onEmote: (m) => emotes.show(m),
    destroy() { dead = true; clearInterval(ticking); news.abort(); emotes.destroy(); layer?.close(); board?.destroy(); },
  };
}

/* ───── «Haz tú el mate» ───── */
export function openMate(moves, { host = document.body, under = [], onClose = null } = {}) {
  css();
  const back = document.activeElement, n = (moves.match(/[a-h][1-8][a-h][1-8][QRBN]?/g) ?? []).length, start = replay(moves, { plies: n - 1 }).pos, color = start.turn;
  const step = { id: 'mate', kind: 'mate', fen: toFen(start) }; let st = openStep(step), hint = 0, busy = 0, open = true, done = false;
  const guide = createGuide({ size: '100%', mood: 'cheer', title: null }), tTitle = h('b'), tText = h('p'), site = h('div.aj-sitio');
  const hintBtn = Button({ label: 'Una pista', icon: 'cerebro', variant: 'info', dataset: { act: 'pista' }, onClick: () => { tip(); } }), retry = Button({ label: 'Otra vez', icon: 'recargar', variant: 'secondary', dataset: { act: 'repetir' }, onClick: () => { again(); board.focus(hintsOf(step, st)?.from ?? 'e4'); } }), out = Button({ label: 'Volver', variant: 'secondary', dataset: { act: 'volver' }, onClick: () => { close(); } });
  const el = h('section.aj-mesa.re.fi-mate', { aria: { label: 'Haz tú el mate' } }, h('header.aj-cab', round('Volver', iconNode('back'), 'es-salir', () => close()), h('span.aj-cab__t', h('h1', { tabindex: '-1' }, 'Haz tú el mate'), h('small', `Juegan ${color === 'w' ? 'blancas' : 'negras'}`))), site,
    h('div.aj-aviso', h('span.aj-aviso__guia', { aria: { hidden: 'true' } }, guide.el), h('div.aj-aviso__t', tTitle, tText)), h('div.aj-lado', h('div.fi-mate__b', out, retry, hintBtn)));
  const box = h('div.re-encima', { role: 'dialog', aria: { modal: 'true', label: 'Haz tú el mate' } }, el), voice = createVoice(el), prefs = boardPrefs();
  const say = (t, p = '', mood = 'happy') => { tTitle.textContent = t; tText.textContent = p; guide.setMood(mood); voice.say(`${t}. ${p}`); voice.read(`${t}. ${p}`); };
  const board = mountBoard(site, {
    flip: color === 'b', theme: prefs.theme, coords: prefs.letters ? undefined : false, help: true, confirm: false,
    legal: (sq) => legalFrom(st.pos, sq),
    onRefuse(from, to) { const { why } = tryStep(step, st, { from, to }); if (why) { board.set({ marks: why.squares }); say('Ahí no puede ir', why.text, 'think'); } },
    onMove(m) {
      const r = tryStep(step, st, { from: m.from, to: m.to, ...(m.promo && { promo: m.promo }) });
      if (r.status === 'done') { done = true; board.set({ pos: r.end, last: m, marks: [], turn: null }); chessSfx.play('gana', { delay: 0.2 }); say('¡Jaque mate!', 'Lo has encontrado.', 'celebrate'); hintBtn.hidden = true; out.focus({ preventScroll: true }); return; }
      if (r.status === 'no') { board.back(); say('Ahí no puede ir', r.why.text, 'think'); return; }
      board.set({ pos: r.end, last: m, marks: r.why.squares, turn: null }); say('Todavía no es mate', r.why.text, 'think');
      const mineNow = ++busy; retry.focus({ preventScroll: true }); setTimeout(() => { if (open && mineNow === busy && !done) again(); }, 3400);
    },
  });
  const last = follow(moves).hist.at(-2)?.move ?? null;
  function again() { busy += 1; done = false; hint = 0; st = openStep(step); hintBtn.hidden = false; board.set({ pos: st.pos, last, marks: [], turn: color }); }
  function tip() {
    if (done || hint >= 2) return;
    if (board.picked) board.pick(null);
    const saved = hint; if (tText.textContent && busy) { again(); hint = saved; }
    const way = hintsOf(step, st); if (!way) return;
    hint += 1; board.set({ marks: hint === 1 ? [way.from] : [way.from, way.to] }); say('Una pista', hint === 1 ? 'Mueve esta pieza.' : 'Y va aquí.', 'cheer'); hintBtn.hidden = hint >= 2; if (hint >= 2) board.focus(way.to);
  }
  const offKeys = dialogKeys(box, { onCancel: () => close() });
  function close() { if (!open) return; open = false; offKeys(); board.destroy(); guide.destroy(); voice.stop(); box.remove(); under.forEach((x) => x.removeAttribute('inert')); if (back?.isConnected) back.focus({ preventScroll: true }); onClose?.(); }
  host.append(box); under.forEach((x) => x.setAttribute('inert', ''));
  again(); say('¿Dónde está el mate?', 'Una jugada y el rey no puede escapar. Vale cualquiera que dé mate.', 'cheer');
  el.querySelector('h1').focus({ preventScroll: true });
  return { close, board };
}
