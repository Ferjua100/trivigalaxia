// TriviGalaxia — Sala de crucigramas · jugando: cuenta atrás, el tablero y por dónde van los demás.
//   GameScreen(env) → { el, update(snap), hold(), rects(), onEmote(m), destroy() }      env: { ctx, code, exit }
//
// Carrera: arriba, una ficha por jugador con sus filas hechas, nunca sus letras. A dúo: un tablero para los dos; las filas del otro salen
// de su color y se ve en cuál está. Las ayudas son las de la partida, las mismas para todos, y no gastan las guardadas.
// Si se corta la conexión, lo tecleado se queda puesto y sale solo al volver (lo hace el tablero).
import { h, mount, animate, fmtTime, reducedMotion } from '/js/core/dom.js';
import { iconNode } from '/js/ui/index.js';
import { icon, createMascot } from '/js/art/index.js';
import { CrosswordBoard, keyRow } from '/js/ui/cruci-board.js';
import { helpsArt, stageEl } from '/js/art/crucigramas/tablero.js';
import { applyMapPalette, mapInfo } from '/js/art/crucigramas/mapas.js';
import { helpIconEl } from '/js/art/crucigramas/iconos.js';
import { cruSfx } from '/js/audio/crucigramas.js';
import { cruciRooms as cr } from '/js/online/cruci-client.js';
import { EmoteTray, UPDATING, backText, floatEmote } from '/js/views/sala/comun.js';
import { colorOf, face, setClock } from './comun.js';

const HELPS = ['letter', 'column', 'sweep'];
const SOUND = { letter: 'linterna', column: 'llave', sweep: 'escoba' };
const HURRY = 60;                 // segundos: desde aquí el reloj avisa

