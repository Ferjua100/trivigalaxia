// Torneo de ajedrez: LAS REGLAS (shared/clasicos/ajedrez/torneo.js, docs/TORNEO-AJEDREZ.md §4 y §16). Lo que tiene que cumplirse SIEMPRE, de crear a la
// Copa: 6000 torneos con semilla, de 4 a 40 personas, con faltas, altas, bajas, prisas, esperas y sustituciones al azar, también leídos TAL COMO SALEN DE LA
// BASE (sin línea de falta, con las cortitas dentro y con las filas y la gente revueltas). En uno de cada tres los resultados van a mala idea: quien lo ha
// ganado todo gana siempre a quien no, y no hay tablas; muchos de esos, del tamaño más justo (16 personas con dos rondas, 32 con tres).
// Y, casilla a casilla, las tablas de §4.2 y §4.3: cuántas rondas, cuántos días y qué propone el juego.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../shared/clasicos/ajedrez/torneo.js';

/** Azar con semilla: mismo número, mismo torneo. */
function azar(seed) {
  let a = [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.int = (n) => Math.floor(r() * n);
  r.pick = (list) => list[Math.floor(r() * list.length)];
  r.shuffle = (list) => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };
  return r;
}
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const COUNTS = ['rondas', 'partidas', 'repetidas', 'grandes', 'dobles', 'invictas', 'llenos', 'faltaSemi', 'faltaFinal', 'faltanDos', 'esperas', 'adelantos', 'sinCuatro', 'cambiadas', 'medias', 'empates', 'conMismos', 'sinJugarlo', 'masDeDosBronces', 'trasCuadro', 'sinGente', 'cortitas', 'porDelante', 'acabados'];

/**
 * `n` torneos enteros. `rules`: las reglas que se prueban (para comprobar que la prueba sabe ver un fallo, se le dan unas estropeadas).
 * @returns {{ fallos: Map<string, { n: number, first: string }>, c: Record<string, number>, ms: number[] }}
 */
