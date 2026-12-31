// Clásicos · AJEDREZ · TORNEO · LO QUE COMPARTEN la pizarra y el portátil del docente (docs/TORNEO-AJEDREZ.md §6 y §6.4): la sala, los mandos y lo común
// de sus pantallas. (Una pantalla de primer nivel no puede pedir otra: por eso la sala vive aquí y no en views/torneo-ajedrez-pizarra.js.)
//
//   Sala(ctx, { mandos, css, pantalla, client })      conseguir el sitio (`ct_board`, o `ct_resume` si lo lleva el docente), qué pantalla toca, los relojes, la
//                       pausa, los avisos y el teclado. Una pantalla es `Pantalla(env)` → { el, update(), boards(cambiadas)?, tick(ahora)?, moment(m)?, shown()?, lee()?, destroy()? }
//   Botones(env)        los cuatro de arriba, en los mandos: Pausar / Seguir · Abrir la pizarra · Acabar por hoy · Más
//   Barra(env)          con UNA SOLA PANTALLA (el portátil del docente es lo que se ve en la pizarra): la barra del torneo del Trivial, que se esconde sola.
//                       No dice nada de nadie: si falta alguien del cuadro o una mesa lleva rato parada, solo un punto, «Hay algo que decidir».
//                       Nunca se escribe «Solo lo ves tú»: el juego no puede saber si la pantalla está reflejada.
//   abrirMas(env)       lo que casi nunca hace falta: Semifinales ahora · Que todas sean tablas · Una ronda más hoy · Terminar sin final
//   Nombre · juntos · Mayus · calendario(tour, ahora) · queViene(tour) · cuenta(ms)       lo que usan todas las pantallas
//
// `env` lo hace views/torneo-ajedrez-pizarra.js (Sala): tour · host · person(id) · do(qué, datos) · table(n, qué, datos) · missing(qué) · start()
import { h, mount, animate, useCss, fx } from '/js/core/dom.js';
import { prefs } from '/js/core/store.js';
import { Button, LoadingScreen, confirmDialog, openModal, toast } from '/js/ui/index.js';
import { createMascot, icon } from '/js/art/index.js';
import { soloHoja, useScenes } from '/js/ui/torneo/escenas.js';
import { encogeNombre, nombreEl } from '/js/ui/torneo/piezas.js';
import { COLORES, diasDe, persona, piezasCss, queDia } from '/js/ui/torneo-ajedrez/piezas.js';
import { LEFT, PLAYING } from '/shared/clasicos/ajedrez/torneo-online.js';
import { CUP_MIN, minRounds, places } from '/shared/clasicos/ajedrez/torneo.js';
import { abrirAcabar } from './acabar.js';
import { abrirFalta } from './falta.js';
import { abrirPartidas } from './mesa-docente.js';

/* ───── lo común ───── */
export const Nombre = (p, tag = 'b') => h(tag, { dataset: { fit: '' } }, nombreEl(p?.name ?? '…'));
const LISTA = new Intl.ListFormat('es');
/** «Brisa y Trébol», «Marea, Rulo e Íker». */
export const juntos = (names) => LISTA.format(names);
export const Mayus = (text) => text.charAt(0).toUpperCase() + text.slice(1);
export const minus = (text) => text.charAt(0).toLowerCase() + text.slice(1);
/** «15», «1:05»: lo que falta, en segundos o en minutos. */
export const cuenta = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return s < 60 ? String(s) : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const suena = () => prefs.get('sfxOn') || prefs.get('musicOn');
/**
 * Los días del torneo, con palabras, y cuál es hoy. Los días son un plan, no un candado (§13): hoy no se busca por la fecha, sino por lo que se está
 * jugando, lo que se acaba de jugar o, antes de empezar, lo primero que falta.
 * @returns {{ dias: object[], i: number, hoy: object|null, luego: object|null, final: object|null, hechas: number }} luego: el próximo día de clase · final: el de la Gran Final
 */
