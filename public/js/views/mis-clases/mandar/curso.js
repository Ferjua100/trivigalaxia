// TriviGalaxia — MIS CLASES · DOCENTE · los deberes, en «Ajustes» de la clase (docs/DEBERES.md §14.3 y §14.5).
//
//   HomeworkSettings({ ctx, id, S, onDeleted }) → { nodes, load() }
//     «Vacaciones y fiestas» · «Lo que no habéis dado» · «Borrar los deberes de este curso»

import { h, mount } from '/js/core/dom.js';
import { Button, Panel, TextField, openModal, toast } from '/js/ui/index.js';
import { control } from '/js/core/control.js';
import { actionFailed } from '../profe-comun.js';
import { openHolidays, rangeText } from '../vacaciones.js';
import { Sheet, keepFocus } from './comun.js';
import { packNames } from './estado.js';

const LEVEL = { 1: 'Fácil', 2: 'Media', 3: 'Difícil', 4: 'Experto' };
/** Si solo llega el número de la pregunta: «Matemáticas · Media, n.º 4». */
export function idText(id, names = new Map()) {
  const [, pack, d, n] = /^(.+)-(\d)-(\d+)$/.exec(id) ?? [];
  return pack ? `${names.get(pack) ?? pack} · ${LEVEL[d] ?? ''}, n.º ${Number(n)}` : `${names.get(id.split('-')[0]) ?? 'De un paquete tuyo'}`;
}

