// TriviGalaxia — MODO CLASE · INFORME de una clase (para el profesor).
//
//   ReportBody(report, { ctx })      → nodo con el informe completo (lo usan la pantalla de informe y el final proyectado)
//   ReportView(ctx)                  → #/clase?informe=<id>   (GET /api/class-reports/:id, CSV y borrar)
//   csvHref(id, section = 'all')     → enlace de descarga del CSV (GET /api/class-reports/:id/csv)
//
// Todo lo que se enseña viene del servidor (API §20.2.15): aquí solo se ordena y se resalta (preguntas que más
// costaron, alumnos por debajo de la mitad de aciertos). No se calcula ningún resultado.
// El de un torneo (`kind: 'tournament'`, docs/TORNEO.md §10.2) lleva luces en vez de puntos, y la gente, siempre por orden alfabético: ni puestos ni
// órdenes de menos a más.

import { h, mount, fx, fmtNumber, plural } from '/js/core/dom.js';
import {
  ScreenHeader, Panel, StatTile, Tabs, Segmented, ProgressBar, Chip, EmptyState, SkeletonRows, Skeleton, Button, confirmDialog, toast,
} from '/js/ui/index.js';
import { SoundLine } from '/js/ui/listen.js';
import { lumiEl } from '/js/art/index.js';
import { RankBadge } from '/js/ui/rank.js';
import { fmtDateTime, pct, secs, duration, reportTitle, optionMark, DIFF_NAME, PACE_NAME } from './comun.js';
import { questionLines, verdictBadge } from './lineas.js';
import { withPicture, zonesText } from './dibujo.js';
import { answerText, isNewFormat } from '/shared/formats.js';
import { handsText, isHands } from '/shared/hands.js';
import { TOURNAMENT_MODE } from '/shared/torneo/online.js';

export const csvHref = (id, section = 'all') => `/api/class-reports/${encodeURIComponent(id)}/csv${section !== 'all' ? `?section=${section}` : ''}`;
const byName = (a, b) => a.name.localeCompare(b.name, 'es');
const HELP_BELOW = 50;          // por debajo de este % de aciertos se sugiere reforzar (solo resalta lo que dice el servidor)

const ENDED = {
  completed: 'Partida completa',
  ended_by_host: 'Terminada por ti antes de tiempo',
  host_left: 'Terminó al salir de la clase',
  opponents_left: 'Terminó porque se fueron los alumnos',
};

/** Inicial con color estable para un alumno (el informe no guarda avatares). */
function initial(name, team) {
  const n = String(name ?? '?');
  let hash = 0; for (const ch of n) hash = (hash * 31 + ch.codePointAt(0)) % 360;
  return h('span.clase-ini', { style: { '--hue': String(hash) }, aria: { hidden: 'true' } }, [...n][0]?.toUpperCase() ?? '?');
}

