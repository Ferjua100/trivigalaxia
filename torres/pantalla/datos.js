// Torres · de los datos y lo elegido a una batalla lista: sin DOM, para poder repetirla también en las pruebas.
//
//   leer(json)                         contenido.json → { content, mazos, frases }
//   configurar(datos, { mazo, campo, nivel, semilla })     lo que recibe el motor: cartas al mismo nivel en los dos lados
//   repetir(datos, resultado)          vuelve a jugar un resultado con sus órdenes y devuelve cómo acaba
import { buildContent } from '@motor/core/contentLoader.js';
import { buildBattleConfig, createBattle } from '@motor/battle/battleSetup.js';
import { setDeterministicMath } from '@motor/battle/detMath.js';

export const NIVEL_MOTOR = { facil: 'easy', normal: 'normal', dificil: 'hard' };
export const RESULTADO = { win: 'gana', lose: 'pierde', draw: 'empate' };

export const leer = (json) => ({ content: buildContent(json.raw, json.manifest), mazos: json.mazos, frases: json.frases });

export function configurar({ content, mazos }, { mazo, campo, nivel, semilla }) {
  setDeterministicMath(true);
  const lados = mazos[mazo];
  if (!content.arenasById[campo] || !lados) throw new Error(`faltan los datos de ${mazo} en ${campo}`);
  return buildBattleConfig(content, { arenaId: campo, difficulty: NIVEL_MOTOR[nivel], seed: semilla, aiDeck: lados.rival, opponentName: 'La máquina' }, { deck: lados.cartas, levels: 1, name: 'Tú' });
}

export const empezar = (config) => createBattle(config);

export function repetir(datos, r) {
  const motor = empezar(configurar(datos, r));
  for (const { tick, type, payload } of r.ordenes) motor.enqueue({ tick, side: 0, type, payload });
  while (!motor.state.ended && motor.state.tick < 20_000) motor.stepTick();
  const s = motor.summary(0);
  return { resultado: RESULTADO[s.result], motivo: s.reason, estrellas: s.crowns, estrellasRival: s.enemyCrowns, tick: motor.state.tick };
}
