// Viaje completo de un jugador contra un servidor YA ARRANCADO (otro proceso) con el contenido real.
// No es un test de la batería: es la comprobación manual de humo de un despliegue de pruebas.
//
//   ADULT_PASSWORD=<la de pruebas> PORT=4110 DATA_DIR=/tmp/tg-prueba ONLINE_TIME_SCALE=0.1 node server/index.js &
//   ADULT_PASSWORD=<la misma> node tests/journey-real.mjs http://127.0.0.1:4110 [traza.json]
//
// Crea cuentas de prueba en ese servidor (y borra una): úsalo solo con una base de datos de
// pruebas. Necesita leer content/ para saber las respuestas (el servidor nunca las envía antes
// de contestar). `ONLINE_TIME_SCALE` acelera las partidas online; sin él tarda varios minutos.
// Con un segundo argumento guarda la primera respuesta real de cada ruta y mensaje (la «traza» con
// la que se contrastan los ejemplos de docs/API.md).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient, openWs } from './helpers.js';
import { runFullJourney } from './journey-kit.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = (process.argv[2] ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const traceFile = process.argv[3];

/** Respuestas correctas leídas del contenido: id de pregunta → pregunta completa. */
function loadAnswers(contentDir) {
  const byId = new Map();
  for (const dir of ['packs', 'image-questions']) {
    for (const file of readdirSync(join(contentDir, dir)).filter((name) => name.endsWith('.json'))) {
      for (const question of JSON.parse(readFileSync(join(contentDir, dir, file), 'utf8')).questions ?? []) byId.set(question.id, question);
    }
  }
  return byId;
}

const answers = loadAnswers(process.env.CONTENT_DIR ?? join(ROOT, 'content'));

/** Las opciones llegan barajadas: la respuesta correcta se busca por su texto. */
function oracle(question) {
  const full = answers.get(question.id);
  if (!full) throw new Error(`pregunta desconocida: ${question.id}`);
  return full.t === 'truefalse' ? full.a : question.options.indexOf(full.o[full.a]);
}

const started = Date.now();
try {
  const result = await runFullJourney({
    newClient: () => createClient(base, { headers: { origin: base } }),
    openWs: (opts) => openWs(`${base.replace(/^http/, 'ws')}/ws`, { ...opts, headers: { origin: base } }),
    oracle,
    adultPassword: process.env.ADULT_PASSWORD || undefined,
    log: (line) => console.log(line),
  });
  console.log(`VIAJE COMPLETO en ${Date.now() - started} ms`);
  if (traceFile) writeFileSync(traceFile, JSON.stringify(result.trace, null, 1));
  for (const player of [result.ana, result.beto]) await player.ws?.close();
  process.exit(0);
} catch (err) {
  console.error('FALLO:', err.stack ?? err);
  process.exit(1);
}
