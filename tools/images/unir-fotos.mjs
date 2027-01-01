// Junta con Planeta Fauna las preguntas de fotos de uno o varios lotes (docs/IMAGENES.md §10). Cada lote es una carpeta con:
//   preguntas.json   [ { id, d, t, q, img?, alt?, oi?, o?, a, x } ]   nuevas, desde el 701
//   cambios.json     [ … ]   las que ya estaban y cambian su dibujo por una foto: enteras, con el mismo id, dificultad y tipo (opcional)
//   fotos/           <id>.webp y <id>.json, hechas con foto.mjs --carpeta
//
//   node tools/images/unir-fotos.mjs --comprobar lote [lote…]   no escribe nada: dice todo lo que está mal
//   node tools/images/unir-fotos.mjs lote [lote…]               las une. Después: build.mjs --fotos, count-questions.mjs --write y similar-questions.mjs
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REAL_PHOTOS, validateImagePack } from '../validate-packs.mjs';
import { CARPETA, PESO, ficha, fotosDe, render } from './families/real.mjs';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), PLANETA = 'animales';
const args = process.argv.slice(2), comprobar = args.includes('--comprobar'), lotes = args.filter((x) => x !== '--comprobar').map((x) => path.resolve(x));
if (!lotes.length) { console.error('Uso: node tools/images/unir-fotos.mjs [--comprobar] lote [lote…]'); process.exit(1); }

const leer = (ruta) => JSON.parse(readFileSync(ruta, 'utf8'));
const destino = path.join(RAIZ, 'content', 'image-questions', `${PLANETA}.json`);
const pack = leer(destino), indice = leer(path.join(RAIZ, 'content', 'images.json'));
const llano = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const refsDe = (q) => [q.img, ...(q.oi ?? [])].filter(Boolean);
const errores = [], avisos = [], fotos = new Map(list(CARPETA)), nuevos = new Set();
function list(carpeta) { return fotosDe(carpeta).map((id) => [id, carpeta]); }

const deInat = new Map([...fotos.keys()].map((id) => [ficha(id).foto + id.slice(8), CARPETA]));
for (const lote of lotes) {
  const E = (m) => errores.push(`${path.basename(lote)}: ${m}`), carpeta = path.join(lote, 'fotos');
  let peso = 0;
  for (const id of fotosDe(carpeta)) {
    try { const { datos, w, h } = render(id, carpeta); peso += datos.length; if (datos.length > PESO.max || w < 480 || w > 800 || w * 3 !== h * 4) E(`foto ${id}: ${w}×${h}, ${datos.length} bytes`); } catch (err) { E(`foto ${id}: ${err.message}`); continue; }
    const clave = ficha(id, carpeta).foto + id.slice(8);
    if (deInat.has(clave) && deInat.get(clave) !== carpeta) E(`la foto ${id} ya está en ${deInat.get(clave)}`);
    deInat.set(clave, carpeta); fotos.set(id, carpeta);
  }
  for (const f of existsSync(carpeta) ? readdirSync(carpeta) : []) if (!/^[0-9a-f]{8}(-[2-9])?\.(webp|json)$/.test(f)) E(`sobra el archivo fotos/${f}`);
  const usadas = new Set(), mias = leer(path.join(lote, 'preguntas.json')), cambios = existsSync(path.join(lote, 'cambios.json')) ? leer(path.join(lote, 'cambios.json')) : [];
  for (const [q, cambia] of [...mias.map((x) => [x, false]), ...cambios.map((x) => [x, true])]) {
    for (const ref of refsDe(q)) usadas.add(ref.slice(5));
    const sitio = pack.questions.findIndex((x) => x.id === q.id), antes = pack.questions[sitio];
    if (cambia) {
      if (!antes || antes.d !== q.d || antes.t !== q.t) { E(`${q.id}: un cambio lleva el id, la dificultad y el tipo de una que ya existe`); continue; }
      if (!refsDe(q).every((ref) => ref.startsWith(REAL_PHOTOS.prefix))) E(`${q.id}: el cambio no lleva fotos`);
      pack.questions[sitio] = q;
    } else {
      if (antes) { E(`${q.id}: ese id ya está`); continue; }
      if (!(Number(String(q.id).slice(-3)) >= REAL_PHOTOS.firstNumber)) E(`${q.id}: las nuevas van desde el ${REAL_PHOTOS.firstNumber}`);
      pack.questions.push(q);
    }
    nuevos.add(q.id);
  }
  for (const id of fotosDe(carpeta)) if (!usadas.has(id)) E(`la foto ${id} no la usa ninguna pregunta: bórrala`);
  const con = mias.filter((q) => q.oi).length, vf = mias.filter((q) => q.t === 'truefalse').length;
  console.log(`${path.basename(lote)}: ${mias.length} nuevas (${[1, 2, 3, 4].map((d) => mias.filter((q) => q.d === d).length).join('/')}), ${con} con fotos en las respuestas, ${vf} de verdadero o falso, ${cambios.length} cambios, ${fotosDe(carpeta).length} fotos, ${(peso / 1048576).toFixed(2)} MB`);
}
pack.questions.sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1));