function play(n, seed, rules = R) {
  const T = rules, r = azar(`comprueba ${seed}`), fallos = new Map(), ms = [], c = Object.fromEntries(COUNTS.map((key) => [key, 0]));
  let ahora = '';
  const mal = (what) => { const one = fallos.get(what) ?? { n: 0, first: ahora }; one.n++; fallos.set(what, one); };
  for (let t = 0; t < n; t++) {
    const cruel = t % 3 === 0, justo = cruel && r() < 0.6, people = justo ? r.pick([6, 7, 15, 16, 30, 31, 32]) : 4 + r.int(37), ids = Array.from({ length: people }, (_, i) => `p${i}`), luck = new Map(), miss = r.pick([0, 0, 0.05, 0.15, 0.35]), leave = r.pick([0, 0, 0.03]), late = r.pick([0, 0, 0, 1, 4]), perDay = r.pick([1, 2]);
    const cup = T.hasCup(people), size = T.places(people), min = T.minRounds(people); let rounds = r() < (justo ? 0.6 : 0.2) && min < T.roundsFor(people) ? min : T.roundsFor(people);
    const log = [], plan = people <= T.ALL_MAX && rounds === T.roundsFor(people) ? T.everyone(r, ids) : null, rested = new Set(), gone = new Set(), cortitas = []; let k = 0, absent = new Set();
    ahora = `torneo ${t} de la semilla «${seed}», ${people} personas, ${rounds} rondas, faltas ${miss}`;
    for (const id of ids) luck.set(id, r());
    const day = () => { absent = new Set(ids.filter(() => r() < miss)); }, here = () => ids.filter((id) => !absent.has(id) && !gone.has(id));
    /** Quién gana una partida. Alguna se queda a medias (null) y se acaba después: el registro se corrige en su sitio. */
    const result = (g, table) => { const x = table.get(g.white)?.perfect, y = table.get(g.black)?.perfect; return cruel ? (x === y ? r.pick(['w', 'b']) : x ? 'w' : 'b') : r.pick(['w', 'w', 'b', 'b', 'draw', null]); };
    const check = (table) => { const total = [...table.values()].reduce((a, p) => a + p.half, 0), want = log.reduce((a, l) => a + (l.off !== undefined ? 1 : 2), 0); if (total !== want) mal('los puntos no cuadran'); };
    /** Una ronda entera. `match`: las partidas del cuadro que se juegan a la vez. */
    const round = (match = [], avoid = null, keep = []) => {
      k++; c.rondas++;
      const inCup = match.flatMap((m) => [m.first, m.second]), all = here(), who = all.filter((id) => !inCup.includes(id)), table = T.standing(ids, log, k - 1), order = T.orderOf(who, table, log, luck);
      if (inCup.some((id) => !all.includes(id))) mal('juega el cuadro quien no está');
      let games = [], rest = null;
      if (who.length === 1) rest = who[0];
      else if (who.length) { const at = performance.now(); ({ games, rest } = T.nextRound(r, { here: who, table, order, plan: match.length ? null : plan?.[k - 1], avoid, keep })); ms.push(performance.now() - at); }
      const cupGames = match.map((m) => ({ ...m, ...T.cupColours(r, table, log, m.first, m.second) }));
      const seen = [...games, ...cupGames].flatMap((g) => [g.white, g.black]).concat(rest ?? []);
      if (new Set(seen).size !== seen.length) mal('alguien en dos mesas');
      if (seen.length !== all.length || seen.some((id) => !all.includes(id))) mal('alguien que está se queda sin mesa, o juega quien no está');
      if (rest && keep.includes(rest) && who.some((id) => !rested.has(id) && !keep.includes(id) && !table.get(id).perfect)) mal('descansa quien viene de jugar una semifinal, habiendo otra persona');
      if (rest) { if (rested.has(rest)) { c.dobles++; if (who.some((id) => !rested.has(id))) mal('descansa dos veces habiendo quien no ha descansado'); } rested.add(rest); log.push({ round: k, rest }); }
      for (const g of games) { c.partidas++; if (table.get(g.white).met.has(g.black)) { if (match.length || k > rounds) c.trasCuadro++; else { c.repetidas++; if (people > 12) c.grandes++; } } log.push({ round: k, white: g.white, black: g.black, won: result(g, table) }); }
      const done = cupGames.map((g) => {
        const results = [r.pick(['w', 'b', 'draw'])]; if (results[0] === 'draw') results.push(r.pick(['w', 'b', 'draw']));
        const w = T.winner(g, results);
        if (![g.first, g.second].includes(w.id)) mal('gana quien no jugaba');
        if (results.length === 2) { c.cortitas++; if (results[1] === 'draw') { c.porDelante++; if (w.id !== g.first) mal('dos tablas y no pasa quien llegó por delante'); } }
        log.push({ round: k, white: g.white, black: g.black, won: results[0] });
        if (results.length === 2) cortitas.push({ round: k, white: g.black, black: g.white, won: results[1], cup: 'short' });
        return { won: w.id, lost: w.id === g.first ? g.second : g.first };
      });
      for (const id of ids) if (!all.includes(id)) log.push({ round: k, off: id });
      for (const l of log) if (l.won === null) { c.medias++; l.won = r.pick(['w', 'b', 'draw']); }      // las guardadas se acaban antes de la ronda siguiente
      check(T.standing(ids, log, k));
      return done;
    };
    for (let q = 1; q <= rounds; q++) {
      if ((q - 1) % perDay === 0) day();
      if (q === 2) for (let i = 0; i < late; i++) { const id = `n${i}`; ids.push(id); luck.set(id, r()); log.push({ round: 1, off: id }); }
      if (q > 1) for (const id of ids) if (r() < leave) gone.add(id);
      const now = here(), table = T.standing(ids, log, q - 1);
      if (now.length < 2) { k++; for (const id of ids) log.push({ round: k, off: id }); c.sinGente++; continue; }
      round([], q === rounds && !cup && !plan ? T.orderOf(now, table, log, luck).slice(0, 2) : null);
      const after = T.standing(ids, log, k), order = T.orderOf(ids, after, log, luck);
      if (q < rounds && r() < 0.1 && T.canCut(people, after, q)) { c.adelantos++; rounds = q; break; }
      if (q > 1 && q < rounds) for (const id of now) if (after.get(id).perfect && !T.canReach(id, after, order, people, q, rounds)) mal('a quien lo ha ganado todo no se le dice que puede llegar');
    }
    // ── quién entra: el mismo orden se mire como se mire, también leído de la base sin las faltas y revuelto
    const old = T.before(log, rounds), table = T.standing(ids, old, rounds), stay = ids.filter((id) => !gone.has(id));
    if (stay.length < 2) { c.sinGente++; continue; }
    const pick = (from, count = size) => T.seeds(from, table, old, luck, rounds, count), full = pick(stay), first = full.seeds;
    const rows = r.shuffle(log.filter((l) => l.off === undefined)), gente = r.shuffle(ids), read = T.fromBase(gente, T.before(rows, rounds), rounds), back = T.seeds(r.shuffle(stay), T.standing(gente, read, rounds), read, luck, rounds, size);
    if (!igual(back, full) || !igual(pick([...stay].reverse()), full)) mal('el cuadro depende de cómo se lean las filas');
    if (new Set(first).size !== Math.min(size, stay.length)) mal('no salen las personas que tienen que salir');
    const perfect = ids.filter((id) => table.get(id).perfect); c.invictas = Math.max(c.invictas, perfect.length); if (perfect.length === size) c.llenos++;
    if (perfect.length > size || perfect.some((id) => stay.includes(id) && !first.includes(id))) mal('alguien lo ha ganado todo y no entra');
    if (first.some((id, i) => full.next.some((other) => table.get(other).half > table.get(id).half && T.enough(table.get(other), rounds) && T.enough(table.get(first[i]), rounds)))) mal('se queda fuera alguien con más puntos que quien entra');
    // ── lo que se le cuenta al docente de quienes empatan y no entran
    const cut = T.cutReport(full, table, old, luck, rounds);
    if (cut.out.length) { c.empates++; c.conMismos += cut.out.length; }
    for (const o of cut.out) if (table.get(o.id).half !== table.get(cut.last).half || first.includes(o.id) || !(o.why === 'luck' || o.last > o.own) || o.why === 'points') mal('el motivo del desempate no cuadra');
    if ((full.why === 'points') !== !cut.out.length && T.enough(table.get(cut.last), rounds)) mal('hay empate y no se cuenta, o al revés');
    const missed = [];
    // ── el cuadro
    if (k % perDay === 0 || !cup) day();
    let played = [], line = [...first, ...full.next], tries = 0;
    if (cup) {
      let four = first;
      for (;;) {
        const lack = four.filter((id) => !here().includes(id)); if (!lack.length && four.length === 4) break;
        if (lack.length) c.faltaSemi++; if (lack.length > 1) c.faltanDos++;
        if (r() < 0.5 && tries++ < 6) { c.esperas++; if (here().length > 1) round(); else { k++; for (const id of ids) log.push({ round: k, off: id }); } day(); continue; }      // se espera: hoy, una ronda más para todo el mundo
        const now = here(), next = pick(now.filter((id) => ids.includes(id)));
        if (next.seeds.length < 4) { four = null; break; }                                                 // no hay cuatro: final directa
        if (four.some((id) => now.includes(id) && !next.seeds.includes(id))) mal('al sustituir sale del cuadro alguien que sí está');
        missed.push(...four.filter((id) => !next.seeds.includes(id))); four = next.seeds; line = [...four, ...next.next];
      }
      if (four) {
        const pairs = T.semis(four, T.standing(ids, log, k)), flat = pairs.flatMap((m) => [m.first, m.second]);
        if (new Set(flat).size !== 4 || pairs.some((m) => four.indexOf(m.first) > four.indexOf(m.second)) || pairs.some((m) => m.first === four[0] && m.second === four[1])) mal('semifinales mal hechas');
        if (pairs[0].second !== four[3]) c.cambiadas++;
        played = round(pairs); day();
      } else c.sinCuatro++;
    }
    const want = played.length ? played.map((p) => p.won) : line.slice(0, 2); let final = null;
    for (;;) {
      const lack = want.filter((id) => !here().includes(id));
      if (!lack.length) { final = T.finale(played, line, here()); if (!final || !want.every((id) => [final.first, final.second].includes(id))) mal('están las dos personas y no juegan la final'); break; }
      c.faltaFinal++; if (lack.length > 1) c.faltanDos++;
      if (r() < 0.5 && tries++ < 12) { c.esperas++; if (here().length > 1) round(); else { k++; for (const id of ids) log.push({ round: k, off: id }); } day(); continue; }
      final = T.finale(played, line, here());
      if (final) {
        if (!played.length) missed.push(...want.filter((id) => ![final.first, final.second].includes(id)));
        if (want.some((id) => here().includes(id) && ![final.first, final.second].includes(id))) mal('al sustituir sale de la final alguien que sí está');
        const solo = played.filter((p) => !here().includes(p.won)); if (solo.length === 1 && here().includes(solo[0].lost) && ![final.first, final.second].includes(solo[0].lost)) mal('no entra quien jugó la semifinal con quien falta');
        break;
      }
      if (tries++ > 40) break; day();
    }
    if (!final) { c.sinGente++; continue; }
    if (final.first === final.second) mal('final contra sí');
    const [end] = round([final], null, played.map((p) => p.lost).concat(played.map((p) => p.won))), after = T.standing(ids, log, k), todo = r.shuffle([...log.filter((l) => l.off === undefined), ...cortitas]), leido = T.fromBase(ids, todo, k), otra = T.standing(ids, leido, k);
    if (ids.some((id) => otra.get(id).half !== after.get(id).half) || !igual(T.orderOf(ids, otra, leido, luck), T.orderOf(ids, after, log, luck))) mal('al acabar, la base cuenta otra cosa');
    const m = T.medals(end.won, final, played, T.orderOf(stay, after, log, luck), missed), all = [m.gold, m.silver, ...m.bronze];
    if (!m.gold || new Set(all).size !== all.length || m.gold !== end.won || m.silver !== end.lost) mal('medallas repetidas o mal dadas, o no hay un solo campeón');
    if (played.length && (m.bronze.length < 2 || played.some((p) => !all.includes(p.won) || !all.includes(p.lost)))) mal('alguien jugó una semifinal y se va sin medalla');
    if (missed.some((id) => !all.includes(id))) mal('alguien se ganó el sitio, faltó y se va sin medalla');
    c.sinJugarlo += missed.length; if (m.bronze.length > 2) c.masDeDosBronces++; c.acabados++;
  }
  return { fallos, c, ms };
}
const text = (fallos) => [...fallos].map(([what, { n, first }]) => `${what} (${n} veces; la primera, en el ${first})`);
const pct = (list, p) => { const s = [...list].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0; };

