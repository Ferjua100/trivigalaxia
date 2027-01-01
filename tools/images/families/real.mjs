// Fotos de verdad con licencia libre (docs/IMAGENES.md §10): cada una es tools/images/fotos/<id>.webp, ya recortada y reducida, con su ficha <id>.json al lado.
// Las prepara tools/images/foto.mjs. Aquí no se dibuja nada: render() devuelve la foto tal cual.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CARPETA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fotos');
export const PROPORCION = 4 / 3;                                    // todas iguales: cuatro respuestas juntas se ven del mismo tamaño
export const PESO = { ideal: 60 * 1024, opcion: 30 * 1024, max: 90 * 1024, total: 8.5 * 1024 * 1024 };
export const ANCHO = { min: 480, max: 800, opcion: 480 };        // las de las respuestas nunca se ven grandes: con 480 px basta
const ID = /^[0-9a-f]{8}(?:-[2-9])?$/;
// Lo que admite el juego, con el nombre que da la ficha de cada foto en iNaturalist. Ni NC ni ND. La ficha no dice la versión: el enlace es el de la 4.0 (docs/IMAGENES.md §10).
const LICENCIAS = {
  CC0: 'https://creativecommons.org/publicdomain/zero/1.0/',
  'CC BY': 'https://creativecommons.org/licenses/by/4.0/',
  'CC BY-SA': 'https://creativecommons.org/licenses/by-sa/4.0/',
};
export const CLAVES = ['observacion', 'foto', 'atribucion', 'autor', 'licencia', 'enlaceLicencia', 'cambios', 'especie', 'cientifico', 'wikipedia', 'recorte'];
const SIN_NOMBRE = 'un usuario de iNaturalist';

/** El enlace de una licencia admitida, o null. */
export const enlaceDe = (licencia) => (Object.hasOwn(LICENCIAS, licencia) ? LICENCIAS[licencia] : null);

/** «(c) Ana, some rights reserved (CC BY)» → { autor, licencia }; null si no se entiende o no se admite. Las de CC0 pueden venir sin nombre. */
export function leerAtribucion(texto) {
  const m = /^(?:(?:\(c\) |© )?(.+?), )?(some|no) rights reserved(?: \((CC[^)]*)\))?(?:, uploaded by .+)?$/.exec(texto ?? '');
  if (!m) return null;
  const [, nombre, derechos, puesta] = m, licencia = puesta ?? (derechos === 'no' ? 'CC0' : '');
  if (!enlaceDe(licencia) || (derechos === 'no') !== (licencia === 'CC0') || (!nombre && licencia !== 'CC0')) return null;
  return { autor: nombre ?? SIN_NOMBRE, licencia };
}

/** Una línea de `inat.py buscar`: «id ext licencia medidas | especie | atribución | observación | votos…». Da lo de la ficha que sale de ahí, o lanza un error. */
export function leerLinea(linea) {
  const [foto, cientifico, atribucion, observacion] = String(linea ?? '').split(' | ').map((x) => x.trim());
  const [, id, codigo] = /^(\d+) \w+ (cc0|cc-by-sa|cc-by) /.exec(foto) ?? [], [, numero] = /^https?:\/\/[\w.]*inaturalist\.[\w.]+\/observations\/(\d+)$/.exec(observacion ?? '') ?? [];
  const leida = leerAtribucion(atribucion);
  if (!id || !numero || !leida) throw new Error('la línea no es una de las de «inat.py buscar», o su licencia no vale');
  if (leida.licencia.toLowerCase().replace(' ', '-') !== codigo) throw new Error(`la licencia no cuadra: ${codigo} y «${atribucion}»`);
  return { observacion: `https://www.inaturalist.org/observations/${numero}`, foto: id, atribucion, ...leida, enlaceLicencia: enlaceDe(leida.licencia), cientifico };
}

