// Torneo de ajedrez · MUESTRA: crear el torneo (docente y amigos) y los mandos del docente en su portátil.
import { h, mount } from '/js/core/dom.js';
import { icon } from '/js/art/index.js';
import { Button, Stepper, glyph, openModal } from '/js/ui/index.js';
import { rotuloAjedrezEl } from '/js/art/clasicos/ajedrez.js';
import { mountBoard } from '/js/views/ajedrez/tablero.js';
import { trozo } from '/js/views/ajedrez/portal.js';
import { Cara, encogeNombre, nombreEl } from '/js/ui/torneo/piezas.js';
import { COLORES, copaAjedrez, cuantos, mini, reloj, rey } from './torneo-ajedrez.piezas.js';
import { gente, mesas, puntos, quien } from './torneo-ajedrez.datos.js';

const nada = () => {}, Nombre = (p, tag = 'b') => h(tag, { dataset: { fit: '' } }, nombreEl(p.name));
const pon = (main, el) => { mount(main, el); encogeNombre(main, '[data-fit]', { min: 0.6, minPx: 14 }); return el; };
const Volver = (text) => h('button.cla-volver.con-texto', { type: 'button', aria: { label: `Volver: ${text}` }, 'on:click': nada }, glyph('back'), h('span', text));

/* ───── crear ───── */
const MESES = ['enero', 'febrero', 'marzo', 'abril'], LARGO = [31, 28, 31, 30];
const LETRAS = ['L', 'M', 'X', 'J', 'V'], DIA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes'], HORAS = [['11:45', 25], ['12:00', 40], ['12:15', 55], ['12:30', 70]];
/** Las rondas antes de la final: con 6 o menos, todos contra todos. Copia corta de roundsFor y proposal (pruebas/reglas/reglas-torneo.mjs). */
const rondasDe = (n) => (n <= 6 ? (n % 2 ? n : n - 1) : n <= 16 ? 3 : n <= 32 ? 4 : 5);
function Crear(main, inicio) {
  const s = { cuando: 'dias', gente: 19, clase: 0, dias: [1, 3], porDia: 2, hora: 2, min: 7, corto: false, ayudas: true, amigos: false, ...inicio };
  const root = h('section.view--full.cla-crear.cr.ta-crear', { style: COLORES });
  const elige = (cls, on, pick, ...dentro) => h(`button.${cls}`, { type: 'button', class: { 'es-on': on }, aria: { pressed: String(on) }, 'on:click': () => { pick(); pinta(); } }, dentro);
  const caja = (titulo, ico, ...c) => h('section.cla-panel', h('h2', icon(ico, { size: 26 }), titulo), c);
  const ops = (cls, list) => h('div.ta-ops', { class: cls }, list);
  /** Los días de clase que vienen: desde el jueves 14 de enero. */
  function plan() {
    const n = s.corto && s.gente > 4 ? 3 : rondasDe(s.gente), vuelta = 2 * s.min + 2;
    if (s.cuando === 'hoy') {
      const caben = s.amigos ? n : Math.max(0, Math.min(n, Math.floor((HORAS[s.hora][1] - 6) / vuelta) - 1));
      return { n: caben, corto: caben < 3, justa: caben < n && s.gente > 6, filas: [[`${caben} rondas`, `Unos ${vuelta} minutos cada una`], ['La Gran Final', 'Quienes más puntos tengan']], largo: s.amigos && n > 3 && (caben + 1) * vuelta + 6 > 60, total: [`Unos ${(caben + 1) * vuelta + 6} min`, s.amigos ? 'Todo seguido' : `Acaba antes de las ${HORAS[s.hora][0]}`] };
    }
    const dias = [], cual = () => `${DIA[w]} ${d}${m ? ` de ${MESES[m]}` : ''}`; let d = 14, w = 3, m = 0, quedan = n, r = 1, fin = '';
    while (dias.length < 12 && s.dias.length) { if (s.dias.includes(w)) { if (!quedan) { fin = cual(); dias.push(['La Gran Final', fin]); break; } const k = Math.min(s.porDia, quedan); dias.push([k > 1 ? `Rondas ${r} y ${r + 1}` : `Ronda ${r}`, cual()]); r += k; quedan -= k; } w += 1; d += 1; if (w > 4) { w = 0; d += 2; } if (d > LARGO[m]) { d -= LARGO[m]; m += 1; } }
    const dia = s.porDia * vuelta + 3;
    return { n, corto: !dias.length, pesado: dia > 45 ? dia : 0, filas: dias, total: [`${dias.length} días de clase`, `Unos ${dia} minutos cada día`] };
  }
  function pinta() {
    const p = plan(), hoy = s.cuando === 'hoy', todos = s.gente <= 6;
    const cuando = [['dias', 'calendario', 'Por jornadas', s.amigos ? 'Un poco cada día que quedéis' : 'Un poco cada día de clase'], ['hoy', 'rayo', 'Hoy', s.amigos ? 'Todo seguido, hasta la final' : 'Seguido, hasta la hora que digas']];
    mount(root, h('header.cla-cab', Volver('Ajedrez'), h('h1.cr-rotulo', { aria: { label: 'Crear un torneo de ajedrez' } }, rotuloAjedrezEl({ title: false })), h('b.ta-crear__t', s.amigos ? 'Torneo con amigos' : 'Torneo de clase')),
      h('div.ta-crear__dos', h('div.ta-crear__form',
        h('div.cr-modos', cuando.map(([id, ico, name, sub]) => elige('cla-version', s.cuando === id, () => { s.cuando = id; s.min = id === 'hoy' ? 5 : 7; }, h('span.ta-cuando', icon(ico, { size: null })), h('span.cla-version__t', h('b', name), h('small', sub)), h('i', glyph('check'))))),
        h('div.ta-crear__cajas',
          s.amigos ? caja('Cuántos sois', 'amigos', h('div.ta-cuantos', Stepper({ min: 4, max: 16, value: s.gente, label: 'Cuántos sois', onChange: (n) => { s.gente = n; pinta(); } }), h('p', todos && !s.corto ? 'Jugáis todos contra todos.' : 'Cada ronda, con alguien que va parecido.')))
            : caja('Quién juega', 'clase', ops('son-3', [['3.º B', 19], ['4.º A', 22], ['Con código', 24]].map(([t, n], i) => elige('cla-op', s.clase === i, () => { s.clase = i; s.gente = n; }, h('b', t), h('small', i === 2 ? 'Quien lo tenga' : `${n} alumnos`))))),
          hoy ? (s.amigos ? caja('Quién entra', 'llave', h('p.ta-crear__p', 'Te damos un código. Pásaselo a tus amigos y ¡a jugar!')) : caja('Acabamos a las', 'reloj', ops('son-4', HORAS.map(([t], i) => elige('cla-op', s.hora === i, () => { s.hora = i; }, h('b', t))))))
            : caja('Qué días', 'calendario', h('div.ta-dias', LETRAS.map((l, i) => elige('cla-op', s.dias.includes(i), () => { s.dias = s.dias.includes(i) ? s.dias.filter((x) => x !== i) : [...s.dias, i]; }, h('b', { aria: { label: DIA[i] } }, l)))), h('div.ta-pordia', [2, 1].map((n) => elige('cla-op', s.porDia === n, () => { s.porDia = n; }, h('b', n === 1 ? '1 ronda al día' : '2 rondas al día'))))),
          caja('Minutos por persona', 'cronometro', ops('son-3', [5, 7, 10].map((n) => elige('cla-op', s.min === n, () => { s.min = n; }, h('b', String(n)), h('small', n === 7 ? 'normal' : n === 5 ? 'rápida' : 'tranquila'))))),
          caja('Cómo se juega', 'ojo', ops('son-2', [[true, 'Con ayudas', 'Se ven las jugadas'], [false, 'Sin ayudas', 'Solo el tablero']].map(([v, t, sub]) => elige('cla-op.ta-op-ayuda', s.ayudas === v, () => { s.ayudas = v; }, trozo(3, 2, v ? { '1,1': '!wN', '0,0': '.', '2,0': 'xbP' } : { '1,1': 'wN', '2,0': 'bP' }), h('span', h('b', t), h('small', sub)))))))),
      h('aside.ta-asi', h('span.ta-asi__copa', copaAjedrez()), h('h2', 'Así será'),
        p.corto ? [h('p.ta-asi__mal', hoy ? 'Entero no cabe. Pero podéis empezar hoy.' : 'Elige al menos un día.'), hoy ? [h('ol', h('li', h('b', 'Hoy'), h('span', '2 rondas, unos 27 min')), h('li', h('b', 'El martes'), h('span', 'otras 2 rondas')), h('li.es-final', h('b', 'La Gran Final'), h('span', 'el jueves 21'))), Button({ label: 'Empezar hoy y seguir', icon: 'calendario', onClick: () => { s.cuando = 'dias'; s.min = 5; s.porDia = 2; pinta(); } })] : null] : [h('ol', { class: { 'son-muchos': p.filas.length > 5 } }, p.filas.map(([a, b], i) => h('li', { class: { 'es-final': i === p.filas.length - 1 } }, h('b', a), h('span', b)))), h('p.ta-asi__total', h('b', p.total[0]), h('span', p.total[1]))],
        p.justa && !p.corto ? h('p.ta-asi__mal', 'Con una ronda más es más justo.') : null,
        p.pesado && !p.corto ? h('p.ta-asi__mal', 'Puede no caber en una clase.') : null,
        p.largo ? [h('p.ta-asi__mal', 'Es más de una hora seguida.'), Button({ label: 'Más corto: 3 rondas', icon: 'rayo', onClick: () => { s.corto = true; pinta(); } })] : null,
        h('ul', p.largo ? null : h('li', glyph('check'), 'Nadie queda fuera: jugáis todas las rondas'), h('li', glyph('check'), hoy ? 'Una sola Copa, para quien gana' : 'Si alguien falta un día, sigue el siguiente')))),
      h('footer.cla-pie', h('p', icon('info', { size: 22 }), s.amigos ? 'Podéis empezar con 4.' : hoy ? 'Se puede cambiar hasta que empecéis.' : 'Los días se pueden cambiar cuando quieras.'), h('div.cla-pie__b', Button({ label: '¡Crear torneo!', icon: 'corona', size: 'xl', shine: true, disabled: p.corto, onClick: nada }))));
  }
  pinta(); mount(main, root);
}
export const CrearJornadas = (main) => Crear(main, {});
export const CrearHoy = (main) => Crear(main, { cuando: 'hoy', min: 5, hora: 3 });
export const CrearAmigos = (main) => Crear(main, { cuando: 'hoy', min: 5, amigos: true, gente: 6 });

