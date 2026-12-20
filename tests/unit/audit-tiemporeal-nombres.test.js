// Auditoría «juego online en tiempo real», RT-2: nombres de invitado con letras Unicode «disfrazadas»
// (negrita/cursiva matemática, ancho completo, versalitas, cirílico) que el filtro no leía y que se
// veían en el proyector de la clase. Complementa CTA-1/CTA-2 (tests/*/audit-cuentas-*).
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGuestName } from '../../server/realtime/lib/config.js';

const codeOf = (fn) => {
  try { fn(); } catch (err) { return err.code; }
  return null;
};

test('RT-2: los nombres de invitado con letras disfrazadas se rechazan con bad_name', () => {
  // Los mismos que en la auditoría: todos salían ACEPTADOS tal cual.
  for (const name of ['𝐏𝐮𝐭𝐚', 'ｐｕｔａ', 'Рuта', 'ᴘᴜᴛᴀ', '𝓶𝓲𝓮𝓻𝓭𝓪', 'ｍｉｅｒｄａ', 'ρυτα']) {
    assert.equal(codeOf(() => parseGuestName(name)), 'bad_name', name);
  }
  // Y también aunque no formen una palabrota: otros alfabetos o letras «de adorno» no entran.
  for (const name of ['Ｌｕｃｉａ', '𝐋𝐮𝐜𝐢𝐚', 'ʟᴜᴄɪᴀ', 'Лucia']) assert.equal(codeOf(() => parseGuestName(name)), 'bad_name', name);
});

test('RT-2: los nombres normales de una clase siguen valiendo', () => {
  for (const [input, expected] of [['Lucía G', 'Lucía G'], ['Àlex', 'Àlex'], ['Equipo 3', 'Equipo 3'], ['Begoña', 'Begoña'], ['Güell', 'Güell'], ['Joan Çanet', 'Joan Çanet']]) {
    assert.equal(parseGuestName(input), expected);
  }
});
