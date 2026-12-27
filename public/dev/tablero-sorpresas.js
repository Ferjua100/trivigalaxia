// TriviGalaxia · «El Gran Viaje» · LAS TRES SORPRESAS sobre el tablero (/dev/tablero-sorpresas.html), sin servidor.
// Página de desarrollo: cada botón hace el suceso con las funciones de verdad (shared/tablero/mecanicas.js), como lo haría el servidor, y se lo da a
// la sorpresa. Tocar una casilla con el ratón (o pasar por encima) enseña a dónde te llevaría si acabaras el turno ahí.
//   ?mapa=estelar|solar|juguete · ?planetas=3|4|6 · ?jugadores=2..6 · ?pie=1 (de pie; si no, según la ventana) · ?limpio=1 (solo el mapa) · ?calma=1 · ?contraste=1 · ?grande=1
//   ?casillas=21,21,5     dónde empieza cada ficha · ?emblemas=historia+records,,oceanos   lo que tiene cada una · ?giro=0-7 · ?girara=2|3|4 · ?palanca=derecha · ?jugado=2 (cuántos han jugado ya la ronda) · ?ultima=1 · ?apagada=1
// Para las capturas y las pruebas automáticas: globalThis.__sorpresas
import { loadMap, isMap, boardLayout, boardSpec, boardEl, boardCamera, tripPacks, PLAYER_STYLES } from '/js/art/tablero.js';
import { mountSurprise } from '/js/art/tablero/sorpresas/index.js';
import { sfx } from '/js/audio/sfx.js';
import { mechanicOf, startTrip, spinOrbit, moveTrain, setLever, leverSides, trainPath, LEVERS, whaleStops, specAt } from '/shared/tablero/mecanicas.js';
import { eventMs } from '/shared/tablero/online.js';

const h = (tag, props, kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props ?? {})) { if (v == null || v === false) continue; if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); } e.append(...[].concat(kids ?? []).filter(Boolean)); return e; };
const PACKS = { 6: ['historia', 'oceanos', 'records', 'deportes', 'geometria', 'cuerpo'], 4: ['historia', 'oceanos', 'records', 'cuerpo'], 3: ['oceanos', 'records', 'geometria'] };
const CAST = [['Vega', 'zip'], ['Leo', 'dino'], ['Nora', 'astro'], ['Hugo', 'mago'], ['Irene', 'rayo'], ['Sami', 'pompa']];
/** Lo que durarán los sucesos del tren cuando ANIM lo diga (UNION.md): hasta entonces, eventMs() cuenta los del tren de antes. */
const TREN = { tren: (e) => (e.moves.length ? 8000 : 2600) + (e.first ? 3400 : 0), palanca: () => 1400 };
const WHERE = { estelar: [2, 9, 17, 24, 30, 5], solar: [21, 24, 26, 9, 21, 29], juguete: [17, 26, 18, 9, 0, 13] };

