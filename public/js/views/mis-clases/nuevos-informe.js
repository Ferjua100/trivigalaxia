// TriviGalaxia — MIS CLASES · DOCENTE · el informe para la familia (docs/DEBERES.md §13.6): una hoja A4 que se monta AQUÍ, en el navegador. No se
// guarda ni se envía: ni el nombre ni el comentario salen de esta pantalla, y al irse se pierden.
//
//   ReportSheet(ctx, { data, load, onBack }) → nodo      data: el Report de la ficha · load(from, to): otro periodo
//   reportFacts(data) → lo que puede salir en la hoja    sin nada que diga que va a medida, ni «Le cuesta más», ni comparaciones
//
// El título del documento es «Informe de tutoría», sin el nombre: los navegadores lo usan para el nombre del archivo.

import { h, mount } from '/js/core/dom.js';
import { Button, ScreenHeader, Segmented, Switch, TextField, toast } from '/js/ui/index.js';
import { avatarEl, logoEl } from '/js/art/index.js';
import { actionFailed, addDays, today } from './profe-comun.js';
import { capital } from './nuevos-piezas.js';
import { CHANGES, longDay, trendChart } from './nuevos-ficha.js';

const FALL = 10;                             // si baja más que esto, la gráfica no sale puesta: que lo decida quien la entrega
const LIST = 3, TOPICS = 5, COMMENT_LINES = 4, COMMENT_MAX = 330, FEW_ANSWERS = 20, PAPER_W = 794, PAPER_H = 1122, SPARE = 190;
/** El curso empieza en septiembre. */
export const courseStart = (day) => `${Number(day.slice(0, 4)) - (day.slice(5) < '09-01' ? 1 : 0)}-09-01`;

export function reportFacts(data) {
  const [done, total] = data.done, answers = data.packs.reduce((n, pack) => n + pack.now[1] + pack.before[1], 0), good = data.good.slice(0, LIST).map((one) => capital(one.label)), learning = data.learning.slice(0, LIST).map((one) => capital(one.label));
  return {
    done, total, showDone: total > 0 && done * 2 >= total, fixed: data.fixed, good, learning, trend: data.trend, home: data.home.slice(0, 2),
    topics: data.packs.filter((pack) => pack.change === 'up' || pack.change === 'same').slice(0, TOPICS).map((pack) => ({ name: pack.name, text: CHANGES[pack.change][0] })),
    falls: (data.trend?.points.length ?? 0) > 1 && data.trend.points[0].pct - data.trend.points.at(-1).pct > FALL,
    few: !data.trend && !good.length && !learning.length ? true : answers < FEW_ANSWERS && !data.calc,
  };
}

