// «El Gran Viaje» en línea · MUESTRA de la sala y la partida, con los mensajes de viaje-ejemplos.js y sin servidor.
//   (sin parámetros) el índice · ?ver=<ejemplo> una fase: espera, mapa-voto, turno, numero, destino, palanca, planeta, pregunta, solucion, ballena-segunda, fin…
//   ?ver=crear la pantalla de crear sala · ?ver=guion varios mensajes seguidos en el circuito, con sus animaciones · ?ver=pausa · ?ver=descansando
//   &tipo=escribir|numero|ordenar|ordenar5|unir|caminos|verdadero|larga|corta|nueva (con ver=pregunta o solucion) · &soy=p2 la ve otra persona (sin sus preguntas) · &animado=1 también anima el primero
//   &tipo=mapa&mapa=<las 12 cifras de public/maps/> tocar el mapa · &buena=<zona> y &tocada=<zona|nada> (con ver=solucion) · &texto=… el enunciado · &explica=… la explicación
//   &tipo=reloj|digital|pagar poner el reloj y pagar (docs/HACER.md) · &pon=265 o &pon=200,100 lo contestado (con ver=solucion) · &texto=… · &explica=…
//   &dibujo=<fichero de /img/q>,<ancho>,<alto> pone ese dibujo en la pregunta de &tipo · &dibujos=<fichero>,<fichero>,<fichero>,<fichero> los de &tipo=caminos (aquí no se nombra ninguno)
//   &donde=<casilla> quien juega está ahí y le toca tirar (para mirar los números que hacen falta) · &objeto=dados|empujon|carta · &rapida=1 · &sin=1 sin emblemas
//   &planetas=4 (con ver=crear) una cuenta con pocos planetas · &seis=1 la sala llena, &cuatro=1 cuatro · &todos=1 quien juega tiene todos los emblemas · &reloj=1 (con ver=fin) acaba por el reloj · &ganan=0|2|3… (con ver=fin) cuánta gente gana
//   &queda=12 lo que falta, en segundos (el minuto para decidir enseña su reloj en los últimos 15) · &deprisa=1 «Decidir deprisa» · &ronda=3 en qué ronda va
//   &guia=olmo|brasa|… quién acompaña a quien mira (docs/GUIAS.md) · &guias=1 cada persona con el suyo
// Ajustes para mirar: &letra=grande · &contraste=alto · &quieto=1. window.muestra: { br, enviar(mensaje), pantalla }.
import { h, mount } from '/js/core/dom.js';
import { sfx } from '/js/audio/sfx.js';
import { EXAMPLES } from '/dev/viaje-ejemplos.js';
import { LobbyScreen } from '/js/views/viaje-sala/espera.js';
import { MapScreen } from '/js/views/viaje-sala/mapa.js';
import { GameScreen } from '/js/views/viaje-sala/juego.js';
import { FinalScreen } from '/js/views/viaje-sala/final.js';
import { trainRound } from '/shared/tablero/mecanicas.js';
import { Settings, proposal } from '/js/views/viaje-sala/ajustes.js';
import { loadMaps } from '/js/art/tablero/eleccion.js';
import { setGuide } from '/js/art/guias/index.js';
import { loadLines } from '/js/art/guias/frases/index.js';

const q = new URLSearchParams(location.search), main = document.getElementById('via-dev'), raiz = document.documentElement;
raiz.classList.toggle('large-text', q.get('letra') === 'grande'); raiz.classList.toggle('high-contrast', q.get('contraste') === 'alto');
raiz.classList.toggle('reduce-motion', q.has('quieto') || matchMedia('(prefers-reduced-motion: reduce)').matches);

await setGuide(q.get('guia') ?? 'lumi'); await loadLines();

/** Los ejemplos llevan una hora fija: se corren a la de ahora. */
const BASE = 1_800_000_000_000;
export const now = (value) => { const off = Date.now() - BASE, walk = (x) => (typeof x === 'number' && Math.abs(x - BASE) < 1e8 ? x + off : Array.isArray(x) ? x.map(walk) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, walk(y)])) : x); return walk(value); };

