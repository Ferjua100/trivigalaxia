// DUEÑO: C. Mi colección: una vitrina con dos salas, lo de fuera y lo de dentro de casa. Cada estante es un sitio del que salen cosas (un juego, el planeta, la tienda…).
// Lo que se tiene está de pie y en color; lo demás, en silueta, y al tocarla dice cómo se consigue: dibujado, escrito y leído en voz alta. Sin cuentas ni «te faltan tantas». Solo lo ve su dueño.
import { COSAS, MASCOTAS, CASAS, MUEBLES, iconoDe } from './cosas.js';
import { h, ico, foto, trazo, conFoco } from './dibujos.js';
import { mini as deBandeja } from './bandeja.js';
/** De las casas solo hay dibujo grande. */
const mini = (id) => (id.startsWith('casa-') ? foto(id) : deBandeja(id));

const RAREZA = { raro: 'Rara', epico: 'Épica', legendario: 'Legendaria' }, OTROS = ['La Última Carta', 'Ajedrez', 'Torneo', 'En línea', 'En línea, cartas y ajedrez', 'El Gran Viaje'], GRATIS = ['Planeta Númerix', 'Planeta Letralia', 'Planeta Vivaria', 'Planeta Curiosix'];
const deCrucis = (c) => c.de === 'Crucigramas', deOtros = (c) => OTROS.includes(c.de), deTrivial = (c) => c.f === 'planeta' || (c.f === 'juego' || !c.f) && !deOtros(c) && !['Un poco cada semana'].includes(c.de);
const irA = (c) => (deCrucis(c) ? ['crucigrama', 'Ir a Crucigramas'] : c.de === 'La Última Carta' ? ['juegos', 'Ir a La Última Carta'] : c.de === 'Ajedrez' ? ['corona', 'Ir al Ajedrez'] : deOtros(c) ? ['jugar', 'Ir a jugar'] : { mision: ['misiones', 'Ver las misiones'], tienda: ['tienda', 'Ir a la tienda'], juego: ['jugar', 'Ir a jugar'] }[c.f === 'juego' && deTrivial(c) ? '' : c.f] ?? (deTrivial(c) ? ['juegos', 'Ir al Trivial'] : null));
const ESTANTES = [
  ['¡Ya son tuyas!', () => ico('check'), null], ['Jugando al Trivial', () => ico('juegos'), deTrivial], ['Con los crucigramas', () => ico('crucigrama'), deCrucis], ['Cartas, ajedrez y en línea', () => ico('corona'), deOtros],
  ['Cuando crece el planeta', () => ico('corazon'), (c) => c.f === 'planeta-clase' || c.casita], ['Un poco cada semana', () => ico('calendario'), (c) => c.de === 'Un poco cada semana'], ['Misiones entre todos', () => ico('misiones'), (c) => c.f === 'mision'], ['En las fiestas del año', () => ico('regalo'), (c) => c.f === 'temporada'], ['En la tienda', () => ico('tienda'), (c) => c.f === 'tienda'], ['Más cosas', () => trazo('flor'), () => true],
];
/** El camino, dibujado: lo que hay que hacer tantas veces, y al final la cosa. Con muchas, una barra. */
function camino(c, lleva) {
  const n = Number(/\d+/.exec(c.t)?.[0] ?? (/ un crucigrama| un torneo/.test(c.t) ? 1 : 0)), [i] = irA(c) ?? [iconoDe(c) ?? 'estrella']; if (!n || ['temporada', 'planeta-clase', 'mision', 'inicio', 'tienda'].includes(c.f)) return null; const hechas = Math.floor(n * lleva + .01);
  return h('div', 'lu-camino', { 'aria-hidden': 'true' }, n <= 8 ? Array.from({ length: n }, (_, k) => h('span', k < hechas ? 'es-hecha' : '', {}, ico(i))) : [h('span', 'es-hecha', {}, ico(i)), h('i', 'lu-barrita', {}, h('i', '', { style: `width:${Math.max(4, lleva * 100)}%` }))], trazo('alante'), foto(c.id));
}
/** mias: lo que se tiene · CERCA: [[id, 0-1]] · id: la que sale elegida · sala: 'fuera' | 'dentro' · alLlevar(id, sala, c): la deja en la mano, en la tierra propia o en casa. */
export function album({ ventana, mias, CERCA, aviso, id, sala = id?.startsWith('i-') ? 'dentro' : 'fuera', leeEnAlto, alLlevar, alSonar = () => {} }) {
  const casita = (l, f) => l.map((c) => ({ ...c, casita: f })), SALA = { fuera: [...COSAS, ...casita(CASAS, 'casa'), ...casita(MASCOTAS, 'mascota')], dentro: MUEBLES }, TODO = [...SALA.fuera, ...MUEBLES], tiene = new Set(mias), de = (x) => TODO.find((c) => c.id === x), LLEVA = new Map(CERCA), ancha = () => matchMedia('(min-width: 900px), (min-width: 600px) and (max-height: 560px)').matches;
  const cercanas = () => CERCA.filter(([x]) => x.startsWith('i-') === (sala === 'dentro')).slice(0, 3); let cual = id ?? null; const vitrina = h('div', 'lu-vitrina', { tabindex: '-1' }), salas = h('div', 'lu-salas', { role: 'tablist', 'aria-label': 'Sala' }), ficha = h('aside', 'lu-peana');
  function elige(x) { cual = cual === x && !ancha() ? null : x; ponFicha(); for (const b of vitrina.querySelectorAll('.lu-pieza-v')) b.setAttribute('aria-pressed', String(b.dataset.id === cual)); }
  function ponFicha() {
    const c = cual && de(cual); ficha.classList.toggle('es-vista', !!c); if (!c) { ficha.replaceChildren(h('p', 'lu-peana-nada', {}, trazo('flor'), 'Toca una y mira de dónde sale.')); return; }
    const si = tiene.has(c.id), F = iconoDe(c), ir = irA(c), cerrado = !si && c.f === 'planeta' && !GRATIS.includes(c.de), dentro = c.id.startsWith('i-');
    const G = c.id === 'd-ancla' ? 'La' : /^(El|La|Los|Las) /.exec(c.n)?.[1] ?? 'La', suyo = { El: '¡Es tuyo!', La: '¡Es tuya!', Los: '¡Son tuyos!', Las: '¡Son tuyas!' }[G], lo = G === 'El' ? 'Lo' : G;
    const texto = si ? `${suyo} ${c.f === 'planeta-clase' ? 'Fue un regalo del planeta para toda la clase.' : c.f === 'inicio' ? `${lo} tienes desde el primer día.` : c.de === 'Desde el primer día' ? c.t : `${lo} conseguiste jugando.`}` : cerrado ? `Primero abre el ${c.de.replace('Planet English', 'planeta de inglés')}, o pruébalo hoy gratis. ${c.t}` : c.t;
    ficha.replaceChildren(...[h('div', 'lu-peana-foto' + (si ? '' : ' es-sombra') + ' r-' + (c.r ?? 'comun'), {}, foto(c.id), h('i', 'lu-peana-pie')), h('h3', '', {}, c.n), h('p', 'lu-peana-de', {}, F && ico(F), h('span', '', {}, c.de), c.r && h('span', 'lu-rareza r-' + c.r, {}, RAREZA[c.r])),
      h('div', 'lu-peana-texto', {}, h('button', 'lu-voz', { type: 'button', 'aria-label': 'Escuchar', onclick: () => leeEnAlto(`${c.n}. ${texto}`) }, trazo('voz')), h('p', '', {}, texto)), !si && camino(c, LLEVA.get(c.id) ?? 0),
      si ? h('button', 'lu-boton es-oro', { type: 'button', onclick: () => { fuera(); alLlevar(c.id, sala, c); } }, trazo(c.casita ? 'casa' : 'mover'), c.casita ? 'Ir a ponérmela' : dentro ? 'Llevármela a casa' : 'Llevármela') : ir ? h('button', 'lu-boton', { type: 'button', onclick: () => aviso('En el juego, este botón lleva allí.') }, ico(ir[0]), ir[1]) : c.f === 'temporada' ? h('p', 'lu-letra', {}, 'Si este año no puedes, vuelve el que viene.') : h('p', 'lu-letra', {}, 'Llega sola, cuando se llena el corazón.'),
      h('button', 'lu-cierra es-ficha', { type: 'button', 'aria-label': 'Cerrar', onclick: () => elige(cual) }, trazo('equis'))].filter(Boolean));
  }
  const pieza = (c) => { const si = tiene.has(c.id); return h('button', 'lu-pieza-v' + (si ? ' es-mia' : '') + (c.r ? ' r-' + c.r : ''), { type: 'button', 'data-id': c.id, title: c.n, 'aria-pressed': String(cual === c.id), 'aria-label': `${c.n}. ${si ? 'La tienes.' : c.t}`, onclick: () => { elige(c.id); alSonar(si); } }, mini(c.id)); };
  const pinta = () => {
    conFoco(salas, () => salas.replaceChildren(...[['fuera', 'pradera', 'Fuera'], ['dentro', 'casa', 'Dentro de casa']].map(([k, , t]) => h('button', 'lu-sala', { type: 'button', role: 'tab', 'aria-selected': String(k === sala), onclick: () => { if (sala === k) return; sala = k; cual = ancha() ? cercanas()[0]?.[0] ?? null : null; pinta(); ponFicha(); vitrina.scrollTop = 0; } }, foto(k === 'fuera' ? 'd-cerezo' : 'i-sofa'), h('span', '', {}, t)))));
    const cerca = cercanas(), vistas = new Set(), l = SALA[sala], peso = (c) => ['legendario', 'epico', 'raro'].indexOf(c.r) + 1 || 9;
    vitrina.replaceChildren(cerca.length ? h('section', 'lu-casi-ya', {}, h('h3', '', {}, trazo('varita'), '¡Casi las tienes!'), h('div', 'lu-casi-3', {}, cerca.map(([x, p]) => { const c = de(x), i = irA(c); return h('button', 'lu-casi-v lu-pieza-v', { type: 'button', 'data-id': x, 'aria-pressed': String(cual === x), 'aria-label': `${c.n}. ${c.t}`, onclick: () => { elige(x); alSonar(false); } }, h('span', 'lu-casi-foto', { style: `--p:${p * 100}%` }, mini(x), h('span', 'es-color', {}, mini(x))), h('span', '', {}, h('b', '', {}, c.n), h('i', 'lu-barrita', {}, h('i', '', { style: `width:${p * 100}%` })), h('small', '', {}, i && ico(i[0]), h('span', '', {}, c.de)))); }))) : '',
      ...ESTANTES.map(([t, i, vale]) => { const q = l.filter((c) => !vistas.has(c.id) && (vale ? vale(c) : tiene.has(c.id))); q.forEach((c) => vistas.add(c.id)); if (!vale) q.sort((a, b) => peso(a) - peso(b)); return q.length ? h('section', 'lu-estante' + (vale ? '' : ' es-tuyas'), {}, h('h3', '', {}, i(), t), h('div', 'lu-tablas', {}, q.map(pieza))) : ''; }));
  };
  if (!cual && ancha()) cual = cercanas()[0]?.[0] ?? null; pinta(); ponFicha();
  const fuera = ventana('Mi colección', [h('header', 'lu-vitrina-alto', {}, h('h2', '', {}, 'Mi colección'), salas), h('div', 'lu-vitrinas', {}, vitrina, ficha)], { clase: 'es-vitrina', cierra: () => {} }); return fuera;
}