test('6000 torneos de crear a la Copa, con faltas, altas, bajas, esperas, sustituciones y semifinales adelantadas: ni un fallo', { timeout: 110_000 }, (t) => {
  const total = Object.fromEntries(COUNTS.map((key) => [key, 0])), ms = [];
  for (const seed of ['', 'uno', 'dos', 'tres']) {
    const { fallos, c, ms: took } = play(1500, seed);
    assert.deepEqual(text(fallos), [], `con la semilla «${seed}»`);
    for (const key of COUNTS) total[key] = key === 'invictas' ? Math.max(total[key], c[key]) : total[key] + c[key];
    ms.push(...took);
  }
  t.diagnostic(`${total.rondas} rondas, ${total.partidas} partidas, ${total.acabados} torneos con su Copa · emparejar: mediana ${pct(ms, 0.5).toFixed(2)} ms, 99 % ${pct(ms, 0.99).toFixed(1)} ms, peor ${Math.max(...ms).toFixed(0)} ms`);
  t.diagnostic(JSON.stringify(total));
  // … y que ha pasado de todo: una prueba que no llega a los casos raros no prueba nada
  assert.ok(total.acabados > 5800, `acaban con Copa ${total.acabados} de 6000`);
  for (const key of ['faltaSemi', 'faltaFinal', 'faltanDos', 'esperas', 'adelantos', 'sinCuatro', 'cambiadas', 'medias', 'empates', 'sinJugarlo', 'masDeDosBronces', 'dobles', 'llenos', 'cortitas', 'porDelante', 'trasCuadro']) assert.ok(total[key] > 0, `no ha pasado ni una vez: ${key}`);
  assert.equal(total.invictas, 4, 'como mucho, cuatro personas con todo ganado: las que caben');
  assert.equal(total.grandes, 0, 'con más de 12 personas no se repite rival en las rondas');
  assert.ok(pct(ms, 0.99) < 50, `emparejar tarda ${pct(ms, 0.99).toFixed(1)} ms en el 99 % de las rondas`);
});

