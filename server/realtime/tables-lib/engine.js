// Clásicos · EL MOTOR DE UNA MESA (docs/CLASICOS.md §5.2 a §5.5): turnos, relojes, ventanas, quién descansa y quién se ha caído. No sabe a qué se
// juega —eso es el adaptador (§5.1)—, ni quién es cada cual, ni qué es una conexión: solo asientos con un número.
//
// No tiene temporizadores. Pide la hora con `now()` y dice cuándo hay que volver a mirarlo con nextAt(); entonces se llama a tick(). Así el hub
// lleva UN temporizador por mesa y los tests, un reloj inventado. Todo lo suyo está en `t`, que cabe en un JSON (save).
//
//   const engine = createEngine(game, { config, seats, starter, count, rnd, now, times, notes })     reparte
//   const engine = createEngine(game, { …, saved })                                                  sigue una guardada: parada hasta serving() y back()
//   act(seat, move, turnSeq) → { ok, … }      lanza { code } si no vale, y lo que lance el adaptador, con la mesa como estaba
//   drop(seat) · back(seat) · here(seat)      se le cae internet · vuelve · toca la pantalla
//   leave(seat) · finish(seat)                se va · «Terminar aquí»
//   tick() → 'empty' | null                   lo que haya vencido. 'empty': nadie conectado desde hace rato, y toca cerrar
//   nextAt() · over() · phase() · view(seat) · events(seat) · takeNews() · isAway(seat) · playedMs() · save() · serving()
//
// Solo en las mesas de un lote (`batch: true`: las de un torneo, docs/TORNEO-AJEDREZ.md §7.1). Sin `batch`, nada de esto existe ni cambia nada:
//   createEngine(game, { …, batch: true, resume })   resume: null | { bank: [ms, ms], playedMs, … }: sigue con esos relojes y ese tiempo jugado; el resto es del adaptador
//   stop(why) · go()                          la pausa de quien lleva el lote ('host'): no se quita porque vuelva la gente, solo con go(). (Sin lote, stop() y go() son del profe: §8 de DIBUJA)
//   addTime(ms)                               más reloj para todo el mundo
//   rule(result)                              el resultado lo pone quien lleva el lote: game.rule(state, result)
//   snapshot() → { bank, playedMs }           lo que le queda ahora a cada reloj y lo jugado, sin tocar nada
// Una mesa de lote no se da por vacía ('empty'), ni deja «Terminar aquí» a quien se queda a solas: eso lo decide quien lleva el lote.
//
// `count` es { seq, turnSeq } y lo comparte con la sala: siguen subiendo de una partida a la siguiente.
//   seq       sube con cada cambio que se ve
//   turnSeq   con cada jugada de turno, cada tiempo agotado y siempre que cambia a quién se espera o para qué. Sin reloj, tardar no lo mueve si le sigue tocando a la misma persona
import { LIMITS, TABLE_TIMES } from '../../../shared/clasicos/online.js';

/** El adaptador ha fallado dos veces seguidas en algo que no ha pedido nadie (un tiempo agotado…): esa mesa no puede seguir. */
export class BrokenTable extends Error {
  constructor(cause, trace) { super(`mesa rota: ${cause?.message}`, { cause }); this.trace = trace; }
}
const fail = (code) => Object.assign(new Error(code), { code, table: true });
/** Jugando deprisa se juntan animaciones: el reloj no espera a más de esto. La pantalla, si va con retraso, salta a lo último. */
const LEAD_MS = 3000;
/** Con reloj por persona, la cortesía por la red (`bankLagMs`) sale entera unas pocas veces por partida: con el reloj a cero no se puede seguir jugando deprisa. */
const LAG_TIMES = 3;

