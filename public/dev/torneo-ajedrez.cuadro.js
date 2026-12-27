// Torneo de ajedrez · MUESTRA: EL CUADRO. Dos semifinales a los lados, la Gran Final hacia el centro y la Copa en medio. Uno solo para todas las pantallas:
//   Cuadro({ semis, gana, copa, cuando, alto, yo })
//     semis  [[blancas, negras], [blancas, negras]] o null: aún no se sabe quién entra
//     gana   [persona|null, persona|null]: quién ha ganado cada semifinal           copa   quien gana la Copa
//     mini   solo el dibujo, sin letras
//     solo   con 7 personas o menos: no hay semifinales, solo la partida del medio, entre las dos de `gana`
//     cuando el día de la final, bajo la Copa            alto  de arriba abajo: para el móvil y las columnas estrechas            yo  quien mira
//   Todo se mide en --u: 92×41 u tumbado y 40×53 u de pie. Quien no gana una semifinal se queda en su sitio, igual de grande y con el mismo color.
//   anima(cuadro, { desde })  las caras vuelan a su sitio · pasa(cuadro) quien ha ganado va a la final · corona(cuadro) la Copa. Con «menos movimiento», ya están.
import { h } from '/js/core/dom.js';
import { P, root, stroke } from '/js/art/core.js';
import { Cara, nombreEl, rayos } from '/js/ui/torneo/piezas.js';
import { COLORES, copaAjedrez, rey } from './torneo-ajedrez.piezas.js';

/** Dónde va cada cosa, en u: las cuatro casillas, los dos puestos de la final y las líneas de cada semifinal y de la final. */
const TUMBADO = { box: [92, 41], linea: [
  (k) => `M18 ${k ? 31.5 : 9.5}H20.2Q21.4 ${k ? 31.5 : 9.5} 21.4 ${k ? 30.3 : 10.7}V${k ? 21.7 : 19.3}Q21.4 20.5 22.6 20.5H30.9`,
  (k) => `M74 ${k ? 31.5 : 9.5}H71.8Q70.6 ${k ? 31.5 : 9.5} 70.6 ${k ? 30.3 : 10.7}V${k ? 21.7 : 19.3}Q70.6 20.5 69.4 20.5H61.1`], final: ['M30.9 20.5H46', 'M61.1 20.5H46'] };
const DE_PIE = { box: [40, 53], linea: [
  (k) => `M${k ? 14.6 : 4.7} 12V13.600Q${k ? 14.6 : 4.7} 14.600 ${k ? 13.6 : 5.7} 14.600H${k ? 10.65 : 8.65}Q9.65 14.600 9.65 15.600V18`,
  (k) => `M${k ? 35.3 : 25.4} 12V13.600Q${k ? 35.3 : 25.4} 14.600 ${k ? 34.3 : 26.4} 14.600H${k ? 31.35 : 29.35}Q30.35 14.600 30.35 15.600V18`], final: ['M9.65 @V32.400Q9.65 33.400 10.65 33.400H19Q20 33.400 20 34.400V37', 'M30.35 @V32.400Q30.35 33.400 29.35 33.400H21Q20 33.400 20 34.400V37'] };

const SOLO = { box: [92, 41], linea: [], final: ['M27 20.5H46', 'M65 20.5H46'] };

const nombre = (p) => h('b.ta-cu__n', { dataset: { fit: '' } }, nombreEl(p.name));
const hueco = () => h('span.ta-cu__hueco', { aria: { hidden: 'true' } }, '?');
const lista = (a, b) => `${a.name} contra ${b.name}`;
const cuenta = ({ semis, gana, copa }) => (!semis ? 'El cuadro, aún vacío: dos semifinales, la Gran Final y la Copa'
  : `Semifinales: ${lista(...semis[0])} y ${lista(...semis[1])}.${gana[0] && gana[1] ? ` Gran Final: ${lista(...gana)}.` : gana[0] ?? gana[1] ? ` En la Gran Final ya está ${(gana[0] ?? gana[1]).name}.` : ''}${copa ? ` La Copa es para ${copa.name}.` : ''}`);