/* ───── los mandos ───── */
function Tarjeta(m) {
  const lado = (p, c) => h('span.ta-mm__p', { class: { 'es-turno': !m.end && m.pos.turn === c } }, rey(c), Nombre(p), m.res !== null && m.end ? (m.gana === p ? h('i', '+1') : null) : reloj(m.reloj[c], { on: m.pos.turn === c }));
  return h('button.ta-mm', { type: 'button', class: { 'es-fin': m.end, 'es-ojo': m.mesa === 7 }, aria: { label: `Tablero ${m.mesa}: ${m.blancas.name} y ${m.negras.name}` }, 'on:click': nada },
    h('span.ta-mm__n', h('b', `Tablero ${m.mesa}`), m.end ? h('em', 'Mate') : m.mesa === 7 ? h('em.es-ojo', '3 min sin mover') : null), mini({ ...m, label: '' }), h('span.ta-mm__x', lado(m.negras, 'b'), lado(m.blancas, 'w')));
}
function pantalla(main) {
  const lista = mesas();
  return pon(main, h('section.ta-mandos', { style: COLORES },
    h('header.ta-mandos__cab', Volver('Salir'), h('div', h('h1', 'Torneo de 3.º B'), h('p', h('b', 'Ronda 3 de 4'), ' · Quedan 6 min')), h('div.ta-mandos__b', Button({ label: 'Pausar', icon: 'pausa', variant: 'secondary', onClick: nada }), Button({ label: 'Abrir la pizarra', icon: 'clase', variant: 'info', onClick: nada }), Button({ label: 'Acabar por hoy', icon: 'calendario', onClick: nada }), Button({ label: 'Más', icon: 'menu', variant: 'secondary', onClick: nada }))),
    h('div.ta-mandos__m', lista.map(Tarjeta), h('div.ta-mm.es-libra', h('span.ta-mm__c', Cara(quien(1))), Nombre(quien(1)), h('span', 'Descansa esta ronda'), h('i', '+1 punto'))),
    h('footer.ta-mandos__pie', icon('info', { size: 24 }), h('p', h('b', 'No tienes que hacer nada'), ': la ronda siguiente empieza sola. Si hace falta, toca una partida para parar su reloj o poner el resultado.'))));
}
export function Mandos(main) { pantalla(main); }