export function createEngine(game, { config, seats = [], starter = null, before = null, given = null, count, rnd, now, times, notes = () => null, saved = null, batch = false, resume = null }) {
  const clockOf = game.clock?.(saved?.config ?? config) ?? { kind: 'turn' };
  const n = saved?.n ?? seats.length, all = Array.from({ length: n }, (_, i) => i), each = (value) => all.map(() => value);
  const t = saved ? { ...saved, state: game.load ? game.load(saved.state) : saved.state } : {
    n, config, state: null,
    clock: null,                     // { seat, kind, ms, endsAt, held: null|{ at, left }, askAt, loseAt }
    bank: clockOf.kind === 'bank' ? (batch && resume ? resume.bank.map((ms) => Math.max(0, Math.round(ms))) : each(clockOf.baseMs * times().gameScale)) : null,
    windows: {}, news: [], newsMs: 0, lockUntil: 0, roundKey: null, alarmAt: null, touched: false,
    resting: each(false), gone: each(false), idle: each(0),
    off: each(null), shown: each(false), budget: each(times().absentTurnMs),      // sin conexión desde · los demás ya lo ven · lo que aún se le espera en su turno, en toda la partida
    lag: each(times().bankLagMs * LAG_TIMES),      // reloj por persona: la cortesía por la red que le queda en toda la partida
    paused: null,                    // { why: 'alone'|'restart', at, left, since, dueAt }
    aloneSince: null,                // con reloj por persona o sin reloj la mesa no se para: desde cuándo queda una sola persona
    expected: null, emptySince: null, startedAt: now() - (batch && resume ? Math.max(0, resume.playedMs) : 0), stoppedMs: 0, trace: [],
  };

  // ───────── por dentro ─────────

  const over = () => (t.state === null ? null : game.over(t.state));
  const isActive = (i) => !t.gone[i] && !t.resting[i] && !t.shown[i];
  const connected = () => all.filter((i) => !t.gone[i] && t.off[i] === null);
  const note = (type, seat = null) => { t.trace.push({ type, seat, at: now() }); if (t.trace.length > LIMITS.trace) t.trace.shift(); };
  /** Lo que no ha pedido nadie se intenta dos veces. */
  function sure(fn) {
    try { return fn(); } catch { try { return fn(); } catch (err) { throw new BrokenTable(err, t.trace); } }
  }

  /** Deja de esperar a quien se ha caído en su turno: se descuenta de lo que le quedaba de espera. @returns {number} lo que ha esperado */
  function endHold() {
    const { clock } = t;
    if (!clock?.held) return 0;
    const used = Math.max(0, now() - clock.held.at);
    t.budget[clock.seat] = Math.max(0, t.budget[clock.seat] - used);
    clock.endsAt = now() + clock.held.left;
    clock.held = null;
    return used;
  }
  /** En su turno, y sin conexión: su reloj espera, 45 s en toda la partida. Con reloj por persona el tiempo corre, como en el de verdad. */
  function hold() {
    const { clock } = t;
    if (clockOf.kind !== 'turn' || t.paused || !clock || clock.seat === null || clock.held || t.off[clock.seat] === null || !t.budget[clock.seat]) return false;
    const at = Math.max(now(), t.lockUntil);
    clock.held = { at, left: Math.max(0, clock.endsAt - at) };
    clock.endsAt = at + t.budget[clock.seat];
    return true;
  }
  /** ¿Gasta el reloj de alguien? */
  const banked = (clock) => Boolean(t.bank && clock && clock.seat !== null && !clock.apart);
  /** Con reloj por persona, lo que se tarda en ver la jugada anterior no se cuenta, pero tampoco suma: jugando muy deprisa no se gana tiempo. */
  const leftOf = (clock) => (clock.endsAt === null ? clock.ms : Math.min(banked(clock) ? clock.ms : Infinity, Math.max(0, clock.endsAt - now())));

  const lagOf = (seat) => t.lag?.[seat] ?? times().bankLagMs;

  /** `apart`: con reloj por persona, esta espera lleva su propio tiempo (`ms`) y no gasta el de nadie. `lag`: no es el turno de nadie, pero hay gente contestando: también con la cortesía por la red. */
  function setClock({ seat, kind, ms, own = false, apart = false, lag = false }) {
    const { gameScale, askHereMs, giveUpMs, slowMs } = times(), from = t.lockUntil, free = seat !== null && clockOf.kind === 'none', same = t.clock?.seat === seat;
    if (!same) t.touched = false;
    const total = Math.round(seat !== null && t.bank && !apart ? t.bank[seat] : ms * gameScale);
    t.clock = { seat, kind, own, apart, ms: total, endsAt: free ? null : from + total, held: null, askAt: free ? from + askHereMs : null, loseAt: free ? from + giveUpMs : null, slowAt: !free ? null : same ? t.clock.slowAt ?? null : from + slowMs, ...(lag && { lag }) };
    if (t.paused) { t.paused.left = total; t.clock.endsAt = null; } else hold();
  }

  function pause(why) {
    if (t.paused) return;
    endHold();
    t.paused = { why, at: now(), since: now(), left: leftOf(t.clock), dueAt: null };
    t.clock.endsAt = null;
    count.seq += 1;
    note(`pausa-${why}`);
  }
  function resume_() {
    const { at, left } = t.paused, away = now() - at, { clock } = t;
    t.paused = null;
    t.expected = null;
    t.aloneSince = clockOf.kind !== 'turn' && all.filter(isActive).length < 2 ? now() : null;
    t.stoppedMs += away;
    t.lockUntil = now();
    for (const w of Object.values(t.windows)) { w.from += away; w.endsAt += away; }
    if (t.alarmAt !== null) t.alarmAt += away;
    if (clock.loseAt !== null) Object.assign(clock, { askAt: now() + times().askHereMs, loseAt: now() + times().giveUpMs, slowAt: clock.slowAt == null ? null : clock.slowAt + away });
    else {
      const ms = clock.seat === null ? left : Math.max(left, times().resumeTurnMs);
      if (t.bank && clock.seat !== null && !clock.apart) t.bank[clock.seat] = ms;
      clock.endsAt = now() + ms;
      clock.ms = Math.max(clock.ms, ms);
    }
    hold();
    count.seq += 1;
    note('sigue');
  }

  /** Sigue parada, pero por otro motivo. */
  const keep = (why) => { Object.assign(t.paused, { why, since: now(), dueAt: null }); t.expected = null; count.seq += 1; };
  /**
   * La para el profe: no sigue sola, vaya quien vaya y venga quien venga, hasta que él la suelte o pasen `stopMaxMs`.
   * En una mesa de un lote (siempre con reloj por persona), la para quien lo lleva y no caduca. @returns {boolean} si ha cambiado algo
   */
  function stop(why = 'host') {
    if (over() || t.stopped || (batch && t.paused)) return false;
    if (batch) { pause(why); return true; }
    t.stopped = { at: now() };
    if (!t.paused) pause('teacher'); else if (t.paused.why === 'alone') keep('teacher'); else count.seq += 1;
    return true;
  }
  function go() {
    if (batch && !over() && t.paused) { resume_(); return true; }
    if (over() || !t.stopped) return false;
    delete t.stopped;
    if (t.emptySince !== null) t.emptySince = now();           // parada no contaba: que no se cierre en el acto
    if (t.paused.why === 'teacher') { if (all.filter(isActive).length >= 2) resume_(); else keep('alone'); } else count.seq += 1;
    return true;
  }

  /** Tras cambiar quién está: ¿se para la mesa, sigue, o empieza a contar que no queda nadie? */
  function look() {
    if (over()) return;
    if (connected().length) t.emptySince = null; else t.emptySince ??= now();
    const here = all.filter(isActive).length;
    if (t.paused?.why === 'restart') {
      const waiting = all.some((i) => t.expected?.[i] && !t.gone[i] && t.off[i] !== null), due = t.paused.dueAt !== null && now() >= t.paused.dueAt;
      if (!here || (waiting && !due)) return;
      if (t.stopped) keep('teacher');
      else if (here >= 2 || clockOf.kind !== 'turn') resume_();
      else if (!waiting || due) keep('alone');
      return;
    }
    if (t.stopped) return;
    if (clockOf.kind !== 'turn') { t.aloneSince = here === 1 ? t.aloneSince ?? now() : null; return; }      // sin nadie no cuenta: que quien vuelva primero no pueda terminar en el acto
    if (!t.paused && here < 2) pause('alone');
    else if (t.paused && here >= 2) resume_();
  }

  /**
   * El ÚNICO sitio donde cambia la partida. Primero se le pregunta todo al adaptador: si algo lanza, no se ha tocado nada.
   * @param {{ turn?: boolean, mover?: number|null, asked?: boolean }} [how]  turn: ha sido una jugada de turno o un tiempo agotado · mover: quién (para la
   *   suma del reloj) · asked: lo ha pedido alguien; si el adaptador falla, se le dice y ya está
   */
  function commit(out, { turn = false, mover = null, asked = false } = {}) {
    const { state, events = [] } = out, { gameScale, animScale } = times();
    const ask = () => {
      const over = game.over(state), roundKey = over ? t.roundKey : game.roundKey?.(state) ?? 0;
      return {
        end: over, key: roundKey, next: over ? null : game.waiting(state), open: over ? [] : game.windows?.(state) ?? [],
        ring: !over && roundKey !== t.roundKey ? game.alarmAt?.(state, { calm: t.config.pace === 'calm' }) ?? null : undefined,
        anim: Math.round(events.reduce((ms, event) => ms + (game.animMs?.(event) ?? 0), 0) * animScale),
      };
    };
    const { end, key, next, open, ring, anim } = asked ? ask() : sure(ask);

    const before = t.clock, same = next && before && next.seat === before.seat && next.kind === before.kind;
    if (next && before && (next.seat !== before.seat || next.kind !== before.kind)) turn = true;        // ya no vale lo que se estuviera pensando
    if (turn && before) {
      endHold();
      if (banked(before)) { if (!t.paused && t.lag) t.lag[before.seat] = Math.max(0, lagOf(before.seat) - Math.max(0, now() - before.endsAt)); t.bank[before.seat] = t.paused ? t.paused.left : leftOf(before); if (mover === before.seat) t.bank[before.seat] += clockOf.incMs * gameScale; }
    }
    if (end && !turn && banked(before)) t.bank[before.seat] = t.paused ? t.paused.left : leftOf(before);      // rendirse o acordar tablas también para el reloj
    t.state = state;
    count.seq += 1;
    if (turn && !(same && mover === null && clockOf.kind === 'none')) count.turnSeq += 1;      // sin reloj, tarda y le sigue tocando: lo que ya haya mandado vale
    t.news.push(...events);
    t.newsMs += anim;
    t.lockUntil = Math.min(Math.max(t.lockUntil, now()), now() + LEAD_MS) + anim;
    if (end) { Object.assign(t, { clock: null, windows: {}, alarmAt: null, paused: null, emptySince: null, aloneSince: null }); delete t.stopped; notes(out.notes ?? []); return; }
    if (ring !== undefined) { t.roundKey = key; t.alarmAt = ring === null ? null : t.lockUntil + Math.round(ring * gameScale); }
    if (next.seat === null && !next.alarm) t.alarmAt = null;
    if (turn || !before) setClock(next);
    syncWindows(open);
    notes(out.notes ?? []);
    look();
  }
  function syncWindows(open) {
    const { gameScale } = times(), from = t.paused ? t.paused.at : t.lockUntil;           // en pausa: al seguir se corre lo que haya durado
    for (const key of Object.keys(t.windows)) if (!open.some((o) => o.key === key)) delete t.windows[key];
    for (const { key, seat, delayMs = 0, graceMs = 0, ms, hold: held = [], quiet = false } of open) {
      t.windows[key] ??= { seat, hold: held, quiet, from: from + Math.round((delayMs + graceMs) * gameScale), endsAt: from + Math.round((delayMs + ms) * gameScale), queue: [] };
    }
  }

  // ───────── lo que vence solo ─────────

  /** Se acaba la cortesía de una ventana con jugadas ajenas guardadas: vale la primera que aún se pueda hacer. */
  function collect(key) {
    const queue = t.windows[key].queue.splice(0);
    for (const { seat, move } of queue) {
      const out = game.act(t.state, seat, move, rnd);
      if (out.error) continue;
      note(move.type, seat);
      commit(out);
      return;
    }
  }
  function closeWindow(key) {
    const { quiet, seat } = t.windows[key];
    note('ventana', seat);
    const out = sure(() => game.timeout(t.state, { window: key }, rnd));
    delete t.windows[key];
    if (!quiet) { commit(out); return; }
    t.state = out.state;                       // solo le importa a su dueño, que ya sabe hasta cuándo valía
    notes(out.notes ?? []);
  }
  function runOut() {
    const { seat, askAt, loseAt } = t.clock;
    if (askAt !== null && now() < loseAt) { Object.assign(t.clock, { askAt: null, endsAt: loseAt }); count.seq += 1; return; }      // sin reloj: «¿Sigues ahí?»
    const absent = seat !== null && t.off[seat] !== null, ms = t.clock.ms;
    if (t.bank && seat !== null) t.clock.endsAt = now();
    note(seat === null ? 'sigue-solo' : 'tiempo', seat);          // antes: si falla, que se sepa en qué estaba
    const out = sure(() => game.timeout(t.state, { seat, absent, ms }, rnd));
    if (seat !== null) { t.idle[seat] = t.touched ? 0 : t.idle[seat] + 1; t.touched = false; }
    commit(out, { turn: true });
    if (seat !== null && t.idle[seat] >= TABLE_TIMES.restAfter && !over() && !t.gone[seat] && !t.resting[seat]) rest(seat);
  }
  /** Lo que está por vencer: { at, run }, lo primero delante. */
  function due() {
    if (over()) return [];
    const { awayShownMs, emptyMs, aloneMaxMs, bankLagMs, stopMaxMs } = times(), list = [], add = (at, run) => list.push({ at, run });
    for (const i of all) if (t.off[i] !== null && !t.shown[i] && !t.gone[i]) add(t.off[i] + awayShownMs, () => { t.shown[i] = true; count.seq += 1; note('ausente', i); look(); });
    if (t.emptySince !== null && !t.stopped && !batch) add(t.emptySince + emptyMs, () => 'empty');
    if (t.paused) {
      if (t.stopped) add(t.stopped.at + stopMaxMs, go);
      if (t.paused.why === 'alone') add(t.paused.since + aloneMaxMs, () => finish());
      else if (t.paused.dueAt !== null && connected().some(isActive)) add(t.paused.dueAt, look);
      return list.sort((a, b) => a.at - b.at);
    }
    for (const [key, w] of Object.entries(t.windows)) { if (w.queue.length) add(w.from, () => sure(() => t.windows[key] && collect(key))); else add(w.endsAt, () => closeWindow(key)); }
    if (t.alarmAt !== null) add(t.alarmAt, () => { const out = sure(() => game.alarm(t.state, rnd)); t.alarmAt = null; note('alarma'); commit(out); });
    const { clock } = t;
    // Sin reloj, mucho rato con la misma jugada, aunque dé señales: que lo sepa el juego (§5.3 de AJEDREZ). Una vez por jugada
    if (clock.slowAt != null) add(clock.slowAt, () => { clock.slowAt = null; const out = sure(() => game.slow?.(t.state, clock.seat)); if (out) { note('tarda', clock.seat); commit(out); } });
    // Sin nadie conectado no pierde nadie por tiempo: si vuelve alguien, cuenta lo que haya corrido; si no, 'empty'
    if (t.emptySince !== null && banked(clock)) return list.sort((a, b) => a.at - b.at);
    if (clock.askAt !== null) add(clock.askAt, runOut);
    else if (clock.endsAt !== null) add(clock.endsAt + (clock.held || (clock.seat === null && !clock.lag) || clockOf.kind === 'none' ? 0 : banked(clock) ? Math.min(bankLagMs, lagOf(clock.seat)) : bankLagMs), runOut);      // cortesía por la red
    return list.sort((a, b) => a.at - b.at);
  }
  function tick() {
    for (let k = 0; k < 100; k++) {
      const [first] = due();
      if (!first || first.at > now()) return null;
      if (first.run() === 'empty') return 'empty';
    }
    throw new BrokenTable(new Error('hay algo que vence sin parar'), t.trace);
  }

  // ───────── lo que hace la gente ─────────

  /** Con la marca ya puesta, para que las cuentas salgan bien; si el adaptador falla, se quita. */
  function mark(list, seat, value, run) {
    const old = t[list][seat];
    t[list][seat] = value;
    try { return sure(run); } catch (err) { t[list][seat] = old; throw err; }
  }
  function rest(seat) {
    const turn = t.clock?.seat === seat, out = mark('resting', seat, true, () => game.rest(t.state, seat, rnd));
    note('descansa', seat);
    commit(out, { turn });
  }
  function unrest(seat) {
    const out = mark('resting', seat, false, () => game.unrest(t.state, seat));
    t.idle[seat] = 0;
    note('vuelve', seat);
    commit(out);
  }
  function leave(seat) {
    if (t.gone[seat] || over()) return;
    const turn = t.clock?.seat === seat, out = mark('gone', seat, true, () => game.leave(t.state, seat, rnd));
    note('se-va', seat);
    commit(out, { turn });
  }
  function here(seat) {
    t.idle[seat] = 0;
    if (over() || t.gone[seat]) return;
    if (t.resting[seat]) { unrest(seat); return; }
    if (t.clock?.seat !== seat) return;
    t.touched = true;
    if (t.clock.loseAt === null || t.paused) return;
    awake();
    const out = sure(() => game.here?.(t.state, seat));            // si el juego había dicho algo a los demás, que lo quite
    if (out) commit(out);
  }
  /** Sin reloj, quien tiene el turno da señales: vuelve a contar desde ahora. */
  function awake() {
    const { askHereMs, giveUpMs } = times();
    if (t.clock.askAt === null) count.seq += 1;                    // sigue ahí: se quita la pregunta
    Object.assign(t.clock, { askAt: now() + askHereMs, loseAt: now() + giveUpMs, endsAt: null });
  }

  const aloneSince = () => (batch ? null : t.paused ? (t.paused.why === 'alone' ? t.paused.since : null) : t.aloneSince ?? null);
  /** Quien no está deja la partida hasta que se acabe. Con `seat`, lo ha pedido esa persona («Terminar aquí»), y ya se puede. */
  function finish(seat = null) {
    if (seat !== null) {
      const since = aloneSince();
      if (since === null || now() < since + times().aloneFinishMs) throw fail('not_now');
      if (t.resting[seat]) { unrest(seat); if (!t.paused) return; }
    }
    note('termina', seat);
    for (const i of all) if (!over() && !t.gone[i] && (seat === null ? !isActive(i) : i !== seat)) leave(i);
    for (const i of all) if (!over() && !t.gone[i] && i !== seat) leave(i);
  }

  function act(seat, move, turnSeq) {
    if (over()) throw fail('not_now');
    const loose = game.loose?.includes(move.type) ?? false;
    if (!loose) {
      if (t.paused) throw fail('not_now');
      if (turnSeq !== count.turnSeq) throw fail('stale');
      if (t.clock.seat !== seat) throw fail('not_your_turn');
      // tenía algo guardado en contra y juega sin haber avisado: primero se cobra eso (no mueve turnSeq) y luego sale su jugada
      for (const [key, w] of Object.entries(t.windows)) if (w.seat === seat && w.queue.length) collect(key);
    } else {
      if (t.paused && !game.anytime?.includes(move.type)) return { ok: false, why: 'not_now' };
      if (move.window !== undefined) {
        const w = typeof move.window === 'string' && Object.hasOwn(t.windows, move.window) ? t.windows[move.window] : null;
        if (!w) return { ok: false, why: 'late' };
        if (w.hold.includes(move.type) && now() < w.from) { if (!w.queue.some((q) => q.seat === seat)) w.queue.push({ seat, move }); return { ok: true, queued: true }; }
      }
    }
    const ms = t.clock.seat === seat ? Math.max(0, t.clock.ms - leftOf(t.clock)) : null;       // lo que ha tardado: el adaptador no tiene reloj
    const out = game.act(t.state, seat, { ...move, ms }, rnd);                                   // si lanza, no ha cambiado nada
    if (out.error) { if (loose && out.error !== 'validation') return { ok: false, why: out.error }; throw fail(out.error); }
    t.idle[seat] = 0;
    note(move.type, seat);
    if (out.quiet) {
      if (out.state) { const open = game.windows?.(out.state) ?? []; t.state = out.state; syncWindows(open); }
      return { ok: true, ...out.quiet, ...notes(out.notes ?? []) };
    }
    if (!loose) t.touched = true;
    commit(out, { turn: !loose, mover: seat, asked: true });
    if (loose && t.clock?.seat === seat && t.clock.loseAt !== null) awake();
    return { ok: true };
  }

  /** Algo que manda el profe: ni mira de quién es el turno ni si la mesa está parada. `fn(state, rnd)` devuelve lo mismo que el adaptador. */
  function command(fn) {
    if (over()) throw fail('not_now');
    const out = fn(t.state, rnd);
    if (out.error) throw fail(out.error);
    note('profe');
    commit(out, { asked: true });
  }

  function drop(seat) {
    if (t.off[seat] !== null || t.gone[seat] || over()) return;
    t.off[seat] = now();
    note('cae', seat);
    if (hold()) count.seq += 1;
    look();
  }
  function back(seat) {
    if (t.off[seat] === null) return;
    const seen = t.shown[seat];
    t.off[seat] = null;
    t.shown[seat] = false;
    if (over() || t.gone[seat]) return;
    note('conecta', seat);
    if (seen) count.seq += 1;
    if (t.clock?.seat === seat && t.clock.held) {
      const used = endHold(), { awayShownMs, resumeTurnMs } = times();
      if (used >= awayShownMs) { t.clock.endsAt = Math.max(t.clock.endsAt, now() + resumeTurnMs); t.clock.ms = Math.max(t.clock.ms, resumeTurnMs); }
      count.seq += 1;
    }
    if (t.resting[seat]) unrest(seat); else look();
  }

  // ───────── lo que se ve ─────────

  const phase = () => (over() ? 'finished' : t.paused ? 'paused' : 'playing');
  function view(seat) {
    const { clock, paused } = t, secret = clock?.own && clock.seat !== seat, bank = t.bank && t.bank.map((ms, i) => Math.round(clock?.seat === i && banked(clock) ? (paused ? paused.left : leftOf(clock)) : ms));
    return {
      // `own`: cuánto tiempo tiene dice algo que solo sabe esa persona (en cálculo, su nivel). A los demás, sin hora ni segundos
      clock: clock && { seat: clock.seat, kind: clock.kind, endsAt: secret ? null : clock.endsAt, ms: secret ? 0 : paused ? paused.left : clock.held ? t.budget[clock.seat] : clock.ms, bank },
      windows: Object.entries(t.windows).filter(([, w]) => !w.quiet || w.seat === seat).map(([key, w]) => ({ key, seat: w.seat, from: w.from, until: w.endsAt })),
      alarmAt: paused ? null : t.alarmAt, alone: aloneSince() !== null ? { since: aloneSince(), canFinishAt: aloneSince() + times().aloneFinishMs } : null,
      state: game.view(t.state, seat),
    };
  }
  /** Lo que ha pasado desde la última vez, sin recortar: cada cual ve lo que diga showEvent. */
  function takeNews() { const news = { events: t.news, animMs: t.newsMs }; t.news = []; t.newsMs = 0; return news; }

  /** Para guardarla mientras el servidor está apagado: parada, con lo que le quedaba a cada reloj. */
  function save() {
    if (!over()) {
      if (t.paused) t.paused = { ...t.paused, why: 'restart' }; else pause('restart');
      t.expected = all.map((i) => t.off[i] === null || Boolean(t.expected?.[i]));
    }
    return { ...t, news: [], newsMs: 0, state: game.save ? game.save(t.state) : t.state };
  }
  /** El servidor ya escucha: empieza a contar lo que se espera a la gente. */
  function serving() {
    if (over()) return;
    t.emptySince = now();
    t.paused.dueAt = now() + times().restartWaitMs;
  }

  // ───────── solo en las mesas de un lote ─────────

  /** Más reloj para todo el mundo, corra o no. `ms`, ya en el tiempo de la mesa. */
  function addTime(ms) {
    if (!batch || over() || !t.bank || !(ms > 0)) return false;
    const { clock } = t;
    t.bank = t.bank.map((left) => left + ms);
    if (banked(clock)) {
      clock.ms += ms;
      if (t.paused) t.paused.left += ms; else if (clock.endsAt !== null) clock.endsAt += ms;
    }
    count.seq += 1;
    note('mas-tiempo');
    return true;
  }
  /** El resultado lo pone quien lleva el lote. Vale también en pausa. */
  function rule(result) {
    if (!batch || over()) return false;
    note(`decide-${result}`);
    commit(sure(() => game.rule(t.state, result)));
    return true;
  }
  /** Lo que le queda a cada reloj ahora mismo y lo jugado. No toca nada. */
  function snapshot() {
    const { clock, paused } = t;
    return {
      bank: t.bank ? t.bank.map((ms, i) => Math.max(0, Math.round(clock?.seat === i && banked(clock) ? (paused ? paused.left : leftOf(clock)) : ms))) : null,
      playedMs: Math.max(0, Math.round(now() - t.startedAt - t.stoppedMs - (paused ? now() - paused.at : 0))),
    };
  }

  if (saved) for (const i of all) { t.off[i] ??= now(); t.shown[i] = true; }
  else commit(sure(() => game.create(batch ? { config, seats, starter, batch, resume } : { config, seats, starter, before, given }, rnd)), { turn: true });
  return {
    t, game, act, command, stop, go, tick, drop, back, here, rest, leave, finish, over, phase, view, takeNews, save, serving, addTime, rule, snapshot,
    now, nextAt: () => due()[0]?.at ?? null,
    isAway: (seat) => t.shown[seat], isResting: (seat) => t.resting[seat], isGone: (seat) => t.gone[seat],
    playedMs: () => Math.max(0, now() - t.startedAt - t.stoppedMs - (t.paused ? now() - t.paused.at : 0)),
  };
}