async function mount(host) {
  const q = new URLSearchParams(location.search), root = document.documentElement;
  if (q.get('contraste') === '1') root.classList.add('high-contrast');
  if (q.get('grande') === '1') root.classList.add('large-text');
  if (q.get('calma') === '1') root.classList.add('reduce-motion');
  const mapa = isMap(q.get('mapa')) ? q.get('mapa') : 'estelar', n = PACKS[q.get('planetas')] ? +q.get('planetas') : 6, count = Math.min(6, Math.max(1, +q.get('jugadores') || 4)), clean = q.get('limpio') === '1';
  const all = (await (await fetch('/content/packs.manifest.json')).json()).packs, packs = tripPacks(PACKS[n].map((id) => all.find((p) => p.id === id)));
  await loadMap(mapa);
  const vertical = q.has('pie') ? q.get('pie') === '1' : innerHeight > innerWidth;
  const base = boardSpec(boardLayout({ mapa, vertical, planets: n }), packs), cells = q.get('casillas')?.split(',').map(Number) ?? WHERE[mapa], owned = q.get('emblemas')?.split(',') ?? [];
  const players = CAST.slice(0, count).map(([name, avatar], i) => ({ name, avatar, ...PLAYER_STYLES[i], cell: cells[i] ?? base.start, emblems: owned[i] === 'todos' ? packs.map((p) => p.id) : (owned[i] ?? '').split('+').filter(Boolean) }));
  let trip = { ...startTrip({ mapa }, Math.random), round: 2 };
  if (trip.orbit) trip.orbit = { offset: +q.get('giro') || 0, spin: +q.get('girara') || trip.orbit.spin };
  if (trip.train) trip.train = { lever: LEVERS.includes(q.get('palanca')) ? q.get('palanca') : trip.train.lever };
  let played = +(q.get('jugado') ?? count), sides = null, last = q.get('ultima') === '1';
  const mechanic = q.get('apagada') === '1' ? null : mechanicOf(mapa), t0 = performance.now(), board = boardEl(base, { surprise: !!mechanic });
  const map = h('div', { class: 'ts__map' }, [board]), say = h('p', { class: 'ts__say', role: 'status' });
  const bar = h('div', { class: 'ts__bar' }), stage = h('div', { class: 'ts__stage' }, [map, say]);
  map.style.setProperty('--ts-ratio', `${base.W / base.H}`);
  host.replaceChildren(h('div', { class: `ts${clean ? ' ts--limpio' : ''}` }, [bar, stage]));
  board.setTokens(players); board.setTurn(0); board.setGates(false);
  const surprise = await mountSurprise(board, { mechanic, base, trip, players, you: 0, calm: false, stage, played, sound: (name) => sfx.play(name) });
  const cam = boardCamera(stage, board);
  /** En el móvil, la cámara mira el lazo entero mientras el tren da la vuelta. */
  const look = (lever) => { if (base.vertical) cam.set(true).fit(trainPath(lever), { pad: 60 }); };
  const sync = (more) => surprise.update({ trip, players, agenda: null, played, sides, last, ...more });
  sync();
  const mounted = performance.now() - t0;
  /** Un suceso, como llega en game.events: se reproduce y después la partida guarda el resultado. */
  async function run(event, next = {}) {
    const ms = TREN[event.t]?.(event) ?? eventMs(event), from = performance.now();
    say.textContent = '';
    const p = surprise.play(event, { ms });
    say.textContent = event.t === 'tren' ? '' : surprise.tell(event);      // el tren pone su propio cartel
    await p;
    say.textContent = surprise.tell(event);
    for (const m of event.moves ?? []) players[m.player ?? event.moves.indexOf(m)].cell = m.to;
    trip = { ...trip, ...next }; if (cam.on) cam.set(false); board.place(); sync();
    return { ms, took: Math.round(performance.now() - from) };
  }
  const acts = {
    giro: () => { const r = spinOrbit(specAt(base, trip.orbit.offset), trip, players, Math.random); return run({ t: 'giro', spin: trip.orbit.spin, offset: r.trip.orbit.offset, next: r.trip.orbit.spin, moves: r.moves.map((m, player) => ({ player, ...m })) }, { orbit: r.trip.orbit }); },
    tren: (first) => { look(trip.train.lever); played = 0; return run({ t: 'tren', ...(first === true && { first }), ...moveTrain(base, trip.train, players) }); },
    /** Con todos en la vía apagada. */
    vacio: () => { players.forEach((p, i) => { p.cell = (trip.train.lever === 'izquierda' ? 3 : 18) + i * 2; }); board.place(); sync(); return acts.tren(); },
    /** Juega quien sigue: avanza por su lazo y, si ha caído en la vía encendida, se lleva su billete. */
    turno: () => { if (played >= count) played = 0; const p = players[played]; p.cell = trainPath(p.cell > 15 ? 'izquierda' : 'derecha')[(trainPath(p.cell > 15 ? 'izquierda' : 'derecha').indexOf(p.cell) + 3) % 16]; played++; board.setTurn(played % count); board.place(); sync(); },
    /** Los dos botones de quien pasa por el cruce (la partida pone los suyos en la tarjeta de turno, con estas mismas piezas). */
    elegir: async () => {
      const { leverEl, ridesEl } = await import('/js/art/tablero/sorpresas/tren.js'), old = stage.querySelector('.ts__elige');
      if (old) { old.remove(); sides = null; sync(); return; }
      sides = leverSides(base, players, Math.max(0, played - 1)); sync();
      const names = base.vertical ? { izquierda: 'Arriba', derecha: 'Abajo' } : { izquierda: 'Izquierda', derecha: 'Derecha' }, list = h('div', { class: 'ts__elige' }, [h('b', { text: '¿Qué vía se enciende?' }), ...LEVERS.map((x) => h('button', { type: 'button', 'data-lado': x, onpointerenter: () => surprise.aim(x), onfocus: () => surprise.aim(x), onpointerleave: () => surprise.aim(null), onblur: () => surprise.aim(null), onclick: () => { list.remove(); sides = null; if (x !== trip.train.lever) acts.palanca(); else sync(); } }, [leverEl(x, { size: null, vertical: base.vertical }), h('span', null, [h('b', { text: names[x] }), sides[x].length ? ridesEl(base, players, sides[x]) : h('small', { text: 'Por ahora no sube nadie' })])]))]);
      stage.append(list);
    },
    explica: async () => { const old = stage.querySelector('.tb-sor-cartel--explica'); if (old) { old.remove(); return; } const { explainEl } = await import('/js/art/tablero/sorpresas/tren.js'); stage.append(h('div', { class: 'tb-sor-cartel tb-sor-cartel--explica' }, [explainEl({ pack: base.cells[21].pack, player: players[0], vertical: base.vertical })])); },
    ultima: () => { last = !last; sync(); },
    palanca: () => { sfx.play('toggleOn'); const train = setLever(trip.train, LEVERS.find((x) => x !== trip.train.lever)); return run({ t: 'palanca', player: 0, lever: train.lever }, { train }); },
    ballena: (nobody) => run({ t: 'ballena', moves: players.map((p, player) => { const stops = whaleStops(base, p), to = nobody === true || !stops.length ? p.cell : stops[player % stops.length]; return { player, from: p.cell, to, moved: to !== p.cell }; }) }),
  };
  const button = (label, onclick, more) => h('button', { type: 'button', text: label, onclick, ...more });
  bar.append(...[['estelar', 'Estelar'], ['solar', 'Sistema solar'], ['juguete', 'Juguete']].map(([id, name]) => h('a', { href: `?mapa=${id}&planetas=${n}&jugadores=${count}`, text: name, 'aria-current': id === mapa ? 'page' : null })),
    ...(mapa === 'solar' ? [button('¡Gira la órbita!', acts.giro, { class: 'is-main' })] : mapa === 'juguete' ? [button('1 · Juega el siguiente', acts.turno), button('2 · Elegir vía', acts.elegir), button('3 · Mover la palanca', acts.palanca), button('4 · ¡Sale el tren!', acts.tren, { class: 'is-main' }), button('Primera vez', () => acts.tren(true)), button('Sale vacío', acts.vacio), button('Explicación', acts.explica), button('Última ronda', acts.ultima)] : [button('¡Viene la ballena!', acts.ballena, { class: 'is-main' }), button('Pasa sin nadie', () => acts.ballena(true)), button('Avisa de que viene', () => sync({ agenda: 'ballena' }))]),
    button('Saltar al final', () => surprise.finish()), button('Parar', (ev) => { const on = ev.target.getAttribute('aria-pressed') !== 'true'; ev.target.setAttribute('aria-pressed', on); board.pause(on); surprise.pause(on); }),
    ...[3, 4, 6].map((x) => h('a', { href: `?mapa=${mapa}&planetas=${x}&jugadores=${count}`, text: `${x} emblemas`, 'aria-current': x === n ? 'true' : null })), h('a', { href: `?mapa=${mapa}&planetas=${n}&jugadores=${count === 6 ? 2 : count + 1}`, text: `${count} fichas` }), button('Menos movimiento', () => { root.classList.toggle('reduce-motion'); }));
  const near = (ev) => { const b = board.getBoundingClientRect(), x = (ev.clientX - b.left) / b.width * base.W, y = (ev.clientY - b.top) / b.height * base.H, c = base.cells.find((o) => Math.hypot(o.x - x, o.y - y) < o.r); const seen = surprise.preview(c?.id ?? null); if (c) say.textContent = seen?.text ?? ''; };
  stage.addEventListener('pointermove', near); stage.addEventListener('pointerdown', near);
  globalThis.__sorpresas = { board, surprise, cam, base, players, acts, run, sync, mounted, get trip() { return trip; }, set trip(t) { trip = t; } };
}
const host = document.getElementById('sorpresas');
if (host) mount(host).catch((err) => { console.error(err); host.textContent = 'No se pudo dibujar.'; });