export function Cuadro({ semis = null, gana = [null, null], copa = null, cuando = '', alto = false, yo = null, animado = true, mini = false, solo = false, class: cls = null } = {}) {
  const { box, linea, final } = solo ? SOLO : alto ? DE_PIE : TUMBADO, lineas = root(`0 0 ${box[0]} ${box[1]}`, { cls: 'ta-cu__lineas' }), trazo = (d, on) => [P(d, null, stroke('#04170E', 1.7, { opacity: 0.55 })), P(d, null, stroke(on ? '#FFD34D' : '#BFE8D2', on ? 1.15 : 0.62, { class: on ? 'es-oro' : null, pathLength: 1 }))];
  const plano = [], oro = [];
  if (!solo) [0, 1].forEach((s) => [0, 1].forEach((k) => { const on = !!gana[s] && semis[s][k] === gana[s]; (on ? oro : plano).push(...trazo(linea[s](k), on)); }));
  [0, 1].forEach((s) => { const on = !!copa && gana[s] === copa; (on ? oro : plano).push(...trazo(final[s].replace('@', gana[s] ? '30.6' : '22'), on)); });
  lineas.append(...plano, ...oro);
  const casilla = (s, k) => { const p = semis?.[s][k] ?? null, c = k ? 'b' : 'w'; return h('div.ta-cu__p', { class: [`es-${s}${k}`, `es-${c}`, { 'es-vacia': !p, 'es-gana': p && gana[s] === p, 'es-yo': p && p === yo }], dataset: { p: p?.id } }, h('span.ta-cu__c', p ? Cara(p, { animated: animado }) : hueco(), p ? rey(c) : null), p ? nombre(p) : null, p && p === yo ? h('i.ta-cu__yo', 'Tú') : null); };
  const puesto = (s) => { const p = gana[s]; return h('div.ta-cu__f', { class: [`es-${s}`, { 'es-vacia': !p, 'es-gana': p && p === copa }] }, h('span.ta-cu__c', p ? Cara(p, { animated: animado }) : hueco()), p ? nombre(p) : null); };
  return h('div.ta-cuadro', { class: [cls, { 'es-alto': alto && !solo, 'es-mini': mini, 'es-solo': solo, 'es-vacio': !semis && !solo, 'es-copa': copa }], role: 'img', aria: { label: solo ? `Gran Final: ${lista(...gana)}.${copa ? ` La Copa es para ${copa.name}.` : ''}` : cuenta({ semis, gana, copa }) }, style: COLORES }, rayos('#FFD34D'), lineas,
    solo ? null : [casilla(0, 0), casilla(0, 1), casilla(1, 0), casilla(1, 1), h('span.ta-cu__s.es-0', 'Semifinal'), h('span.ta-cu__s.es-1', 'Semifinal')], puesto(0), puesto(1),
    h('div.ta-cu__m', copa ? h('span.ta-cu__campeon', Cara(copa, { animated: animado })) : null, h('span.ta-cu__copa', copaAjedrez({ animated: animado })),
      h('span.ta-cu__cinta', copa ? h('b.ta-cu__n', { dataset: { fit: '' } }, nombreEl(copa.name)) : h('b', 'Gran Final'), copa ? h('small', 'Copa de Ajedrez') : cuando ? h('small', cuando) : null)));
}

