// Dibuja las imágenes de las preguntas (docs/IMAGENES.md §3).
//   node build.mjs                                  todas las usadas + la biblioteca del profe + el catálogo
//   node build.mjs --ref reloj:3:30 --png r.png     una suelta (--svg r.svg guarda el SVG ya optimizado)
//   node build.mjs --sheet bandera hoja.png [texto] hoja de contacto de una familia (o solo las refs que contengan «texto»)
//   node build.mjs --refs lista.txt hoja.png        hoja de contacto con las referencias de un fichero, una por línea
//   node build.mjs --catalogo                       solo CATALOGO.md
//   node build.mjs --fotos                        solo las fotos de verdad y sus créditos: unos segundos, sin redibujar nada
//   node build.mjs --ensayo [segundos] [--desde n]  como si se construyera, sin tocar nada más que la caché: errores y peso. Con tiempo se para y dice por dónde seguir
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PESO as PESO_FOTO, ficha as fichaDe } from './families/real.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.join(AQUI, '..', '..');
const SALIDA = path.join(RAIZ, 'public', 'img', 'q');
const CACHE = path.join(AQUI, 'node_modules', '.cache', 'trivigalaxia');
const PESO_MAX = 45 * 1024;     // un SVG más pesado se convierte en WebP
const LADO_WEBP = 640;

// ---------- Familias ----------
/** Carga families/*.mjs (las que empiezan por «_» son utilidades). */
export async function cargarFamilias() {
  const dir = path.join(AQUI, 'families');
  const familias = new Map();
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.mjs') && !x.startsWith('_')).sort()) {
    const mod = await import(pathToFileURL(path.join(dir, f)).href);
    // Un fichero puede traer una familia (exporta id, render, list…) o varias (exporta `familias`).
    for (const fam of mod.familias ?? [mod.default ?? mod]) {
      if (!fam.id || !fam.render || !fam.list) throw new Error(`${f}: faltan id, render o list`);
      if (familias.has(fam.id)) throw new Error(`${f}: la familia «${fam.id}» ya existe`);
      familias.set(fam.id, fam);
    }
  }
  return familias;
}

/** Dibuja una referencia: { svg, w, h } sin optimizar (las fotos de verdad, { datos, w, h }). */
export function dibujar(familias, ref) {
  const corte = ref.indexOf(':');
  const id = corte < 0 ? ref : ref.slice(0, corte);
  const fam = familias.get(id);
  if (!fam) throw new Error(`«${ref}»: no existe la familia «${id}» (hay: ${[...familias.keys()].join(', ')})`);
  if (!/^[a-z0-9][a-z0-9:/.,+=x_-]*$/.test(ref)) throw new Error(`«${ref}»: solo minúsculas sin tildes, números y : / . , + = _ -`);
  try { return fam.render(corte < 0 ? '' : ref.slice(corte + 1)); } catch (err) { throw new Error(`«${ref}»: ${err.message}`); }
}