const existe = (ref) => (ref.startsWith(REAL_PHOTOS.prefix) ? fotos.has(ref.slice(5)) : ref in indice), revisado = validateImagePack(pack, PLANETA, existe);
errores.push(...revisado.errors); avisos.push(...revisado.warnings);
// Lo que se repite o se delata.
const respuestaDe = (q) => llano(q.o?.[q.a] ?? q.a ?? '');
const textos = new Map();
for (const carpeta of ['packs', 'format-questions', 'sound-questions']) for (const f of readdirSync(path.join(RAIZ, 'content', carpeta))) for (const q of leer(path.join(RAIZ, 'content', carpeta, f)).questions ?? []) textos.set(llano(q.q), [q.id, respuestaDe(q)]);
const respuestas = new Map();
for (const q of pack.questions.filter((x) => nuevos.has(x.id))) {
  const otra = textos.get(llano(q.q));
  if (otra) (otra[1] === respuestaDe(q) ? errores : avisos).push(`${q.id}: el mismo enunciado que ${otra[0]}`);
  if (q.t === 'multiple' && q.img && llano(q.alt).includes(llano(q.o[q.a]).replace(/^(un|una|el|la|unos|unas|los|las) /, ''))) errores.push(`${q.id}: el «alt» dice la respuesta`);
  for (const ref of q.oi ?? []) if (fotos.get(ref.slice(5))) { const { w } = render(ref.slice(5), fotos.get(ref.slice(5))); if (w > 480) avisos.push(`${q.id}: ${ref} es de ${w} px; para una respuesta, foto.mjs --opcion`); }
  const clave = `${llano(q.q)}|${respuestaDe(q)}`;
  if (respuestas.has(clave)) errores.push(`${q.id}: la misma pregunta y la misma respuesta que ${respuestas.get(clave)}`);
  respuestas.set(clave, q.id);
}
const total = [...fotos].reduce((n, [id, carpeta]) => n + readFileSync(path.join(carpeta, `${id}.webp`)).length, 0);
if (total > PESO.total) errores.push(`las fotos pesan ${(total / 1048576).toFixed(2)} MB y el tope es ${PESO.total / 1048576}`);
if (avisos.length) console.warn(`Avisos:\n - ${avisos.join('\n - ')}`);
if (errores.length) { console.error(`No vale:\n - ${errores.join('\n - ')}`); process.exit(1); }
if (comprobar) { console.log('Todo bien. No se ha escrito nada.'); process.exit(0); }

mkdirSync(CARPETA, { recursive: true });
for (const [id, carpeta] of fotos) if (carpeta !== CARPETA) for (const ext of ['webp', 'json']) copyFileSync(path.join(carpeta, `${id}.${ext}`), path.join(CARPETA, `${id}.${ext}`));
writeFileSync(destino, `{\n  "id": ${JSON.stringify(PLANETA)},\n  "questions": [\n${pack.questions.map((q) => `    ${JSON.stringify(q)}`).join(',\n')}\n  ]\n}\n`);
console.log(`Unidas: ${nuevos.size}. Ahora: node tools/images/build.mjs --fotos · node tools/count-questions.mjs --write · node tools/similar-questions.mjs`);
