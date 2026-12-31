// TriviGalaxia — PREGUNTAS AVISADAS · #/panel/preguntas (docs/AVISOS.md §8): lo que los alumnos han dicho que está mal, y lo que el profe ha editado o apagado.
//
//   .avp
//     ScreenHeader · Tabs         «Por mirar» · «Editadas y apagadas», cada una con su número
//     .avp-barra                  «Copiar los avisos», y si el botón de los alumnos está apagado se dice
//     ul.avp-lista > li.avp-item  planeta, la pregunta con la buena marcada, los motivos, quién ha avisado (plegado) y los botones: «Editar», el primero
//
// Datos: GET /api/teacher/questions?list=open|fixed&after= · PUT …/:id/off · DELETE …/:id/fix · POST …/:id/ok. «Editar», en ./avisos-profe/editar.js.

import { h, mount, useCss, fx, plural } from '/js/core/dom.js';
import { Badge, Button, EmptyState, FormatAnswer, PictureThumb, ScreenHeader, SkeletonRows, Tabs, alertDialog, confirmDialog, glyph, toast } from '/js/ui/index.js';
import { ListenButton } from '/js/ui/listen.js';
import { ANSWER_SHAPES } from '/js/ui/glyphs.js';
import { icon, lumiEl, planetEl } from '/js/art/index.js';
import { DIFFICULTIES } from '/shared/constants.js';
import { FORMAT_NAMES, isNewFormat } from '/shared/formats.js';
import { REPORT_REASONS, reasonLabel, reportsText } from '/shared/question-reports.js';
import { shown } from './paquetes/jugable.js';
import { openQuestionEditor } from './avisos-profe/editar.js';
import { TEXTS, newerItem, pathOf, whenText } from './avisos-profe/comun.js';

const LISTS = { open: { label: 'Por mirar', icon: 'ojo', none: 'Nadie ha avisado de ninguna pregunta.' }, fixed: { label: 'Editadas y apagadas', icon: 'editar', none: 'No has editado ni apagado ninguna pregunta.' } };

async function copyText(text) {
  try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; } } catch { /* sin permiso: de la otra manera */ }
  const area = h('textarea', { style: { position: 'fixed', left: '-99rem', top: '0' }, attrs: { readonly: '', 'aria-hidden': 'true', tabindex: '-1' } });
  area.value = text; document.body.append(area); area.select();
  try { return document.execCommand('copy'); } catch { return false; } finally { area.remove(); }
}