export function calendario(tour) {
  const dias = diasDe(tour.days), days = tour.days ?? [], { phase, stage, round } = tour, jugandoRonda = phase === 'pairs' || phase === 'round';
  const hechaR = (r) => stage !== 'rounds' || r < round || (r === round && !jugandoRonda);
  const hechasS = stage === 'final' || (stage === 'semis' && Boolean(tour.cup?.semis?.every((g) => g.state === 'done')) && phase !== 'semis' && phase !== 'pairs');
  const falta = (d) => d.rounds.some((r) => !hechaR(r)) || (d.semis && !hechasS) || (d.final && phase !== 'ceremony');
  const deHoy = days.findIndex((d) => d.today);      // si el servidor dice cuál es hoy, es ese
  const p = days.findIndex(falta), deRonda = () => days.findIndex((d) => d.rounds.includes(round)), deSemis = () => days.findLastIndex((d) => d.semis);
  let i = phase === 'lobby' || phase === 'resume' ? p
    : ['between', 'dayend', 'cup'].includes(phase) ? (tour.rounds === null || round <= tour.rounds ? deRonda() : deSemis())
      : stage === 'final' ? days.findIndex((d) => d.final) : stage === 'semis' ? deSemis() : deRonda();
  if (i < 0) i = p;
  if (deHoy >= 0) i = deHoy;
  const despues = days.findIndex((d, k) => k > i && falta(d));
  return { dias, i, hoy: dias[i] ?? null, luego: dias[despues] ?? null, final: dias.find((d) => d.final) ?? null, hechas: i < 0 ? dias.length : i };
}
/** En la sala de espera, lo que queda por jugar hoy: si el torneo se abre dos veces el mismo día, lo ya jugado no se anuncia otra vez. Vacío si no se sabe. */
export function tocaHoy(tour, cal) {
  const d = cal.hoy && tour.days[cal.i];
  return d ? minus(queDia({ rounds: d.rounds.filter((r) => r > tour.round), semis: d.semis && !tour.cup?.semis?.every((g) => g.state === 'done'), final: d.final })) : '';
}
/** «el martes 19»; si es hoy, «hoy». */
export const elDia = (d, cal) => (!d ? '' : d === cal.hoy ? 'hoy' : `el ${d.texto}`);
/** Lo que viene después de este momento, con palabras: «la ronda 3», «las semifinales», «la Gran Final». */
export function queViene(tour) {
  if (tour.stage === 'final') return 'la Gran Final';
  if (tour.stage === 'semis') return tour.phase === 'between' || tour.cup?.semis?.every((g) => g.state === 'done') ? 'la Gran Final' : 'las semifinales';
  if (tour.rounds !== null && tour.round >= tour.rounds) return tour.semis ? 'las semifinales' : 'la Gran Final';
  return `la ronda ${tour.round + 1}`;
}
/** ¿Lo que viene toca hoy? En «Hoy», siempre; por jornadas, si está en el día de hoy del calendario. */
export function vieneHoy(tour, cal) {
  if (!tour.days) return true;
  if (!cal.hoy) return false;
  const que = queViene(tour), d = tour.days[cal.i];
  return que === 'la Gran Final' ? d.final : que === 'las semifinales' ? d.semis : d.rounds.includes(tour.round + 1);
}
/** «Ronda 3 de 3» · «Semifinales» · «La Gran Final»: el tramo, para los pies y las cabeceras. */
export const tramo = (tour) => (tour.stage === 'final' ? 'La Gran Final' : tour.stage === 'semis' ? 'Semifinales' : tour.rounds ? `Ronda ${Math.max(1, tour.round)} de ${tour.rounds}` : 'Antes de empezar');
export const enJuego = (tour) => tour.tables.filter((t) => t.state === 'playing' || t.state === 'paused');
/** Los tableros del cuadro que se juegan ahora (las semifinales o la final). */
export const delCuadro = (tour) => (!tour.cup ? [] : tour.stage === 'final' ? [tour.cup.final.n] : tour.stage === 'semis' ? (tour.cup.semis ?? []).map((g) => g.n) : []).filter((n) => n !== null);

/* ───── los cuatro de arriba ───── */
export function Botones(env) {
  const caja = h('div.ta-mandos__b');
  const pinta = () => {
    const { tour } = env, paused = Boolean(tour.paused);
    mount(caja,
      tour.phase === 'lobby' || tour.phase === 'ceremony' ? null : Button({ label: paused ? 'Seguir' : 'Pausar', icon: paused ? 'jugar' : 'pausa', variant: paused ? 'primary' : 'secondary', dataset: { act: 'pausa' }, onClick: () => env.do(paused ? 'resume' : 'pause') }),
      Button({ label: 'Abrir la pizarra', icon: 'clase', variant: 'info', dataset: { act: 'pizarra' }, onClick: () => env.abrirPizarra() }),
      tour.phase === 'ceremony' ? null : Button({ label: 'Acabar por hoy', icon: 'calendario', dataset: { act: 'acabar' }, onClick: () => abrirAcabar(env) }),
      Button({ label: 'Más', icon: 'menu', variant: 'secondary', dataset: { act: 'mas' }, onClick: () => abrirMas(env) }));
  };
  pinta();
  return { el: caja, update: pinta };
}

