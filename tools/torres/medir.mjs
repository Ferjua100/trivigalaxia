#!/usr/bin/env node
// ¿«Fácil» es fácil? Juega cientos de batallas haciendo de niño y cuenta cuántas gana.
//
//   node tools/torres/medir.mjs [--quien=torpe,atento] [--nivel=facil,normal,dificil] [--mazo=…] [--campo=…] [--veces=12] [--acierta=0,50,75,100] [--detalle]
//   --acierta: de cada 100 operaciones, las que acierta, en lugar de las suyas. Todo lo demás del muñeco sigue igual
//   Para probar otros ajustes sin tocar rivales.json:  --habilidad=0.2 --energia=0.6
//
// No es la máquina jugando por él: es un muñeco que hace lo que hace un niño, con la batalla de verdad y sus mismas órdenes.
//   torpe    tarda de 5 a 10 s entre carta y carta, echa la que sea donde sea de su lado (y los hechizos donde caigan), falla 4 operaciones de cada 10 y tarda de 6 a 14 s en contestar
//   muytorpe  tarda de 8 a 15 s, falla 55 de cada 100 y contesta en 8-18 s; lo demás, como el torpe
//   atento   tarda de 3 a 6 s, elige entre las que puede pagar, las echa cerca de un puente, apunta los hechizos a una tropa, falla 15 de cada 100 y contesta en 3-8 s
// Mientras se contesta el campo va cuatro veces más despacio, y hay una operación cada 18 s como mucho: como en la pantalla.
import { pathToFileURL } from 'node:url';
import { buildContent } from '../../shared/torres/src/core/contentLoader.js';
import { buildBattleConfig, createBattle } from '../../shared/torres/src/battle/battleSetup.js';
import { checkDeploy } from '../../shared/torres/src/battle/anywhere.js';
import { setDeterministicMath } from '../../shared/torres/src/battle/detMath.js';
import { createRng } from '../../shared/torres/src/core/rng.js';
import { CAMPOS, MAZOS, NIVELES } from '../../shared/torres/contrato.js';
import { contenido } from './contenido.mjs';

export const NIVEL_MOTOR = { facil: 'easy', normal: 'normal', dificil: 'hard' };
export const QUIEN = {
  muytorpe: { espera: [8, 15], contesta: [8, 18], falla: 0.55, puente: 0.1, apunta: 0.1, pagable: 0.4 },
  torpe: { espera: [5, 10], contesta: [6, 14], falla: 0.4, puente: 0.15, apunta: 0.2, pagable: 0.5 },
  atento: { espera: [3, 6], contesta: [3, 8], falla: 0.15, puente: 0.75, apunta: 0.8, pagable: 0.9 },
};
const LENTO = 0.25, TIC = 1 / 30;

export const preparar = () => { const { raw, manifest, mazos } = contenido(); return { content: buildContent(raw, manifest), mazos }; };
/** Igual que la pantalla (torres/pantalla/datos.js): hay una prueba que lo compara. */
export function configurar({ content, mazos }, { mazo, campo, nivel, semilla }) {
  setDeterministicMath(true);
  return buildBattleConfig(content, { modeId: 'classic', arenaId: campo, difficulty: NIVEL_MOTOR[nivel], seed: semilla, aiDeck: mazos[mazo].rival, opponentName: 'La máquina' }, { deck: mazos[mazo].cartas, levels: 1, level: 1, name: 'Tú' });
}