export default async function avisosProfe(ctx) {
  await useCss('/css/views/avisos-profe.css');
  if (!ctx.session.me?.isTeacher) return NotForYou(ctx);

  let tab = ctx.query?.ver === 'editadas' ? 'fixed' : 'open', counts = null, on = true, editor = null;
  const lists = { open: null, fixed: null };            // { items, next } o null: por pedir
  const hosts = { open: h('div.avp-panel'), fixed: h('div.avp-panel') }, badges = { open: Badge({ count: 0 }), fixed: Badge({ count: 0, variant: 'accent' }) };

  const header = ScreenHeader({ title: 'Preguntas avisadas', icon: 'ayuda', back: '/panel', subtitle: 'Lo que cambies o apagues vale para todo el juego, al momento.' });
  const tabs = Tabs({ label: 'Qué preguntas ver', value: tab, onChange: (id) => { tab = id; if (!lists[id]) load(id); }, tabs: Object.entries(LISTS).map(([id, one]) => ({ id, label: one.label, icon: icon(one.icon, { size: 24 }), badge: badges[id], content: hosts[id] })) });

  /* ================================================================ */
  /* Pedir y pintar                                                     */
  /* ================================================================ */
  const page = (list, after) => ctx.api.get('/teacher/questions', { query: { list, after }, signal: ctx.signal });
  function keep(res) { counts = res.counts; on = res.on; paintCounts(); }
  function paintCounts() { for (const id of Object.keys(LISTS)) badges[id].set(Math.max(0, counts[id])); }

  async function load(list) {
    mount(hosts[list], h('div', { aria: { busy: 'true', label: 'Cargando las preguntas' } }, SkeletonRows({ rows: 4 })));
    try {
      const res = await page(list, 0);
      lists[list] = { items: res.items, next: res.next ?? null };
      keep(res); paint(list);
    } catch (e) {
      if (e.name === 'AbortError' || await lostTeacher(e)) return;
      mount(hosts[list], EmptyState({ kind: e.isNetwork ? 'conexion' : 'error', title: 'No hemos podido cargar las preguntas', text: ctx.api.messageOf(e), action: Button({ label: 'Reintentar', icon: 'recargar', onClick: () => load(list) }) }));
    }
  }
  /** Más preguntas. Se piden desde el principio: las que ya se han atendido han dejado su hueco y, siguiendo por donde iba, se saltaría alguna. */
  async function more(list) {
    const had = lists[list].items.length;
    try {
      const { items, next, last } = await upTo(list, had + 25);
      lists[list] = { items, next };
      keep(last); paint(list);
      hosts[list].querySelectorAll('.avp-item')[Math.min(had, items.length - 1)]?.querySelector('button, a')?.focus();
    } catch (e) { fail(e); }
  }
  async function upTo(list, many) {
    const items = new Map();
    let next = 0, last;
    do { last = await page(list, next); for (const item of last.items) items.set(item.id, item); next = last.next ?? null; } while (next !== null && items.size <= many);
    return { items: [...items.values()], next, last };
  }

  function paint(list) {
    const { items, next } = lists[list];
    if (!items.length) {
      mount(hosts[list], offNote(list), EmptyState({ art: lumiEl({ size: 120, mood: 'happy' }), title: LISTS[list].none, text: list === 'open' ? 'Cuando alguien toque «Avisar» al ver una solución, la pregunta saldrá aquí.' : 'También puedes hacerlo mientras juegas: al ver la solución, toca «Avisar».' }));
      return;
    }
    mount(hosts[list],
      list === 'open' ? h('div.avp-barra', h('p', items.some(({ stale }) => stale) ? 'Primero, las que ha cambiado el juego; después, las más avisadas.' : 'Las más avisadas, primero.'), !items.some(({ reports }) => reports.open) ? null : Button({ label: 'Copiar los avisos', icon: 'copiar', size: 'sm', variant: 'secondary', title: 'Un texto para mandárselo a quien arregla el juego. Sin nombres.', dataset: { act: 'copiar' }, onClick: () => copy() })) : null,
      offNote(list),
      h('ul.avp-lista', items.map((item) => Row(item, list))),
      next === null ? null : Button({ label: 'Ver más preguntas', icon: 'down', variant: 'secondary', class: 'avp-mas', dataset: { act: 'mas' }, onClick: () => more(list) }));
  }
  const offNote = (list) => (list === 'open' && !on ? h('p.avp-aviso', icon('info', { size: 22 }), h('span', 'El botón «Esta pregunta está mal» está apagado: los alumnos no lo ven. ', h('a', { href: '#/panel' }, 'Ir al Panel'))) : null);

  /* ================================================================ */
  /* Una pregunta                                                       */
  /* ================================================================ */
  function Row(item, list) {
    const { question: q, reports } = item, off = item.state === 'off', refused = list === 'fixed' && !item.stale && item.state === 'original';      // refused: se apagó, pero al actualizarse el juego ya no cabía
    const act = (name, props) => Button({ size: 'sm', dataset: { act: name }, ...props });
    const buttons = item.custom
      ? [item.editPath ? act('editar', { label: 'Editarla en tu paquete', icon: 'editar', href: item.editPath }) : null, reports.open ? act('bien', { label: 'Está bien', icon: 'check', variant: 'secondary', onClick: () => seen(item) }) : null]
      : [
        act('editar', { label: 'Editar', icon: 'editar', onClick: () => edit(item) }),
        off ? act('encender', { label: 'Encenderla', icon: 'check', variant: 'secondary', onClick: () => turn(item, false) }) : act('apagar', { label: 'Apagarla', icon: 'candado', variant: 'secondary', onClick: () => turn(item, true) }),
        item.stale || refused ? act('vale', { label: 'Vale', icon: 'check', variant: 'secondary', onClick: () => goBack(item, { ask: false }) }) : null,
        list === 'fixed' && item.original ? act('original', { label: 'Volver a la original', icon: 'recargar', variant: 'ghost', onClick: () => goBack(item) }) : null,
        list === 'open' && reports.open ? act('bien', { label: 'Está bien', icon: 'check', variant: 'ghost', onClick: () => seen(item) }) : null,
      ];
    return h('li.avp-item', { dataset: { id: item.id }, class: { 'is-off': off } },
      h('div.avp-item__head', h('span.avp-item__planet', { aria: { hidden: 'true' } }, planetEl({ id: item.packId, colors: item.colors, style: item.style }, { size: null, animated: false })),
        h('span.avp-item__where', h('b', item.packName), ` · ${DIFFICULTIES[item.d]?.name ?? ''} · ${FORMAT_NAMES[item.t] ?? ''}`),
        off ? h('span.avp-tag.avp-tag--off', 'Apagada') : item.state === 'changed' ? h('span.avp-tag', 'Editada') : null),
      item.stale ? h('p.avp-aviso', icon('info', { size: 22 }), h('span', TEXTS.stale)) : refused ? h('p.avp-aviso', icon('info', { size: 22 }), h('span', TEXTS.refused)) : null,
      h('div.avp-item__body', Media(q), h('div.avp-item__text',
        h('h3.avp-item__q', item.text), item.original && item.original.q !== q.q ? h('p.avp-item__before', `Antes ponía: «${item.original.q}»`) : null,
        q.t === 'multiple' ? Options(q) : isNewFormat(q.t) && q.t !== 'write' ? FormatAnswer(shown(q), { correct: q.correct }) : h('p.avp-item__right', glyph('check'), h('span', h('span.sr-only', 'Respuesta buena: '), item.answer)),
        item.explanation ? h('p.avp-item__x', item.explanation) : null)),
      Reports(item),
      list === 'fixed' && item.changedAt ? h('p.avp-item__who', `${off ? 'Apagada' : 'Cambiada'} ${item.changedBy ? `por ${item.changedBy} ` : ''}${whenText(item.changedAt)}`) : null,
      h('div.avp-item__acts', buttons, Who(reports)));
  }
  /** Lo que se ve o se oye con el enunciado. */
  function Media(q) {
    const parts = [q.image ? PictureThumb(q.image, { size: 'md', zoom: true }) : null, q.sound ? ListenButton({ src: q.sound.src, name: q.say || 'el sonido de la pregunta' }) : null].filter(Boolean);
    return parts.length ? h('div.avp-item__media', parts) : null;
  }
  const Options = (q) => h('ul.avp-ops', q.o.map((text, i) => h('li', { class: ['avp-op', { 'is-right': q.a === i }] },
    h('span.avp-op__mark', { aria: { hidden: 'true' } }, glyph(q.a === i ? 'check' : ANSWER_SHAPES[i])), q.optionImages?.[i] ? PictureThumb(q.optionImages[i], { decorative: true }) : null, h('span', text, q.a === i ? h('span.sr-only', ' (la buena)') : null))));

  function Reports({ reports }) {
    const { open, before, reasons } = reports;
    if (!open && !before) return null;
    const past = before ? h('p.avp-item__who', open ? `Ya miraste ${before === 1 ? 'otro aviso' : `otros ${before} avisos`} de esta.` : `Tuvo ${plural(before, 'aviso', 'avisos')}.`) : null;
    if (!open) return past;
    return h('div.avp-dicen', h('p.avp-dicen__n', h('b', plural(open, 'aviso', 'avisos')), REPORT_REASONS.filter(({ id }) => reasons[id]).map(({ id, label }) => h('span.avp-motivo', { dataset: { reason: id } }, label, h('b', String(reasons[id]))))),
      past);
  }
  /** Plegado: solo lo abre quien quiere saberlo, y nadie que pase por detrás lee nombres. */
  function Who({ open, people }) {
    const rest = open - people.length;
    return people.length ? h('details.avp-quien', h('summary', 'Quién ha avisado'), h('ul', people.map((one) => h('li', h('b', one.username), one.alias ? ` (${one.alias})` : '', ` · ${reasonLabel(one.reason)} · ${whenText(one.at)}`)), rest > 0 ? h('li', `y ${rest} más`) : null)) : null;
  }

  /* ================================================================ */
  /* Lo que hace el profe                                               */
  /* ================================================================ */
  async function lostTeacher(error) {
    if (error?.code !== 'teacher_required') return false;
    await ctx.session.refresh();
    if (!ctx.signal.aborted) ctx.navigate('/panel', { replace: true, force: true });
    return true;
  }
  async function fail(e) {
    if (e.name === 'AbortError' || await lostTeacher(e)) return;
    const newer = newerItem(e);
    if (newer) { settle(newer); toast.info(ctx.api.messageOf(e), { id: 'pregunta', duration: 7000 }); return; }
    if (e.details?.reason === 'too_few') { alertDialog({ title: 'Esta no se puede apagar', icon: 'planeta', message: ctx.api.messageOf(e), okLabel: 'Entendido' }); return; }
    toast.error(e.isNetwork ? 'No hay conexión: no se ha guardado.' : ctx.api.messageOf(e), { id: 'pregunta' });
    if (e.code === 'not_found') load(tab);
  }
  let hush = null;                                   // quita el último aviso: encima del editor taparía sus botones
  const told = (text, more = null) => { hush = toast.success(more ? h('span', h('b', text), h('br'), more) : text, { id: 'pregunta', duration: 6000 }); };
  async function turn(item, off) {
    if (off && !await confirmDialog(TEXTS.askOff)) return;
    try { const res = await ctx.api.put(`${pathOf(item.id)}/off`, { version: item.version, off }); settle(res.item); told(off ? TEXTS.off : TEXTS.on, off ? TEXTS.started : null); } catch (e) { fail(e); }
  }
  async function goBack(item, { ask = true } = {}) {
    if (ask && !await confirmDialog(TEXTS.askBack)) return;
    try { const res = await ctx.api.del(`${pathOf(item.id)}/fix`, { body: { version: item.version } }); settle(res.item); if (ask) told(TEXTS.back, TEXTS.started); } catch (e) { fail(e); }
  }
  async function seen(item) {
    try { const res = await ctx.api.post(`${pathOf(item.id)}/ok`); settle(res.item); told(TEXTS.seen); } catch (e) { fail(e); }
  }
  function edit(item) { hush?.(); editor = openQuestionEditor(ctx, { id: item.id, onDone: settle }); editor.closed.then(() => { editor = null; }); }

  /** La pregunta como ha quedado: se queda en su lista o se va de ella, y los números van detrás. El foco pasa a la siguiente. */
  function settle(item) {
    const belongs = { open: item.reports.open > 0 || item.stale, fixed: item.state !== 'original' || item.stale };
    for (const list of Object.keys(LISTS)) {
      const mine = lists[list], at = mine?.items.findIndex((one) => one.id === item.id) ?? -1;
      if (at < 0) { if (belongs[list]) lists[list] = null; continue; }      // ha entrado en la otra: se pedirá al abrirla
      const row = hosts[list].querySelector(`[data-id="${CSS.escape(item.id)}"]`), focused = list === tab;
      if (belongs[list]) { mine.items[at] = item; const now = Row(item, list); row?.replaceWith(now); if (focused) focusOn(now); continue; }
      mine.items.splice(at, 1);
      const next = row?.nextElementSibling ?? row?.previousElementSibling;
      row?.remove();
      if (!mine.items.length) { if (mine.next === null) paint(list); else load(list); }
      if (focused) focusOn(next);
    }
    count();
  }
  const focusOn = (row) => { if (!document.querySelector('.modal')) (row?.querySelector('[data-act]') ?? tabs.querySelector('[role=tab][aria-selected=true]'))?.focus({ preventScroll: true }); row?.scrollIntoView?.({ block: 'nearest' }); };
  /** Los números de las pestañas, del servidor (otro profe puede haber hecho algo), y el del Panel y de Inicio. */
  let asked = 0;
  async function count() {
    const turn = ++asked;
    ctx.session.refresh();
    try { const res = await page(tab, 0); if (turn === asked) keep(res); } catch { /* los de antes */ }
  }

  async function copy() {
    try {
      const { items } = await upTo('open', Infinity);
      const ok = await copyText(reportsText(items.filter(({ reports }) => reports.open)));
      if (ok) toast.success('Copiado. Pégalo donde quieras.', { id: 'copiar' }); else toast.error('Este navegador no deja copiar.', { id: 'copiar' });
    } catch (e) { fail(e); }
  }

  load(tab);
  ctx.setLeaveGuard(async () => !editor?.dirty || editor.leave());
  ctx.keys({ Escape: () => ctx.back('/panel') });
  const el = h('section.view--medium.avp', header, tabs);
  fx.stagger([header, tabs], { step: 50 });
  return { el };
}

/** Un alumno que llega con un enlace. */
function NotForYou(ctx) {
  const home = () => ctx.navigate('/inicio', { replace: true });
  ctx.keys({ Escape: home });
  return h('section.view--center', EmptyState({ art: lumiEl({ size: 170, mood: 'wave', animated: true }), title: 'Esta pantalla es para profes', text: 'Si ves una pregunta que está mal, avisa al ver la solución: toca «Avisar».', action: Button({ label: 'Ir a Inicio', icon: 'casa', attrs: { 'data-autofocus': '' }, onClick: home }) }));
}
