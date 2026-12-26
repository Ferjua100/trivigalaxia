// «Clásicos» · LA CINTA: 60 `tb_room` seguidos de una partida, tal como le llegan a Nora (docs/CLASICOS.md §17.4). Con ella se mide si la mesa da tirones:
// /dev/clasicos-mesa.html?cinta=1. Sale de una partida jugada con las reglas de verdad (tests/clasicos-ejemplos-kit.js) y se rehace con
//   node tests/clasicos-cinta.js --escribir
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { jugar, mesaDeMentira } from './clasicos-ejemplos-kit.js';

export const LONG = 60;
const WANTED = ['deal', 'play', 'solved', 'draw', 'skipped', 'direction', 'call', 'doubt'];
/** Los primeros 60 de una partida de cálculo en la que pasa de todo. */
export function makeTape() {
  for (let i = 1; i <= 4000; i++) {
    const tape = [], table = mesaDeMentira({ seed: `cinta-${i}`, n: 4, config: { calc: true }, onChange: (t) => tape.push(t.room('p1')) }).start();
    for (let k = 0; k < 300 && tape.length < LONG && !table.over(); k++) jugar(table, { right: 0.8 });
    const seen = new Set(tape.slice(0, LONG).flatMap((m) => m.events.map((e) => e.t)));
    if (tape.length >= LONG && tape.slice(0, LONG).every((m) => m.phase === 'playing') && WANTED.every((t) => seen.has(t)) && tape.slice(0, LONG).some((m) => m.events.some((e) => e.t === 'solved' && e.seat === 0 && !e.ok))) return tape.slice(0, LONG);
  }
  throw new Error('no ha salido ninguna partida así');
}
if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--escribir')) {
  const tape = makeTape();
  writeFileSync(new URL('../public/dev/clasicos-cinta.js', import.meta.url), `// «Clásicos» · 60 \`tb_room\` SEGUIDOS de una partida de cálculo de cuatro personas, como le llegan a Nora. HECHO A MÁQUINA: node tests/clasicos-cinta.js --escribir
export const TAPE = [
${tape.map((m) => `  ${JSON.stringify(m)},`).join('\n')}
];
`);
  console.log(`${tape.length} instantáneas`);
}
