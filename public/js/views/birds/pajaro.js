// Multiplica Birds — UN PÁJARO CON SUS ADORNOS PUESTOS, fuera del juego: para probárselos en la tienda y en «Mi colección».
// Mismos dibujos, medidas y capas que birds/src/ui/CosmeticRenderer.js, que es quien los viste jugando. Los datos salen de allí (tools/birds/estampas.mjs).
//
//   const p = Pajaro({ pajaro: 'red', puesto: { hat: 'hat_crown' }, vivo: true });      cuadrado; el ancho se lo da tu CSS
//   p.pon('blue', { skin: 'skin_ice' });      p.tapado → { glasses: 'va dentro de su casco espacial' }
//   estampa('hat_crown')                      el dibujo del adorno ya puesto, para una tarjeta
import { h, animate, reducedMotion } from '/js/core/dom.js';
import { PAJAROS } from '/shared/birds/niveles.js';
import { adornoPorId } from '/shared/birds/adornos.js';
import { PAQUETE } from '/shared/birds/contrato.js';
import { DATOS, SKIN4, placeItem } from '/js/views/birds/vestir-datos.js';

export const CSS_PAJARO = '/css/views/birds-pajaro.css';
const MIAS = '/img/birds/v1/', DEL_JUEGO = PAQUETE.arte;
const R = 24;                    // radio del cuerpo, en centésimas del ancho del cuadro
const CENTRO = [50, 57];
/** De atrás adelante, como en el juego. */
const PIEZAS = ['back', 'neck', 'face', 'glasses', 'hat'];
/** Las ranuras de un pájaro, con el nombre que se lee. `sin`: lo que se dice cuando no lleva nada. */
export const RANURAS = Object.freeze([
  { id: 'hat', nombre: 'Sombreros', uno: 'Sombrero' },
  { id: 'glasses', nombre: 'Gafas', uno: 'Gafas' },
  { id: 'face', nombre: 'Cara', uno: 'Cara' },
  { id: 'neck', nombre: 'Cuello', uno: 'Cuello' },
  { id: 'back', nombre: 'Espalda', uno: 'Espalda' },
  { id: 'skin', nombre: 'Aspectos', uno: 'Aspecto' },
  { id: 'trail', nombre: 'Estelas', uno: 'Estela' },
  { id: 'impact', nombre: 'Golpes', uno: 'Golpe' },
  { id: 'aura', nombre: 'Auras', uno: 'Aura' },
]);
export const ranura = (id) => RANURAS.find((r) => r.id === id);
/** Las rarezas del juego, con el nombre que les da la web. */
export const RAREZA = Object.freeze({ common: 'comun', rare: 'raro', epic: 'epico', legendary: 'legendario' });
export const nombrePajaro = (id) => PAJAROS.find((p) => p.id === id)?.nombre ?? '';
export const queHace = (id) => DATOS.dichos[id] ?? '';