test('la prueba sabe ver un fallo: con una ronda menos, sin saltarse las cortitas, sin rehacer las faltas o sin cuidar quién descansa, lo dice', { timeout: 60_000 }, () => {
  // una ronda menos de 17 a 32 personas: con los resultados a mala idea sobra gente invicta
  const pocas = play(300, 'pocas', { ...R, roundsFor: (people) => (people > 16 && people <= 32 ? 2 : R.roundsFor(people)), minRounds: (people) => (people > 16 && people <= 32 ? 2 : R.minRounds(people)) });
  assert.ok(pocas.fallos.has('alguien lo ha ganado todo y no entra'), text(pocas.fallos).join(' · '));
  // leer la base sin saltarse las cortitas: cuentan como otra partida y los puntos ya no son los mismos
  const cortas = play(300, 'cortas', { ...R, fromBase: (ids, all, rounds) => R.fromBase(ids, all.map(({ cup, ...l }) => l), rounds) });
  assert.ok(cortas.fallos.has('al acabar, la base cuenta otra cosa'), text(cortas.fallos).join(' · '));
  // leerla sin rehacer las faltas: a quien faltó no se le cuenta el rato que llevaba sus puntos, y el orden ya no es el mismo
  const faltas = play(300, 'faltas', { ...R, fromBase: (ids, all) => all.filter((l) => l.cup !== 'short') });
  assert.ok(faltas.fallos.has('el cuadro depende de cómo se lean las filas'), text(faltas.fallos).join(' · '));
  // en la última ronda, quienes vienen de jugar una semifinal no descansan si puede descansar otra persona
  const descanso = play(300, 'descanso', { ...R, nextRound: (r, o) => R.nextRound(r, { ...o, keep: [] }) });
  assert.ok(descanso.fallos.has('descansa quien viene de jugar una semifinal, habiendo otra persona'), text(descanso.fallos).join(' · '));
});

