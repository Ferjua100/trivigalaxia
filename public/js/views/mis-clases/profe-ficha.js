// TriviGalaxia — MIS CLASES · PROFE · #/mis-clases/:id/alumno/:uid?ver=juego&alumno=<id>: lo que juega un alumno, con y sin deberes. Se llega desde su
// ficha (./nuevos-ficha.js), que es la que cuenta cómo le van los deberes. Antes esta era la ficha entera, en #/mis-clases/:id?alumno=<id>
// (GET /api/groups/:id/members/:userId): temas, dificultad, evolución semanal, deberes y preguntas que más falla.

import { h, mount, fx, plural } from '/js/core/dom.js';
import { DIFFICULTIES, GROUPS } from '/shared/constants.js';
import { Button, Chip, DifficultyChip, EmptyState, Panel, PictureThumb, ProgressBar, ScreenHeader, Skeleton, StatTile, confirmDialog, toast } from '/js/ui/index.js';
import { MapThumb } from '/js/ui/map.js';
import { HandsThumb } from '/js/ui/hands-thumb.js';
import { isHands } from '/shared/hands.js';
import { SoundLine } from '/js/ui/listen.js';
import { PctPill, StudentAvatar, barColor, dayLong, dayOf, dayText, failBox, gradeText, lastSeen, loadPlanets, nameOf, pct, planetArt, today } from './profe-comun.js';
import { openGiftDialog } from './profe-premios.js';
import { gameAvailable } from '/js/core/games.js';
import { ROYALE, ROYALE_NAME } from '/shared/royale/contrato.js';
import { CalcSection } from './profe-cuentas.js';
import { PERIOD_TEXT, PeriodPicker, TopicBars } from './profe-seguimiento.js';

const STATUS = { pending: { icon: 'reloj', label: 'Sin empezar' }, started: { icon: 'pausa', label: 'A medias' }, done: { icon: 'check', label: 'Hecho', variant: 'ok' } };
/** Estado de unos deberes de un alumno, con icono y texto. */
export const statusChip = (status) => Chip(STATUS[status]);

