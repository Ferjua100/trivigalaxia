// Prepara una foto de iNaturalist para el juego (docs/IMAGENES.md §10): la recorta a 4:3, la reduce, la pasa a WebP y guarda su ficha.
//   node tools/images/foto.mjs --original ruta.jpg --recorte x,y,ancho --datos ficha.json
//     --opcion            para una respuesta con imagen: 480 px y unos 30 KB (sin esto, 800 px y unos 60 KB)
//     --carpeta ruta      la guarda ahí y no en tools/images/fotos: así trabaja cada lote (luego, tools/images/unir-fotos.mjs)
//   node tools/images/foto.mjs --hoja ruta.png [--carpeta ruta] id id id…      varias juntas, para mirarlas (sin ids, todas)
// «recorte», en píxeles del original que se da (el alto sale solo: tres cuartos del ancho). Sin él, el mayor posible y centrado.
// ficha.json: { "linea", "especie", "wikipedia" }: la línea entera de «inat.py buscar», el nombre en español y su artículo. De la línea salen autor, licencia, número de
// foto, observación y nombre científico; lo demás lo pone este guion. Escribe la referencia (real:<id>).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { ANCHO, CARPETA, PESO, PROPORCION, erroresDeFicha, fotosDe, leerLinea, medidas } from './families/real.mjs';

const { values: op, positionals } = parseArgs({ allowPositionals: true, options: { original: { type: 'string' }, recorte: { type: 'string' }, datos: { type: 'string' }, opcion: { type: 'boolean' }, carpeta: { type: 'string' }, hoja: { type: 'string' } } });
const DONDE = op.carpeta ? path.resolve(op.carpeta) : CARPETA;
const falla = (m) => { console.error(m); process.exit(1); };

async function hoja(ruta, ids) {
  const W = 400, H = 300, columnas = Math.min(4, ids.length);
  const capas = [];
  for (const [k, id] of ids.entries()) {
    const left = (k % columnas) * W, top = Math.floor(k / columnas) * (H + 24);
    capas.push({ input: await sharp(path.join(DONDE, `${id}.webp`)).resize(W - 8, H - 6).toBuffer(), left: left + 4, top: top + 24 });
    capas.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="24"><text x="6" y="18" font-size="16" font-family="sans-serif">${id}</text></svg>`), left, top });
  }
  await sharp({ create: { width: columnas * W, height: Math.ceil(ids.length / columnas) * (H + 24), channels: 3, background: '#fff' } }).composite(capas).png().toFile(ruta);
}

async function preparar() {
  const puesta = JSON.parse(readFileSync(op.datos, 'utf8'));
  let leida;
  try { leida = leerLinea(puesta.linea); } catch (err) { falla(err.message); }
  const original = sharp(op.original).rotate();                    // derecha, según lo que apuntó la cámara
  const { data, info: { width: W, height: H, channels } } = await original.removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const mayor = Math.floor(Math.min(W, H * PROPORCION) / 4) * 4;
  const [x, y, pedido] = op.recorte ? op.recorte.split(',').map(Number) : [Math.round((W - mayor) / 2), Math.round((H - mayor / PROPORCION) / 2), mayor];
  if (![x, y, pedido].every((n) => Number.isInteger(n) && n >= 0)) falla('«recorte» son tres enteros: x,y,ancho');
  const ancho = Math.floor(pedido / 4) * 4, alto = ancho / PROPORCION;
  if (x + ancho > W || y + alto > H) falla(`El recorte se sale: la foto mide ${W}×${H} y se pide hasta ${x + ancho}×${y + alto}`);
  if (ancho < ANCHO.min) falla(`El recorte mide ${ancho} px de ancho y hacen falta ${ANCHO.min}: saldría borroso. Baja la foto más grande`);
  const ficha = {
    observacion: leida.observacion, foto: leida.foto, atribucion: leida.atribucion, autor: leida.autor, licencia: leida.licencia, enlaceLicencia: leida.enlaceLicencia,
    cambios: ancho < W || alto < H ? 'Recortada y reducida' : 'Reducida', especie: puesta.especie, cientifico: leida.cientifico, wikipedia: puesta.wikipedia, recorte: `${x},${y},${ancho} de ${W}x${H}`,
  };
  const mal = erroresDeFicha(ficha);
  if (mal.length) falla(`La ficha no vale:\n - ${mal.join('\n - ')}`);

  const salida = Math.min(op.opcion ? ANCHO.opcion : ANCHO.max, ancho);
  const png = await sharp(data, { raw: { width: W, height: H, channels } }).extract({ left: x, top: y, width: ancho, height: alto }).resize(salida, salida / PROPORCION).png().toBuffer();
  const ideal = op.opcion ? PESO.opcion : PESO.ideal;
  let q = 82, webp;
  do { webp = await sharp(png).webp({ quality: q, effort: 6, smartSubsample: true }).toBuffer(); q -= 4; } while (webp.length > (q >= 62 ? ideal : PESO.max) && q >= 42);   // hasta calidad 62 se busca el peso ideal; de ahí abajo, con no pasar del máximo basta
  if (webp.length > PESO.max) falla(`Pesa ${Math.round(webp.length / 1024)} KB: elige un recorte con menos hierba o follaje`);

  // El id sale del número de la foto: no dice nada y avisa si la foto ya estaba. Otro recorte de la misma lleva «-2», «-3»…
  const base = createHash('sha256').update(`inat:${ficha.foto}`).digest('hex').slice(0, 8);
  let id = base;
  for (let n = 2; existsSync(path.join(DONDE, `${id}.json`)); n++) {
    const otra = JSON.parse(readFileSync(path.join(DONDE, `${id}.json`), 'utf8'));
    if (otra.foto !== ficha.foto) falla(`El id ${id} ya es de otra foto: ${otra.foto}`);
    if (otra.recorte === ficha.recorte) break;                     // la misma otra vez: se rehace (una ficha corregida)
    if (n > 9) falla('Demasiados recortes de la misma foto');
    id = `${base}-${n}`;
  }
  mkdirSync(DONDE, { recursive: true });
  writeFileSync(path.join(DONDE, `${id}.webp`), webp);
  writeFileSync(path.join(DONDE, `${id}.json`), `${JSON.stringify(ficha, null, 2)}\n`);
  const { w, h } = medidas(webp);
  console.log(`real:${id}  ${w}×${h}, ${(webp.length / 1024).toFixed(0)} KB, calidad ${q + 4}${id === base ? '' : '  (otro recorte de una foto que ya estaba)'}`);
}

if (op.hoja) await hoja(op.hoja, positionals.length ? positionals.map((x) => x.replace('real:', '')) : fotosDe(DONDE));
else if (op.original && op.datos) await preparar();
else falla('Uso: node tools/images/foto.mjs --original ruta.jpg [--recorte x,y,ancho] --datos ficha.json  |  --hoja ruta.png [id…]');
