// TriviGalaxia — diálogo «Exportar paquete»: elegir formato (JSON completo o CSV de preguntas) y descargar el archivo.
//
//   openExportDialog(ctx, pack, { note })      note: aviso opcional (p. ej. «Los cambios sin guardar no se incluyen.»)

import { h } from '/js/core/dom.js';
import { Button, openModal, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { exportPack, isAbort, errorText } from './comun.js';

export function openExportDialog(ctx, pack, { note = null } = {}) {
  let m;
  const go = (format) => async () => {
    try {
      await exportPack(ctx, pack, format);
      ctx.sfx.play('pop');
      toast.success(format === 'json' ? 'Copia completa descargada.' : 'Preguntas descargadas en CSV.', { id: 'pq-export' });
      m.close(format);
    } catch (e) { if (!isAbort(e)) toast.error(errorText(ctx, e)); }
  };
  const option = (format, title, text, art) => h('div.pq-exp__opt',
    h('span.pq-exp__art', { aria: { hidden: 'true' } }, icon(art, { size: 40 })),
    h('div.pq-exp__text', h('strong', title), h('span', text)),
    Button({ label: 'Descargar', icon: 'descargar', variant: format === 'json' ? 'primary' : 'secondary', size: 'sm', ariaLabel: `Descargar ${title}`, attrs: { 'data-pq': `exportar-${format}` }, onClick: go(format) }));
  const notes = [];
  if ((pack.questionCount ?? 0) === 0) notes.push('Este paquete aún no tiene preguntas: el archivo saldrá vacío.');
  if (note) notes.push(note);
  m = openModal({
    title: `Exportar «${pack.name}»`, size: 'md', align: 'left', class: 'pq-exp-modal',
    content: h('div.pq-exp',
      notes.map((t) => h('p.pq-exp__note', icon('info', { size: 18 }), h('span', t))),
      option('json', 'Copia completa (JSON)', 'Nombre, planeta y todas las preguntas. Sirve para volver a importarlo aquí o pasárselo a otra persona.', 'mochila'),
      option('csv', 'Solo preguntas (CSV)', 'Para abrirlo en Excel o LibreOffice Calc, corregirlo y volver a importarlo.', 'misiones')),
  });
  return m;
}
