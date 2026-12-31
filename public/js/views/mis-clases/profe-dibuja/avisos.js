// Mis clases · «Dibuja y adivina» · LO AVISADO (docs/DIBUJA.md §8.5): la ventana con avisosEl. Tapado y sin nombres hasta que el profe lo pide; al darlo por visto, cinco segundos con «Deshacer».
//
//   openNotes(ctx, { S, teach, onCount(n) })
import { h } from '/js/core/dom.js';
import { SkeletonRows, openModal, toast } from '/js/ui/index.js';
import { avisosEl } from '/js/views/dibuja/profe.js';
import { tableName } from './datos.js';

const DAY = 86_400_000;
/** «hoy a las 10:32», «ayer a las 9:05», «el 3 de marzo». */
export function whenText(at, now = Date.now()) {
  const d = new Date(at), midnight = new Date(now).setHours(0, 0, 0, 0), time = d.toLocaleTimeString('es-ES', { hour: 'numeric', minute: '2-digit' });
  return at >= midnight ? `hoy a las ${time}` : at >= midnight - DAY ? `ayer a las ${time}` : `el ${d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}`;
}

export async function openNotes(ctx, { S, teach, onCount }) {
  const body = h('div.dib-avisos__v', SkeletonRows({ rows: 2 })), url = `/draw/groups/${S.group.id}/notes`, face = (id) => S.members.find((m) => m.id === id);
  const m = openModal({ title: 'Avisos', size: 'xl', content: body });
  const none = () => body.replaceChildren(h('p', 'No hay ningún aviso.'));
  let data;
  try { data = await ctx.api.get(url, { signal: ctx.signal }); } catch (e) { if (e.name !== 'AbortError') body.replaceChildren(h('p', { role: 'alert' }, ctx.api.messageOf(e))); return; }
  onCount(data.total);
  if (!data.notes.length) { none(); return; }
  m.setTitle(data.total === 1 ? 'Un aviso' : `${data.total} avisos`);
  const notes = data.notes.map((n) => ({ ...n, by: n.author, from: n.by && { ...face(n.by.id), ...n.by }, table: tableName(n.sign), when: whenText(n.at) }));
  body.replaceChildren(avisosEl({
    notes, width: 520, onLater: () => m.close(),
    onWipe: async (n) => { if (await teach('wipe', { code: n.now.code, sheet: n.now.sheet })) toast('Lámina en blanco.', { type: 'success', id: 'dib-profe' }); },
    onPencil: async (n) => { if (await teach('pencil', { code: n.now.code, id: n.now.member, on: false })) toast('Sigue jugando, pero ya no dibuja.', { type: 'success', id: 'dib-profe' }); },
    async onSeen(n, li) {
      try { const { notes: left } = await ctx.api.del(`${url}/${n.id}`); onCount(left); li.remove(); m.keepFocus(); if (!body.querySelector('li')) none(); } catch (e) { toast.error(ctx.api.messageOf(e), { id: 'dib-profe' }); }
    },
  }));
}