export function StudentView(ctx) {
  const { id } = ctx.params, userId = ctx.query.alumno;
  const list = ctx.params.uid ? `/mis-clases/${id}/alumno/${userId}` : `/mis-clases/${id}?ver=alumnos`;
  let days = 30, request = 0;
  const header = ScreenHeader({ title: 'Ficha del alumno', back: list, backLabel: ctx.params.uid ? 'Volver a su ficha' : 'Volver a la clase', icon: 'perfil' });
  const body = h('div.mcp-file', h('div.mcp-tiles', [0, 1, 2, 3].map(() => Skeleton({ variant: 'card', height: '5rem' }))), h('div.mcp-file__cols', Skeleton({ variant: 'card', height: '18rem' }), Skeleton({ variant: 'card', height: '18rem' })));
  const topicsHost = h('div.mcp-file__topics'), diffHost = h('div'), calc = CalcSection(ctx, { groupId: id, userId });
  const el = h('section.view--wide.mcp', header, body);

  async function load() {
    const mine = ++request;
    calc.load(days);
    try {
      const [data, planets] = await Promise.all([ctx.api.get(`/groups/${id}/members/${encodeURIComponent(userId)}`, { query: { days }, signal: ctx.signal }), loadPlanets(ctx)]);
      if (mine === request) paint(data, planets);
    } catch (e) {
      if (e.name === 'AbortError' || mine !== request) return;
      mount(body, failBox(ctx, e, load, { gone: 'Este alumno ya no está en la clase', goneText: 'Si vuelve a entrar con el código, aquí verás otra vez su ficha.' }));
    }
  }

  /** Su partida de Operation Royale, a cero: solo la puede borrar su profe, y se pregunta dos veces porque no vuelve. */
  async function royaleDeCero(member) {
    const quien = nameOf(member), pregunta = (d) => confirmDialog({ danger: true, focus: 'cancel', signal: ctx.signal, ...d });
    if (!await pregunta({ title: `¿Poner a cero la partida de ${quien}?`, message: `Perderá sus cartas, cofres, trofeos y adornos de ${ROYALE_NAME}, y empezará otra vez por el tutorial. Conserva sus monedas y todo lo demás de su cuenta. Los premios en monedas de una sola vez que ya cobró no se pagan otra vez.`, confirmLabel: 'Seguir', cancelLabel: 'No, dejarla como está' })) return;
    if (!await pregunta({ title: '¿Seguro del todo?', message: `La partida de ${quien} se borra ahora mismo, aunque esté jugando, y no se puede recuperar.`, confirmLabel: 'Sí, borrar su partida', cancelLabel: 'Cancelar' })) return;
    try {
      const { hecho } = await ctx.api.del(`/groups/${id}/members/${encodeURIComponent(userId)}/royale`);
      if (hecho) toast.success(`La partida de ${quien} está a cero.`); else toast(`${quien} todavía no ha jugado a ${ROYALE_NAME}: no hay nada que borrar.`, { type: 'info' });
    } catch (e) { if (e.name !== 'AbortError') toast.error('No se ha podido borrar. Su partida sigue igual: vuelve a probar.'); }
  }

  let painted = false;
  function paint(data, planets) {
    paintPeriod(data, planets);
    if (painted && body.contains(topicsHost)) return;            // al cambiar de periodo solo cambian los temas y la dificultad
    painted = true;
    const { member } = data;
    header.setTitle(nameOf(member));
    header.querySelector('.screen-head__icon').replaceChildren(StudentAvatar(member));
    header.setSubtitle([member.alias ? member.username : null, gradeText(member.grade), `nivel ${member.level}`, `en la clase desde el ${dayLong(dayOf(member.joinedAt)).replace(/^\S+ /, '')}`].filter(Boolean).join(' · '));
    ctx.setTitle(nameOf(member));
    header.querySelector('.screen-head__actions').replaceChildren(h('div.mcp-actions',
      Button({ label: 'Contraseña', icon: 'candado', variant: 'secondary', href: `#/adultos?seccion=cuentas&alumno=${encodeURIComponent(member.username)}`, title: 'Verla o poner otra, en la Zona de adultos', dataset: { act: 'clave' } }),
      Button({ ...(gameAvailable('crosswords') ? { label: 'Dar un premio', icon: 'regalo' } : { label: 'Dar monedas', icon: 'moneda' }), dataset: { act: 'monedas' }, onClick: () => openGiftDialog(ctx, { groupId: id, members: [member], onGone: () => { painted = false; load(); } }) })));
    const tiles = h('div.mcp-tiles',
      StatTile({ icon: 'calendario', value: lastSeen(member.lastPlayedDay), label: 'última vez que jugó', tone: 'info' }),
      StatTile({ icon: 'jugar', value: member.week.answers, label: 'respuestas en 7 días', tone: 'accent' }),
      StatTile({ icon: 'check', value: pct(member.week.accuracy), label: 'de aciertos en 7 días', tone: 'ok' }),
      StatTile({ icon: 'misiones', value: `${member.homework.done + (member.assignments?.done ?? 0)} de ${member.homework.total + (member.assignments?.total ?? 0)}`, label: 'deberes hechos', tone: 'xp' }));
    const topics = Panel({ pad: 'sm', title: 'Temas, de peor a mejor', icon: 'cerebro', class: 'mcp-panel', actions: PeriodPicker(days, (v) => { days = v; load(); }) }, topicsHost, h('h4.mcp-sub', 'Por dificultad'), diffHost);
    const weeks = Panel({ pad: 'sm', title: 'Aciertos semana a semana', icon: 'ranking', class: 'mcp-panel' }, weekColumns(data.weeks));
    const homework = Panel({ pad: 'sm', title: 'Deberes', icon: 'misiones', class: 'mcp-panel' }, member.assignments?.total ? h('p.mcp-none', h('a', { href: `#/mis-clases/${id}/alumno/${userId}`, style: { display: 'inline-block', paddingBlock: '.75rem' } }, 'Sus deberes, en su ficha')) : null, data.homework.length || !member.assignments?.total ? homeworkList(data.homework) : null);
    const royale = gameAvailable(ROYALE) ? Panel({ pad: 'sm', title: ROYALE_NAME, icon: 'jugar', class: 'mcp-panel' }, h('p.mcp-none', 'Si se ha liado con su partida o quiere repetirla desde el principio, bórrasela aquí. Los alumnos no pueden hacerlo solos. Sus monedas no se tocan.'),
      Button({ label: 'Empezar de cero', icon: 'recargar', variant: 'secondary', dataset: { act: 'royale-cero' }, attrs: { 'aria-label': `Que ${nameOf(member)} empiece de cero en ${ROYALE_NAME}` }, onClick: () => royaleDeCero(member) })) : null;
    const hardest = Panel({ pad: 'sm', title: 'Preguntas que más falla', icon: 'ayuda', class: 'mcp-panel' }, hardestList(data.hardest, planets));
    mount(body, tiles, h('div.mcp-file__cols', h('div.mcp-file__col', topics), h('div.mcp-file__col', weeks, homework, royale, hardest)), calc.el);
    fx.stagger([tiles, topics, weeks, homework, hardest], { step: 60 });
  }

  function paintPeriod({ topics, byDifficulty }, planets) {
    mount(topicsHost, topics.length ? TopicBars(topics, planets) : h('p.mcp-none', `No ha contestado preguntas ${PERIOD_TEXT[days]}.`));
    mount(diffHost, h('ul.mcp-diffs', byDifficulty.map((line) => h('li',
      DifficultyChip(line.d),
      ProgressBar({ value: (line.accuracy ?? 0) / 100, color: barColor(line.accuracy), size: 'sm', shine: false, ariaLabel: `${DIFFICULTIES[line.d].name}: ${line.answers ? `${line.accuracy} % de aciertos` : 'sin respuestas'}` }),
      h('span.mcp-diffs__n', line.answers ? plural(line.answers, 'respuesta', 'respuestas') : 'Sin respuestas'),
      PctPill(line.accuracy, { few: line.answers < GROUPS.minAnswersForTopic })))));
  }

  /** Columnas con el % de aciertos de las últimas 8 semanas; debajo, cuántas respuestas (una semana con 3 dice poco). */
  function weekColumns(weeks) {
    if (!weeks.some((w) => w.answers)) return h('p.mcp-none', 'No ha contestado preguntas en las últimas 8 semanas.');
    return h('ol.mcp-weeks', { aria: { label: 'Porcentaje de aciertos de las últimas 8 semanas' } }, weeks.map((w, i) => {
      const [, month, day] = w.from.split('-').map(Number);
      const when = i === weeks.length - 1 ? 'Esta' : `${day}/${month}`;
      return h('li.mcp-week', { class: { 'is-now': i === weeks.length - 1 }, title: `Semana del ${dayLong(w.from).replace(/^\S+ /, '')}: ${w.answers ? `${w.correct} aciertos de ${w.answers}` : 'sin jugar'}` },
        h('span.sr-only', `${i === weeks.length - 1 ? 'Esta semana' : `Semana del ${dayLong(w.from)}`}: ${w.answers ? `${w.accuracy} % de aciertos en ${plural(w.answers, 'respuesta', 'respuestas')}` : 'sin jugar'}`),
        h('span.mcp-week__plot', { aria: { hidden: 'true' } }, w.answers ? [h('b.t-num', `${w.accuracy}%`), h('i', { style: { '--v': w.accuracy / 100 } })] : h('b.is-none', '–')),
        h('span.mcp-week__when', { aria: { hidden: 'true' } }, when), h('span.mcp-week__n', { aria: { hidden: 'true' } }, w.answers ? `${w.answers} resp.` : ''));
    }));
  }

  function homeworkList(items) {
    if (!items.length) return h('p.mcp-none', 'Todavía no tiene deberes de esta clase.');
    return h('ul.mcp-lines', items.map((hw) => h('li.mcp-line',
      h('div.mcp-line__main', h('a', { href: `#/mis-clases/${id}/deberes/${hw.id}` }, hw.title),
        h('span', [`${today() > hw.dueDay ? 'Era para' : 'Para'} ${dayText(hw.dueDay)}`, hw.attempts > 1 ? `${hw.attempts} intentos` : null, hw.attempts > 1 && hw.firstPct != null ? `el primero, ${pct(hw.firstPct)}` : null, hw.late ? 'fuera de plazo' : null].filter(Boolean).join(' · '))),
      hw.status === 'done' ? PctPill(hw.bestPct) : statusChip(hw.status))));
  }

  function hardestList(items, planets) {
    if (!items.length) return EmptyState({ guide: 'lumi', kind: 'resultados', size: 110, title: 'Nada que repasar', text: 'No tiene preguntas falladas pendientes.' });
    return h('ol.mcp-lines', items.map((q) => h('li.mcp-line',
      planetArt(planets, q.packId),
      q.t === 'tap' && q.map ? MapThumb(q, { correct: [q.a].flat(), names: q.names, note: `Respuesta: ${q.answer}`, size: 'xs', zoom: true }) : isHands(q) && q.solution ? HandsThumb(q, { answer: q.solution.right?.[0] ?? q.solution.way, zoom: true }) : q.image || q.optionImages ? PictureThumb(q.image ?? q.optionImages[q.a], { alt: q.image ? undefined : q.answer, size: 'xs', zoom: true }) : null,
      h('div.mcp-line__main', h('b', q.q), SoundLine(q), h('span.mcp-right', `Respuesta: ${q.answer}`)),
      h('span.mcp-line__n', plural(q.wrongCount, 'fallo', 'fallos')))));
  }

  load();
  ctx.keys({ Escape: () => ctx.back(list) });
  fx.stagger([header, body], { step: 60 });
  return { el };
}