// ---------- Optimizar y convertir ----------
const firma = (x) => createHash('sha256').update(x).digest('hex');
/** Guarda en la caché lo que tarda (optimizar, rasterizar): la clave es el contenido. */
async function conCache(clave, hacer) {
  const f = path.join(CACHE, firma(clave));
  if (existsSync(f)) return readFileSync(f);
  const buf = Buffer.from(await hacer());
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(f, buf);
  return buf;
}
/** `decimales`: más si el dibujo usa coordenadas muy pequeñas (algunas banderas miden 3×2). */
export const optimizar = (svg, decimales = 2) => conCache(`svgo-2:${decimales === 2 ? '' : decimales}${svg}`, async () => {
  const { optimize } = await import('svgo');
  const limpio = optimize(svg, {
    multipass: true, floatPrecision: decimales,
    plugins: [{ name: 'preset-default', params: { overrides: { mergePaths: false } } }, 'removeTitle', 'removeDesc', { name: 'removeAttrs', params: { attrs: ['class', 'data-.*', 'aria-.*', 'role'] } }],
  }).data;
  if (/<title|<desc|<!--|<text|<script|href="http/.test(limpio)) throw new Error('El SVG lleva algo que no debe (título, comentario, texto o enlaces)');
  return limpio;
});
/** PNG de un SVG, encajado en un ancho o en un cuadrado. */
export async function aPng(svg, { ancho, caja, fondo } = {}) {
  const { Resvg } = await import('@resvg/resvg-js');
  let fitTo = { mode: 'width', value: ancho ?? 640 };
  if (caja) {
    const [, , w, h] = /viewBox="([\d.-]+) ([\d.-]+) ([\d.]+) ([\d.]+)"/.exec(svg)?.slice(1).map(Number) ?? [0, 0, 1, 1];
    fitTo = w >= h ? { mode: 'width', value: caja } : { mode: 'height', value: caja };
  }
  return new Resvg(String(svg), { fitTo, background: fondo, font: { loadSystemFonts: false } }).render().asPng();
}
/** El fichero final de un dibujo: { datos, ext }. */
async function fichero({ svg, w, h, decimales, datos: foto }) {
  if (foto) return { datos: foto, ext: 'webp', foto: true };
  const limpio = await optimizar(svg, decimales);
  if (limpio.length <= PESO_MAX) return { datos: limpio, ext: 'svg' };
  const datos = await conCache(`webp-1:${limpio}`, async () => {
    const { default: sharp } = await import('sharp');
    const png = await aPng(limpio.toString(), { ancho: Math.round(w >= h ? LADO_WEBP : LADO_WEBP * w / h) });
    let q = 86, buf;
    do { buf = await sharp(png).webp({ quality: q, alphaQuality: 90, effort: 6 }).toBuffer(); q -= 8; } while (buf.length > PESO_MAX && q > 40);
    return buf;
  });
  return { datos, ext: 'webp' };
}

// ---------- Qué hay que dibujar ----------
/** Referencias usadas en las preguntas: Map ref → ids de las preguntas. */
export function refsUsadas() {
  const usadas = new Map();
  for (const carpeta of ['image-questions', 'format-questions', 'sound-questions', 'hands-questions', 'packs']) {
    const dir = path.join(RAIZ, 'content', carpeta);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      for (const p of JSON.parse(readFileSync(path.join(dir, f), 'utf8')).questions ?? []) {
        for (const ref of [p.img, ...(p.oi ?? []), ...(p.li ?? []), ...(p.ri ?? [])]) if (ref) usadas.set(ref, [...(usadas.get(ref) ?? []), p.id]);
      }
    }
  }
  return usadas;
}
/** El nombre público de un fichero: su huella. Con «r» detrás, el juego sabe que es una foto de verdad (recorte y autor). */
const nombreDe = (datos, ext, foto) => `${firma(datos).slice(0, 12)}${foto ? 'r' : ''}.${ext}`;

// ---------- Créditos de las fotos de verdad ----------
/**
 * Dos ficheros públicos que no dicen qué animal hay en cada fichero: fotos.json dice de quién es cada fichero (se enseña al corregir) sin decir qué es, y
 * fotos-lista.json, para la Ayuda, dice especie, página y licencia de todas sin decir qué fichero es cada una. Y la tabla de docs/CREDITOS.md.
 */
function creditos(indice) {
  const fotos = Object.keys(indice).filter((ref) => ref.startsWith('real:')).map((ref) => ({ f: indice[ref].f, ...fichaDe(ref.slice(5)) }));
  const unaPorLinea = (xs) => xs.map((x) => `  ${x}`).join(',\n');
  writeFileSync(path.join(RAIZ, 'public', 'img', 'fotos.json'), `{\n${unaPorLinea(fotos.map((x) => `${JSON.stringify(x.f)}: ${JSON.stringify([x.autor, x.licencia])}`).sort())}\n}\n`);
  const lista = [...new Map(fotos.map((x) => [x.foto, [x.especie, x.observacion, x.autor, x.licencia, x.enlaceLicencia, x.cambios, x.foto]])).values()].sort((a, b) => a[0].localeCompare(b[0], 'es') || a[6] - b[6]);
  writeFileSync(path.join(RAIZ, 'public', 'img', 'fotos-lista.json'), `[\n${unaPorLinea(lista.map((x) => JSON.stringify(x)))}\n]\n`);
  const celda = (s) => s.replace(/[|\[\]]/g, '\\$&');
  const tabla = ['<!-- fotos -->', '| Foto | Número | Autor | Licencia | Cambios |', '| --- | --- | --- | --- | --- |', ...lista.map(([titulo, pagina, autor, licencia, enlace, cambios, foto]) => `| [${celda(titulo)}](<${pagina}>) | ${foto} | ${celda(autor)} | [${licencia}](${enlace}) | ${cambios} |`), '<!-- fin fotos -->'].join('\n');
  const doc = path.join(RAIZ, 'docs', 'CREDITOS.md');
  writeFileSync(doc, readFileSync(doc, 'utf8').replace(/<!-- fotos -->[^]*<!-- fin fotos -->/, () => tabla));
}

