// TriviGalaxia — «DESCANSANDO»: lo que el profe ha apagado por ahora (docs/CONTROL.md §1).
//
//   import { RestingState, RestingLine, RestingTag } from '/js/ui/resting.js';
//   RestingState(ctx, { title: 'La Supervivencia está descansando' })   pantalla entera, con Lumi dormida y a dónde ir
//   RestingLine(ctx, ['Supervivencia', 'Repaso'])                       una línea discreta al pie de una lista de modos (o null)
//   RestingTag()                                                        etiqueta «Descansando» para un planeta en gris
//
// Un alumno lee que lo ha apagado su profe; un profe, dónde se vuelve a encender.

import { h } from '../core/dom.js';
import { safeArt } from '../core/art.js';
import { Button } from './button.js';
import { EmptyState } from './progress.js';
import { iconNode } from './glyphs.js';

export const RESTING_PACK = 'Descansando: tu profe lo ha apagado por ahora';
/** Frase para un modo entero apagado: al profe se le dice dónde se enciende. */
export const RESTING_MODE = (ctx) => (ctx.session.me?.isTeacher ? 'Está apagada para todo el juego. Puedes volver a encenderla en el Panel del profe.' : 'Tu profe la ha apagado por ahora. ¡Hay más cosas a las que jugar!');
const list = new Intl.ListFormat('es', { type: 'conjunction' });

/** o: { title, text, actions: [nodos] (sustituyen a «Ver a qué jugar») , size, class } */
export function RestingState(ctx, o = {}) {
  const teacher = !!ctx.session.me?.isTeacher;
  const lo = /^La /.test(o.title ?? '') ? 'la' : 'lo', apagado = lo === 'la' ? 'apagada' : 'apagado';
  return EmptyState({
    class: ['resting', o.class], art: safeArt('guideEl', { size: o.size ?? 170, mood: 'sleep', animated: true }) ?? 'pausa',
    title: o.title ?? 'Esto está descansando',
    text: teacher ? `Está ${apagado} para todo el juego. Puedes volver a encender${lo} en el Panel del profe.` : (o.text ?? `Tu profe ${lo} ha apagado por ahora. No has perdido nada: volverá igual que estaba.`),
    action: h('div.resting__actions',
      o.actions ?? Button({ label: 'Ver a qué jugar', icon: 'jugar', href: '#/jugar', attrs: { 'data-autofocus': '' } }),
      teacher ? Button({ label: 'Panel del profe', icon: 'ajustes', variant: 'secondary', href: '#/panel' }) : null),
  });
}

/** Una línea para que nadie busque lo que falta: «Descansando por ahora: Supervivencia y Repaso.» */
export function RestingLine(ctx, names) {
  if (!names.length) return null;
  return h('p.resting-line', { role: 'note' }, iconNode('pausa'), h('span', h('b', 'Descansando por ahora: '), `${list.format(names)}. `,
    // sin «lo» ni «la»: los nombres son de los dos géneros (el Repaso, la Escalera estelar)
    ctx.session.me?.isTeacher ? h('a', { href: '#/panel' }, 'Encender en el Panel del profe') : `${names.length > 1 ? 'Volverán' : 'Volverá'} cuando tu profe quiera.`));
}

export const RestingTag = () => h('span.resting-tag', iconNode('pausa'), h('span', 'Descansando'));
