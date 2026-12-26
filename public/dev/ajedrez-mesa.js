// «Clásicos» · MUESTRA de la mesa de ajedrez, sin servidor, con los mensajes de ajedrez-ejemplos.js.
//   (sin parámetros) el índice · ?ver=<ejemplo> una situación (&pantalla=final: la pantalla del final) · ?vacia=1 la mesa montada y nada más: los mensajes los manda quien mira (las pruebas)
//   ?cinta=1 una partida de 80 medias jugadas, una detrás de otra (&prisa=1 sin esperar): al acabar, window.muestra.cinta lleva los fotogramas · ?tablero=1 el tablero solo
//   ?repasar=1 repasar una partida · ?mate=1 «Haz tú el mate»
//   &coge=<casilla> la coge · &va=<casilla> y la lleva · &abre=<acabar|ajustes|ayuda|gestos> · &tema=papel|noche · &confirma=1 · &letra=grande|facil · &contraste=alto · &quieto=1
// window.muestra: { EXAMPLES, mesa, enviar(room), hecho: [lo mandado], act: función que contesta (se puede cambiar), ver(id), final }
import { h } from '/js/core/dom.js';
import { mountChess } from '/js/views/ajedrez/mesa.js';
import { mountBoard, savePref } from '/js/views/ajedrez/tablero.js';
import { ChessFinal, openMate } from '/js/views/ajedrez/final.js';
import { Replay } from '/js/views/ajedrez/repasar.js';
import { startPosition, applyMove } from '/shared/clasicos/ajedrez/reglas.js';
import { EXAMPLES } from '/dev/ajedrez-ejemplos.js';

const q = new URLSearchParams(location.search), main = document.getElementById('mesa-dev'), root = document.documentElement;
root.classList.toggle('large-text', q.get('letra') === 'grande'); root.classList.toggle('dyslexia', q.get('letra') === 'facil'); root.classList.toggle('high-contrast', q.get('contraste') === 'alto');
root.classList.toggle('reduce-motion', q.has('quieto') || matchMedia('(prefers-reduced-motion: reduce)').matches);
if (q.has('tema')) savePref('theme', q.get('tema')); if (q.has('confirma')) savePref('confirm', q.get('confirma') === '1');

/** La partida de las capturas: París, 1858. */
const OPERA = 'e2e4e7e5g1f3d7d6d2d4c8g4d4e5g4f3d1f3d6e5f1c4g8f6f3b3d8e7b1c3c7c6c1g5b7b5c3b5c6b5c4b5b8d7e1c1a8d8d1d7d8d7h1d1e7e6b5d7f6d7b3b8d7b8d1d8';
const later = (fn, ms) => setTimeout(fn, ms);
const ctx = { sfx: { play() {} }, timeout: later, session: { me: { coins: 0, gems: 0, settings: null }, refresh: async () => {} }, fx: null, navigate: (to) => { muestra.hecho.push(['navigate', to]); } };
const muestra = window.muestra = { EXAMPLES, OPERA, mesa: null, final: null, hecho: [], act: async () => null, ver: (id) => { muestra.final?.destroy(); muestra.final = null; abrir(); return muestra.enviar(EXAMPLES[id]); }, fin: (id) => { muestra.mesa?.destroy(); muestra.mesa = null; muestra.final?.destroy(); acabar(EXAMPLES[id], false); } };
const note = (name) => async (...a) => { muestra.hecho.push([name, ...a]); return null; };
function abrir() {
  muestra.mesa?.destroy();
  muestra.mesa = mountChess(main, { act: (move) => { muestra.hecho.push(['act', move]); return muestra.act(move); }, emote: note('emote'), leave: note('leave'), here: note('here'), finish: note('finish'), mute: note('mute') });
  muestra.enviar = (room) => (room.phase === 'finished' ? muestra.mesa.end(room) : muestra.mesa.update(room));
}
function acabar(room, live) {
  const fake = { room, again: async (yes) => { muestra.hecho.push(['again', yes]); fake.room = { ...fake.room, seq: fake.room.seq + 1, people: fake.room.people.map((p) => (p.id === fake.room.you.id ? { ...p, again: yes } : p)) }; muestra.final.update(fake.room); }, emote: note('emote'), left: (at) => Math.max(0, at - room.now) };
  muestra.final = ChessFinal({ ctx, code: room.code, go: note('go'), exit: note('exit'), streak: 0, tables: fake }, { live });
  main.replaceChildren(muestra.final.el);
}