export function GameScreen({ ctx, exit }) {
  let snap = cr.snapshot, b = null, helping = false, hurried = false, slowT = 0;
  const { mode } = snap.room, duo = mode === 'duo', total = () => snap.room.rows ?? 0;
  const me = () => snap.room.players.find((p) => p.id === snap.you.id);
  const others = () => snap.room.players.filter((p) => p.id !== snap.you.id);

  /* ---------- cabecera: quién va por dónde y el reloj ---------- */
  const runners = new Map();               // id → { el, dots, n, rows }
  const track = h('ul.cruc-corredores', { class: duo ? 'es-duo' : null, aria: { label: duo ? 'Quién ha sacado cada fila' : 'Por dónde va cada uno' } });
  const clockN = h('b', ''), clock = h('span.cru-chapa.cruc-reloj', { role: 'timer', aria: { label: 'Tiempo que queda' } }, icon('cronometro', { size: null }), clockN);
  const tray = EmoteTray({ variant: 'compact', onEmote: (i) => cr.emote(i), onPhrase: (i) => cr.phrase(i) });
  const header = h('header.cru-cabecera.cruc-cab-sala', h('button.cru-mes__flecha.cruc-cab__volver', { type: 'button', aria: { label: 'Salir de la partida' }, dataset: { act: 'salir' }, 'on:click': () => { ctx.sfx.play('back'); exit(); } }, icon('atras', { size: null })), track, clock, tray);
  const ownRows = (p) => (duo ? (b?.view.rows.filter((r) => r.by === p.id).length ?? 0) : p.rows);
  function paintRunners() {
    const ids = new Set(snap.room.players.map((p) => p.id));
    for (const [id, r] of runners) if (!ids.has(id)) { r.el.remove(); runners.delete(id); }
    for (const p of [me(), ...others()].filter(Boolean)) {
      let r = runners.get(p.id);
      if (!r) {
        r = { dots: h('span.cruc-corredor__puntos', { aria: { hidden: 'true' } }), n: h('small'), rows: 0, face: h('span.cruc-corredor__cara', face(p)) };
        r.el = h('li.cruc-corredor', { style: { '--quien': colorOf(p) }, dataset: { id: p.id } }, r.face, h('span.cruc-corredor__texto', h('b', p.id === snap.you.id ? 'Tú' : p.name), r.dots), r.n);
        runners.set(p.id, r); track.append(r.el);
      }
      const n = ownRows(p), left = !(p.finishedAt && !duo) && (p.left || !p.connected);      // quien ha terminado ya no hace falta
      if (r.dots.children.length !== total()) mount(r.dots, Array.from({ length: total() }, () => h('i')));
      [...r.dots.children].forEach((d, i) => d.classList.toggle('es-hecho', i < n));
      r.n.textContent = p.finishedAt && !duo ? '¡Ya!' : String(n);
      r.el.classList.toggle('es-fuera', left); r.el.classList.toggle('es-meta', !!p.finishedAt && !duo);
      r.el.setAttribute('aria-label', `${p.id === snap.you.id ? 'Tú' : p.name}: ${n} de ${total()} filas${!left ? '' : p.left ? ', se ha ido' : ', reconectando'}`);
      if (n > r.rows && !reducedMotion()) animate(r.face, [{ transform: 'none' }, { transform: 'translateY(-22%) scale(1.12)' }, { transform: 'none' }], { duration: 380 });
      r.rows = n;
    }
    track.dataset.n = runners.size;
  }
  function tick() {
    const { room } = snap;
    if (room.phase === 'countdown') { paintCount(); return; }
    if (room.phase !== 'playing' || !room.endsAt || cr.updating) return;
    const left = Math.ceil(cr.remaining(room.endsAt) / 1000);
    setClock(clockN, fmtTime(left));
    const hurry = left <= HURRY;
    clock.classList.toggle('es-poco', hurry);
    if (hurry && !hurried) { hurried = true; if (!room.lastCallAt && b && !me()?.finishedAt) b.note('¡Queda un minuto!', { tono: 'espera' }); }
    if (left <= 5 && left > 0 && tick.last !== left && !me()?.finishedAt) ctx.sfx.play('tick');
    tick.last = left;
    if (!done.hidden) setClock(doneClock, fmtTime(left));
  }

  /* ---------- ayudas de la partida ---------- */
  const bagN = h('b', ''), bag = h('span.cruc-bolsa-sala', { role: 'img' }, h('span.cruc-bolsa-sala__cara', helpIconEl('send', { size: null }), bagN), h('span', 'Ayudas'));
  const helps = helpsArt({ counts: {}, onHelp: (kind) => { if (kind === 'secret') { if (b?.guessing) b.closeSecret(); else if (!cr.updating) b?.askSecret(); } else help(kind); } });
  mount(bag.firstChild, iconNode('mochila'), bagN);
  helps.el.querySelector('.cru-ayuda--word').replaceWith(bag);
  helps.el.prepend(bag);
  helps.el.classList.add('cruc-ayudas-sala');
  function paintHelps() {
    const n = snap.you.helpsLeft, known = b?.view.secret.known;
    bagN.textContent = String(n);
    bag.setAttribute('aria-label', duo ? `Os quedan ${n} ayudas entre los dos` : `Te quedan ${n} ayudas en esta carrera`);
    bag.classList.toggle('es-vacia', !n);
    helps.update({ off: [...(n ? [] : HELPS), ...(known ? ['secret'] : []), ...(known || (b && keyRow(b.view) < 0) ? ['column'] : [])] });
  }
  async function help(kind) {
    if (helping || !b || b.view.done || !HELPS.includes(kind)) return;
    if (!snap.you.helpsLeft) { b.note(duo ? 'Ya no os quedan ayudas en esta partida' : 'Ya no te quedan ayudas en esta carrera'); return; }
    if (b.guessing) b.closeSecret();
    let { row, cell } = b.selected;
    if (kind !== 'column' && b.view.rows[row].done) { row = b.view.rows.findIndex((r) => !r.done); if (row < 0) return; b.select(row); ({ cell } = b.selected); }
    if (kind === 'column' && (row = keyRow(b.view, row)) < 0) { b.note('Ya se ven todas las letras de la secreta'); return; }     // la de esta fila ya se ve: a la siguiente
    const line = b.view.rows[row];
    if (kind === 'sweep' && line.removed.length) { b.note('En esta fila ya has pasado la Escoba'); return; }
    helping = true;
    cruSfx.play(SOUND[kind]);
    try {
      const { outcome } = await cr.help(kind, row, kind === 'letter' && !line.cells[cell] ? cell : null, b.view.helps);
      if (outcome.status === 'stale') b.note('El tablero estaba en otro sitio: ya está al día');
      else if (outcome.status !== 'used') b.note(kind === 'column' ? 'Ya se ven todas las letras de la secreta' : 'Aquí no hacía falta');
      else if (kind === 'sweep') b.note('¡Listo! Fuera letras que no están');
    } catch (e) { b?.note(e.isNetwork ? 'Sin conexión. No has gastado la ayuda' : e.message, { tono: 'espera' }); } finally { helping = false; }
  }
  const offKeys = ctx.keys(Object.fromEntries([...HELPS, 'secret'].map((kind, i) => [String(i + 1), () => { if (!b || !done.hidden) return false; if (kind === 'secret') { if (b.guessing) b.closeSecret(); else b.askSecret(); } else help(kind); return undefined; }])));

  /* ---------- lo que tapa el tablero ---------- */
  const el = h('div.cruc-juego.cruc-sala-juego');
  const stage = h('div.cru-partida.cruc-salida', snap.room.map ? stageEl(snap.room.map, { zone: 2 }) : null);
  if (snap.room.map) applyMapPalette(stage, snap.room.map);
  const countN = h('span.cruc-salida__n', ''), count = h('div.cruc-salida__centro', { role: 'status' }, h('p.cruc-salida__lugar', mapInfo(snap.room.map)?.name ?? 'Crucigrama'), h('ul.cruc-salida__caras', snap.room.players.filter((p) => !p.left).map((p) => h('li', { style: { '--quien': colorOf(p) } }, h('span', face(p)), h('b', p.id === snap.you.id ? 'Tú' : p.name)))), countN, h('p.cruc-salida__que', duo ? '¡Un tablero para los dos!' : '¡A ver quién acaba antes!'));
  stage.append(count);
  function paintCount() {
    const n = Math.max(0, Math.ceil(cr.remaining(snap.room.startsAt) / 1000)), text = n > 0 ? String(n) : '¡Ya!';
    if (countN.textContent === text) return;
    countN.textContent = text; ctx.sfx.play('countdown', { n: Math.min(3, n) });
    if (!reducedMotion()) animate(countN, [{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'back' });
  }
  // he terminado: mi tablero se queda a la vista y espero a los demás
  const doneClock = h('b', ''), doneText = h('span'), done = h('div.cruc-meta', { role: 'status' }, h('b.cruc-meta__titulo', '¡Has terminado!'), h('p', doneText, ' Queda ', doneClock));
  done.hidden = true;
  function paintDone() {
    const mine = me();
    done.hidden = duo || !mine?.finishedAt || snap.room.phase !== 'playing';
    if (done.hidden) return;
    const place = 1 + others().filter((p) => p.finishedAt && p.finishedAt < mine.finishedAt).length;
    done.firstChild.textContent = place === 1 ? '¡Nadie ha acabado antes que tú!' : `¡Has quedado en el puesto ${place}!`;
    doneText.textContent = 'Los demás siguen con el suyo.';
  }
  // el juego se actualiza, o ya ha vuelto y faltan jugadores
  const lumi = createMascot({ size: 120, mood: 'sleep' }), holdTitle = h('b'), holdText = h('p');
  const pause = h('div.cruc-pausa', { role: 'status' }, h('div.cruc-pausa__caja.cruc-papel', lumi.el, h('div', holdTitle, holdText)));
  pause.hidden = true;
  function hold() {
    clearTimeout(slowT);
    const { restart, phase } = snap.room, on = !!cr.updating || phase === 'paused';
    pause.hidden = !on;
    b?.setBusy(on || !!me()?.finishedAt);
    if (!on) return;
    const back = !cr.updating && restart;
    holdTitle.textContent = back ? 'Volviendo a la partida…' : UPDATING.title;
    holdText.textContent = back ? `${backText(restart, 'jugadores')}. Seguimos enseguida.` : UPDATING.text;
    if (!back) slowT = setTimeout(() => { holdText.textContent = UPDATING.slow; }, UPDATING.slowMs);
  }

  /* ---------- el tablero ---------- */
  const names = () => Object.fromEntries(snap.room.players.map((p) => [p.id, { name: p.id === snap.you.id ? '¡Bien!' : p.name, color: colorOf(p) }]));
  /** Con la partida parada (o el juego volviendo) la palabra espera, como si no hubiera red. */
  async function send(ask) {
    try { return await ask(); } catch (e) {
      if (e.code === 'wrong_phase' && ['paused', 'countdown'].includes(cr.room?.phase)) e.isNetwork = true;
      if (e.code === 'wrong_phase' && cr.room?.phase === 'finished') e.name = 'AbortError';
      throw e;
    }
  }
  function build() {
    b = CrosswordBoard(ctx, {
      view: snap.you.board, map: snap.room.map, zone: 2, header, helps: helps.el, players: duo ? names() : null,
      onWord: (row, word) => send(() => cr.word(row, word)),
      onSecret: (word) => send(() => cr.secret(word)),
      onSecretMode: (on) => helps.el.querySelector('.cru-ayuda--secret')?.classList.toggle('es-puesta', on),
      onSelect: (row) => { if (duo) cr.focus(row); },
    });
    b.el.classList.add('es-sala');
    mount(el, b.el, done, pause);
    if (duo) { for (const p of others()) b.setFocus(p.id, p.focus ?? null); cr.focus(b.selected.row); }
    if (!me()?.finishedAt) b.start();
  }
  // Lo que hace cada uno. La jugada propia trae su resultado; la del compañero, solo el tablero nuevo.
  function onBoard(m) {
    if (!b) return;
    const mine = m.by === snap.you.id, before = b.view;
    const moving = b.update(m.board, mine ? m.outcome : null);
    paintRunners(); paintHelps(); paintDone();
    if (!mine) {
      const who = snap.room.players.find((p) => p.id === m.by)?.name ?? 'Tu compañero', { outcome } = m;
      if (outcome.status === 'right' && outcome.type === 'word') b.note(`¡${who} ha sacado ${m.board.rows[outcome.row].word}!`);
      else if (outcome.status === 'right') b.note(`¡${who} ha adivinado la palabra secreta!`);
      else if (outcome.status === 'used') b.note(`${who} ha usado una ayuda`);
    } else if (m.board.done && !duo) { b.setBusy(true); moving.then(() => { if (b) { cruSfx.play('secreta', { n: m.board.secret.len }); ctx.sfx.play('correct', { combo: 3 }); } }); } else if (m.outcome.type === 'secret' && m.outcome.status === 'right') {
      ctx.sfx.play('correct', { combo: 3 });
      b.note(before.done ? '¡Es esa!' : '¡Es esa! Ya tienes todas esas letras', { ms: 4500 });
    }
  }
  function onProgress(p, before) {
    paintRunners(); paintDone();
    if (p.finishedAt && !me()?.finishedAt) { ctx.sfx.play('notify'); b?.note(`¡${p.name} ha terminado! Te queda un minuto`, { tono: 'espera', ms: 5000 }); } else if (p.rows > before) ctx.sfx.play('tick');
  }
  function onFocus(m) { if (duo) b?.setFocus(m.playerId, m.row); }

  function update(next) {
    snap = next;
    const { room, you } = snap;
    if (room.phase === 'countdown' && !you.board) { if (!b) { if (!stage.isConnected) mount(el, stage, pause); paintCount(); } } else if (you.board && !b) build();
    else if (you.board) {
      b.update(you.board, null);
      if (duo) { b.setPlayers(names()); for (const p of others()) b.setFocus(p.id, p.left ? null : p.focus ?? null); cr.focus(b.selected.row); }
    } else if (!b && !stage.isConnected) { count.hidden = true; mount(el, stage, pause); }     // ha entrado con la partida parada
    paintRunners(); paintHelps(); paintDone(); hold(); tick();
  }
  const offs = [cr.on('board', onBoard), cr.on('progress', onProgress), cr.on('focus', onFocus), offKeys];
  const timer = setInterval(tick, 200);
  update(snap);

  return {
    el, update, hold,
    /** Dónde están las letras doradas, para que vuelen al descubrir la palabra. */
    rects: () => (b?.el.isConnected && b.view.done ? b.art.secretRects() : []),
    onEmote(m) { const p = cr.room?.players.find((x) => x.id === m.playerId); floatEmote(runners.get(m.playerId)?.face, m, p?.name); if (p?.id !== cr.you?.id) ctx.sfx.play('emote'); },
    closeSecret: () => { if (!b?.guessing) return false; b.closeSecret(); return true; },
    destroy() { offs.forEach((off) => off()); clearInterval(timer); clearTimeout(slowT); b?.destroy(); b = null; lumi.destroy(); },
  };
}
