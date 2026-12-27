// Demo de los minijuegos y de los objetos de «El Gran Viaje», con preguntas de verdad (/content) y una sala de mentira que contesta como el
// servidor. Se abre con `node tools/dev-static.mjs 4201` en /dev/viaje-minis.html. Solo para desarrollo: aquí la pantalla SÍ sabe las respuestas.
//   ?juego=cielo|motor|fila|luces|estrellas|caza  &mapa=estelar|solar|juguete  &fase=explica|juega|solucion|objeto  &d=1-3  &n=2-6 (jugadores)
//   &fotos=1 (preguntas con dibujo)  &semilla=…  &quieto=1 (el reloj no corre)  &calma=1  &grande=1  &contraste=1  &lectura=1  &barra=0  &guia=olmo|brasa|… (quién explica)
//   &bien=0 (no se supera: sin objeto)  &tengo=dados|empujon|carta  &estrellitas=0-3  &cartas=a,b
//   ?ver=objetos | pasaportes | extras | turno      las piezas sueltas
// window.sala: { game, you, right(), go(fase), tell() } para las pruebas con navegador.
import { h } from '/js/core/dom.js';
import { mountMini } from '/js/views/viaje-minis/index.js';
import { ItemButton, TwoDice, ItemPick, itemShot, itemUsed } from '/js/views/viaje-minis/objetos.js';
import { itemEl, itemSlotEl } from '/js/art/viaje/objetos.js';
import { extrasEl, miniIconEl } from '/js/art/viaje/minis.js';
import { passportEl } from '/js/art/tablero/momentos.js';
import { PLAYER_STYLES } from '/js/art/tablero.js';
import { MINIS } from '/shared/tablero/online.js';
import { ITEMS } from '/shared/tablero/mecanicas.js';
import { isWrittenRight, isWrittenNear } from '/shared/formats.js';
import { setGuide } from '/js/art/guias/index.js';

