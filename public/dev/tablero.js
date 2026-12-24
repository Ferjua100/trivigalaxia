// TriviGalaxia · «El Gran Viaje» · DEMO JUGABLE del tablero (public/dev/tablero.html), sin servidor.
// Una persona lleva a todos los jugadores por turnos: tira el dado, elige casilla, contesta una pregunta de ejemplo del
// planeta, gana emblemas en las estaciones, usa cometas, remolinos y casillas de Lumi, y llega a la Gran Estrella.
// Aquí vive solo el «pegamento» de la partida de prueba; todo el arte y los movimientos están en /js/art/tablero.js.
// mountDemo() devuelve la función que lo desmonta todo (oyentes, cámara, tablero y hoja de símbolos): la vista real
// tendrá que hacer lo mismo al salir.
//
//   ?planetas=3|4|6     ?jugadores=2..6     ?estado=inicio|mitad|final (cómo empieza la partida)
//   ?ids=mates,lengua,animales   juega con esos planetas del manifiesto (3, 4 o 6 ids)
//   ?demo=dado|mover|pregunta|emblema|atajo|cometa|lumi|puerta|victoria     escenas sueltas (para capturas)
//   ?nombres=Ana,Maximiliano…  cambia los nombres · ?tira=5 fija la tirada de ?demo=dado
//   ?limpio=1 quita los trucos de prueba · ?pausa=1 deja quieta la escena de ?demo · ?contraste=1 · ?calma=1 · ?grande=1
import {
  boardLayout, boardSpec, boardEl, reachable, cellName, shortName, cellIconEl, passportEl, shapeEl, tripPacks, releaseSheet, modalLayer,
  PLAYER_STYLES, START_ID, STAR_ID, GATE_TOP, LOOP_N, WORM_COLORS,
  emblemCeremony, victoryCeremony, questionIntro, planetChooser, boardBanner, boardCamera,
} from '/js/art/tablero.js';
import { avatarEl } from '/js/art/avatars.js';
import { planetEl } from '/js/art/planets.js';
import { createMascot } from '/js/art/mascot.js';
import { QuestionCard, AnswerGrid } from '/js/ui/trivia.js';
import { showVerdict } from '/js/ui/hud.js';
import { sfx } from '/js/audio/sfx.js';

const h = (tag, props, kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
  for (const c of [].concat(kids ?? [])) if (c != null && c !== false) e.append(c);
  return e;
};
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const button = (label, onclick, cls = 'btn--primary') => h('button', { type: 'button', class: `btn ${cls}`, onclick }, [h('span', { class: 'btn__face' }, [h('span', { class: 'btn__label', text: label })])]);
const play = (name, o) => { try { sfx.play(name, o); } catch { /* sin sonido */ } };

// Planetas de la partida de prueba: seis estilos de planeta distintos y tonos que no son los de ningún juego de mesa.
const DEMO_PACKS = { 6: ['historia', 'oceanos', 'records', 'deportes', 'geometria', 'cuerpo'], 4: ['historia', 'oceanos', 'records', 'cuerpo'], 3: ['oceanos', 'records', 'geometria'] };
// `mid`: cómo va cada uno a media partida (los emblemas, por orden del planeta en la partida: 0 = el primero)
const DEMO_PLAYERS = [
  { name: 'Vega', avatar: 'zip', grade: '4.º', mid: { cell: 24, emblems: [1, 4], points: 340 } },
  { name: 'Leo', avatar: 'dino', grade: '3.º', mid: { cell: 27, emblems: [3], points: 210 } },
  { name: 'Nora', avatar: 'astro', grade: '5.º', mid: { cell: 13, emblems: [0, 2, 5], points: 505 } },
  { name: 'Hugo', avatar: 'mago', grade: '4.º', mid: { cell: 27, emblems: [2], points: 220 } },
  { name: 'Irene', avatar: 'rayo', grade: '6.º', mid: { cell: 19, emblems: [0, 1], points: 390 } },
  { name: 'Sami', avatar: 'pompa', grade: '2.º', mid: { cell: 3, emblems: [], points: 90 } },
];
// Planetas del manifiesto que no tienen banco de preguntas de texto (solo de imagen): la demo no pide su archivo.
const SIN_BANCO = new Set(['banderas']);
// por si no hay banco de preguntas a mano (sin servidor de contenidos)
const RESERVA = [
  { q: '¿Cuántos días tiene una semana?', o: ['Cinco', 'Siete', 'Diez', 'Doce'], a: 1, x: 'De lunes a domingo hay siete días.' },
  { q: '¿De qué color es el cielo en un día despejado?', o: ['Verde', 'Rojo', 'Azul', 'Negro'], a: 2, x: 'La luz del Sol se esparce en el aire y vemos el cielo azul.' },
  { q: '¿Cuántas patas tiene una araña?', o: ['Seis', 'Ocho', 'Diez', 'Cuatro'], a: 1, x: 'Las arañas tienen ocho patas; los insectos, seis.' },
];

async function loadData(nPlanets, ids) {
  const pre = globalThis.__TABLERO_DATOS__;           // la demo en un solo archivo lleva los datos dentro
  if (pre) return { packs: DEMO_PACKS[nPlanets].map((id) => pre.packs.find((p) => p.id === id)), bank: pre.preguntas };
  const all = (await (await fetch('/content/packs.manifest.json')).json()).packs;
  const chosen = ids?.map((id) => all.find((p) => p.id === id)).filter(Boolean);
  const packs = chosen && [3, 4, 6].includes(chosen.length) ? chosen : DEMO_PACKS[nPlanets].map((id) => all.find((p) => p.id === id)), bank = {};
  await Promise.all(packs.map(async (p) => {
    if (SIN_BANCO.has(p.id)) { bank[p.id] = []; return; }
    try { bank[p.id] = (await (await fetch(`/content/packs/${p.id}.json`)).json()).questions.filter((x) => x.t === 'multiple' && x.d <= 2 && x.o?.length === 4 && !x.img && !x.image); } catch { bank[p.id] = []; }
  }));
  return { packs, bank };
}