/* ───── «Más» ───── */
/** Quienes lo han ganado todo, con lo que sabe el docente: para decir por qué aún no se puede ir al cuadro (§4.3). Lo decide el servidor (canCut). */
function invictas(env) { const { tour, host } = env; return host.all.filter((p) => p.half === 2 * tour.round).length; }
export function abrirMas(env) {
  const { tour } = env, conSemis = tour.semis ?? tour.total >= CUP_MIN, sitios = places(tour.total), jugando = PLAYING.includes(tour.phase), cuadro = delCuadro(tour), otras = enJuego(tour).filter((t) => !cuadro.includes(t.n));
  let modal = null;
  const fila = (act, ico, titulo, sub, onClick, { off = false, danger = false } = {}) => h('li', Button({ label: titulo, sub, icon: ico, variant: danger ? 'danger' : 'secondary', block: true, disabled: off, dataset: { act }, onClick: async () => { if (await onClick() !== false) modal.close(); } }));
  const items = [];
  if (tour.stage === 'rounds' && !tour.cup && tour.round >= 1 && tour.rounds !== null && tour.round < tour.rounds && tour.phase !== 'lobby') {
    const n = invictas(env), faltan = tour.round < minRounds(Math.min(tour.total, 16)), cabe = !faltan && n <= sitios && !jugando;
    items.push(fila('cuadro', 'corona', conSemis ? 'Semifinales ahora' : 'Ir a la final ahora', cabe ? 'Sin jugar más rondas. Entran quienes más puntos tienen.' : jugando ? 'Cuando acabe esta ronda.' : faltan ? 'Falta una ronda: aún se ha jugado muy poco.' : `Falta una ronda: ${n} personas lo han ganado todo.`,
      async () => (await confirmDialog({ title: conSemis ? '¿Semifinales ahora?' : '¿Vamos ya a la final?', message: 'Las rondas que faltan no se juegan. No se puede deshacer.', confirmLabel: conSemis ? 'Hacer el cuadro' : 'Ir a la final', cancelLabel: 'Ahora no' })) && env.do('cup'), { off: !cabe }));
  }
  if (jugando && otras.length && !tour.paused) {
    items.push(fila('tablas', 'escudo', cuadro.length ? 'Que las demás sean tablas' : 'Que todas sean tablas y siguiente ronda', cuadro.length ? `Las ${otras.length} que no son del cuadro acaban ya, con medio punto para cada persona.` : `Las ${otras.length} partidas que quedan acaban ya, con medio punto para cada persona.`,
      async () => (await confirmDialog({ title: '¿Que sean tablas?', message: `${otras.length === 1 ? 'La partida que queda acaba' : `Las ${otras.length} partidas que quedan acaban`} aquí, en empate. Las del cuadro siguen.`, confirmLabel: 'Que sean tablas', cancelLabel: 'Que sigan' })) && env.do('next', { tables: 'draw' })));
  }
  if (tour.phase === 'dayend') items.push(fila('otra', 'jugar', `Una más hoy: ${queViene(tour)}`, 'Si aún os queda rato de clase.', () => env.do('next')));
  if (tour.phase === 'between' && !env.host.missing) items.push(fila('ya', 'jugar', `Empezar ya ${queViene(tour)}`, 'Sin esperar a que empiece sola.', () => env.do('next')));
  if (tour.phase !== 'ceremony' && tour.phase !== 'lobby') items.push(fila('terminar', 'salir', 'Terminar sin final', 'Sin Copa. Lo jugado cuenta, y cada persona recibe su premio.',
    async () => (await confirmDialog({ title: '¿Terminar el torneo sin final?', message: 'No habrá Gran Final ni Copa. No se puede deshacer.', confirmLabel: 'Terminar', cancelLabel: 'Seguir jugando', danger: true })) && env.do('stop'), { danger: true }));
  if (env.mandos) items.push(fila('una-pantalla', 'pantalla-completa', 'Usar esta pantalla como pizarra', 'Si solo tienes un ordenador: los mandos quedan en una barra que se esconde.', () => { env.aPizarra(); }));
  else items.push(fila('a-mandos', 'clase', 'Volver a los mandos', 'Con todos los tableros a la vista.', () => { env.aMandos(); }), fila('completa', 'pantalla-completa', 'Pantalla completa', 'También con la tecla F.', () => { env.fullscreen(); }));
  modal = openModal({ title: 'Más', size: 'md', class: 'ta-mas', content: h('ul.ta-mas__l', items) });
  return modal;
}

