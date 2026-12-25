// TriviGalaxia · «El Gran Viaje» · DEMO de la ELECCIÓN DE MAPA (la usa public/dev/tablero.js antes de montar el tablero).
// Aquí vive solo el «pegamento» de prueba: la pantalla de crear sala de mentira, los votos SIMULADOS de los demás
// jugadores (o de una clase entera) y los trucos para forzar un empate. Las piezas de verdad —las que usará la vista
// real tal cual— están en /js/art/tablero/eleccion.js, y las cuentas, en /js/art/tablero/eleccion-reglas.js.
//
//   ?eleccion=crear|sorteo|voto|fijo   crear (o nada): el flujo entero desde «¿En qué mapa jugáis?» · los demás: directos a esa manera
//   ?clase=1         votación en la PIZARRA de una clase (contador y barra por mapa; votos simulados) · ?clase=alumno: lo que ve cada alumno
//   ?alumnos=31      cuántos alumnos votan (de 2 a 40)        ?segundos=15   lo que dura la votación
//   ?empate=1|todos|nadie   fuerza un empate entre dos mapas, entre todos, o que no vote nadie
//   ?gana=solar      fija lo que decide la suerte (sorteo y desempates); con ?eleccion=fijo, el mapa elegido (va directo a presentarlo)
//   ?parar=recuento|empate|luz|elegido|presentacion      se queda quieta en ese momento (capturas)
import { loadMaps, sceneShell, mapChoiceEl, mapVote, mapDraw, mapReveal, MAP_MODES, VOTE_SECONDS, VOTE_SECONDS_CLASS, VOTE_GRACE_MS, tallyVotes, resolveVote, resolveChoice, drawHops } from '/js/art/tablero/eleccion.js';
import { sfx } from '/js/audio/sfx.js';

const h = (tag, props, kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
  for (const c of [].concat(kids ?? [])) if (c != null && c !== false) e.append(c);
  return e;
};
const button = (label, onclick, cls = 'btn--primary btn--lg') => h('button', { type: 'button', class: `btn ${cls}`, onclick }, [h('span', { class: 'btn__face' }, [h('span', { class: 'btn__label', text: label })])]);
const play = (name, o) => { try { sfx.play(name, o); } catch { /* sin sonido */ } };

/**
 * Lleva la elección de mapa de la demo de principio a fin y devuelve el mapa que ha salido.
 * @param {HTMLElement} host
 * @param {{q:URLSearchParams, players:Array, rnd:Function, clean:boolean, emblems:number}} o
 * @returns {Promise<{mapa:string, modo:string, how:string}>}
 */
