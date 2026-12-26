// Clásicos · AJEDREZ · APRENDER · #/ajedrez/aprender (docs/AJEDREZ.md §13): las 12 lecciones y los retos. Todo abierto desde el principio; «Te toca» señala la que sigue.
import { h, mount } from '/js/core/dom.js';
import { Button, iconNode } from '/js/ui/index.js';
import { guideEl } from '/js/art/index.js';
import { onControl } from '/js/core/control.js';
import { piezaEl, rotuloAjedrezEl } from '/js/art/clasicos/ajedrez.js';
import { keepSending, pendingIds } from './escuela.js';
import { failed } from './leccion.js';
import { ChessBack, chessContent, chessCss, chessMe, chessOn, resting, trozo } from './portal.js';
import { PUZZLES } from './retos.js';
import { volver } from '../clasicos/volver.js';

/** Las que no son de una pieza llevan su trocito de tablero. */
const DRAWN = { comer: { '0,1': 'wR', '1,1': 'xbP' }, jaque: { '0,1': 'wR', '1,1': 'bK' }, mate: { '0,0': 'wR', '1,0': 'bK', '1,1': 'bP' }, enroque: { '0,1': 'wR', '1,1': 'wK' }, 'al-paso': { '0,1': 'wP', '1,1': 'xbP' }, coronar: { '0,0': 'wQ', '0,1': 'wP' } };
const PRACTICE = { mate: { '0,0': 'wR', '1,0': 'bK', '0,1': 'wK' }, cometela: { '0,1': '!wQ', '1,0': 'xbN' } };
const lower = (t) => t[0].toLowerCase() + t.slice(1);
/** «con el peón», «con la dama»; las que no son de una pieza: «Ahora toca: comer.» */
export function cheer(lessons, known) {
  const next = lessons.find((x) => !known.has(x.id)), n = lessons.filter((x) => known.has(x.id)).length, pieces = lessons.filter((x) => x.group === 'piezas'), moved = pieces.filter((x) => known.has(x.id)).length;
  if (!next) return '¡Ya sabes jugar! Ahora, a practicar con quien quieras.';
  if (!n) return `¡Hola! Empezamos por ${lower(next.title)}.`;
  if (next.group === 'piezas' && moved) return `¡Ya sabes mover ${moved === 1 ? 'una pieza' : `${moved} piezas`}! Vamos con ${lower(next.title)}.`;
  return moved === pieces.length && n === moved ? `¡Ya sabes mover todas! Ahora toca: ${lower(next.title)}.` : `¡Vas muy bien! Ahora toca: ${lower(next.title)}.`;
}

export default async function view(ctx) {
  await chessCss();
  if (!chessOn()) return resting(ctx);
  const body = h('div.ap__cuerpo'), back = () => { volver(ctx, '/ajedrez'); };
  const el = h('section.view--full.ap', h('header.cla-cab', ChessBack(ctx, '/ajedrez', { label: 'Volver al ajedrez', text: 'Ajedrez' }), h('h1.cr-rotulo', { aria: { label: 'Aprender ajedrez' } }, rotuloAjedrezEl({ title: false })), h('b.ap-t', { aria: { hidden: 'true' } }, 'Aprender')), body);

  function paint({ groups, lessons, mate, cometela }, learned, broken) {
    const known = new Set([...learned, ...pendingIds(ctx)]), next = lessons.find((x) => !known.has(x.id)), n = lessons.filter((x) => known.has(x.id)).length;
    const go = next ? Button({ label: `${n ? 'Seguir' : 'Empezar'}: ${lower(next.title)}`, icon: 'jugar', size: 'lg', shine: true, dataset: { act: 'seguir' }, attrs: { 'data-autofocus': '' }, onClick: () => ctx.navigate('/ajedrez/leccion/:id', { params: { id: next.id } }) })
      : Button({ label: 'Mi diploma', icon: 'trofeo', size: 'lg', shine: true, dataset: { act: 'diploma' }, attrs: { 'data-autofocus': '' }, onClick: () => ctx.navigate('/ajedrez/diploma') });
    const lesson = (x) => {
      const done = known.has(x.id), now = x === next;
      return h('li', h('a.ap-l', { href: `#/ajedrez/leccion/${x.id}`, class: { 'es-hecha': done, 'es-ahora': now }, dataset: { leccion: x.id }, 'on:click': () => ctx.sfx.play('click') },
        h('span.ap-l__d', { aria: { hidden: 'true' } }, DRAWN[x.id] ? trozo(2, 2, DRAWN[x.id]) : h('span.ap-una', piezaEl(`w${x.piece}`, { title: false }))), h('b', x.title), done ? h('i', { role: 'img', aria: { label: 'Hecha' } }, iconNode('check')) : now ? h('em', 'Te toca') : null));
    };
    const practice = (kind, list) => { const k = list.filter((x) => known.has(x.id)).length; return h('a.ap-reto', { href: `#/ajedrez/retos/${kind}`, dataset: { retos: kind }, 'on:click': () => ctx.sfx.play('click') }, trozo(2, 2, PRACTICE[kind]), h('span', h('b', PUZZLES[kind].name), h('small', k === list.length ? `¡Los ${k}, hechos!` : `${k} de ${list.length}`)), iconNode('next')); };
    mount(body, h('section.cla-panel.ap-guia', h('span.ap-guia__g', { aria: { hidden: 'true' } }, guideEl({ size: null, mood: 'cheer', animated: true })),
      h('div', h('p.cla-dice', cheer(lessons, known)), h('div.ap-barra', { aria: { hidden: 'true' } }, h('i', { style: { width: `${(n / lessons.length) * 100}%` } })), h('small', `${n} de ${lessons.length} lecciones`)), go),
    broken ? h('p.cla-fino', { role: 'status' }, 'No se ha podido mirar cuáles tienes hechas. Puedes hacerlas igual.') : null,
    h('div.ap-lecciones', groups.map((g) => h('section', h('h2', g.title), h('ul', lessons.filter((x) => x.group === g.id).map(lesson))))),
    h('section.ap-retos', h('h2', 'Y a practicar'), h('div', practice('mate', mate), practice('cometela', cometela))));
  }
  async function load() {
    mount(body, h('p.cla-cargando', { role: 'status' }, 'Un momento…'));
    try {
      let broken = false;
      const [book, mine] = await Promise.all([chessContent(ctx), chessMe(ctx).catch((e) => { if (e?.name === 'AbortError') throw e; broken = true; return { learned: [] }; })]);
      paint(book, mine.learned, broken);
    } catch (e) { if (e?.name !== 'AbortError') mount(body, failed(back, load, 'No se han podido cargar las lecciones')); }
  }
  load();
  keepSending(ctx, load)();
  onControl(ctx, () => { if (!chessOn()) mount(el, resting(ctx)); });
  ctx.keys({ Escape: () => { ctx.sfx.play('back'); back(); } });
  return el;
}