/* ───── la barra, con una sola pantalla ───── */
const HIDE_MS = 4000, SLOW_MS = 8000;
/** `env.host` solo existe si esta pantalla la lleva el docente (`?sola=1`). Sin él, la pizarra de verdad: sonido y pantalla completa, nada más. */
export function Barra(env) {
  const { ctx } = env;
  let timer = 0, until = 0;
  const tool = (act, ico, label, onClick) => {
    const text = h('span.tor-barra__letra', label), art = h('span.tor-barra__icono', icon(ico, { size: null })), node = h('button.tor-barra__boton', { type: 'button', dataset: { act, icon: ico }, 'on:click': () => { ctx.sfx?.play('click'); onClick(); } }, art, text);
    node.write = (name, words) => { if (node.dataset.icon !== name) { node.dataset.icon = name; art.replaceChildren(icon(name, { size: null })); } if (text.textContent !== words) text.textContent = words; };
    return node;
  };
  const empezar = tool('empezar', 'jugar', '¡Empezar!', () => env.start());
  const pausa = tool('pausa', 'pausa', 'Pausar', () => env.do(env.tour.paused ? 'resume' : 'pause')), acabar = tool('acabar', 'calendario', 'Acabar por hoy', () => abrirAcabar(env));
  const partidas = tool('partidas', 'juegos', 'Las partidas', () => abrirPartidas(env)), punto = h('i.tor-barra__punto', '1');
  const decidir = tool('decidir', 'info', 'Hay algo que decidir', () => (env.host?.missing ? abrirFalta(env) : abrirPartidas(env)));
  decidir.append(punto);
  const sonido = tool('sonido', 'sonido-on', 'Sonido', () => env.toggleSound()), completa = tool('completa', 'pantalla-completa', 'Pantalla completa', () => env.fullscreen()), mas = tool('mas', 'menu', 'Más', () => abrirMas(env));
  const el = h('div.tor-barra.ta-barra', { role: 'toolbar', aria: { label: 'Mandos del torneo' } }, h('div.tor-barra__botones', empezar, pausa, acabar, partidas, decidir, sonido, completa, mas));

  function update() {
    const { tour, host } = env, lleva = Boolean(host), n = lleva ? (host.missing ? 1 : 0) + host.flags.length : 0;
    for (const b of [pausa, acabar, partidas, mas]) b.hidden = !lleva;
    // con una sola pantalla, el día se empieza desde aquí: la barra se queda a la vista mientras se espera
    empezar.hidden = !lleva || tour.phase !== 'lobby'; empezar.write('jugar', `¡Empezar con ${tour.here}!`); partidas.hidden ||= tour.phase === 'lobby';
    pausa.hidden ||= tour.phase === 'lobby' || tour.phase === 'ceremony'; acabar.hidden ||= tour.phase === 'ceremony'; completa.hidden = lleva;
    pausa.write(tour.paused ? 'jugar' : 'pausa', tour.paused ? 'Seguir' : 'Pausar');
    decidir.hidden = !n; punto.textContent = String(n); decidir.setAttribute('aria-label', 'Hay algo que decidir');
    sonido.write(suena() ? 'sonido-on' : 'sonido-off', suena() ? 'Con sonido' : 'Sin sonido');
    if (n) show(SLOW_MS);
    if (!empezar.hidden) show(10 * 60_000);
  }
  function show(ms = HIDE_MS) {
    if (el.hidden) return;
    el.classList.add('is-on'); env.root.classList.add('con-barra');
    until = Math.max(until, Date.now() + ms); clearTimeout(timer); timer = setTimeout(hide, until - Date.now());
  }
  function hide(force) {
    clearTimeout(timer);
    if (force !== true && document.documentElement.classList.contains('has-modal')) { timer = setTimeout(hide, HIDE_MS); return; }
    until = 0;
    if (el.contains(document.activeElement)) document.activeElement.blur();
    el.classList.remove('is-on'); env.root.classList.remove('con-barra');
  }
  let spot = null;
  ctx.on(env.root, 'pointermove', (e) => { const now = `${e.clientX} ${e.clientY}`; if (now !== spot) { spot = now; show(); } });
  ctx.on(env.root, 'pointerdown', () => show());
  el.addEventListener('focusin', () => show(SLOW_MS)); el.addEventListener('keydown', (e) => { if (e.key !== 'Escape') show(SLOW_MS); });
  ctx.onCleanup(() => clearTimeout(timer));
  return { el, update, show, hide: () => hide(true), get visible() { return el.classList.contains('is-on'); }, setHidden(off) { el.hidden = off; if (off) { el.classList.remove('is-on'); env.root.classList.remove('con-barra'); } } };
}

