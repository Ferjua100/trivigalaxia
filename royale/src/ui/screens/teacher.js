// [web] Se abre con una cuenta de profe de MultiGalaxia, sin PIN. Las clases y los alumnos los lleva la web: sus pestañas no están. «En línea» y «Clanes» salen cuando el juego en línea está abierto.
// Zona del profesor (protegida con PIN): operaciones, dificultad, estadísticas detalladas, Online (servidor y «Mis clases»),
// Alumnos (progreso de las cuentas), clanes, eventos y datos. Las pestañas de red usan SIEMPRE la sesión de profe
// (connectTeacher / ensureTeacher: anónima, nunca la cuenta de un alumno abierta en este ordenador).
import { h, clear } from '../dom.js';
import { mathHeader, starsEl, toggleEl, segEl } from '../components/mathPrompt.js';
import { TABLE_STATUS_LABEL, TYPE_LABEL, factText } from '../../math/mathStats.js';
import { puente } from '../../../casa/puente.js';
import { tabEvents } from './teacherEvents.js';
import { abierto } from '../../../casa/juego/enlinea.js';
import { pestanaClanes, pestanaEnLinea } from '../../../casa/juego/profe.js';
import { tabClans, stopTeacherClans } from './teacherClans.js';
import { tabMath, stopTeacherMath, mathDirty, saveMathNow, askUnsaved } from './teacherMath.js';
import { MATH_TEXT, opStatsRows, NO_OP_STATS } from './teacherMathView.js';

const DIFF_LABEL = { easy: 'Fácil', normal: 'Normal', hard: 'Difícil' };
const pct = (x) => `${Math.round((x || 0) * 100)}%`;
const secs = (ms) => `${((ms || 0) / 1000).toFixed(1).replace('.', ',')} s`;

