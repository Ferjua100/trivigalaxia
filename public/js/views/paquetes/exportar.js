// TriviGalaxia — diálogo «Exportar paquete»: elegir formato (JSON completo o CSV de preguntas) y descargar el archivo.
//
//   openExportDialog(ctx, pack, { note })      note: aviso opcional (p. ej. «Los cambios sin guardar no se incluyen.»)

import { h } from '/js/core/dom.js';
import { Button, openModal, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { exportPack, hasImage, hasPhoto, isAbort, errorText } from './comun.js';
import * as comun from './comun.js';   // con * y no por su nombre: una pestaña de la versión anterior puede tener en memoria el archivo de antes (docs/CLIENT.md §4.10 quater)

/** Qué se pierde al salir del juego: las fotos y lo grabado, en los dos formatos; en el CSV, también los dibujos y los sonidos del juego. */
export function lostNotes(questions) {
  const count = (test) => questions.filter(test).length;
  const some = (n, one, many) => (n === 1 ? one : many.replace('N', String(n)));
  const photos = count(hasPhoto), images = count(hasImage), recorded = count(comun.hasRecording), sounds = count((q) => !!q.snd);
  const inside = [photos < images && 'Los dibujos', recorded < sounds && 'Los sonidos'].filter(Boolean).join(' y ').replace(' y Los', ' y los');
  const json = [
    inside ? `${inside} del juego van dentro.` : null,
    photos ? some(photos, 'Las fotos no viajan: 1 pregunta saldrá sin su foto.', 'Las fotos no viajan: N preguntas saldrán sin sus fotos.') : null,
    recorded ? some(recorded, 'Los sonidos que has grabado o subido no viajan: 1 pregunta saldrá sin el suyo.', 'Los sonidos que has grabado o subido no viajan: N preguntas saldrán sin el suyo.') : null,
  ].filter(Boolean).join(' ');
  const csv = [
    images ? some(images, '1 pregunta saldrá sin su imagen', 'N preguntas saldrán sin sus imágenes') : null,
    sounds ? some(sounds, '1 pregunta saldrá sin su sonido', 'N preguntas saldrán sin su sonido') : null,
  ].filter(Boolean).join(' y ');
  return { json: json || null, csv: csv ? `Solo lleva texto: ${csv}.` : null };
}

export async function openExportDialog(ctx, pack, { note = null } = {}) {
  let m, { questions } = pack;
  // Desde «Mis paquetes» no están las preguntas: se piden para avisar de lo que no viaja (si falla, se exporta igual).
  if (!questions && pack.questionCount) { try { questions = (await ctx.api.get(`/custom-packs/${pack.id}`, { signal: ctx.signal })).pack.questions; } catch (e) { if (isAbort(e)) return null; } }
  const lost = lostNotes(questions ?? []);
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
    lost[format] ? h('p.pq-exp__lost', icon('info', { size: 20 }), h('span', lost[format])) : null);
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