const on = new Map(), emit = (t, ...a) => on.get(t)?.forEach((fn) => fn(...a)), log = [];
const br = {
  snapshot: null, updating: null, get room() { return br.snapshot?.room ?? null; }, get game() { return br.snapshot?.game ?? null; }, get you() { return br.snapshot?.you ?? null; }, session: null, invites: [],
  on(t, fn) { if (!on.has(t)) on.set(t, new Set()); on.get(t).add(fn); return () => on.get(t).delete(fn); },
  left: (ms) => Math.max(0, ms - Date.now()), toLocal: (ms) => ms, serverNow: () => Date.now(),
  act: async (accion, datos = {}) => { log.push([accion, datos]); if (accion === 'answer') { Object.assign(br.you.question, { taken: true, answer: datos.answer }); br.game.question.answered = [...br.game.question.answered, br.you.id]; emit('answered', {}); } document.dispatchEvent(new CustomEvent('jugada', { detail: { accion, datos } })); return {}; },
  guess: async (n) => { log.push(['guess', n]); br.you.guess = n; },
  emote: (kind, i) => emit('emote', { playerId: br.you.id, kind, i }),
};
for (const k of ['config', 'difficulty', 'start', 'vote', 'skip', 'again', 'kick', 'invite', 'leave']) br[k] = async (...a) => { log.push([k, ...a]); return br.snapshot; };
const nada = () => {}, ctx = {
  signal: new AbortController().signal, onCleanup: nada, session: { me: { username: 'Nora' }, authed: true, refresh: nada }, sfx, tts: { speakQuestion: (texto) => log.push(['voz', texto]), speakFormat: (x) => log.push(['voz', x.q]), cancel: nada }, music: { play: nada }, fx: { shake: nada },
  api: { get: async (ruta) => (ruta === '/friends' ? { friends: [] } : { packs: await planetas(), difficulty: 2, difficulties: [1, 2, 3], emblems: 4 }) }, navigate: nada, interval: (fn, ms) => setInterval(fn, ms), timeout: (fn, ms) => setTimeout(fn, ms), setTitle: nada,
};
const planetas = async () => (await (await fetch('/content/packs.manifest.json')).json()).packs.slice(0, Number(q.get('planetas') ?? 99));
const env = { ctx, code: 'KM7RT', br, go: nada, exit: () => log.push(['salir']) };

let pantalla = null, clase = null;
const PANTALLAS = { lobby: LobbyScreen, map: MapScreen, playing: GameScreen, paused: GameScreen, finished: FinalScreen };
/** Un mensaje nuevo, como si llegara del servidor. */
export function enviar(mensaje, { vivo = true } = {}) {
  const m = now(mensaje);
  if (q.has('soy')) { m.you.id = q.get('soy'); m.you.index = m.game?.players.findIndex((p) => p.id === m.you.id) ?? null; m.you.isHost = m.you.id === m.room.hostId; }
  br.snapshot = m;
  const Clase = PANTALLAS[m.room.phase];
  if (Clase === clase) pantalla.update(m); else { pantalla?.destroy(); clase = Clase; pantalla = Clase(env, { fresh: vivo }); mount(main, h('section.via-sala', h('div.via-sala__sitio', pantalla.el))); }
}
/** Pone un ejemplo como si acabara de pasar: con las animaciones ya contadas en su reloj. */
const conTiempo = (m, seq, ms) => { const c = structuredClone(m); c.game.seq = seq; if (c.game.endsAt) c.game.endsAt += ms; return c; };