/** Lo que le falta a una ficha: [] si está bien. */
export function erroresDeFicha(f) {
  const mal = [], texto = (k) => typeof f[k] === 'string' && f[k].trim() !== '' && f[k] === f[k].trim();
  for (const k of Object.keys(f)) if (!CLAVES.includes(k)) mal.push(`clave desconocida «${k}»`);
  for (const k of CLAVES) if (!texto(k)) mal.push(`falta «${k}»`);
  if (!/^https:\/\/www\.inaturalist\.org\/observations\/\d+$/.test(f.observacion ?? '')) mal.push('«observacion» debe ser https://www.inaturalist.org/observations/<número>');
  if (!/^\d+$/.test(f.foto ?? '')) mal.push('«foto» es el número de la foto en iNaturalist');
  const leida = leerAtribucion(f.atribucion);
  if (!leida) mal.push(`licencia no admitida o atribución que no se entiende: «${f.atribucion}»`);
  else if (leida.autor !== f.autor || leida.licencia !== f.licencia) mal.push('«autor» y «licencia» no son los de la atribución');
  if (!enlaceDe(f.licencia) || f.enlaceLicencia !== enlaceDe(f.licencia)) mal.push('«enlaceLicencia» no es el de esa licencia');
  if (!/^[A-Z][a-z]+(?: [a-z-]+){1,2}$/.test(f.cientifico ?? '')) mal.push('«cientifico» debe ser una especie o una subespecie: «Lynx pardinus»');
  if (!/^https:\/\/(es|en)\.wikipedia\.org\/wiki\/\S+$/.test(f.wikipedia ?? '')) mal.push('«wikipedia» debe ser el artículo de la especie');
  if (!/^\d+,\d+,\d+ de \d+x\d+$/.test(f.recorte ?? '')) mal.push('«recorte» debe ser «x,y,ancho de ANCHOxALTO»');
  if (/[<>\n@]|https?:/.test(f.atribucion ?? '')) mal.push('la atribución lleva etiquetas, un correo o un enlace: elige otra foto');
  if ((f.autor ?? '').length > 80) mal.push('«autor» pasa de 80 letras');
  return mal;
}

export const fotosDe = (carpeta) => (existsSync(carpeta) ? readdirSync(carpeta).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort() : []);
export const list = () => fotosDe(CARPETA);

export function ficha(id, carpeta = CARPETA) {
  if (!ID.test(id)) throw new Error('el id de una foto son ocho cifras o letras de la «a» a la «f» (y «-2», «-3»… si hay otro recorte de la misma)');
  const ruta = path.join(carpeta, `${id}.json`);
  if (!existsSync(ruta)) throw new Error(`no hay ninguna foto «${id}» en ${carpeta}`);
  return JSON.parse(readFileSync(ruta, 'utf8'));
}

/** Ancho y alto de un WebP con pérdida y sin animar (lo que escribe foto.mjs). */
export function medidas(datos) {
  if (datos.toString('latin1', 0, 4) !== 'RIFF' || datos.toString('latin1', 8, 16) !== 'WEBPVP8 ') throw new Error('no es un WebP sencillo');
  return { w: datos.readUInt16LE(26) & 0x3fff, h: datos.readUInt16LE(28) & 0x3fff };
}

export function render(id, carpeta = CARPETA) {
  const mal = erroresDeFicha(ficha(id, carpeta));
  if (mal.length) throw new Error(mal.join('; '));
  const datos = readFileSync(path.join(carpeta, `${id}.webp`));
  return { datos, ...medidas(datos) };
}

export const id = 'real';
export const names = (p) => { const f = ficha(p); return `${f.especie} (*${f.cientifico}*)`; };
export const help = 'Fotos de verdad: `real:<id>`. El id no dice qué es. Se preparan con `node tools/images/foto.mjs` y pasan al juego con `node tools/images/build.mjs --fotos` (docs/IMAGENES.md §10). Solo en `img` y `oi` de las preguntas con imagen; no se mezclan con dibujos en las mismas respuestas.';