const escribirIndice = (indice) => writeFileSync(path.join(RAIZ, 'content', 'images.json'), `{\n${Object.entries(indice).map(([ref, x]) => `  ${JSON.stringify(ref)}: ${JSON.stringify(x)}`).join(',\n')}\n}\n`);

/** Pone al día solo las fotos de verdad: lo demás de images.json y de public/img/q se queda como está. */
function construirFotos(familias) {
  const usadas = refsUsadas(), antes = JSON.parse(readFileSync(path.join(RAIZ, 'content', 'images.json'), 'utf8')), errores = [], vivos = new Set();
  const nuevas = {};
  let total = 0;
  for (const [ref, ids] of usadas) {
    if (!ref.startsWith('real:')) { if (!antes[ref]) errores.push(`«${ref}» no está dibujada todavía [${ids[0]}]: hay que construir entero`); continue; }
    try {
      const { datos, w, h } = dibujar(familias, ref), f = nombreDe(datos, 'webp', true);
      if (datos.length > PESO_FOTO.max) errores.push(`«${ref}» pesa ${Math.round(datos.length / 1024)} KB`);
      nuevas[ref] = { f, w, h }; vivos.add(f); total += datos.length;
      if (!existsSync(path.join(SALIDA, f))) writeFileSync(path.join(SALIDA, f), datos);
    } catch (err) { errores.push(`${err.message} [${ids[0]}]`); }
  }
  if (errores.length) { console.error(`No se ha escrito el índice:\n - ${errores.join('\n - ')}`); process.exitCode = 1; return; }
  const todas = { ...Object.fromEntries(Object.entries(antes).filter(([ref]) => !ref.startsWith('real:'))), ...nuevas };
  const indice = Object.fromEntries(Object.keys(todas).sort().map((ref) => [ref, todas[ref]]));
  escribirIndice(indice);
  for (const f of readdirSync(SALIDA)) if (f.endsWith('r.webp') && !vivos.has(f)) rmSync(path.join(SALIDA, f));
  creditos(indice); catalogo(familias);
  const sueltas = familias.get('real').list().filter((p) => !nuevas[`real:${p}`]);
  console.log(`${vivos.size} fotos, ${(total / 1048576).toFixed(2)} MB${sueltas.length ? `\nSin usar en ninguna pregunta (bórralas de tools/images/fotos): ${sueltas.join(', ')}` : ''}`);
}

/** Lo que se ofrece a los profes: las familias que exportan library() → [{ params, name, tags, cat }]. El editor respeta este orden. */
const ORDEN = ['dibujo', 'bandera', 'silueta'];
const puesto = (f) => (ORDEN.indexOf(f.id) + 1 || ORDEN.length + 1);
export const biblioteca = (familias) => [...familias.values()].sort((a, b) => puesto(a) - puesto(b)).flatMap((f) => (f.library?.() ?? []).map(({ params, ...x }) => ({ ref: `${f.id}:${params}`, ...x })));