export default {
  id: 'teacher', title: 'Zona del profesor', showTopBar: false, showNav: false,
  mount(root, params, ctx) {
    this.ctx = ctx; this.root = root; this.tab = params.tab === 'online' && abierto() ? 'online' : 'ops'; this.alive = true;
    if (puente.profe) this.renderPanel(); else this.renderLock();
  },
  unmount() {
    this.alive = false; stopTeacherMath(this); stopTeacherClans(this);
  },

  renderLock() {
    this.root.appendChild(h('div.mx-screen', {}, mathHeader(this.ctx, 'Zona del profesor', 'Solo para profes'),
      h('div.mx-panel.te-lock', {}, h('div', { style: { fontSize: '60px' } }, '🔒'), h('h2', {}, 'Esta zona es para profes'), h('p', {}, 'Se abre con una cuenta de profe de MultiGalaxia.'))));
  },

  /** Antes de salir de 🧮 Operaciones con cambios sin guardar: Guardar / Descartar / Cancelar. → true si se puede salir. */
  async leaveOps() {
    if (this.tab !== 'ops' || !mathDirty(this)) return true;
    const v = await askUnsaved(this.ctx, MATH_TEXT.unsavedLeave);
    if (v === 'cancel' || this.alive === false) return false;
    if (v === 'save') return saveMathNow(this);
    return true;
  },

  renderPanel() {
    const { ctx, root } = this;
    clear(root);
    const screen = h('div.mx-screen');
    screen.appendChild(mathHeader(ctx, 'Zona del profesor', 'Ajustes de matemáticas y seguimiento', {
      onBack: async () => { if (await this.leaveOps()) ctx.router.back(); },
    }));
    stopTeacherMath(this); stopTeacherClans(this);
    const tabs = [['ops', '🧮 Operaciones'], ['diff', '🎚️ Dificultad'], ['chests', '🎁 Cofres'], ['stats', '📊 Estadísticas'], ['events', '🎉 Eventos'], ...(abierto() ? [['online', '🌐 En línea'], ['clans', '🛡️ Clanes']] : []), ['data', '💾 Datos']];
    screen.appendChild(h('div.te-tabs', {}, tabs.map(([id, label]) => h(`button${this.tab === id ? '.on' : ''}`, { dataset: { tab: id }, onclick: async () => { ctx.audio?.play?.('click'); if (id !== this.tab && !(await this.leaveOps())) return; this.tab = id; this.renderPanel(); } }, label))));
    const body = h('div.mx-panel', { style: { borderTopLeftRadius: '0' } });
    ({ ops: () => tabMath(this, body), diff: () => this.tabDiff(body), chests: () => this.tabChests(body), stats: () => this.tabStats(body), events: () => tabEvents(this, body), online: () => pestanaEnLinea(this, body), clans: () => pestanaClanes(this, body, tabClans), data: () => this.tabData(body) })[this.tab]();
    screen.appendChild(body);
    root.appendChild(screen);
  },

  tabChests(body) {
    const { ctx } = this;
    const isOff = () => ctx.store.get().settings?.chestTimers === 'off';
    // El estado se muestra aquí mismo (un aviso flotante taparía las pestañas).
    const status = h('p.te-chest-status');
    const paint = () => {
      status.className = `te-chest-status${isOff() ? ' on' : ''}`;
      status.textContent = isOff() ? '✅ Modo clase activado: los cofres se abren al momento.' : '⏳ Los cofres tienen tiempo de apertura.';
    };
    paint();
    body.append(
      h('h2', {}, '🎁 Cofres'),
      h('div.te-chest-timers', {}, toggleEl('⏩ Cofres sin espera (modo clase)', isOff(), (v) => {
        ctx.audio?.play?.('click');
        ctx.chests?.setTimersMode?.(v ? 'off' : 'normal');
        paint();
      })),
      status,
      h('p.mx-dim', {}, 'Normalmente cada cofre tarda un rato en abrirse (de 15 minutos a 24 horas): su reloj empieza al ganarlo, los de los 4 huecos cuentan a la vez y al abrir uno su hueco queda libre. En modo clase todos los cofres están listos al momento: útil para sesiones cortas en el aula. Las monedas no se gastan.'),
      h('p.mx-dim', {}, 'El tutorial enseña igualmente el reloj de los cofres y las monedas con su cofre de práctica, y adelanta el tiempo solo: el alumno no tiene que esperar. Este ajuste se conserva al usar «Empezar de cero».'));
  },

  tabDiff(body) {
    const { ctx } = this;
    const locked = ctx.math.isDifficultyLocked();
    // Si la clase de este ordenador (o 🧮 Operaciones de este ordenador) fija algo, se dice aquí: nada de controles mudos.
    const info = ctx.math.getClassInfo?.() || {};
    const F = info.fixed || {};
    const fixed = F.diff || F.adapt || F.ans;
    // Lo que fija 🧮 Operaciones se ENSEÑA con candado (no como botón que no hace nada) y se cambia allí.
    const who = info.source === 'class' ? `clase ${info.code}` : 'tus clases';
    const fixedRow = (text) => h('p.te-diff-fixed', {}, `🔒 ${text} · Lo fija 🧮 Operaciones (${who}).`);
    const goOps = () => h('button.btn.btn-small.btn-blue.te-diff-goops', { type: 'button', onclick: () => { ctx.audio?.play?.('click'); this.tab = 'ops'; this.renderPanel(); } }, '🧮 Ir a Operaciones');
    const ANS_LABEL = { auto: 'Automática', choices: 'Opciones', keypad: 'Teclado' };
    // (filter: append(null) escribiría «null» en pantalla)
    body.append(...[
      fixed ? h('div.te-mc-inclass.te-diff-classnote', {}, h('span', {}, info.source === 'class' ? `Ahora manda la clase ${info.code} (🧮 Operaciones).` : 'Ahora mandan los ajustes de 🧮 Operaciones de tus clases.'), ' ', goOps()) : null,
      h('h2', {}, 'Dificultad general'),
      h('p.mx-dim', {}, 'Fácil: tablas 1, 2, 5 y 10, más tiempo, 3 opciones y pistas. Normal: tablas hasta el 6 y el 10. Difícil: todas las tablas y menos tiempo.'),
      F.diff ? fixedRow(`Dificultad: ${DIFF_LABEL[F.diff] || F.diff} (bloqueada para el alumno)`)
        : segEl(['easy', 'normal', 'hard'].map((d) => ({ value: d, label: DIFF_LABEL[d] })), ctx.math.getDifficulty(), (v) => { ctx.audio?.play?.('click'); ctx.math.setDifficulty(v, { force: true }); this.renderPanel(); }),
      h('div', { style: { height: '14px' } }),
      F.diff ? null : toggleEl('🔒 Bloquear la dificultad (el alumno no puede cambiarla)', locked, (v) => { ctx.audio?.play?.('click'); ctx.math.setDifficultyLocked(v); }),
      h('div', { style: { height: '10px' } }),
      F.adapt ? fixedRow(`Modo adaptativo: ${F.adapt === 'on' ? 'Sí' : 'No'}`)
        : toggleEl('🧠 Modo adaptativo (repite más los fallos y desbloquea tablas poco a poco)', ctx.math.isAdaptive(), (v) => { ctx.audio?.play?.('click'); ctx.math.setAdaptive(v); this.renderPanel(); }),
      h('h2', { style: { marginTop: '18px' } }, 'Forma de responder'),
      F.ans ? fixedRow(`Forma de responder: ${ANS_LABEL[F.ans] || F.ans}`)
        : segEl([{ value: 'auto', label: 'Automática' }, { value: 'choices', label: 'Opciones' }, { value: 'keypad', label: 'Teclado' }], ctx.math.getAnswerMode(), (v) => { ctx.audio?.play?.('click'); ctx.math.setAnswerMode(v); }),
      h('p.mx-dim', {}, 'Automática: opciones en combate y teclado en el entrenamiento.'),
      h('h2', { style: { marginTop: '18px' } }, 'Progreso adaptativo'),
      h('p', {}, `Nivel actual: ${ctx.math.getLevel()} · Tablas en juego: ${ctx.math.getUnlockedTables().join(', ')}`),
      h('button.btn.btn-small', { onclick: async () => {
        if (await ctx.ui.modal.confirm('Reiniciar nivel', '¿Volver al nivel 1? Las estadísticas se conservan.')) { ctx.store.update((s) => { s.math.level = 1; s.math.levelSince = 0; }); this.renderPanel(); }
      } }, 'Reiniciar nivel a 1')].filter(Boolean));
  },

  tabStats(body) {
    const { ctx } = this;
    const s = ctx.math.getStats();
    body.append(h('h2', {}, 'Resumen'),
      h('div.mx-row', {}, ...[['Respondidas', s.totals.answered], ['Aciertos', s.totals.correct], ['Fallos', s.totals.wrong], ['Precisión', pct(s.accuracy)], ['Tiempo medio', secs(s.avgMs)], ['Mejor racha', s.bestStreak], ['Nivel', s.level]]
        .map(([k, v]) => h('div.tr-sum-cell', {}, h('b', { style: { fontSize: '24px' } }, String(v)), k))));
    // Tabla por tablas
    const tbl = h('table.te-table', {}, h('thead', {}, h('tr', {}, ...['Tabla', 'Estado', 'Vistas', 'Precisión', 'Tiempo medio', 'Cobertura', 'Estrellas'].map((x) => h('th', {}, x)))),
      h('tbody', {}, Object.values(s.tables).map((t) => h('tr', {}, h('td', {}, `Tabla del ${t.table}`), h('td', {}, h(`span.te-status.mx-status-${t.status}`, {}, TABLE_STATUS_LABEL[t.status])),
        h('td', {}, String(t.seen)), h('td', {}, t.seen ? pct(t.accuracy) : '—'), h('td', {}, t.seen ? secs(t.avgMs) : '—'), h('td', {}, pct(t.coverage)), h('td', {}, starsEl(t.stars))))));
    body.append(h('h2', { style: { marginTop: '16px' } }, 'Por tablas'), h('div.te-scroll', {}, tbl));
    // Por operación (design/math_class/SPEC.md §7): sumas, restas, divisiones… además de las tablas.
    const opRows = opStatsRows(s.byType);
    body.append(h('h2.te-stats-ops-title', { style: { marginTop: '16px' } }, 'Por operación'),
      opRows.length ? h('div.te-scroll', {}, h('table.te-table.te-stats-ops', {}, h('thead', {}, h('tr', {}, ...['Operación', 'Vistas', 'Aciertos', 'Precisión', 'Tiempo medio'].map((x) => h('th', {}, x)))),
        h('tbody', {}, opRows.map((r) => h('tr', { dataset: { op: r.key } }, h('td', {}, r.label), h('td', {}, r.seen), h('td', {}, r.correct), h('td', {}, r.accuracy), h('td', {}, r.avgMs))))))
        : h('p.mx-dim', {}, NO_OP_STATS));
    // 2.0: Competitivo (contra Rivales IA). Solo si está desbloqueado; los trofeos no se tocan aquí.
    try {
      if (ctx.competitive?.enabled?.() && ctx.competitive.isUnlocked()) {
        const cs = ctx.competitive.state(); const ss = ctx.competitive.seasonStats();
        body.append(h('h2', { style: { marginTop: '16px' } }, '🏆 Competitivo (contra Rivales IA)'),
          h('div.mx-row', {}, ...[['Liga', ctx.competitive.division()?.name || '—'], ['Puntos', cs.points], ['Batallas (temporada)', ss.battles], ['Victorias (temporada)', ss.wins],
            ['Precisión mates (temporada)', ss.mathAccuracy == null ? '—' : `${ss.mathAccuracy}%`], ['Temporadas jugadas', cs.lifetime.seasonsPlayed]]
            .map(([k, v]) => h('div.tr-sum-cell', {}, h('b', { style: { fontSize: '20px' } }, String(v)), k))));
      }
    } catch { /* sin datos del Competitivo */ }
    // Mapa de calor 10×10
    const info = h('div.te-fact-info.mx-dim', {}, 'Toca una casilla para ver el detalle.');
    const facts = ctx.store.get().math.facts || {};
    // 12×12 si la clase (o este ordenador) usa las tablas 11 y 12, o ya hay respuestas de esas tablas; si no, 10×10.
    const mulOp = (ctx.math.getOperations?.() || []).find((o) => o.type === 'multiplication');
    const big = (mulOp?.custom?.tables || []).some((t) => t > 10) || Object.keys(facts).some((k) => { const m = /^mul:(\d+)x(\d+)$/.exec(k); return m && (Number(m[1]) > 10 || Number(m[2]) > 10); });
    const size = big ? 12 : 10;
    const heat = h('div.te-heat', big ? { style: { gridTemplateColumns: '34px repeat(12, minmax(26px, 1fr))', minWidth: '440px' } } : {}, h('div.hd', {}, '×'), ...Array.from({ length: size }, (_, i) => h('div.hd', {}, String(i + 1))));
    for (const row of ctx.math.getHeatmap(size)) {
      heat.appendChild(h('div.hd', {}, String(row[0].a)));
      for (const c of row) {
        const props = { title: `${c.a} × ${c.b}`, onclick: (e) => {
          heat.querySelectorAll('.sel').forEach((x) => x.classList.remove('sel')); e.currentTarget.classList.add('sel');
          const key = `mul:${Math.min(c.a, c.b)}x${Math.max(c.a, c.b)}`; const r = facts[key];
          info.textContent = r?.seen ? `${c.a} × ${c.b} = ${c.a * c.b} · vista ${r.seen} ${r.seen === 1 ? 'vez' : 'veces'} · ${r.correct} bien, ${r.wrong} mal · ${secs(r.totalMs / r.seen)} de media · caja ${r.box}/5` : `${c.a} × ${c.b} = ${c.a * c.b} · todavía sin practicar`;
        } };
        if (c.accuracy != null) { props['data-acc'] = ''; props.style = `--acc:${Math.round(c.accuracy * 100)}`; }
        heat.appendChild(h('div.c', props, c.seen ? String(c.seen) : ''));
      }
    }
    body.append(h('h2', { style: { marginTop: '16px' } }, 'Mapa de calor de multiplicaciones'), h('div.te-scroll', {}, heat),
      h('div.te-heat-scale', {}, 'Fallos', h('i'), 'Aciertos', h('span', {}, '· el número es cuántas veces se ha visto · gris = sin datos')), info);
    // Hechos con más fallos
    const rows = ctx.math.getFactStats().filter((r) => r.seen).sort((a, b) => (a.accuracy - b.accuracy) || (b.seen - a.seen)).slice(0, 25);
    body.append(h('h2', { style: { marginTop: '16px' } }, 'Operaciones con más dificultad'),
      rows.length ? h('div.te-scroll', {}, h('table.te-table', {}, h('thead', {}, h('tr', {}, ...['Operación', 'Tipo', 'Vistas', 'Bien', 'Mal', 'Precisión', 'Tiempo', 'Caja'].map((x) => h('th', {}, x)))),
        h('tbody', {}, rows.map((r) => h('tr', {}, h('td', {}, r.text), h('td', {}, TYPE_LABEL[r.type] || r.type), h('td', {}, String(r.seen)), h('td', {}, String(r.correct)), h('td', {}, String(r.wrong)), h('td', {}, pct(r.accuracy)), h('td', {}, secs(r.avgMs)), h('td', {}, `${r.box}/5`))))))
        : h('p.mx-dim', {}, 'Todavía no hay respuestas registradas.'));
    const recent = (ctx.store.get().math.history || []).slice(-15).reverse();
    if (recent.length) body.append(h('h2', { style: { marginTop: '16px' } }, 'Últimas respuestas'),
      h('div.mx-row', {}, recent.map((x) => h('span', { style: { background: x.ok ? 'rgba(63,209,107,.25)' : 'rgba(255,77,94,.25)', borderRadius: '10px', padding: '4px 10px', fontSize: '14px' } }, `${x.ok ? '✓' : '✕'} ${factText(x.k)} · ${secs(x.ms)} · ${x.ctx || ''}`))));
  },

  tabData(body) {
    const { ctx } = this;
    body.append(
      h('h2', {}, '📤 Exportar estadísticas'),
      h('p.mx-dim', {}, 'Descarga un archivo CSV (se abre con Excel, LibreOffice o Google Sheets) con el resumen, las tablas, cada operación y el historial.'),
      h('button.btn.btn-green', { onclick: () => { ctx.audio?.play?.('click'); downloadCsv(ctx.math.exportCsv()); ctx.ui.toast?.show('Archivo CSV descargado', { icon: '📄', type: 'success' }); } }, '⬇️ Descargar CSV'),
      h('div.mx-panel.te-danger', { style: { marginTop: '20px', boxShadow: 'none' } },
        h('h2', {}, '🗑️ Borrar estadísticas de mates'),
        h('p.mx-dim', {}, 'Borra aciertos, fallos, historial, rachas y nivel adaptativo. No afecta a cartas, monedas ni progreso del juego.'),
        h('button.btn.btn-red', { onclick: async () => {
          ctx.audio?.play?.('click');
          const ok = await ctx.ui.modal.confirm('¿Borrar estadísticas?', 'Se borrarán todas las estadísticas de matemáticas. Esta acción no se puede deshacer.', { peligro: true, okLabel: 'Sí, borrar', cancelLabel: 'Cancelar' });
          if (!ok || !this.alive) return;
          ctx.math.resetStats(); ctx.ui.toast?.show('Estadísticas borradas', { icon: '🗑️' }); this.renderPanel();
        } }, 'Borrar estadísticas')));
  },
};

function downloadCsv(text) {
  const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const d = new Date(); const pad = (n) => String(n).padStart(2, '0');
  const a = document.createElement('a');
  a.href = url; a.download = `estadisticas-mates-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
