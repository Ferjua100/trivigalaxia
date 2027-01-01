#!/usr/bin/env node
// Pasa las pruebas de red del juego de ORIGEN, sin cambiarlas, contra nuestro servidor y nuestro cliente (docs/ROYALE-EN-LINEA.md §11). El original no se toca.
//
//   ARBITRO=1                                         además, con el árbitro llevando cada batalla
//   ROYALE_ORIGEN=/ruta node tools/royale/pruebas-de-red.mjs [match rules clans_flow …]      sin nombres, todas las que valen aquí
//
// Las de las cuentas con apodo y PIN (accounts_*, y mathclass_rules y mathclass_old_rules, que empiezan creando dos) no: aquí la cuenta es la de la web. Son varios minutos.
// Por lo mismo falla una de league: «alumno con cuenta».
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { banco, paqueteDeFirebase } from '../../tests/royale-red-kit.js';

if (!process.env.ROYALE_ORIGEN) { console.error('Falta decir dónde está el juego de origen: ROYALE_ORIGEN=/ruta'); process.exit(1); }
const ORIGEN = resolve(process.env.ROYALE_ORIGEN), COLA = '.emu.test.mjs';
const todas = readdirSync(join(ORIGEN, 'tests/net')).filter((f) => f.endsWith(COLA) && !/^(accounts_|mathclass_(old_)?rules)/.test(f)).map((f) => f.slice(0, -COLA.length));
const pedidas = process.argv.slice(2).length ? process.argv.slice(2) : todas;

const paquete = paqueteDeFirebase();
let mal = 0;
for (const nombre of pedidas) {
  const servidor = await banco({ reglas: JSON.parse(readFileSync(join(ORIGEN, 'database.rules.json'), 'utf8')), arbitra: Boolean(process.env.ARBITRO) });
  const env = { ...process.env, FIREBASE_DATABASE_EMULATOR_HOST: `127.0.0.1:${servidor.port}`, FIREBASE_AUTH_EMULATOR_HOST: `127.0.0.1:${servidor.port}`, MR_FIREBASE_SDK_DIR: paquete.raiz, RITMO: process.env.RITMO ?? '8' };
  const prueba = spawn(process.execPath, ['--test', '--test-reporter=tap', '--test-concurrency=1', '--test-force-exit', '--test-timeout=240000', `tests/net/${nombre}${COLA}`], { cwd: ORIGEN, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let sale = '';
  prueba.stdout.on('data', (trozo) => { sale += trozo; });
  prueba.stderr.on('data', (trozo) => { sale += trozo; });
  const empieza = Date.now();
  await new Promise((bien) => { prueba.on('exit', bien); });
  const cuenta = (que) => Number(new RegExp(`^# ${que} (\\d+)`, 'm').exec(sale)?.[1] ?? 0), fallan = sale.split('\n').filter((l) => /^\s*not ok|^\s+error: /.test(l));
  mal += cuenta('fail') + cuenta('cancelled') + (cuenta('pass') ? 0 : 1);
  console.log(`${nombre}: ${cuenta('pass')} bien, ${cuenta('fail') + cuenta('cancelled')} mal, ${cuenta('skipped')} saltadas (${Math.round((Date.now() - empieza) / 1000)} s)`);
  if (servidor.finales.length) console.log(`   árbitro: ${servidor.finales.map(({ duo, w, r, raras }) => `${duo ? '2c2 ' : ''}${w ?? 'sin'}/${r}${Object.keys(raras).length ? ' ¡distintas!' : ''}`).join(' · ')}`);
  const suelto = sale.split('\n').filter((l) => /royale: /.test(l)); if (suelto.length) console.log(suelto.slice(0, 5).join('\n'));
  for (const linea of fallan.slice(0, 20)) console.log(`   ${linea.trim()}`);
  await servidor.close();
}
paquete.quita();
process.exit(mal ? 1 : 0);
