// Clásicos · AJEDREZ · LA MESA (docs/AJEDREZ.md §4.5, §5, §6, §7.3 a §7.5, §14.3 y §15). Con la forma de clasicos-sala/mesa.js.
//
//   mountChess(el, { act, emote, sfx, settings, leave, here, finish, mute }) → { update(room), end(room), emote(msg), destroy() }
//     act(move) → Promise        manda la jugada (§4.2). Se cumple con la respuesta (`tb_room` o `tb_did`); rechazada, o con null, la pieza vuelve
//     emote(kind, id, { em }) → Promise  un gesto: kind 'emote' (id: el emoji; em: el emote) o 'phrase' (id: la frase)
//     sfx · settings             los de la app; se puede no pasar ninguno
//     leave()                    el botón de salir: preguntar y salir es de quien monta la mesa
//     here() · finish()          `tb_here` y `tb_finish` · mute(id, on)  `tb_mute`
//     update(room)               un `tb_room` con la partida en marcha (`playing` o `paused`), jugando o mirando
//     end(room) → Promise        el `tb_room` de `finished`: enseña la última jugada y se cumple cuando ya se puede pasar al final (4 s como mucho)
//     emote(msg)                 un `tb_emote` que ha llegado: { from, kind, id }
//
// La posición sale SIEMPRE de `state.moves` (voz.js, follow), rehecha una vez por jugada; los sucesos solo sirven para sonar y decir. Mi jugada se ve al
// momento y, si el servidor dice que no, vuelve. El reloj enseña y nunca decide: a cero, se espera.
import { animate, h, mount, on, reducedMotion, useCss } from '/js/core/dom.js';
import { keys } from '/js/core/keys.js';
import { settings as device } from '/js/core/settings.js';
import { tts } from '/js/core/tts.js';
import { Button, Switch, iconNode } from '/js/ui/index.js';
import { anyModalOpen } from '/js/ui/modal.js';
import { createGuide, icon } from '/js/art/index.js';
import { TEMAS, piezaEl } from '/js/art/clasicos/ajedrez.js';
import { CLAP, EmoteWheel, emoteBubbles, emotesSwitch, tableSends } from '/js/ui/emotes.js';
import { ASKS, LIMITS } from '/shared/clasicos/ajedrez/opciones.js';
import { whyNot } from '/shared/clasicos/ajedrez/porque.js';
import { colorOf, legalMoves, pieceAt } from '/shared/clasicos/ajedrez/reglas.js';
import { play } from '/shared/clasicos/ajedrez/partida.js';
import { words } from '/shared/clasicos/ajedrez/notacion.js';
import { boardPrefs, mountBoard, savePref } from './tablero.js';
import { chessSfx, soundOf } from './sonido.js';
import { clockWords, moveList, openPanel, personEl, round } from './piezas.js';
import { PIECES, advice, askMove, colorAt, createVoice, ending, follow, isSlow, moved, nameAt, seatOf } from './voz.js';

const SLOW_MS = 1500, HERE_MS = 60_000, LOW_MS = 60_000, NOTE_MS = 6000, GUARD_MS = 600, END_MS = 2300, SIGN_MS = 1400, SOON_MS = 3000, WAIT_MS = 45_000, PATIENCE_MS = 5 * 60_000;
const QUIET = ['stale', 'not_your_turn', 'not_now'];
const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });

