// TriviGalaxia — MIS CLASES · PROFE · pestaña «Seguimiento»: temas de peor a mejor y tabla alumno × tema
// (GET /api/groups/:id/progress). También trae TopicBars y PeriodPicker, que usa la ficha del alumno.

import { h, mount, fx, fmtNumber } from '/js/core/dom.js';
import { GROUPS } from '/shared/constants.js';
import { Button, EmptyState, Panel, ProgressBar, Segmented, Skeleton, SkeletonRows, StatTile } from '/js/ui/index.js';
import { ChessSection } from './profe-ajedrez.js';
import { CalcSection } from './profe-cuentas.js';
import { DrawSection } from './profe-dibuja/informe.js';
import { LEVELS, Note, PctPill, StudentName, WEAK, barColor, csvButton, failBox, loadPlanets, pct, planetArt, topicName } from './profe-comun.js';

const PERIODS = [{ value: 7, label: '7 días' }, { value: 30, label: '30 días' }, { value: 'all', label: 'Todo' }];
export const PERIOD_TEXT = { 7: 'en los últimos 7 días', 30: 'en los últimos 30 días', all: 'desde que está en la clase' };
export const PeriodPicker = (value, onChange) => Segmented({ size: 'sm', label: 'Periodo', value, options: PERIODS, onChange });

/** Barras por tema, de peor a mejor. `sendUrl(packId)`: enlace para mandar deberes de un tema flojo. */
export function TopicBars(topics, planets, { sendUrl } = {}) {
  const bar = (t) => h('li.mcp-topic', { class: { 'is-few': !t.enough }, dataset: { pack: t.packId } },
    planetArt(planets, t),
    h('div.mcp-topic__main',
      h('span.mcp-topic__name', topicName(t)),
      t.enough ? ProgressBar({ value: (t.accuracy ?? 0) / 100, color: barColor(t.accuracy), size: 'sm', shine: false, ariaLabel: `${topicName(t)}: ${t.accuracy} % de aciertos` }) : null,
      h('span.mcp-topic__sub', `${fmtNumber(t.correct)} de ${fmtNumber(t.answers)} respuestas`)),
    PctPill(t.accuracy, { few: !t.enough }),
    sendUrl && t.enough && t.accuracy < WEAK ? Button({ label: 'Mandar deberes de este tema', icon: 'misiones', size: 'sm', variant: 'secondary', class: 'mcp-topic__send', href: sendUrl(t.packId), dataset: { act: 'reforzar' } }) : null);
  const enough = topics.filter((t) => t.enough), few = topics.filter((t) => !t.enough);
  return [
    enough.length ? h('ol.mcp-topics', { aria: { label: 'Temas, de peor a mejor' } }, enough.map(bar)) : null,
    few.length ? h('section.mcp-topics-few', h('h4', `Con menos de ${GROUPS.minAnswersForTopic} respuestas (aún no dicen mucho)`), h('ul.mcp-topics', few.map(bar))) : null,
  ];
}