/** &tipo=…: la misma fase con otro formato de pregunta. */
const TIPOS = {
  escribir: { ...EXAMPLES['mini-motor'].you.mini.own.question }, ordenar: { ...EXAMPLES['mini-fila'].you.mini.own.question },
  ordenar5: { ...EXAMPLES['mini-fila'].you.mini.own.question, id: 'x4', q: 'Escucha y ordena los instrumentos de la orquesta: del que suena más agudo al que suena más grave', items: ['El violín, el más pequeño', 'La viola', 'El violonchelo', 'El contrabajo, enorme', 'El flautín, con sonido de pájaro'].map((text) => ({ text, image: null })), sound: { src: '/dev/nada.mp3', kind: 'clip' } },
  unir: { id: 'x1', packId: 'fauna', d: 2, t: 'match', q: 'Une cada ave con lo que hace con su pico', options: null, image: null, optionImages: null, left: EXAMPLES['mini-estrellas'].you.mini.own.left, right: EXAMPLES['mini-estrellas'].you.mini.own.right, sound: null },
  verdadero: { id: 'x2', packId: 'fauna', d: 2, t: 'truefalse', q: '¿Los murciélagos son aves?', options: null, image: null, optionImages: null, sound: null },
  larga: { id: 'x3', packId: 'fauna', d: 3, t: 'multiple', q: '¿Qué nombre reciben los animales que comen plantas y también otros animales, como el oso pardo o el jabalí?', options: ['Omnívoros, porque comen de todo', 'Herbívoros, porque comen hierba', 'Carnívoros, porque comen carne', 'Insectívoros, porque comen insectos'], image: null, optionImages: null, sound: null },
};
TIPOS.numero = { ...TIPOS.larga, id: 'x5', packId: 'mapas', t: 'write', kind: 'number', unit: 'minutos', maxLength: 12, options: null, q: 'Cada parada son 2 minutos y cada cambio de línea, 3. ¿Cuántos minutos se tarda de Faro a Jardín Botánico?' };
TIPOS.caminos = { ...TIPOS.unir, id: 'x6', packId: 'mapas', q: 'La línea sale siempre del árbol. Une cada camino con sus dos rumbos.', left: [0, 1, 2, 3].map((i) => ({ text: `Camino ${i + 1}`, image: q.get('dibujos') ? { src: `/img/q/${q.get('dibujos').split(',')[i]}`, w: 640, h: 620, alt: '' } : null })), right: ['Norte y luego este', 'Este y luego sur', 'Sur y luego oeste', 'Oeste y luego norte'].map((text) => ({ text, image: null })) };
TIPOS.nueva = { ...TIPOS.larga, id: 'x8', t: 'del-futuro' };      // de un tipo que esta versión no conoce
TIPOS.corta = { ...TIPOS.larga, id: 'x7', packId: 'mapas', d: 1, q: 'Mira las islas en rosa fuerte. ¿Qué tiempo hace allí?', options: ['Hay niebla', 'Hay tormenta', 'Hace sol', 'Está nevando'] };
if (q.has('dibujo') && TIPOS[q.get('tipo')]) { const [f, w, alto] = q.get('dibujo').split(','); TIPOS[q.get('tipo')].image = { src: `/img/q/${f}`, w: Number(w), h: Number(alto), alt: 'El dibujo de la pregunta' }; }
const TOCADA = {}, RESPUESTAS = { numero: '16', caminos: [0, 1, 2, 3], corta: 1, escribir: 'denominador', ordenar: [2, 3, 0, 1], ordenar5: [4, 0, 1, 2, 3], unir: [0, 3, 1, 2], verdadero: false, larga: 0 };

if (q.get('tipo') === 'mapa') {
  const src = `/maps/${q.get('mapa')}.json`, { w, h: alto } = await (await fetch(src)).json(), tocada = q.get('tocada');
  TIPOS.mapa = { id: `m${q.get('mapa')}`, packId: 'mapas', d: 2, t: 'tap', q: q.get('texto') ?? 'Toca Aragón en el mapa de las comunidades autónomas', options: null, image: null, optionImages: null, sound: null, map: { src, w, h: alto, pin: null } };
  RESPUESTAS.mapa = Number(q.get('buena') ?? 8); TOCADA.mapa = tocada === 'nada' ? null : Number(tocada ?? RESPUESTAS.mapa);
}

// poner el reloj y pagar: la pregunta de dentro y, de ahí, lo que viaja y la solución, como en el servidor
const HACER = { reloj: { t: 'clock', d: 2, q: 'Pon el reloj a las cinco y veinte', a: ['5:20'] }, digital: { t: 'clock', d: 2, q: 'El tren sale a las 17:35. Ponlo en el reloj', face: 'digital24', step: 5, a: ['17:35'] }, pagar: { t: 'pay', d: 2, q: 'La merienda cuesta 3,40 €. Paga justo', a: 340, purse: '2x2e+2x1e+50c+3x20c+2x10c' } };
let hecho = null;
if (HACER[q.get('tipo')]) {
  const { handsVerdict, publicHands, solutionOf } = await import('/shared/hands.js'), tipo = q.get('tipo'), dentro = { ...HACER[tipo], ...(q.get('texto') && { q: q.get('texto') }), x: q.get('explica') ?? 'Una explicación de ejemplo.' }, texts = solutionOf(dentro);
  TIPOS[tipo] = { id: `h-${tipo}`, packId: 'mapas', d: 2, t: dentro.t, q: dentro.q, options: null, image: null, optionImages: null, sound: null, hands: publicHands(dentro) };
  const correct = texts.right ?? texts.way, puesto = q.get('pon')?.split(',').map(Number), answer = puesto ? (dentro.t === 'clock' ? puesto[0] : puesto) : dentro.t === 'clock' ? correct[0] : correct;
  hecho = { answer, correct: handsVerdict(texts, answer).right, solution: { correctAnswer: correct, explanation: dentro.x, texts } };
}