/** `acierta`, de 0 a 1: cambia solo cuántas operaciones acierta. */
export function jugar(datos, elegido, quien, acierta = 1 - QUIEN[quien].falla) {
  const q = QUIEN[quien], motor = createBattle(configurar(datos, elegido)), st = motor.state, yo = st.players[0], premio = st.rules.mathBonus, azar = createRng((elegido.semilla ^ 0x5bd1e995) >>> 0);
  const entre = ([a, b]) => a + (b - a) * azar.next(), de = (id) => datos.content.cardsById[id];
  let proxima = entre(q.espera) / 2, quiere = null, operacion = -Infinity, bien = 0, mal = 0, pendiente = null;
  const contestar = () => { const si = azar.next() < acierta; if (si) { if (++bien % premio.every === 0) motor.enqueue({ tick: st.tick + 1, side: 0, type: 'bonusElixir', payload: { amount: premio.elixir } }); } else mal++; return si; };
  function donde(d) {
    for (let i = 0; i < 40; i++) {
      let x = 1 + 16 * azar.next(), y = d.type === 'spell' || d.anywhere ? 2 + 28 * azar.next() : 17.5 + 13 * azar.next();
      const malas = st.entities.filter((e) => e.side === 1 && e.alive && e.kind !== 'tower');
      if (d.type === 'spell' && malas.length && azar.next() < q.apunta) { const e = malas[azar.int(0, malas.length - 1)]; x = e.x; y = e.y; }
      else if (d.type !== 'spell' && azar.next() < q.puente) { x = (azar.next() < 0.5 ? 3.5 : 14.5) + azar.next() * 2 - 1; y = 18 + 4 * azar.next(); }
      if (checkDeploy(st, 0, d, x, y).ok) return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
    }
    return null;
  }
  while (!st.ended && st.tick < 9000) {
    if (pendiente && st.time >= pendiente.cuando) { motor.enqueue({ tick: st.tick + 1, side: 0, type: pendiente.type, payload: pendiente.hecho(contestar()) }); pendiente = null; proxima = st.time + entre(q.espera); }
    else if (!pendiente && st.time >= proxima) {
      const poder = st.entities.find((e) => e.side === 0 && e.alive && e.active && e.active.cd <= 0.05 && e.deployTimer <= 0);
      if (poder && azar.next() < 0.7) pendiente = { cuando: st.time + entre(q.contesta) * LENTO, type: 'ability', hecho: (si) => ({ unitId: poder.id, quality: si ? 1 : 0 }) };
      else {
        const pagables = yo.hand.filter((id) => de(id).cost <= yo.elixir);
        if (!quiere || !yo.hand.includes(quiere)) quiere = azar.next() < q.pagable && pagables.length ? pagables[azar.int(0, pagables.length - 1)] : yo.hand[azar.int(0, yo.hand.length - 1)];
        const d = de(quiere), sitio = yo.elixir >= d.cost ? donde(d) : null;
        if (sitio) {
          const orden = (buff) => ({ cardId: d.id, ...sitio, buff });
          if (d.mathGate && st.time - operacion >= (st.rules.mathGateCooldown ?? 18)) { operacion = st.time; pendiente = { cuando: st.time + entre(q.contesta) * LENTO, type: 'deploy', hecho: (si) => orden(si ? { statMult: premio.statMult } : null) }; }
          else { motor.enqueue({ tick: st.tick + 1, side: 0, type: 'deploy', payload: orden(null) }); proxima = st.time + entre(q.espera); }
          quiere = null;
        } else proxima = st.time + 0.5;
      }
    }
    motor.stepTick();
  }
  const s = motor.summary(0);
  return { gana: s.result === 'win', empata: s.result === 'draw', estrellas: s.crowns, rival: s.enemyCrowns, segundos: st.tick * TIC, cartas: s.cardsPlayed, bien, mal, ordenes: st.log.filter((o) => o.side === 0), suma: motor.checksum(), motivo: s.reason };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1].split(',') ?? d;
  const ids = (l) => l.map((x) => x.id), datos = preparar(), prueba = { ...(arg('habilidad') ? { skill: Number(arg('habilidad')[0]) } : {}), ...(arg('energia') ? { aiElixirMult: Number(arg('energia')[0]) } : {}) }, veces = Number(arg('veces', ['12'])[0]), detalle = process.argv.includes('--detalle'), pc = (a, b) => `${Math.round((100 * a) / b)} %`;
  if (Object.keys(prueba).length) for (const n of Object.values(NIVEL_MOTOR)) datos.content.rivales[n] = prueba;
  for (const quien of arg('quien', ['muytorpe', 'torpe', 'atento'])) for (const nivel of arg('nivel', ids(NIVELES))) for (const acierta of arg('acierta', [100 * (1 - QUIEN[quien].falla)])) {
    let n = 0, g = 0, e = 0, op = 0, bien = 0, seg = 0, ord = 0, kb = 0; const por = {};
    for (const mazo of arg('mazo', ids(MAZOS))) for (const campo of arg('campo', ids(CAMPOS))) for (let i = 0; i < veces; i++) {
      const r = jugar(datos, { mazo, campo, nivel, semilla: 1000 + i * 7919 + CAMPOS.findIndex((c) => c.id === campo) * 104729 }, quien, acierta / 100);
      n++; g += r.gana; e += r.empata; op += r.bien + r.mal; bien += r.bien; seg += r.segundos; ord = Math.max(ord, r.ordenes.length); kb = Math.max(kb, JSON.stringify(r.ordenes.map(({ tick, type, payload }) => ({ tick, type, payload }))).length);
      for (const k of [mazo, campo]) { (por[k] ??= [0, 0])[1]++; por[k][0] += r.gana; }
    }
    console.log(`${quien.padEnd(8)} ${nivel.padEnd(8)} acierta ${String(Math.round(acierta)).padStart(3)} % · gana ${String(g).padStart(3)} de ${n} (${pc(g, n)}), empata ${e} · ${(op / n).toFixed(1)} operaciones, ${(seg / n).toFixed(0)} s · órdenes, como mucho ${ord} (${(kb / 1024).toFixed(1)} KB)`);
    if (detalle) console.log(`        ${Object.entries(por).map(([k, [a, b]]) => `${k} ${pc(a, b)}`).join(' · ')}`);
  }
}
