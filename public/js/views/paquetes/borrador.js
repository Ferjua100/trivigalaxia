// TriviGalaxia — el borrador del formulario de preguntas (editor #/paquetes/:id): cómo se pasa de lo guardado a lo que se está
// escribiendo y de ahí a lo que se manda a la API. Sin pantallas.
//
//   blank({ t, d })   borrador en blanco      toDraft(q)   pregunta guardada → borrador      toPayload(d)   borrador → cuerpo de la API
//   samePrint(d)      huella del contenido (como lo guardaría el servidor): dos borradores iguales, la misma huella
//   restore(d)        borrador recuperado (de otra visita o de otra versión) con todos sus campos
//
// El borrador guarda a la vez lo escrito para los ocho tipos: se puede cambiar de tipo y volver sin perder nada.
//   todos      id, t, d, q, x, img, alt, snd, say · autoQ, autoX: el enunciado y la explicación que propuso el editor (paquetes/propuestas.js);
//              mientras `q` siga siendo `autoQ`, al cambiar la respuesta se propone otro
//   multiple   o: [4], a: 0..3|null, conImg, oi: [4]            truefalse  tf: true|false|null
//   match      l, r: [3-4], conLi, conRi, li, ri: [3-4]         order      it: [3-5] (ya en orden), conIi, ii: [3-5], ends: [2]
//   write      kind: 'number'|'text', w (la respuesta), unit, ok: [0-8]
//   tap        map (clave), mapName, mapWhat, mapFamily, view: { src, w, h, compass }|null, za: [{ key, n, name, x?, y? }] (las que valen), pin (clave), pinAt: { x, y }|null, look
//   clock      face, step, ha: [1-4] horas como se escriben, cuenta (¿pasan unos minutos?), base, shift (sin signo), antes (¿hacia atrás?), from
//   pay        modo: 'exact'|'change'|'fewest', precio, paga, propia (¿monedero elegido a mano?), bolsa: [[pieza, cuántas]], piezas, iguales
// Las imágenes son { ref, src, w, h } o null; el sonido, { ref, src, ms } o null.

import { autoPurse, purseText, readPurse, tidyHands } from '/shared/teacher-formats.js';
import { cleanText } from './comun.js';

const PAIRS = 4, ITEMS = 4;                        // tarjetas con las que empieza una pregunta nueva
const empty = (n) => Array(n).fill('');
const none = (n) => Array(n).fill(null);

export const blank = ({ t = 'multiple', d = 1, keep = null } = {}) => ({
  id: null, t, d, q: '', x: '', autoQ: '', autoX: '', img: null, alt: '', snd: null, say: '',
  o: empty(4), a: null, conImg: false, oi: none(4), tf: null,
  l: empty(PAIRS), r: empty(PAIRS), conLi: false, conRi: false, li: none(PAIRS), ri: none(PAIRS),
  it: empty(ITEMS), conIi: false, ii: none(ITEMS), ends: empty(2),
  kind: 'number', w: '', unit: '', ok: [],
  map: '', mapName: '', mapWhat: '', mapFamily: '', view: null, za: [], pin: '', pinAt: null, look: '',
  face: 'numeros', step: 5, ha: [''], cuenta: false, base: '', shift: '', antes: false, from: '',
  modo: 'exact', precio: '', paga: '', propia: false, bolsa: [], piezas: '', iguales: false,
  ...keep,
});
/** Lo que se queda puesto para la pregunta siguiente del mismo tipo: quien escribe diez de tocar España no elige el mapa diez veces. */
export function keepOf(d) {
  if (d.t === 'tap') return { map: d.map, mapName: d.mapName, mapWhat: d.mapWhat, mapFamily: d.mapFamily, view: d.view };
  if (d.t === 'clock') return { face: d.face, step: d.step, cuenta: d.cuenta, antes: d.antes };
  return d.t === 'pay' ? { modo: d.modo } : null;
}

/** Imagen que manda el servidor + su referencia → la del borrador (sin src si el archivo ya no existe). */
const toImage = (ref, view) => (ref ? { ref, src: view?.src ?? null, w: view?.w ?? 1, h: view?.h ?? 1 } : null);
const toImages = (texts, refs, views) => texts.map((_, i) => toImage(refs?.[i], views?.[i]));
const imagesOf = (cards) => cards?.map((card) => card.image);

const toSound = (ref, view) => (ref ? { ref, src: view?.src ?? null, ms: view?.ms ?? 0 } : null);

/** 340 → «3,40»; 300 → «3»: como lo escribiría una persona. */
export const euros = (cents) => (cents ? `${Math.floor(cents / 100)}${cents % 100 ? `,${String(cents % 100).padStart(2, '0')}` : ''}` : '');