// ---------- Órdenes ----------
async function construir(familias, { ensayo = false, segundos = Infinity, desde = 0 } = {}) {
  const lib = biblioteca(familias), usadas = refsUsadas();
  const refs = [...new Set([...lib.map((x) => x.ref), ...usadas.keys()])].sort();
  const fin = performance.now() + segundos * 1000;
  if (!ensayo) mkdirSync(SALIDA, { recursive: true });
  const indice = {}, vivos = new Set(), errores = [], pesados = [];
  let total = 0, webp = 0;
  for (const [n, ref] of refs.entries()) {
    if (performance.now() > fin) { console.log(`De la ${desde} a la ${n} de ${refs.length}: ${(total / 1048576).toFixed(1)} MB, ${errores.length} con error${errores.map((e) => `\n - ${e}`).join('')}\nSigue con --desde ${n}`); return; }
    if (n < desde) continue;
    try {
      const dib = dibujar(familias, ref);
      const { datos, ext, foto } = await fichero(dib);
      const f = nombreDe(datos, ext, foto);
      if (!vivos.has(f)) {
        vivos.add(f); total += datos.length; webp += ext === 'webp';
        if (datos.length > (foto ? PESO_FOTO.max : PESO_MAX)) pesados.push(`${ref} (${Math.round(datos.length / 1024)} KB)`);
        if (!ensayo && !existsSync(path.join(SALIDA, f))) writeFileSync(path.join(SALIDA, f), datos);
      }
      indice[ref] = { f, w: dib.w, h: dib.h };
    } catch (err) { errores.push(`${err.message.startsWith('«') ? '' : `«${ref}»: `}${err.message}${usadas.has(ref) ? `  [${usadas.get(ref).slice(0, 3).join(', ')}]` : ''}`); }
  }
  if (errores.length) {
    console.error(`No se ha escrito el índice: ${errores.length} referencias con error\n - ${errores.join('\n - ')}`);
    process.exitCode = 1;
    return;
  }
  const cuenta = `${refs.length} referencias (${usadas.size} en preguntas, ${lib.length} en la biblioteca) → ${vivos.size} ficheros, ${webp} en WebP, ${(total / 1048576).toFixed(1)} MB`;
  if (pesados.length) console.warn(`Pesan de más: ${pesados.join(', ')}`);
  if (ensayo) { console.log(`Ensayo${desde ? ` desde la ${desde}` : ' entero'}: ${cuenta}. No se ha escrito nada.`); return; }
  escribirIndice(indice);
  // En content/ y no en public/: el nombre de cada dibujo daría la respuesta de muchas preguntas (GET /api/custom-images/library).
  writeFileSync(path.join(RAIZ, 'content', 'biblioteca.json'),
    `[\n${lib.map(({ ref, name, tags, cat }) => JSON.stringify({ ref, src: `/img/q/${indice[ref].f}`, name, tags, cat })).join(',\n')}\n]\n`);
  let borrados = 0;
  for (const f of readdirSync(SALIDA)) if (!vivos.has(f)) { rmSync(path.join(SALIDA, f)); borrados++; }
  creditos(indice); catalogo(familias);
  console.log(`${cuenta}; ${borrados} borrados.`);
}

function catalogo(familias) {
  const partes = ['# Catálogo de imágenes', '', 'Generado por `node tools/images/build.mjs`: no lo edites a mano.', '',
    'Para ver una: `node tools/images/build.mjs --ref <referencia> --png <ruta.png>`. Hoja de contacto: `--sheet <familia> <ruta.png>`.', ''];
  for (const fam of familias.values()) {
    const lista = fam.list();
    partes.push(`## ${fam.id}`, '', fam.help ?? '', '', `${lista.length} en la lista:`, '');
    const grupos = new Map();
    for (const p of lista) {
      const g = fam.group?.(p) ?? '', ref = fam.id + (p === '' ? '' : `:${p}`), nombre = fam.names?.(p);
      grupos.set(g, [...(grupos.get(g) ?? []), nombre ? `\`${ref}\` ${nombre}` : `\`${ref}\``]);
    }
    for (const [g, xs] of grupos) partes.push(`${g ? `**${g}**: ` : ''}${xs.join(' · ')}`, '');
  }
  writeFileSync(path.join(AQUI, 'CATALOGO.md'), `${partes.join('\n').trim()}\n`);
}

