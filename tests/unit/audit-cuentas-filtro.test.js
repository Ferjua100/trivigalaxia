// Auditoría «Cuentas, sesiones y HTTP»: regresiones del filtro de nombres.
//   CTA-1: letras disfrazadas (cirílico, griego, ancho completo, negritas matemáticas) en nombres de invitado.
//   CTA-5: insultos y términos sexuales o violentos escritos de corrido en apodos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findProfanity } from '../../server/lib/profanity.js';
import { parseGuestName } from '../../server/realtime/lib/config.js';
import { checkUsername } from '../../server/services/users.js';
import { findBadWord } from '../../server/services/custom/validate.js';

const codeOf = (fn) => { try { fn(); return 'ok'; } catch (err) { return err.code; } };

// «рuta» lleva р cirílica; «mіerda», і ucraniana; «Саbrоn» y «Тоntо», varias cirílicas; «Hitlеr», е cirílica.
const DISGUISED = ['рuta', 'ｐｕｔａ', 'mіerda', 'Саbrоn', 'Тоntо', '𝐩𝐮𝐭𝐚', 'Hitlеr', 'ρυτα', 'рenе'];

test('CTA-1: un invitado del modo clase no entra con letras que se hacen pasar por latinas', () => {
  for (const name of DISGUISED) assert.equal(codeOf(() => parseGuestName(name)), 'bad_name', `debería rechazar «${name}»`);
  // Tampoco letras latinas «raras» que el filtro no sabría leer, ni cifras de otros alfabetos.
  for (const name of ['puŧa', 'pøta', 'Leo ٣', 'Ana ３']) assert.equal(codeOf(() => parseGuestName(name)), 'bad_name', `debería rechazar «${name}»`);
});

test('CTA-1: siguen valiendo los nombres normales, también catalanes, gallegos o con diéresis', () => {
  for (const name of ['Lucía G', 'Equipo 3', 'Àlex', 'Gonçal', 'Núria', 'Mònica B', 'Lluïsa', 'Iñigo', 'Pingüino', 'Zoë']) {
    assert.equal(parseGuestName(name), name);
  }
  assert.equal(parseGuestName('Luci\u0301a'), 'Lucía', 'la tilde suelta (NFD) se junta con su letra');
});

test('CTA-1: el filtro lee como latinas las letras disfrazadas (títulos de sala y paquetes propios)', () => {
  for (const text of DISGUISED) assert.notEqual(findProfanity(text), null, `debería detectar «${text}»`);
  assert.notEqual(findBadWord('Mi pregunta de рuta madre'), null);
  for (const text of ['Ángulo α de 30°', 'π vale 3,14', 'Lucía', 'Àlex']) assert.equal(findProfanity(text), null, `no debería saltar con «${text}»`);
});

test('CTA-5: los apodos compuestos o con raíces evidentes no pasan', () => {
  const bad = [
    'chupapollas', 'pollagorda', 'caraculo', 'penegrande', 'follando', 'pornhub', 'violar', 'tevoyamatar', 'gilipoyas',
    'tetasgrandes', 'lameculos', 'kys', 'comepollas', 'soplapollas', 'culogordo', 'tontodelculo', 'tefollo', 'violacion',
    'teviolo', 'penis', 'bigdick', 'hacerpajas', 'mamada', 'comemela', 'cagoendios', 'pvta', 'fvck', 'fuk', 'gilipolas',
  ];
  for (const name of bad) {
    assert.notEqual(findProfanity(name), null, `debería bloquear «${name}»`);
    const check = checkUsername(name);
    assert.deepEqual([check.ok, check.reason], [false, 'bad_word'], `checkUsername(«${name}»)`);
  }
});

test('CTA-5: sin falsos positivos con palabras inocentes que empiezan igual', () => {
  const good = [
    'Pollito', 'Pollo', 'Ampollas', 'Pollastre', 'Penelope', 'Penetrar', 'Culombio', 'Culotte', 'Tontin', 'Tetera',
    'Follon', 'Violeta', 'Violin', 'Violonchelo', 'Mamá', 'Portero', 'Chicago', 'Calculo', 'Musculo', 'Torpedo7',
  ];
  for (const name of good) assert.equal(findProfanity(name), null, `no debería bloquear «${name}»`);
});
