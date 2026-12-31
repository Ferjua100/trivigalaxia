// Clásicos · DIBUJA Y ADIVINA · LA MESA (docs/DIBUJA.md §14.1 y §14.2). La monta views/clasicos-sala.js, con la forma de las otras dos.
//
//   mountDibuja(host, live) → { update(room), end(room) → Promise, emote(msg), destroy() }
//     live: { act(jugada), emote(kind, id, { em }), tell(lámina), me({ team, draws, how }), mute(id, sí), here(), finish(), leave(), settings, sfx, ws }
//       act → Promise: el `tb_room` o el `tb_did` que contesta, o null si llegaba tarde · ws: la conexión, para createRed(ws) · leave: preguntar y salir es de la sala
//     update    con cada `tb_room` de la partida en marcha (`playing` o `paused`), jugando o mirando
//     end       con el de `finished`: se cumple cuando ya se ha visto el último dibujo y se puede pasar al final
//     emote     un `tb_emote` que ha llegado: { from, kind, id }
//
// CÓMO ESTÁ HECHA. Lo que se ve sale entero de la última instantánea: `escena()` dice qué momento es, y `pinta()`, qué va en cada una de las seis áreas de la mesa.
// Cada pieza lleva una clave; mientras no cambie, su nodo no se toca (`hueco`). Por eso no se pierde el foco ni una letra al llegar un mensaje, la lámina que se
// mira sigue siendo la misma al enseñar la solución, y quien vuelve a entrar ve lo mismo que quien no se ha ido. Los sucesos solo animan, suenan y avisan.
//
// LA HOJA NO SE MUEVE mientras se dibuja: en la forma `ancha` tiene su columna; en las demás se congelan las filas de la mesa al empezar cada dibujo (`congela`).
import { h, listText, mount, on, reducedMotion } from '/js/core/dom.js';
import { Button, iconNode, toast } from '/js/ui/index.js';
import { anyModalOpen } from '/js/ui/modal.js';
import { icon } from '/js/art/index.js';
import { confetiEl, dadoEl, reglaEl, tallerEl } from '/js/art/clasicos/dibuja.js';
import { caminoAlto, caminoEl, tiraEl } from '/js/art/clasicos/dibuja-camino.js';
import { COLORS, sheetId } from '/shared/clasicos/dibuja/tinta.js';
import { TABLE_TIMES } from '/shared/clasicos/online.js';
import { CLAP, emoteBubbles, emotesSwitch, tableSends } from '/js/ui/emotes.js';
import { MATERIAS, abrirAvisar, abrirAyuda, cartelDe, createAviso, createVoice, faltan, gestosEl, globoEl, leer, sucesoDe, turnoDe } from './avisos.js';
import { mountLamina } from './lamina.js';
import { mountLienzo } from './lienzo.js';
import { botonEl, caraEl, cartelEl, corroEl, cortinaEl, decirEl, dichoEl, duoEl, encajar, equiposEl, laminasEl, latienenEl, letrasEl, pistaEl, respuestaEl, tapeteEl, tarjetaEl, tipoEl, turnoEl } from './piezas.js';
import { tapadaEl } from './profe.js';
import { createRed } from './red.js';
import { dibSfx } from './sonido.js';
import { mesaKeys } from './teclado.js';

const TICK_MS = 200;
/** Lo que se queda cada cosa: «¡Sin letras!», «Este no vale», un gesto, el último dibujo antes del final, y la contestación cuando va encima del turno. */
const LETTERS_MS = 6000, HALT_MS = 4000, GLOBO_MS = 3200, LAST_MS = 4200, LAST_QUIET_MS = 2600, ANSWER_MS = 2600;
/** Nada más acertar, el Intro con el que se ha dicho la palabra no puede tirar también el dado. */
const GUARD_MS = 600;
/** A quien no empieza se le dice antes de que el lápiz pase a otra persona. */
const IDLE_WARN_MS = 8000;
/** Para quien contesta con fichas, menos cosas a la vez: seis colores (y «Más») y sin formas. */
const FIRST_COLORS = [0, 3, 5, 6, 8, 2];
const SPOKEN = [30, 10];

/** Un área de la mesa: una lista de piezas con clave. La que sigue, se queda donde está; las demás se sueltan. */
function hueco(area) {
  const el = h(`div.dib__${area}`, { hidden: true });
  let now = new Map();
  return {
    el, get: (key) => now.get(key), all: () => [...now.values()],
    /** `list`: [clave, () => pieza, dato]. Una pieza es un nodo, o { el, update(dato), mounted(), destroy() } */
    set(list) {
      const next = new Map(), born = [];
      for (const one of list) {
        if (!one) continue;
        const [key, make] = one;
        let piece = now.get(key);
        if (!piece) { piece = make(); if (piece instanceof Node) piece = { el: piece }; born.push(piece); }
        next.set(key, piece);
      }
      for (const [key, piece] of now) if (next.get(key) !== piece) { piece.destroy?.(); piece.el.remove(); }
      let ref = el.firstChild;
      for (const { el: node } of next.values()) if (node === ref) ref = ref.nextSibling; else el.insertBefore(node, ref);
      now = next; el.hidden = !next.size;
      for (const piece of born) piece.mounted?.();
      for (const one of list) if (one) next.get(one[0]).update?.(one[2]);
    },
    destroy() { for (const piece of now.values()) piece.destroy?.(); now.clear(); el.replaceChildren(); },
  };
}