/* ───── LA SALA: lo que la pizarra y los mandos tienen igual ───── */
// El cliente es el de quien juega (online/chess-tournament-client.js). De él solo se usa esto, y en las pruebas vale uno de mentira con lo mismo:
//   connect() · board(code) · resume(code) · start() · do(qué, { tables }) · table(n, qué, { result }) · missing(qué)      promesas; si no se puede, rechazan con `message`
//   tour · host · people · boards (Map n → mesa de `ct_boards`) · clock(mesa, 'w' | 'b') · serverNow()
//   on('state', fn) · on('boards', fn(mapa, [n que han cambiado])) · on('left', fn(msg)) · on('status', fn(estado))      devuelven cómo dejar de escuchar
const AJEDREZ = ['/css/views/clasicos.css', '/css/views/clasicos-sala.css', '/js/art/clasicos/ajedrez.css', '/css/views/ajedrez.css', '/css/views/ajedrez-tablero.css', '/css/views/ajedrez-mesa.css'];
const TICK_MS = 250;
const MANDOS_CSS = '/css/views/torneo-ajedrez-mandos.css';
const hojas = async (mine, mas) => { await useScenes(); for (const href of [...AJEDREZ, '/css/views/torneo-pizarra.css']) await useCss(href); soloHoja('/css/views/torneo-pizarra.css'); await piezasCss(); await useCss(mine); if (mas) await useCss(mas); };
const limpia = (text) => String(text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
let propio = null;
/** El cliente de verdad, la primera vez que hace falta. */
const elCliente = async () => (propio ??= (await import('/js/online/chess-tournament-client.js')).chessTournament);


/**
 * La sala del docente: la pizarra o los mandos. @param {object} ctx
 * @param {{ mandos?: boolean, css?: string, pantalla: (tour: object, host: object) => [string, Function|null], client?: object }} o
 *   mandos: es el portátil del docente · pantalla: qué toca en cada momento, [clave, Pantalla] · client: uno de mentira, para las pruebas
 */
export function Sala(ctx, { mandos = false, css = '/css/views/torneo-ajedrez-pizarra.css', pantalla, client: given = null } = {}) {
  const code = limpia(ctx.params.code), sola = !mandos && ctx.query?.sola === '1', lleva = mandos || sola, html = document.documentElement;
  const sitio = h('div.tor-pizarra__sitio'), cover = h('div.tor-capa'), say = h('p.sr-only', { role: 'status', aria: { live: 'polite' } });
  const root = h(mandos ? 'section.view--full.ta-sala-docente' : 'section.view--full.tor-pizarra', { tabindex: '-1', style: COLORES }, mandos ? sitio : [sitio, cover], say);
  cover.hidden = true;
  if (!ctx.session?.authed) { queueMicrotask(() => ctx.navigate('/ajedrez', { replace: true })); return { el: root }; }
  if (!mandos) { html.classList.add('es-pizarra-torneo'); ctx.onCleanup(() => html.classList.remove('es-pizarra-torneo')); }
  ctx.setTitle(mandos ? 'Torneo de ajedrez: los mandos' : 'Torneo de ajedrez: la pizarra');

  let client = given, screen = null, key = null, leaving = false, acquiring = false, lumi = null, retryOnOpen = false;
  const offs = [], faces = new Map();
  let fueHost = false, reclamado = 0;
  const seen = { key: null, n: 0 }, vivos = new Set();
  let fijo = null;      // la ceremonia se queda en la pizarra aunque el torneo ya se haya cerrado (§6)

  /* ───── lo que ven las pantallas ───── */
  const env = {
    ctx, root, code, mandos, sola, memo: {}, envivo: false,
    get tour() { return client?.tour ?? fijo; }, get host() { return (lleva && client?.host) || null; },
    get people() { return [...faces.values()]; },
    person: (id) => (id === null || id === undefined ? null : faces.get(id) ?? { id, name: '…', equipped: {} }),
    now: () => client?.serverNow?.() ?? Date.now(),
    /** ms que le quedan a este momento, o null si no tiene hora o está en pausa. */
    left: () => { const t = env.tour; return !t || t.paused || !t.phaseEndsAt ? null : Math.max(0, t.phaseEndsAt - env.now()); },
    mesa: (n) => env.tour?.tables.find((t) => t.n === n) ?? null,
    tablero: (n) => client?.boards.get(n) ?? null,
    /** Lo que le queda a un reloj ahora mismo (corre en el cliente), o null si aún no ha llegado su tablero. @param {0|1} i blancas o negras */
    reloj(n, i) { const x = client?.boards.get(n); return x ? client.clock(x, i ? 'b' : 'w') : null; },
    async pide(fn) { try { await fn(); return true; } catch (e) { if (!leaving) toast.error(e?.message ?? 'Ahora no se puede.', { id: 'torneo-ajedrez' }); return false; } },
    do: (what, data) => env.pide(() => client.do(what, data)),
    table: (n, what, data) => env.pide(() => client.table(n, what, data)),
    missing: (what) => env.pide(() => client.missing(what)),
    start: () => env.pide(() => client.start()),
    toggleSound() { const on = !suena(); prefs.set({ sfxOn: on, musicOn: on }); bar?.update(); },
    suena(name) { if (!mandos && suena()) ctx.sfx?.play(name); },
    fullscreen,
    abrirPizarra() { const url = `${location.pathname}${location.search}#/ajedrez/torneo/${code}/pizarra`; if (!window.open(url, 'pizarra-torneo-ajedrez')) toast.info('El navegador no ha dejado abrir otra ventana. Prueba con «Más» y «Usar esta pantalla como pizarra».', { id: 'torneo-ajedrez' }); },
    aPizarra() { leaving = true; ctx.navigate('/ajedrez/torneo/:code/pizarra', { params: { code }, query: { sola: '1' }, replace: true }); },
    aMandos() { leaving = true; ctx.navigate('/ajedrez/torneo/:code/mandos', { params: { code }, replace: true }); },
    salir() { leaving = true; ctx.navigate('/mis-clases', { replace: true }); },
    /** Para las ventanas: `fn('state' | 'boards' | 'tick')` cada vez que cambia algo. Devuelve cómo dejarlo. */
    alCambiar(fn) { vivos.add(fn); return () => vivos.delete(fn); },
    /** Los nombres se encogen hasta 24 px de los de 1080 (15 en el portátil); si ni así caben, en dos líneas: ninguno sale cortado. */
    encoge(node = root, minPx = mandos ? 15 : 24) {
      for (const b of node.querySelectorAll('[data-fit].is-dos')) b.classList.remove('is-dos');
      encogeNombre(node, '[data-fit]', { min: 0.6, minPx });
      for (const b of node.querySelectorAll('[data-fit]')) if (b.scrollWidth > b.clientWidth + 1) b.classList.add('is-dos');
    },
  };
  const bar = mandos ? null : Barra(env);
  if (bar) { root.append(bar.el); bar.setHidden(true); }

  /* ───── qué pantalla toca ───── */
  function drop() {
    try { screen?.destroy?.(); } catch (e) { console.error('[torneo de ajedrez]', e); }
    screen = null; key = null; lumi?.destroy(); lumi = null;
  }
  function moments() {
    const { tour } = env, list = tour.moments ?? [], where = `${tour.phase}:${tour.round}`;
    if (seen.key !== where) { seen.n = seen.key === null ? list.length : 0; seen.key = where; }      // al abrir la pizarra a medias, lo de antes no se repite
    if (list.length < seen.n) seen.n = 0;
    for (const m of list.slice(seen.n)) { try { screen?.moment?.(m); } catch (e) { console.error('[torneo de ajedrez]', e); } }
    seen.n = list.length;
  }
  function paint() {
    const { tour } = env, [next, Screen] = pantalla(tour, env.host);
    root.dataset.phase = tour.phase; root.dataset.stage = tour.stage;
    if (next === key) screen?.update?.();
    else if (Screen) {
      const first = key === null, focused = document.activeElement === document.body || (root.contains(document.activeElement) && !bar?.el.contains(document.activeElement));
      drop(); key = next; env.envivo = !first; screen = Screen(env);
      mount(sitio, screen.el);
      screen.shown?.();
      if (!first) animate(screen.el, [{ opacity: 0 }, { opacity: 1 }], { duration: 320 });
      if (focused && !document.documentElement.classList.contains('has-modal')) (screen.el.querySelector('h1[tabindex], [data-primero]') ?? root).focus({ preventScroll: true });
    }
    env.encoge();
    moments();
    bar?.setHidden(false); bar?.update();
    ctx.setTitle(`${tour.title ? `Torneo de ${tour.title}` : 'Torneo de ajedrez'}${mandos ? '' : ': la pizarra'}`);
    say.textContent = screen?.lee?.() ?? '';
  }
  const avisa = (what) => { for (const fn of [...vivos]) { try { fn(what); } catch (e) { console.error('[torneo de ajedrez]', e); } } };
  ctx.interval(() => { if (screen && env.tour && !document.hidden) { try { screen.tick?.(env.now()); } catch (e) { console.error('[torneo de ajedrez]', e); } avisa('tick'); } }, TICK_MS);

  /* ───── la pausa, en grande (en los mandos va en su cabecera) ───── */
  let covered = null;
  function paintCover() {
    if (mandos) return;
    const { paused, here, total } = env.tour, now = paused ? `${paused.by}:${here}:${total}` : null;
    if (now === covered) return;
    const was = covered; covered = now;
    cover.hidden = !paused;
    if (!paused) { cover.replaceChildren(); return; }
    const [art, title, text] = { host: ['pausa', 'Pausa', 'Los relojes están parados. Seguimos en un momento.'], restart: ['recargar', '¡Ya estamos de vuelta!', `Han vuelto ${here} de ${total}. Vuestra partida está igual.`], net: ['recargar', 'Un momento…', 'Se ha ido internet. Los relojes están parados y nadie pierde nada.'] }[paused.by] ?? ['pausa', 'Pausa', ''];
    cover.dataset.by = paused.by;
    const go = env.host ? Button({ label: 'Seguir', icon: 'jugar', size: 'xl', shine: true, dataset: { act: 'seguir' }, onClick: () => env.do('resume') }) : null;
    cover.replaceChildren(h('span.tor-capa__dibujo', icon(art, { size: null })), h('h2', title), h('p', { role: 'status' }, text), ...(go ? [go] : []));
    if (was === null) { fx.popIn(cover.firstChild); go?.focus({ preventScroll: true }); }
  }

  /* ───── conseguir el sitio ───── */
  function loading() { drop(); bar?.setHidden(true); cover.hidden = true; covered = null; mount(sitio, h('div.tor-pizarra__centro', LoadingScreen({ title: 'Abriendo el torneo…', inline: true, guide: 'lumi' }))); }
  function notice({ mood = 'think', title, text, actions = [] }) {
    drop(); retryOnOpen = false; covered = null; cover.hidden = true; bar?.setHidden(true);
    lumi = createMascot({ size: mandos ? 130 : 170, mood });
    const el = h('div.clase-notice', { role: 'alert' }, h('div.clase-notice__lumi', lumi.el), h('h2.clase-notice__title', title), text ? h('p.clase-notice__text', text) : null, h('div.clase-notice__actions', actions));
    mount(sitio, h('div.tor-pizarra__centro', el)); fx.popIn(el); el.querySelector('.btn')?.focus();
  }
  const fuera = (label = 'Salir') => Button({ label, icon: 'salir', variant: 'secondary', size: 'lg', dataset: { act: 'salir' }, onClick: () => env.salir() });
  const otra = () => Button({ label: 'Reintentar', icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: () => acquire() });
  async function acquire() {
    if (acquiring || leaving) return;
    acquiring = true; loading();
    try {
      client ??= await elCliente();
      listen();
      await client.connect?.();
      if (leaving) return;
      await (lleva ? client.resume(code) : client.board(code));
      if (leaving) return;
      if (client.tour?.code === code) onState();
    } catch (e) {
      if (leaving || e?.name === 'AbortError') return;
      const text = { not_host: 'Este torneo lo lleva otra persona.', ct_closed: 'El torneo sigue otro día. Se abre desde «Mis clases».', not_found: 'Puede que se haya cerrado, o que el código no sea ese.', room_not_found: 'Puede que se haya cerrado, o que el código no sea ese.' }[e?.code];
      if (e?.code === 'client_outdated') { notice({ title: 'Hay una versión nueva del juego', text: 'Recarga la página para seguir. El torneo os espera.', actions: [fuera(), Button({ label: 'Recargar', icon: 'recargar', size: 'lg', onClick: () => location.reload() })] }); return; }
      notice({ mood: text ? 'sad-soft' : 'think', title: e?.isNetwork || e?.code === 'offline' || e?.code === 'timeout' ? 'No hay conexión con el juego' : 'No se ha podido abrir el torneo', text: text ?? (e?.isNetwork || e?.code === 'offline' || e?.code === 'timeout' ? 'Comprueba la conexión a internet. El torneo sigue sin ti: nada se para.' : e?.message ?? ''), actions: [fuera(), otra()] });
      retryOnOpen = Boolean(e?.isNetwork || e?.code === 'offline' || e?.code === 'timeout');
    } finally { acquiring = false; }
  }

  /* ───── lo que llega ───── */
  function gente() {
    const list = client.people ?? [];
    if (list === gente.last) return;
    gente.last = list; faces.clear();
    for (const p of list) faces.set(p.id, persona(p));
  }
  function onState() {
    if (leaving) return;
    const tour = client.tour;
    if (!tour || tour.code !== code) return;
    // con amigos lo lleva quien lo creó, que también juega: sus mandos están en su pantalla de jugar (§6.4). Y quien no lo lleva, a jugar
    if (lleva && !client.host && fueHost) {
      // ya lo llevaba y llega un estado sin `host`: tras un corte, la conexión ha vuelto como pizarra. Se pide otra vez el sitio de docente, sin irse a ninguna parte
      if (Date.now() - reclamado > 3000) { reclamado = Date.now(); client.resume(code).catch(() => {}); }
      return;
    }
    if (lleva && (!client.host || tour.kind !== 'class')) { leaving = true; ctx.navigate('/ajedrez/torneo/:code', { params: { code }, replace: true }); return; }
    fueHost = Boolean(client.host);
    gente();
    fijo = tour;
    paint(); paintCover(); avisa('state');
  }
  function onBoards(all, changed = []) {
    if (screen && env.tour) { try { screen.boards?.(changed.map((n) => all.get(n)).filter(Boolean)); } catch (e) { console.error('[torneo de ajedrez]', e); } avisa('boards'); }
  }
  function onLeft(msg) {
    if (leaving || (msg?.code && msg.code !== code)) return;
    const why = msg?.reason;
    if (why === 'finished' && !mandos && key === 'ceremony' && fijo) return;      // en la pizarra, la foto se queda
    fijo = null;
    if (why === 'elsewhere') notice({ mood: 'surprised', title: mandos ? 'Los mandos están abiertos en otro sitio' : 'La pizarra está abierta en otro sitio', text: 'En otra pestaña o en otro ordenador.', actions: [fuera(), Button({ label: 'Seguir aquí', icon: 'jugar', size: 'lg', dataset: { act: 'aqui' }, onClick: () => acquire() })] });
    else notice({ mood: why === 'finished' || why === 'dayend' ? 'cheer' : 'think', title: why === 'finished' ? '¡Torneo terminado!' : why === 'dayend' || !why || why === 'left' ? 'Por hoy, ya está' : 'El torneo se ha cerrado', text: LEFT[why] ?? (why === 'finished' ? 'La Copa y las medallas ya están en la vitrina de cada persona.' : (lleva ? 'Lo jugado está guardado. Se abre otra vez desde «Mis clases».' : 'Lo jugado está guardado. ¡Hasta el próximo día!')), actions: lleva ? [fuera('Ir a Mis clases')] : [] });      // en la pizarra de verdad, delante de la clase, no hay botón: se cierra desde los mandos
  }
  let dropped = false;
  function onStatus(status) {
    if (leaving) return;
    if (status === 'open' && dropped && screen && !retryOnOpen) {      // vuelve la conexión con la pantalla puesta: se pide otra vez el sitio, sin quitar nada de la vista
      dropped = false; (lleva ? client.resume(code) : client.board(code)).catch((e) => { if (!e?.isNetwork) acquire(); });
      return;
    }
    if (status === 'open' && (retryOnOpen || dropped)) { dropped = false; acquire(); return; }
    if (status === 'reconnecting' || status === 'closed') { dropped = true; if (screen) toast.info('Reconectando… El torneo sigue: nada se para.', { id: 'torneo-ajedrez-red' }); }
  }
  function listen() {
    if (offs.length) return;
    offs.push(client.on('state', onState), client.on('boards', onBoards), client.on('left', onLeft), client.on('status', onStatus));
  }
  ctx.onCleanup(() => { for (const off of offs.splice(0)) off?.(); });

  /* ───── pantalla completa y teclado ───── */
  async function fullscreen() {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await html.requestFullscreen({ navigationUI: 'hide' }); } catch { toast.info('Este navegador no deja poner la pantalla completa. Prueba con la tecla F11.', { id: 'torneo-ajedrez-fs' }); }
  }
  if (!mandos) ctx.onCleanup(() => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); });
  const enControl = () => { const at = document.activeElement; return Boolean(at && at !== root && root.contains(at) && at.matches('button, a, input, summary, [role="radio"], [role="switch"]')); };
  const listo = () => Boolean(screen && env.tour);
  const pausar = () => { if (!listo() || !env.host || ['lobby', 'ceremony'].includes(env.tour.phase)) return false; env.do(env.tour.paused ? 'resume' : 'pause'); return undefined; };
  ctx.keys({
    p: pausar,
    ...(mandos ? {} : { ' ': () => (enControl() ? false : pausar()), f: () => { fullscreen(); }, s: () => { if (listo()) env.toggleSound(); }, Tab: () => { bar.show(8000); return false; }, Escape: () => { if (!bar.visible) return false; bar.hide(); return undefined; } }),
  });

  let medir = () => {};
  // con una sola pantalla, las ventanas del docente se abren sobre la pizarra, donde 1rem es más pequeño que en su portátil: se agrandan hasta su tamaño de siempre
  if (sola) {
    const mide = () => { const rem = parseFloat(getComputedStyle(html).fontSize) || 16; html.style.setProperty('--ta-ventana', String(Math.max(1, Math.round((16 / rem) * 100) / 100))); };
    medir = mide; ctx.on(window, 'resize', mide); ctx.onCleanup(() => html.style.removeProperty('--ta-ventana'));
  }
  loading();
  hojas(css, sola ? MANDOS_CSS : null).then(() => { medir(); acquire(); });
  return { el: root, env, destroy() { leaving = true; drop(); } };
}
