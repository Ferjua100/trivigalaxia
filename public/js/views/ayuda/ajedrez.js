// Ayuda · el ajedrez, dentro del capítulo de «Clásicos» (docs/AJEDREZ.md §3, §7 y §13): lo justo para empezar. Quien no sepa, tiene las lecciones. Lo carga views/ayuda.js.
import { h, useCss } from '/js/core/dom.js';
import { piezaEl } from '/js/art/clasicos/ajedrez.js';

/** @param {object} k  las piezas de la Ayuda: { p, b, titulo, pasos, puntos, tarjetas, tarjeta, aviso }   @param {{ link, learn }} o  sus dos botones, o null */
export function chessChapter({ p, b, titulo, pasos, puntos, tarjetas, tarjeta, aviso }, { link, learn }) {
  void useCss('/js/art/clasicos/ajedrez.css');
  const piece = (code) => h('span', { style: { display: 'block', width: '3.2rem', borderRadius: '.7rem', background: '#B87A42' } }, piezaEl(code, { title: false }));
  return [
    titulo('El ajedrez'),
    p('El de siempre, para dos. ', b('Atrapa al rey y ganas'), '. ¿No sabes jugar? Hay 12 lecciones de un minuto que te enseñan, y no hace falta nadie más.'),
    pasos(
      [b('Toca tu pieza'), ' y mira a dónde puede ir. Luego toca la casilla. También puedes arrastrarla, o usar las flechas y ', b('Intro'), '.'],
      [b('¿Tu rey está en jaque?'), ' Hay que protegerlo: se quita de ahí, se pone algo delante o se come a quien ataca.'],
      [b('¿No tiene escapatoria?'), ' Es jaque mate, y se acaba la partida.']),
    titulo('Cómo se mueven'),
    tarjetas(
      tarjeta(piece('wP'), 'Peón', 'Una casilla adelante; la primera vez, una o dos. Come de lado, en diagonal.'),
      tarjeta(piece('wR'), 'Torre', 'Recto, todo lo que quiera.'),
      tarjeta(piece('wB'), 'Alfil', 'En diagonal, todo lo que quiera.'),
      tarjeta(piece('wN'), 'Caballo', 'En forma de L. Es la única que salta por encima.'),
      tarjeta(piece('wQ'), 'Dama', 'Recto o en diagonal, todo lo que quiera. Es la más fuerte.'),
      tarjeta(piece('wK'), 'Rey', 'Una casilla, a cualquier lado. No puede ponerse donde le ataquen.')),
    titulo('Cómo se juega aquí'),
    puntos(
      [b('Crear partida'), ': sale un código. Pásaselo a alguien o invita a un amigo.'],
      [b('Buscar rival'), ': busca a alguien que también quiera jugar ahora. Mientras, tienes retos.'],
      [b('Con ayudas'), ' ves a dónde puede ir cada pieza y te avisa del jaque. ', b('Como en un torneo'), ', no.'],
      [b('Tablas'), ' es acabar en empate. Puedes ofrecerlas en ', b('«Acabar antes»'), '; la otra persona tiene que decir que sí.'],
      [b('¿Se acaba el recreo?'), ' En «Acabar antes» podéis dejarla para otro día. Se sigue desde ', b('Partidas'), '.'],
      ['En ', b('Partidas'), ' puedes volver a ver las tuyas, jugada a jugada.']),
    aviso('info', b('Con mala conexión, mejor sin reloj. '), 'Si se va internet, tu sitio se guarda un rato, pero tu reloj sigue en marcha.'),
    learn || link ? h('div.ayuda-actions', learn, link) : null,
  ];
}
