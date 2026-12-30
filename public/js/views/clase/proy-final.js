// TriviGalaxia — MODO CLASE (profesor) · FINAL proyectado: podio celebrado, equipo ganador, resumen de la clase
// (del informe que guarda el servidor: acierto medio y pregunta más difícil) y «Ver informe», «Descargar CSV»,
// «Otra ronda» y «Terminar».
//
//   FinalScreen(env) → { el, update(snap | null), onShow(), primary(), destroy() }

import { h, mount, fx, fmtNumber, plural, reducedMotion } from '/js/core/dom.js';
import { Button, Panel, Podium, StatTile, Skeleton, EmptyState, openModal, confirmDialog, toast } from '/js/ui/index.js';
import { withPicture } from './dibujo.js';
import { SoundLine } from '/js/ui/listen.js';   // de su archivo y no de ui/index.js: ver docs/CLIENT.md §4.10 quater
import { createMascot, icon } from '/js/art/index.js';
import { seatAvatar } from '/js/views/sala/comun.js';
import { RankBadge } from '/js/ui/rank.js';
import { ReportBody, csvHref } from './informe.js';
import { pct, duration, reportTitle } from './comun.js';

const SHOW = { top5: 5, all: 10, hidden: 3 };

export function FinalScreen(env) {
  const { ctx, rc, prefs } = env;
  const sfx = ctx.sfx;
  let destroyed = false;
  let closed = false;
  let report = null;
  let reportFailed = false;
  const snap0 = rc.snapshot;
  const { room, you } = snap0;
  const res = room.results ?? { ranking: [], questionsPlayed: 0, questionsTotal: 0 };
  const reportId = you.reportId ?? null;
  const ranking = res.ranking.filter((r) => !r.left || res.ranking.length <= 3);
  const byId = new Map(room.players.map((p) => [p.id, p]));
  const winTeam = res.teams?.find((t) => t.id === res.winnerTeam) ?? null;

  /* ---------- cabecera ---------- */
  const lumi = createMascot({ size: '100%', mood: 'celebrate' });
  const subBits = [plural(res.ranking.length, 'alumno', 'alumnos'), plural(res.questionsPlayed, 'pregunta jugada', 'preguntas jugadas'), duration(res.durationMs)];
  const head = h('header.clase-final__head',
    h('div.clase-final__lumi', lumi.el),
    h('div.clase-final__titles',
      h('h2.clase-final__title', { tabindex: '-1' }, res.ended === 'ended_by_host' ? '¡Partida terminada!' : '¡Clase completada!'),
      h('p.clase-final__sub', subBits.join(' · ')),
      winTeam ? h('p.clase-final__team', { style: { '--c': winTeam.color } }, icon('corona', { size: 30 }), `¡Gana el ${winTeam.name}!`) : null));

  /* ---------- podio y clasificación ---------- */
  const limit = SHOW[prefs.rank] ?? 5;
  const entries = ranking.slice(0, Math.max(3, limit)).map((r) => ({
    id: r.playerId, rank: r.place, name: r.name, score: r.score,
    avatar: seatAvatar(byId.get(r.playerId) ?? { equipped: { avatar: 'lumi' } }, null),
    sub: `${r.correctCount} de ${res.questionsPlayed} aciertos`,
    level: byId.get(r.playerId)?.level ?? r.level,       // insignia de rango (invitados: sin ella)
  }));
  const rest = entries.slice(3);
  const board = entries.length
    ? h('div.clase-final__board',
      Podium({ entries: entries.slice(0, 3), animate: true, rankNumber: false }),       // en la pizarra, la insignia de rango va discreta: sin número
      rest.length ? h('ol.clase-final__rest', { start: 4, aria: { label: 'Siguientes puestos' } }, rest.map((e) => h('li.clase-final__restrow',
        h('span.clase-final__restplace', String(e.rank)), h('span.clase-final__restavatar', e.avatar, RankBadge(e.level, { pin: true })), h('span.clase-final__restname', e.name), h('b.t-num', fmtNumber(e.score))))) : null)
    : EmptyState({ guide: 'lumi', kind: 'ranking', size: 150, title: 'Nadie llegó a jugar', text: 'Cuando entren alumnos, aquí saldrá el podio.' });
  const teams = res.teams?.length
    ? h('ol.clase-teams.clase-teams--final', [...res.teams].sort((a, b) => a.place - b.place).map((t) => {
      const max = Math.max(1, ...res.teams.map((x) => x.score));
      return h('li.clase-team', { style: { '--c': t.color, '--w': (t.score / max).toFixed(3) } }, h('span.clase-team__place', String(t.place)), h('span.clase-team__name', t.name), h('span.clase-team__bar', { aria: { hidden: 'true' } }, h('i')), h('b.clase-team__score.t-num', fmtNumber(t.score)));
    }))
    : null;
  const more = res.ranking.length > entries.length ? h('p.clase-final__more', `¡Y ${plural(res.ranking.length - entries.length, 'alumno más', 'alumnos más')}! Todos los resultados están en el informe.`) : null;
  const podiumPanel = Panel({ pad: 'md', class: 'clase-final__podium', aria: { label: 'Podio' } }, teams, board, more);

  /* ---------- resumen de la clase (del informe del servidor) ---------- */
  const sumBody = h('div.clase-final__sum', Skeleton({ variant: 'card', height: '5.6rem' }), Skeleton({ variant: 'card', height: '5.6rem' }), Skeleton({ variant: 'block', height: '6rem' }));
  const sumPanel = Panel({ pad: 'md', class: 'clase-final__summary', title: 'Resumen de la clase', icon: 'cerebro' }, sumBody);
  async function loadReport() {
    if (!reportId) { mount(sumBody, h('p.clase-final__note', 'No se ha guardado informe de esta partida.')); return; }
    mount(sumBody, Skeleton({ variant: 'card', height: '5.6rem' }), Skeleton({ variant: 'card', height: '5.6rem' }), Skeleton({ variant: 'block', height: '6rem' }));
    reportFailed = false;
    try {
      ({ report } = await ctx.api.get(`/class-reports/${reportId}`, { signal: ctx.signal }));
      if (destroyed) return;
      const s = report.summary ?? {};
      const hard = (report.questions ?? []).filter((q) => !q.skipped).sort((a, b) => a.correctPct - b.correctPct || a.index - b.index)[0] ?? null;
      const help = (report.players ?? []).filter((p) => p.total > 0 && p.correctPct < 50).length;
      mount(sumBody,
        h('div.clase-final__tiles',
          StatTile({ icon: 'check', value: pct(s.avgCorrectPct), label: 'acierto medio', tone: 'ok' }),
          StatTile({ icon: 'estrella', value: fmtNumber(Math.round(s.avgScore ?? 0)), label: 'puntos de media', tone: 'xp' })),
        hard ? h('div.clase-final__hard', h('span.clase-final__hard-label', icon('cerebro', { size: 22 }), 'La que más costó'), withPicture(h('p.clase-final__hard-q', h('b', `${hard.index + 1}.`), ' ', hard.q), hard), SoundLine(hard), h('span.clase-final__hard-pct', `${pct(hard.correctPct)} de acierto`)) : null,
        h('p.clase-final__note', help ? `${plural(help, 'alumno ha', 'alumnos han')} acertado menos de la mitad: lo verás en el informe.` : '¡Todos han acertado al menos la mitad!'));
      fx.stagger([...sumBody.children], { step: 70 });
    } catch (e) {
      if (e.name === 'AbortError' || destroyed) return;
      reportFailed = e.isNetwork;
      mount(sumBody, EmptyState({ kind: 'conexion', size: 110, title: 'No se ha podido cargar el resumen', text: 'El informe está guardado; prueba otra vez.', action: Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', dataset: { act: 'reintentar' }, onClick: loadReport }) }));
    }
  }

  /* ---------- acciones ---------- */
  const reportBtn = Button({ label: 'Ver informe', icon: 'ojo', variant: 'info', size: 'md', dataset: { act: 'ver-informe' }, onClick: openReport });
  const csvBtn = reportId ? Button({ label: 'Descargar CSV', icon: 'descargar', variant: 'secondary', size: 'md', href: csvHref(reportId), attrs: { download: '' }, dataset: { act: 'csv' } }) : null;
  const againBtn = Button({ label: 'Otra ronda', icon: 'recargar', size: 'lg', shine: true, sound: 'clickBig', dataset: { act: 'otra-ronda' }, onClick: again });
  const endBtn = Button({ label: 'Terminar la clase', icon: 'salir', variant: 'ghost', size: 'md', dataset: { act: 'terminar-clase' }, onClick: finish });
  const status = h('p.clase-final__status', { role: 'status' });
  const foot = h('footer.clase-final__foot', endBtn, h('span.clase-final__spacer'), status, reportBtn, csvBtn, againBtn);
  if (!reportId) reportBtn.hidden = true;

  async function again() {
    try { await rc.playAgain(); sfx.play('whoosh'); } catch (e) { toast.error(e.message, { id: 'clase-otra' }); }
  }
  async function finish() {
    if (!await confirmDialog({ title: '¿Terminar la clase?', message: 'Los alumnos verán que la clase ha acabado y el código dejará de funcionar. El informe queda guardado.', confirmLabel: 'Terminar', cancelLabel: 'Seguir aquí' })) return;
    await env.finishAndLeave();
  }
  function openReport() {
    if (!report) { loadReport().then(() => { if (report) openReport(); }); return; }
    const m = openModal({ title: reportTitle(report), size: 'xl', align: 'left', class: 'clase-repmodal', content: h('div', h('p.clase-final__privacy', icon('ojo', { size: 20 }), 'Si estás proyectando, tus alumnos también verán el informe.'), ReportBody(report, { ctx, projected: true })),
      actions: [Button({ label: 'Descargar CSV', icon: 'descargar', variant: 'secondary', href: csvHref(report.id), attrs: { download: '' } }), Button({ label: 'Cerrar', onClick: () => m.close() })] });
  }

  const el = h('section.clase-final', head, h('div.clase-final__grid', podiumPanel, sumPanel), foot);

  /* ---------- celebración ---------- */
  function celebrate() {
    sfx.play('win');
    ctx.music.play('victoria', { then: 'menu' });
    if (!reducedMotion()) {
      ctx.particles.confetti({ count: 150 });
      setTimeout(() => { if (!destroyed) ctx.particles.fireworks({ bursts: 4 }); }, 600);
    }
  }

  fx.stagger([head, podiumPanel, sumPanel, foot], { step: 90 });
  return {
    el,
    update(s) {
      if (destroyed) return;
      if (!s) { closed = true; againBtn.hidden = true; endBtn.hidden = true; status.textContent = 'La clase se ha cerrado. El informe queda guardado.'; return; }
      if (reportFailed) loadReport();        // se cortó la conexión y ya ha vuelto
    },
    onShow() {
      celebrate();
      loadReport();
      if (closed) againBtn.hidden = true;
    },
    primary() { /* al final no hay acción con Espacio: «Otra ronda» o «Terminar» se eligen a propósito */ },
    destroy() { destroyed = true; lumi.destroy(); },
  };
}