/** Hoja de contacto: cuadrícula con cada dibujo a `lado` px, su referencia y su nombre. Varias páginas si hace falta. */
export async function hoja(familias, refs, ruta, { lado = 120, columnas = 10, filas = 8 } = {}) {
  const { default: sharp } = await import('sharp');
  const { texto } = await import('./families/_comun.mjs');
  const cw = lado + 24, ch = lado + 50, porPagina = columnas * filas, salidas = [];
  for (let i = 0; i < refs.length; i += porPagina) {
    const trozo = refs.slice(i, i + porPagina), H = Math.ceil(trozo.length / columnas) * ch, W = columnas * cw;
    const capas = [], rotulos = [];
    for (const [k, ref] of trozo.entries()) {
      const x = (k % columnas) * cw, y = Math.floor(k / columnas) * ch;
      const corte = ref.indexOf(':'), fam = familias.get(corte < 0 ? ref : ref.slice(0, corte));
      let color = '#333';
      try {
        const { svg, datos } = dibujar(familias, ref);
        const png = datos ? await sharp(datos).resize(lado, lado, { fit: 'inside' }).png().toBuffer() : await aPng(svg, { caja: lado });
        const m = await sharp(png).metadata();
        capas.push({ input: png, left: x + Math.round((cw - m.width) / 2), top: y + 6 + Math.round((lado - m.height) / 2) });
      } catch (err) { console.error(err.message); color = '#E00'; }
      const ajusta = (s) => (s.length > 24 ? `${s.slice(0, 23)}…` : s);
      const rot = (s, dy, c) => { try { return texto(ajusta(s), x + cw / 2, y + lado + dy, 12, { color: c, peso: 500 }); } catch { return ''; } };
      rotulos.push(rot(corte < 0 ? ref : ref.slice(corte + 1), 20, color), rot(fam?.names?.(ref.slice(corte + 1)) ?? '', 36, '#3F6DFF'));
    }
    const rejilla = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/><path d="${
      Array.from({ length: columnas - 1 }, (_, c) => `M${(c + 1) * cw} 0V${H}`).join('')}${Array.from({ length: Math.ceil(trozo.length / columnas) }, (_, f) => `M0 ${(f + 1) * ch}H${W}`).join('')}" stroke="#ddd"/>${rotulos.join('')}</svg>`;
    const f = refs.length > porPagina ? ruta.replace(/(\.png)?$/, `-${i / porPagina + 1}.png`) : ruta;
    await sharp(await aPng(rejilla, { ancho: W })).composite(capas).png().toFile(f);
    salidas.push(f);
  }
  return salidas;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const op = (nombre, k = 1) => { const i = args.indexOf(nombre); return i < 0 ? undefined : args[i + k]; };
  const familias = await cargarFamilias();
  if (op('--ref')) {
    const dib = dibujar(familias, op('--ref')), limpio = (await optimizar(dib.svg, dib.decimales)).toString();
    if (op('--png')) writeFileSync(op('--png'), await aPng(limpio, { caja: Number(op('--px') ?? 640), fondo: '#fff' }));
    if (op('--svg')) writeFileSync(op('--svg'), limpio);
    console.log(`${op('--ref')}: ${dib.w}×${dib.h}, ${(limpio.length / 1024).toFixed(1)} KB en SVG`);
  } else if (op('--sheet') || op('--refs')) {
    let refs, ruta;
    if (op('--refs')) { refs = readFileSync(op('--refs'), 'utf8').split('\n').map((x) => x.trim()).filter(Boolean); ruta = op('--refs', 2); }
    else {
      const fam = familias.get(op('--sheet'));
      if (!fam) throw new Error(`No existe la familia «${op('--sheet')}» (hay: ${[...familias.keys()].join(', ')})`);
      const filtro = op('--sheet', 3);
      refs = fam.list().map((p) => fam.id + (p === '' ? '' : `:${p}`)).filter((r) => !filtro || filtro.startsWith('--') || r.includes(filtro));
      ruta = op('--sheet', 2);
    }
    const opciones = op('--px') ? { lado: Number(op('--px')), columnas: Number(op('--cols') ?? 10), filas: Number(op('--filas') ?? 8) } : {};
    console.log((await hoja(familias, refs, ruta, opciones)).join('\n'));
  } else if (args.includes('--catalogo')) catalogo(familias);
  else if (args.includes('--fotos')) construirFotos(familias);
  else await construir(familias, args.includes('--ensayo') ? { ensayo: true, segundos: Number(op('--ensayo')) || Infinity, desde: Number(op('--desde')) || 0 } : {});
}
