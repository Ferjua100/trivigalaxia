// Clásicos · AJEDREZ · EL DIPLOMA · #/ajedrez/diploma (docs/AJEDREZ.md §9.3): al tener las 12 lecciones, para imprimir. Es una página: no se guarda nada.
import { h, mount } from '/js/core/dom.js';
import { Button, toast } from '/js/ui/index.js';
import { guideEl, logoEl } from '/js/art/index.js';
import { onControl } from '/js/core/control.js';
import { printerIcon } from '/js/views/registro/codigo.js';
import { coronaEl, piezaEl, rotuloAjedrezEl } from '/js/art/clasicos/ajedrez.js';
import { failed } from './leccion.js';
import { ChessBack, chessContent, chessCss, chessMe, chessOn, resting } from './portal.js';
import { volver } from '../clasicos/volver.js';

const HOME = '/ajedrez/aprender';
export default async function view(ctx) {
  await chessCss();
  if (!chessOn()) return resting(ctx);
  const body = h('div.di__cuerpo'), foot = h('footer.cla-pie', { hidden: true }), back = () => { volver(ctx, HOME); };
  const el = h('section.view--full.di', h('header.cla-cab', ChessBack(ctx, HOME, { label: 'Volver a aprender', text: 'Aprender' }), h('b.ap-t', 'Diploma')), body, foot);
  const king = (p) => h('span', { aria: { hidden: 'true' } }, piezaEl(p, { title: false }));
  function paint(lessons, learned) {
    const left = lessons.filter((x) => !learned.includes(x.id));
    if (left.length) {
      foot.hidden = true;
      mount(body, h('div.cla-aviso', guideEl({ size: 150, mood: 'cheer', animated: true }), h('h1', left.length === 1 ? '¡Te falta una lección!' : `Te faltan ${left.length} lecciones`), h('p', 'Cuando tengas las 12, aquí saldrá tu diploma para imprimirlo.'),
        h('div.cla-aviso__b', Button({ label: 'Seguir aprendiendo', icon: 'jugar', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: back }))));
      return;
    }
    mount(body, h('article.di-hoja', h('div.di-marco', h('span.di-corona', { aria: { hidden: 'true' } }, coronaEl()), h('p.di-que', 'Diploma de'), h('h1', { aria: { label: 'Diploma de ajedrez' } }, rotuloAjedrezEl({ title: false }), h('span.di-letras', { aria: { hidden: 'true' } }, 'Ajedrez')), h('p', 'para'), h('p.di-quien', ctx.session.me?.username ?? ''),
      h('p.di-por', 'por aprender las 12 lecciones: cómo se mueve cada pieza, el jaque, el jaque mate y las jugadas especiales.'), h('div.di-piezas', ['wR', 'wN', 'wB', 'wQ', 'wK', 'wP'].map(king)),
      h('div.di-pie', h('p', new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })), h('span', { aria: { hidden: 'true' } }, logoEl({ size: null }))))));
    mount(foot, h('p', 'Se puede imprimir en una hoja.'), Button({ label: 'Imprimir', icon: printerIcon(), size: 'lg', dataset: { act: 'imprimir' }, onClick: () => { try { window.print(); } catch { toast.info('Este navegador no puede imprimir desde aquí.', { id: 'diploma' }); } } }));
    foot.hidden = false;
  }
  async function load() {
    mount(body, h('p.cla-cargando', { role: 'status' }, 'Un momento…'));
    try { const [book, mine] = await Promise.all([chessContent(ctx), chessMe(ctx)]); paint(book.lessons, mine.learned); } catch (e) { if (e?.name !== 'AbortError') { foot.hidden = true; mount(body, failed(back, load, 'No se ha podido cargar el diploma')); } }
  }
  load();
  onControl(ctx, () => { if (!chessOn()) mount(el, resting(ctx)); });
  ctx.keys({ Escape: () => { ctx.sfx.play('back'); back(); } });
  return el;
}
