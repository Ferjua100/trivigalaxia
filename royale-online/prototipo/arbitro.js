// El árbitro: por cada sala que empieza, el servidor juega la misma batalla desde las órdenes que pasan por el almacén, con el MISMO motor que la pantalla.
// No toca la sincronización ni las pantallas: solo impide escribir un final falso y dice al resto de la web quién ha ganado (para pagar).
import { en, fuera } from './arbol.js';
export async function creaArbitro({ almacen: A, juego, alAcabar = () => {}, tope = 15, copias = true, mazo = null }) {
  const m = (p) => import(`${juego}/src/${p}`);
  const [{ createOnlineBattle }, { createDuoBattle }, { setDeterministicMath }, { decodeCommand, isWireCommand, createCommandGuard }, { setupFromRoom }, { duoSetupFromRoom, duoSeatUids }, { fnv32 }, { loadContent }] = await Promise.all([m('battle/onlineSetup.js'), m('battle/duoSetup.js'), m('battle/detMath.js'), m('net/protocol.js'), m('net/room.js'), m('net/duoRoom.js'), m('battle/snapshot.js'), import(`${juego}/tests/unit/online_helpers.mjs`)]);
  setDeterministicMath(true);
  const content = loadContent(), salas = new Map(), stats = { ms: 0, larga: 0, ticks: 0, distintas: 0, abiertas: 0, copias: 0, copiaMax: 0, finIgual: 0, finOtro: 0, no: {} };
  function abre(ruta, sala) {
    if (salas.size >= tope || salas.has(ruta)) return null;
    const meta = sala.meta, duo = ruta.startsWith('duoRooms/'), ps = fuera(sala.players) || {}, uids = duo ? duoSeatUids(meta) : [meta.host, meta.guest];
    const setup = duo ? duoSetupFromRoom(fuera(meta), ps) : setupFromRoom(fuera(meta), ps, fuera(sala.draft) || {}), engine = duo ? createDuoBattle(content, setup) : createOnlineBattle(content, setup);
    const R = { ruta, duo, meta, uids, engine, cmds: uids.map(() => []), dado: uids.map(() => 0), fuera: uids.map(() => null), ido: uids.map(() => false), huellas: new Map(), guard: createCommandGuard({ content, rules: engine.state.rules, allowMath: meta.mode !== 'touchdown' }), fin: null, copia: 0, copiada: -1e9, desde: A.now() };
    salas.set(ruta, R); stats.abiertas++; return R;
  }
  function avanza(R, max = 400) {
    const s = en(A.datos, R.ruta.split('/')); if (!s) return salas.delete(R.ruta);
    R.uids.forEach((u, i) => { if (R.duo && !R.fuera[i]) { const o = s.out?.[u]; if (o) R.fuera[i] = { t: o.t, n: o.n }; } });
    const acks = R.uids.map((u) => s.ack?.[u] ?? { t: 0, n: 0 });
    R.uids.forEach((u, i) => { const l = s.cmds?.[u]; if (l) for (;;) { const c = l[String(R.cmds[i].length).padStart(6, '0')], x = c && { n: R.cmds[i].length, t: c.t, k: c.k, p: fuera(c.p ?? null) || {} }; if (!x || !isWireCommand(x)) break; R.cmds[i].push(x); } });
    const E = R.engine, a = performance.now();
    while (!E.state.ended && max-- > 0) {
      const T = E.state.tick + 1;
      if (!R.uids.every((u, i) => R.ido[i] || (R.fuera[i] ? R.cmds[i].length >= R.fuera[i].n : acks[i].t >= T && R.cmds[i].length >= acks[i].n))) break;
      R.uids.forEach((u, i) => {
        if (R.ido[i]) return; const side = R.duo ? (i < 2 ? 0 : 1) : i, l = R.cmds[i], seat = R.duo ? { seat: i } : {}, lim = R.fuera[i] ? Math.min(l.length, R.fuera[i].n) : l.length;
        while (R.dado[i] < lim && l[R.dado[i]].t <= T) { const c = l[R.dado[i]++], d = R.guard(side, c, decodeCommand(c.k, c.p), l); if (!d) continue; E.enqueue({ tick: T, side, ...seat, type: d.type, payload: d.payload }); if (R.duo && d.type === 'surrender') { R.ido[i] = true; break; } }
        if (!R.ido[i] && R.fuera[i] && T > R.fuera[i].t) { E.enqueue({ tick: T, side, ...seat, type: 'leave', payload: { why: 'out' } }); R.ido[i] = true; }
      });
      E.stepTick(); stats.ticks++;
      if (T % 60 === 0) { R.huellas.set(T, E.checksum()); if (R.huellas.size > 12) R.huellas.delete(R.huellas.keys().next().value); }
    }
    for (const u of R.uids) { const x = s.sum?.[u], h = x && R.huellas.get(x.t); if (h && h !== x.h && (x.e | 0) === R.copia && R.ultima !== `${u}${x.t}`) { R.ultima = `${u}${x.t}`; stats.distintas++; (R.raras ??= {})[u] = (R.raras?.[u] | 0) + 1; if (copias) copia(R); } }
    const ms = performance.now() - a; stats.ms += ms; stats.larga = Math.max(stats.larga, ms);
    if (E.state.ended) acaba(R, E.state.result.winner ?? -1, E.state.result.reason); else if (!R.duo && s.forfeit) acaba(R, s.forfeit.loser === R.meta.host ? 1 : 0, 'rivalLeft');
  }
  /** Una pantalla no va igual: se le manda la partida del servidor (la escribe el propio servidor en snap, donde ya la esperan las pantallas). */
  function copia(R) {
    if (A.now() - R.copiada < 2000 || R.engine.state.ended) return; R.copiada = A.now();
    const d = JSON.stringify(R.engine.snapshot()); stats.copias++; stats.copiaMax = Math.max(stats.copiaMax, d.length);
    A.escribe(true, [[`${R.ruta}/snap`, { id: ++R.copia, t: R.engine.state.tick, h: fnv32(d), d, ...(R.duo ? { by: 0 } : {}) }]]);
  }
  function acaba(R, w, r) { if (R.fin) return; R.fin = { w, r, t: R.engine.state.tick, h: R.engine.checksum() }; alAcabar({ ruta: R.ruta, uids: R.uids, meta: fuera(R.meta), ...R.fin, raras: R.raras }); setTimeout(() => salas.delete(R.ruta), 60_000).unref?.(); }
  const sala = (ps) => ((ps[0] === 'rooms' || ps[0] === 'duoRooms') && ps.length >= 3 ? ps.slice(0, 3).join('/') : null);
  function mira(auth, sets) {
      for (const [ps, v] of sets) {
        const r = sala(ps); if (!r || v === null) continue;
        const R0 = salas.get(r);
        if (R0 && ps[3] === 'snap' && copias) return 'árbitro: las copias las hace el servidor';
        if (R0 && ps[3] === 'cmds') { const ack = en(A.datos, [...ps.slice(0, 3), 'ack', auth.uid]); if (ack && v.t <= ack.t) return 'árbitro: orden para el pasado'; }
        if (ps[3] === 'players' && mazo && !mazo(auth.uid, fuera(v), fuera(en(A.datos, [...ps.slice(0, 3), 'meta'])))) return 'árbitro: ese mazo no es suyo';
        if (ps[3] === 'result') { const R = salas.get(r); if (!R) continue; if (!R.fin) avanza(R, 20000); if (R.fin) stats[v.h === R.fin.h ? 'finIgual' : 'finOtro']++; if (R.fin ? v.w !== R.fin.w : true) return `árbitro: final falso (${v.w}, y es ${R.fin ? R.fin.w : 'nadie aún'})`; }
      }
    return null;
  }
  A.ganchos.push({
    // Antes de guardar: el mazo lo comprueba la cuenta, y el final lo dice el árbitro.
    antes(auth, sets) { const no = mira(auth, sets); if (no) { const k = no.split(' (')[0]; stats.no[k] = (stats.no[k] | 0) + 1; } return no; },
    despues(auth, sets) { for (const [ps, v] of sets) { const r = sala(ps); if (!r) continue; if (ps[3] === 'meta' && !salas.has(r)) { const s = en(A.datos, ps.slice(0, 3)); if (s?.meta?.status === 'playing') { try { abre(r, s); } catch (e) { stats.sinAbrir = (stats.sinAbrir | 0) + 1; stats.porque = e.message; } } } else if (ps.length === 3 && v === null) salas.delete(r); } },
  });
  for (const k of ['rooms', 'duoRooms']) for (const c in en(A.datos, [k]) || {}) for (const r in A.datos[k][c]) { const s = A.datos[k][c][r]; if (s.meta?.status === 'playing') try { abre(`${k}/${c}/${r}`, s); } catch { /* rota */ } }   // el servidor ha vuelto: se rehace desde las órdenes
  const reloj = setInterval(() => { for (const R of salas.values()) if (!R.fin) { try { avanza(R); } catch (e) { console.error('[árbitro]', R.ruta, e); salas.delete(R.ruta); } } }, 100); reloj.unref();
  return { salas, stats, content, para: () => clearInterval(reloj) };
}