/* ───── el movimiento ───── */
const quieto = () => document.documentElement.classList.contains('reduce-motion');
const centro = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; };
/** Una cara sale de `desde` y llega a su sitio dando un salto por arriba, con su brillo. */
function vuela(cara, desde, delay, { salto = 0.16, duration = 1150 } = {}) {
  const a = centro(desde), b = centro(cara), dx = a.x - b.x, dy = a.y - b.y, k = a.w / b.w, alto = innerHeight * salto;
  cara.style.zIndex = '9';
  cara.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${k})`, easing: 'cubic-bezier(.3, 0, .5, 1)' }, { offset: 0.22, transform: `translate(${dx}px, ${dy - alto * 0.5}px) scale(${k * 1.5})`, easing: 'cubic-bezier(.45, 0, .35, 1)' }, { offset: 0.62, transform: `translate(${dx * 0.3}px, ${dy * 0.3 - alto}px) scale(1.28)`, easing: 'cubic-bezier(.4, 0, .7, 1)' }, { offset: 0.86, transform: 'scale(1.1)', easing: 'ease-out' }, { transform: 'none' }], { delay, duration, fill: 'backwards' });
}
const sale = (el, delay, frames = [{ opacity: 0, transform: 'scale(.6)' }, { offset: 0.65, opacity: 1, transform: 'scale(1.08)' }, { opacity: 1, transform: 'none' }], duration = 420) => el?.animate(frames, { delay, duration, fill: 'backwards', easing: 'ease-out' });
const dibuja = (cuadro, delay) => { for (const p of cuadro.querySelectorAll('.ta-cu__lineas .es-oro')) p.animate([{ strokeDasharray: '0 1', opacity: 0 }, { offset: 0.05, strokeDasharray: '.05 1', opacity: 1 }, { strokeDasharray: '1 0', opacity: 1 }], { delay, duration: 700, fill: 'backwards', easing: 'ease-in-out' }); };
/** Quién juega las semifinales, de una en una: primero una casilla de cada lado y luego sus rivales. `desde(id)`: de dónde sale cada cara. */
export function anima(cuadro, { desde, inicio = 900, paso = 1500 } = {}) {
  if (quieto()) return;
  ['.es-01', '.es-11', '.es-10', '.es-00'].forEach((sel, i) => {
    const box = cuadro.querySelector(`.ta-cu__p${sel}`), t = inicio + i * paso, from = desde(box.dataset.p), llega = t + 1000, tapa = h('span.ta-cu__tapa', hueco());
    box.prepend(tapa); box.style.zIndex = String(3 + i); vuela(box.querySelector('.tor-cara'), from, t);
    // hasta que llega, la casilla es una pregunta; y abajo, su cara está con las demás
    tapa.animate([{ opacity: 1 }, { opacity: 0 }], { delay: llega - 120, duration: 260, fill: 'both' }); box.querySelector('.tor-cara').animate([{ opacity: 0 }, { opacity: 1 }], { delay: t, duration: 60, fill: 'backwards' });
    from.animate([{ opacity: 1 }, { opacity: 0 }], { delay: t, duration: 60, fill: 'both' }); from.parentElement.animate([{ boxShadow: 'inset 0 0 0 0 transparent' }, { boxShadow: 'inset 0 0 0 0 transparent' }], { duration: t });
    box.animate([{ filter: 'brightness(1)' }, { offset: 0.35, filter: 'brightness(1.45)' }, { filter: 'brightness(1)' }], { delay: llega, duration: 520 });
    sale(box.querySelector('.ta-cu__n'), llega); sale(box.querySelector('.ta-rey'), llega + 160);
  });
}
/** Quien ha ganado su semifinal sigue la línea hasta la final. */
export function pasa(cuadro, { inicio = 700, paso = 1500 } = {}) {
  if (quieto()) return;
  dibuja(cuadro, inicio);
  [0, 1].forEach((s) => { const f = cuadro.querySelector(`.ta-cu__f.es-${s}`), de = cuadro.querySelector(`.ta-cu__p.es-gana.es-${s}0, .ta-cu__p.es-gana.es-${s}1`); if (!f || !de) return; vuela(f.querySelector('.tor-cara'), de.querySelector('.tor-cara'), inicio + s * paso, { salto: 0.05 }); sale(f.querySelector('.ta-cu__n'), inicio + s * paso + 1050); });
}
/** Y quien ha ganado la final, hasta la Copa. */
export function corona(cuadro, { inicio = 800 } = {}) {
  if (quieto()) return;
  vuela(cuadro.querySelector('.ta-cu__campeon .tor-cara'), cuadro.querySelector('.ta-cu__f.es-gana .tor-cara'), inicio, { salto: 0.12, duration: 1400 });
  sale(cuadro.querySelector('.ta-cu__cinta'), inicio + 1300);
}
