// TriviGalaxia — las ayudas de los crucigramas (docs/CRUCIGRAMAS.md §6.12) allí donde se enseña un premio: misiones, logros, cofres.
//
//   helpName('letter')             'Linterna'
//   HelpArt('letter', { size })    su dibujo. Se pide al usarlo: quien solo juega al Trivial no lo descarga
//   helpEntries(rewards.helps)     [['letter', 2]]: solo las que hay
import { h } from '../core/dom.js';
import { guideName } from '../art/guias/index.js';
import { HELPS } from '/shared/crosswords.js';

export const helpName = (kind) => HELPS[kind]?.name ?? 'Ayuda';
export const helpEntries = (helps) => Object.entries(helps ?? {}).filter(([kind, n]) => HELPS[kind] && n > 0);
const DESC = {
  letter: 'Destapa la casilla que elijas.', column: 'Destapa una letra de la palabra secreta.',
  sweep: 'Quita del teclado letras que no están.',
};
export const helpDesc = (kind) => (kind === 'word' ? `${guideName()} te dice una palabra entera.` : DESC[kind] ?? '');

/** o: { size = 72 (px o medida CSS), title (sin él es decorativo) } */
export function HelpArt(kind, { size = 72, title } = {}) {
  const box = h('span', { style: { display: 'inline-grid', width: typeof size === 'number' ? `${size}px` : size, aspectRatio: '1' } });
  import('/js/art/crucigramas/iconos.js').then((m) => box.append(m.helpIconEl(kind, { size: '100%', title }))).catch(() => {});
  return box;
}