/* ================================================================== */
/* Cuerpo del informe                                                   */
/* ================================================================== */
export function ReportBody(report, o = {}) {
  const r = report, tour = r.kind === TOURNAMENT_MODE.id;
  const sum = r.summary ?? {};
  const played = (r.questions ?? []).filter((q) => !q.skipped);
  const teamsById = new Map((r.teams ?? []).map((t) => [t.id, t]));

  /* ---------- cifras ---------- */
  const tiles = h('div.clase-rep__tiles',
    StatTile({ icon: 'amigos', value: fmtNumber(sum.players ?? r.players?.length ?? 0), label: (sum.players ?? 0) === 1 ? 'alumno' : 'alumnos', tone: 'info' }),
    StatTile({ icon: 'misiones', value: fmtNumber(sum.questions ?? played.length), label: 'preguntas jugadas', tone: 'accent' }),
    StatTile({ icon: 'check', value: pct(sum.avgCorrectPct), label: 'acierto medio', tone: 'ok' }),
    tour ? StatTile({ icon: 'estrella', value: fmtNumber(sum.lights ?? 0), label: 'luces entre todos', tone: 'xp' }) : StatTile({ icon: 'estrella', value: fmtNumber(Math.round(sum.avgScore ?? 0)), label: 'puntos de media', tone: 'xp' }));

  /* ---------- lo importante: qué repasar y a quién ayudar ---------- */
  const hardest = [...played].sort((a, b) => a.correctPct - b.correctPct || a.index - b.index).slice(0, 3).filter((q) => q.correctPct < 100);
  const needHelp = [...(r.players ?? [])].filter((p) => p.total > 0 && p.correctPct < HELP_BELOW).sort(tour ? byName : (a, b) => a.correctPct - b.correctPct);
  const hardPanel = Panel({ pad: 'sm', title: 'Lo que más costó', icon: 'cerebro', class: 'clase-rep__insight' },
    hardest.length
      ? h('ol.clase-rep__hard', hardest.map((q) => h('li',
        h('span.clase-rep__hard-n', String(q.index + 1)),
        h('div.clase-rep__hard-what', withPicture(h('span.clase-rep__hard-q', q.q), q, { size: 'xs' }), SoundLine(q)),
        h('span.clase-rep__hard-pct', { class: q.correctPct < HELP_BELOW ? 'is-low' : null }, pct(q.correctPct)))))
      : h('p.clase-rep__good', played.length ? '¡La clase acertó todas las preguntas!' : 'No se llegó a jugar ninguna pregunta.'));
  const helpPanel = Panel({ pad: 'sm', title: 'Quién puede necesitar ayuda', icon: 'amigos', class: 'clase-rep__insight' },
    needHelp.length
      ? h('div.clase-rep__help',
        h('p.clase-rep__note', `Acertaron menos de la mitad (${plural(needHelp.length, 'alumno', 'alumnos')}):`),
        h('ul.clase-rep__names', needHelp.map((p) => h('li.clase-rep__name', initial(p.name), h('span', p.name), tour ? null : h('b', pct(p.correctPct))))))
      : h('p.clase-rep__good', (r.players ?? []).length ? 'Todos acertaron al menos la mitad. ¡Buen trabajo!' : 'Nadie llegó a jugar.'));

  /* ---------- por pregunta ---------- */
  const qList = h('ol.clase-rep__qs', { aria: { label: 'Resultados por pregunta' } });
  function questionRow(q) {
    const { caption, lines } = questionLines(q, { hideWritten: o.projected });
    const total = Math.max(1, q.answers ?? 0);
    return h('li', { class: ['clase-rep__q', { 'is-skipped': q.skipped, 'is-low': !q.skipped && q.correctPct < HELP_BELOW }] },
      h('div.clase-rep__q-head',
        h('span.clase-rep__q-n', String(q.index + 1)),
        withPicture(h('p.clase-rep__q-text', q.q), q),
        q.skipped ? Chip({ label: 'Saltada', icon: 'saltar' }) : h('span.clase-rep__q-pct', { class: q.correctPct < HELP_BELOW ? 'is-low' : null }, pct(q.correctPct))),
      SoundLine(q, { class: 'clase-rep__q-sound' }),
      q.skipped ? null : h('div.clase-rep__q-body',
        h('p.clase-rep__q-right', isNewFormat(q.t) || q.t === 'tap' || isHands(q) ? verdictBadge(true, { size: 'sm' }) : optionMark(q, q.correctAnswer, { size: 'sm' }), h('span', h('b', 'Correcta: '), q.t === 'tap' ? zonesText(q) : isHands(q) ? handsText(q, q.correctAnswer) : answerText(q, q.correctAnswer))),
        ProgressBar({ value: (q.correctPct ?? 0) / 100, color: q.correctPct < HELP_BELOW ? 'warn' : 'ok', size: 'sm', shine: false, ariaLabel: `Acierto: ${pct(q.correctPct)}` }),
        h('p.clase-rep__q-meta', `${q.correct} de ${q.answers + q.noAnswer} acertaron`, q.noAnswer ? ` · ${q.noAnswer} sin responder` : '', q.avgMs != null ? ` · ${secs(q.avgMs)} de media` : ''),
        caption ? h('p.clase-rep__dist-caption', caption) : null,
        h('ul.clase-rep__dist', { aria: { label: caption ?? 'Respuestas' } }, lines.map(({ mark, body, label, good, tag, n }) => h('li', { class: ['clase-rep__dist-row', { 'is-right': good }], aria: { label: `${label}: ${caption ? plural(n, 'acierto', 'aciertos') : plural(n, 'respuesta', 'respuestas')}${tag ? ' (correcta)' : ''}` } },
          mark,
          h('span.clase-rep__dist-text', { aria: { hidden: 'true' }, title: label }, body),
          h('span.clase-rep__dist-bar', { aria: { hidden: 'true' } }, h('i', { style: { '--w': (n / total).toFixed(3) } })),
          h('b.clase-rep__dist-n', { aria: { hidden: 'true' } }, String(n)))))));
  }
  let qSort = 'order';
  const paintQs = () => {
    const list = [...(r.questions ?? [])];
    if (qSort === 'hard') list.sort((a, b) => (a.skipped - b.skipped) || a.correctPct - b.correctPct || a.index - b.index);
    mount(qList, list.length ? list.map(questionRow) : h('li', EmptyState({ guide: 'lumi', kind: 'resultados', size: 140, title: 'Sin preguntas', text: 'No se llegó a jugar ninguna pregunta en esta clase.' })));
  };
  const qTools = h('div.clase-rep__tools', Segmented({ size: 'sm', label: 'Orden de las preguntas', value: qSort, options: [{ value: 'order', label: 'En orden' }, { value: 'hard', label: 'Más difíciles primero' }], onChange: (v) => { qSort = v; paintQs(); } }));
  paintQs();

  /* ---------- por alumno ---------- */
  const pList = h('ol.clase-rep__ps', { aria: { label: 'Resultados por alumno' } });
  const studentRow = (p) => {
    const team = teamsById.get(p.team);
    const low = p.total > 0 && p.correctPct < HELP_BELOW;
    return h('li', { class: ['clase-rep__p', { 'is-low': low, 'is-left': p.left, 'is-unranked': p.place === null }] },
      p.place === null ? null : h('span.clase-rep__p-place', { aria: { label: `Puesto ${p.place}` } }, String(p.place)),
      initial(p.name),
      h('span.clase-rep__p-who',
        h('b.clase-rep__p-name', p.name),
        h('span.clase-rep__p-tags',
          RankBadge(p.level),       // insignia de rango, en la línea de las etiquetas (aquí no hay avatar); los informes de antes del Camino no traen `level`: sin ella
          h('span.clase-rep__tag', p.isGuest ? 'Invitado' : 'Con cuenta'),
          team ? h('span.clase-rep__tag.clase-rep__tag--team', team.name) : null,
          p.left ? h('span.clase-rep__tag.clase-rep__tag--left', 'Se fue antes') : null,
          low ? h('span.clase-rep__tag.clase-rep__tag--low', 'Para reforzar') : null)),
      h('span.clase-rep__p-score',
        h('span.clase-rep__p-pct', pct(p.correctPct)),
        ProgressBar({ value: (p.correctPct ?? 0) / 100, color: low ? 'warn' : 'ok', size: 'sm', shine: false, ariaLabel: `Acierto de ${p.name}: ${pct(p.correctPct)}` }),
        h('span.clase-rep__p-meta', `${p.correct}/${p.total} aciertos · ${p.answered} respondidas${tour ? '' : ` · ${secs(p.avgMs)}`}`)),
      h('span.clase-rep__p-pts', tour ? [h('b', fmtNumber(p.lights)), h('span', p.lights === 1 ? 'luz' : 'luces')] : [h('b', fmtNumber(p.score)), h('span', 'puntos')]));
  };
  let pSort = tour ? 'name' : 'place';
  const paintPs = () => {
    const list = [...(r.players ?? [])];
    if (pSort === 'help') list.sort((a, b) => a.correctPct - b.correctPct || a.place - b.place);
    if (pSort === 'name') list.sort(byName);
    mount(pList, list.length ? list.map(studentRow) : h('li', EmptyState({ guide: 'lumi', kind: 'amigos', size: 140, title: 'Sin alumnos', text: 'No entró ningún alumno en esta clase.' })));
  };
  const pTools = h('div.clase-rep__tools', Segmented({ size: 'sm', label: 'Orden de los alumnos', value: pSort, options: [{ value: 'place', label: 'Por puesto' }, { value: 'help', label: 'Menos aciertos primero' }, { value: 'name', label: 'Por nombre' }], onChange: (v) => { pSort = v; paintPs(); } }));
  paintPs();

  const tabs = [
    { id: 'preguntas', label: 'Por pregunta', icon: 'misiones', content: h('div.clase-rep__tab', qTools, qList) },
    { id: 'alumnos', label: 'Por alumno', icon: 'amigos', content: h('div.clase-rep__tab', tour ? null : pTools, pList) },
  ];
  if (r.teams?.length) {
    tabs.push({ id: 'equipos', label: 'Por equipos', icon: 'bandera', content: h('ol.clase-rep__teams', [...r.teams].sort((a, b) => a.place - b.place).map((t) => h('li.clase-rep__team',
      h('span.clase-rep__p-place', String(t.place)), h('b', t.name), h('span', plural(t.members, 'alumno', 'alumnos')), h('span.clase-rep__p-pts', h('b', fmtNumber(t.score)), h('span', 'puntos de media'))))) });
  }

  const meta = h('p.clase-rep__meta',
    [fmtDateTime(r.createdAt), `Duración: ${duration(r.durationMs)}`, tour ? 'Torneo' : `${r.seconds} s por pregunta`, `Dificultad ${DIFF_NAME[r.difficulty] ?? '–'}`, tour ? null : `Ritmo: ${PACE_NAME[r.pace] ?? '–'}`, ENDED[r.ended] ?? null]
      .filter(Boolean).join(' · '));
  const packs = h('p.clase-rep__packs', h('b', 'Contenido: '), (r.packs ?? []).map((p) => p.name).join(', ') || '–');

  return h('div.clase-rep', { class: o.class },
    o.withMeta === false ? null : h('div.clase-rep__head', meta, packs),
    tiles,
    h('div.clase-rep__insights', hardPanel, helpPanel),
    Tabs({ tabs, value: o.tab ?? 'preguntas', label: 'Detalle del informe', class: 'clase-rep__tabs' }));
}