/** Suena el timbre: un botón, todas las partidas a la vez. */
export function Acabar(main) {
  pantalla(main);
  let elegido = 0;
  const caja = h('div.ta-acabar__o'), op = (i, ico, titulo, sub) => h('button.cla-version', { type: 'button', class: { 'es-on': elegido === i }, aria: { pressed: String(elegido === i) }, 'on:click': () => { elegido = i; pinta(); } }, h('span.ta-cuando', icon(ico, { size: null })), h('span.cla-version__t', h('b', titulo), h('small', sub)), h('i', glyph('check')));
  const pinta = () => mount(caja, op(0, 'candado', 'Guardar las 7 partidas', 'Siguen el jueves, lo primero. Con 3 minutos como mucho en cada reloj.'), op(1, 'escudo', 'Que sean tablas', 'Medio punto para cada persona, y no queda nada a medias.'));
  pinta();
  openModal({ title: '¿Acabamos por hoy?', size: 'lg', class: 'ta-acabar', content: h('div', { style: COLORES }, h('p', 'Quedan 7 partidas sin terminar. Los puntos de hoy ya están guardados.'), caja), actions: [Button({ label: 'Seguir jugando', variant: 'ghost', onClick: nada }), Button({ label: 'Acabar por hoy', icon: 'check', size: 'lg', onClick: nada })] });
}