const ver = q.get('ver');
if (q.has('tablero')) {
  let pos = startPosition();
  const box = h('div'); box.style.width = 'min(100vw, 100vh)'; main.append(box);
  const board = mountBoard(box, { confirm: q.has('confirma'), onMove(m) { muestra.hecho.push(['move', m.from + m.to]); pos = applyMove(pos, m); board.set({ pos, last: m, turn: pos.turn }); }, onRefuse: (from, to) => muestra.hecho.push(['no', from + to]) });
  board.set({ pos, turn: 'w' }); muestra.board = board;
} else if (q.has('repasar')) {
  const [a, b] = EXAMPLES['mi-turno'].people;
  main.append((muestra.repaso = Replay({ moves: OPERA, white: a, black: b, sub: 'Ganó Nora · 17 jugadas', at: Number(q.get('n') ?? 31), onBack: note('back') })).el);
} else if (q.has('mate')) { muestra.mate = openMate(EXAMPLES['final-mate-pierdo'].state.moves); }
else if (q.has('vacia')) abrir();
else if (q.has('cinta')) {
  abrir();
  const base = EXAMPLES['primera-jugada'], list = EXAMPLES['final-tope'].state.moves.match(/[a-h][1-8][a-h][1-8][QRBN]?/g).slice(0, 80), frames = [], pinta = [];
  let last = 0, going = true, moves = '';
  const beat = (t) => { if (last) frames.push(t - last); last = t; if (going) requestAnimationFrame(beat); };
  await document.fonts.ready; await new Promise((ok) => { later(ok, 500); });
  const room = (seq) => ({ ...base, seq, turnSeq: seq, now: base.now + seq * 1000, events: [], clock: { seat: seq % 2, kind: 'move', endsAt: base.now + 500_000, ms: 500_000, bank: [500_000, 500_000] }, state: { ...base.state, moves } });
  muestra.enviar(room(6)); await new Promise((ok) => { later(ok, 400); });
  requestAnimationFrame(beat);
  for (const [i, m] of list.entries()) { moves += m; const t = performance.now(); muestra.enviar(room(7 + i)); pinta.push(performance.now() - t); await new Promise((ok) => { later(ok, q.has('prisa') ? 60 : 420); }); }
  going = false; muestra.pinta = pinta; muestra.cinta = frames;
} else if (ver && EXAMPLES[ver]) {
  const room = EXAMPLES[ver];
  if (q.get('pantalla') === 'final') acabar(room, q.has('fiesta'));
  else {
    abrir(); muestra.enviar(room);
    const touch = (c) => { const b = document.querySelector(`[data-c="${c}"]`); b?.click(); };
    later(() => { if (q.has('coge')) touch(q.get('coge')); if (q.has('va')) touch(q.get('va')); if (q.has('abre')) document.querySelector({ acabar: '[data-act="acabar"]', ajustes: '[data-act="ajustes"]', ayuda: '.es-ayuda', gestos: '.es-gesto' }[q.get('abre')])?.click(); if (q.has('gesto')) muestra.mesa.emote({ from: 'p2', kind: 'phrase', id: 0 }); muestra.listo = true; }, 60);
  }
} else {
  const link = (href, name) => h('li', h('a', { href }, name));
  main.append(h('section.view', h('h1', 'La mesa de ajedrez'), h('ul', link('?tablero=1', 'El tablero solo'), link('?repasar=1', 'Repasar'), link('?mate=1', 'Haz tú el mate'), link('?cinta=1', 'La cinta de 80'),
    ...Object.entries(EXAMPLES).filter(([, r]) => r.phase !== 'lobby').flatMap(([id, r]) => [link(`?ver=${id}`, id), ...(r.phase === 'finished' ? [link(`?ver=${id}&pantalla=final`, `${id} · la pantalla`)] : [])]))));
}