test('los puntos, en medios; y todo sale de la lista de partidas', () => {
  assert.deepEqual({ ...R.HALF }, { win: 2, draw: 1, loss: 0, rest: 2, off: 1, open: 1 });
  const ids = ['a', 'b', 'c', 'd', 'e'], log = [{ round: 1, white: 'a', black: 'b', won: 'w' }, { round: 1, white: 'c', black: 'd', won: 'draw' }, { round: 1, rest: 'e' }, { round: 2, white: 'b', black: 'c', won: null }, { round: 2, white: 'a', black: 'e', won: 'b' }];
  // d faltó a la ronda 2 y no tiene línea: la pone fromBase
  const read = R.fromBase(ids, log, 2), table = R.standing(ids, read, 2);
  assert.deepEqual(read.at(-1), { round: 2, off: 'd' });
  assert.deepEqual(ids.map((id) => table.get(id).half), [2, 1, 2, 2, 4], 'ganar 2 · tablas 1 · a medias 1 · descansar 2 · faltar 1');
  assert.deepEqual(ids.map((id) => [table.get(id).games, table.get(id).here, table.get(id).wins]), [[2, 2, 1], [2, 2, 0], [2, 2, 0], [1, 1, 0], [1, 2, 1]]);
  assert.equal(table.get('e').perfect, true); assert.equal(table.get('e').rested, true);
  // la fuerza de los rivales: los puntos de con quien se ha jugado, y una ronda sin rival, como uno que va a la mitad
  assert.equal(table.get('a').power, table.get('b').half + table.get('e').half);
  assert.equal(table.get('d').power, table.get('c').half + 2);
  // sin fromBase también cuadra la suma: standing pone lo que falte
  assert.deepEqual([...R.standing(ids, log, 2).values()].map((p) => p.half), [2, 1, 2, 2, 4]);
  // la cortita no da puntos ni es otra ronda; y `before` se queda con las rondas de antes del cuadro
  const cup = [...log, { round: 3, white: 'e', black: 'a', won: 'draw', cup: 'final' }, { round: 3, white: 'a', black: 'e', won: 'w', cup: 'short' }, { round: 3, white: 'b', black: 'c', won: 'w' }, { round: 3, rest: 'd' }];
  const all = R.fromBase(ids, cup, 3);
  assert.ok(!all.some((l) => l.cup === 'short')); assert.equal(R.standing(ids, all, 3).get('a').half, 3); assert.equal(R.standing(ids, all, 3).get('e').half, 5);
  assert.deepEqual(R.before(all, 2).map((l) => l.round).sort(), [1, 1, 1, 2, 2, 2]);
  // el mismo orden, se lea como se lea
  const luck = new Map(ids.map((id, i) => [id, i / 10])), order = R.orderOf(ids, table, read, luck);
  assert.deepEqual(R.orderOf([...ids].reverse(), R.standing([...ids].reverse(), [...read].reverse(), 2), [...read].reverse(), luck), order);
  assert.equal(order[0], 'e');
});