export async function elegirMapa(host, { q, players, rnd = Math.random, clean = false, emblems = 6 }) {
  const maps = await loadMaps();
  if (!maps.length) throw new Error('No hay ningún mapa que se pueda cargar.');
  const ids = maps.map((m) => m.id), byId = (id) => maps.find((m) => m.id === id);
  if (maps.length === 1) return { mapa: ids[0], modo: 'fijo', how: 'fijo' };
  const clase = q.get('clase') === '1' ? 'pizarra' : q.get('clase') === 'alumno' ? 'alumno' : null, hold = q.get('parar');
  const forced = ids.includes(q.get('gana')) ? q.get('gana') : null;
  const pupils = Math.min(40, Math.max(2, +q.get('alumnos') || 31));
  let modo = MAP_MODES.includes(q.get('eleccion')) ? q.get('eleccion') : null, mapa = null;

  // ───── la pantalla de crear sala (de mentira): solo lleva la pieza «¿En qué mapa jugáis?» y el botón de seguir ─────
  const crear = (start) => new Promise((res) => {
    const sc = sceneShell('crear', { title: 'El Gran Viaje', sub: clase ? `Clase de prueba · ${pupils} alumnos · a ${emblems} emblemas` : `Sala de ${players[0].name} · ${players.length} jugadores · a ${emblems} emblemas`, label: 'Crear la sala' });
    const choice = mapChoiceEl({ maps, modo: start, clase: !!clase, onChange: () => play('select') });
    sc.main.append(choice);
    sc.foot.append(button('¡Vamos!', () => { play('pop'); res(choice.value); }));
    sc.mount(host);
  });

  // ───── la votación, con los votos de los demás simulados ─────
  function votar() {
    const view = clase ?? 'jugadores', total = view === 'jugadores' ? players.length : pupils;
    const seconds = Math.max(3, +q.get('segundos') || (view === 'jugadores' ? VOTE_SECONDS : VOTE_SECONDS_CLASS));
    const here = view === 'pizarra' ? null : 0;      // el votante de esta pantalla (en la pizarra no vota nadie)
    const voters = Array.from({ length: total }, (_, i) => i), others = voters.filter((i) => i !== here);
    const votes = new Map(), timers = new Set();
    let ended = false, done;
    const closed = new Promise((res) => { done = res; });
    const later = (ms, fn) => { const t = setTimeout(() => { timers.delete(t); if (!ended) fn(); }, ms); timers.add(t); };
    const stopAll = () => { for (const t of timers) clearTimeout(t); timers.clear(); };
    const scene = mapVote(host, {
      maps, players, me: view === 'jugadores' ? 0 : null, view, total, seconds,
      onVote: (id) => { votes.set(0, id); play('select'); sync(); },
      onTimeUp: () => finish(),
      onEndNow: view === 'pizarra' ? () => finish() : null, endLabel: 'Terminar la votación',
    });
    function sync() {
      if (view !== 'jugadores') { const t = tallyVotes(ids, votes); scene.setCounts(t.counts, t.voted, total); }
      if (votes.size >= total) scene.endIn(VOTE_GRACE_MS);      // ya han votado todos: se cierra enseguida (pero aún se puede cambiar)
    }
    function setVote(i, id) {
      if (id == null) votes.delete(i); else votes.set(i, id);
      if (view === 'jugadores') scene.setVote(i, id); else if (i === here) scene.setMine(id);
    }
    async function finish() {
      if (ended) return;
      ended = true; stopAll();
      const result = resolveVote(ids, votes, rnd);
      if (forced && result.drawn && result.leaders.includes(forced)) result.winner = forced;
      play(result.drawn ? 'whoosh' : 'achievement');
      await scene.close(result, { hops: result.drawn ? drawHops(result.leaders, result.winner, rnd) : undefined, onHop: () => play('key'), hold: ['recuento', 'empate', 'elegido'].includes(hold) ? hold : null });
      if (result.drawn) play('achievement');
      scene.destroy();
      done(result);
    }
    /** Truco de prueba: reparte los votos para que haya empate (entre dos mapas o entre todos) o para que no vote nadie, y cierra. */
    function force(kind) {
      if (ended) return;
      stopAll();
      const mine = here != null ? votes.get(here) : null;
      let targets = kind === 'nadie' ? [] : kind === 'todos' ? [...ids] : [mine ?? ids[0], ids.find((id) => id !== (mine ?? ids[0]))];
      if (mine && targets.includes(mine)) targets = [mine, ...targets.filter((id) => id !== mine)];
      targets = targets.slice(0, total);
      const per = targets.length ? Math.floor(total / targets.length) : 0;
      // el votante de esta pantalla conserva su voto si entra en el empate; los demás se reparten a partes iguales
      const order = here != null ? [here, ...voters.filter((i) => i !== here)] : voters;
      order.forEach((i, k) => setVote(i, k < per * targets.length ? targets[k % targets.length] : null));
      if (view !== 'jugadores') { const t = tallyVotes(ids, votes); scene.setCounts(t.counts, t.voted, total); }
      later(900, finish);
    }
    // cada uno tarda lo suyo en decidirse; alguno cambia de idea y alguno no llega a votar
    const weight = ids.map(() => 0.4 + rnd()), sum = weight.reduce((a, b) => a + b, 0);
    const taste = (not) => { for (let tries = 0; tries < 8; tries++) { let x = rnd() * sum, k = 0; while (k < ids.length - 1 && x > weight[k]) x -= weight[k++]; if (ids[k] !== not) return ids[k]; } return ids.find((id) => id !== not); };
    const last = Math.max(1.6, Math.min(seconds - 3.5, view === 'jugadores' ? 9.5 : seconds - 5));
    for (const i of others) {
      const skips = rnd() < (view === 'jugadores' ? 0.1 : 0.07), at = 1.3 + rnd() ** (view === 'jugadores' ? 1 : 1.9) * (last - 1.3), first = taste(null), doubts = view === 'jugadores' && rnd() < 0.25, again = 1.6 + rnd() * 2;
      if (skips) continue;
      later(at * 1000, () => { setVote(i, first); if (view === 'jugadores') play('pop'); sync(); });
      if (doubts && at + again < seconds - 1) later((at + again) * 1000, () => { setVote(i, taste(first)); play('pop'); sync(); });
    }
    scene.start(seconds);
    globalThis.__tableroEleccion = { scene, votes, force, finish };      // a mano para las pruebas automáticas
    if (q.has('empate')) later(1500, () => force(q.get('empate') === 'todos' ? 'todos' : q.get('empate') === 'nadie' ? 'nadie' : 'dos'));
    if (!clean) {
      const dev = (label, fn) => h('button', { class: 'tb-el-dev__btn', type: 'button', onclick: fn, text: label });
      scene.el.append(h('details', { class: 'tb-el-dev' }, [h('summary', { text: 'Trucos' }), h('div', { class: 'tb-el-dev__row' }, [
        dev('Forzar empate', () => force('dos')), dev('Empate entre todos', () => force('todos')), dev('Que nadie vote', () => force('nadie')), dev('Terminar ya', () => finish()),
      ])]));
    }
    return closed;
  }

  // ───── el flujo ─────
  if (!modo || (modo === 'fijo' && !forced)) ({ modo, mapa } = await crear(modo ?? 'sorteo'));
  else if (modo === 'fijo') mapa = forced;
  let winner, how = modo;
  if (modo === 'fijo') winner = mapa ?? ids[0];
  else if (modo === 'sorteo') {
    winner = forced ?? resolveChoice({ modo }, ids, rnd).winner;
    play('whoosh');
    await mapDraw(host, { maps, winner, hops: drawHops(ids, winner, rnd), onHop: () => play('key'), hold: hold === 'luz' || hold === 'elegido' ? hold : null });
    play('achievement');
  } else {
    const result = await votar();
    winner = result.winner; how = result.nobody ? 'nadie' : result.tie ? 'empate' : 'voto';
  }
  if (modo === 'fijo') play('achievement');
  await mapReveal(host, { map: byId(winner), how, hold: hold === 'presentacion' });
  play('pop');
  return { mapa: winner, modo, how };
}