/** Una mesa: qué se puede hacer con ella. */
export const Seguro = (main) => Resultado(main, null, 'pregunta');
export function Resultado(main, _q, estado = 'elige') {
  pantalla(main);
  const m = mesas()[6], caja = h('div.ta-una__t'), poner = h('section'), lado = (p, c) => h('div.ta-una__p', { class: { 'es-turno': m.pos.turn === c } }, h('span.ta-mira__c', Cara(p), rey(c)), Nombre(p), reloj(m.reloj[c], { on: m.pos.turn === c }));
  let quienGana = m.negras;
  /** Elegir, preguntar y deshacer, en el mismo sitio. */
  const pinta = () => mount(poner, estado === 'elige' ? [h('h3', 'O poner el resultado'), h('div.ta-una__r', gana(m.blancas, 'w'), h('button.ta-res.es-tablas', { type: 'button', 'on:click': () => { quienGana = null; estado = 'pregunta'; pinta(); } }, h('span', h('b', 'Tablas'), h('small', 'Medio punto'))), gana(m.negras, 'b')), h('p', 'Lo puedes cambiar hasta la ronda siguiente.')]
    : estado === 'pregunta' ? [h('h3', quienGana ? `¿Gana ${quienGana.name}?` : '¿Tablas?'), h('p', 'La partida se acaba aquí.'), h('div.ta-una__s', Button({ label: 'Volver', variant: 'secondary', onClick: () => { estado = 'elige'; pinta(); } }), Button({ label: quienGana ? `Sí, gana ${quienGana.name}` : 'Sí, tablas', icon: 'check', onClick: () => { estado = 'hecho'; pinta(); } }))]
      : [h('h3', quienGana ? `Gana ${quienGana.name}` : 'Tablas'), h('div.ta-una__s', Button({ label: 'Deshacer (8)', icon: 'recargar', variant: 'secondary', onClick: () => { estado = 'elige'; pinta(); } }))]);
  const gana = (p, c) => h('button.ta-res', { type: 'button', class: `es-${c}`, 'on:click': () => { quienGana = p; estado = 'pregunta'; pinta(); } }, rey(c), h('span', h('small', 'Gana'), Nombre(p)));
  pinta();
  openModal({ title: 'Tablero 7', size: 'xl', class: 'ta-una', content: h('div.ta-una__in', { style: COLORES }, h('div.ta-una__iz', lado(m.negras, 'b'), caja, lado(m.blancas, 'w')),
    h('div.ta-una__de', h('section', h('h3', 'Que sigan'), h('div.ta-una__b', Button({ label: 'Parar su reloj', icon: 'pausa', variant: 'info', onClick: nada }), Button({ label: '2 minutos más', icon: 'reloj', variant: 'info', onClick: nada }), Button({ label: 'Dejarla para otro día', icon: 'calendario', variant: 'secondary', onClick: nada })), h('p', 'Con 2 minutos más, la ronda puede durar 4 más.')),
      poner)) });
  mountBoard(caja, { readOnly: true }).set({ pos: m.pos, last: m.last, turn: m.pos.turn });
  encogeNombre(document.getElementById('overlay-root'), '[data-fit]', { min: 0.6, minPx: 14 });
}