const img = (src, style = {}, clase) => h('img', { class: clase, src, alt: '', draggable: 'false', decoding: 'async', style });
export const caraPajaro = (id) => h('img', { class: 'bp-cara', src: DEL_JUEGO + DATOS.pajaros[id].dibujo, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' });
export const estampa = (id) => h('img', { class: ['bp-estampa', `bp-estampa--${adornoPorId(id)?.ranura}`], src: `${MIAS}adorno/${id}.webp`, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' });

const pct = (n) => `${Math.round(n * 100) / 100}%`;
const propia = (id) => `${MIAS}pieza/${id}.webp`;

/** Lo que no se vería, y por qué: un casco cerrado tapa las gafas. Las mismas reglas que birds/src/ui/cosmetics/compat.js */
function seVe(puesto) {
  const ve = { ...puesto }, tapado = {}, tapa = (ranuras, porque) => { for (const r of ranuras ?? []) if (ve[r]) { tapado[r] = porque; ve[r] = null; } };
  const entero = SKIN4[DATOS.aspectos[puesto.skin]?.entero];
  if (entero) tapa(entero.blocks, entero.why);
  const casco = DATOS.piezas[ve.hat];
  if (casco?.covers) tapa(casco.covers, 'lo tapa el casco');
  return { ve, tapado };
}

function cuerpo(pajaro, skin) {
  const aspecto = DATOS.aspectos[skin], viejo = DATOS.capas[skin], base = DATOS.pajaros[pajaro], [cx, cy] = CENTRO;
  if (aspecto?.entero) {                                    // un disfraz completo sustituye al pájaro
    const d = SKIN4[aspecto.entero], [bx, by, br] = d.fit, [w, alto] = aspecto.medida, W = R / br, H = W * alto / w;
    return { look: aspecto.entero, nodo: img(DEL_JUEGO + aspecto.dibujo, { left: pct(cx - bx * W), top: pct(cy - by * H), width: pct(W), opacity: d.alpha ? 0.9 : null, clipPath: d.cropB ? `inset(0 0 ${d.cropB * 100}% 0)` : null }, 'bp-cuerpo') };
  }
  const W = 2.36 * R, H = W * base.medida[1] / base.medida[0];
  const src = aspecto ? `${MIAS}cuerpo/${pajaro}-${aspecto.look}.webp` : viejo?.cuerpo ? `${MIAS}cuerpo/${skin}.webp` : DEL_JUEGO + base.dibujo;
  return { look: null, nodo: img(src, { left: pct(cx - W / 2), top: pct(cy + 1.1 * R - H), width: pct(W) }, 'bp-cuerpo') };
}

function pieza(id, pajaro, look) {
  const d = DATOS.piezas[id], p = placeItem({ id, slot: adornoPorId(id).ranura, placement: d.placement }, pajaro, R, look), alto = p.width * d.medida[1] / d.medida[0], [ox, oy] = p.origin;
  const hacer = (clase, opacity) => h('span', { class: ['bp-pieza', clase], dataset: { adorno: id }, style: { left: pct(CENTRO[0] + p.x - ox * p.width), top: pct(CENTRO[1] + p.y - oy * alto), width: pct(p.width), opacity, transformOrigin: `${ox * 100}% ${oy * 100}%`, transform: `rotate(${p.rot}rad)` } },
    img(d.dibujo ? DEL_JUEGO + d.dibujo : propia(id), { transform: p.flip ? 'scaleX(-1)' : null, clipPath: p.crop ? `inset(${p.crop[1] * 100}% ${(1 - p.crop[0] - p.crop[2]) * 100}% ${(1 - p.crop[1] - p.crop[3]) * 100}% ${p.crop[0] * 100}%)` : null }));
  return [hacer(p.behind ? 'es-detras' : 'es-delante'), p.glass ? hacer('es-delante', p.glass) : null];
}

/** Lo que gira alrededor: cada cosa da su vuelta por delante y por detrás. */
function orbita(id, vivo) {
  const a = DATOS.auras[id], PASOS = 24;
  const en = (v) => ({ x: Math.cos(v) * a.radius * R, y: (Math.sin(v) * a.radius * a.tilt + 0.1) * R, s: 0.82 + 0.18 * Math.sin(v), z: Math.sin(v) >= 0 ? 4 : 0 });
  return Array.from({ length: a.n }, (_, i) => {
    const desde = (i / a.n) * Math.PI * 2, ancho = a.size * R, pon = (v) => { const q = en(v); return { transform: `translate(${q.x}cqw, ${q.y}cqw) translate(-50%, -50%) scale(${q.s})`, zIndex: q.z }; };
    const el = img(a.dibujo ? DEL_JUEGO + a.dibujo : propia(a.tex), { left: pct(CENTRO[0]), top: pct(CENTRO[1]), width: pct(ancho), ...pon(desde) }, 'bp-orbita');
    if (vivo && !reducedMotion()) el.animate(Array.from({ length: PASOS + 1 }, (__, n) => pon(desde + (n / PASOS) * Math.PI * 2)), { duration: (Math.PI * 2 / a.speed) * 1000, iterations: Infinity });
    return el;
  });
}

export function Pajaro({ pajaro = 'red', puesto = {}, vivo = false, clase } = {}) {
  const el = h('div', { class: ['bp', clase, { 'bp--vivo': vivo }], role: 'img' });
  el.pon = (quien, que = {}, saltito = true) => {
    const { ve, tapado } = seVe(que), legado = DATOS.capas[ve.skin], { look, nodo } = cuerpo(quien, legado && legado.pajaro !== quien ? null : ve.skin);
    // las cosas pintadas de los aspectos antiguos: si lleva un sombrero de verdad, manda el sombrero
    const capa = legado?.capa && legado.pajaro === quien && !(['crown', 'hat', 'cap', 'bow'].includes(legado.capa) ? ve.hat : ['glasses', 'face', 'neck', 'back'].some((r) => ve[r]))
      ? img(propia(ve.skin), { left: pct(CENTRO[0] - 2 * R), top: pct(CENTRO[1] - 2 * R), width: pct(4 * R) }, 'bp-pieza es-delante') : null;
    const pinta = PIEZAS.flatMap((r) => (ve[r] ? pieza(ve[r], quien, look) : []));
    const figura = h('div.bp__figura', pinta.filter((n) => n?.classList.contains('es-detras')), nodo, pinta.filter((n) => n && !n.classList.contains('es-detras')), capa, ve.aura ? orbita(ve.aura, vivo) : null);
    const lados = ['trail', 'impact'].filter((r) => ve[r]).map((r) => h('span', { class: `bp__lado bp__lado--${r}` }, estampa(ve[r])));
    el.replaceChildren(figura, ...lados);
    el.tapado = tapado; el.pajaro = quien; el.puesto = { ...que };
    const lleva = RANURAS.map((r) => adornoPorId(que[r.id])?.nombre).filter(Boolean);
    el.setAttribute('aria-label', `${nombrePajaro(quien)}${lleva.length ? ` con ${lleva.join(', ')}` : ''}`);
    if (saltito && vivo) animate(figura, [{ transform: 'scale(.9)' }, { transform: 'scale(1.05)', offset: 0.6 }, { transform: 'none' }], { duration: 320, easing: 'out', fill: 'none' });
    return el;
  };
  return el.pon(pajaro, puesto, false);
}

/** La fila para elegir a quién se lo pruebas. `mios`: los que ya tiene; los demás también se pueden mirar, pero salen en sombra. */
export function ElegirPajaro({ value, mios = [], solo = null, onChange }) {
  const botones = PAJAROS.filter((p) => !solo || p.id === solo).map((p) => h('button', {
    type: 'button', class: ['bp-quien', { 'es-nuevo': !mios.includes(p.id) }], dataset: { pajaro: p.id }, aria: { pressed: String(p.id === value), label: mios.includes(p.id) ? p.nombre : `${p.nombre}. Aún no lo tienes` }, title: p.nombre,
    'on:click': () => { if (el.value !== p.id) { el.elige(p.id); onChange?.(p.id); } },
  }, caraPajaro(p.id)));
  const el = h('div.bp-quienes', { role: 'group', aria: { label: '¿A qué pájaro?' } }, botones);
  el.value = value;
  el.elige = (id) => { el.value = id; for (const b of botones) b.setAttribute('aria-pressed', String(b.dataset.pajaro === id)); };
  return el;
}