const E = EXAMPLES, ver = q.get('ver');
if (ver === 'crear') {
  const [options, maps] = await Promise.all([ctx.api.get('/board/options'), loadMaps()]);
  const s = Settings({ ctx, maps, options, config: proposal(options), onChange: () => {} });
  mount(main, h('section.via-crear', h('h1', 'El Gran Viaje'), s.el)); pantalla = s;
} else if (ver === 'guion') {
  const { animMs } = await import('/shared/tablero/online.js');
  let seq = 41;
  for (const [id, espera] of [['turno', 2500], ['numero', 2500], ['destino', 2500], ['palanca', 2500], ['pregunta', 5000], ['solucion', 4000], ['tren-y-turno', 3000]]) {
    const ms = animMs(E[id].game.events);
    enviar(conTiempo(E[id], seq++, ms)); document.title = id;
    await new Promise((res) => setTimeout(res, ms + espera));
  }
  document.title = 'fin';
} else if (ver === 'pausa') enviar({ ...E.pregunta, room: { ...E.pregunta.room, phase: 'paused', restart: { back: 2, expected: 3, resumesAt: BASE + 25_000 } } }, { vivo: false });
else if (ver === 'descansando') { const m = structuredClone(E.turno); m.game.players[0].away = true; m.game.turn = 1; enviar(m, { vivo: false }); } else if (ver && E[ver]) {
  const m = structuredClone(E[ver]), tipo = q.get('tipo');
  if (TIPOS[tipo]) { m.you.question.q = { ...m.you.question.q, sound: null, ...TIPOS[tipo] }; if (m.you.question.solution) Object.assign(m.you.question, { answer: tipo in TOCADA ? TOCADA[tipo] : RESPUESTAS[tipo], correct: !(tipo in TOCADA) || TOCADA[tipo] === RESPUESTAS[tipo], solution: { ...m.you.question.solution, correctAnswer: tipo in TOCADA ? [RESPUESTAS[tipo]] : RESPUESTAS[tipo], ...(tipo in TOCADA && { texts: { [TOCADA[tipo]]: 'Navarra', [RESPUESTAS[tipo]]: 'Aragón' }, ...(q.has('explica') && { explanation: q.get('explica') }) }) } }); }
  if (hecho && m.you.question.solution) Object.assign(m.you.question, { answer: hecho.answer, correct: hecho.correct, solution: { ...m.you.question.solution, ...hecho.solution } });
  if (q.has('donde')) { const p = m.game.players[m.game.turn]; p.cell = Number(q.get('donde')); m.game.now = { ...m.game.now, retry: null, brought: false }; if (q.has('sin')) p.emblems = []; }
  if (q.has('objeto')) m.game.players[m.game.turn].item = q.get('objeto');
  if (q.has('rapida')) m.game.quick = true;
  if (q.has('deprisa')) { m.room.config = { ...m.room.config, hurry: true }; if (m.game) { m.game.ms = 15_000; m.game.endsAt = BASE + 15_000; } }
  if (q.has('queda')) m.game.endsAt = BASE + q.get('queda') * 1000;
  if (q.has('ronda')) { m.game.trip = { ...m.game.trip, round: Number(q.get('ronda')) }; if (m.game.now?.sides && trainRound(m.game.trip.round) !== m.game.trip.round) m.game.now.sides = { izquierda: [], derecha: [] }; }
  if (q.has('seis')) m.room.clockAuto = true;
  if (q.has('todos')) m.game.players[m.game.turn].emblems = [...m.game.packs];
  if (q.has('reloj') && m.game?.final) m.game.final.reason = 'reloj';
  if (q.has('seis') || q.has('cuatro')) for (const [i, n] of ['Vega', 'Izan', 'Martina'].slice(0, q.has('seis') ? 3 : 1).entries()) {        // la sala llena, o cuatro
    const id = `p${m.room.players.length + 1}`; m.room.players.push({ ...m.room.players[1], id, name: n });
    m.game?.players.push({ ...structuredClone(m.game.players[1]), id, cell: 4 + i * 7 }); if (m.game?.final) m.game.final.mentions[id] = 'cometas';
  }
  if (q.has('guias')) m.room.players.forEach((p, i) => { p.guide = i ? ['olmo', 'tinta', 'suspiro', 'tuerca', 'cometa'][i - 1] : q.get('guia') ?? 'lumi'; });
  if (q.has('ganan') && m.game?.final) m.game.final.winners = m.game.players.slice(0, Number(q.get('ganan'))).map((x) => x.id);
  enviar(m, { vivo: q.has('animado') });
}
else mount(main, h('nav', { style: { padding: '2rem' } }, h('h1', 'El Gran Viaje · muestra'), h('ul', ['crear', 'guion', 'pausa', 'descansando', ...Object.keys(E).filter((k) => E[k].t === 'bd_room')].map((k) => h('li', h('a', { href: `?ver=${k}`, style: { color: 'inherit' } }, k))))));
window.muestra = { br, log, enviar, E, conTiempo, get pantalla() { return pantalla; } };
