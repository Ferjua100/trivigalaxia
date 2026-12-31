// Los datos de shared/torres/datos en el orden en que viajan: { raw, manifest, mazos }. Lo usan juntar.mjs, medir.mjs y las pruebas.
import { readFileSync } from 'node:fs';

const leer = (f) => JSON.parse(readFileSync(new URL(`../../shared/torres/datos/${f}.json`, import.meta.url), 'utf8'));
export const PIEZAS = ['cartas', 'criaturas', 'campos', 'reglas', 'torres', 'rivales', 'mazos'];
export function contenido() {
  const [cards, tokens, arenas, game_modes, { progression, tower_troops, torres }, rivales, mazos] = PIEZAS.map(leer);
  return { raw: { cards, tokens, arenas, game_modes, progression, tower_troops, torres, rivales }, manifest: { contentVersion: '1' }, mazos };
}