/** La sala de espera: quién ha llegado, quién falta y un botón. */
export function EsperaProfe(main) {
  const faltan = [quien(15), quien(16)], estan = gente.filter((p) => !faltan.includes(p));
  pon(main, h('section.ta-mandos.ta-llegan', { style: COLORES }, h('header.ta-mandos__cab', Volver('Salir'), h('div', h('h1', 'Torneo de 3.º B'), h('p', h('b', 'Hoy: rondas 3 y 4'), ' · martes 19, unos 35 minutos')), h('div.ta-mandos__b', Button({ label: 'Abrir la pizarra', icon: 'clase', variant: 'info', onClick: nada }))),
    h('div.ta-llegan__m', h('section.cla-panel', h('h2', h('b', '17'), ' ya están'), h('ul.ta-llegan__l', estan.map((p) => h('li', Cara(p), Nombre(p))))),
      h('aside', h('section.cla-panel', h('h2', h('b', '2'), ' no han entrado'), h('ul.ta-llegan__f', faltan.map((p) => h('li', Cara(p), Nombre(p)))), h('p', 'No hace falta esperar: si llegan en los 3 primeros minutos, juegan ya.')),
        h('section.cla-panel', h('h2', 'Primero'), h('div.ta-llegan__a', h('span.ta-duo', Cara(quien(7)), Cara(quien(10))), h('p', 'Saeta y Trébol acaban la partida del jueves. ', h('b', '6 minutos como mucho.')))))),
    h('footer.ta-llegan__pie', Button({ label: '¡Empezar con 17!', icon: 'jugar', size: 'xl', shine: true, onClick: nada }))));
}

/** Falta quien iba a jugar la final. */
export function Falta(main) {
  const q = quien(18), t = quien(10), m4 = quien(4);
  let elegido = 0;
  const caja = h('div.ta-falta__o'), op = (i, arte, titulo, sub) => h('button.cla-version', { type: 'button', class: { 'es-on': elegido === i }, aria: { pressed: String(elegido === i) }, 'on:click': () => { elegido = i; pinta(); } }, h('span.ta-falta__a', arte), h('span.cla-version__t', h('b', titulo), h('small', sub)), h('i', glyph('check')));
  const pinta = () => mount(caja, op(0, icon('calendario', { size: null }), 'Esperar a Quasar', 'La final, el martes 26. Hoy todos juegan su última partida, también Marea.'), op(1, Cara(t), 'Que juegue Trébol', `Es quien va después, con ${cuantos(puntos(10))}. La final, hoy.`));
  pinta();
  pon(main, h('section.ta-falta', { style: COLORES }, h('header.ta-mandos__cab', Volver('Salir'), h('div', h('h1', 'Torneo de 3.º B'), h('p', h('b', 'La Gran Final'), ' · Jueves 21'))),
    h('div.ta-falta__c', h('div.ta-falta__v', h('span', Cara(m4), Nombre(m4), h('small', 'Está en clase')), h('span.ta-falta__copa', copaAjedrez()), h('span.es-no', Cara(q), Nombre(q), h('small', 'Hoy no ha entrado'))), h('h2', 'Quasar no está. ¿Qué hacemos con la final?'), caja, h('div.ta-falta__b', h('p', 'Si Quasar llega mientras tanto, juega su final.'), Button({ label: 'Así está bien', icon: 'check', size: 'lg', onClick: nada })))));
}