test('el cuadro: semifinales, colores, quién pasa, la final y las medallas', () => {
  const table = new Map(['a', 'b', 'c', 'd'].map((id) => [id, { last: null }]));
  assert.deepEqual(R.semis(['a', 'b', 'c', 'd'], table), [{ first: 'a', second: 'd' }, { first: 'b', second: 'c' }], '1.ª contra 4.ª y 2.ª contra 3.ª');
  table.get('a').last = 'd'; table.get('d').last = 'a';
  assert.deepEqual(R.semis(['a', 'b', 'c', 'd'], table), [{ first: 'a', second: 'c' }, { first: 'b', second: 'd' }], 'si acaban de jugar entre sí, se cambian');
  table.get('b').last = 'd'; table.get('d').last = 'b'; table.get('a').last = 'c'; table.get('c').last = 'a';
  assert.deepEqual(R.semis(['a', 'b', 'c', 'd'], table), [{ first: 'a', second: 'd' }, { first: 'b', second: 'c' }], 'si también repiten, manda el orden');
  // quién pasa: la partida; si son tablas, la cortita con los colores al revés; si también, quien llegó por delante
  const game = { first: 'a', second: 'd', white: 'd', black: 'a' };
  assert.deepEqual([R.winner(game, ['w']), R.winner(game, ['b']), R.winner(game, ['draw', 'w']), R.winner(game, ['draw', 'b']), R.winner(game, ['draw', 'draw'])],
    [{ id: 'd', how: 'game' }, { id: 'a', how: 'game' }, { id: 'a', how: 'short' }, { id: 'd', how: 'short' }, { id: 'a', how: 'ahead' }]);
  // colores: al revés que la última vez
  const log = [{ round: 1, white: 'a', black: 'd', won: 'w' }, { round: 2, white: 'd', black: 'a', won: 'draw' }];
  assert.deepEqual(R.cupColours(() => 0.9, new Map(), log, 'a', 'd'), { white: 'a', black: 'd' });
  // la final, con quien está: quien jugó la semifinal con quien falta; si no, quien perdió la otra; si no, quien va detrás
  const played = [{ won: 'a', lost: 'd' }, { won: 'b', lost: 'c' }], line = ['a', 'b', 'c', 'd', 'e', 'f'];
  assert.deepEqual(R.finale(played, line, line), { first: 'a', second: 'b' });
  assert.deepEqual(R.finale(played, line, ['b', 'c', 'd', 'e']), { first: 'b', second: 'd' });
  assert.deepEqual(R.finale(played, line, ['b', 'c', 'e']), { first: 'b', second: 'c' });
  assert.deepEqual(R.finale(played, line, ['a', 'e', 'f']), { first: 'a', second: 'e' });
  assert.deepEqual(R.finale(played, line, ['c', 'd', 'e']), { first: 'c', second: 'd' }, 'faltan las dos: quienes perdieron las semifinales');
  assert.deepEqual(R.finale([], line, ['b', 'c', 'e']), { first: 'b', second: 'c' }); assert.equal(R.finale(played, line, ['a']), null);
  // una Copa, una plata y dos bronces; tres si alguien se ganó el sitio y no pudo venir; sin cuadro, un bronce
  assert.deepEqual(R.medals('b', { first: 'a', second: 'b' }, played, line), { gold: 'b', silver: 'a', bronze: ['d', 'c'] });
  assert.deepEqual(R.medals('a', { first: 'a', second: 'b' }, played, line, ['e']), { gold: 'a', silver: 'b', bronze: ['d', 'c', 'e'] });
  assert.deepEqual(R.medals('a', { first: 'a', second: 'c' }, [], ['c', 'a', 'f', 'b']), { gold: 'a', silver: 'c', bronze: ['f'] });
  // «te quedan 2 o 3 partidas»: si sois impares y aún no ha descansado
  for (const rested of [true, false]) for (const here of [4, 7, 8, 19]) assert.deepEqual(R.gamesLeft({ rested }, here, 3), [here % 2 && !rested ? 2 : 3, 3]);
});