export function ReportSheet(ctx, { data: first, load, onBack }) {
  let data = first, facts = reportFacts(data), name = '', comment = '', period = 'tres', wait = 0;
  const show = { done: facts.showDone, change: !facts.falls, good: true, learning: true, home: true, comment: true };
  const paper = h('div.dp-a4'), page = h('div.dp-hoja-a4', { role: 'region', aria: { label: 'Así queda la hoja' }, tabindex: '0' }, paper), printed = h('div.dp-papel', { aria: { hidden: 'true' } });
  const root = document.documentElement;

  /* ───────── la hoja ───────── */
  const Part = (title, ...content) => h('section', h('h2', title), content);
  const List = (title, lines) => Part(title, h('ul', lines.map((text) => h('li', text))));
  function sheet() {
    const { alias, avatar } = data.person, whole = data.from === data.since, fixed = facts.fixed >= 3;
    const summary = show.done && facts.total ? ['Ha hecho ', h('b', `${facts.done} de ${facts.total} deberes`), '.'] : null;
    const repairs = fixed ? [summary ? ' ' : '', 'Cuando algo se le resiste, lo vuelve a intentar: ha arreglado ', h('b', `${facts.fixed} fallos`), '.'] : null;
    return [
      h('header', h('div', h('h1', `Informe de ${alias}`), h('p', `${data.group.name} · ${data.from === data.to ? longDay(data.to) : `del ${longDay(data.from)} al ${longDay(data.to)}`}${whole ? ', desde que está en la clase' : ''}`)), h('span.dp-a4__logo', logoEl({ size: null, variant: 'stacked' }))),
      h('p.dp-a4__nombre', 'Nombre: ', h('i', name)),
      h('section.dp-a4__resumen', h('span.dp-a4__cara', avatarEl(avatar, { size: null })), h('p', summary, repairs, facts.few ? [summary || repairs ? ' ' : '', 'Aún hay pocos datos para contar mucho.'] : null, summary || repairs || facts.few ? null : 'Esto es lo que se ve en sus deberes.')),
      show.change && facts.trend ? Part('Cómo ha cambiado', h('p', 'De cada 100 preguntas parecidas, cuántas acierta.'), trendChart(facts.trend, { paper: true, width: 690, height: paper.classList.contains('es-justa') ? 140 : 190 })) : null,
      show.change && facts.topics.length ? Part('Por temas', h('ul.dp-temas', facts.topics.map((topic) => h('li', h('span', topic.name), h('b', topic.text))))) : null,
      (show.good && facts.good.length) || (show.learning && facts.learning.length) ? h('div.dp-a4__dos', show.good && facts.good.length ? List('Le sale bien', facts.good) : null, show.learning && facts.learning.length ? List('Está aprendiendo', facts.learning) : null) : null,
      show.home ? h('section.dp-a4__casa', h('h2', 'Para practicar en casa'), facts.home.map((idea) => h('p', idea))) : null,
      show.comment ? h('section.dp-a4__nota', h('h2', 'Comentario'), comment ? h('p', comment) : h('div.dp-a4__renglones', { aria: { hidden: 'true' } }, Array.from({ length: COMMENT_LINES }, () => h('i')))) : null,
      h('footer', h('p', 'Sale de un juego de preguntas: es una pista más, no una nota. Hay preguntas más fáciles y más difíciles, y cada cual hace las suyas.', h('br'), 'Datos de un menor: entregar solo a su familia o al equipo docente.'), h('span', `${longDay(today())} de ${today().slice(0, 4)}`)),
    ];
  }
  /** Siempre una hoja: si no cabe, primero se aprieta y después se quita del final lo que sobra de las listas. */
  const fits = () => paper.scrollHeight <= PAPER_H + 1;
  const spare = () => { const foot = paper.lastElementChild, last = foot?.previousElementSibling; return last ? foot.offsetTop - last.offsetTop - last.offsetHeight : 0; };
  function paint() {
    paper.classList.remove('es-justa');
    paper.classList.add('es-corta');
    mount(paper, sheet());
    if (!facts.few && paper.isConnected && spare() < SPARE) paper.classList.remove('es-corta');       // con poco que contar, el papel libre abajo y junto; no repartido entre apartados
    if (paper.isConnected && !fits()) { paper.classList.add('es-justa'); mount(paper, sheet()); }
    printed.replaceChildren(h('div', { class: paper.className }, sheet()));       // hecha de nuevo, no copiada: los degradados de los dibujos llevan su propio nombre
    fit();
  }
  /** La vista previa, al ancho que haya. */
  function fit() {
    const w = page.clientWidth;
    if (!w) return;
    const scale = Math.min(1, w / PAPER_W);
    paper.style.transform = scale < 1 ? `scale(${scale})` : '';
    page.style.height = `${Math.ceil(PAPER_H * scale)}px`;
  }

  /* ───────── lo que se elige ───────── */
  const header = ScreenHeader({ title: 'Informe para tutoría', subtitle: 'Una hoja para la familia. No se guarda ni se envía.', back: onBack, backLabel: 'Volver a la ficha', actions: Button({ label: 'Imprimir', icon: 'descargar', dataset: { act: 'imprimir' }, onClick: () => { try { window.print(); } catch { toast.warn('Este navegador no puede imprimir desde aquí. Prueba con el menú del navegador.', { id: 'dp-imprimir' }); } } }) });
  const from = h('input', { type: 'date', min: data.since, max: today(), value: data.from, aria: { label: 'Desde' } }), to = h('input', { type: 'date', min: data.since, max: today(), value: data.to, aria: { label: 'Hasta' } });
  const dates = h('div.dp-fechas', { hidden: true }, h('label', 'Desde', from), h('label', 'Hasta', to), Button({ label: 'Ver', size: 'sm', variant: 'secondary', dataset: { act: 'ver-fechas' }, onClick: () => change(from.value, to.value) }));
  const switches = h('div.dp-quitar');
  async function change(start, end = null) {
    const mine = ++wait;
    if (!start) return;
    try {
      const next = await load(start < data.since ? data.since : start, end);
      if (mine !== wait) return;
      data = next; facts = reportFacts(data); show.done = facts.showDone; show.change = !facts.falls;
      paintSwitches(); paint();
    } catch (e) { if (e.name !== 'AbortError') actionFailed(ctx, e); }
  }
  function pickPeriod(value) {
    period = value; dates.hidden = value !== 'otras';
    if (value === 'tres') change(addDays(today(), -89)); else if (value === 'curso') change(courseStart(today()));
  }
  function paintSwitches() {
    const parts = [['done', 'Los deberes hechos', facts.total ? `${facts.done} de ${facts.total}` : 'Aún no tiene', !facts.total], ['change', 'Cómo ha cambiado', !facts.trend && !facts.topics.length ? 'Aún no se ve' : facts.falls ? 'Últimamente acierta menos. Mira si quieres que salga' : null, !facts.trend && !facts.topics.length],
      ['good', 'Le sale bien', facts.good.length ? null : 'Aún no se ve', !facts.good.length], ['learning', 'Está aprendiendo', facts.learning.length ? null : 'Aún no se ve', !facts.learning.length], ['home', 'Para practicar en casa'], ['comment', 'Comentario', comment ? null : 'En blanco, para escribirlo a mano']];
    mount(switches, parts.map(([key, label, sub, off]) => { const one = Switch({ checked: show[key] && !off, label, sub, disabled: !!off, onChange: (on) => { show[key] = on; paint(); } }); one.dataset.k = key; return one; }));
  }
  const nameField = TextField({ label: 'Nombre y apellidos', hint: 'Déjalo vacío para escribirlo a mano.', maxLength: 60, icon: 'editar', autocomplete: 'off', onInput: (value) => { name = (typeof value === 'string' ? value : nameField.value).trim(); paint(); } });
  const area = h('textarea', { rows: COMMENT_LINES, maxlength: COMMENT_MAX, autocomplete: 'off', 'on:input': () => { comment = area.value.replace(/\s+/g, ' ').trim(); show.comment = true; paint(); } });
  const el = h('div.dp-informe', header, h('div.dp-informe__cols', h('div.dp-caja.dp-informe__que',
    h('h2', 'Qué lleva'), Segmented({ size: 'sm', fill: true, label: 'De cuándo', value: period, options: [{ value: 'tres', label: 'Tres meses' }, { value: 'curso', label: 'El curso' }, { value: 'otras', label: 'Otras fechas' }], onChange: pickPeriod }), dates,
    nameField, h('label.dp-comentario', h('span', 'Comentario'), area), switches), page));

  /* ───────── imprimir ───────── */
  document.body.append(printed);
  root.classList.add('dp-imprime');
  ctx.setTitle('Informe de tutoría');
  const watch = new ResizeObserver(() => fit()); watch.observe(page);
  const leave = () => { watch.disconnect(); printed.remove(); root.classList.remove('dp-imprime'); name = comment = ''; };
  const remove = el.remove.bind(el); el.remove = () => { leave(); remove(); };
  ctx.onCleanup(leave);
  paintSwitches();
  requestAnimationFrame(paint);
  paint();
  return el;
}