export function ProgressTab({ ctx, id, S, newUrl }) {
  let days = 30, request = 0, nobody = false;
  const csvHref = () => `/api/groups/${id}/progress/csv?days=${days}`, csv = csvButton(csvHref());
  const body = h('div.mcp-progress'), calc = CalcSection(ctx, { groupId: id }), chess = ChessSection(ctx, { groupId: id }), draw = DrawSection(ctx, { groupId: id });      // van aparte: puede haberlos sin una sola respuesta del Trivial
  const el = h('div.mcp-tab', h('div.mcp-tools', PeriodPicker(days, (v) => { days = v; csv.href = csvHref(); load(); }), csv), body, calc.el, chess.el, draw.el);

  async function load() {
    const mine = ++request;
    nobody = false;
    Promise.allSettled([calc.load(days), chess.load(days), draw.load(days)]).then(() => { if (nobody && mine === request) paintNobody(); });
    if (!body.childNodes.length) mount(body, Skeleton({ variant: 'card', height: '6rem' }), SkeletonRows({ rows: 5 }));
    body.setAttribute('aria-busy', 'true');
    try {
      const [data, planets] = await Promise.all([ctx.api.get(`/groups/${id}/progress`, { query: { days }, signal: ctx.signal }), loadPlanets(ctx)]);
      if (mine !== request) return;                    // ya se ha pedido otro periodo
      paint(data, planets);
    } catch (e) {
      if (e.name === 'AbortError' || mine !== request) return;
      mount(body, failBox(ctx, e, () => { mount(body); return load(); }));
    } finally { if (mine === request) body.removeAttribute('aria-busy'); }
  }

  /** Sin una sola respuesta. Si hay cuentas, ajedrez o dibujos que enseñar, en una línea: lo que importa es lo de debajo. */
  function paintNobody() {
    nobody = true;
    const more = !calc.el.hidden || !chess.el.hidden || !draw.el.hidden, title = S.members.length ? 'Nadie ha contestado preguntas en este periodo' : 'Aquí verás cómo van';
    mount(body, more ? h('p.mcp-none', `${title}.`) : EmptyState({ guide: 'lumi', kind: 'resultados', size: 170, title, text: S.members.length ? 'Prueba con más días, o mándales unos deberes para empezar.' : 'Cuando tus alumnos entren y jueguen, saldrán sus aciertos tema a tema.' }));
  }
  function paint({ totals, topics, students }, planets) {
    csv.hidden = !students.length;
    if (!totals.answers) { paintNobody(); return; }
    const tiles = h('div.mcp-tiles',
      StatTile({ icon: 'amigos', value: `${totals.activeStudents} de ${totals.memberCount}`, label: 'han jugado', tone: 'info' }),
      StatTile({ icon: 'misiones', value: totals.answers, label: 'respuestas', tone: 'accent' }),
      StatTile({ icon: 'check', value: pct(totals.accuracy), label: 'de aciertos', tone: 'ok' }));
    const bars = Panel({ pad: 'sm', title: 'Temas, de peor a mejor', icon: 'cerebro', class: 'mcp-panel' }, TopicBars(topics, planets, { sendUrl: (packId) => `${newUrl}?planeta=${encodeURIComponent(packId)}` }));
    const table = Panel({ pad: 'sm', title: 'Cada alumno en cada tema', icon: 'amigos', class: 'mcp-panel' }, legend(), heatTable(students, topics, planets));
    bars.classList.toggle('has-weak', topics.some((t) => t.enough && t.accuracy < WEAK));      // hueco para el botón de mandar deberes
    mount(body, tiles, bars, table, Note('info', 'Cuenta todo lo que juegan en la aplicación desde el día en que entraron en la clase. Los paquetes de los profes salen como un tema más.'));
    fx.stagger([tiles, bars, table], { step: 60 });
  }

  const legend = () => h('ul.mcp-legend', { aria: { label: 'Qué significa cada color' } },
    LEVELS.map((level) => h('li', PctPill(level.sample), level.label)), h('li', PctPill(50, { few: true }), `Menos de ${GROUPS.minAnswersForTopic} respuestas`));

  /** Alumno × tema: porcentaje de aciertos con color y número. Se desplaza dentro de su caja; la primera columna no se mueve. */
  function heatTable(students, topics, planets) {
    const value = (cell, label) => (cell ? PctPill(cell.accuracy, { few: cell.answers < GROUPS.minAnswersForTopic, title: `${label}: ${cell.correct} de ${cell.answers}` }) : h('span.mcp-heat__none', h('span.sr-only', 'Sin respuestas'), h('span', { aria: { hidden: 'true' } }, '·')));
    return h('div.mcp-heat-box', { tabindex: '0', role: 'region', aria: { label: 'Tabla de aciertos por alumno y tema. Se puede desplazar.' } }, h('table.mcp-heat',
      h('thead', h('tr', h('th', { scope: 'col' }, 'Alumno'), h('th', { scope: 'col' }, 'Total'),
        topics.map((t) => h('th', { scope: 'col', title: t.name }, h('span.mcp-heat__topic', planetArt(planets, t), h('span', topicName(t))))))),
      h('tbody', students.map((s) => h('tr',
        h('th', { scope: 'row' }, h('a', { href: `#/mis-clases/${id}?alumno=${s.userId}` }, StudentName(s))),
        h('td', value(s.answers ? s : null, 'Total')),
        topics.map((t) => h('td', value(s.topics[t.packId], topicName(t)))))))));
  }
  return { el, load };
}