export function mountChess(host, { act = async () => null, emote = async () => {}, settings = null, leave = null, here = async () => {}, finish = async () => {}, mute = async () => {} } = {}) {
  void useCss('/css/views/ajedrez-mesa.css'); void useCss('/css/views/ajedrez-tablero.css'); void useCss('/js/art/clasicos/ajedrez.css'); void useCss('/css/emotes-sala.css');
  let room = null, juego = null, dead = false, ended = false;
  let offset = null;                                        // hora del servidor menos la de aquí
  let prefs = boardPrefs(), flipped = null;                 // quien mira puede girar el tablero
  let sending = 0, sentLeft = null, slow = false, slowTimer = 0;             // la jugada mandada que aún no han contestado
  let picked = null, note = null, noteTimer = 0;            // la pieza cogida · algo que se dice un rato
  let asking = null;                                        // confirmando: { move, yes, no }
  let lowSaid = false, lastHere = 0, snooze = 0, patience = 0, hurried = false, panel = null, muted = new Set(), answered = null;
  const now = () => Date.now() + (offset ?? 0), sound = (name, o) => chessSfx.play(name, o);

  /* ═════════ piezas fijas ═════════ */
  const mode = h('b'), code = h('small'), watchers = h('button.aj-mirones', { type: 'button', hidden: true, dataset: { act: 'mirones' }, 'on:click': () => openWatchers() }, iconNode('ojo'), h('span'));
  const gestures = round('Emotes y frases', h('span.emoji', '😄'), 'es-gesto', () => openGestures());
  const head = h('header.aj-cab', leave ? round('Salir de la partida', iconNode('back'), 'es-salir', () => leave()) : null, h('span.aj-cab__t', mode, code), watchers, round('Cómo se juega', h('span.aj-inter', { aria: { hidden: 'true' } }, '?'), 'es-ayuda', () => openHelp()), gestures);
  const up = h('div.aj-arriba'), down = h('div.aj-abajo'), site = h('div.aj-sitio'), advise = h('div.aj-aviso'), list = moveList();
  const endBtn = Button({ label: 'Acabar antes', icon: 'bandera', variant: 'secondary', size: 'sm', dataset: { act: 'acabar' }, ariaLabel: 'Acabar antes', title: 'Acabar antes', onClick: () => { openEnd(); } }), setBtn = Button({ label: 'Ajustes', icon: 'ajustes', variant: 'secondary', size: 'sm', dataset: { act: 'ajustes' }, ariaLabel: 'Ajustes', title: 'Ajustes', onClick: () => { openSettings(); } });
  const side = h('div.aj-lado', list.el, h('div.aj-acciones', endBtn, setBtn));
  const sign = h('div.aj-letrero', { aria: { hidden: 'true' }, hidden: true });
  const root = h('section.aj-mesa.es-vacia', { aria: { label: 'Ajedrez' }, 'on:pointerdown': (e) => { if (!e.target.closest('.aj-velo')) dropSign(); } }, head, up, site, down, advise, side, sign);
  host.replaceChildren(root);
  const voice = createVoice(root);
  let persons = new Map(), guide = null, guideId;
  const bubbles = emoteBubbles({
    look: 'ajedrez', muted: (id) => muted.has(id), me: () => room?.you.id, name: (id) => room.people.find((p) => p.id === id)?.name, moment: () => room.you.moment, clap: (to) => tableSends(sendEmote).onEmote({ ...CLAP, to }),
    avoid: '.aj-sitio, .aj-persona, .aj-aviso, .aj-letrero, .aj-panel', soft: '.aj-lista li, .aj-jugadas :is(h2, p)', anchor: (id) => persons.get(room.people.find((p) => p.id === id)?.seat)?.el,
  });
  const offEmotes = emotesSwitch((yes) => { gestures.classList.toggle('es-apagado', !yes); if (!yes && panel?.key === 'gestos') shut(); });
  const guideBox = h('span.aj-aviso__guia', { aria: { hidden: 'true' } }), tTitle = h('b'), tText = h('p'), tButtons = h('div.aj-aviso__b', { hidden: true });
  const listen = h('button.aj-oir', { type: 'button', hidden: !tts.supported, aria: { label: 'Escuchar' }, title: 'Escuchar', dataset: { act: 'escuchar' }, 'on:click': () => voice.read(spokenNow, { force: true }) }, icon('altavoz-voz', { size: null }));
  const bubble = h('div.aj-aviso__t', tTitle, tText, tButtons, listen);
  mount(advise, guideBox, bubble);

  const me = () => room.you.seat, mine = () => (me() === null ? null : colorAt(room, me())), foe = () => (me() === null ? null : 1 - me());
  const person = (seat) => room.people.find((p) => p.seat === seat);
  const myTurn = () => me() !== null && room.phase === 'playing' && !ended && juego.pos.turn === mine();
  const flip = () => flipped ?? mine() === 'b';
  /** A quién se señala. Mi jugada ya se ve puesta, así que le toca a la otra persona; si tarda en llegar, a nadie: en mi sitio pone «Enviando…». */
  const pointed = () => (room.phase !== 'playing' || ended ? null : sending ? (slow ? null : foe()) : seatOf(room, juego.pos.turn));

  /* ═════════ el tablero ═════════ */
  const board = mountBoard(site, {
    theme: prefs.theme, coords: prefs.letters ? undefined : false, confirm: prefs.confirm, readOnly: false,
    onMove: sendMove, onAsk: openAsk,
    onRefuse(from, to) {
      if (!room.config.help) return;
      const why = whyNot(juego.pos, { from, to }, mine());
      if (!why) return;
      board.set({ marks: why.squares }); setNote({ key: `no:${from}${to}`, title: 'Ahí no puede ir', text: why.text, mood: 'think' }, true);
    },
    /** Una pieza mía cuando no me toca: que no parezca que se ha roto. */
    onIdle(square) {
      if (me() === null || ended || sending || room.phase !== 'playing' || myTurn() || colorOf(pieceAt(juego.pos, square)) !== mine()) return;
      const n = { key: 'espera', title: `Ahora le toca a ${nameAt(room, foe())}`, text: 'En cuanto mueva, vas tú.', mood: 'happy' };
      if (note?.key !== n.key) voice.say(`${n.title}.`);
      setNote(n); if (!reducedMotion()) animate(bubble, [{ transform: 'none' }, { transform: 'translateY(-6px)' }, { transform: 'none' }], { duration: 240 });
    },
    onPick(square) {
      picked = square;
      if (square) { dropSign(); tellHere(); if (!asking) { note = null; clearTimeout(noteTimer); } }
      paintMarks(); paintAdvice();
    },
  });
  function tellHere() { const t = Date.now(); if (t - lastHere > HERE_MS) { lastHere = t; Promise.resolve(here()).catch(() => {}); } }

  /** Mi jugada: ya se ve puesta. Se comprueba aquí para no mandar lo que no vale; quien decide es el servidor. */
  async function sendMove(move) {
    const wanted = { from: move.from, to: move.to, ...(move.promo ? { promo: move.promo } : {}) }, tried = play(juego.game, wanted), before = juego.moves, turnSeq = room.turnSeq;
    if (tried.error || !myTurn()) return false;
    note = null; sentLeft = mineLeft(); slow = false; const mineNow = ++sending; clearTimeout(slowTimer); slowTimer = setTimeout(() => { if (mineNow === sending) { slow = true; tick(); } }, SLOW_MS);
    voice.say(words(juego.pos, move) + '.');
    dropSign(); lastMove = Date.now(); tick();
    const ask = () => act({ type: 'move', ...wanted });
    let ok = false;
    try {
      // si la pilla la pausa del reinicio, no se pierde: en cuanto se sigue, se manda otra vez
      const r = await ask().catch(async (e) => { if (e?.code === 'not_now' && await resumed() && juego.moves === before && myTurn()) return ask(); throw e; });
      if (dead) return true;
      if (r?.t === 'tb_room') { if (r.phase === 'finished') return true; update(r); }
      ok = juego.moves !== before || r?.ok === true || (r?.t === 'tb_room' && r.turnSeq !== turnSeq);
    } catch (e) {
      if (dead) return true;
      if (e?.code === 'illegal') { const why = room.config.help ? whyNot(juego.pos, wanted, mine()) : null; if (juego.moves === before) say(why?.text ?? 'Esa jugada no vale.'); } else if (e?.code === 'promo') setTimeout(() => { if (!dead) board.promote(move.from, move.to); });
      else if (e?.code === 'validation') say('Esa jugada no vale.');
      else if (!QUIET.includes(e?.code) && e?.message) say(e.message);
      ok = juego.moves !== before;
    } finally { if (mineNow === sending) { clearTimeout(slowTimer); slow = false; sending = 0; } }
    if (!ok) setTimeout(() => { if (!dead) { paintMarks(); paintAdvice(); } });
    tick();
    return ok;
  }
  /** Se espera a que la mesa salga de la pausa (el aviso puede llegar un poco después que la respuesta). */
  async function resumed() { for (let n = 0; n < 250 && !dead && !ended; n += 1) { await wait(200); if (n && room.phase === 'playing') return true; } return false; }
  /** Lo demás: proponer, contestar, seguir aquí… `tb_did` con ok: false no es un fallo: ha llegado tarde. */
  async function send(move) {
    try { const r = await act(move); if (!dead && r?.t === 'tb_room' && r.phase !== 'finished') update(r); return r ?? null; } catch (e) { if (!dead && !QUIET.includes(e?.code) && e?.message) say(e.message); return null; }
  }
  const answer = (type) => { const { ask } = room.state; if (!ask || answered === ask.n) return; answered = ask.n; paintAdvice(); send({ type, n: ask.n }).then((r) => { if (!r) { answered = null; if (!dead) paintAdvice(); } }); };

  /* ═════════ confirmar ═════════ */
  function openAsk(move, { yes, no, keyboard }) {
    asking = { move, yes, no };
    paintAdvice();
    if (keyboard) tButtons.lastChild?.focus(); else advise.scrollIntoView?.({ block: 'nearest' });
    const esc = on(advise, 'keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); no(); } });
    return () => { esc(); asking = null; paintAdvice(); };
  }

  /* ═════════ paneles ═════════ */
  function open(key, o, make) {
    if (panel) { const same = panel.key === key; panel.close(); if (same) return; }
    const p = openPanel(root, { ...o, onClose: () => { if (panel?.key === key) panel = null; o.onClose?.(); signAgain(); } }, make);
    panel = { key, close: p.close };
  }
  const shut = () => panel?.close();
  const big = (label, onClick, o = {}) => Button({ label, block: true, size: 'lg', onClick: () => { onClick(); }, ...o });
  function option(art, title, text, onClick, { off = null, act: name } = {}) {
    return h('button.aj-opcion', { type: 'button', aria: { disabled: off ? 'true' : undefined }, dataset: { act: name }, 'on:click': () => { if (!off) onClick(); } }, h('span.aj-opcion__i', { aria: { hidden: 'true' } }, art), h('span', h('b', title), h('small', off ?? text)));
  }
  function openEnd() {
    const f = nameAt(room, foe()), s = room.state, own = juego.hist.filter((x) => x.color === mine()).length;
    const why = (kind) => (s.can?.[kind] ? null : (s.left?.[kind] ?? 0) <= 0 ? `Ya lo has propuesto ${ASKS[kind].max} veces.` : s.ask ? 'Hay una propuesta sin contestar.' : own < ASKS[kind].from ? `Desde tu ${ASKS[kind].from}.ª jugada.` : 'Dentro de unas jugadas podrás volver a proponerlo.');
    open('acabar', { label: '¿Acabar antes?', guard: GUARD_MS }, (close) => [h('h2', '¿Acabar antes?'),
      option(h('b.aj-igual', '='), 'Ofrecer tablas', `Es acabar en empate. ${f} tiene que decir que sí.`, () => { close(); send({ type: 'ask', kind: 'draw' }); }, { off: why('draw'), act: 'tablas' }),
      room.batch ? null : option(icon('calendario', { size: null }), 'Dejarla para otro día', isSlow(room) ? 'Se guarda como está, y no gana nadie.' : `Se guarda como está. ${f} tiene que decir que sí.`, () => { close(); send({ type: 'ask', kind: 'later' }); }, { off: why('later'), act: 'otro-dia' }),
      own >= LIMITS.resignFrom ? option(icon('bandera', { size: null }), 'Rendirme', `Gana ${f}. Antes te preguntamos otra vez.`, () => { close(); openResign(); }, { act: 'rendirme' }) : null,
      big('Seguir jugando', close, { icon: 'jugar', attrs: { 'data-autofocus': '' }, dataset: { act: 'seguir' } })]);
  }
  function openResign() {
    open('rendirse', { label: '¿Te rindes?', guard: GUARD_MS }, (close) => [h('h2', '¿Te rindes?'), h('p.aj-panel__p', '¿Seguro? Perder una pieza no es perder la partida.'),
      big('Seguir jugando', close, { icon: 'jugar', attrs: { 'data-autofocus': '' }, dataset: { act: 'seguir' } }),
      Button({ label: 'Rendirme', variant: 'secondary', block: true, dataset: { act: 'rendirme-si' }, onClick: () => { close(); send({ type: 'resign' }); } })]);
  }
  function openSettings() {
    const themes = Object.entries(TEMAS), radios = themes.map(([id, t]) => { const b = h('button', { type: 'button', role: 'radio', dataset: { tema: id }, 'on:click': () => set('theme', id) }, h('span', { aria: { hidden: 'true' } }, h('i', piezaEl('wN', { title: false })), h('i', piezaEl('bN', { title: false }))), h('b', t.name)); b.style.setProperty('--c', t.light); b.style.setProperty('--o', t.dark); return b; });
    const mark = () => radios.forEach((b) => { const yes = b.dataset.tema === prefs.theme; b.classList.toggle('es-on', yes); b.setAttribute('aria-checked', String(yes)); });
    function set(name, value) {
      prefs = { ...prefs, [name]: value }; savePref(name, value);
      if (name === 'theme') { board.option({ theme: value }); mark(); } else if (name === 'letters') board.option({ coords: value ? undefined : false }); else if (name === 'confirm') board.option({ confirm: value }); else list.set(juego.hist, { letters: prefs.words });
    }
    const flag = (name, label, sub) => Switch({ checked: prefs[name], label, sub, onChange: (v) => set(name, v) });
    open('ajustes', { label: 'Ajustes', cls: 'aj-ajustes' }, (close) => [h('h2', 'Ajustes'), h('div.aj-temas', { role: 'radiogroup', aria: { label: 'Tablero' } }, radios),
      me() === null ? null : flag('confirm', 'Confirmar cada jugada', 'Para no mover sin querer'), flag('letters', 'Letras y números', 'En el borde del tablero'), flag('words', 'Jugadas con letras', 'Cf3 en vez del dibujo'),
      Switch({ checked: !!device.get('sfxOn'), label: 'Sonidos', onChange: (v) => device.set('sfxOn', v) }),
      me() === null ? Button({ label: 'Girar el tablero', icon: 'recargar', variant: 'info', block: true, dataset: { act: 'girar' }, onClick: () => { flipped = !flip(); layoutPeople(); paint({ soft: false }); } }) : null,
      big('Listo', close, { icon: 'check', attrs: { 'data-autofocus': '' }, dataset: { act: 'listo' } })]);
    mark();
  }
  function openHelp() {
    const sign = (cls, text) => h('li', h('span.aj-signo', h('i', { class: `aj-marca ${cls}` }, cls === 'es-aviso-rey' ? h('i', '!') : null)), h('span', text));
    open('ayuda', { label: 'Cómo se juega', cls: 'aj-comoes' }, (close) => [h('h2', 'Cómo se juega'), h('p.aj-panel__p', 'Gana quien da jaque mate: atacar al rey sin que pueda escapar.'),
      h('ul.aj-como', Object.entries(PIECES).map(([k, t]) => h('li', h('span', { aria: { hidden: 'true' } }, piezaEl(`w${k.toUpperCase()}`, { title: false })), h('span', t)))),
      room.config.help ? h('ul.aj-senales', sign('es-punto', 'Puedes ir'), sign('es-come', 'Puedes comer'), sign('es-ultima es-a', 'La última jugada'), sign('es-aviso-rey', 'Jaque')) : null,
      h('p.aj-panel__p.es-enroque', 'Para enrocar, mueve el rey dos casillas. Si un peón llega al final, se convierte en otra pieza.'),
      big('¡Vale!', close, { attrs: { 'data-autofocus': '' }, dataset: { act: 'vale' } })]);
  }
  function sendEmote(...what) { Promise.resolve(emote(...what)).catch((e) => e?.message && say(e.message)); }
  function openGestures() {
    let wheel = null;
    open('gestos', { label: 'Emotes y frases', cls: 'aj-gestos', onClose: () => wheel.destroy() }, () => {
      wheel = EmoteWheel({ variant: 'panel', moment: room.you.moment, now, ...tableSends((...what) => { shut(); sendEmote(...what); }) });
      wheel.querySelector('button').setAttribute('data-autofocus', '');
      return wheel;
    });
    if (wheel) panel.update = (next) => wheel.update({ moment: next.you.moment });
  }
  function openPerson(id) {
    const p = room.people.find((x) => x.id === id); if (!p || me() === null) return;
    const off = muted.has(id);
    open(`persona:${id}`, { label: p.name }, (close) => [h('h2', p.name), p.level ? h('p.aj-panel__p', `Nivel ${p.level}`) : null,
      Button({ label: off ? `Volver a ver los emotes de ${p.name}` : `No ver los emotes de ${p.name}`, icon: off ? 'sound' : 'mute', variant: 'secondary', block: true, dataset: { act: 'silenciar' }, onClick: () => { if (off) muted.delete(id); else { muted.add(id); bubbles.clear(id); } close(); Promise.resolve(mute(id, !off)).catch(() => {}); say(off ? `Volverás a ver los emotes de ${p.name}.` : `No verás los emotes de ${p.name}.`); } }),
      Button({ label: 'Cerrar', block: true, onClick: () => { close(); } })]);
  }
  function openWatchers() {
    open('mirones', { label: 'Quién mira' }, (close) => [h('h2', room.watching.length === 1 ? 'Mira una persona' : `Miran ${room.watching.length} personas`), h('ul.aj-miran', room.watching.map((p) => h('li', p.name))), Button({ label: 'Vale', block: true, onClick: () => { close(); } })]);
  }

  /* ═════════ la guía ═════════ */
  let shownAdvice = '', shownButtons = '', spokenNow = '';
  function setNote(n, tell = false) {
    note = n; clearTimeout(noteTimer);
    noteTimer = setTimeout(() => { if (note === n) { note = null; if (!dead) { paintMarks(); paintAdvice(); } } }, NOTE_MS);
    paintAdvice();
    if (tell) { const t = `${n.title}. ${n.text ?? ''}`; voice.say(t); voice.read(t); }
  }
  /** Algo que se dice en la mesa y también al lector. */
  function say(text) { const [title, ...rest] = text.match(/[^.!?]+[.!?]*/g) ?? [text]; setNote({ key: `di:${text}`, title: title.replace(/\.$/, ''), text: rest.join('').trim(), mood: 'happy' }); voice.say(text); }
  const isAlone = () => room.phase === 'playing' && me() !== null && (!!room.alone || person(foe())?.connected === false);
  const mineLeft = () => { const c = room.clock; return c?.bank && c.seat === me() && c.kind !== 'first' && c.endsAt ? c.endsAt - now() : null; };
  const isLow = () => { const t = mineLeft(); return t !== null && t < LOW_MS; };
  function buttonsFor(a) {
    const two = (n1, l1, f1, n2, l2, f2, o2 = {}) => [`${a.key}`, () => [Button({ label: l1, variant: 'secondary', sound: false, dataset: { act: n1 }, onClick: () => { f1(); } }), Button({ label: l2, sound: false, dataset: { act: n2 }, onClick: () => { f2(); }, ...o2 })]];
    if (asking) return two('cambiar', 'Cambiar', () => asking?.no(), 'mover', '¡Mover!', () => asking?.yes(), { icon: 'check' });
    if (ended || room.phase !== 'playing' || me() === null) return null;
    const { ask, late } = room.state;
    if (ask && ask.seat !== me()) return answered === ask.n ? null : two('no', 'No, sigo', () => answer('no'), 'si', ask.kind === 'draw' ? 'Vale, empate' : 'Vale, otro día', () => answer('yes'), { variant: 'info' });
    if (late === me()) return [a.key, () => [Button({ label: 'Sigo aquí', dataset: { act: 'sigo' }, onClick: () => send({ type: 'still' }) })]];
    const free = !room.batch;                         // en una mesa de torneo decide quien lo lleva: ni «Terminar aquí» ni guardarla (docs/TORNEO-AJEDREZ.md §7.1)
    if (late === foe()) return !free || snooze > now() ? null : two('esperar', 'Esperar', () => { snooze = now() + WAIT_MS; paintAdvice(); }, 'terminar', 'Terminar aquí', () => send({ type: 'close' }), { variant: 'info' });
    if (a.key === 'tarda') return !free ? null : two('esperar', 'Esperar', () => { patience = now() + PATIENCE_MS; paintAdvice(); }, 'guardar', 'Guardarla', () => send({ type: 'ask', kind: 'later' }), { variant: 'info' });
    if (a.key === 'sigues') return [a.key, () => [Button({ label: 'Sí, estoy pensando', dataset: { act: 'pensando' }, onClick: () => { lastHere = Date.now(); return Promise.resolve(here()).then((r) => { if (r?.t === 'tb_room' && !dead) update(r); }, () => {}); } })]];
    if (free && a.key.startsWith('sola') && room.alone && now() >= room.alone.canFinishAt && now() >= snooze) return two('esperar', 'Esperar', () => { snooze = now() + WAIT_MS; paintAdvice(); }, 'terminar', 'Terminar aquí', () => Promise.resolve(finish()).catch((e) => e?.message && say(e.message)), { variant: 'info' });
    return null;
  }
  function paintAdvice() {
    if (!room || dead) return;
    const low = isLow() && !juego.checkers.length;
    let a = asking ? { key: `pone:${asking.move.from}${asking.move.to}`, title: askMove(juego.pos, asking.move), text: '', mood: 'happy' } : advice(room, juego, { picked, note, low, alone: isAlone(), waited: now() < patience, now: now() });
    if (room.batch && a.key.startsWith('sola')) a = { ...a, key: 'sola:torneo', title: 'Se le ha ido internet', text: 'Su reloj sigue.' };      // §10: pararlo sería un truco
    if (a.key === 'empieza' && !hurried && !ended) { hurried = true; sound('poco'); voice.say(`${a.title} ${a.text}`); if (settings?.voice !== false) voice.read(`${a.title} ${a.text}`); }
    if (ended) { const f = ending(room, juego); a = { key: 'fin', title: f.mate ? '¡Jaque mate!' : f.draw ? 'Tablas: es un empate' : f.saved ? 'Guardada' : f.title, text: f.mate ? `${f.sub}.` : `${f.sub}${/[.!?]$/.test(f.sub) ? '' : '.'}`, mood: f.won ? 'celebrate' : 'happy' }; }
    else if (sending && !asking) a = { key: 'mandada', title: slow ? 'Enviando tu jugada…' : `Le toca a ${nameAt(room, foe())}`, text: '', mood: 'idle' };
    const key = `${a.key}|${a.title}|${a.text}`;
    if (key !== shownAdvice) {
      shownAdvice = key; tTitle.textContent = a.title; tText.textContent = a.text ?? ''; tText.hidden = !a.text; spokenNow = `${a.title}. ${a.text ?? ''}`;
      bubble.classList.toggle('es-jaque', a.kind === 'es-jaque');
      setGuide(person(me())?.guide ?? null, a.mood);
    }
    const b = buttonsFor(a), bKey = b?.[0] ?? '';
    if (bKey !== shownButtons) {
      const had = tButtons.contains(document.activeElement);
      shownButtons = bKey; mount(tButtons, b?.[1]() ?? null); tButtons.hidden = !b; bubble.classList.toggle('es-botones', !!b); root.classList.toggle('con-botones', !!b);
      if (had && !b && !asking) queueMicrotask(() => { if (!dead && document.activeElement === document.body) focusBoard(); });
    }
  }
  function setGuide(id, mood) {
    if (!guide || (id ?? null) !== guideId) { guide?.destroy(); guideId = id ?? null; guide = createGuide({ ...(id ? { guide: id } : {}), size: '100%', mood, title: null }); guideBox.replaceChildren(guide.el); return; }
    guide.setMood(mood);
  }

  /* ═════════ pintar ═════════ */
  function layoutPeople() {
    persons = new Map();
    const low = flip() ? 'b' : 'w', at = { [low]: down, [low === 'w' ? 'b' : 'w']: up };
    for (const c of ['w', 'b']) {
      const seat = seatOf(room, c), p = person(seat) ?? { id: `?${seat}`, name: 'Tu rival', avatar: null, seat }, isMe = seat === me();
      const node = personEl({ person: p, color: c, me: isMe, onFace: !isMe && me() !== null ? () => openPerson(p.id) : null, onClock: isMe || (me() === null && at[c] === down) ? tellTime : null });
      persons.set(seat, node); mount(at[c], node.el);
    }
  }
  function paintPeople() {
    for (const [seat, node] of persons) {
      const c = colorAt(room, seat), lead = c === 'w' ? juego.taken.lead : -juego.taken.lead, p = person(seat);
      const state = !p ? 'Se ha ido' : !p.connected ? 'Volviendo…' : '';
      node.set({ turn: seat === pointed(), captured: juego.taken[c], lead: Math.max(0, lead), state: seat === me() ? '' : state });      // `turn` y el `?.` de abajo, por una pestaña abierta con el piezas.js de antes de que hubiera letreros
    }
    tick();
  }
  /** Los relojes: lo único que cambia cada segundo. */
  function tick() {
    if (!room || dead) return;
    const c = room.clock, turnSeat = pointed(), running = room.phase === 'playing' && !ended;
    for (const [seat, node] of persons) {
      const on2 = seat === turnSeat, mineSlow = slow && seat === me(), bank = c?.bank ?? room.final?.bank ?? null;
      let ms = bank ? bank[seat] : null;
      if (c?.bank && c.seat === seat && c.kind !== 'first' && c.endsAt && running) ms = c.endsAt - now();
      if (sending && seat === me() && sentLeft !== null) ms = sentLeft;          // ya he movido: el mío se para; el de verdad llega con la respuesta
      node.turn?.(turnSeat === null ? null : on2); node.el.classList.toggle('sin-reloj', !bank);
      node.clock.set(ms === null ? null : Math.max(0, ms), { on: on2, chip: mineSlow ? 'Enviando…' : null });
    }
    if (myTurn() && !lowSaid && isLow()) { lowSaid = true; sound('poco'); }
    if (running) paintAdvice();
  }
  /* ───── «¡Te toca!», un momento ───── */
  let signTimer = 0, signed = '', signDue = null, lastMove = 0;
  function dropSign() { clearTimeout(signTimer); signDue = null; if (!sign.hidden) { sign.hidden = true; sign.replaceChildren(); } }
  /**
   * Empieza mi turno. Sale en el borde de mi lado del tablero, no para nada, no se puede tocar y se quita en cuanto toco. Dura menos si me han contestado enseguida (estoy
   * mirando), y con prisa (5 minutos, o me queda poco) entonces ni sale: ya lo dice mi ficha. Con la pestaña tapada o un panel abierto, espera a que se pueda ver.
   */
  function callTurn(first) {
    const soon = !first && Date.now() - lastMove < SOON_MS, hurry = room.config.time === '5+0' || isLow(), check = room.config.help && juego.checkers.length > 0;
    const ms = first ? SIGN_MS * 1.2 : check ? SIGN_MS : soon ? (hurry ? 0 : SIGN_MS / 2) : hurry ? SIGN_MS * 0.6 : SIGN_MS;
    dropSign();
    if (!ms) return;
    const covered = () => { if (!document.hidden && !panel) return false; signDue = first; return true; };
    if (covered()) return;
    signTimer = setTimeout(() => {                      // primero se ve qué ha movido la otra persona
      if (dead || covered() || getComputedStyle(sign).pointerEvents !== 'none') return;      // sin su hoja (la de antes, o que aún no ha llegado) descolocaría la mesa
      sign.replaceChildren(h('b', { class: { 'es-jaque': check } }, check ? '¡Jaque! Te toca' : '¡Te toca!', first && !check ? h('small', `Juegas con ${mine() === 'w' ? 'blancas' : 'negras'}`) : null)); sign.hidden = false;
      if (!reducedMotion()) animate(sign.firstChild, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.06)', offset: 0.6 }, { opacity: 1, transform: 'none' }], { duration: 260, fill: 'none' });
      signTimer = setTimeout(() => { const off = sign.firstChild; if (reducedMotion() || !off) { dropSign(); return; } animate(off, [{ opacity: 1 }, { opacity: 0 }], { duration: 160 }).finished.then(() => { if (off.isConnected) dropSign(); }); }, ms);
    }, 260);
  }
  function signAgain() { if (signDue !== null && myTurn()) callTurn(signDue); }
  function tellTime() {
    const c = room.clock, bank = c?.bank ?? null;
    if (!bank) { say('Esta partida es sin reloj.'); return; }
    const left = (seat) => Math.max(0, c.seat === seat && c.kind !== 'first' && c.endsAt ? c.endsAt - now() : bank[seat]);
    const text = me() === null ? [0, 1].map((x) => `A ${nameAt(room, x)} le quedan ${clockWords(left(x))}.`).join(' ') : `Te quedan ${clockWords(left(me()))}. A ${nameAt(room, foe())}, ${clockWords(left(foe()))}.`;
    say(text); if (settings?.voice) voice.read(text);
  }
  /** Las piezas que pueden ayudar y de dónde viene el jaque: con ayudas y si me toca. */
  function paintMarks() {
    if (!juego) return;
    const help = room.config.help && !ended && juego.checkers.length > 0, helpers = help && myTurn() && !picked ? [...new Set(legalMoves(juego.pos).filter((m) => m.piece.toLowerCase() !== 'k').map((m) => m.from))] : [];
    board.set({ attackers: room.config.help ? juego.checkers : [], marks: helpers });
  }
  function paint({ soft = true } = {}) {
    const name = room.config.help ? 'Con ayudas' : 'Como en un torneo';
    root.classList.remove('es-vacia'); root.dataset.fase = ended ? 'final' : room.phase; root.classList.toggle('es-mirando', me() === null);
    if (mode.textContent !== name) mode.textContent = name;
    const shown = room.batch ? '' : room.code;        // la mesa de un torneo no se encuentra por su código: no se enseña
    if (code.textContent !== shown) code.textContent = shown;
    code.hidden = !shown;
    gestures.hidden = endBtn.hidden = me() === null || ended;
    const n = room.watching.length; watchers.hidden = !n; if (n) { watchers.lastChild.textContent = String(n); watchers.setAttribute('aria-label', n === 1 ? 'Mira una persona' : `Miran ${n} personas`); }
    board.option({ flip: flip(), help: room.config.help });
    board.set({ pos: juego.pos, last: juego.last, turn: myTurn() ? mine() : null }, { animate: soft });
    paintMarks(); paintPeople(); paintAdvice();
    list.set(juego.hist, { letters: prefs.words });
  }

  /* ═════════ una instantánea ═════════ */
  let newest = -1;
  function show(next, { quiet = false } = {}) {
    const was = room, wasJuego = juego, fresh = !was || was.code !== next.code, sameSeq = !fresh && was.seq === next.seq;
    const sample = next.now - Date.now(); if (offset === null || Math.abs(sample - offset) > 5000 || sample > offset) offset = sample;      // el mensaje que menos ha tardado es el que mejor dice la hora
    room = next; juego = follow(next.state.moves ?? '', fresh ? null : juego); root.dataset.jugadas = String(juego.hist.length);
    if (next.you.muted) muted = new Set(next.you.muted);
    panel?.update?.(next);
    if (fresh || was.you.seat !== next.you.seat || was.state.white !== next.state.white || was.people.map((p) => p.id + p.avatar).join() !== next.people.map((p) => p.id + p.avatar).join()) { layoutPeople(); lowSaid = hurried = false; answered = null; }
    const more = juego.hist.length - (wasJuego?.hist.length ?? 0), one = !fresh && more === 1 && juego.moves.startsWith(wasJuego.moves), ownSeen = one && me() !== null && juego.hist.at(-1).color === mine();
    const turnKey = myTurn() ? `${room.code}:${room.state.white}:${juego.hist.length}` : '', back = !fresh && was.phase !== 'playing';
    if (!turnKey) dropSign(); else if (turnKey !== signed || back) callTurn(fresh || back || wasJuego.hist.length > juego.hist.length);
    signed = turnKey;
    if (!fresh && more !== 0) { note = null; picked = null; clearTimeout(noteTimer); if (panel && ['acabar'].includes(panel.key)) shut(); }
    if (room.phase !== 'playing') { clearTimeout(slowTimer); slow = false; sending = 0; }
    if (!room.alone && room.state.late === null) snooze = 0;
    if (more !== 0) patience = 0;
    if (isLowFar()) lowSaid = false;
    const events = sameSeq || quiet ? [] : next.events;
    const no = events.find((e) => e.t === 'no');
    if (no && me() !== null && no.seat !== me() && !one) setNote({ key: `no:${next.seq}`, title: `${nameAt(next, no.seat)} prefiere seguir`, text: '', mood: 'happy' });
    paint({ soft: !quiet && !document.hidden && (one || more === 0) });
    if (quiet) return;
    if (one && !ownSeen && !document.hidden) { const { move } = juego.hist.at(-1); sound(soundOf(move, juego.checkers.length > 0)); }
    if (events.some((e) => e.t === 'ask' && e.seat !== me()) && me() !== null) sound('propone');
    announce({ fresh, one, ownSeen, more, events, was });
  }
  const isLowFar = () => { const c = room.clock; return c?.bank && me() !== null && c.bank[me()] > LOW_MS * 1.5; };
  /** Un aviso por cada cambio, y solo uno. */
  function announce({ fresh, one, ownSeen, more, events, was }) {
    if (ended) return;
    const turn = myTurn(), parts = [], check = room.config.help && juego.checkers.length > 0;
    if (one && !ownSeen) parts.push(`${moved(room, juego.hist, juego.hist.length - 1)}.`); else if (!fresh && more !== 0 && !ownSeen && juego.hist.length) parts.push(`La última: ${moved(room, juego.hist, juego.hist.length - 1)}.`);
    if (fresh && me() !== null) parts.push(`Juegas con ${mine() === 'w' ? 'blancas' : 'negras'}.`);
    if (turn && (fresh || (more !== 0 && !ownSeen))) parts.push(check ? 'Te toca: protege a tu rey.' : 'Te toca.');
    if (juego.seen === 2 && more !== 0) parts.push('Si se repite otra vez, tablas.');
    const told = events.some((e) => ['ask', 'late', 'no'].includes(e.t)) || (was && was.phase !== room.phase) || (was && !!was.alone !== !!room.alone);
    if (told && more === 0) { const a = advice(room, juego, { note, alone: isAlone(), now: now() }); parts.push(`${a.title}. ${a.text ?? ''}`); }
    const text = parts.join(' ').trim();
    if (!text) return;
    if (ownSeen) { if (parts.length) voice.say(text); return; }
    voice.say(text); if (settings?.voice !== false) voice.read(text);
  }
  function update(next) {
    if (dead || ended || !next?.state) return;
    if (room && room.code === next.code && next.seq < newest) return;                    // ha llegado tarde: ya se ha visto algo más nuevo
    newest = next.seq;
    show(next);
  }

  /* ═════════ reloj, teclado y foco ═════════ */
  let beat = 0;
  (function loop() { beat = setTimeout(() => { if (dead) return; if (room && !document.hidden) tick(); loop(); }, room && !ended && fastClock() ? 100 : 250); }());
  function fastClock() { const c = room.clock; return c?.bank && c.endsAt && c.kind !== 'first' && c.endsAt - now() < 21_000; }
  function focusBoard() { if (anyModalOpen() || panel) return; board.focus(juego?.last?.to ?? (flip() ? 'e7' : 'e2')); }
  const offKeys = keys.bind({ t: () => { if (!room || panel || ended) return false; tellTime(); } }, { base: true });
  const offSeen = on(document, 'visibilitychange', () => { if (document.hidden || !room) return; tick(); signAgain(); });

  return {
    update,
    async end(next) {
      if (dead) return;
      const seen = newest === next.seq, moving = !document.hidden && !seen && room;
      newest = next.seq; shut(); note = null; asking = null; clearTimeout(slowTimer); slow = false; sending = 0;
      ended = true; show(next, { quiet: !moving });
      const f = ending(room, juego); voice.say([juego.hist.length && next.events.some((e) => e.t === 'move') ? `${moved(room, juego.hist, juego.hist.length - 1)}.` : '', `${f.title}. ${f.sub}`].join(' ').trim());
      if (!moving) return;
      sound(f.won ? 'gana' : 'acaba', { delay: 0.35 });
      await wait(reducedMotion() ? END_MS - 500 : END_MS);
    },
    emote(msg) { if (!dead && room) bubbles.show(msg); },
    destroy() {
      if (dead) return;
      shut(); dead = true;
      for (const t of [beat, slowTimer, noteTimer, signTimer]) clearTimeout(t);
      bubbles.destroy(); offEmotes();
      board.destroy(); list.destroy(); guide?.destroy(); voice.stop(); offKeys(); offSeen();
      host.replaceChildren();
    },
  };
}
