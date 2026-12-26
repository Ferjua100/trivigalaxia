// TriviGalaxia — la nota del profe y el botón de escucharla (docs/DEBERES.md §15.3 y §15.8). La usan las pantallas del alumno, y las del
// docente para enseñar «así lo verán».
//
//   import { Nota, Escuchar } from '/js/ui/nota.js';
//   Nota('Repasa la tabla del 7.', { dice: 'Tu profe os dice:' })      // papel con su cara, el texto y «Escuchar»
//   Escuchar('Repasa la tabla del 7.', { label: 'Escuchar la nota' })  // el botón suelto; null si el navegador no puede hablar
//
// Escuchar suena SIEMPRE que se toca, aunque «leer en voz alta» esté apagado en Ajustes: aquí lo pide quien lo toca. Estilos, en css/nota.css:
// se cargan solos la primera vez.

import { h, useCss } from '../core/dom.js';
import { tts } from '../core/tts.js';
import { avatarEl, icon } from '../art/index.js';
import { IconButton } from './button.js';

/**
 * @param {string|(() => string)} texto lo que se lee; con una función, lo que haya en ese momento
 * @param {{ label?: string, class?: any }} [o] label: qué se oye, para el lector de pantalla
 * @returns {HTMLElement|null}
 */
export function Escuchar(texto, o = {}) {
  if (!tts.supported) return null;
  useCss('/css/nota.css');
  return IconButton({ icon: icon('altavoz-voz', { size: null }), label: o.label ?? 'Escuchar', round: true, class: ['dbr-oir', o.class], sound: false, onClick: () => { tts.speak(typeof texto === 'function' ? texto() : texto, { force: true }); } });
}

/**
 * @param {string} texto lo que ha escrito el profe (va siempre como texto, nunca como HTML)
 * @param {{ dice?: string, sello?: Node|string|null, escuchar?: boolean, class?: any }} [o] dice: la primera línea · sello: un dibujo a la derecha
 */
export function Nota(texto, { dice = 'Tu profe os dice:', sello = null, escuchar = true, class: cls } = {}) {
  useCss('/css/nota.css');
  return h('div.dbr-nota', { class: cls },
    h('span.dbr-nota__cara', { aria: { hidden: 'true' } }, avatarEl('buho', { size: null })),
    h('div.dbr-nota__texto', h('b', dice), h('p', texto)),
    sello ? h('span.dbr-nota__sello', { aria: { hidden: 'true' } }, sello) : null,
    escuchar ? Escuchar(texto, { label: 'Escuchar lo que dice tu profe' }) : null);
}
