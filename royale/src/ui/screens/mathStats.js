// Panel de estadísticas matemáticas para niños: precisión, tiempos, tablas, fallos frecuentes y evolución.
import { h } from '../dom.js';
import { mathHeader, starsEl } from '../components/mathPrompt.js';
import { TABLE_STATUS_LABEL, TYPE_LABEL } from '../../math/mathStats.js';

const pct = (x) => `${Math.round((x || 0) * 100)}%`;
const secs = (ms) => `${((ms || 0) / 1000).toFixed(1).replace('.', ',')} s`;

export default {
  id: 'mathStats', title: 'Mis progresos', showTopBar: true, showNav: true,
  mount(root, params, ctx) {
    const s = ctx.math.getStats();
    const screen = h('div.mx-screen');
    screen.appendChild(mathHeader(ctx, 'Mis progresos', 'Así vas con las mates', {
      right: h('button.btn.btn-small', { onclick: () => { ctx.audio?.play?.('click'); ctx.router.go('teacher'); } }, '🧑‍🏫 Profesor'),
    }));

    if (!s.totals.answered) {
      screen.appendChild(h('div.mx-panel.st-empty', {}, h('div.ic', {}, '📈'), h('h2', {}, '¡Todavía no hay datos!'),
        h('p.mx-dim', {}, 'Responde operaciones en combates, entrenamientos o retos y aquí verás cómo mejoras.'),
        h('button.btn.btn-primary.btn-big', { onclick: () => { ctx.audio?.play?.('click'); ctx.router.go('training'); } }, '🎯 Empezar a entrenar')));
      root.appendChild(screen);
      return;
    }

    // KPIs
    screen.appendChild(h('div.st-kpis', {},
      h('div.st-kpi.k-acc', {}, h('div.st-ring', { style: `--p:${Math.round(s.accuracy * 100)}` }, h('div', {}, pct(s.accuracy))), h('small', {}, 'Aciertos')),
      h('div.st-kpi.k-time', {}, h('div.ic', {}, '⚡'), h('b', {}, secs(s.avgMs)), h('small', {}, 'Tiempo medio por respuesta')),
      h('div.st-kpi.k-streak', {}, h('div.ic', {}, '🔥'), h('b', {}, String(s.streak)), h('small', {}, `Racha actual · mejor: ${s.bestStreak}`)),
      h('div.st-kpi.k-total', {}, h('div.ic', {}, '✅'), h('b', {}, String(s.totals.correct)), h('small', {}, `aciertos de ${s.totals.answered} operaciones`)),
      h('div.st-kpi.k-level', {}, h('div.ic', {}, '🚀'), h('b', {}, String(s.level)), h('small', {}, 'Nivel de mates'))));

    // Tablas
    const grid = h('div.mx-tables');
    for (const t of Object.values(s.tables)) {
      grid.appendChild(h(`button.mx-table-card.mx-status-${t.status}`, { 'aria-label': `Tabla del ${t.table}`, onclick: () => { ctx.audio?.play?.('click'); ctx.router.go('training', { table: t.table }); } },
        t.status === 'mastered' ? h('span.crown', {}, '👑') : null,
        h('span.lbl', {}, 'Tabla del'), h('span.n', {}, String(t.table)), starsEl(t.stars),
        h('span.lbl', {}, t.seen ? `${pct(t.accuracy)} · ${TABLE_STATUS_LABEL[t.status]}` : TABLE_STATUS_LABEL.new)));
    }
    const mastered = s.masteredTables.length;
    screen.appendChild(h('div.mx-panel', {},
      h('div.mx-row', {}, h('h2.mx-grow', {}, `Mis tablas · ${mastered}/10 dominadas 👑`)),
      grid,
      h('div.mx-legend', { style: { marginTop: '12px' } }, ...['mastered', 'learning', 'needs_practice', 'new'].map((k) => h(`span.mx-status-${k}`, {}, TABLE_STATUS_LABEL[k]))),
      h('p.mx-dim', {}, 'Toca una tabla para entrenarla.')));

    // Fallos frecuentes + evolución
    const weak = s.weakFacts;
    const weakTables = [...new Set(weak.map((w) => /^mul:(\d+)x(\d+)$/.exec(w.key)).filter(Boolean).flatMap((m) => [Number(m[1]), Number(m[2])]).filter((n) => n > 1 && n <= 10))].slice(0, 4);
    const weakPanel = h('div.mx-panel', {}, h('h2', {}, '🎯 Para practicar'),
      weak.length ? h('div.st-weak', {}, weak.map((w) => h('div.st-weak-item', {}, h('b', {}, w.text), h('small', {}, `${w.correct}/${w.seen} bien`))))
        : h('p.mx-dim', {}, '¡No tienes fallos repetidos! Sigue así. 🌟'),
      weakTables.length ? h('div', { style: { marginTop: '12px' } }, h('button.btn.btn-green', { onclick: () => { ctx.audio?.play?.('click'); ctx.router.go('training', { tables: weakTables }); } }, `💪 Practicar tablas ${weakTables.join(', ')}`)) : null);

    const chart = h('div.st-chart');
    s.buckets.forEach((b, i) => {
      const cls = b.accuracy >= 0.8 ? '' : b.accuracy >= 0.6 ? '.mid' : '.low';
      chart.appendChild(h('div.st-bar', { title: `${b.correct}/${b.count}` },
        h('span.v', {}, pct(b.accuracy)),
        h(`div.fill${cls}`, { style: { height: `${Math.max(4, b.accuracy * 100)}%`, animationDelay: `${i * 50}ms` } }),
        h('small', {}, String(i + 1))));
    });
    const evo = h('div.mx-panel', {}, h('h2', {}, '📈 Mi evolución'), chart,
      h('p.mx-dim', {}, `Cada barra son ${10} respuestas seguidas (la última a la derecha).`),
      s.days.length > 1 ? h('div.mx-row', {}, s.days.map((d) => h('span.chip', { style: { background: 'rgba(0,0,0,.25)', borderRadius: '999px', padding: '4px 10px', fontSize: '13px' } }, `${d.day.slice(5).split('-').reverse().join('/')}: ✓${d.correct} ✕${d.wrong}`))) : null);
    screen.appendChild(h('div.st-columns', {}, weakPanel, evo));

    // Otros tipos de operación
    const others = Object.entries(s.byType).filter(([t]) => t !== 'multiplication');
    if (others.length) {
      screen.appendChild(h('div.mx-panel', {}, h('h2', {}, '🧮 Otras operaciones'),
        h('div.st-kpis', {}, others.map(([t, v]) => h('div.st-kpi.k-total', {}, h('b', {}, pct(v.accuracy)), h('small', {}, `${TYPE_LABEL[t] || t} · ${v.seen} respondidas`))))));
    }

    screen.appendChild(h('div.mx-row', { style: { justifyContent: 'center' } },
      h('button.btn.btn-primary.btn-big', { onclick: () => { ctx.audio?.play?.('click'); ctx.router.go('training'); } }, '🎯 Entrenar'),
      h('button.btn.btn-blue.btn-big', { onclick: () => { ctx.audio?.play?.('click'); ctx.router.go('mathChallenge'); } }, '⏱️ Retos')));
    root.appendChild(screen);
  },
  unmount() {},
};