const OWN = {
  tap: (q) => ({
    map: q.map, view: q.mapView?.src ? { src: q.mapView.src, w: q.mapView.w, h: q.mapView.h } : null, za: q.a.map((key, i) => ({ key, n: q.correct?.[i], name: q.names?.[q.correct?.[i]] ?? key })),
    pin: q.pin ?? '', pinAt: q.mapView?.pin ? { x: q.mapView.pin.x, y: q.mapView.pin.y } : null, look: q.look ?? '',
  }),
  /** Dónde empieza y el monedero, si son los que se ponen solos, no se dan por elegidos: al cambiar la hora o el precio tienen que cambiar con ellos. */
  clock: (q) => ({
    face: q.face ?? 'numeros', step: q.step ?? 5, ha: q.base ? [''] : [...q.a], cuenta: !!q.base, base: q.base ?? '', shift: q.shift ? String(Math.abs(q.shift)) : '', antes: q.shift < 0,
    from: q.from && tidyHands({ ...q, from: '' }).value?.from !== q.from ? q.from : '',
  }),
  pay: (q) => {
    const auto = autoPurse(q), own = !auto || purseText(auto) !== q.purse;
    return { modo: q.cost ? 'change' : q.fewest ? 'fewest' : 'exact', precio: euros(q.cost ?? q.a), paga: euros(q.paid), propia: own, bolsa: own ? readPurse(q.purse) ?? [] : [], piezas: q.pieces ? String(q.pieces) : '', iguales: !!q.same };
  },
};

/** Pregunta guardada → borrador editable. */
export function toDraft(q) {
  const draft = blank(q ?? {});
  if (!q) return draft;
  Object.assign(draft, { id: q.id ?? null, q: q.q ?? '', x: q.x ?? '', img: toImage(q.img, q.image), alt: q.alt ?? '', snd: toSound(q.snd, q.sound), say: q.say ?? '' });
  if (OWN[q.t]) Object.assign(draft, OWN[q.t](q));
  else if (q.t === 'truefalse') draft.tf = q.a;
  else if (q.t === 'match') {
    Object.assign(draft, { l: [...q.l], r: [...q.r], conLi: !!q.li, conRi: !!q.ri, li: toImages(q.l, q.li, imagesOf(q.left)), ri: toImages(q.r, q.ri, imagesOf(q.right)) });
  } else if (q.t === 'order') {
    Object.assign(draft, { it: [...q.o], conIi: !!q.oi, ii: toImages(q.o, q.oi, imagesOf(q.items)), ends: q.ends ? [...q.ends] : empty(2) });
  } else if (q.t === 'write') Object.assign(draft, { kind: q.kind, w: q.a ?? '', unit: q.unit ?? '', ok: [...(q.ok ?? [])] });
  else Object.assign(draft, { o: [...(q.o ?? empty(4))], a: q.a, conImg: !!q.oi, oi: toImages(empty(4), q.oi, q.optionImages) });
  return draft;
}

const refs = (on, images) => (on ? images.map((img) => img?.ref ?? null) : null);

/** Borrador → cuerpo de la API. */
export function toPayload(d) {
  const base = { d: d.d, t: d.t, q: d.q, x: d.x ?? '', img: d.img?.ref ?? null, alt: d.img ? d.alt : '', snd: d.snd?.ref ?? null, say: d.snd ? d.say : '' };
  if (d.t === 'truefalse') return { ...base, a: d.tf };
  if (d.t === 'match') return { ...base, l: [...d.l], r: [...d.r], li: refs(d.conLi, d.li), ri: refs(d.conRi, d.ri) };
  if (d.t === 'order') return { ...base, o: [...d.it], oi: refs(d.conIi, d.ii), ends: d.ends.some((text) => cleanText(text)) ? [...d.ends] : null };
  if (d.t === 'write') return { ...base, kind: d.kind, a: d.w, unit: d.kind === 'number' && cleanText(d.unit) ? d.unit : null, ok: d.ok.filter((text) => cleanText(text)) };
  if (d.t === 'tap') return { ...base, img: null, alt: '', map: d.map, a: d.za.map((zone) => zone.key), pin: d.pin || null, look: d.pin && d.look ? d.look : null };
  if (d.t === 'clock') return { ...base, face: d.face, step: d.step, from: d.from || null, ...(d.cuenta ? { base: d.base, shift: cleanText(d.shift) && `${d.antes && !/^[−-]/.test(cleanText(d.shift)) ? '-' : ''}${cleanText(d.shift)}` } : { a: d.ha.filter((text) => cleanText(text)) }) };
  if (d.t === 'pay') {
    return {
      ...base, purse: d.propia && d.bolsa.length ? purseText(d.bolsa) : null, ...(d.modo === 'change' ? { cost: d.precio, paid: d.paga } : { a: d.precio }),
      ...(d.modo === 'fewest' ? { fewest: true } : { pieces: cleanText(d.piezas) || null, same: d.iguales }),
    };
  }
  return { ...base, o: [...d.o], a: d.a, oi: refs(d.conImg, d.oi) };
}

export const samePrint = (d) => JSON.stringify(toPayload(d), (_, value) => (typeof value === 'string' ? cleanText(value) : value));

export function restore(d) {
  const base = blank(d);
  return structuredClone({ ...base, ...Object.fromEntries(Object.entries(d).filter(([key, value]) => key in base && Array.isArray(value) === Array.isArray(base[key]))) });
}
