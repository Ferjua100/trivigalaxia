// Revisión final, MUL-3: el filtro de apodos y nombres de invitado dejaba pasar insultos disfrazados
// («Kbron», «Cono») y burlas de patio («Gordo Asqueroso», «Lucia Gorda») que se proyectan en la pizarra.
import test from 'node:test';
import assert from 'node:assert/strict';
import { findNameProfanity, findProfanity } from '../../server/lib/profanity.js';
import { parseGuestName } from '../../server/realtime/lib/config.js';
import { checkUsername } from '../../server/services/users.js';

const codeOf = (fn) => {
  try { fn(); } catch (err) { return err.code; }
  return null;
};

// Los ACEPTADOS de la revisión (nombres.mjs) y sus variantes.
const BAD_NAMES = [
  'Gili', 'Kbron', 'Mariquita', 'Gordo Asqueroso', 'Feo', 'Cono', 'Moro', 'Paleto', 'Pringado', 'Cerdo', 'Marrano', 'Meon',
  'Lucia Gorda', 'Lucía Gorda', 'LuciaGorda', 'luciagorda', 'gordalucia', 'Kavron', 'Kapuyo', 'Kulo', 'Qlo', 'Jilipoyas',
  'Koño', 'Gordaco', 'Gordinflon', 'G0rd0', 'Ka Bron', 'Gooordo', 'Pablo Cerdo', 'Asquerosa', 'Pringao', 'Mariquita7',
];
const GOOD_NAMES = [
  'Lucía G', 'Àlex', 'Equipo 3', 'Begoña', 'Güell', 'Joan Çanet', 'Pedro', 'Cacahuete', 'Esteban', 'Gordon', 'Paco',
  'Coco', 'Vicky', 'Lucia Mora', 'Marcos', 'Kike', 'Quique', 'Ana Lacerda', 'Valeria', 'Victor', 'Gonzalo', 'Iker',
  'Conchi', 'Consuelo', 'Conor', 'Konrad', 'Gordillo', 'Cerezo', 'Moruno', 'Morales', 'Kakashi', 'Cuervo', 'Ciervo',
  'Superestrella', 'Dragon99', 'Pikachu', 'Hermione', 'Acuario', 'Bocadillo', 'Fernando',
];

test('MUL-3: los apodos de invitado disfrazados o de burla se rechazan con bad_name', () => {
  for (const name of BAD_NAMES) {
    assert.ok(findNameProfanity(name), `debería bloquear «${name}»`);
    assert.equal(codeOf(() => parseGuestName(name)), 'bad_name', name);
  }
});

test('MUL-3: los nombres normales de una clase siguen valiendo', () => {
  for (const name of GOOD_NAMES) {
    assert.equal(findNameProfanity(name), null, `no debería bloquear «${name}»`);
    assert.equal(parseGuestName(name), name);
  }
});

test('MUL-3: el registro de apodos usa el mismo filtro estricto', () => {
  for (const name of ['Kbron', 'LuciaGorda', 'GordoAsqueroso', 'Pringado_9', 'Mariquita']) {
    assert.equal(checkUsername(name).reason, 'bad_word', name);
  }
  for (const name of ['Lucia_2014', 'Gordon', 'SuperGato', 'Conchi']) assert.equal(checkUsername(name).ok, true, name);
});

test('MUL-3: en los textos de preguntas siguen valiendo las palabras normales', () => {
  for (const text of ['El cono tiene una base', '¿Cuántas patas tiene un cerdo?', 'El cateto mide 3 cm']) {
    assert.equal(findProfanity(text), null, text);
  }
});

test('un apodo no sirve para mandar un mensaje a un niño: ni amenazas, ni citas, ni fotos, ni teléfonos', () => {
  for (const name of ['MandameFotosYa', 'VenSolaAlParque', 'TeOdioVera876', 'TeVoyAPegar', 'NadieTeQuiere', 'EresHorrible', 'Tel612345678', '612_345_678', 'DimeDondeVives', 'tevoyapegar', 'M4ndameF0tos']) {
    assert.equal(checkUsername(name).reason, 'bad_word', name);
  }
  assert.equal(codeOf(() => parseGuestName('Ven sola al baño')), 'bad_name');
  for (const name of ['CometaVeloz', 'Lucia_2014', 'MiGatoLuna', 'TeQuieroMama', 'LocoPorElFutbol', 'AgenteSecreto7', 'MariaDe6', 'RealMadrid7', 'AnaG_4B', 'Calvo', 'Mora', 'NoSeQuePoner', 'Leo12345']) {
    assert.equal(checkUsername(name).ok, true, name);
  }
  // Un equipo, un nombre de pila que también es un grito, un apellido, un saludo, y fechas o números redondos: ningún teléfono empieza así.
  for (const name of ['FCBarcelona7', 'FCSevilla', 'Socorro', 'Cabezon', 'HolaZorro', 'Zorrito', 'Zorrito7', 'HolaMono', 'Leo120315', 'Izan10102015', 'Vera20151010', 'Lucas20152016', 'Nora100000', 'Leo_12_03_15']) {
    assert.equal(checkUsername(name).ok, true, name);
  }
  for (const name of ['Leo612034', 'Leo1203156', 'Vega987654', 'Leo_61_20_34', 'Leo320115', 'HolaApestosa', 'HolaTeOdio', 'AyudaPorFavor', 'MePegan']) assert.equal(checkUsername(name).reason, 'bad_word', name);
  for (const name of ['Marco Calvo', 'Ana Mora', 'Equipo 3', 'Socorro']) assert.equal(parseGuestName(name), name);
});