/** Monta la demo en `host`. Devuelve una función que la desmonta sin dejar nada detrás. */
export async function mountDemo(host) {
  const q = new URLSearchParams(location.search);
  if (q.get('contraste') === '1') document.documentElement.classList.add('high-contrast');
  if (q.get('calma') === '1') document.documentElement.classList.add('reduce-motion');
  if (q.get('grande') === '1') document.documentElement.classList.add('large-text');
  const nPlayers = Math.min(6, Math.max(2, +q.get('jugadores') || 4));
  const data = await loadData([3, 4, 6].includes(+q.get('planetas')) ? +q.get('planetas') : 6, q.get('ids')?.split(','));
  const packs = tripPacks(data.packs), bank = data.bank;     // con sus colores asegurados y su silueta de sello repartida
  const nPlanets = packs.length;
  const estado = q.get('estado') ?? (q.get('demo') ? 'mitad' : 'inicio'), demo = q.get('demo'), hold = q.get('pausa') === '1', clean = q.get('limpio') === '1';
  const names = q.get('nombres')?.split(',') ?? [];
  const players = DEMO_PLAYERS.slice(0, nPlayers).map((p, i) => ({
    name: names[i] ?? p.name, avatar: p.avatar, grade: p.grade, ...PLAYER_STYLES[i],
    cell: estado === 'inicio' ? START_ID : p.mid.cell, points: estado === 'inicio' ? 0 : p.mid.points,
    emblems: estado === 'inicio' ? [] : estado === 'final' && i === 0 ? packs.map((x) => x.id) : p.mid.emblems.filter((n) => n < packs.length).map((n) => packs[n].id),
  }));
  if (estado === 'final') players[0].cell = GATE_TOP;
  const st = { turn: 0, phase: 'tirar', dice: null, options: [], busy: false, pickAt: 0 };
  const mqPhone = matchMedia('(max-width: 640px)'), mqLow = matchMedia('(min-width: 641px) and (max-height: 520px)');   // móvil de pie · móvil apaisado
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion');
  const life = new AbortController(), on = { signal: life.signal };      // todo lo que se cuelga de la ventana se suelta al desmontar
  let spec, board, cam, passes = [], alive = true;
  const me = () => players[st.turn];
  const hasAll = (p) => p.emblems.length >= packs.length;

  // ───── armazón de la pantalla ─────
  const map = h('div', { class: 'tb__map' }), edges = h('div', { class: 'tb-edges' });
  const stage = h('div', { class: 'tb__stage' }, [map, edges]);
  const zoomBtn = h('button', { class: 'tb-tool tb-tool--zoom', type: 'button', 'aria-pressed': 'false', onclick: () => { cam?.toggle(); cam?.follow(me().cell); } }, [h('span', { class: 'tb-tool__ico tb-tool__ico--zoom', 'aria-hidden': 'true' }), h('span', { class: 'tb-tool__txt', text: 'Acercar' })]);
  const meBtn = h('button', { class: 'tb-tool tb-tool--me', type: 'button', 'aria-label': 'Volver a la ficha que juega', title: 'Mi ficha', onclick: () => { frame(); } }, [h('span', { class: 'tb-tool__av', 'aria-hidden': 'true' })]);
  const helpBtn = h('button', { class: 'tb-tool tb-tool--help', type: 'button', 'aria-label': '¿Qué es cada casilla?', onclick: () => openHelp() }, [h('span', { class: 'tb-tool__ico', 'aria-hidden': 'true', text: '?' }), h('span', { class: 'tb-tool__txt', text: 'Ayuda' })]);
  const head = h('header', { class: 'tb-head' }, [
    h('span', { class: 'tb-head__ico', 'aria-hidden': 'true' }, [cellIconEl('star', { size: null })]),
    h('div', { class: 'tb-head__txt' }, [h('h1', { class: 'tb-head__t', text: 'El Gran Viaje' }), h('p', { class: 'tb-head__s', text: `Sala de ${players[0].name} · a ${packs.length} emblemas` })]),
    h('div', { class: 'tb-head__tools' }, [meBtn, zoomBtn, helpBtn]),
  ]);
  // la tarjeta del turno: quién juega · el dado (botón de tirar y, en su mismo sitio, el número que sale) · los destinos
  const turnAvatar = h('span', { class: 'tb-turn__avatar' }), turnWho = h('p', { class: 'tb-turn__who' }), turnSlot = h('div', { class: 'tb-turn__slot' }), turnMsg = h('p', { class: 'tb-turn__msg', role: 'status' }), turnActs = h('div', { class: 'tb-turn__acts' });
  const turn = h('section', { class: 'tb-turn', 'aria-label': 'Turno' }, [h('div', { class: 'tb-turn__row' }, [turnAvatar, turnWho]), turnSlot, turnMsg, turnActs]);
  const passBox = h('section', { class: `tb-passes${nPlayers > 4 ? ' tb-passes--many' : ''}`, 'aria-label': 'Pasaportes' });
  const lumi = createMascot({ size: 80, mood: 'point', bubble: 'right' });
  lumi.el.style.width = '';
  const tipTxt = h('p', { class: 'tb-tip__txt' });
  const tip = h('div', { class: 'tb-tipwrap' }, [h('div', { class: 'tb-tip' }, [h('div', { class: 'tb-tip__lumi' }, [lumi.el]), tipTxt])]);
  const hint = (txt, mood = 'point') => { tipTxt.textContent = txt; lumi.setMood(mood); };
  const legendItems = () => [
    ['planet', { pack: packs[2 % packs.length] }, 'Casilla', 'pregunta de ese planeta'],
    ['station', { pack: packs[0] }, 'Estación', 'acierta y gana su emblema'],
    ['comet', {}, 'Cometa', 'tiras otra vez'],
    ['worm', { pair: 'a' }, 'Remolino', 'atajo hasta su pareja'],
    ['lumi', {}, 'Lumi', 'eliges tú el planeta'],
    ['gate', { pack: { n: packs.length } }, 'Puerta dorada', 'se abre con todos los emblemas'],
    ['star', {}, 'Gran Estrella', 'la pregunta final'],
  ];
  const legendEl = (cls, skip = []) => h('ul', { class: `tb-legend ${cls}`, role: 'list', 'aria-label': 'Leyenda del mapa' }, legendItems().filter(([k]) => !skip.includes(k)).map(([kind, o, a, b]) => h('li', { class: 'tb-legend__it' }, [cellIconEl(kind, o), h('span', null, [h('b', { text: a }), h('span', { text: b })])])));
  const side = h('aside', { class: 'tb__side' }, [head, turn, passBox, tip]);
  // la leyenda fija solo se dibuja donde cabe (tableta de pie y pantallas con hueco de sobra); en las demás está en el botón de ayuda
  const mqTablet = matchMedia('(min-width: 641px) and (max-width: 1000px) and (min-height: 700px)');
  function syncLegend() {
    side.querySelector('.tb-legend--side')?.remove();
    if (mqPhone.matches) return;
    const em = parseFloat(getComputedStyle(side).fontSize), room = mqTablet.matches ? Infinity : tip.clientHeight / em;
    if (room >= (nPlayers > 4 ? 99 : 12.6)) tip.after(legendEl('tb-legend--side', ['gate']));
  }
  const app = h('div', { class: `tb${clean ? ' tb--limpio' : ''}${nPlayers > 4 ? ' tb--many' : ''}` }, [stage, side]);
  host.replaceChildren(app);

  /** Capa con caja (ayuda, pasaportes): modal de verdad, se cierra con su botón, con Escape o tocando fuera. */
  function sheet(cls, label, kids, closeLabel) {
    let release = () => {};
    const close = () => { over.remove(); release(); };
    const ok = button(closeLabel, close);
    const over = h('div', { class: cls, role: 'dialog', 'aria-label': label, onclick: (ev) => { if (ev.target === over) close(); } }, [h('div', { class: `${cls}__box` }, [...kids, ok])]);
    over.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') close(); });
    app.appendChild(over);
    release = modalLayer(app, over, { focus: ok });
  }
  const openHelp = () => sheet('tb-help', '¿Qué es cada casilla?', [
    h('h2', { class: 'tb-help__t', text: '¿Qué es cada casilla?' }),
    legendEl('tb-legend--big'),
    h('p', { class: 'tb-help__p', text: 'Tira el dado y elige una de las casillas iluminadas. Reúne un emblema de cada planeta, cruza una puerta dorada y acierta la pregunta final en la Gran Estrella.' }),
  ], '¡Entendido!');
  /** En el móvil los pasaportes van encogidos: al tocarlos se abren todos enteros. */
  const openPasses = () => sheet('tb-sheet', 'Pasaportes de todos', [
    h('h2', { class: 'tb-sheet__t', text: 'Pasaportes' }),
    ...players.map((p, i) => passportEl(p, packs).setTurn(i === st.turn && st.phase !== 'fin')),
  ], 'Cerrar');

  // ───── pasaportes ─────
  function buildPasses() {
    passes = players.map((p) => passportEl(p, packs, { compact: nPlayers > 4 }));
    passBox.replaceChildren(...passes);
  }
  const refreshPasses = () => passes.forEach((c, i) => c.refresh().setTurn(i === st.turn && st.phase !== 'fin'));
  function syncPassBox() {      // solo en el móvil son un botón (abren la hoja de pasaportes)
    if (mqPhone.matches) { passBox.setAttribute('role', 'button'); passBox.setAttribute('tabindex', '0'); passBox.setAttribute('aria-label', 'Pasaportes: toca para verlos enteros'); } else { passBox.removeAttribute('role'); passBox.removeAttribute('tabindex'); passBox.setAttribute('aria-label', 'Pasaportes'); }
  }
  passBox.addEventListener('click', () => { if (mqPhone.matches) openPasses(); });
  passBox.addEventListener('keydown', (ev) => { if (mqPhone.matches && ev.target === passBox && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); openPasses(); } });

  // ───── tablero ─────
  const isVertical = () => mqPhone.matches;
  function buildBoard() {
    cam?.destroy(); board?.destroy();
    spec = boardSpec(boardLayout({ vertical: isVertical(), planets: packs.length }), packs);
    board = boardEl(spec);
    map.replaceChildren(board);
    app.classList.toggle('tb--v', spec.vertical);
    board.setTokens(players).setTurn(st.turn);
    board.onRoll = () => roll();
    // el zum se calcula solo para que una casilla mida al menos 46 px en cualquier móvil
    cam = boardCamera(stage, board, { zoom: 1.6, minCell: 46, onChange: (zoomed) => { zoomBtn.setAttribute('aria-pressed', String(zoomed)); zoomBtn.querySelector('.tb-tool__txt').textContent = zoomed ? 'Ver todo' : 'Acercar'; }, onMove: () => syncMe() });
    if ((spec.vertical || mqLow.matches) && q.get('zoom') !== '0') { cam.set(true); cam.follow(me().cell); cam.refresh(); }   // en el móvil se empieza con el mapa acercado
  }
  const follow = (id) => { if (cam?.on) cam.follow(id); };
  /** Encuadre del momento: al elegir, la ficha y TODOS sus destinos; si no, la ficha que juega. */
  function frame() { if (!cam?.on) return; if (st.phase === 'elige' && st.options.length) cam.fit([me().cell, ...st.options.map((o) => o.id)]); else cam.follow(me().cell); }
  /** El botón «Mi ficha» solo sale cuando, tras arrastrar el mapa, la ficha que juega ha quedado fuera del visor. */
  function syncMe() {
    if (!cam || !spec) return;
    meBtn.classList.toggle('is-on', cam.on && !st.busy && (st.phase === 'tirar' || st.phase === 'elige') && !cam.sees(me().cell));
    syncEdges();
  }
  /** Si al elegir algún destino queda fuera del visor, una flecha dorada con su letra lo señala en el borde: al tocarla, la cámara va. */
  function syncEdges() {
    const out = [];
    if (cam.on && st.phase === 'elige' && !st.busy) {
      const sw = stage.clientWidth, sh = stage.clientHeight, m = 30;
      st.options.forEach((o, i) => {
        const w = cam.where(o.id); if (w.visible) return;
        const x = Math.min(sw - m, Math.max(m, w.x)), y = Math.min(sh - m, Math.max(m, w.y)), c = spec.cells[o.id];
        const b = h('button', { type: 'button', class: 'tb-edge', 'aria-label': `Ver la opción ${'ABCDEF'[i]}: ${c.star ? 'Gran Estrella' : nameOf(c)}`, onclick: () => cam.follow(o.id) }, [h('i', { 'aria-hidden': 'true' }), h('b', { text: st.options.length > 1 ? 'ABCDEF'[i] : '★' })]);
        b.style.left = `${Math.round(x)}px`; b.style.top = `${Math.round(y)}px`; b.style.setProperty('--a', `${Math.round(Math.atan2(w.y - y, w.x - x) * 180 / Math.PI)}deg`);
        out.push(b);
      });
    }
    if (out.length || edges.firstChild) edges.replaceChildren(...out);
  }

  // ───── turno ─────
  function say(msg) { turnMsg.textContent = msg; }
  // si el foco estaba en un botón que se quita (o en ningún sitio), pasa al botón nuevo: con teclado no hay que buscarlo
  let keys = false;      // solo si se está jugando con el teclado (con ratón o dedo no hace falta y saldría el anillo de foco)
  addEventListener('keydown', () => { keys = true; }, on); addEventListener('pointerdown', () => { keys = false; }, on);
  const lost = (box) => { const a = document.activeElement; return keys && (!a || a === document.body || box.contains(a)); };
  const refocus = (box, was) => { if (was) box.querySelector('button')?.focus({ preventScroll: true }); };
  function setSlot(node) { const was = lost(turnSlot); turnSlot.replaceChildren(...[].concat(node ?? [])); refocus(turnSlot, was); }
  function setActs(nodes) { const was = lost(turnActs) && !turnSlot.querySelector('button'); turnActs.replaceChildren(...[].concat(nodes ?? [])); refocus(turnActs, was); }
  const dieChip = (n) => h('span', { class: 'tb-die', role: 'img', 'aria-label': `Dado: ha salido un ${n}`, text: String(n) });
  /** Ficha de estado para el hueco de los destinos cuando no hay nada que elegir: dónde está o qué pasa. */
  const nowTile = (label, name, icon) => h('div', { class: 'tb-now' }, [h('span', { class: 'tb-now__ico', 'aria-hidden': 'true' }, [icon]), h('span', { class: 'tb-now__txt' }, [h('small', { text: label }), h('b', { text: name })])]);
  const iconOf = (c) => cellIconEl(c.kind, { pack: c.pack, pair: c.pair, size: null });
  const nameOf = (c) => (c.kind === 'station' || c.kind === 'planet' ? shortName(c.pack) : c.kind === 'worm' ? (c.pair === 'a' ? 'Remolino rayo' : 'Remolino corazón') : c.kind === 'lumi' ? 'Lumi' : cellName(c));
  const kindOf = (c) => (c.arm != null ? 'Pasarela' : { station: 'Estación', planet: 'Casilla', comet: 'Cometa', worm: 'Remolino', lumi: 'Casilla', star: 'Centro' }[c.kind]);
  const hereTile = (label = 'Está en') => { const c = spec.cells[me().cell]; return nowTile(c.id === START_ID && !me().points && !me().emblems.length ? 'Sale de' : label, c.id === START_ID && c.kind === 'planet' ? `Salida · ${nameOf(c)}` : `${c.kind === 'station' ? 'Estación ' : ''}${nameOf(c)}`, iconOf(c)); };
  function paintTurn() {
    const p = me();
    turnWho.replaceChildren(h('span', { text: 'Le toca a' }), h('b', { text: p.name }));
    turnWho.classList.toggle('is-long', String(p.name).length > 9);
    turn.style.setProperty('--pc', p.color);
    turnAvatar.replaceChildren(avatarEl(p.avatar, { size: null }), shapeEl(p, { size: null }));
    meBtn.firstChild.replaceChildren(avatarEl(p.avatar, { size: null })); meBtn.style.setProperty('--pc', p.color);
    turn.dataset.phase = st.phase;
    refreshPasses();
    board.setTurn(st.turn).setGates(hasAll(p));
    const here = spec.cells[p.cell];
    board.setLiveStation(here.kind === 'station' ? here.pack.id : null);
  }
  function startTurn() {
    const p = me();
    st.options = []; board.clearLit();
    if (spec.cells[p.cell].star) {      // ya está en la Gran Estrella: va directo a por la pregunta final
      st.phase = 'final'; paintTurn(); board.setDice(st.dice ?? 1);
      say('¡A por la pregunta final!');
      setSlot(button('Pregunta final', () => finalQuestion(), 'btn--primary tb-turn__btn'));
      setActs(hereTile());
      hint(`¡Ánimo, ${p.name}! Si aciertas, ganas el Gran Viaje.`, 'cheer');
    } else {
      st.phase = 'tirar'; paintTurn(); board.setDice(null);
      say(hasAll(p) ? '¡Puertas doradas abiertas!' : 'Pulsa para tirar.');
      setSlot(button('Tirar el dado', () => roll(), 'btn--primary tb-turn__btn'));
      setActs(hereTile());
      hint(hasAll(p) ? `${p.name}, cruza una puerta dorada y sube a la Gran Estrella.` : `¡Suerte, ${p.name}! Tira el dado.`, 'wave');
    }
    follow(p.cell); syncMe();
  }
  /** Hacia qué estación se va por ese camino (para distinguir dos destinos que se llaman igual). */
  function toward(o) {
    const c = spec.cells[o.id], prev = spec.cells[o.path[o.path.length - 2] ?? me().cell];
    if (!c.loop) return c.arm != null ? 'la Gran Estrella' : null;
    const dir = prev.loop && (prev.id + 1) % LOOP_N === c.id ? 1 : prev.loop ? -1 : 1;
    for (let n = 1, id = c.id; n < LOOP_N; n++) { id = (id + dir + LOOP_N) % LOOP_N; if (spec.cells[id].kind === 'station') return shortName(spec.cells[id].pack); }
    return null;
  }
  function destButton(o, i, all) {
    const c = spec.cells[o.id], owned = c.kind === 'station' && me().emblems.includes(c.pack.id), name = c.star ? 'Gran Estrella' : nameOf(c);
    let sub = owned ? 'Ya la tienes' : c.arm != null ? 'Pasarela' : { station: 'Estación', planet: 'Casilla', comet: 'Tiras otra vez', worm: 'Atajo', lumi: 'Eliges planeta', star: 'Final' }[c.kind];
    // dos destinos con el mismo rótulo: cada uno dice hacia dónde va
    const twin = all.some((x) => x !== o && nameOf(spec.cells[x.id]) === name && spec.cells[x.id].kind === c.kind && (spec.cells[x.id].arm != null) === (c.arm != null));
    if (twin && toward(o)) sub = `Hacia ${toward(o)}`;
    const letter = 'ABCDEF'[i], many = all.length > 1;
    const b = h('button', { type: 'button', class: `tb-dest tb-dest--${c.kind}`, 'aria-label': `${many ? `Opción ${letter}: ` : ''}${sub}, ${name}`, onclick: () => choose(o.id) }, [
      many ? h('span', { class: 'tb-dest__key', 'aria-hidden': 'true', text: letter }) : null,
      h('span', { class: 'tb-dest__ico', 'aria-hidden': 'true' }, [iconOf(c)]),
      h('span', { class: 'tb-dest__txt' }, [h('small', { text: sub }), h('b', { text: name })]),
    ]);
    b.style.setProperty('animation-delay', `${i * 70}ms`);
    // el botón y su casilla del mapa se encienden a la vez; con el teclado, además, la cámara la enseña
    b.addEventListener('pointerenter', () => board.setHot(o.id)); b.addEventListener('pointerleave', () => board.setHot(null));
    b.addEventListener('focus', () => { board.setHot(o.id); if (cam?.on && b.matches(':focus-visible')) cam.fit([me().cell, o.id]); }); b.addEventListener('blur', () => board.setHot(null));
    return b;
  }
  function showOptions() {
    const p = me();
    st.options = reachable(spec, p.cell, st.dice, { canEnterArms: hasAll(p) });
    // las más interesantes primero: Gran Estrella, estaciones que faltan, especiales
    const rank = (o) => { const c = spec.cells[o.id]; return c.star ? 0 : c.kind === 'station' && !p.emblems.includes(c.pack.id) ? 1 : c.arm != null ? 2 : c.kind === 'comet' ? 3 : c.kind === 'worm' ? 4 : c.kind === 'lumi' ? 5 : 6; };
    st.options.sort((a, b) => rank(a) - rank(b));
    board.setLit(p.cell, st.options, (id) => choose(id));
    say(`¡Un ${st.dice}! ¿A dónde vas?`);
    // un niño impaciente sigue pulsando donde estaba «Tirar el dado»: los destinos tardan medio segundo en aceptar el toque
    const dests = h('div', { class: `tb-dests tb-dests--${Math.min(4, st.options.length)} is-locked` }, st.options.map(destButton));
    st.pickAt = performance.now() + 550;
    setTimeout(() => dests.classList.remove('is-locked'), 550);
    setActs(dests);
    frame(); syncMe();
    const sts = st.options.map((o) => spec.cells[o.id]).filter((c) => c.kind === 'station' && !p.emblems.includes(c.pack.id));
    const star = st.options.some((o) => spec.cells[o.id].star);
    hint(star ? '¡La Gran Estrella está a tiro!' : sts.length > 1 ? `¡Dos estaciones a tiro! ¿${shortName(sts[0].pack)} o ${shortName(sts[1].pack)}?` : sts.length ? `¡Con un ${st.dice} llegas a la estación ${shortName(sts[0].pack)}!` : 'Elige una casilla iluminada: en el mapa o con los botones.', star || sts.length ? 'cheer' : 'point');
  }
  async function roll(forced) {
    if (st.busy || st.phase !== 'tirar') return;
    st.busy = true; setSlot(h('span', { class: 'tb-die tb-die--wait', 'aria-hidden': 'true', text: '?' })); say('El dado rueda…'); hint('¡Que salga un buen número!', 'surprised'); syncMe();
    if (cam?.on) { const c = spec.cells[me().cell]; if (Math.hypot(c.x - board.tray.x, c.y - board.tray.y) > 260) cam.follow(nearestTo(board.tray)); }
    play('whoosh');
    st.dice = forced ?? 1 + Math.floor(Math.random() * 6);
    const b = board;
    await b.roll(st.dice);
    if (!alive || b !== board) return;
    play('pop');
    setSlot(dieChip(st.dice));
    st.phase = 'elige'; st.busy = false; turn.dataset.phase = st.phase;
    showOptions();
  }
  const nearestTo = (pt) => spec.cells.reduce((best, c) => (Math.hypot(c.x - pt.x, c.y - pt.y) < Math.hypot(spec.cells[best].x - pt.x, spec.cells[best].y - pt.y) ? c.id : best), 0);
  async function choose(target) {
    if (st.busy || st.phase !== 'elige' || performance.now() < st.pickAt) return;
    const opt = st.options.find((o) => o.id === target); if (!opt) return;
    st.busy = true; st.phase = 'moviendo'; turn.dataset.phase = st.phase; board.clearLit(); syncMe();
    const p = me(), dest = spec.cells[target];
    setActs(nowTile('Viaja a', `${dest.kind === 'station' ? 'Estación ' : ''}${dest.star ? 'Gran Estrella' : nameOf(dest)}`, iconOf(dest)));
    say(`${opt.path.length} ${opt.path.length === 1 ? 'salto' : 'saltos'}…`); hint('¡Allá va! Casilla a casilla.', 'happy');
    if (cam?.on) {   // la cámara acompaña a la ficha paso a paso
      for (const id of opt.path) { cam.follow(id); play('key'); await board.move(st.turn, [id]); }
    } else { const tick = setInterval(() => play('key'), 340); await board.move(st.turn, opt.path); clearInterval(tick); }
    st.busy = false;
    if (alive) await land();
  }

  // ───── caer en una casilla ─────
  async function land() {
    const i = st.turn, p = players[i], c = spec.cells[p.cell];
    st.phase = 'pregunta'; turn.dataset.phase = st.phase;
    board.setLiveStation(c.kind === 'station' ? c.pack.id : null);
    if (c.star) return finalQuestion();
    if (c.kind === 'comet') {
      say('¡Cometa! Tira otra vez.'); setActs(nowTile('Cometa', 'Tira otra vez', iconOf(c))); hint('¡Fiuuu! Los cometas dan otra tirada.', 'surprised'); play('powerup');
      await Promise.all([board.comet(i), boardBanner(stage, { text: '¡Cometa! Tiras otra vez', icon: cellIconEl('comet', { size: null }), color: '#7BE7F7', ms: 1500 })]);
      return startTurn();
    }
    if (c.kind === 'worm') {
      say('¡Remolino! Sale por su pareja.'); setActs(nowTile('Remolino', 'Atajo', iconOf(c))); hint('¡Agárrate! Por el remolino se llega antes.', 'surprised'); play('hyperspace');
      const mate = c.mate;
      if (cam?.on) setTimeout(() => cam.follow(mate), 900);
      const still = hold && demo === 'atajo';      // para la captura: se queda quieto a medio viaje
      if (still) setTimeout(() => document.getAnimations().forEach((a) => { a.pause(); if (a.effect?.target?.classList?.contains('tb-tk')) a.currentTime = 360; }), 250);
      await Promise.all([board.warp(i), boardBanner(stage, { text: '¡Atajo por el remolino!', icon: cellIconEl('worm', { pair: c.pair, size: null }), color: WORM_COLORS[c.pair][0], ms: still ? 1e9 : 1900 })]);
      return endTurn();
    }
    if (c.kind === 'lumi') {
      say('Elige el planeta de tu pregunta.'); setActs(nowTile('Casilla de Lumi', 'Eliges planeta', iconOf(c))); hint('¡Elige el planeta que mejor se te dé!', 'cheer'); play('select');
      const pack = await planetChooser(app, { packs, player: p });
      await ask(pack, { from: c, kick: 'Casilla de Lumi' });
      return endTurn();
    }
    if (c.kind === 'station') {
      const owned = p.emblems.includes(c.pack.id);
      say(owned ? 'Ya tiene su emblema: suma puntos.' : '¡Acierta y el emblema es tuyo!');
      hint(owned ? 'Ese emblema ya lo tienes. ¡A sumar puntos!' : '¡Te juegas un emblema! Piensa bien.', 'think');
      const ok = await ask(c.pack, { from: c, kick: owned ? 'Estación' : 'Estación: ¡te juegas el emblema!', emblem: !owned });
      if (ok && !owned) await winEmblem(i, c.pack);
      return endTurn();
    }
    hint('Nadie espera: los demás también contestan en su pantalla.', 'think');
    await ask(c.pack, { from: c });
    endTurn();
  }
  function endTurn() {
    if (st.phase === 'fin' || !alive) return;
    st.turn = (st.turn + 1) % players.length; st.dice = null;
    startTurn();
  }
  async function winEmblem(i, pack) {
    const p = players[i];
    say(`¡Emblema de ${shortName(pack)}!`); hint('¡Un sello más para el pasaporte!', 'celebrate'); play('achievement');
    board.burst(p.cell, [pack.colors[0], '#FFE066', '#FFFFFF']);
    await emblemCeremony(app, { pack, player: p, packs, target: passes[i].slotOf(pack.id), hold: hold && demo === 'emblema' });
    if (!p.emblems.includes(pack.id)) p.emblems.push(pack.id);
    passes[i].stamp(pack.id); play('star', { index: 2 });      // el hueco y el contador cambian a la vez
    if (hasAll(p)) { board.setGates(true); await boardBanner(stage, { text: '¡Las puertas doradas se abren!', icon: cellIconEl('gate', { pack: { n: packs.length }, size: null }), color: '#FFD23F', ms: 1700 }); }
    await wait(350);
  }

  // ───── la pregunta: sale sobre el tablero (que se queda montado y en pausa) y se vuelve al mapa ─────
  const used = new Set();
  function pickQuestion(pack) {
    const pool = (bank[pack.id] ?? []).filter((x) => !used.has(x.id)), src = pool.length ? pool : RESERVA;
    const larga = q.get('larga') === '1' && pool.length ? pool.reduce((a, b) => ((b.q + b.x + b.o.join('')).length > (a.q + a.x + a.o.join('')).length ? b : a)) : null;   // para probar que cabe la más larga
    const x = larga ?? src[Math.floor(Math.random() * src.length)];
    if (x.id) used.add(x.id);
    return x;
  }
  async function ask(pack, { from = null, kick = 'Casilla de planeta', emblem = false, final = false } = {}) {
    const p = me(), qn = pickQuestion(pack);
    setActs(nowTile(final ? 'Pregunta final' : 'Pregunta de', shortName(pack), cellIconEl(emblem ? 'station' : 'planet', { pack, size: null })));
    await questionIntro(stage, { pack, from: from ? board.pointOf(from.id) : null, kick, title: final ? 'La pregunta final' : null, sub: final ? `De ${shortName(pack)}. Si aciertas, ¡ganas el viaje!` : 'Todos contestan a la vez, cada uno la de su curso', ms: hold && demo === 'intro' ? 1e9 : 1500 });
    board.pause(true);
    say(final ? '¡Mucha suerte!' : '¡Todos contestan a la vez!'); hint(emblem ? '¡Te juegas un emblema! Piensa bien.' : 'Nadie espera: los demás contestan en su pantalla.', 'think');
    let done; const answered = new Promise((res) => { done = res; });
    const card = QuestionCard({ text: qn.q, category: pack.name, categoryIcon: planetEl(pack, { size: 30, animated: false }), difficulty: qn.d ?? 1 });
    const grid = AnswerGrid({ options: qn.o, onSelect: (k) => done(k) });
    grid.setOptions(qn.o);
    const who = h('div', { class: 'tb-q__who' }, [
      h('span', { class: 'tb-q__planet' }, [planetEl(pack, { size: null, face: true, animated: false })]),
      h('div', { class: 'tb-q__txt' }, [h('small', { text: final ? 'Gran Estrella · pregunta final' : kick }), h('b', null, [h('span', { class: 'tb-q__av' }, [avatarEl(p.avatar, { size: null })]), `Contesta ${p.name}`])]),
      emblem || final ? h('span', { class: 'tb-q__prize' }, [final ? cellIconEl('star', { size: null }) : cellIconEl('station', { pack, size: null })]) : null,
    ]);
    const next = h('div', { class: 'tb-q__next' });
    const col = h('div', { class: 'tb-q__col' }, [who, card, grid, next]);
    const over = h('div', { class: 'tb-q', role: 'dialog', 'aria-label': `Pregunta de ${shortName(pack)} para ${p.name}` }, [h('div', { class: 'tb-q__veil' }), col]);
    over.style.setProperty('--c0', pack.colors[0]); over.style.setProperty('--pc', p.color);
    app.appendChild(over);
    if (hold && demo === 'pregunta') return new Promise(() => {});
    // capa modal: el mapa y los paneles quedan inertes y el foco entra en el enunciado
    const release = modalLayer(app, over, { focus: card.querySelector('.qcard__text') });
    const chosen = await answered, ok = chosen === qn.a;
    await wait(calm() ? 0 : 450);
    grid.reveal({ correct: qn.a, chosen });
    if (ok) { p.points += 100; play('correct', { combo: 1 }); showVerdict(true, { points: 100, at: card }); lumi.setMood('cheer'); } else { play('wrong'); showVerdict(false, { at: card }); lumi.setMood('sad-soft'); }
    refreshPasses();
    await wait(calm() ? 100 : 600);
    card.showExplanation(qn.x, { correct: ok });
    over.classList.add('is-explained');      // en pantallas bajas se pliegan las respuestas que ya no hacen falta
    await new Promise((res) => { const b = button(final && ok ? '¡A celebrarlo!' : 'Volver al mapa', res, 'btn--primary btn--lg'); next.replaceChildren(b); b.focus({ preventScroll: true }); col.scrollTo?.({ top: 0 }); });
    over.classList.add('is-out');
    board.pause(false);
    await wait(calm() ? 0 : 280);
    over.remove(); release();
    if (ok) board.burst(p.cell, [p.color, '#FFE066', '#FFFFFF']);
    return ok;
  }

  // ───── la Gran Estrella ─────
  async function finalQuestion() {
    const i = st.turn, p = players[i];
    st.phase = 'pregunta'; turn.dataset.phase = st.phase; setSlot(st.dice ? dieChip(st.dice) : null);
    say('¡La Gran Estrella!'); hint('¡La pregunta final! Respira hondo.', 'surprised'); play('levelUp');
    await Promise.all([board.starArrive(i), boardBanner(stage, { text: '¡La Gran Estrella!', icon: cellIconEl('star', { size: null }), color: '#FFD23F', ms: 1500, top: true })]);
    const ok = await ask(packs[Math.floor(Math.random() * packs.length)], { from: spec.cells[STAR_ID], final: true });
    if (!ok) { say('¡Casi! Lo intenta en su próximo turno.'); hint('No pasa nada: la Gran Estrella te espera.', 'sad-soft'); await wait(900); return endTurn(); }
    return win(i);
  }
  async function win(i) {
    const p = players[i];
    st.phase = 'fin'; turn.dataset.phase = st.phase; setSlot(null); setActs(hereTile()); board.clearLit(); refreshPasses();
    say(`¡${p.name} ha ganado El Gran Viaje!`); hint('¡Campeón de la galaxia!', 'celebrate'); play('win');
    await board.starArrive(i);
    victoryCeremony(app, { winner: p, players, packs, onAgain: () => location.assign(location.pathname + (nPlanets !== 6 || nPlayers !== 4 ? `?planetas=${nPlanets}&jugadores=${nPlayers}` : '')), onExit: null });
  }

  // ───── trucos de prueba ─────
  if (!clean) {
    const dev = (label, fn) => h('button', { class: 'tb-dev__btn', type: 'button', onclick: fn, text: label });
    const free = () => !st.busy && (st.phase === 'tirar' || st.phase === 'elige');
    const jump = (cell) => { if (!free()) return; me().cell = cell; board.place({ instant: true }); st.dice = null; startTurn(); };
    side.append(h('details', { class: 'tb-dev' }, [
      h('summary', { class: 'tb-dev__t', text: 'Trucos de prueba' }),
      h('div', { class: 'tb-dev__row' }, [
        dev('Sacar un 6', () => { if (st.phase === 'tirar') roll(6); }),
        dev('Ir a una estación', () => { const s = spec.stations.find((x) => !me().emblems.includes(x.pack.id)) ?? spec.stations[0]; jump(spec.cells[s.id].next[0]); if (st.phase === 'tirar') roll(1); }),
        dev('Ir a un remolino', () => { const w = spec.cells.find((c) => c.kind === 'worm'); jump(w.next[0]); roll(1); }),
        dev('Ir a un cometa', () => { const w = spec.cells.find((c) => c.kind === 'comet'); jump(w.next[1]); roll(1); }),
        dev('Ir a Lumi', () => { const w = spec.cells.find((c) => c.kind === 'lumi'); jump(w.next[0]); roll(1); }),
        dev('Dar todos los emblemas', () => { if (!free()) return; me().emblems = packs.map((x) => x.id); jump(GATE_TOP); }),
        dev('Empezar de nuevo', () => location.assign(location.pathname)),
      ]),
    ]));
  }

  buildBoard(); buildPasses(); syncPassBox(); startTurn(); syncLegend();
  mqPhone.addEventListener('change', () => {
    syncPassBox();
    if (isVertical() !== spec.vertical && !st.busy) { buildBoard(); if (st.phase === 'elige') { paintTurn(); board.setDice(st.dice); showOptions(); } else startTurn(); }
  }, on);
  mqLow.addEventListener('change', () => { if (!spec.vertical && cam) { cam.set(mqLow.matches); frame(); } }, on);
  addEventListener('resize', () => { cam?.refresh(); if (cam?.on) frame(); syncLegend(); }, on);

  /** Desmonta la demo: oyentes de la ventana, cámara, tablero (con sus animaciones y temporizadores) y hoja de símbolos. */
  const unmount = () => {
    if (!alive) return;
    alive = false; st.phase = 'fin';
    life.abort(); cam?.destroy(); board?.destroy(); lumi.destroy?.();
    document.querySelectorAll('.tb-fly-emblem').forEach((e) => e.remove());
    host.replaceChildren(); releaseSheet();
  };

  // ───── escenas sueltas (capturas y pruebas automáticas) ─────
  const stationAhead = () => spec.stations.find((x) => !me().emblems.includes(x.pack.id)) ?? spec.stations[0];
  const scene = async () => {
    if (demo === 'dado') { await wait(600); await roll(+q.get('tira') || 4); }
    if (demo === 'mover') { await wait(600); await roll(4); await wait(900); await choose(st.options[0].id); }
    if (demo === 'pregunta' || demo === 'intro') { await wait(400); me().cell = 25; board.place({ instant: true }); st.phase = 'pregunta'; setSlot(null); say('¡Todos contestan a la vez!'); await ask(spec.cells[25].pack, { from: spec.cells[25] }); endTurn(); }
    if (demo === 'emblema') { const s = stationAhead(); me().cell = s.id; board.place({ instant: true }); paintTurn(); setSlot(null); setActs(hereTile()); await wait(400); await winEmblem(st.turn, s.pack); endTurn(); }
    const one = async (from, to) => { me().cell = from; board.place({ instant: true }); startTurn(); await wait(500); st.phase = 'elige'; st.dice = 1; st.pickAt = 0; st.options = reachable(spec, from, 1); board.setDice(1); setSlot(dieChip(1)); await choose(to); };
    if (demo === 'atajo') await one(23, 22);
    if (demo === 'cometa') await one(3, 2);
    if (demo === 'lumi') await one(29, 30);
    if (demo === 'puerta') { me().emblems = packs.map((x) => x.id); me().cell = GATE_TOP; board.place({ instant: true }); startTurn(); await wait(500); await roll(+q.get('tira') || 3); }
    if (demo === 'victoria') { me().emblems = packs.map((x) => x.id); me().cell = STAR_ID; board.place({ instant: true }); paintTurn(); setSlot(null); await wait(300); await win(st.turn); }
  };
  if (demo) scene().catch((err) => console.error(err));
  return unmount;
}

if (typeof document !== 'undefined') {
  const host = document.getElementById('tablero');
  // la función que desmonta la demo queda a mano para las pruebas (y para quien la monte dentro de otra página)
  if (host) mountDemo(host).then((unmount) => { globalThis.__tableroDesmontar = unmount; }).catch((err) => { console.error(err); host.textContent = 'No se pudo dibujar el tablero.'; });
}
