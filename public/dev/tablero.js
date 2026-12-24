// TriviGalaxia · «El Gran Viaje» · DEMO JUGABLE del tablero (public/dev/tablero.html), sin servidor.
// Una persona lleva a todos los jugadores por turnos: tira el dado, elige casilla, contesta una pregunta de ejemplo del
// planeta, gana emblemas en las estaciones (a las que se llega con el número justo; si falla, en su siguiente turno
// puede volver a intentarlo), usa cometas, remolinos y casillas de Lumi, y llega a la Gran Estrella.
// Aquí vive solo el «pegamento» de la partida de prueba; todo el arte y los movimientos están en /js/art/tablero.js.
// mountDemo() devuelve la función que lo desmonta todo (oyentes, cámara, tablero y hoja de símbolos): la vista real
// tendrá que hacer lo mismo al salir.
//
// Antes del tablero va la ELECCIÓN DE MAPA (sorteo, votación o un mapa concreto): su pegamento de prueba, con los votos
// simulados, está en /dev/tablero-eleccion.js, y las piezas de verdad, en /js/art/tablero/eleccion.js.
//
//   (sin parámetros)    el flujo entero: «¿En qué mapa jugáis?» → sorteo o votación → «¡Viajáis por…!» → la partida
//   ?eleccion=crear|sorteo|voto|fijo   directo a esa manera de elegir (crear: el flujo entero) · ?clase=1 la votación en la
//                       pizarra de una clase · ?clase=alumno · ?alumnos=31 · ?segundos=15 · ?empate=1|todos|nadie · ?gana=solar
//                       · ?parar=recuento|empate|luz|elegido|presentacion (más detalle en /dev/tablero-eleccion.js)
//   ?mapa=estelar|solar|juguete   salta la elección y va directo a ese mapa; los mapas, uno al lado de otro: /dev/tablero-mapas.html
//                       (las direcciones de antes, con ?demo=, ?estado= o ?limpio=1 y sin ?eleccion=, siguen yendo directas al mapa estelar)
//   ?planetas=3|4|6     ?jugadores=2..6     ?estado=inicio|mitad|final (cómo empieza la partida)
//   ?ids=mates,lengua,animales   juega con esos planetas del manifiesto (3, 4 o 6 ids)
//   ?demo=dado|mover|pregunta|emblema|parada|reintento|atajo|cometa|lumi|puerta|victoria     escenas sueltas (para capturas)
//   ?rapida=1           partida rápida: se puede parar en una estación que falta y queda de paso (la opción de la sala)
//                       parada (con ?rapida=1): una tirada que pasa por una estación que falta · reintento: el turno que empieza donde se falló
//   ?nombres=Ana,Maximiliano…  cambia los nombres · ?tira=5 fija la tirada de ?demo=dado
//   ?limpio=1 quita los trucos de prueba · ?pausa=1 deja quieta la escena de ?demo · ?contraste=1 · ?calma=1 · ?grande=1
//   ?semilla=7 fija el azar de la demo (dado y preguntas), para capturas y pruebas repetibles; sin ella, azar de verdad
import {
  loadMap, isMap, DEFAULT_MAP, boardLayout, boardSpec, boardEl, reachable, luckyNumbers, turnStart, landing, hasAllEmblems, twinHints, optionStats, sampleSpots, cellName, shortName, dataOf, mapWords, cellIconEl, diceEl, passportEl, shapeEl, avatarUse, tripPacks, releaseSheet, modalLayer,
  PLAYER_STYLES, WORM_COLORS, WORM_NAMES,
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
// `mid`: cómo va cada uno a media partida (los emblemas, por orden del planeta en la partida: 0 = el primero); la casilla
// en la que está cada uno la da el mapa (sampleSpots(spec).mid)
const DEMO_PLAYERS = [
  { name: 'Vega', avatar: 'zip', grade: '4.º', mid: { emblems: [1, 4], points: 340 } },
  { name: 'Leo', avatar: 'dino', grade: '3.º', mid: { emblems: [3], points: 210 } },
  { name: 'Nora', avatar: 'astro', grade: '5.º', mid: { emblems: [0, 2, 5], points: 505 } },
  { name: 'Hugo', avatar: 'mago', grade: '4.º', mid: { emblems: [2], points: 220 } },
  { name: 'Irene', avatar: 'rayo', grade: '6.º', mid: { emblems: [0, 1], points: 390 } },
  { name: 'Sami', avatar: 'pompa', grade: '2.º', mid: { emblems: [], points: 90 } },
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
  // la preferencia del sistema cuenta igual que el ajuste del juego: así también se están quietas las piezas que solo miran la clase
  if (q.get('calma') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.add('reduce-motion');
  if (q.get('grande') === '1') document.documentElement.classList.add('large-text');
  // el azar de la demo (sorteo de mapa, dado y preguntas): el de siempre o, con ?semilla=, uno repetible
  let seed = q.has('semilla') ? (+q.get('semilla') || 1) >>> 0 : null;
  const rnd = () => { if (seed == null) return Math.random(); seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const nPlayers = Math.min(6, Math.max(2, +q.get('jugadores') || 4));
  const names = q.get('nombres')?.split(',') ?? [];
  const roster = DEMO_PLAYERS.slice(0, nPlayers).map((p, i) => ({ name: names[i] ?? p.name, avatar: p.avatar, grade: p.grade, ...PLAYER_STYLES[i] }));
  const loading = loadData([3, 4, 6].includes(+q.get('planetas')) ? +q.get('planetas') : 6, q.get('ids')?.split(','));
  // ───── el mapa: con ?mapa= (o con una dirección de escena de las de antes) se va directo; si no, se elige: sorteo, votación o a dedo ─────
  const direct = q.has('mapa') || (!q.has('eleccion') && (q.has('demo') || q.has('estado') || q.get('limpio') === '1'));
  let mapa = isMap(q.get('mapa')) ? q.get('mapa') : DEFAULT_MAP, modo = null;
  if (!direct) {
    const { elegirMapa } = await import('/dev/tablero-eleccion.js');
    ({ mapa, modo } = await elegirMapa(host, { q, players: roster, rnd, clean: q.get('limpio') === '1', emblems: (await loading).packs.length }));
  }
  await loadMap(mapa);                                  // el módulo del mapa y su hoja de estilos (el estelar ya viene cargado)
  const data = await loading;
  const packs = tripPacks(data.packs), bank = data.bank;     // con sus colores asegurados y su silueta de sello repartida
  const estado = q.get('estado') ?? (q.get('demo') ? 'mitad' : 'inicio'), demo = q.get('demo'), hold = q.get('pausa') === '1', clean = q.get('limpio') === '1', rapida = q.get('rapida') === '1';
  // lo que no depende de la disposición (apaisado o de pie): la salida, la Gran Estrella, las puertas y las casillas de muestra
  const plan = boardSpec(boardLayout({ mapa, planets: packs.length }), packs), START = plan.start, STAR = plan.star, GATE = plan.gates[0], spots = sampleSpots(plan);
  const words = mapWords(plan), oneGate = plan.gates.length === 1;       // cómo llama este mapa a su tramo final y cuántas puertas tiene
  const icon = (kind, o) => cellIconEl(kind, { ...o, mapa });      // los iconos de casilla, con el aspecto del mapa
  const players = roster.map((r, i) => [r, DEMO_PLAYERS[i]]).map(([r, p], i) => ({
    ...r,
    cell: estado === 'inicio' ? START : spots.mid[i], points: estado === 'inicio' ? 0 : p.mid.points,
    emblems: estado === 'inicio' ? [] : estado === 'final' && i === 0 ? packs.map((x) => x.id) : p.mid.emblems.filter((n) => n < packs.length).map((n) => packs[n].id),
  }));
  if (estado === 'final') players[0].cell = GATE;
  const st = { turn: 0, phase: 'tirar', dice: null, options: [], busy: false, pickAt: 0 };
  const mqPhone = matchMedia('(max-width: 640px)'), mqLow = matchMedia('(min-width: 641px) and (max-height: 520px)');   // móvil de pie · móvil apaisado
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion');
  const life = new AbortController(), on = { signal: life.signal };      // todo lo que se cuelga de la ventana se suelta al desmontar
  let spec, board, cam, passes = [], alive = true;
  const me = () => players[st.turn];
  const hasAll = (p) => hasAllEmblems(plan, p.emblems);

  // ───── armazón de la pantalla ─────
  const map = h('div', { class: 'tb__map' }), edges = h('div', { class: 'tb-edges' });
  const stage = h('div', { class: 'tb__stage' }, [map, edges]);
  const zoomBtn = h('button', { class: 'tb-tool tb-tool--zoom', type: 'button', 'aria-label': 'Acercar el mapa', 'aria-pressed': 'false', onclick: () => { cam?.toggle(); cam?.follow(me().cell); } }, [h('span', { class: 'tb-tool__ico tb-tool__ico--zoom', 'aria-hidden': 'true' }), h('span', { class: 'tb-tool__txt', text: 'Acercar' })]);
  const meBtn = h('button', { class: 'tb-tool tb-tool--me', type: 'button', 'aria-label': 'Volver a la ficha que juega', title: 'Mi ficha', onclick: () => { frame(); } }, [h('span', { class: 'tb-tool__av', 'aria-hidden': 'true' })]);
  const helpBtn = h('button', { class: 'tb-tool tb-tool--help', type: 'button', 'aria-label': '¿Qué es cada casilla?', onclick: () => openHelp() }, [h('span', { class: 'tb-tool__ico', 'aria-hidden': 'true', text: '?' }), h('span', { class: 'tb-tool__txt', text: 'Ayuda' })]);
  const head = h('header', { class: 'tb-head' }, [
    h('span', { class: 'tb-head__ico', 'aria-hidden': 'true' }, [icon('star', { size: null })]),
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
  /** Lo que se explica: las casillas de siempre y lo propio del mapa (su `legend`: el cruce giratorio, el puente de luz…). */
  const legendItems = (own = true) => [
    ['planet', { pack: packs[2 % packs.length] }, 'Casilla', 'pregunta de ese planeta'],
    ['station', { pack: packs[0] }, 'Estación', rapida ? 'si te falta su emblema, puedes parar al pasar' : 'clava el número y juégate su emblema'],
    ['comet', {}, 'Cometa', 'tiras otra vez'],
    ['worm', { pair: 'a' }, 'Remolino', 'atajo hasta su pareja'],
    ['lumi', {}, 'Lumi', 'eliges tú el planeta'],
    ...(own ? dataOf(mapa).legend ?? [] : []).map((x) => [x.kind, {}, x.title, x.text]),
    ['gate', { n: packs.length }, 'Puerta dorada', 'se abre con todos los emblemas'],
    ['star', {}, 'Gran Estrella', 'la pregunta final'],
  ];
  const legendEl = (cls, skip = [], own = true) => h('ul', { class: `tb-legend ${cls}`, role: 'list', 'aria-label': 'Leyenda del mapa' }, legendItems(own).filter(([k]) => !skip.includes(k)).map(([kind, o, a, b]) => h('li', { class: 'tb-legend__it' }, [icon(kind, o), h('span', null, [h('b', { text: a }), h('span', { text: b })])])));
  const side = h('aside', { class: 'tb__side' }, [head, turn, passBox, tip]);
  // la leyenda fija solo se dibuja donde cabe (tableta de pie y pantallas con hueco de sobra); en las demás está en el botón de ayuda
  const mqTablet = matchMedia('(min-width: 641px) and (max-width: 1000px) and (min-height: 700px)');
  function syncLegend() {
    side.querySelector('.tb-legend--side')?.remove();
    if (mqPhone.matches) return;
    if (mqTablet.matches) {      // en la tableta se prueba: si con ella algo se sale de su sitio (texto grande, muchos pasaportes), se quita
      tip.after(legendEl('tb-legend--side', ['gate'], false));
      const box = side.getBoundingClientRect();
      if ([...side.children].some((e) => { const b = e.getBoundingClientRect(); return b.height && (b.top < box.top - 1 || b.bottom > box.bottom + 1); }) || passBox.lastElementChild?.getBoundingClientRect().bottom > side.querySelector('.tb-legend--side').getBoundingClientRect().top) side.querySelector('.tb-legend--side').remove();
      return;
    }
    const em = parseFloat(getComputedStyle(side).fontSize), room = tip.clientHeight / em;
    if (room >= (nPlayers > 4 ? 99 : 12.6)) tip.after(legendEl('tb-legend--side', ['gate'], false));
  }
  const app = h('div', { class: `tb${clean ? ' tb--limpio' : ''}${nPlayers > 4 ? ' tb--many' : ''}${optionStats(plan).max > 2 ? ' tb--cruces' : ''}`, 'data-mapa': mapa }, [stage, side]);
  host.replaceChildren(app);

  /** Capa con caja (ayuda, pasaportes): modal de verdad, se cierra con su botón, con Escape o tocando fuera. */
  function sheet(cls, label, kids, closeLabel) {
    let release = () => {};
    const close = () => { over.remove(); release(); };
    const ok = button(closeLabel, close);
    const over = h('div', { class: cls, role: 'dialog', 'aria-label': label, onclick: (ev) => { if (ev.target === over) close(); } }, [h('div', { class: `${cls}__box` }, [...kids, h('div', { class: 'tb-foot' }, [ok])])]);
    over.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') close(); });
    app.appendChild(over);
    release = modalLayer(app, over, { focus: ok });
  }
  const openHelp = () => sheet('tb-help', '¿Qué es cada casilla?', [
    h('h2', { class: 'tb-help__t', text: '¿Qué es cada casilla?' }),
    legendEl('tb-legend--big'),
    h('p', { class: 'tb-help__p', text: `Tira el dado y elige una de las casillas iluminadas. Reúne un emblema de cada planeta, cruza ${oneGate ? 'la' : 'una'} puerta dorada y acierta la pregunta final en la Gran Estrella.` }),
    h('p', { class: 'tb-help__p' }, [h('b', { text: rapida ? 'Si pasas por una estación que te falta, puedes parar' : 'A una estación se llega con el número justo' }), `${rapida ? ' y jugarte su emblema' : ': si la clavas, te juegas su emblema'}. Si fallas, no pierdes nada: en tu próximo turno puedes volver a intentarlo o tirar el dado.`]),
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
    spec = boardSpec(boardLayout({ mapa, vertical: isVertical(), planets: packs.length }), packs);
    board = boardEl(spec);
    map.replaceChildren(board);
    app.classList.toggle('tb--v', spec.vertical);
    board.setTokens(players).setTurn(st.turn);
    board.onRoll = () => roll();
    // el zum se calcula solo para que una casilla mida al menos 46 px en cualquier móvil
    // (en el ordenador y la tableta el botón «Acercar» sale con «texto grande»: el mapa entero ya se lee, pero hay quien lo necesita mayor)
    cam = boardCamera(stage, board, { zoom: 1.6, minCell: 46, onChange: (zoomed) => { zoomBtn.setAttribute('aria-pressed', String(zoomed)); zoomBtn.setAttribute('aria-label', zoomed ? 'Ver todo el mapa' : 'Acercar el mapa'); zoomBtn.querySelector('.tb-tool__txt').textContent = zoomed ? 'Ver todo' : 'Acercar'; }, onMove: () => syncMe() });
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
  /** Solo para lectores de pantalla: a quién le toca (el nombre está a la vista, pero nadie lo anunciaba). */
  const live = h('p', { class: 'tb-sr', role: 'status' });
  app.append(live);
  function announce(msg) { live.textContent = msg; }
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
  const iconOf = (c) => icon(c.kind, { pack: c.pack, pair: c.pair, size: null });
  const nameOf = (c) => (c.kind === 'station' || c.kind === 'planet' ? shortName(c.pack) : c.kind === 'worm' ? WORM_NAMES[c.pair].replace(/ de(l| la) /, ' ') : c.kind === 'lumi' ? 'Lumi' : cellName(c));
  const hereTile = (label = 'Está en') => { const c = spec.cells[me().cell]; return nowTile(c.id === START && !me().points && !me().emblems.length ? 'Sale de' : label, c.id === START && c.kind === 'planet' ? `Salida · ${nameOf(c)}` : `${c.kind === 'station' ? 'Estación ' : ''}${nameOf(c)}`, iconOf(c)); };
  function paintTurn() {
    const p = me();
    turnWho.replaceChildren(h('span', { text: 'Le toca a' }), h('b', { text: p.name }));
    turnWho.classList.toggle('is-long', String(p.name).length > 9);
    turn.style.setProperty('--pc', p.color);
    turnAvatar.replaceChildren(avatarUse(p.avatar), shapeEl(p, { size: null }));
    meBtn.firstChild.replaceChildren(avatarUse(p.avatar)); meBtn.style.setProperty('--pc', p.color);
    turn.dataset.phase = st.phase;
    refreshPasses();
    board.setTurn(st.turn).setGates(hasAll(p)).setOwned(p.emblems);
    const here = spec.cells[p.cell];
    board.setLiveStation(here.kind === 'station' ? here.pack.id : null);
  }
  function startTurn() {
    const p = me(), start = turnStart(spec, p.cell, p);      // qué puede hacer: lo dicen las reglas comunes
    st.options = []; board.clearLit();
    if (start.final) {      // ya está en la Gran Estrella: va directo a por la pregunta final
      st.phase = 'final'; paintTurn(); board.setDice(st.dice ?? 1);
      say('¡A por la pregunta final!'); announce(`Le toca a ${p.name}. ¡A por la pregunta final!`);
      setSlot(button('Pregunta final', () => finalQuestion(), 'btn--primary tb-turn__btn'));
      setActs(hereTile());
      hint(`¡Ánimo, ${p.name}! Si aciertas, ganas el Gran Viaje.`, 'cheer');
    } else if (start.retry) {      // falló aquí en su turno anterior: otra pregunta de este planeta o tirar el dado (la fase sigue siendo «tirar»)
      const c = spec.cells[p.cell], name = shortName(start.retry);
      st.phase = 'tirar'; paintTurn(); board.setDice(null);
      say(`Sigues en la estación ${name}.`);
      announce(`Le toca a ${p.name}. Sigue en la estación ${name}: puede volver a intentarlo o tirar el dado.`);
      setSlot(h('span', { class: 'tb-turn__here', 'aria-hidden': 'true' }, [iconOf(c)]));
      const box = h('div', { class: 'tb-dests tb-choices is-locked' }, [
        choiceButton({ cls: 'is-emblem', ico: icon('station', { pack: c.pack, size: null }), sub: emblemTag('¡Emblema! Otra pregunta'), label: 'Volver a intentarlo', aria: `Volver a intentarlo: otra pregunta de ${name}, para ganar su emblema`, go: () => retry() }),
        choiceButton({ cls: 'is-roll', ico: diceEl({ size: null, value: 5 }), sub: h('small', { text: 'Sigues el viaje' }), label: 'Tirar el dado', aria: 'Tirar el dado y seguir el viaje', go: () => roll() }),
      ]);
      setTimeout(() => box.classList.remove('is-locked'), 550);      // como los destinos: un toque de más en el botón anterior no elige sin querer
      setActs(box);
      hint(`¡Otra oportunidad, ${p.name}! Vuelve a intentarlo o sigue el viaje.`, 'cheer');
    } else {
      st.phase = 'tirar'; paintTurn(); board.setDice(null);
      const wish = hasAll(p) ? '' : wishText(p);      // «Con un 4, ¡Cronos!»: qué número le hace falta, antes de tirar
      say(hasAll(p) ? (oneGate ? '¡Puerta dorada abierta!' : '¡Puertas doradas abiertas!') : wish || 'Pulsa para tirar.');
      announce(`Le toca a ${p.name}. ${wish ? `${wish} ` : ''}Pulsa para tirar.`);
      setSlot(button('Tirar el dado', () => roll(), 'btn--primary tb-turn__btn'));
      setActs(hereTile());
      hint(hasAll(p) ? `${p.name}, cruza ${oneGate ? 'la' : 'una'} puerta dorada y sube a la Gran Estrella.` : wish ? `¡Suerte, ${p.name}! ${wish}` : `¡Suerte, ${p.name}! Tira el dado.`, wish ? 'cheer' : 'wave');
    }
    follow(p.cell); syncMe();
  }
  /** Los números que clavan una estación que le falta, los dos más cercanos: «Con un 2, Vital. Con un 5, Cronos.» */
  const wishText = (p) => {
    const [a, b] = luckyNumbers(spec, p.cell, p.emblems), nm = (x) => shortName(x.pack);
    if (!b) return a ? `Con un ${a.n}, ¡${nm(a)}!` : '';
    return a.n === b.n ? `¡Con un ${a.n}, ${nm(a)} ${/^h?[oó]/i.test(nm(b)) ? 'u' : 'o'} ${nm(b)}!` : `Con un ${a.n}, ${nm(a)}. Con un ${b.n}, ${nm(b)}.`;
  };
  /** El nombre corto que cabe en un botón: del remolino, solo su marca (el largo va en la etiqueta para lectores de pantalla). */
  const shortOf = (c) => (c.star ? 'Gran Estrella' : c.kind === 'worm' ? { a: 'Rayo', b: 'Corazón', c: 'Luna' }[c.pair] : nameOf(c));
  const upper = (t) => t[0].toUpperCase() + t.slice(1);
  /** «★ ¡Emblema!»: la señal de que ahí se juega un emblema (la misma del mapa; se lee, no depende del color). */
  const emblemTag = (text = '¡Emblema!') => h('small', { class: 'tb-dest__flag', text });
  /** Los dos botones de «volver a intentarlo»: con la forma de los destinos, a todo lo ancho. */
  const choiceButton = ({ cls, ico, sub, label, aria, go }) => h('button', { type: 'button', class: `tb-dest tb-choice ${cls}`, 'aria-label': aria, onclick: go }, [
    h('span', { class: 'tb-dest__ico', 'aria-hidden': 'true' }, [ico]),
    h('span', { class: 'tb-dest__txt' }, [h('b', { text: label }), sub]),
  ]);
  function destButton(o, i, all, twins) {
    const c = spec.cells[o.id], owned = c.kind === 'station' && !o.emblem, name = shortOf(c), hintTxt = twins[o.id];
    const kind = owned ? 'Ya la tienes' : c.arm != null ? words.arm : { station: 'Estación', planet: 'Casilla', comet: all.length > 2 ? 'Otra tirada' : 'Tiras otra vez', worm: 'Remolino', lumi: 'Tú eliges', star: 'Final' }[c.kind];
    // dos destinos con el mismo rótulo: cada uno dice hacia dónde va («Hacia Cronos», «Por el puente», «A la izquierda»)
    const sub = hintTxt ? upper(hintTxt) : kind;
    const letter = 'ABCDEF'[i], many = all.length > 1;
    const b = h('button', { type: 'button', class: `tb-dest tb-dest--${c.kind}${hintTxt ? ' is-twin' : ''}${o.emblem ? ' is-emblem' : ''}`, 'aria-label': `${many ? `Opción ${letter}: ` : ''}${kind}, ${c.kind === 'worm' ? cellName(c) : name}${hintTxt ? `, ${hintTxt}` : ''}${o.emblem ? `. ¡Emblema!${o.stop ? ' Te queda de paso y puedes parar' : ''}` : ''}`, onclick: () => choose(o.id) }, [
      many ? h('span', { class: 'tb-dest__key', 'aria-hidden': 'true', text: letter }) : null,
      h('span', { class: 'tb-dest__ico', 'aria-hidden': 'true' }, [iconOf(c)]),
      h('span', { class: 'tb-dest__txt' }, [o.emblem ? emblemTag() : h('small', { text: sub }), h('b', { text: name })]),
    ]);
    b.style.setProperty('animation-delay', `${i * 70}ms`);
    // el botón y su casilla del mapa se encienden a la vez; con el teclado, además, la cámara la enseña
    b.addEventListener('pointerenter', () => board.setHot(o.id)); b.addEventListener('pointerleave', () => board.setHot(null));
    b.addEventListener('focus', () => { board.setHot(o.id); if (cam?.on && b.matches(':focus-visible')) cam.fit([me().cell, o.id]); }); b.addEventListener('blur', () => board.setHot(null));
    return b;
  }
  function showOptions() {
    const p = me();
    st.options = reachable(spec, p.cell, st.dice, { emblems: p.emblems, stops: rapida });      // los destinos justos (en la partida rápida, también las estaciones que le faltan y quedan de paso)
    // las más interesantes primero: Gran Estrella, estaciones que faltan, tramo final, cometa, Lumi y preguntas; los remolinos, al final (no llevan pregunta)
    const rank = (o) => { const c = spec.cells[o.id]; return c.star ? 0 : o.emblem ? 1 : c.arm != null ? 2 : c.kind === 'comet' ? 3 : c.kind === 'lumi' ? 4 : c.kind === 'worm' ? 6 : 5; };
    st.options.sort((a, b) => rank(a) - rank(b) || (a.emblem ? a.path.length - b.path.length : 0));      // si hay varios emblemas, primero el más cercano
    const sts = st.options.filter((o) => o.emblem), nm = (o) => shortName(spec.cells[o.id].pack), stops = sts.filter((o) => o.stop);
    // en el móvil no sale Lumi: que se puede parar lo dice también la tarjeta
    say(`¡Un ${st.dice}! ${stops.length > 1 ? '¡Puedes parar antes!' : stops.length ? `Puedes parar en ${nm(stops[0])}.` : '¿A dónde vas?'}`);
    const twins = twinHints(spec, p.cell, st.options);
    // un niño impaciente sigue pulsando donde estaba «Tirar el dado»: los destinos tardan medio segundo en aceptar el toque
    const dests = h('div', { class: `tb-dests tb-dests--${Math.min(6, st.options.length)} is-locked` }, st.options.map((o, i, all) => destButton(o, i, all, twins)));
    st.pickAt = performance.now() + 550;
    setTimeout(() => dests.classList.remove('is-locked'), 550);
    setActs(dests);
    // después de los botones y del encuadre: ya se sabe qué trozo del mapa queda a la vista, y el cartel «¡Emblema!» cabe y se lee también en el móvil (13 px; 11 si no hay sitio)
    frame();
    const view = cam.view();
    board.setLit(p.cell, st.options, (id) => choose(id), { view, flag: 13.2 * (document.documentElement.classList.contains('large-text') ? 1.2 : 1) / (view.unit || 1) });
    syncMe();
    const star = st.options.some((o) => spec.cells[o.id].star);
    hint(star ? '¡La Gran Estrella está a tiro!' : sts.length > 2 ? `¡${sts.length === 3 ? 'Tres' : 'Muchos'} emblemas a tiro! Elige uno.` : sts.length > 1 ? `¡Dos emblemas a tiro! ¿${nm(sts[0])} ${/^h?[oó]/i.test(nm(sts[1])) ? 'u' : 'o'} ${nm(sts[1])}?` : sts[0]?.stop ? `Pasas por la estación ${nm(sts[0])}: ¡puedes parar!` : sts.length ? `¡Lo has clavado! Con un ${st.dice} llegas a la estación ${nm(sts[0])}.` : 'Elige una casilla iluminada: en el mapa o con los botones.', star || sts.length ? 'cheer' : 'point');
  }
  async function roll(forced) {
    if (st.busy || st.phase !== 'tirar') return;
    st.busy = true; if (turnActs.querySelector('.tb-choices')) setActs(hereTile()); setSlot(h('span', { class: 'tb-die tb-die--wait', 'aria-hidden': 'true', text: '?' })); say('El dado rueda…'); hint('¡Que salga un buen número!', 'surprised'); syncMe();
    // en el móvil, la ficha que juega no sale nunca del visor: si el dado del mapa cabe con ella, se encuadran los dos; si
    // no, la cámara se queda quieta y el número sale en grande encima del mapa
    let away = false;
    if (cam?.on) { const both = [me().cell, board.tray]; if (cam.fits(both)) cam.fit(both, { pad: 40 }); else away = true; }
    play('whoosh');
    st.dice = forced ?? 1 + Math.floor(rnd() * 6);
    const b = board;
    await b.roll(st.dice);
    if (!alive || b !== board) return;
    if (away) bigNumber(st.dice);
    play('pop');
    setSlot(dieChip(st.dice));
    st.phase = 'elige'; st.busy = false; turn.dataset.phase = st.phase;
    showOptions();
  }
  /** El número de la tirada, gigante sobre el mapa, cuando el dado queda fuera del visor (móvil). */
  function bigNumber(n) {
    const e = h('span', { class: 'tb-bignum', 'aria-hidden': 'true', text: String(n) });
    e.style.setProperty('--pc', me().color); stage.append(e);
    setTimeout(() => e.remove(), 950);
  }
  async function choose(target) {
    if (st.busy || st.phase !== 'elige' || performance.now() < st.pickAt) return;
    const opt = st.options.find((o) => o.id === target); if (!opt) return;
    st.busy = true; st.phase = 'moviendo'; turn.dataset.phase = st.phase; board.clearLit(); syncMe();
    const p = me(), dest = spec.cells[target];
    setActs(nowTile(opt.stop ? 'Va a parar en' : 'Viaja a', `${dest.kind === 'station' ? 'Estación ' : ''}${dest.star ? 'Gran Estrella' : nameOf(dest)}`, iconOf(dest)));
    say(`${opt.path.length} ${opt.path.length === 1 ? 'salto' : 'saltos'}…`); hint('¡Allá va! Casilla a casilla.', 'happy');
    if (cam?.on) {   // la cámara acompaña a la ficha paso a paso
      for (const id of opt.path) { if (!alive) return; cam.follow(id); play('key'); await board.move(st.turn, [id]); }
    } else { const tick = setInterval(() => play('key'), 340); await board.move(st.turn, opt.path); clearInterval(tick); }
    st.busy = false;
    if (!alive) return;
    p.cell = target;      // el tablero solo mueve la ficha en pantalla: la casilla de verdad la lleva la partida
    await land();
  }

  // ───── caer en una casilla ─────
  async function land() {
    const i = st.turn, p = players[i], c = spec.cells[p.cell], what = landing(spec, p.cell, p);      // qué toca: lo dicen las reglas comunes
    st.phase = 'pregunta'; turn.dataset.phase = st.phase;
    board.setLiveStation(c.kind === 'station' ? c.pack.id : null);
    if (what.ask === 'final') return finalQuestion();
    if (what.again) {
      say('¡Cometa! Tira otra vez.'); setActs(nowTile('Cometa', 'Tira otra vez', iconOf(c))); hint('¡Fiuuu! Los cometas dan otra tirada.', 'surprised'); play('powerup');
      await Promise.all([board.comet(i), boardBanner(stage, { text: '¡Cometa! Tiras otra vez', icon: icon('comet', { size: null }), color: '#7BE7F7', ms: 1500 })]);
      if (!alive) return;
      return startTurn();
    }
    if (what.jump != null) {
      say('¡Remolino! Sale por su pareja.'); setActs(nowTile('Remolino', 'Atajo', iconOf(c))); hint('¡Agárrate! Por el remolino se llega antes.', 'surprised'); play('hyperspace');
      const mate = what.jump;
      if (cam?.on) setTimeout(() => cam.follow(mate), 900);
      const still = hold && demo === 'atajo';      // para la captura: se queda quieto a medio viaje
      if (still) setTimeout(() => document.getAnimations().forEach((a) => { a.pause(); if (a.effect?.target?.classList?.contains('tb-tk')) a.currentTime = 360; }), 250);
      await Promise.all([board.warp(i), boardBanner(stage, { text: '¡Atajo por el remolino!', icon: icon('worm', { pair: c.pair, size: null }), color: WORM_COLORS[c.pair][0], ms: still ? 1e9 : 1900 })]);
      if (!alive) return;
      p.cell = mate;
      return endTurn();
    }
    if (what.ask === 'choose') {
      say('Elige el planeta de tu pregunta.'); setActs(nowTile('Casilla de Lumi', 'Eliges planeta', iconOf(c))); hint('¡Elige el planeta que mejor se te dé!', 'cheer'); play('select');
      const pack = await planetChooser(app, { packs, player: p });
      await ask(pack, { from: c, kick: 'Casilla de Lumi' });
      return endTurn();
    }
    if (c.kind === 'station') {
      if (what.emblem && !rapida) { play('powerup'); await boardBanner(stage, { text: '¡Justo! Te juegas el emblema', icon: iconOf(c), color: '#FFD166', ms: 1300 }); if (!alive) return; }
      await playStation(i, c, !what.emblem);
      return endTurn();
    }
    hint('Nadie espera: los demás también contestan en su pantalla.', 'think');
    await ask(c.pack, { from: c });
    endTurn();
  }
  /** La pregunta de una estación. Fallarla no quita nada: la ficha se queda ahí y en su siguiente turno puede volver a intentarlo (turnStart()). */
  async function playStation(i, c, owned, again = false) {
    say(owned ? 'Ya tiene su emblema: suma puntos.' : '¡Acierta y el emblema es tuyo!');
    hint(owned ? 'Ese emblema ya lo tienes. ¡A sumar puntos!' : '¡Te juegas un emblema! Piensa bien.', 'think');
    const ok = await ask(c.pack, { from: c, kick: owned ? 'Estación' : again ? '¡Otra oportunidad!' : 'Estación: ¡te juegas el emblema!', emblem: !owned });
    if (owned || !alive) return;
    if (ok) return winEmblem(i, c.pack);
    say('¡Casi! No pierdes nada.'); setActs(nowTile('Sigue en', `Estación ${shortName(c.pack)}`, iconOf(c))); hint('En tu próximo turno, ¡otra oportunidad!', 'happy');
    await wait(1000);
  }
  /** «Volver a intentarlo»: otra pregunta del mismo planeta, sin tirar. Vale una por turno: si falla, le toca al siguiente. */
  async function retry() {
    const i = st.turn, p = players[i], c = spec.cells[p.cell];
    if (st.busy || st.phase !== 'tirar' || !turnStart(spec, p.cell, p).retry) return;
    st.phase = 'pregunta'; turn.dataset.phase = st.phase; setSlot(null); board.setDice(1, { medal: false }); syncMe();
    await playStation(i, c, false, true);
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
    if (hasAll(p)) { board.setGates(true); await boardBanner(stage, { text: oneGate ? '¡La puerta dorada se abre!' : '¡Las puertas doradas se abren!', icon: icon('gate', { n: packs.length, size: null }), color: '#FFD23F', ms: 1700 }); }
    await wait(350);
  }

  // ───── la pregunta: sale sobre el tablero (que se queda montado y en pausa) y se vuelve al mapa ─────
  const used = new Set(); let last = null;
  function pickQuestion(pack) {
    const pool = (bank[pack.id] ?? []).filter((x) => !used.has(x.id)), src = pool.length ? pool : RESERVA.filter((x) => x !== last);      // nunca la misma dos veces: volver a intentarlo es con OTRA pregunta
    const larga = q.get('larga') === '1' && pool.length ? pool.reduce((a, b) => ((b.q + b.x + b.o.join('')).length > (a.q + a.x + a.o.join('')).length ? b : a)) : null;   // para probar que cabe la más larga
    const x = larga ?? src[Math.floor(rnd() * src.length)];
    if (x.id) used.add(x.id);
    last = x;
    return x;
  }
  // las teclas 1-4 las atiende la demo con UN oyente para toda la partida. Las rejillas van con { keys: false }: con sus
  // teclas integradas, cada una se quedaba apuntada para siempre en ui/trivia.js y retenía toda su pregunta en memoria
  let openGrid = null;
  addEventListener('keydown', (ev) => {
    const i = '1234'.indexOf(ev.key);
    if (!openGrid || ev.key.length !== 1 || i < 0 || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    ev.preventDefault(); openGrid.press(i);
  }, on);
  async function ask(pack, { from = null, kick = 'Casilla de planeta', emblem = false, final = false } = {}) {
    const p = me(), qn = pickQuestion(pack);
    setActs(nowTile(final ? 'Pregunta final' : 'Pregunta de', shortName(pack), icon(emblem ? 'station' : 'planet', { pack, size: null })));
    await questionIntro(stage, { pack, from: from ? board.pointOf(from.id) : null, kick, title: final ? 'La pregunta final' : null, sub: final ? `De ${shortName(pack)}. Si aciertas, ¡ganas el viaje!` : 'Todos contestan a la vez, cada uno la de su curso', ms: hold && demo === 'intro' ? 1e9 : 1500 });
    board.pause(true);
    say(final ? '¡Mucha suerte!' : '¡Todos contestan a la vez!'); hint(emblem ? '¡Te juegas un emblema! Piensa bien.' : 'Nadie espera: los demás contestan en su pantalla.', 'think');
    let done; const answered = new Promise((res) => { done = res; });
    const card = QuestionCard({ text: qn.q, category: pack.name, categoryIcon: planetEl(pack, { size: 30, animated: false }), difficulty: qn.d ?? 1 });
    const grid = AnswerGrid({ keys: false, onSelect: (k) => done(k) });
    grid.setOptions(qn.o);
    const who = h('div', { class: 'tb-q__who', role: emblem ? 'status' : null }, [
      h('span', { class: 'tb-q__planet' }, [planetEl(pack, { size: null, face: true, animated: false })]),
      h('div', { class: 'tb-q__txt' }, [h('small', { text: final ? 'Gran Estrella · pregunta final' : kick }), h('b', null, [h('span', { class: 'tb-q__av' }, [avatarEl(p.avatar, { size: null })]), `Contesta ${p.name}`])]),
      emblem || final ? h('span', { class: 'tb-q__prize' }, [final ? icon('star', { size: null }) : icon('station', { pack, size: null })]) : null,
    ]);
    const next = h('div', { class: 'tb-q__next' });
    const col = h('div', { class: 'tb-q__col' }, [who, card, grid, next]);
    const over = h('div', { class: 'tb-q', role: 'dialog', 'aria-label': `Pregunta de ${shortName(pack)} para ${p.name}` }, [h('div', { class: 'tb-q__veil' }), col]);
    over.style.setProperty('--c0', pack.colors[0]); over.style.setProperty('--pc', p.color);
    app.appendChild(over);
    openGrid = grid;
    if (hold && demo === 'pregunta') return new Promise(() => {});
    // capa modal: el mapa y los paneles quedan inertes y el foco entra en el enunciado
    const release = modalLayer(app, over, { focus: card.querySelector('.qcard__text') });
    const chosen = await answered, ok = chosen === qn.a;
    openGrid = null;
    await wait(calm() ? 0 : 450);
    grid.reveal({ correct: qn.a, chosen });
    if (ok) { p.points += 100; play('correct', { combo: 1 }); showVerdict(true, { points: 100, at: card }); lumi.setMood('cheer'); } else { play('wrong'); showVerdict(false, { at: card }); lumi.setMood('sad-soft'); }
    refreshPasses();
    await wait(calm() ? 100 : 600);
    card.showExplanation(qn.x, { correct: ok });
    if (emblem && !ok) {      // fallar en una estación no quita nada: lo dice el rótulo de arriba
      who.classList.add('is-calm');
      who.querySelector('.tb-q__txt').replaceChildren(h('small', { text: 'No pierdes nada' }), h('b', { text: '¡Tendrás otra oportunidad!' }));
    }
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
    await Promise.all([board.starArrive(i), boardBanner(stage, { text: '¡La Gran Estrella!', icon: icon('star', { size: null }), color: '#FFD23F', ms: 1500, top: true })]);
    const ok = await ask(packs[Math.floor(rnd() * packs.length)], { from: spec.cells[STAR], final: true });
    if (!ok) { say('¡Casi! Lo intenta en su próximo turno.'); hint('No pasa nada: la Gran Estrella te espera.', 'sad-soft'); await wait(900); return endTurn(); }
    return win(i);
  }
  /** Los parámetros de esta partida, sin los de una escena suelta (para volver a empezar). */
  const params = () => { const u = new URLSearchParams(location.search); for (const k of ['mapa', 'eleccion', 'demo', 'estado', 'pausa', 'tira', 'zoom', 'parar', 'empate', 'gana']) u.delete(k); return u; };
  /** Otra partida: la misma página, de vuelta a la ELECCIÓN DE MAPA (con la misma manera de elegir; si no la hubo, desde «¿En qué mapa jugáis?»). */
  const again = () => { const u = params(); u.set('eleccion', modo ?? 'crear'); if (q.has('semilla')) u.set('semilla', String((+q.get('semilla') || 1) + 1)); return `${location.pathname}?${u}`; };
  /** Empezar de nuevo en el mismo mapa (truco de prueba). */
  const restart = () => { const u = params(); u.set('mapa', mapa); return `${location.pathname}?${u}`; };
  async function win(i) {
    const p = players[i];
    st.phase = 'fin'; turn.dataset.phase = st.phase; setSlot(null); setActs(hereTile()); board.clearLit(); refreshPasses();
    say(`¡${p.name} ha ganado El Gran Viaje!`); hint('¡Campeón de la galaxia!', 'celebrate'); play('win');
    await board.starArrive(i);
    victoryCeremony(app, { winner: p, players, packs, onAgain: () => location.assign(again()), onExit: null });
  }

  /** Una tirada que pasa de largo por una estación que falta: se puede parar o seguir. */
  function stopScene() { if (!rapida || !spots.stop) return; const [from, n] = spots.stop; me().emblems = []; me().cell = from; board.place({ instant: true }); startTurn(); return roll(n); }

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
        !rapida ? null : dev('Pasar por una estación', () => { if (st.phase === 'tirar' && !st.busy) stopScene(); }),
        dev('Volver a intentar una estación', () => { const s = spec.stations.find((x) => !me().emblems.includes(x.pack.id)); if (s) jump(s.id); }),
        dev('Ir a un remolino', () => { const w = spec.cells.find((c) => c.kind === 'worm'); jump(w.next[0]); roll(1); }),
        dev('Ir a un cometa', () => { const w = spec.cells.find((c) => c.kind === 'comet'); jump(w.next[1]); roll(1); }),
        dev('Ir a Lumi', () => { const w = spec.cells.find((c) => c.kind === 'lumi'); jump(w.next[0]); roll(1); }),
        dev('Dar todos los emblemas', () => { if (!free()) return; me().emblems = packs.map((x) => x.id); jump(GATE); }),
        dev('Empezar de nuevo', () => location.assign(restart())),
        dev('Elegir otro mapa', () => location.assign(again())),
      ]),
    ]));
  }

  buildBoard(); buildPasses(); syncPassBox(); startTurn(); syncLegend();
  document.fonts?.ready?.then(() => { if (alive) syncLegend(); });
  if (modo) turnSlot.querySelector('button')?.focus({ preventScroll: true });      // se viene de elegir mapa: el foco sigue en la partida, no en ninguna parte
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
    if (demo === 'parada') { await wait(600); stopScene(); }
    if (demo === 'reintento') { me().cell = stationAhead().id; board.place({ instant: true }); startTurn(); }
    if (demo === 'pregunta' || demo === 'intro') { await wait(400); me().cell = spots.ask; board.place({ instant: true }); st.phase = 'pregunta'; setSlot(null); say('¡Todos contestan a la vez!'); await ask(spec.cells[spots.ask].pack, { from: spec.cells[spots.ask] }); endTurn(); }
    if (demo === 'emblema') { const s = stationAhead(); me().cell = s.id; board.place({ instant: true }); paintTurn(); setSlot(null); setActs(hereTile()); await wait(400); await winEmblem(st.turn, s.pack); endTurn(); }
    const one = async (from, to) => { me().cell = from; board.place({ instant: true }); startTurn(); await wait(500); st.phase = 'elige'; st.dice = 1; st.pickAt = 0; st.options = reachable(spec, from, 1, { emblems: me().emblems }); board.setDice(1); setSlot(dieChip(1)); await choose(to); };
    if (demo === 'atajo' && spots.worm) await one(...spots.worm);
    if (demo === 'cometa' && spots.comet) await one(...spots.comet);
    if (demo === 'lumi' && spots.lumi) await one(...spots.lumi);
    if (demo === 'puerta') { me().emblems = packs.map((x) => x.id); me().cell = GATE; board.place({ instant: true }); startTurn(); await wait(500); await roll(+q.get('tira') || 3); }
    if (demo === 'victoria') { me().emblems = packs.map((x) => x.id); me().cell = STAR; board.place({ instant: true }); paintTurn(); setSlot(null); await wait(300); await win(st.turn); }
  };
  if (demo) scene().catch((err) => console.error(err));
  return unmount;
}

if (typeof document !== 'undefined') {
  const host = document.getElementById('tablero');
  // la función que desmonta la demo queda a mano para las pruebas (y para quien la monte dentro de otra página)
  if (host) mountDemo(host).then((unmount) => { globalThis.__tableroDesmontar = unmount; }).catch((err) => { console.error(err); host.textContent = 'No se pudo dibujar el tablero.'; });
}
