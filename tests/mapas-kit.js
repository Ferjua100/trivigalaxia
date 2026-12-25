// Utilidades de los tests de tocar el mapa (tests/**/mapas-*.test.js). El mapa y sus preguntas son los de tests/fixtures/maps.js.
import assert from 'node:assert/strict';
import { MAP_ID, mapCatalog } from './fixtures/maps.js';

/** Alfa y Beta, planetas normales con unas cuantas de tocar; Rumbo, un planeta de mapas (imageOnly + maps). */
export const MAP_PACKS = Object.freeze([
  { id: 'alfa', formatQuestions: true, mapQuestions: true },
  { id: 'beta', formatQuestions: true },
  { id: 'rumbo', imageOnly: true, maps: true, formatQuestions: true, mapQuestions: true },
]);
export const NOW = Object.freeze({ formats: 2 });
export const BEFORE = Object.freeze({ formats: 1 });
export const isTap = (q) => q.t === 'tap';
export const zones = mapCatalog[MAP_ID].zones;
export const nameOf = (n) => Object.values(zones).find((zone) => zone.n === n).name;

const SECRETS = [MAP_ID, 'esquina', ...Object.keys(zones), ...Object.values(zones).map((zone) => zone.name)];
const WORDS = new RegExp(`(?<![\\p{L}\\p{N}])(?:${SECRETS.join('|')})(?![\\p{L}\\p{N}])`, 'iu');

/** Nada de lo recibido (objeto o texto) nombra el mapa, una zona ni un punto. */
export function assertNoNames(value, label = '') {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  const found = WORDS.exec(text);
  assert.equal(found, null, `${label}: dice «${found?.[0]}» en ${text.slice(Math.max(0, (found?.index ?? 0) - 120), (found?.index ?? 0) + 60)}`);
}

/** Hace que a ese jugador le toque primero una pregunta que cumpla `want`: las demás del planeta, ya vistas. */
export function onlyFresh(srv, userId, want, packId = 'alfa') {
  srv.services.questions.markSeen(userId, srv.services.packs.get(packId).questions.filter((q) => !want(q)).map((q) => q.id));
}
