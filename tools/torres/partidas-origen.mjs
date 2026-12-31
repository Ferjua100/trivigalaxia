#!/usr/bin/env node
// Juega las 72 partidas de partidas.mjs con el motor y los datos DE ORIGEN y guarda sus huellas en partidas.json. Solo lee el origen.
//
//   TORRES_ORIGEN=/ruta/al/juego node tools/torres/partidas-origen.mjs
//
// Hay que repetirlo si cambian los mazos (datos/mazos.json) o los ajustes de la máquina (datos/rivales.json): son otras partidas.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { contenido } from './contenido.mjs';
import { jugarTodas } from './partidas.mjs';

const O = process.env.TORRES_ORIGEN;
if (!O) { console.error('Falta TORRES_ORIGEN: la carpeta del juego de origen.'); process.exit(2); }
const de = (f) => import(pathToFileURL(join(O, 'src', f)));
const { buildContent } = await de('core/contentLoader.js'), { buildBattleConfig, createBattle } = await de('battle/battleSetup.js'), { setDeterministicMath } = await de('battle/detMath.js');
const manifiesto = JSON.parse(readFileSync(join(O, 'content/manifest.json'), 'utf8')), crudo = {};
for (const [k, f] of Object.entries(manifiesto.files)) crudo[k] = JSON.parse(readFileSync(join(O, 'content', f), 'utf8'));
crudo.balance ??= JSON.parse(readFileSync(join(O, 'content/balance.json'), 'utf8'));
const content = buildContent(crudo, manifiesto), { raw, mazos } = contenido();
setDeterministicMath(true);
const huellas = jugarTodas({ createBattle, configurar(p, difficulty) {
  const { skill, aiElixirMult } = raw.rivales[difficulty], arena = content.arenasById[p.campo];
  const c = buildBattleConfig(content, { modeId: 'classic', arenaId: p.campo, difficulty, seed: p.semilla, aiDeck: mazos[p.mazo].rival, modifiers: { aiLevelBonus: 1 - arena.aiLevel, aiElixirMult } }, { deck: mazos[p.mazo].cartas, levels: 1, level: 1, name: 'Tú' });
  // En el origen cada lado puede llevar otro personaje en las torres; aquí, los dos el mismo.
  const troop = content.towerTroopsById[raw.tower_troops.default];
  return { ...c, aiSkill: skill, towerTroops: [troop, troop], towerTroopIds: [troop.id, troop.id] };
} });
writeFileSync(new URL('./partidas.json', import.meta.url), `${JSON.stringify(huellas, null, 1)}\n`);
console.log(`${Object.keys(huellas).length} partidas del motor de origen, guardadas.`);
