// TriviGalaxia — MIS CLASES · DOCENTE · #/mis-clases/:id/crucigrama: un crucigrama con sus palabras para hacerlo juntos en la pizarra, sin mandar nada
// (docs/DEBERES.md §4.4 y §13.7). Se escribe con las mismas piezas que la parada de los deberes (./mandar/palabras.js).
//
// Se guarda solo en «Tus crucigramas» en cuanto sale montado. Lo que está a medias espera aquí mientras no se cierre la pestaña.

import { h, useCss } from '/js/core/dom.js';
import { Button, ScreenHeader } from '/js/ui/index.js';
import { actionFailed, classExit } from './profe-comun.js';
import { WordsEditor } from './mandar/palabras.js';

const KEEP_MS = 900;
let halfway = null;                                   // { uid, task }: lo que se dejó a medio escribir

export async function ClassCrosswordView(ctx) {
  await Promise.all(['/js/art/crucigramas/mapas.css', '/js/art/crucigramas/tablero.css'].map((href) => useCss(href)));
  const id = Number(ctx.params.id), uid = ctx.session.me?.id, classUrl = `/mis-clases/${id}`, exit = classExit(ctx, classUrl);
  let timer = 0, saving = null, saved = null;         // saved: lo último guardado, para no repetirlo

  const open = Button({ label: 'Abrir en la pizarra', sub: '\u00a0', icon: 'clase', size: 'lg', block: true, disabled: true, dataset: { act: 'a-la-pizarra' }, onClick: toBoard });
  const editor = WordsEditor(ctx, { value: halfway?.uid === uid ? halfway.task : null, onState: paint, onEdit: () => { halfway = editor.blank ? null : { uid, task: editor.task() }; } });
  function paint() {
    open.setDisabled(!editor.ready);
    open.querySelector('.btn__sub').textContent = editor.says ?? (editor.ready ? `${editor.task().words.length} palabras` : 'Montándolo…');
    clearTimeout(timer);
    if (editor.ready && editor.dirty) timer = setTimeout(() => { keep().catch(() => {}); }, KEEP_MS);
  }
  /** Una vez por cambio, y de uno en uno. @returns {Promise<number>} el número con el que está guardado */
  function keep() {
    const now = JSON.stringify(editor.task());
    if (saved?.task === now) return Promise.resolve(saved.id);
    saving = (saving ?? Promise.resolve()).catch(() => {}).then(async () => { if (saved?.task !== now) saved = { task: now, id: await editor.keep() }; return saved.id; });
    return saving;
  }
  async function toBoard() {
    clearTimeout(timer); open.setLoading(true);
    try { const cid = await keep(); halfway = null; ctx.navigate(`/pizarra/crucigrama/${cid}`, { query: { clase: id } }); } catch (e) { actionFailed(ctx, e); open.setLoading(false); }
  }
  ctx.keys({ Escape: exit });
  ctx.onCleanup(() => { clearTimeout(timer); editor.destroy(); });

  const el = h('section.view--wide.mnd.es-dentro', h('div.mnd-sub.mnd-cruci',
    ScreenHeader({ title: 'Un crucigrama en la pizarra', subtitle: 'Con tus palabras. Lo hacéis juntos, sin que nadie se conecte.', back: exit, backLabel: 'Volver a la clase' }),
    h('div.mnd-cruci__cols.es-palabras', h('div.mnd-cruci__izq', editor.left), h('div.mnd-cruci__der', editor.right), h('div.mnd-cruci__fin', open))));
  editor.start(); paint();
  return { el };
}
