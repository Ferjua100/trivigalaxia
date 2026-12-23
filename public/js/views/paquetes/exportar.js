// TriviGalaxia — diálogo «Exportar paquete»: elegir formato (JSON completo o CSV de preguntas) y descargar el archivo.
//
//   openExportDialog(ctx, pack, { note })      note: aviso opcional (p. ej. «Los cambios sin guardar no se incluyen.»)

import { h } from '/js/core/dom.js';
import { Button, openModal, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { exportPack, hasImage, hasPhoto, isAbort, errorText } from './comun.js';

/** Qué se pierde al salir del juego: las fotos en los dos formatos; en el CSV, también los dibujos. */
export function imageNotes(questions) {
  const withPhoto = questions.filter(hasPhoto).length, withImage = questions.filter(hasImage).length;
  const some = (n, one, many) => (n === 1 ? one : many.replace('N', String(n)));
  const json = !withImage ? null : [
    withPhoto < withImage ? 'Los dibujos del juego van dentro.' : null,
    withPhoto ? some(withPhoto, 'Las fotos no: 1 pregunta saldrá sin su foto.', 'Las fotos no: N preguntas saldrán sin sus fotos.') : null,
  ].filter(Boolean).join(' ').replace(/^Las fotos no:/, 'Las fotos no viajan:');
  return { json, csv: withImage ? some(withImage, 'Solo lleva texto: 1 pregunta saldrá sin su imagen.', 'Solo lleva texto: N preguntas saldrán sin sus imágenes.') : null };
}

export async function openExportDialog(ctx, pack, { note = null } = {}) {
  let m, { questions } = pack;
  // Desde «Mis paquetes» no están las preguntas: se piden para avisar de lo que no viaja (si falla, se exporta igual).
  if (!questions && pack.questionCount) { try { questions = (await ctx.api.get(`/custom-packs/${pack.id}`, { signal: ctx.signal })).pack.questions; } catch (e) { if (isAbort(e)) return null; } }
  const lost = imageNotes(questions ?? []);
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
    Button({ label: 'Descargar', icon: 'descargar', variant: format === 'json' ? 'primary' : 'secondary', size: 'sm', ariaLabel: `Descargar ${title}`, attrs: { 'data-pq': `exportar-${format}` }, onClick: go(format) }),
    lost[format] ? h('p.pq-exp__lost', icon('imagen', { size: 20 }), h('span', lost[format])) : null);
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