export function HomeworkSettings({ ctx, id, S, onDeleted }) {
  const days = h('p.mcp-settings__text', `Esos días ${control.plansOn() ? 'no sale nada ni se entrega nada' : 'no se entrega nada'}. Valen para todas tus clases.`), next = h('p.mcp-settings__text', { hidden: true });
  const notYet = h('p.mcp-settings__text', '…'), see = Button({ label: 'Verlas', icon: 'ojo', size: 'sm', variant: 'secondary', disabled: true, dataset: { act: 'no-dado' }, onClick: () => openNotYet() });
  let ids = [], questions = new Map();
  const say = () => { notYet.textContent = ids.length ? `Lo que no habéis dado: ${ids.length}` : 'Las preguntas que marques con «No lo hemos dado» dejan de salir en esta clase. Aquí las recuperas.'; see.setDisabled(!ids.length); see.setLabel('Verlas'); };
  const nextHoliday = (data) => { const now = new Date().toISOString().slice(0, 10), one = data.days.filter((d) => d.to >= now).sort((a, b) => a.from.localeCompare(b.from))[0]; next.hidden = !one; if (one) mount(next, 'La próxima: ', h('b', one.name), `, ${rangeText(one)}.`); };

  async function openNotYet() {
    let names = new Map();
    const host = h('ul.mnd-nodado'), said = h('p.sr-only', { aria: { live: 'polite' } });
    const paint = () => keepFocus(host, () => mount(host, ids.length ? ids.map((one, i) => h('li', h('span', questions.get(one)?.q ?? idText(one, names)), Button({ label: 'Quitar de la lista', size: 'sm', variant: 'secondary', ariaLabel: `Quitar de la lista: ${questions.get(one)?.q ?? idText(one, names)}`, dataset: { k: `q-${i}` }, onClick: async () => { try { const data = await ctx.api.put('/assignments/not-yet', { groupId: Number(id), ids: [one], on: false }); ids = data.ids; said.textContent = 'Quitada. Ya puede volver a salir.'; say(); paint(); } catch (e) { actionFailed(ctx, e); } } }))) : h('li.es-nadie', 'No queda ninguna. Pueden salir todas.')));
    paint();
    Sheet({ title: 'Lo que no habéis dado', class: 'es-ancha', content: [h('p.mnd-pista', `No salen en los deberes de ${S.group.name}. Al quitar una de la lista, puede volver a salir.`), said, host] });
    if (ids.some((one) => !questions.has(one))) try { names = packNames(await ctx.api.get(`/assignments/start?groupId=${id}`)); paint(); } catch { /* se quedan con el nombre corto */ }
  }

  /* ───────── borrar los de este curso ───────── */
  async function everything() {
    const all = []; let before = '';
    for (let i = 0; i < 12; i += 1) {
      const page = await ctx.api.get(`/assignments?groupId=${id}${before}`);
      const fresh = [...(i ? [] : page.now), ...page.past].filter((one) => !all.some((x) => x.id === one.id && x.kind === one.kind)); all.push(...fresh);
      if (!page.more || !fresh.length) break;
      before = `&before=${page.next}`;
    }
    return all;
  }
  async function wipe() {
    let list;
    try { list = await everything(); } catch (e) { actionFailed(ctx, e); return; }
    if (!list.length) { toast.info('En esta clase no hay deberes que borrar.', { id: 'mnd-curso' }); return; }
    const said = h('p.mnd-pista', { role: 'status' }), wrong = h('p.mnd-falta', { role: 'alert' });
    const field = TextField({ label: `Escribe «${S.group.name}» para borrarlos`, onInput: (v) => { go.setDisabled(v.trim().toLowerCase() !== S.group.name.trim().toLowerCase()); } });
    const save = Button({ label: 'Descargar los resultados', icon: 'descargar', variant: 'secondary', block: true, dataset: { act: 'descargar-curso' }, onClick: async () => {
      save.setLoading(true);
      try {
        const parts = [];
        for (const [i, one] of list.entries()) { said.textContent = `Descargando ${i + 1} de ${list.length}…`; const res = await fetch(one.kind === 'classic' ? `/api/groups/homework/${one.id}/csv` : `/api/assignments/${one.id}/csv`); if (!res.ok) throw new Error('csv'); parts.push(`"${one.title.replace(/"/g, '""')} (${one.dueDay})"\r\n${(await res.text()).replace(/^\uFEFF/, '')}`); }
        const url = URL.createObjectURL(new Blob([`\uFEFF${parts.join('\r\n\r\n')}`], { type: 'text/csv;charset=utf-8' })), a = h('a', { href: url, download: 'deberes-del-curso.csv', hidden: true });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); said.textContent = 'Descargado. Mira que esté bien antes de borrar.';
      } catch { said.textContent = ''; wrong.textContent = 'No se ha podido descargar. No se ha borrado nada.'; }
      save.setLoading(false);
    } });
    const go = Button({ label: 'Borrar los deberes', icon: 'borrar', variant: 'danger', disabled: true, dataset: { act: 'borrar-curso-si' }, onClick: async () => {
      go.setLoading(true); wrong.textContent = '';
      try { await ctx.api.del(`/assignments?groupId=${id}`); m.close(); toast.success('Deberes borrados. Lo que han ganado se queda.', { id: 'mnd-curso', icon: 'borrar' }); onDeleted?.(); } catch (e) {
        go.setLoading(false); wrong.textContent = `${ctx.api.messageOf(e)} No se ha borrado nada.`;
      }
    } });
    const m = openModal({ title: '¿Borrar los deberes de este curso?', align: 'left', size: 'lg', class: 'mnd-propia', content: [h('p', `Son ${list.length}, con todos sus resultados. Se borran para siempre. Las cuentas de la clase y lo que han ganado no cambian.`), save, said, field, wrong], actions: [Button({ label: 'Dejarlos', variant: 'secondary', onClick: () => m.close() }), go] });
  }
  const nodes = [
    Panel({ pad: 'sm', title: 'Vacaciones y fiestas', icon: 'calendario', class: 'mcp-panel' }, days, next, h('div.mcp-settings__row', Button({ label: 'Verlas o añadir', icon: 'calendario', size: 'sm', variant: 'secondary', dataset: { act: 'fiestas' }, onClick: () => openHolidays(ctx, { onChange: nextHoliday }) }))),
    Panel({ pad: 'sm', title: 'Lo que no habéis dado', icon: 'candado', class: 'mcp-panel' }, notYet, h('div.mcp-settings__row', see)),
    Panel({ pad: 'sm', title: 'Borrar los deberes de este curso', icon: 'borrar', class: 'mcp-panel' }, h('p.mcp-settings__text', 'Para empezar de cero en septiembre con la misma clase. Antes los puedes descargar.'), h('div.mcp-settings__row', Button({ label: 'Borrar los deberes', icon: 'borrar', variant: 'danger', size: 'sm', dataset: { act: 'borrar-curso' }, onClick: wipe }))),
  ];
  say();
  async function load() {
    const [seen, holidays] = await Promise.allSettled([ctx.api.get(`/assignments/not-yet?groupId=${id}`, { signal: ctx.signal }), ctx.api.get('/assignments/holidays', { signal: ctx.signal })]);
    if (seen.status === 'fulfilled') { ids = seen.value.ids; questions = new Map((seen.value.questions ?? []).map((q) => [q.id, q])); say(); }
    if (holidays.status === 'fulfilled') nextHoliday(holidays.value);
  }
  return { nodes, load };
}