const P = new URLSearchParams(location.search), get = (k, d) => P.get(k) ?? d, on = (k) => P.get(k) === '1';
const root = document.documentElement;
for (const [k, c] of [['calma', 'reduce-motion'], ['grande', 'large-text'], ['contraste', 'high-contrast'], ['lectura', 'dyslexia']]) root.classList.toggle(c, on(k));
const host = document.getElementById('demo');
await setGuide(get('guia', 'lumi'));
const hash = (t) => [...String(t)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
let seed = hash(get('semilla', '1')) || 1;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const shuffle = (a) => { const o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
const json = (u) => fetch(u).then((r) => (r.ok ? r.json() : { questions: [] }));

/* ---------- preguntas ---------- */
const PEOPLE = [['p1', 'Nora', 'michi'], ['p2', 'Leo', 'rayo'], ['p3', 'Hugo', 'kira'], ['p4', 'Vera', 'dino'], ['p5', 'Iker', 'mago'], ['p6', 'Alma', 'pompa']];
async function bank() {
  const ids = ['animales', 'historia', 'espacio', 'geo-espana', 'naturaleza', 'mates', 'ingles', 'deportes', 'cuerpo'], images = await json('/content/images.json');
  const pic = (ref, alt) => { const i = images[ref]; return i ? { src: `/img/q/${i.f}`, alt: alt ?? null, w: i.w, h: i.h } : null; };
  const lists = await Promise.all(ids.flatMap((id) => [`/content/packs/${id}.json`, `/content/format-questions/${id}.json`, `/content/image-questions/${id}.json`].map((u) => json(u).then((d) => (d.questions ?? []).map((q) => ({ ...q, packId: id }))).catch(() => []))));
  const all = shuffle(lists.flat()), used = new Set();
  const want = (t, d, test = () => true) => { const q = all.find((x) => x.t === t && x.d === d && !used.has(x.id) && test(x)) ?? all.find((x) => x.t === t && !used.has(x.id) && test(x)); if (q) used.add(q.id); return q; };
  const base = (q) => ({ id: q.id, packId: q.packId, d: q.d, t: q.t, q: q.q, options: null, image: q.img ? pic(q.img, q.alt) : null, optionImages: null, sound: null });
  const cards = (texts, imgs, order) => order.map((i) => ({ text: texts[i], image: imgs ? pic(imgs[i]) : null }));
  return {
    truefalse: (d) => { const q = want('truefalse', d); return { pub: base(q), right: q.a, x: q.x }; },
    write: (d) => { const q = want('write', d); return { pub: { ...base(q), kind: q.kind, unit: q.unit ?? null, maxLength: q.kind === 'number' ? 12 : 30 }, right: q.a, src: q, x: q.x }; },
    multiple: (d, photo) => { const q = want('multiple', d, (x) => (photo === 'op' ? !!x.oi : photo ? !!x.img && !x.oi : !x.oi && !x.img && !x.snd)), o = shuffle(q.o.map((_, i) => i)); return { pub: { ...base(q), options: o.map((i) => q.o[i]), optionImages: q.oi ? o.map((i) => pic(q.oi[i])) : null }, right: o.indexOf(q.a), x: q.x }; },
    order: (d, photo, min = 3) => { const q = want('order', d, (x) => x.o.length >= min && !!x.oi === !!photo), o = shuffle(q.o.map((_, i) => i)); return { pub: { ...base(q), items: cards(q.o, q.oi, o), ends: q.ends ?? null }, right: q.o.map((_, i) => o.indexOf(i)), x: q.x }; },
    match: (d, photo, pairs) => { const q = want('match', d, (x) => x.l.length >= pairs && (!!x.li || !!x.ri) === !!photo), a = shuffle(q.l.map((_, i) => i)).slice(0, pairs), b = shuffle(a); return { pub: { ...base(q), left: cards(q.l, q.li, a), right: cards(q.r, q.ri, b) }, right: a.map((i) => b.indexOf(i)), x: q.x }; },
  };
}

/* ---------- la sala de mentira: hace lo justo que hará el servidor, sin sus comprobaciones ---------- */
async function room() {
  const B = await bank(), id = get('juego', 'cielo'), mapa = get('mapa', 'estelar'), d = Number(get('d', 2)), n = Number(get('n', 3)), photo = P.get('fotos') === 'op' ? 'op' : on('fotos'), M = MINIS[id];
  const players = PEOPLE.slice(0, n).map(([pid, name, avatar], i) => ({ id: pid, userId: i + 1, name, avatar, frame: null, level: 5, connected: true }));
  const well = get('bien', '1') === '1', handlers = new Set(), S = { seq: 0, stage: null };
  const game = { id: 'demo', seq: 1, mapa, trip: { round: 3, mechanic: null, minis: true }, phase: '', ms: 0, endsAt: null, turn: null, players: players.map((p, i) => ({ id: p.id, cell: i, emblems: [], item: i ? null : get('tengo', null), hits: i ? 0 : Number(get('estrellitas', 0)), points: 0, away: false, gone: false })), mini: null };
  const you = { id: 'p1', isHost: true, mini: { n: 0, own: null, solution: null, well: null, cards: null, card: null, preload: [] } };
  const easy = d === 1, tf = id === 'cielo' ? Array.from({ length: easy ? 3 : 4 }, () => B.truefalse(d)) : [];
  const words = id === 'motor' ? Array.from({ length: easy ? 1 : 2 }, () => B.write(d)) : [], one = ['luces', 'caza'].includes(id) ? [B.multiple(d, photo), B.multiple(d, photo)] : [];
  const row = id === 'fila' ? B.order(d, photo, Math.min(4, n)) : null, duo = id === 'estrellas' ? B.match(d, photo, easy ? 3 : 4) : null;
  const group = players.slice(0, id === 'fila' && n > 4 ? 3 : 4).map((p) => p.id);
  const parts = id === 'estrellas' ? [{ id: 'mirar', ms: 8000 }, { id: 'jugar', ms: 20_000 }] : id === 'luces' && !easy || id === 'caza' ? [{ id: 'jugar', ms: M.playMs }, { id: 'jugar', ms: M.playMs }] : [{ id: 'jugar', ms: easy && M.easyMs || M.playMs }];
  let own = {}, shared = {}, sol = [], others = 0.12, timers = [];
  const deal = () => { const c = shuffle(row.pub.items.map((_, i) => i)), mine = []; c.forEach((x, i) => { if (i % group.length === 0) mine.push(x); }); return { mine, rest: c.filter((x) => !mine.includes(x)) }; };
  const dealt = row && deal();
  const START = {
    cielo: () => { own = { card: 0, total: tf.length, question: tf[0].pub, last: null, done: false }; shared = { light: 0.1, goal: M.goal }; },
    motor: () => { own = { card: 0, total: words.length, question: words[0].pub, near: false, last: null, done: false }; shared = { light: 0, goal: M.goal, engines: 0, of: Math.min(10, words.length * n) }; },
    fila: () => { own = { group, question: row.pub, mine: dealt.mine, free: [], slots: row.pub.items.map(() => null), fixed: row.pub.items.map(() => false), try: 1, ready: [], asking: null, wrong: false, right: null, done: false }; },
    luces: (r = 0) => { own = { round: r, rounds: parts.length, question: one[r].pub, off: [], good: null, forgiven: null, stopped: false, kept: r ? [own.good == null ? own.off.length : 0] : [], done: false }; },
    estrellas: () => { own = { question: duo.pub.q, left: duo.pub.left, right: duo.pub.right, pairs: [], last: null, misses: 0, maxMisses: 5, done: false }; },
    caza: (r = 0) => { own = { round: r, rounds: 2, question: one[r].pub, firstMs: Number(get('sale', 3500)), everyMs: 1800, missed: [], caught: null, tries: 2, points: r ? own.points : 0, done: false }; },
  };
  const PLAY = {
    cielo({ card, answer }) { if (card !== own.card || own.done) return; const q = tf[card], ok = q.right === answer; sol.push({ question: q.pub, reveal: { correctAnswer: q.right, explanation: q.x }, mine: answer }); if (ok) shared = { ...shared, light: Math.min(1, shared.light + 0.9 / tf.length) }; const next = card + 1; own = { ...own, last: { card, answer, correct: ok, correctAnswer: q.right }, card: Math.min(next, tf.length - 1), question: tf[Math.min(next, tf.length - 1)].pub, done: next >= tf.length }; },
    motor({ card, answer }) { if (card !== own.card || own.done) return; const q = words[card], ok = isWrittenRight(q.src, answer); if (!ok && isWrittenNear(q.src, answer) && !own.near) { own = { ...own, near: true }; return; } sol.push({ question: q.pub, reveal: { correctAnswer: q.right, explanation: q.x }, mine: answer }); if (ok) shared = { ...shared, engines: shared.engines + 1, light: shared.light + 1 / shared.of }; const next = card + 1; own = { ...own, near: false, last: { card, answer, correct: ok, correctAnswer: q.right }, card: Math.min(next, words.length - 1), question: words[Math.min(next, words.length - 1)].pub, done: next >= words.length }; },
    fila(p) {
      if (own.done) return; const slots = [...own.slots];
      if (p.do === 'put') { const from = slots.indexOf(p.card), there = slots[p.slot]; if (own.fixed[p.slot] || (there !== null && !own.mine.includes(there))) return; if (from >= 0) slots[from] = there; slots[p.slot] = p.card; own = { ...own, slots, ready: [], wrong: false, asking: null }; }
      if (p.do === 'take') own = { ...own, slots: slots.map((c) => (c === p.card ? null : c)), ready: [] };
      if (p.do === 'ask') own = { ...own, asking: p.slot };
      if (p.do === 'ready') { own = { ...own, ready: [...new Set([...own.ready, 'p1'])] }; later(500, () => { own = { ...own, ready: group }; const ok = own.slots.every((c, i) => c === row.right[i]); if (ok) { own = { ...own, right: true, done: true, fixed: own.slots.map(() => true) }; } else if (own.try === 2) own = { ...own, right: false, done: true, wrong: true }; else { const fixed = own.slots.map((c, i) => c === row.right[i]); own = { ...own, try: 2, wrong: true, fixed, ready: [], slots: own.slots.map((c, i) => (fixed[i] ? c : null)) }; mates(); } push(); }); }
    },
    luces(p) { const q = one[own.round]; if (p.do === 'stop') own = { ...own, stopped: true, done: true }; else if (p.i === q.right) { if (easy && own.forgiven === null) own = { ...own, forgiven: p.i }; else own = { ...own, good: p.i, done: true }; } else { const off = [...new Set([...own.off, p.i])]; own = { ...own, off, done: off.length === 3 }; } },
    estrellas({ l, r }) { const ok = duo.right[l] === r, pairs = ok ? [...own.pairs, [l, r]] : own.pairs, misses = own.misses + (ok ? 0 : 1); own = { ...own, pairs, misses, last: { l, r, ok }, done: pairs.length === duo.right.length || misses >= 5 }; },
    caza({ i }) { const q = one[own.round]; if (i === q.right) own = { ...own, caught: i, points: own.points + (own.missed.length ? 1 : 2), done: true }; else { const missed = [...own.missed, i]; own = { ...own, missed, tries: 2 - missed.length, done: missed.length > 1 }; } },
  };
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const quiet = on('quieto');
  /** Los demás también hacen cosas: van poniendo sus tarjetas y enciende alguien algo de vez en cuando. */
  function mates() {
    if (id === 'fila') dealt.rest.filter((c) => !own.slots.includes(c)).forEach((c, k) => later(1600 + k * 1500, () => { if (own.done || own.slots.includes(c)) return; const good = row.right.indexOf(c), at = own.slots[good] === null ? good : own.slots.indexOf(null); if (at < 0) return; own = { ...own, slots: own.slots.map((x, i) => (i === at ? c : x)), ready: own.ready }; push(); }));
    if (id === 'cielo') for (let i = 1; i < 6; i++) later(i * 2600, () => { shared = { ...shared, light: Math.min(1, shared.light + others) }; push(); });
    if (id === 'motor') for (let i = 1; i < shared.of - 1; i++) later(i * 4200, () => { shared = { ...shared, engines: Math.min(shared.of, shared.engines + 1) }; push(); });
    later(9000, () => { if (game.mini.stage === 'juega') { game.mini = { ...game.mini, done: ['p2'] }; push(); } });
  }
  const push = () => { game.mini = { ...game.mini, shared, ...(own.done && !game.mini.done.includes('p1') && { done: [...game.mini.done, 'p1'] }) }; you.mini = { ...you.mini, own }; for (const fn of handlers) fn(); };
  function part(i) { if (i && START[id].length) START[id](i); game.mini = { ...game.mini, part: i, partEndsAt: Date.now() + (quiet ? 1e7 : parts[i].ms), done: [] }; if (!quiet) later(parts[i].ms, () => (i + 1 < parts.length ? part(i + 1) : go('solucion'))); push(); }
  function go(stage) {
    for (const t of timers) clearTimeout(t); timers = []; game.seq += 1; S.stage = stage;
    const ms = { explica: 11_000, juega: parts[0].ms, solucion: 8000, objeto: 5000 }[stage];
    Object.assign(game, { phase: `mini-${stage}`, ms, endsAt: Date.now() + (quiet ? 1e7 : ms), mini: { id, stage, together: M.together, first: true, resting: [], part: null, parts, partEndsAt: null, done: [], shared } });
    if (stage === 'explica') you.mini = { ...you.mini, n: 0, own: null, solution: null, card: null, cards: null };
    if (stage === 'juega') { sol = []; START[id](0); part(0); mates(); return; }
    if (stage === 'solucion') {
      if (!own.question) START[id](0);
      if (id === 'cielo') { while (sol.length < tf.length) { const q = tf[sol.length]; sol.push({ question: q.pub, reveal: { correctAnswer: q.right, explanation: q.x }, mine: null }); } shared = { goal: M.goal, light: well ? 0.8 : 0.45 }; }
      if (id === 'motor') { while (sol.length < words.length) { const q = words[sol.length]; sol.push({ question: q.pub, reveal: { correctAnswer: q.right, explanation: q.x }, mine: null }); } }
      if (row) sol = [{ question: row.pub, reveal: { correctAnswer: row.right, explanation: row.x, texts: row.pub.items.map((c) => c.text) }, mine: null }];
      if (duo) sol = [{ question: duo.pub, reveal: { correctAnswer: duo.right, explanation: duo.x }, mine: null }];
      if (one.length) sol = one.slice(0, parts.length).map((q) => ({ question: q.pub, reveal: { correctAnswer: q.right, explanation: q.x }, mine: id === 'luces' ? [0, 3] : 1 }));
      you.mini = { ...you.mini, own: null, solution: sol, well }; game.mini.shared = shared;
    }
    if (stage === 'objeto') { const have = game.players[0].item; you.mini = { ...you.mini, own: null, solution: null, well, cards: !well ? null : get('cartas') ? get('cartas').split(',') : have ? [have, ...Object.keys(ITEMS).filter((x) => x !== have)] : ['empujon', 'dados'], card: null }; }
    for (const fn of handlers) fn();
    if (!quiet && stage !== 'objeto') later(ms, () => go(stage === 'explica' ? 'juega' : 'objeto'));
  }
  const br = {
    game, you, room: { players }, left: (at) => at - Date.now(),
    async act(action, data) {
      await new Promise((r) => setTimeout(r, Number(get('red', 90))));
      if (action === 'card') { you.mini = { ...you.mini, card: data.id }; game.players[0].item = data.id; }
      if (action === 'play') { if (data.n <= you.mini.n) return { you: you.mini }; PLAY[id](data.play); you.mini = { ...you.mini, n: data.n }; }
      push(); return { t: 'bd_mini' };
    },
  };
  const right = () => ({ cielo: tf[own.card]?.right, motor: words[own.card]?.right, fila: row?.right, luces: one[own.round]?.right, caza: one[own.round]?.right, estrellas: duo?.right })[id];
  return { br, game, you, handlers, go, right, push, set(patch) { Object.assign(own, patch.own ?? {}); if (patch.shared) shared = { ...shared, ...patch.shared }; if (patch.done) game.mini.done = patch.done; push(); }, get own() { return own; } };
}

/* ---------- piezas sueltas ---------- */
const PLACES = { 1: [{ id: 3, path: [3], name: 'Fauna', emblem: false }], 2: [{ id: 4, path: [4], name: 'Casilla de Lumi', emblem: false }], 3: [{ id: 5, path: [5], name: 'Cosmos', emblem: false }, { id: 15, path: [15], name: 'Vital', emblem: false }], 4: [{ id: 6, path: [6], name: 'Cronos', emblem: true }, { id: 16, path: [16], name: 'Fauna', emblem: false }], 5: [{ id: 7, path: [7], name: 'Remolino', emblem: false }], 6: [{ id: 8, path: [8], name: 'Fauna', emblem: false }] };
const reach = (n) => PLACES[n] ?? [];
const sheet = (...kids) => host.replaceChildren(h('div.dm-sheet', kids));
function turns() {
  const log = h('p', { id: 'aviso' }), card = (state, open) => { const b = ItemButton({ reach, onPreview: (n) => { log.textContent = n ? `En el tablero se enseña el ${n}` : ''; }, onUse: (u) => { log.textContent = `Usa ${JSON.stringify(u)}`; } }); b.update(state); if (open) requestAnimationFrame(() => b.el.querySelector('button').click()); return h('div.dm-turn', b.el, itemShot({ ...state, reach }) ? h('p', itemShot({ ...state, reach }).text) : null); };
  sheet(h('h2', 'La tarjeta del turno'), log, h('div.dm-row', card({ item: 'carta', phase: 'turno' }, true), card({ item: 'empujon', phase: 'destino', roll: 3, numbers: [2, 4] }, true), h('div.dm-turn', TwoDice({ numbers: [2, 4], reach, onPreview() {}, onPick() {} }).el), card({ item: 'dados', phase: 'turno' }), card({ item: 'empujon', phase: 'turno' }), card({ item: 'carta', phase: 'destino', roll: 3, used: true })));
}
function objects() {
  const stage = h('div.dm-turn', { style: { position: 'relative', height: '20rem', width: 'min(100%, 40rem)' } });
  sheet(h('h2', 'Los tres objetos y el hueco'), h('div.dm-row', Object.values(ITEMS).map((x) => h('div.dm-item', itemEl(x.id), x.name)), h('div.dm-item', itemSlotEl(), 'Vacío')),
    h('div.dm-row', Object.keys(ITEMS).map((x) => h('button', { type: 'button', dataset: { usar: x }, 'on:click': () => itemUsed(stage, { id: x, player: { name: 'Nora', avatar: 'michi' }, ms: Number(get('ms', 1000)) }) }, `Usar ${ITEMS[x].name}`))), stage,
    ItemPick({ cards: ['carta', 'dados', 'empujon'], have: 'carta', onPick() {} }).el);
}
async function passports() {
  const { packs } = await json('/content/packs.manifest.json'), mine = ['espacio', 'animales', 'historia', 'mates'].map((id) => packs.find((p) => p.id === id));
  const make = (i, more, compact) => { const p = { id: `p${i}`, name: PEOPLE[i][1], avatar: PEOPLE[i][2], ...PLAYER_STYLES[i], emblems: ['espacio', 'historia'].slice(0, i), points: i * 30, ...more }, c = passportEl(p, mine, { compact }); if (more.turn) c.setTurn(true); return h('div.dm-pass', c); };
  sheet(...[false, true].flatMap((compact) => [h('h2', compact ? 'Pequeños' : 'Grandes'), h('div.dm-row', make(0, { item: 'dados', turn: true }, compact), make(1, { item: 'empujon' }, compact), make(2, { item: 'carta', away: true }, compact), make(3, { item: null }, compact), make(4, {}, compact))]));
}
const extras = () => sheet(h('h2', 'Crear sala'), h('div.dm-row', ['todo', 'tablero'].map((x) => h('div.dm-pass', extrasEl(x)))), h('div.dm-row', Object.keys(MINIS).map((x) => h('div.dm-item', miniIconEl(x), MINIS[x].name))));

const LOOSE = { turno: turns, objetos: objects, pasaportes: passports, extras };
if (LOOSE[P.get('ver')]) await LOOSE[P.get('ver')]();
else {
  const S = await room(), stage0 = get('fase', 'explica');
  host.replaceChildren();
  const env = { ctx: {}, br: S.br, players: S.game.players, you: S.you, calm: on('calma'), spec: null };
  S.go(stage0 === 'objeto' || stage0 === 'solucion' ? 'explica' : stage0);
  if (stage0 === 'objeto' || stage0 === 'solucion') S.go(stage0);
  const mini = await mountMini(host, env);
  S.handlers.add(() => mini.update(S.game, S.you));
  mini.update(S.game, S.you);
  window.sala = Object.assign(S, { mini });
  if (get('barra', '1') === '1') {
    const pick = (k, list, now) => h('select', { aria: { label: k }, 'on:change': (e) => { P.set(k, e.target.value); location.search = P; } }, list.map((x) => h('option', { value: x, selected: x === now }, x)));
    document.body.append(h('div.dm-bar', pick('juego', Object.keys(MINIS), get('juego', 'cielo')), pick('mapa', ['estelar', 'solar', 'juguete'], get('mapa', 'estelar')), pick('d', ['1', '2', '3'], get('d', '2')), ['explica', 'juega', 'solucion', 'objeto'].map((f) => h('button', { type: 'button', 'on:click': () => S.go(f) }, f))));
  }
}
document.body.dataset.ready = '1';