test('§4.2, casilla a casilla: cuántas rondas, qué viene después y cuántos días', () => {
  const row = (people) => [R.roundsFor(people), R.hasCup(people), R.daysPlan(people, R.roundsFor(people), 2).length];
  assert.deepEqual([4, 5, 6].map(row), [[3, false, 3], [5, false, 4], [5, false, 4]], '4, 5 y 6: todos contra todos y Gran Final');
  assert.deepEqual(row(7), [3, false, 3]);
  for (let people = 8; people <= 32; people++) assert.deepEqual(row(people), [3, true, 3], `${people} personas`);
  for (let people = 33; people <= 40; people++) assert.deepEqual(row(people), [4, true, 4], `${people} personas`);
  assert.deepEqual([R.ALL_MAX, R.CUP_MIN, R.places(7), R.places(8)], [6, 8, 2, 4]);
  // con 19: rondas 1 y 2 · ronda 3 y semifinales · la Gran Final. La final, siempre en su propio día
  assert.deepEqual(R.daysPlan(19, 3, 2), [[1, 2], [3, 'semis'], ['final']]);
  assert.deepEqual(R.daysPlan(19, 3, 1), [[1], [2], [3], ['semis'], ['final']]);
  assert.deepEqual(R.daysPlan(7, 3, 2), [[1, 2], [3], ['final']]);
  assert.deepEqual(R.daysPlan(40, 4, 2), [[1, 2], [3, 4], ['semis'], ['final']]);
  // quienes lo han ganado todo, a la mitad en cada ronda: tienen que caber
  for (let people = 8; people <= 40; people++) { let left = people; for (let i = 0; i < R.roundsFor(people); i++) left = Math.ceil(left / 2); assert.ok(left <= 4, `${people}: quedarían ${left}`); }
  assert.deepEqual([8, 16, 17, 32, 33, 40].map(R.minRounds), [2, 2, 3, 3, 4, 4]); assert.deepEqual([4, 5, 6, 7].map(R.minRounds), [3, 3, 3, 3]);
});

