// Gigantes y experto de prueba (docs/CRUCIGRAMAS.md §13), con palabras de verdad y sin repetir nada de los bancos publicados.
//
//   const srv = await startTestServer({ crosswords: true });
//   writeSpecials(srv.config.CONTENT_DIR, ['barrio', 'campamento']);     // antes de crear el servicio de contenido: se lee al arrancar
//
// Añade «n» a las palabras de los 20 de esos mapas y les pone SAMPLE_GIANT, y monta crosswords.giants.json. Los demás quedan sin acabar.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildGiants, stringifyGiants } from '../../tools/crosswords/especiales.mjs';

const f = (w, z, e, h, x) => ({ w, z, e, h, ...(x ? { x } : {}) });
/** 16 filas (7 + 9) y 13 columnas: el tablero más grande que se permite a lo ancho. */
export const SAMPLE_GIANT = Object.freeze({ s: 'LA PLAZA DEL BARRIO', t: '¡Aquí nos vemos todas las tardes para merendar y jugar!', words: [
  f('BIBLIOTECA', 1, 'Aquí te prestan cuentos y se habla bajito', 'Casa llena de historias donde manda el silencio', 'Muchas también prestan películas y juegos de mesa.'),
  f('SEMÁFORO', 1, 'Cuando se pone rojo, los coches paran', 'Tiene tres ojos y nunca abre dos a la vez'),
  f('PAPELERA', 1, 'Ahí tiras el envoltorio de la merienda', 'Come envoltorios todo el día y sigue con la boca abierta'),
  f('TELÉFONO', 1, 'Suena, lo coges y dices «¿diga?»', 'Lleva tu voz muy lejos sin moverse de la mano'),
  f('FARMACIA', 1, 'Venden jarabes y tiritas, y tiene una cruz verde', 'Su cruz verde se enciende para que la encuentre quien tose'),
  f('ALMUERZO', 2, 'Lo que comes a mediodía', 'Cita del estómago con el reloj cuando el sol está arriba'),
  f('APARCAMIENTO', 2, 'Sitio para dejar el coche', 'Hotel de coches: cada uno duerme entre dos rayas', 'Algunos tienen luces que avisan de los sitios libres.'),
  f('BOCADILLO', 1, 'Pan con queso o jamón que llevas al recreo', 'También es la nube donde hablan los personajes de un cómic'),
  f('SEÑORES', 2, 'Hombres mayores, dicho con mucha educación', 'Así empieza un cartero muy serio: estimados…'),
  f('COLUMPIO', 1, 'Te sientas, te empujan y vas y vienes', 'Cuanto más lo empujan, más lejos quiere llegar, y siempre vuelve'),
  f('TOBOGÁN', 1, 'Subes por la escalera y bajas sentado', 'Se tarda más en subir que en bajar, y nadie se queja'),
  f('CALENDARIO', 2, 'En él miras qué día es hoy', 'Tiene doce hojas y pierde una cada mes'),
  f('CARRETERA', 1, 'Por ella van los coches de un pueblo a otro', 'Cinta gris que no se acaba nunca y no se enrolla'),
  f('PERIÓDICO', 2, 'Papeles grandes con las noticias de cada día', 'Por la mañana es nuevo y por la noche ya es viejo'),
  f('EDIFICIO', 2, 'Casa muy alta con muchos pisos', 'Crece hacia arriba y tiene ascensor para no cansarse'),
  f('MOCHILA', 1, 'La llevas a la espalda con los libros', 'Viaja de paquete y se come los deberes'),
] });

/** El banco con «n» en las palabras que salen en sus 20 (y en ninguna más), y con su gigante. No cambia el que recibe. */
export function withSpecials(bank, list, giant = SAMPLE_GIANT) {
  const used = new Set(list.flatMap((p) => p.r.map(([w]) => w)));
  let i = 0;
  return { ...bank, words: bank.words.map((q) => (used.has(q.w) ? { ...q, n: `Ejemplo ${i += 1}, sin sentido: aquí irá la pista difícil` } : q)), ...(giant && { giant }) };
}

/** Lo añade a una carpeta de contenido que ya tiene bancos y crosswords.puzzles.json. @returns {string[]} errores */
export function writeSpecials(dir, maps = ['barrio']) {
  const puzzles = JSON.parse(readFileSync(join(dir, 'crosswords.puzzles.json'), 'utf8')), banks = {};
  for (const id of maps) {
    const file = join(dir, 'crosswords', `${id}.json`);
    banks[id] = withSpecials(JSON.parse(readFileSync(file, 'utf8')), puzzles.maps[id]);
    writeFileSync(file, JSON.stringify(banks[id]));
  }
  const { giants, errors } = buildGiants(banks, puzzles);
  writeFileSync(join(dir, 'crosswords.giants.json'), stringifyGiants(giants));
  return errors;
}