/* ================================================================== */
/* Pantalla #/clase?informe=<id>                                        */
/* ================================================================== */
export function ReportView(ctx) {
  const id = String(ctx.query.informe ?? '').replace(/\D/g, '');
  const header = ScreenHeader({ title: 'Informe de la clase', icon: 'clase', back: () => ctx.back('/clase?tab=informes'), subtitle: 'Cargando…' });
  const csvBtn = Button({ label: 'Descargar CSV', icon: 'descargar', variant: 'secondary', href: csvHref(id), attrs: { download: '' }, dataset: { act: 'csv' }, sound: 'click' });
  const delBtn = Button({ label: 'Borrar', icon: 'borrar', variant: 'ghost', dataset: { act: 'borrar' }, onClick: remove });
  const actions = h('div.clase-rep__actions', csvBtn, delBtn);
  actions.hidden = true;
  header.querySelector('.screen-head__actions').append(actions);
  const body = h('div.clase-rep-host', loadingBody());
  const el = h('section.view--wide.clase-panel.clase-report', header, body);
  ctx.setTitle('Informe de la clase');

  function loadingBody() {
    return h('div.clase-rep', { aria: { busy: 'true', label: 'Cargando el informe' } },
      h('div.clase-rep__tiles', [0, 1, 2, 3].map(() => Skeleton({ variant: 'card', height: '6.2rem' }))),
      h('div.clase-rep__insights', Skeleton({ variant: 'card', height: '9rem' }), Skeleton({ variant: 'card', height: '9rem' })),
      SkeletonRows({ rows: 4 }));
  }

  async function load() {
    mount(body, loadingBody());
    if (!id) { notFound(); return; }
    try {
      const { report } = await ctx.api.get(`/class-reports/${id}`, { signal: ctx.signal });
      header.setTitle(reportTitle(report));
      header.setSubtitle(`${fmtDateTime(report.createdAt)} · código ${report.roomCode}`);
      ctx.setTitle(reportTitle(report));
      actions.hidden = false;
      const rep = ReportBody(report, { ctx, withMeta: true, tab: ctx.query.ver === 'alumnos' ? 'alumnos' : 'preguntas' });
      mount(body, rep);
      fx.stagger([...rep.children], { step: 60 });
    } catch (e) {
      if (e.name === 'AbortError') return;
      if (e.status === 404 || e.code === 'not_found' || e.code === 'validation') { notFound(); return; }
      header.setSubtitle('');
      mount(body, EmptyState({ kind: 'conexion', title: 'No hemos podido cargar el informe', text: e.isNetwork ? 'Comprueba la conexión a internet y vuelve a probar.' : ctx.api.messageOf(e),
        action: Button({ label: 'Reintentar', icon: 'recargar', dataset: { act: 'reintentar' }, onClick: load }) }));
    }
  }
  function notFound() {
    header.setSubtitle('');
    actions.hidden = true;
    mount(body, EmptyState({ guide: 'lumi', kind: 'resultados', title: 'Este informe ya no está', text: 'Puede que se haya borrado. Tus otros informes siguen en «Mis informes».',
      action: Button({ label: 'Ir a mis informes', icon: 'clase', onClick: () => ctx.navigate('/clase', { query: { tab: 'informes' }, replace: true }) }) }));
  }

  async function remove() {
    if (!await confirmDialog({ title: '¿Borrar este informe?', message: 'Se borrará para siempre, también su CSV. Descárgalo antes si lo necesitas.', confirmLabel: 'Borrar', cancelLabel: 'Cancelar', danger: true, hero: lumiEl({ size: 96, mood: 'think' }) })) return;
    try {
      await ctx.api.del(`/class-reports/${id}`);
      toast.success('Informe borrado.', { icon: 'borrar' });
      ctx.navigate('/clase', { query: { tab: 'informes' }, replace: true });
    } catch (e) {
      if (e.status === 404) { notFound(); return; }
      toast.error(ctx.api.messageOf(e));
    }
  }

  load();
  ctx.keys({ Escape: () => ctx.back('/clase?tab=informes') });
  fx.stagger([header], { step: 60 });
  return { el };
}