export function mountDibuja(host, live) {
  const red = createRed(live.ws), areas = Object.fromEntries(['cab', 'turno', 'hoja', 'tira', 'medio', 'pie'].map((id) => [id, hueco(id)])), aviso = createAviso(), globo = h('span.es-hueco');
  const el = h('section.view--full.cla-sala.dib', Object.values(areas).map((a) => a.el), aviso.el);
  mount(host, el);
  const voice = createVoice(host), offs = [], muted = new Set();
  let v = null, scene = '', dead = false, skew = -Infinity;
  let answer = null, answerN = 0, answerTimer = 0;          // lo que me han contestado: { n, why, word }
  let secretN = null;                                       // la he pillado en secreto en este dibujo: la instantánea que lo dice aún no ha llegado
  let flash = null;                                         // { key, until, turno } un turno distinto un momento: «¡Sin letras!»
  let anim = null;                                          // { die, until } la ficha, avanzando
  let halted = 0;                                           // hasta cuándo se ve «Este no vale»
  let told = new Set();                                     // las láminas de las que he avisado: tapadas, solo para mí
  let seenCard = '';                                        // la tarjeta que ya he mirado
  let justDone = null;                                      // a dúo, la que nos acaban de adivinar: { n, word }, el dibujo que empieza
  let snooze = 0, guardUntil = 0, spoken = '', lastTurn = '', lastCartel = '', idleSaid = '', soundSeen = '';
  let typed = '';                                           // lo último que he dicho, como lo he escrito
  let held = null, heldTimer = 0;                           // la palabra que espera por ir demasiado deprisa
  let modal = null, panel = null;
  const now = () => Date.now() + (Number.isFinite(skew) ? skew : 0), calm = () => reducedMotion() || document.hidden;
  const act = (type, more = {}) => Promise.resolve(live.act({ type, n: v.s.n, ...more })).catch((e) => { if (e?.code !== 'late' && e?.code !== 'not_now') toast(e?.message || 'No ha llegado. Prueba otra vez.', { type: 'error', id: 'dibuja' }); return null; });
  const show = (text, ms) => { aviso.show(text, ms); voice.say(text); };

  /* ═════════ qué momento es ═════════ */

  /** @returns {'antes'|'camino'|'taller'|'dibuja'|'adivina'|'espera'|'ensena'|'todos'} */
  function escena() {
    const { s } = v;
    if (anim) return 'camino';
    if (s.phase === 'look') return v.drawing ? 'antes' : v.teams ? 'camino' : 'taller';
    if (s.phase === 'draw') {
      if (v.drawing) return 'dibuja';
      if (s.all && !v.you) return 'todos';
      if (s.all && v.teams && !s.drawers.some((seat) => v.P[seat].k === v.mine)) return 'taller';      // su equipo no tiene a nadie dibujando: los otros dibujos no se ven hasta el final
      return v.guess === 'play' || (v.aloud && v.you && (!v.teams || s.drawers.some((seat) => v.P[seat].k === v.mine))) ? 'adivina' : 'espera';
    }
    return s.all ? 'todos' : 'ensena';
  }
  const PAPEL = { antes: 'espera', taller: 'espera' };

  /* ═════════ la hoja ═════════ */

  /** Lo que se tiene ya de una lámina: al enseñarla no se vuelve a pedir, y quien dibujaba ve la suya como la ha dejado. */
  function logOf(id) {
    for (const piece of areas.hoja.all()) {
      if (piece.lienzo && piece.id === id) { piece.lienzo.set({ locked: true }); piece.lienzo.flush(); return piece.lienzo.drawing.log; }
      const one = piece.laminas?.get(id); if (one) return one.drawing.log;
    }
    return '';
  }
  const labelOf = (seat) => (seat === v.me ? 'Tu dibujo' : `El dibujo de ${v.name(seat)}`);

  /** `inked`: ya hay algo dibujado. No espera a ningún mensaje: en voz alta, «¡La tienen!» se puede tocar desde la primera raya. */
  function lienzoPieza(id) {
    const t = tapeteEl({ celo: false }), few = v.you.how === 'tiles';
    const piece = {
      el: t.el, id, host: t.host, lienzo: null,
      mounted() {
        let pen = null;
        piece.lienzo = mountLienzo(t.host, { send: (d, at) => { pen?.send(d, at); if (!piece.inked) { piece.inked = true; if (v.aloud) pinta(); } }, sound: () => dibSfx.play('util'), ...(few && { shapes: [], colors: FIRST_COLORS, more: COLORS.map((_, i) => i).filter((i) => !FIRST_COLORS.includes(i)) }) });
        pen = red.draw(id, piece.lienzo);
        piece.stop = () => { piece.lienzo.destroy(); pen.stop(); };
      },
      update({ locked }) { piece.lienzo.set({ locked }); },
      destroy() { piece.stop?.(); },
    };
    return piece;
  }
  /** Una o varias láminas que se miran. `hosts`: el sitio de cada una, para taparla sin tocar las demás. */
  function laminaPieza(sheets) {
    const many = sheets.length > 1, t = tapeteEl({ celo: !many }), logs = sheets.map((x) => logOf(x.id)), stops = [], covers = new Map(), laminas = new Map(), hosts = new Map();
    let sign = '', party = null, still = false, pair = null;
    if (many) { pair = h('div.dib-par__sitio'); t.host.append(pair); }
    const piece = {
      el: t.el, laminas, hosts,
      mounted() { if (!many) place([t.host]); },
      update({ cartel, fiesta, done, won }) {
        if (many && pair.dataset.won !== String(won)) {      // el borde de quien gana: se sabe al enseñarla
          pair.dataset.won = String(won);
          const par = laminasEl(sheets.map(({ seat }) => { const team = v.T[v.P[seat].k]; return { team: team.id, name: team.name, who: v.P[seat], won: team.i === won }; }));
          if (laminas.size) { const old = [...hosts.values()]; par.hosts.forEach((x, i) => x.append(...old[i].childNodes)); mount(pair, par.el); sheets.forEach((x, i) => hosts.set(x.id, par.hosts[i])); } else { mount(pair, par.el); place(par.hosts); }
        }
        if (done && !still) { still = true; for (const x of laminas.values()) x.still(); }
        const key = cartel ? JSON.stringify([cartel.kind, cartel.word, cartel.line]) : '';
        if (key !== sign) { sign = key; t.pon(cartel ? cartelEl({ ...cartel, cara: cartel.who ? caraEl(cartel.who) : null, extra: cartel.also ? h('p.dib-cartel__q', cartel.also) : null }) : null); }
        if (fiesta && !party && !many && !reducedMotion()) { party = confetiEl(3); laminas.values().next().value.el.append(party); }
        for (const { id } of sheets) {
          const on = told.has(id);
          if (on === covers.has(id)) continue;
          if (on) { const c = tapadaEl({ onShow: () => { told.delete(id); pinta(); foco(); } }); covers.set(id, c); hosts.get(id).append(c); } else { covers.get(id).remove(); covers.delete(id); }
        }
      },
      destroy() { stops.forEach((stop) => stop()); for (const x of laminas.values()) x.destroy(); },
    };
    function place(list) { sheets.forEach(({ id, seat }, i) => { const l = mountLamina(list[i], { log: logs[i], label: labelOf(seat) }); laminas.set(id, l); hosts.set(id, list[i]); stops.push(red.watch(id, l)); }); }
    return piece;
  }
  /** Mirar la palabra: la tarjeta manda, y no se empieza sin haberla visto. «Sin hablar» y «Sin gestos», solo si están juntos: en voz alta o si reparte el profe. */
  function antesPieza() {
    const key = cardKey(), seen = seenCard === key, title = h('h2', seen ? 'Dibuja esto' : 'Mira tu palabra');
    const go = Button({ label: '¡A dibujar!', icon: 'editar', size: 'xl', shine: true, disabled: true, sound: null, dataset: { act: 'a-dibujar' }, onClick: () => { go.setDisabled(true); act('ready').then(() => pinta()); } });
    const swap = Button({ label: 'Cambiar palabra', icon: 'recargar', size: 'lg', variant: 'secondary', sound: null, dataset: { act: 'cambiar' }, onClick: () => { swap.setDisabled(true); act('change').then(() => pinta()); } });
    const card = tarjetaEl({ card: v.s.word, ...tipoDe(), big: true, onShow: () => { if (seenCard === key) return; seenCard = key; title.textContent = 'Dibuja esto'; voice.say(`Tu palabra: ${v.s.word.w}.`); pinta(); } });
    const inner = h('div.dib-tapete__hueco', h('div.dib-antes', title, card.el, h('ul.dib-reglas', [...(v.aloud || v.room.draw?.batch ? [['voz', 'Sin hablar'], ['gestos', 'Sin gestos']] : []), ['letras', 'Sin letras ni números']].map(([id, text]) => h('li', reglaEl(id), text))), h('div.dib-antes__b', go, swap)));
    return { el: h('div.dib-tapete', inner), card, go, update() { const { can } = v.you, wait = !can.ready; go.setDisabled(wait || seenCard !== key || v.paused); const label = go.querySelector('.btn__label'); if (label) label.textContent = wait ? '¡Listo! Un momento…' : '¡A dibujar!'; swap.hidden = !can.change; if (can.change) swap.setDisabled(v.paused); }, destroy: () => card.destroy() };
  }
  const cardKey = () => `${v.s.n}:${v.s.word?.w}`;
  /** El camino. Con una tirada, la ficha sale de donde estaba. */
  function caminoPieza(die) {
    const { s } = v, teams = v.alive.map(({ i, id, name, at }) => ({ id, name, at: die?.team === i ? die.from : at })), k = v.alive.findIndex((t) => t.i === (die?.team ?? s.turn));
    const path = caminoEl({ len: s.len, types: s.types, together: v.room.config.together, teams, turn: s.all && !die ? 'all' : k < 0 ? null : k, alto: caminoAlto(window.innerWidth, window.innerHeight), to: die?.to ?? null });
    return { el: h('div.dib-tapete.es-camino', path), mounted() { if (die) path.move(k, die.to, { ms: Math.max(300, anim.until - now() - 700) }); } };
  }
  const tallerPieza = (title, text) => { const t = tapeteEl(); t.host.append(h('div.dib-taller-caja', tallerEl(), h('b', title), text ? h('small', text) : null)); return t.el; };

  /* ═════════ lo de al lado ═════════ */

  const tipoDe = () => ({ type: v.s.type, ...(MATERIAS[v.s.type] && { name: MATERIAS[v.s.type][0] }) });
  const tipo = (all = false) => tipoEl(v.s.type, { all, ...(MATERIAS[v.s.type] && { name: MATERIAS[v.s.type][0], clue: MATERIAS[v.s.type][1] }) });
  const fichas = () => v.alive.map(({ i, id, name, at }) => ({ i, id, name, at }));
  const nota = (title, text, cls = '', cara = null) => h('p.dib-secreto', { class: cls }, cara, cara ? h('span', h('b', title), h('span', text)) : [h('b', title), text ? h('span', text) : null]);
  const dicho = (more = {}) => { const { s } = v, said = [...s.said, ...(s.mode === 'all' ? s.got.map((seat) => ({ seat, got: true })) : [])], { key = '', ...o } = more; return [`dicho:${key}:${s.n}:${JSON.stringify(said)}`, () => dichoEl({ said, people: v.P, ...o })]; };
  const equipos = (o = {}) => { const { s } = v, teams = fichas(), turn = s.all ? null : teams.findIndex((t) => t.i === s.turn), drawer = s.all ? null : s.drawers[0] ?? null; return [`equipos:${JSON.stringify([teams, turn, drawer, s.gone, v.P.map((p) => p.k), o])}`, () => equiposEl({ teams, people: v.near, turn, drawer, len: s.len, ...o })]; };
  const tira = () => {
    const { s } = v;
    if (v.teams) { const teams = fichas(), turn = s.all && s.phase !== 'roll' ? 'all' : teams.findIndex((t) => t.i === s.turn); return [`tira:${JSON.stringify([teams, turn, s.len])}`, () => tiraEl({ len: s.len, types: s.types, together: v.room.config.together, teams, turn: turn === -1 ? null : turn })]; }
    if (v.duo) { const hits = s.hits[0] + s.hits[1]; return [`duo:${hits}`, () => duoEl({ hits, left: hits ? '¡A por otra!' : '¡A ver cuántas!' })]; }
    const people = v.near, drawer = people.findIndex((p) => p.seat === s.drawers[0]), got = s.got.map((seat) => people.findIndex((p) => p.seat === seat)), points = v.you?.points ?? null;
    return [`corro:${JSON.stringify([people.map((p) => p.id), drawer, got, points, s.left])}`, () => corroEl({ people, drawer, got, points, left: s.left })];
  };
  const placeholder = ({ boxes, first } = {}) => (!boxes ? '¿Qué es?' : first ? `Empieza por ${first.toUpperCase()}` : boxes.length > 1 ? `${boxes.length} palabras: ${listText(boxes.map(String))} letras` : `Tiene ${boxes[0]} letras`);

  /** Lo que se dice al contestar. En secreto y sin equipos no se escribe la palabra: las pantallas de al lado se ven. */
  const respuesta = () => {
    if (!answer || answer.n !== v.s.n || v.s.phase !== 'draw') return null;
    const { why, word, id } = answer;
    return [`respuesta:${id}`, () => (why === 'right' ? respuestaEl('right', '', '¡Sí! La tienes.') : respuestaEl(why, word))];
  };
  /** El hueco de escribir, o las fichas. Es el mismo aunque pase de jugar a decirla en secreto: no se pierde lo escrito. */
  function decirPieza(secret) {
    const { clue } = v.s;
    if (v.you.how === 'tiles' && clue?.tray) return [`letras:${v.s.n}:${clue.tray.join('')}`, () => { const l = letrasEl({ boxes: clue.boxes, tray: clue.tray, first: clue.first, onSay: decir }); return { ...l, tiles: l, update: () => l.first(v.s.clue?.first ?? null) }; }];
    return [`decir:${secret}`, () => { const d = decirEl({ secret, onSay: decir }); return { ...d, update() { d.input.placeholder = placeholder(v.s.clue ?? undefined); d.input.readOnly = v.paused; d.el.classList.toggle('es-parado', v.paused); d.el.querySelector('.btn').disabled = v.paused; } }; }];
  }

  /* ═════════ pintar ═════════ */

  function pinta() {
    if (!v || dead) return;
    const { s, you } = v, one = escena(), key = `${one}:${['camino', 'taller'].includes(one) ? `${s.n}:${anim ? 'dado' : ''}` : s.n}:${v.sheet ?? ''}`, fresh = key !== scene, turno = flash && now() < flash.until ? { ...turnoDe(v), ...flash.turno } : turnoDe(v), papel = ['dibuja', 'adivina', 'espera', 'ensena', 'camino', 'todos'].includes(one) ? one : PAPEL[one];
    el.dataset.papel = papel; el.dataset.escena = one;
    const tiles = ['adivina', 'espera'].includes(one) && you?.how === 'tiles' && Boolean(s.clue?.tray) && Boolean(v.guess);
    for (const [cls, yes] of [['es-antes', one === 'antes'], ['es-voz', v.aloud && one === 'dibuja'], ['es-duo', v.duo && one === 'dibuja'], ['es-fichas', tiles], ['es-pausa', v.paused]]) el.classList.toggle(cls, yes);

    /* arriba */
    const others = visibles(), moment = momento(), emotes = emotesOn && moment.solo !== 'nada';
    areas.cab.set([
      ['salir', () => botonEl('Salir de la partida', iconNode('back'), { onClick: () => live.leave() })], ['hueco', () => globo],
      others.length ? ['avisar', () => botonEl('Avisar de este dibujo', [icon('bandera', { size: null }), 'Avisar'], { cls: 'con-texto', onClick: avisar })] : null,
      ['ayuda', () => botonEl('Cómo se juega', '?', { onClick: ayuda })],
      emotes ? [`gestos:${moment.solo ?? ''}`, () => { const b = botonEl(moment.solo ? 'Dar ánimos' : 'Emotes y frases', h('span.emoji', '😄'), { cls: 'es-gesto', onClick: gestos }); b.setAttribute('aria-expanded', 'false'); return b; }] : null,
    ]);
    if (emotes) panel?.el.update(moment); else cierraPanel();
    const { who, ...plain } = turno;
    areas.turno.set([[`turno:${JSON.stringify([plain, who?.id, flash?.key])}`, () => turnoEl({ ...plain, art: plain.art?.() ?? null, cara: who ? caraEl(who) : null })]]);

    /* la hoja */
    const cartel = cartelDe(v), right = cartel?.kind === 'bien', wonTeam = s.phase === 'draw' || !right || !v.teams ? null : s.got.length ? v.P[s.got[0]].k : s.turn;
    const mirar = { cartel, done: s.phase !== 'draw', won: wonTeam, fiesta: right && (!v.teams || s.turn === v.mine || v.mine === null) };
    areas.hoja.set([{
      antes: () => [`antes:${cardKey()}`, antesPieza],
      camino: () => [`camino:${anim ? `dado:${s.n}` : s.n}:${v.alive.length}:${v.alive.map((t) => t.at)}`, () => caminoPieza(anim?.die ?? null)],
      taller: () => [`taller:${s.n}`, () => (s.phase === 'draw' ? tallerPieza('¡Todos a la vez!', 'Los dibujos se ven al acabar') : tallerPieza(turno.title, turno.line))],
      dibuja: () => [`lienzo:${v.sheet}`, () => lienzoPieza(v.sheet), { locked: v.paused || v.resting }],
      todos: () => [`laminas:${s.n}:${v.sheets.length}`, () => laminaPieza(v.sheets), mirar],
    }[one]?.() ?? [`laminas:${s.n}:${v.sheet}`, () => laminaPieza([{ id: v.sheet, seat: v.drawer }]), mirar]]);
    tapa(cortina());

    /* al lado y debajo */
    const lado = lateral(one);
    areas.tira.set(['camino', 'dibuja'].includes(one) ? [] : [tira()]);
    areas.medio.set(lado.medio); areas.pie.set(lado.pie);
    el.classList.toggle('es-deja', Boolean(answer && respuesta()));

    if (fresh) { scene = key; guardUntil = Date.now() + GUARD_MS; congela(); foco(true); }
    tick(); dice(turno, cartel);
  }

  function lateral(one) {
    const { s, you, me } = v, D = v.drawer ?? s.drawers[0], medio = [], pie = [], type = [`tipo:${s.type}:${s.all}`, () => tipo(s.all)];
    if (one === 'antes') {
      const list = (v.teams ? v.mates : v.near.map((p) => p.seat).filter((seat) => seat !== me)).map((seat) => v.P[seat]);
      medio.push([`lo-van:${list.map((p) => p.id)}`, () => h('section.dib-equipo-panel', { class: { 'es-muchos': list.length > 3 } }, h('h2', list.length > 1 ? 'Lo van a adivinar' : 'Lo va a adivinar'), h('ul', list.map((p) => h('li', caraEl(p), h('b', p.name)))))]);
      pie.push(['nota', () => h('p.dib-nota', icon('ojo', { size: 26 }), h('span', 'Solo la ves tú. ', h('span.es-teclado', 'Con ', h('kbd', 'Espacio'), ' también se enseña y se tapa.')))]);
    } else if (one === 'camino') {
      const die = anim?.die ?? (s.die && s.die.team === s.turn && s.run?.team === s.turn && s.die.to === v.T[s.turn]?.at ? s.die : null);
      medio.push(equipos());
      pie.push([`salio:${JSON.stringify(die)}:${s.type}:${s.all}`, () => (die ? h('section.dib-salio', dadoEl(die.n), h('p', h('b', `¡Un ${die.n}!`), h('span', die.to >= s.len ? `¡${v.T[die.team].name} están en el marco!` : `${v.T[die.team].name} van a la casilla ${die.to}`)), s.phase === 'end' ? null : tipo(s.all)) : h('section.dib-salio.es-solo', tipo(s.all)))]);
    } else if (one === 'taller') {
      medio.push(type);
      if (s.phase === 'draw') medio.push(equipos()); else medio.push([`corro-antes:${s.n}`, () => { const list = v.near.filter((p) => !s.drawers.includes(p.seat)); return h('section.dib-equipo-panel', { class: { 'es-muchos': list.length > 3 } }, h('h2', v.duo ? 'Lo adivina' : 'Lo van a adivinar'), h('ul', list.map((p) => h('li', caraEl(p), h('b', p.name))))); }]);
    } else if (one === 'dibuja') {
      medio.push([`tarjeta:${cardKey()}`, () => { const key = cardKey(), c = tarjetaEl({ card: s.word, ...tipoDe(), onShow: () => { if (seenCard === key) return; seenCard = key; voice.say(`Tu palabra: ${v.s.word.w}.`); pinta(); } }); return { ...c, card: c, update: () => c.el.classList.toggle('es-nueva', sinVer()) }; }]);
      if (!v.aloud) medio.push(dicho({ title: v.duo ? `Lo que va diciendo ${v.name(1 - me)}` : v.teams ? 'Lo que va diciendo tu equipo' : 'Lo que van diciendo', empty: 'Aquí sale lo que vayan diciendo.' }));
      if (v.aloud) pie.push(['tienen', () => { const l = latienenEl({ onYes: () => { areas.hoja.all()[0]?.lienzo?.flush(); act('claim').then((r) => { if (r?.ok === false) show('Primero, haz tu dibujo.'); }); }, onUndo: () => act('undo') }); return { el: l.el, yes: l.el.querySelector('[data-act="tienen"]'), update({ done, can }) { l.dicho(done); this.yes.disabled = !can; } }; }, { done: you.can.undo !== null && deshacer(), can: (you.can.claim || (areas.hoja.all()[0]?.inked && !s.claims.includes(me))) && !v.paused }]);
      if (v.duo) pie.push(['paso', () => { const b = Button({ label: 'Paso, otra', icon: 'siguiente', size: 'lg', variant: 'secondary', block: true, sound: null, dataset: { act: 'paso' }, onClick: () => { b.setDisabled(true); act('pass').then(() => pinta()); } }); return { el: b, update: ({ n, off }) => { if (b.dataset.n !== n) b.dataset.n = n; b.setDisabled(off); } }; }, { n: String(s.n), off: v.paused || !you.can.pass }]);
    } else if (one === 'adivina') {
      const quitado = you.pencil === false;
      if (v.aloud) medio.push(type, ['voz', () => nota('Dilo en voz alta', `Cuando sea, ${v.name(D)} lo marca.`)]);
      else medio.push(dicho({ key: String(quitado), tipo: quitado ? nota('Ahora, a adivinar', 'Tu profe te ha quitado el lápiz por ahora.') : tipo(s.all), ...(v.duo && { title: 'Lo que has dicho' }), ...(s.mode === 'all' && { title: 'Lo que se va diciendo' }) }));
      if (v.guess) pie.push(respuesta(), decirPieza(false));
    } else if (one === 'espera') {
      if (s.mode === 'all') medio.push(dicho({ tipo: tipo(), title: 'Lo que se va diciendo' })); else medio.push(type);
      if (you?.got) medio.push(['tengo', () => nota('¡La tienes!', 'A ver quién más la pilla. Sin dar pistas.', 'es-bien', caraEl(v.P[me]))]);
      else if (you?.secret) medio.push(['secreto-bien', () => nota('¡Sí! La tienes', 'Guárdala en secreto hasta que acabe.', 'es-bien', caraEl(v.P[me]))]);
      else if (you?.knows) medio.push(['sabes', () => nota('Ya sabes la palabra', 'La has visto antes: esta vez, sin dar pistas.')]);
      else if (v.guess) medio.push(['secreto', () => nota('¿Ya sabes qué es?', 'Dila en secreto. Solo lo ves tú y no mueve la ficha.')]);
      else if (v.teams) medio.push(equipos());
      if (v.guess) pie.push(respuesta(), decirPieza(true));
    } else if (one === 'ensena' || one === 'todos') {
      const mine = v.mine !== null && s.turn === v.mine, sabia = Boolean(you) && (s.also.includes(me) || you.secret), bien = sabia ? ['sabias', () => nota('¡Tú la sabías!', 'La has dicho en secreto. ¡Buen ojo!', 'es-bien', caraEl(v.P[me]))] : null;
      if (s.phase === 'roll') {
        if (one === 'todos') medio.push(bien, equipos({ corto: true })); else medio.push(bien, [`dado:${mine}`, () => h('section.dib-dado-caja', h('span.dib-dado-caja__d', dadoEl(6)), h('p', h('b', mine ? '¡A tirar el dado!' : `Tiran ${v.T[s.turn].name}`), h('small', mine ? 'Avanzáis lo que salga.' : 'Su ficha avanza lo que salga.')))]);
        if (you?.can.roll) pie.push(['tirar', () => { const b = Button({ label: 'Tirar el dado', size: 'xl', shine: true, block: true, sound: null, dataset: { act: 'tirar' }, onClick: () => { if (Date.now() < guardUntil) return; b.setDisabled(true); act('roll').then(() => pinta()); } }); return { el: b, update: (off) => b.setDisabled(off) }; }, v.paused]);
        if (you?.can.undo !== null && you && deshacer()) pie.push(['deshacer', () => Button({ label: 'Deshacer', icon: 'recargar', size: 'lg', variant: 'secondary', block: true, sound: null, dataset: { act: 'deshacer-tienen' }, onClick: () => act('undo') })]);
      } else {
        medio.push(bien);
        if (one === 'todos') medio.push(equipos({ corto: true }));
        else if (s.phase === 'draw') medio.push(equipos());
        else if (!v.aloud) medio.push(dicho({ key: 'fin', title: v.teams ? (mine ? 'Tu equipo ha dicho' : `${v.T[v.P[D].k]?.name ?? 'El equipo'} han dicho`) : v.duo && D !== me ? 'Lo que has dicho' : v.duo ? `Lo que ha dicho ${v.name(1 - me)}` : 'Lo que se ha dicho', empty: 'Esta vez no se ha dicho nada.' }));
        else medio.push(v.teams ? equipos() : type);
      }
    }
    if (v.s.clue?.boxes && v.guess && you.how !== 'tiles') medio.push([`pista:${JSON.stringify([s.clue.boxes, s.clue.first])}`, () => pistaEl(s.clue)]);
    return { medio, pie };
  }
  /** Aún estoy a tiempo de deshacer «¡La tienen!». Al cerrarse ese rato no llega ningún mensaje. */
  const deshacer = () => v.room.windows.some((w) => w.key.startsWith('undo') && w.seat === v.me && w.until > now()) || v.room.windows.some((w) => w.key.startsWith('claim') && w.seat === v.me && w.until > now());

  /* ═════════ las cortinas: solo tapan la lámina ═════════ */

  /** Me toca dibujar y no he mirado la palabra: se me pasó el rato de mirarla, a dúo ha salido otra, o me han pasado el lápiz. */
  const sinVer = () => v.drawing && v.s.phase === 'draw' && seenCard !== cardKey();
  let curtain = { key: '', el: null, on: null };
  function cortina() {
    const { room } = v;
    if (v.paused) {
      if (v.stopped) return ['profe', () => cortinaEl({ art: icon('pausa', { size: null }), title: '¡Mirad al profe!', text: 'La partida os espera. Seguís donde estabais.' })];
      const list = faltan(v), names = listText(list.map((p) => p.name)), can = v.you && room.alone && list.length && now() >= room.alone.canFinishAt && now() >= snooze;
      if (can) return [`solos:${names}`, () => cortinaEl({ art: icon('pausa', { size: null }), title: `${names} no ${list.length > 1 ? 'están' : 'está'}. ¿${list.length > 1 ? 'Les' : 'Le'} esperas?`, text: 'Lo que habéis hecho cuenta igual.', button: h('span.dib-solos', Button({ label: 'Esperar un poco más', size: 'md', sound: null, dataset: { act: 'esperar' }, onClick: () => { snooze = now() + TABLE_TIMES.aloneFinishMs; pinta(); } }), Button({ label: 'Terminar aquí', size: 'md', variant: 'info', sound: null, dataset: { act: 'terminar' }, onClick: () => Promise.resolve(live.finish()).catch(() => {}) })) })];
      return [`espera:${names}`, () => cortinaEl({ art: icon('pausa', { size: null }), title: list.length ? `Esperamos a ${names}` : 'Mesa en pausa', text: 'El reloj está parado. Seguimos enseguida.' })];
    }
    if (sinVer()) {
      const done = justDone?.n === v.s.n ? `¡Sí! Era ${justDone.word.toUpperCase()}.` : '';
      return [`mira:${cardKey()}`, () => cortinaEl({ art: icon('ojo', { size: null }), title: done || (v.duo && v.s.hits[0] + v.s.hits[1] ? '¡Otra palabra!' : 'Primero, mira tu palabra'), text: done ? 'Ahora, mira tu palabra nueva.' : 'Luego, ¡a dibujar!', button: Button({ label: 'Ver mi palabra', icon: 'ojo', size: 'xl', shine: true, sound: null, dataset: { act: 'ver-palabra' }, onClick: () => { tarjeta()?.show(); foco(true); } }) })];
    }
    if (now() < halted && !v.drawing && ['look', 'draw'].includes(v.s.phase)) return ['anulado', () => cortinaEl({ art: reglaEl('dibujo'), title: 'Este no vale. ¡Otro!', text: v.teams && v.s.turn !== null ? (v.s.turn === v.mine ? 'Sigue tu equipo, con otra palabra.' : `Siguen ${v.T[v.s.turn].name}, con otra palabra.`) : 'Seguimos con otra palabra.' })];
    return null;
  }
  function tapa(want) {
    const on = areas.hoja.el.firstElementChild, key = want?.[0] ?? '';
    if (curtain.key === key && curtain.on === on) return;
    const had = curtain.el?.contains(document.activeElement);
    curtain.el?.remove(); curtain.on?.classList.remove('con-cortina'); curtain = { key, el: want ? want[1]() : null, on };
    if (curtain.el) { curtain.el.classList.add('es-mesa'); on.append(curtain.el); on.classList.add('con-cortina'); }
    if (had) foco();
  }
  /** Descansar: no ha contestado en un buen rato. Un toque, o cualquier tecla en el botón, y vuelve. */
  let nap = null;
  function descanso() {
    if (v.resting === Boolean(nap)) return;
    if (!v.resting) { nap.remove(); nap = null; foco(); return; }
    const back = Button({ label: 'Volver a jugar', icon: 'jugar', size: 'xl', shine: true, sound: null, dataset: { act: 'volver' }, onClick: () => { back.setDisabled(true); Promise.resolve(live.here()).then((r) => { if (r?.t === 'tb_room') update(r); }, () => back.setDisabled(false)); } });
    nap = h('div.dib-descanso', { role: 'group', aria: { label: 'Descansando' } }, cortinaEl({ art: icon('pausa', { size: null }), title: 'Descansando', text: 'Toca para volver a jugar.', button: back }));
    el.append(nap); back.focus({ preventScroll: true });
  }

  /* ═════════ la hoja, quieta ═════════ */

  /** Fuera de la forma `ancha`, la hoja comparte columna con lo demás: mientras se dibuja, las filas se quedan como estaban al empezar. */
  function congela() {
    el.style.removeProperty('grid-template-rows');
    const medio = areas.medio.el, answers = el.dataset.forma === 'ancha' ? 'pie' : !medio.hidden && medio.clientHeight > 110 ? 'medio' : 'turno';
    if (el.dataset.deja !== answers) el.dataset.deja = answers;
    if (el.dataset.forma !== 'ancha' && v?.s.phase === 'draw') el.style.gridTemplateRows = getComputedStyle(el).gridTemplateRows;
  }
  offs.push(encajar(el));
  let size = '';
  const sizes = new ResizeObserver(() => { const s = `${el.clientWidth}×${el.clientHeight}`; if (s === size) return; size = s; congela(); });
  sizes.observe(el);

  /* ═════════ el foco ═════════ */

  const touch = () => window.matchMedia?.('(hover: none)').matches;
  /** Al cambiar de momento, el foco va a lo que hay que hacer. Con algo abierto encima, no se toca. */
  function foco(fresh = false) {
    if (anyModalOpen() || panel || nap) return;
    const lost = !document.activeElement || document.activeElement === document.body || document.activeElement === host || !document.activeElement.isConnected;
    if (!fresh && !lost) return;
    const pie = areas.pie.all(), input = pie.find((p) => p.input)?.input, one = el.dataset.escena, card = tarjeta();
    const to = one === 'antes' ? (seenCard === cardKey() ? areas.hoja.all()[0]?.go : card?.el) : one === 'dibuja' ? card?.el : one === 'adivina' ? input : one === 'espera' && !touch() ? input : one === 'ensena' || one === 'todos' ? pie.find((p) => p.el.dataset?.act === 'tirar')?.el : null;
    if (to && !to.disabled) to.focus({ preventScroll: true }); else if (lost) host.focus({ preventScroll: true });
  }
  const tarjeta = () => areas.medio.all().find((p) => p.card)?.card ?? areas.hoja.all()[0]?.card ?? null;
  offs.push(mesaKeys({ card: () => (nap ? null : tarjeta()), input: () => areas.pie.all().find((p) => p.input)?.input, tiles: () => (v?.paused ? null : areas.pie.all().find((p) => p.tiles)?.tiles), closePanel: cierraPanel }));

  /* ═════════ decir ═════════ */

  function contesta(why, word) { answer = { n: v.s.n, why, word, id: answerN += 1 }; el.classList.remove('es-pasada'); clearTimeout(answerTimer); answerTimer = setTimeout(() => el.classList.add('es-pasada'), ANSWER_MS); }
  /** Devuelve false si no se ha mandado: lo escrito se queda. */
  function decir(text) {
    if (v.paused || !v.guess) return false;
    clearTimeout(heldTimer); held = null; typed = text;
    manda(text, v.s.n);
    return true;
  }
  async function manda(text, n) {
    const before = answerN;
    let r = null;
    try { r = await live.act({ type: 'guess', n, text }); } catch (e) {
      if (dead) return;
      const input = areas.pie.all().find((p) => p.input)?.input;      // no ha llegado: que no tenga que escribirla otra vez
      if (input && !input.value && v.s.n === n) input.value = text;
      if (e?.code && !['late', 'not_now', 'rate_limited'].includes(e.code)) show('No ha llegado. Prueba otra vez.');
      return;
    }
    if (dead || !r || v.s.n !== n || v.s.phase !== 'draw') return;
    if (r.ok === false) { if (r.why === 'fast') { held = { text, n }; clearTimeout(heldTimer); heldTimer = setTimeout(() => { const again = held; held = null; if (again && v.s.n === n && v.guess) manda(again.text, n); }, (r.wait ?? 800) + 30); } return; }
    if (r.t === 'tb_room' || answerN !== before) return;     // ya ha llegado con la instantánea
    if (r.verdict === 'right' && r.secret) { secretN = n; v = vista(v.room); dibSfx.play('acierto'); }
    contesta(r.verdict === 'right' ? 'right' : r.why ?? r.verdict ?? 'no', text);
    voice.say(answer.why === 'right' ? '¡Sí! La tienes.' : fraseDe(answer));
    pinta();
  }
  const fraseDe = ({ why, word }) => { const node = respuestaEl(why, word); return `${node.querySelector('b').textContent} ${word ? `Has dicho: ${word}.` : ''}`; };

  /* ═════════ ventanitas ═════════ */

  /** Los dibujos de otra persona que tengo delante. */
  function visibles() {
    if (!v || anim || !['draw', 'roll', 'show'].includes(v.s.phase) || el.dataset.escena === 'taller') return [];
    return (v.s.all && (v.s.phase !== 'draw' || !v.you) ? v.sheets : v.sheet && !(v.s.phase === 'draw' && v.drawing) ? [{ id: v.sheet, seat: v.drawer }] : []).filter((x) => x.seat !== v.me);
  }
  /** Al cerrar una ventana, el foco vuelve a donde estaba al abrirla: a quien adivina, que sea al hueco de escribir y no al botón. */
  const alHueco = () => { if (v.guess && !touch()) areas.pie.all().find((p) => p.input)?.input.focus({ preventScroll: true }); };
  function avisar() {
    const sheets = visibles().map((x) => ({ id: x.id, name: `El de ${v.teams && v.s.all ? v.T[v.P[x.seat].k].name : v.name(x.seat)}` }));
    if (!sheets.length || modal) return;
    cierraPanel(); alHueco();
    modal = abrirAvisar({
      sheets, letters: v.s.phase === 'draw' && Boolean(v.you), onClose: () => { modal = null; foco(); },
      onLetters: () => act('letters').then((r) => { if (r && r.ok !== false) show('¡Gracias! Se lo decimos.'); else if (r?.why === 'not_now') show('Ya se lo hemos dicho.'); }),
      onTell: (id) => {
        if (v.room.draw?.you?.tells === 0) { show('Ya has avisado varias veces. Díselo a tu profe.', 5000); return; }
        told.add(id); pinta();                               // se tapa ya: es para no seguir viéndolo
        Promise.resolve(live.tell(id)).then((r) => { if (r?.why === 'enough') show('Ya has avisado varias veces. Díselo a tu profe.', 5000); else voice.say('¡Gracias por avisar! Tu profe lo va a mirar.'); }, () => { told.delete(id); pinta(); show('No ha llegado. Prueba otra vez.'); });
      },
    });
  }
  function ayuda() {
    if (modal) return;
    cierraPanel(); alHueco();
    const seated = Boolean(v.you), fail = (r) => { if (!r || r.ok === false) show('Ahora no se puede.'); };
    modal = abrirAyuda({
      v, sound: dibSfx.on, onSound: (on) => { dibSfx.set(on); dibSfx.play('toca'); }, onClose: () => { modal = null; foco(); },
      tiles: v.you?.how === 'tiles', onTiles: seated && !v.aloud && (v.you.how === 'tiles' || v.room.draw?.you?.tiles) ? (on) => act('how', { how: on ? 'tiles' : 'write' }).then(fail) : null,
      draws: v.you?.draws, onDraws: seated && v.you.pencil && !v.duo ? (on) => act('draws', { on }).then(fail) : null,
    });
  }
  /**
   * El de la rueda. A quien acaba de pillar la palabra en secreto no le llega instantánea, para que nadie lo note: hasta la siguiente se cuenta aquí (docs/EMOTES.md §8).
   * Un servidor anterior no lo manda, y tiene la misma regla.
   */
  function momento() {
    const { you, s: { phase } } = v, knows = phase === 'draw' && you && (you.got || you.secret || you.knows);
    if (!you || you.secret && knows) return { solo: 'nada' };
    return v.room.you.moment ?? (v.drawing || knows ? { solo: 'nada' } : phase === 'roll' ? {} : { solo: 'animos' });
  }
  const mandaEmote = (...what) => { Promise.resolve(live.emote(...what)).catch((err) => err?.message && show(err.message)); };
  function gestos(e) {
    if (panel) { cierraPanel(); return; }
    const button = e.currentTarget, people = v.near.filter((p) => p.seat !== v.me);
    panel = { button, el: gestosEl({ moment: momento(), now, people, muted, emote: (...what) => { cierraPanel(); mandaEmote(...what); }, onMute: (p, on) => { if (on) { muted.add(p.id); globos.clearAll(); } else muted.delete(p.id); Promise.resolve(live.mute(p.id, on)).catch(() => {}); } }) };
    button.setAttribute('aria-expanded', 'true');
    el.append(panel.el); panel.el.querySelector('button').focus({ preventScroll: true });
  }
  function cierraPanel() {
    if (!panel) return false;
    const { el: box, button } = panel, had = box.contains(document.activeElement);
    panel = null; box.destroy(); button.setAttribute('aria-expanded', 'false');
    if (had) { if (button.isConnected && el.dataset.escena !== 'adivina') button.focus({ preventScroll: true }); else foco(); if (document.activeElement === document.body) foco(); }
    return true;
  }
  offs.push(on(document, 'pointerdown', (e) => { if (panel && !panel.el.contains(e.target) && !panel.button.contains(e.target)) cierraPanel(); }));

  const quien = (id) => { const p = v?.room.people.find((x) => x.id === id) ?? v?.room.watching?.find?.((x) => x.id === id); return v?.P[p?.seat] ?? p; };
  const globos = emoteBubbles({
    one: true, named: true, ms: GLOBO_MS, muted: (id) => !quien(id) || muted.has(id), me: () => v?.room.you.id, name: (id) => quien(id)?.name, moment: () => (v?.you ? momento() : null), clap: (to) => tableSends(mandaEmote).onEmote({ ...CLAP, to }),
    avoid: '.dib__hoja, .dib__turno, .dib__medio > *, .dib__pie, .dib-gestos', anchor: () => globo, make: (text, kind, id) => globoEl(quien(id), text, kind),
  });
  let emotesOn = true;
  offs.push(emotesSwitch((yes) => { emotesOn = yes; if (v) pinta(); }));

  /* ═════════ el reloj ═════════ */

  function tick() {
    if (!v || dead) return;
    const { clock } = v.room, t = now(), piece = areas.turno.all()[0];
    if (anim && t >= anim.until) { anim = null; pinta(); return; }
    if (flash && t >= flash.until) { flash = null; pinta(); return; }
    if (halted && t >= halted) { halted = 0; pinta(); return; }
    if (clock?.endsAt && ['look', 'draw'].includes(v.s.phase) && piece?.reloj) {
      const left = Math.max(0, Math.min(clock.ms, clock.endsAt - t)) / 1000, total = totalOf(clock);
      piece.reloj(left, total);
      if (v.s.phase === 'draw') for (const s of SPOKEN) if (left <= s && left > s - 3 && total > s * 2 && spoken !== `${v.s.n}:${s}`) { spoken = `${v.s.n}:${s}`; voice.say(`Quedan ${s} segundos.`); }
    }
    const idle = v.drawing && !v.paused && v.s.phase === 'draw' ? v.room.windows.find((w) => w.key.startsWith('idle') && w.seat === v.me) : null;
    if (idle && idle.until - t < IDLE_WARN_MS && idle.until > t && idleSaid !== idle.key && !areas.hoja.all()[0]?.lienzo?.drawing.log) { idleSaid = idle.key; show(sinVer() ? 'Toca tu palabra para verla. Si no, el lápiz pasa a otra persona.' : '¡Empieza tu dibujo! Si no, el lápiz pasa a otra persona.', 6000); }
    if (v.room.alone && v.paused) tapa(cortina());
    const undo = areas.pie.get('tienen') ?? areas.pie.get('deshacer'); if (undo && v.you?.can.undo !== null && !deshacer() && !undo.gone) { undo.gone = true; pinta(); }
  }
  /** Lo que dura el reloj entero. Tras una pausa, `ms` es lo que quedaba: el lápiz sigue por donde iba. */
  let whole = { key: '', ms: 0 };
  function totalOf({ ms }) { const key = `${v.duo ? 'duo' : v.s.n}:${v.s.phase}:${v.duo ? v.s.drawers[0] : ''}`; if (whole.key !== key) whole = { key, ms }; whole.ms = Math.max(whole.ms, ms); return whole.ms / 1000; }
  const timer = setInterval(tick, TICK_MS);

  /* ═════════ lo que se oye ═════════ */

  /** Un aviso por cosa que pasa: el turno cuando cambia, y cuál era cuando se sabe. */
  function dice(turno, cartel) {
    const turn = `${turno.title}|${turno.line}|${v.s.n}`, sign = cartel ? `${v.s.n}:${cartel.word}` : '', out = [], point = (text) => (!text || /[.!?]$/.test(text) ? text : `${text}.`);
    const news = Boolean(sign) && sign !== lastCartel;
    if (news) out.push(`${cartel.title} ${cartel.word}.`, point(cartel.line));
    lastCartel = sign;
    if (turn !== lastTurn) {
      out.push(point(turno.title), news ? '' : point(turno.line), point(turno.luego));      // con el cartel, quién la ha acertado ya está dicho
      const key = `${v.s.n}:${v.s.phase}`;
      if (turno.mio && soundSeen !== key && ['look', 'draw'].includes(v.s.phase) && !(v.s.phase === 'draw' && v.drawing)) { soundSeen = key; dibSfx.play('toca'); }
    }
    lastTurn = turn;
    if (out.length) voice.say(out.filter(Boolean).join(' '));
  }

  function sucesos(events) {
    for (const e of events) {
      switch (e.t) {
        case 'guess': case 'try':
          if (e.seat === v.me && v.me !== null) { if (e.verdict) { contesta(e.why ?? e.verdict, typed); voice.say(fraseDe(answer)); } } else if (e.word) voice.say(`${v.name(e.seat)}: ${e.word}.`);
          break;
        case 'got': if (e.seat === v.me) { contesta('right', ''); dibSfx.play('acierto'); } else voice.say(`${v.name(e.seat)} ya la tiene.`); break;      // lo mío lo dice el turno: «¡La tienes!»
        case 'right': dibSfx.play('acierto'); if (v.duo) { if (v.drawing) justDone = { n: v.s.n, word: e.word }; else show(`¡Sí! Era ${e.word}.`); } break;
        case 'show': if (!e.ok) dibSfx.play('tiempo'); break;
        case 'letters': flash = { key: `letras:${Date.now()}`, until: now() + LETTERS_MS, turno: { que: 'dibuja', title: '¡Sin letras!', line: 'Bórralas y sigue: solo dibujos', art: () => reglaEl('letras') } }; dibSfx.play('letras'); break;
        case 'roll': dibSfx.play('dado'); voice.say(`Ha salido un ${e.n}. ${v.T[e.team].name} ${e.to >= v.s.len ? 'están en el marco' : `van a la casilla ${e.to}`}.`); if (!calm()) anim = { die: e, until: now() + Math.max(v.room.animMs ?? 0, 900 + 180 * (e.to - e.from)) }; break;
        case 'halt': halted = now() + HALT_MS; if (v.drawing) show('Este no vale. ¡Otro!'); else voice.say('Este no vale. ¡Otro!'); break;
        case 'change': case 'turn': case 'deal': case 'draw': break;
        default: show(sucesoDe(e, v));
      }
    }
  }

  /* ═════════ lo que llega ═════════ */

  function vista(room) { const out = leer(room); if (secretN === out.s.n && out.s.phase === 'draw' && out.you) { out.s.you = out.you = { ...out.you, secret: true, can: { ...out.you.can, guess: null } }; out.guess = null; } return out; }
  function update(room) {
    if (dead || !room?.state || room.phase === 'finished') return;
    skew = Math.max(skew, room.now - Date.now());
    const before = v, wasStopped = v?.stopped, n = v?.s.n;
    v = vista(room);
    if (!before && v.drawing && v.s.phase === 'draw') seenCard = cardKey();      // ha recargado mientras dibujaba: su dibujo, sin nada delante
    for (const id of room.you.muted ?? []) muted.add(id);
    if (n !== v.s.n) { answer = null; flash = null; if (!v.duo) told = new Set(); }
    if (anim && v.s.phase === 'draw') anim = null;
    if (before) sucesos(room.events ?? []);
    if (v.stopped && !wasStopped) dibSfx.play('profe');
    document.documentElement.classList.toggle('sin-atras', v.drawing && v.s.phase === 'draw');
    pinta(); descanso();
  }
  /** El último dibujo y cuál era; si se ha llegado al marco, la ficha hasta el final. */
  function end(room) {
    if (dead) return Promise.resolve();
    const was = v?.s.phase, last = room.state.log?.at(-1) ?? null, roll = (room.events ?? []).find((e) => e.t === 'roll'), seen = last && last.n === room.state.n && room.state.word && ['draw', 'roll', 'show'].includes(was);
    skew = Math.max(skew, room.now - Date.now());
    modal?.close(); cierraPanel(); aviso.hide(); document.documentElement.classList.remove('sin-atras');
    v = { ...vista(room), right: Boolean(last?.ok) }; anim = null; flash = null; halted = 0;
    if (!seen && !roll) { pinta(); return wait(500); }
    if (roll) { dibSfx.play('dado'); const ms = Math.max(room.animMs ?? 0, 900 + 180 * (roll.to - roll.from)); anim = { die: roll, until: now() + (calm() ? 1200 : ms + 1500) }; const until = anim.until; pinta(); setTimeout(() => { if (!dead) dibSfx.play('marco'); }, calm() ? 0 : ms); return wait(until - now()); }
    dibSfx.play(v.right ? 'acierto' : 'tiempo'); pinta();
    return wait(calm() ? LAST_QUIET_MS : LAST_MS);
  }
  let release = null, releaseTimer = 0;
  const wait = (ms) => new Promise((done) => { release = done; releaseTimer = setTimeout(done, Math.max(0, ms - 60)); });

  return {
    update, end, emote: (msg) => { globos.show(msg); },
    destroy() {
      dead = true; clearInterval(timer); clearTimeout(answerTimer); clearTimeout(heldTimer); globos.destroy(); panel?.el.destroy(); clearTimeout(releaseTimer); release?.();
      modal?.close(); offs.forEach((off) => off?.()); sizes.disconnect(); aviso.hide(); voice.stop();
      for (const a of Object.values(areas)) a.destroy();
      red.destroy(); document.documentElement.classList.remove('sin-atras'); el.remove();
    },
  };
}