test('§4.3, casilla a casilla: minutos, lo que dura la clase y lo que propone el juego', () => {
  assert.deepEqual([[...R.MINUTES], R.SHORT, R.LAST, R.SETUP, R.SAVED, { ...R.LESSON }], [[5, 7, 10], 3, 5, 5, 6, { usual: 45, min: 30, max: 60, step: 5 }]);
  assert.deepEqual([5, 7, 10].map(R.roundMinutes), [12, 16, 22], 'una ronda: 2 × minutos + 2');
  // lo que se anuncia: 2 de 5, 2 de 7, 1 de 10 y 2 de 10
  assert.deepEqual([R.dayMinutes(2, 5), R.dayMinutes(2, 7), R.dayMinutes(1, 10), R.dayMinutes(2, 10)], [27, 35, 25, 47]);
  assert.equal(R.todayMinutes(2, 7, 6), 41, '«unos 41 minutos»: con lo que quedó a medias');
  assert.equal(R.resumeMinutes([[3, 3], [1.2, 2.5]]), 6); assert.equal(R.resumeMinutes([]), 0);
  // la tabla de la clase. [un día de rondas, el día de la final, semifinales enteras y final el mismo día]
  const que = (f) => (f ? [f.minutes, f.total] : null), fila = (lesson) => { const d = R.fitDay(lesson); return [[d.perDay, d.minutes, R.dayMinutes(d.perDay, d.minutes)], que(R.finalDay({ lesson })), que(R.finalDay({ lesson, semis: d.minutes }))]; };
  assert.deepEqual(Object.fromEntries([30, 35, 40, 45, 50, 55, 60].map((lesson) => [lesson, fila(lesson)])), {
    30: [[1, 10, 25], [7, 22], null],
    35: [[2, 5, 27], [10, 28], [5, 30]],
    40: [[2, 7, 35], [10, 28], [5, 34]],
    45: [[2, 7, 35], [10, 28], [7, 38]],
    50: [[2, 7, 35], [10, 28], [10, 44]],
    55: [[2, 7, 35], [10, 28], [10, 44]],
    60: [[2, 7, 35], [10, 28], [10, 44]],
  });
  assert.deepEqual(R.fitDay(), R.fitDay(45)); assert.deepEqual(R.finalDay(), { minutes: 10, total: 28 });
  assert.deepEqual(que(R.finalDay({ lesson: 60, semis: 7, resume: R.SAVED })), [10, 50], 'con 55 o 60 aún caben partidas a medias');
  // lo propuesto cabe siempre, y la final no podía ser más larga
  for (let lesson = R.LESSON.min; lesson <= R.LESSON.max; lesson += R.LESSON.step) {
    const d = R.fitDay(lesson); assert.ok(R.fits(R.dayMinutes(d.perDay, d.minutes), lesson), `lo que se propone no cabe en ${lesson}`);
    assert.ok(R.finalDay({ lesson }), `la final sola no cabe en ${lesson}`);
    for (const semis of [0, 5, 7, 10]) for (const resume of [0, 6, 11, 14]) {
      const f = R.finalDay({ lesson, semis, resume });
      if (f) { assert.ok(R.fits(f.total, lesson)); if (f.minutes < 10) assert.ok(!R.fits(f.total + 2 * ((f.minutes === 7 ? 10 : 7) - f.minutes), lesson), 'la final podía ser más larga'); }
    }
  }
  assert.equal(R.fits(40, 45), true); assert.equal(R.fits(41, 45), false, 'los 5 de encender ya van dentro');
  // no se empieza lo que no da tiempo a jugar: hace falta la mitad de una ronda
  assert.deepEqual([R.worth(9, 7), R.worth(8, 7), R.worth(7, 5), R.worth(6, 5)], [true, false, true, false]);
  // «Hoy»: [rondas, minutos por persona], o null si no cabe
  const hoy = (people, free) => { const x = R.proposal(people, free); return x.fits ? [x.rounds, x.minutes] : null; };
  const tabla = (list, wanted) => { for (const people of list) assert.deepEqual([55, 60, 70, 90, 120].map((free) => hoy(people, free)), wanted, `${people} personas`); };
  tabla([4, 7], [[3, 5], [3, 5], [3, 7], [3, 7], [3, 10]]);
  tabla([5, 6], [[3, 5], [3, 5], [4, 5], [5, 5], [5, 7]]);
  tabla([8, 12, 16], [[2, 5], [2, 5], [3, 5], [3, 7], [3, 10]]);
  tabla([17, 19, 25, 32], [null, null, [3, 5], [3, 7], [3, 10]]);
  tabla([33, 40], [null, null, null, [4, 5], [4, 7]]);
  // lo menos que hace falta: 54 minutos hasta 16 personas, 66 hasta 32 y 78 hasta 40; y entre amigos, lo que dura
  assert.deepEqual([16, 32, 40].map((people) => R.proposal(people, 1).total), [54, 66, 78]);
  assert.deepEqual([R.proposal(19).total, R.proposal(6).total, R.proposal(6, 54).total, R.proposal(12).total, R.proposal(12, 54).total], [66, 78, 54, 66, 54]);
  assert.deepEqual(R.proposal(19, 60), { rounds: 3, minutes: 5, total: 66, fits: false }, 'con 19 en una hora de clase: entero no cabe');
  // «Semifinales ahora»: solo si caben todas las personas que lo han ganado todo
  const invictas = (n) => new Map(Array.from({ length: 19 }, (_, i) => [i, { perfect: i < n }]));
  assert.deepEqual([R.canCut(19, invictas(4), 2), R.canCut(19, invictas(5), 2), R.canCut(19, invictas(2), 1), R.canCut(7, invictas(2), 3), R.canCut(7, invictas(3), 3)], [true, false, false, true, false]);
});
