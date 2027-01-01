// Zona del profesor › 🧮 Operaciones (design/math_class/SPEC.md §6): editor de ajustes de matemáticas POR CLASE (en el
// servidor, classMath/$code) o de «Este ordenador (sin clase)» (save.math.settings.deviceMath). El mismo editor y el mismo
// formato para las dos cosas. Sustituye a la antigua lista local de operaciones (que sigue viva por dentro: guardar en
// «Este ordenador» mantiene los operationOverrides para versiones antiguas).
import { h } from '../dom.js';
import { segEl, toggleEl } from '../components/mathPrompt.js';
import { onlineConfigInfo, ensureTeacher, teacherClasses } from '../onlineClient.js';
import { usesDefaultPin, pinGateBlock } from './teacherClans.js';
import {
  OP_KEYS, OP_NAMES, CONTEXTS, CONTEXT_BITS, BATTLE_CONTEXTS, P_FIELDS, MENTAL_LIST, CMB_FORMS, WP_TEMPLATES, DENOMINATORS,
  defaultClassMath, normalizeClassMath, contentOpsByKey, customFromPreset, isLong, sameDoc, fullMask,
} from '../../math/classMath.js';
import { previewQuestions } from '../../math/classMathPreview.js';
import {
  MATH_TEXT as T, OP_ICON, CONTEXT_CHIP, LEVEL_LABEL, WEIGHT_LABEL, MENTAL_LABEL, CMB_LABEL, WP_LABEL, CARRY_LABEL, TIME_CHOICES,
  rowSummary, battleHasOps, validateForSave, classOptionLabel, className, savedLine, copyResultText,
} from './teacherMathView.js';

const sfx = (ctx, n) => { try { ctx.audio?.play?.(n); } catch { /* nada */ } };
const svc = () => import('../../net/classMathService.js');
const LAST_KEY = 'mr_teacher_math_target';
const clone = (o) => JSON.parse(JSON.stringify(o));
const stripMeta = (d) => { if (!d) return d; const { rev, at, by, ...rest } = d; return rest; };
const range = (a, b) => { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; };
const lastTarget = () => { try { return localStorage.getItem(LAST_KEY) || 'device'; } catch { return 'device'; } };
const saveTarget = (t) => { try { localStorage.setItem(LAST_KEY, t); } catch { /* modo privado */ } };

/** Documento de «Este ordenador»: deviceMath si lo hay; si no, el del juego con los operationOverrides de siempre. */
export function deviceDocOf(save, content) {
  const ms = save?.math?.settings || {};
  if (ms.deviceMath) { const r = normalizeClassMath(ms.deviceMath, content); if (r.ok) return stripMeta(r.doc); }
  const d = defaultClassMath(content);
  const byKey = contentOpsByKey(content);
  for (const k of OP_KEYS) {
    const op = byKey[k]; const ov = op ? ms.operationOverrides?.[op.id] : null;
    if (!ov || !d.ops[k]) continue;
    if (typeof ov.enabled === 'boolean') d.ops[k].on = ov.enabled;
    if (['easy', 'normal', 'hard'].includes(ov.difficulty)) d.ops[k].lv = ov.difficulty;
  }
  return d;
}

/** Para teacher.js: ¿hay cambios sin guardar en el editor? */
export const mathDirty = (screen) => !!screen.mathState?.dirty?.();
/** Para teacher.js: guarda lo que haya en pantalla. → true si se guardó. */
export const saveMathNow = (screen) => screen.mathState?.save?.() ?? Promise.resolve(true);
/** Para teacher.js: deja de escuchar la clase (al cambiar de pestaña o salir). */
export function stopTeacherMath(screen) {
  const S = screen.mathState;
  if (!S) return;
  try { S.off?.(); } catch { /* nada */ }
  S.off = null; S.dirty = null; S.save = null;
  screen.mathToken = (screen.mathToken || 0) + 1;
}

/** Pregunta con tres botones → 'save' | 'discard' | 'cancel'. */
export function askUnsaved(ctx, text) {
  return new Promise((resolve) => ctx.ui.modal.open({
    title: '💾 Cambios sin guardar', content: text, onClose: (v) => resolve(v || 'cancel'),
    actions: [{ label: 'Cancelar', value: 'cancel' }, { label: 'Descartar', value: 'discard', className: 'btn-red' }, { label: 'Guardar', primary: true, value: 'save' }],
  }));
}

/** Pestaña 🧮 Operaciones. screen = pantalla teacher (this). */
export function tabMath(screen, body) {
  const { ctx } = screen;
  stopTeacherMath(screen);
  const token = (screen.mathToken = (screen.mathToken || 0) + 1);
  const alive = () => screen.alive !== false && screen.tab === 'ops' && screen.mathToken === token;
  const toast = (t, icon = 'ℹ️', type = 'info', duration) => ctx.ui.toast?.show(t, { icon, type, ...(duration ? { duration } : {}) });
  const S = (screen.mathState = {
    target: lastTarget(), classes: null, src: 'none', moderating: false, fb: null, myUid: null, connErr: false,
    doc: null, base: null, baseRev: 0, hasDoc: false, at: 0, by: null, status: 'ready', error: null, readOnly: false,
    remote: null, saving: false, notice: null, warnings: [], open: screen.mathOpen || (screen.mathOpen = new Set()), off: null, tok: 0, exampleSeed: 1,
  });
  const isClass = () => S.target !== 'device';
  const cls = () => (S.classes || []).find((c) => c.code === S.target) || { code: S.target, label: '' };
  S.dirty = () => !!S.doc && !!S.base && !sameDoc(S.doc, S.base) && !S.readOnly;

  const wrap = h('div.te-mc');
  body.append(wrap);

  // ------------------------------------------------------------------------------------------------ estado
  const setDoc = (d) => { const r = normalizeClassMath(d, ctx.content); S.doc = r.ok ? stripMeta(r.doc) : defaultClassMath(ctx.content); S.warnings = r.warnings || []; };
  const setFromRaw = (raw) => {
    const r = raw ? normalizeClassMath(raw, ctx.content) : null;
    if (r?.ok) { S.base = stripMeta(r.doc); S.baseRev = Number(raw.rev) || 0; S.hasDoc = true; S.at = Number(raw.at) || 0; S.by = typeof raw.by === 'string' ? raw.by : null; }
    else { S.base = defaultClassMath(ctx.content); S.baseRev = 0; S.hasDoc = false; S.at = 0; S.by = null; }
    S.doc = clone(S.base); S.warnings = []; S.remote = null;
  };
  const loadDevice = () => {
    try { S.off?.(); } catch { /* nada */ }
    S.off = null; S.status = 'ready'; S.error = null; S.readOnly = false; S.notice = null; S.remote = null;
    S.base = deviceDocOf(ctx.store.get(), ctx.content); S.doc = clone(S.base); S.warnings = []; S.hasDoc = false; S.at = 0;
  };
  const change = (fn) => {
    if (S.readOnly) return;
    const d = clone(S.doc); fn(d); setDoc(d); paint();
  };
  const setOp = (key, patch) => change((d) => Object.assign(d.ops[key], patch));
  const setP = (key, patch) => change((d) => { d.ops[key].p = { ...(d.ops[key].p || {}), ...patch }; });

  // ------------------------------------------------------------------------------------------------ red
  const loadClasses = async () => {
    const local = teacherClasses().map((c) => ({ code: c.code, label: c.label || '', closed: !!c.closed, mine: true }));
    if (!onlineConfigInfo(ctx).config) { S.classes = []; S.src = 'none'; return; }
    try {
      const t = await ensureTeacher(ctx);
      S.fb = t.session.fb; S.myUid = t.session.fb?.uid || null; S.moderating = t.moderating; S.connErr = false;
      if (t.moderating) {
        try { S.classes = await (await import('../../net/accountService.js')).listClasses(S.fb); S.src = 'server'; return; } catch { /* lista local */ }
      }
      S.classes = local; S.src = 'local';
    } catch { S.classes = local; S.src = 'local'; S.connErr = true; }
  };
  const startWatch = async (code) => {
    try { S.off?.(); } catch { /* nada */ }
    S.off = null;
    const m = await svc();
    if (!alive() || S.target !== code || !S.fb) return;
    S.off = m.watchClassMath(S.fb, code, ({ raw, rev }) => {
      if (!alive() || S.target !== code) return;
      if (rev === S.baseRev || (raw?.by && raw.by === S.myUid && S.saving)) return;   // lo mío (o el eco al guardar)
      if (raw && rev < S.baseRev) return;
      if (!S.dirty()) {
        const had = S.hasDoc;
        setFromRaw(raw); paint();
        if (raw || had) toast(T.updatedRemote, '🔄', 'info', 4000);
      } else { S.remote = { raw, rev }; paint(); }
    }, () => {});
  };
  const loadClass = async () => {
    const code = S.target;
    const tok = ++S.tok;
    try { S.off?.(); } catch { /* nada */ }
    S.off = null; S.status = 'loading'; S.error = null; S.notice = null; S.remote = null; paint();
    if (usesDefaultPin(ctx)) { S.status = 'pin'; paint(); return; }
    try {
      if (!S.fb) { const t = await ensureTeacher(ctx); S.fb = t.session.fb; S.myUid = t.session.fb?.uid || null; S.moderating = t.moderating; }
      const m = await svc();
      const { raw } = await m.readClassMath(S.fb, code);
      if (!alive() || tok !== S.tok) return;
      setFromRaw(raw);
      S.readOnly = !(S.moderating || cls().mine || teacherClasses().some((c) => c.code === code));
      S.status = 'ready';
      paint();
      startWatch(code);
    } catch (e) {
      if (!alive() || tok !== S.tok) return;
      S.status = 'error'; S.error = e?.code === 'rules-outdated' ? 'rules-outdated' : 'network';
      paint();
    }
  };
  const selectTarget = async (t) => {
    if (t === S.target) return;
    if (S.dirty()) {
      const v = await askUnsaved(ctx, T.unsavedSwitch(isClass() ? className(cls()) : T.device));
      if (!alive()) return;
      if (v === 'cancel') { paint(); return; }
      if (v === 'save' && !(await save())) { paint(); return; }
    }
    S.target = t; saveTarget(t);
    if (t === 'device') { loadDevice(); paint(); } else loadClass();
  };

  // ------------------------------------------------------------------------------------------------ acciones
  async function save() {
    if (S.readOnly || S.saving) return false;
    const v = validateForSave(S.doc);
    if (!v.ok) { sfx(ctx, 'error'); toast(v.reason, '⚠️', 'warn'); return false; }
    if (!isClass()) {
      const r = ctx.math.setDeviceMath(S.doc);
      if (!r?.ok) { sfx(ctx, 'error'); toast('Esos ajustes no son válidos. Revisa los valores.', '⚠️', 'warn'); return false; }
      S.base = clone(S.doc); sfx(ctx, 'correct'); toast(T.savedDevice, '💾', 'success'); paint();
      return true;
    }
    const code = S.target;
    S.saving = true; S.notice = null; paint();
    try {
      const m = await svc();
      const { rev } = await m.saveClassMath(S.fb, code, S.doc, { baseRev: S.baseRev, content: ctx.content });
      S.baseRev = rev; S.base = clone(S.doc); S.hasDoc = true; S.at = Date.now(); S.by = S.myUid; S.remote = null;
      sfx(ctx, 'correct'); toast(T.savedClass(className(cls())), '✅', 'success', 4500);
      return true;
    } catch (e) {
      if (e?.code === 'conflict') {
        S.saving = false;
        const choice = await new Promise((resolve) => ctx.ui.modal.open({
          title: '⚠️ Cambios de otro ordenador', content: T.conflict, className: 'te-mc-conflict', onClose: (x) => resolve(x || 'cancel'),
          actions: [{ label: 'Ver los nuevos', value: 'theirs' }, { label: 'Guardar los míos', primary: true, value: 'mine' }],
        }));
        if (!alive()) return false;
        if (choice === 'mine') { S.baseRev = e.current?.rev || 0; return save(); }
        if (choice === 'theirs') { setFromRaw(e.current?.raw || null); paint(); }
        return false;
      }
      sfx(ctx, 'error');
      S.notice = e?.code === 'rules-outdated' ? T.rulesOutdated : e?.code === 'no-permission' ? T.readOnly : e?.code === 'no-class' ? 'Esa clase ya no existe.' : 'No se pudo guardar (revisa la conexión) y prueba otra vez.';
      if (e?.code === 'no-permission') S.readOnly = true;
      return false;
    } finally { S.saving = false; if (alive()) paint(); }
  }
  S.save = save;

  const preview = () => {
    sfx(ctx, 'click');
    const list = h('ol.te-mc-examples');
    const fill = () => {
      const { items, warnings } = previewQuestions(ctx.content, S.doc, { n: 5, seed: (Date.now() ^ (S.exampleSeed++ * 7919)) >>> 0, context: null });
      list.replaceChildren(...(items.length ? items.map((it) => h('li', {}, h('b', {}, `${it.text} = ${it.answer}`), h('span.mx-dim', {}, ` (${it.opLabel})`)))
        : [h('li.te-mc-none', {}, T.previewNone)]),
      ...warnings.filter((w) => w.key).map((w) => h('li.te-mc-warnli', {}, `⚠️ ${w.text}`)));
    };
    fill();
    ctx.ui.modal.open({ title: T.previewTitle, className: 'te-mc-preview', content: h('div', {}, h('p.mx-dim', {}, 'Con lo que hay ahora en pantalla (aunque no esté guardado):'), list),
      actions: [{ label: '🎲 Otros 5', className: 'te-mc-more', onClick: () => { fill(); return false; } }, { label: 'Cerrar', primary: true }] });
  };
  const reset = async () => {
    sfx(ctx, 'click');
    if (!(await ctx.ui.modal.confirm('↺ Valores por defecto', T.resetAsk, { okLabel: 'Sí, restablecer', cancelLabel: 'Cancelar' })) || !alive()) return;
    setDoc(defaultClassMath(ctx.content)); S.open.clear(); paint();
  };
  const copy = async () => {
    sfx(ctx, 'click');
    const others = (S.classes || []).filter((c) => c.code !== S.target);
    if (!others.length) { toast(T.noOtherClasses, 'ℹ️'); return; }
    if (!validateForSave(S.doc).ok) { toast(T.noneOn, '⚠️', 'warn'); return; }
    if (S.dirty()) {
      const ok = await ctx.ui.modal.confirm('💾 Cambios sin guardar', `Tienes cambios sin guardar en ${className(cls())}. ¿Guardarlos también aquí antes de copiar?`, { okLabel: 'Sí, guardar', cancelLabel: 'No, solo copiar' });
      if (!alive()) return;
      if (ok && !(await save())) return;
    }
    const boxes = others.map((c) => { const i = h('input', { type: 'checkbox', value: c.code }); return { c, i, el: h('label.te-mc-copyrow', {}, i, h('span', {}, classOptionLabel(c))) }; });
    const chosen = await new Promise((resolve) => ctx.ui.modal.open({
      title: '📋 Copiar ajustes a otra clase', className: 'te-mc-copy',
      content: h('div', {}, h('p.mx-dim', {}, `Se copian los ajustes que ves ahora de ${className(cls())}. Lo que tuvieran esas clases se sustituye.`), h('div.te-mc-copylist', {}, boxes.map((b) => b.el))),
      onClose: (v) => resolve(v === true ? boxes.filter((b) => b.i.checked).map((b) => b.c.code) : null),
      actions: [{ label: 'Cancelar', value: false }, { label: '📋 Copiar', primary: true, value: true }],
    }));
    if (!chosen || !alive()) return;
    if (!chosen.length) { toast('No has elegido ninguna clase.', 'ℹ️'); return; }
    const m = await svc();
    const res = await m.copyClassMath(S.fb, S.doc, chosen, { content: ctx.content });
    if (!alive()) return;
    const allOk = res.every((r) => r.ok);
    sfx(ctx, allOk ? 'correct' : 'error');
    S.notice = copyResultText(res, S.classes); paint();
    toast(S.notice, allOk ? '📋' : '⚠️', allOk ? 'success' : 'warn', 5000);
  };
  const remove = async () => {
    sfx(ctx, 'click');
    if (!(await ctx.ui.modal.confirm('🗑️ Dejar de usar ajustes de clase', T.removeAsk(className(cls())), { okLabel: 'Sí, quitar', cancelLabel: 'Cancelar' })) || !alive()) return;
    try {
      const m = await svc();
      await m.removeClassMath(S.fb, S.target);
      setFromRaw(null); paint();
      toast(T.removed, '🗑️', 'success');
    } catch (e) { sfx(ctx, 'error'); toast(e?.message || 'No se pudo quitar.', '⚠️', 'warn'); }
  };

  // ------------------------------------------------------------------------------------------------ controles
  const field = (label, ...ctrl) => h('div.te-mc-field', {}, h('div.te-mc-label', {}, label), h('div.te-mc-ctrl', {}, ...ctrl));
  const opts = (list) => list.map(([value, label]) => ({ value, label }));
  const select = (choices, value, onChange, aria) => {
    const all = choices.some(([v]) => v === value) ? choices : [...choices, [value, String(value)]].sort((a, b) => a[0] - b[0]);
    const s = h('select.te-select.te-mc-select', { 'aria-label': aria }, all.map(([v, l]) => h('option', { value: String(v) }, l)));
    s.value = String(value);
    s.addEventListener('change', () => { sfx(ctx, 'click'); onChange(Number(s.value)); });
    return s;
  };
  /** Botones de selección múltiple sobre una máscara (bit = número o índice). Nunca deja la máscara vacía. */
  const chips = (items, mask, onMask, { cls: extra = '' } = {}) => h(`div.te-mc-chips${extra}`, {}, items.map(({ bit, label }) => {
    const on = !!((mask >> bit) & 1);
    return h(`button.te-mc-chip${on ? '.on' : ''}`, { type: 'button', 'aria-pressed': String(on), dataset: { bit: String(bit) }, onclick: () => {
      const next = mask ^ (1 << bit);
      if (!next) { sfx(ctx, 'error'); toast('Al menos una', 'ℹ️'); return; }
      sfx(ctx, 'click'); onMask(next);
    } }, label);
  }));
  const numItems = (list) => list.map((n) => ({ bit: n, label: String(n) }));
  const namedItems = (names, labels) => names.map((n, i) => ({ bit: i, label: labels[n] || n }));
  const digitSeg = (value, onChange, max = 4) => segEl(range(1, max).map((n) => ({ value: n, label: n === 1 ? '1 cifra' : `${n} cifras` })), value, (v) => { sfx(ctx, 'click'); onChange(v); });
  const carrySeg = (value, onChange) => segEl(opts([[0, CARRY_LABEL[0]], [1, CARRY_LABEL[1]], [2, CARRY_LABEL[2]]]), value, (v) => { sfx(ctx, 'click'); onChange(v); });
  const tableQuick = (key, field = 't') => h('div.te-mc-quick', {},
    h('button.btn.btn-small', { type: 'button', onclick: () => { sfx(ctx, 'click'); setP(key, { [field]: fullMask(P_FIELDS[key][field]) }); } }, 'Todas'),
    h('button.btn.btn-small', { type: 'button', onclick: () => { sfx(ctx, 'click'); setP(key, { [field]: range(1, 10).reduce((m, n) => m | (1 << n), 0) }); } }, '1–10'));

  function customFields(key, p) {
    const set = (patch) => setP(key, patch);
    switch (key) {
      case 'mul': return [
        field('Primer número', segEl(opts([[1, '1 cifra (tablas)'], [2, '2 cifras'], [3, '3 cifras']]), p.a, (v) => { sfx(ctx, 'click'); set({ a: v }); })),
        field('Multiplicador', segEl(opts([[1, '1 cifra'], [2, '2 cifras']]), p.b, (v) => { sfx(ctx, 'click'); set({ b: v }); })),
        p.a === 1 || p.b === 1 ? field('¿Qué tablas?', chips(numItems(range(1, 12)), p.t, (m) => set({ t: m }), { cls: '.te-mc-tables' }), tableQuick('mul'),
          p.a >= 2 ? h('small.mx-dim', {}, 'Con números de varias cifras se usan las tablas del 2 al 9 que elijas.') : null) : null,
        p.a === 1 && p.b === 1 ? field('Multiplicar hasta el…', select(range(1, 12).map((n) => [n, `× ${n}`]), p.f, (v) => set({ f: v }), 'Multiplicar hasta el')) : null,
        p.a >= 2 && p.b === 1 ? field('Llevadas', carrySeg(p.c, (v) => set({ c: v }))) : null,
      ];
      case 'add': return [
        field('Cifras del primer número', digitSeg(p.a, (v) => set({ a: v }))),
        field('Cifras del segundo número', digitSeg(p.b, (v) => set({ b: v }))),
        field('Llevadas', carrySeg(p.c, (v) => set({ c: v }))),
        field('Resultado máximo', select([[0, 'Sin límite'], [20, '20'], [50, '50'], [100, '100'], [200, '200'], [500, '500'], [1000, '1000'], [2000, '2000'], [5000, '5000'], [10000, '10 000']], p.max, (v) => set({ max: v }), 'Resultado máximo')),
      ];
      case 'sub': return [
        field('Cifras del número de arriba', digitSeg(p.a, (v) => set({ a: v, b: Math.min(p.b, v) }))),
        field('Cifras del número que restas', digitSeg(Math.min(p.b, p.a), (v) => set({ b: v }), p.a)),
        p.a > 1 ? field('Llevadas', carrySeg(p.c, (v) => set({ c: v }))) : h('small.mx-dim', {}, 'Con números de una cifra no hay llevadas.'),
        h('small.mx-dim', {}, 'Las restas nunca dan un resultado negativo.'),
      ];
      case 'div': return [
        field('Tipo', segEl(opts([[0, 'Por tablas (56 ÷ 8)'], [2, 'Dividendo de 2 cifras (84 ÷ 4)'], [3, 'Dividendo de 3 cifras (126 ÷ 6)']]), p.k, (v) => { sfx(ctx, 'click'); set({ k: v }); })),
        field('¿Entre qué números?', chips(numItems(range(2, 12)), p.t, (m) => set({ t: m }), { cls: '.te-mc-tables' }),
          p.k ? h('small.mx-dim', {}, 'Con dividendos de varias cifras se usan los divisores del 2 al 9 que elijas.') : null),
        p.k === 0 ? field('Resultado hasta…', select(range(1, 12).map((n) => [n, String(n)]), p.q, (v) => set({ q: v }), 'Resultado hasta')) : null,
        h('small.mx-dim', {}, 'Las divisiones siempre son exactas.'),
      ];
      case 'men': return [
        field('¿Qué cálculos?', chips(namedItems(MENTAL_LIST, MENTAL_LABEL), p.k, (m) => set({ k: m }))),
        field('Números hasta…', select([[20, '20'], [50, '50'], [100, '100'], [200, '200'], [500, '500'], [1000, '1000']], p.max, (v) => set({ max: v }), 'Números hasta')),
      ];
      case 'cmb': return [
        field('¿Qué formas?', chips(namedItems(CMB_FORMS, CMB_LABEL), p.f, (m) => set({ f: m }))),
        field('¿Qué tablas?', chips(numItems(range(1, 12)), p.t, (m) => set({ t: m }), { cls: '.te-mc-tables' }), tableQuick('cmb')),
        field('Multiplicar hasta el…', select(range(2, 10).map((n) => [n, `× ${n}`]), p.m, (v) => set({ m: v }), 'Multiplicar hasta el')),
        field('Número que se suma o resta, hasta…', select([[5, '5'], [9, '9'], [10, '10'], [20, '20'], [50, '50'], [99, '99']], p.s, (v) => set({ s: v }), 'Número que se suma o resta')),
      ];
      case 'fra': return [
        field('Denominadores', chips(DENOMINATORS.map((n) => ({ bit: n, label: String(n) })), p.d, (m) => set({ d: m }))),
        field('', toggleEl('Solo fracciones de numerador 1 (1/4 de 20)', p.u, (v) => { sfx(ctx, 'click'); set({ u: v }); })),
        field('Cantidad hasta … veces el denominador', select(range(2, 20).map((n) => [n, String(n)]), p.g, (v) => set({ g: v }), 'Cantidad hasta')),
      ];
      case 'dec': return [
        field('Decimales', segEl(opts([[1, 'Décimas (2,5)'], [2, 'Centésimas (2,75)']]), p.n, (v) => { sfx(ctx, 'click'); set({ n: v }); })),
        field('Parte entera hasta…', select([[1, '1'], [2, '2'], [5, '5'], [10, '10'], [20, '20'], [50, '50'], [100, '100']], p.max, (v) => set({ max: v }), 'Parte entera hasta')),
        field('', toggleEl('También restas', p.s, (v) => { sfx(ctx, 'click'); set({ s: v }); })),
      ];
      case 'wp': return [
        field('¿Qué problemas?', chips(namedItems(WP_TEMPLATES, WP_LABEL), p.k, (m) => set({ k: m }))),
        field('¿Qué tablas?', chips(numItems(range(1, 12)), p.t, (m) => set({ t: m }), { cls: '.te-mc-tables' }), tableQuick('wp')),
        field('Multiplicar hasta el…', select(range(2, 10).map((n) => [n, `× ${n}`]), p.m, (v) => set({ m: v }), 'Multiplicar hasta el')),
        field('Números de las sumas y restas hasta…', select([[10, '10'], [20, '20'], [50, '50'], [100, '100'], [200, '200'], [500, '500'], [999, '999']], p.s, (v) => set({ s: v }), 'Números de las sumas y restas')),
      ];
      default: return [];
    }
  }

  /** Una pregunta de ejemplo de esta operación con sus números (solo ella activa, en cualquier sitio). */
  // «🌐 Ir a Online»: como las pestañas, pregunta antes si hay cambios sin guardar (no se pierden sin avisar).
  const goOnline = async () => {
    sfx(ctx, 'click');
    if (typeof screen.leaveOps === 'function' && !(await screen.leaveOps())) return;
    screen.tab = 'online'; screen.renderPanel();
  };

  const exampleOf = (key) => {
    try {
      const d = clone(S.doc);
      for (const k of Object.keys(d.ops)) d.ops[k].on = k === key;
      d.ops[key].in = 255; d.ops[key].fb = true;
      const it = previewQuestions(ctx.content, d, { n: 1, seed: 7 + key.length * 131 + S.exampleSeed, context: null }).items[0];
      return it ? `Ejemplo: ${it.text}` : '';
    } catch { return ''; }
  };

  const battleAsk = async (key) => {
    sfx(ctx, 'click');
    const ok = await new Promise((resolve) => ctx.ui.modal.open({ title: T.battleAskTitle, content: T.battleAskText, className: 'te-mc-battleask', onClose: (v) => resolve(v === true),
      actions: [{ label: 'Mejor no', value: false }, { label: 'Sí, también en la batalla', primary: true, value: true }] }));
    if (ok && alive()) setOp(key, { fb: true });
  };

  function opRow(key) {
    const e = S.doc.ops[key];
    const open = S.open.has(key);
    const long = isLong(key, e.p || null);
    const head = h('div.te-mc-op-head', {},
      h('span.te-mc-op-icon', { 'aria-hidden': 'true' }, OP_ICON[key]),
      h('div.te-mc-op-text', {}, h('b.te-mc-op-name', {}, OP_NAMES[key]), h('small.te-mc-op-sum', {}, rowSummary(key, e))),
      h('div.te-mc-op-ctrl', {},
        toggleEl(e.on ? 'Activada' : 'Desactivada', e.on, (v) => { sfx(ctx, 'click'); setOp(key, { on: v }); }),
        h('button.btn.btn-small.te-mc-adjust', { type: 'button', 'aria-expanded': String(open), onclick: () => { sfx(ctx, 'click'); if (open) S.open.delete(key); else S.open.add(key); paint(); } }, open ? '▲ Cerrar' : '⚙️ Ajustar')));
    if (!open) return h(`div.te-mc-op${e.on ? '' : '.off'}`, { dataset: { key } }, head);
    const battleLocked = long && !e.fb;
    const where = h('div.te-mc-chips.te-mc-where', {}, CONTEXTS.map((c) => {
      const bit = CONTEXT_BITS[c]; const on = !!(e.in & bit); const locked = battleLocked && BATTLE_CONTEXTS.includes(c);
      return h(`button.te-mc-chip${on && !locked ? '.on' : ''}${locked ? '.locked' : ''}`, { type: 'button', 'aria-pressed': String(on && !locked), dataset: { ctx: c }, onclick: () => {
        if (locked) { battleAsk(key); return; }
        sfx(ctx, 'click'); setOp(key, { in: e.in ^ bit });
      } }, `${CONTEXT_CHIP[c]}${locked ? ' 🔒' : ''}`);
    }));
    const body2 = h('div.te-mc-op-body', {},
      field('¿Cuánto sale?', segEl(opts([[1, WEIGHT_LABEL[1]], [2, WEIGHT_LABEL[2]], [3, WEIGHT_LABEL[3]]]), e.w, (v) => { sfx(ctx, 'click'); setOp(key, { w: v }); })),
      field('¿Dónde sale?', where,
        battleLocked ? h('div.te-mc-lock', {}, h('small', {}, T.longLock), h('button.btn.btn-small.te-mc-battle', { type: 'button', onclick: () => battleAsk(key) }, 'Sí, también en la batalla')) : null,
        long && e.fb ? h('div.te-mc-lock', {}, h('small.te-mc-forced', {}, T.longForced), h('button.btn.btn-small.te-mc-nobattle', { type: 'button', onclick: () => { sfx(ctx, 'click'); setOp(key, { fb: false }); } }, 'Quitar de la batalla')) : null,
        !(e.in & 255) ? h('small.te-mc-warntxt', {}, '⚠️ No sale en ningún sitio.') : null),
      field('Dificultad', segEl(['free', 'easy', 'normal', 'hard'].map((v) => ({ value: v, label: LEVEL_LABEL[v] })), e.lv, (v) => { sfx(ctx, 'click'); setOp(key, { lv: v }); })),
      field('Tiempo', select(TIME_CHOICES.map((s) => [s, s ? `${s} s` : 'Automático']), e.time, (v) => setOp(key, { time: v }), 'Tiempo por pregunta'),
        long && e.time && e.time < 15 ? h('small.te-mc-warntxt', {}, `⚠️ ${T.shortTime}`) : null),
      field('Números', segEl(opts([['level', 'Como el nivel de dificultad (recomendado)'], ['custom', 'Personalizar']]), e.p ? 'custom' : 'level', (v) => {
        sfx(ctx, 'click');
        if (v === 'level') { change((d) => { delete d.ops[key].p; }); return; }
        const op = contentOpsByKey(ctx.content)[key];
        const diff = e.lv !== 'free' ? e.lv : S.doc.g.diff !== 'free' ? S.doc.g.diff : (ctx.math.getDifficulty?.() || 'normal');
        setP(key, customFromPreset(key, op, diff) || {});
      })),
      e.p ? h('div.te-mc-custom', {}, customFields(key, e.p)) : null,
      h('p.te-mc-example', {}, exampleOf(key)),
      key === 'mul' && !e.on ? h('small.mx-dim', {}, T.mulOff) : null);
    return h(`div.te-mc-op.open${e.on ? '' : '.off'}`, { dataset: { key } }, head, body2);
  }

  // ------------------------------------------------------------------------------------------------ pintar
  function paint() {
    if (!alive()) return;
    const parts = [h('h2', {}, T.title)];
    // Selector «¿Qué clase?»
    const sel = h('select.te-select.te-mc-class', { 'aria-label': T.whichClass },
      h('option', { value: 'device' }, T.device),
      ...(S.classes || []).map((c) => h('option', { value: c.code }, classOptionLabel(c))));
    if (isClass() && S.classes && !S.classes.some((c) => c.code === S.target)) sel.append(h('option', { value: S.target }, S.target));
    sel.value = S.target;
    sel.addEventListener('change', () => { sfx(ctx, 'click'); selectTarget(sel.value); });
    parts.push(h('div.te-mc-which', {}, h('label.te-mc-label', {}, T.whichClass), sel,
      S.classes === null ? h('small.mx-dim.te-mc-loading', {}, T.loadingClasses) : null));
    if (S.src === 'none' && S.classes) parts.push(h('div.te-mc-note', {}, h('p', {}, T.noOnline),
      h('button.btn.btn-small.btn-blue.te-mc-goonline', { type: 'button', onclick: goOnline }, '🌐 Ir a Online')));
    else if (S.src === 'local' && !S.moderating && S.classes) parts.push(h('p.mx-dim.te-mc-note', {}, S.connErr ? 'No se pudo conectar con el servidor: aquí están las clases creadas en este ordenador.' : T.needKey));

    // Estado
    if (!isClass()) {
      const info = ctx.math.getClassInfo?.();
      parts.push(h('div.te-mc-status', { dataset: { kind: 'device' } }, h('p', {}, T.deviceStatus),
        info?.active ? h('p.te-mc-inclass', {}, T.deviceInClass(info.code)) : null));
    } else if (S.status === 'pin') {
      parts.push(pinGateBlock(ctx, T.pinGate, () => loadClass()));
      wrap.replaceChildren(...parts); return;
    } else if (S.status === 'loading') {
      parts.push(h('p.mx-dim.te-mc-status', { dataset: { kind: 'loading' } }, T.loadingClass));
      wrap.replaceChildren(...parts); return;
    } else if (S.status === 'error') {
      const old = S.error === 'rules-outdated';
      parts.push(h(`div.te-mc-error${old ? '.te-mc-oldrules' : ''}`, { dataset: { error: S.error } }, h('p', {}, old ? T.rulesOutdated : T.offline(className(cls()))),
        h('div.mx-row', {}, ...(old ? [
          h('button.btn.btn-small.btn-blue', { type: 'button', onclick: goOnline }, '🌐 Ir a Online'),
          h('button.btn.btn-small.te-mc-retry', { type: 'button', onclick: () => { sfx(ctx, 'click'); loadClass(); } }, '🔄 Ya las he pegado'),
        ] : [
          h('button.btn.btn-small.te-mc-retry', { type: 'button', onclick: () => { sfx(ctx, 'click'); loadClass(); } }, '🔄 Reintentar'),
          h('button.btn.btn-small', { type: 'button', onclick: () => selectTarget('device') }, '💻 Usar los de este ordenador'),
        ]))));
      wrap.replaceChildren(...parts); return;
    } else {
      const line = savedLine(S.at, S.by, S.myUid);
      parts.push(h('div.te-mc-status', { dataset: { kind: 'class' } }, h('p', {}, T.classStatus(className(cls()))),
        S.hasDoc ? (line ? h('p.mx-dim.te-mc-saved', {}, line) : null) : h('p.te-mc-nodoc', {}, T.classNoDoc)));
      if (S.readOnly) parts.push(h('p.te-mc-readonly', {}, T.readOnly));
    }
    if (S.remote) {
      parts.push(h('div.te-mc-remote', {}, h('p', {}, T.remoteBand),
        h('div.mx-row', {},
          h('button.btn.btn-small.btn-blue.te-mc-seenew', { type: 'button', onclick: () => { sfx(ctx, 'click'); setFromRaw(S.remote.raw); paint(); } }, 'Ver los nuevos'),
          h('button.btn.btn-small.te-mc-keepmine', { type: 'button', onclick: () => { sfx(ctx, 'click'); S.remote = null; paint(); } }, 'Seguir con los míos'))));
    }

    // Editor (en solo lectura, todo desactivado con un fieldset)
    const g = S.doc.g;
    const gseg = (key, list) => segEl(list.map(([value, label]) => ({ value, label })), g[key], (v) => { sfx(ctx, 'click'); change((d) => { d.g[key] = v; }); });
    const fs = h('fieldset.te-mc-fs', S.readOnly ? { disabled: true } : {},
      h('h3.te-mc-h3', {}, T.forAll(isClass())),
      h('div.te-mc-global', {},
        field('🎚️ Dificultad', gseg('diff', [['free', 'Que elija cada alumno'], ['easy', 'Fácil'], ['normal', 'Normal'], ['hard', 'Difícil']])),
        field('🧠 Repaso inteligente', gseg('adapt', [['free', 'Que elija cada alumno'], ['on', 'Sí'], ['off', 'No']])),
        field('✍️ Forma de responder', gseg('ans', [['free', 'Que elija cada alumno'], ['auto', 'Automática'], ['choices', 'Opciones'], ['keypad', 'Teclado']])),
        field('⏱️ Tiempo', gseg('tm', [[100, 'Normal'], [150, 'Más tiempo'], [200, 'Mucho más tiempo']]))),
      h('h3.te-mc-h3', {}, 'Operaciones'),
      h('div.te-mc-ops', {}, OP_KEYS.filter((k) => S.doc.ops[k]).map(opRow)));
    parts.push(fs);
    if (!battleHasOps(S.doc)) parts.push(h('p.te-mc-warntxt.te-mc-battleempty', {}, T.battleEmpty));
    const warns = [...new Set(S.warnings.filter((w) => w.key).map((w) => `${OP_NAMES[w.key]}: ${w.text}`))];
    if (warns.length) parts.push(h('ul.te-mc-warnings', {}, warns.map((w) => h('li', {}, `⚠️ ${w}`))));
    if (S.notice) parts.push(h('p.te-mc-notice', {}, S.notice));

    // Botones
    const dirty = S.dirty();
    const others = (S.classes || []).filter((c) => c.code !== S.target);
    parts.push(h('div.te-mc-actions', {},
      h('button.btn.btn-small.btn-blue.te-mc-preview-btn', { type: 'button', onclick: preview }, '👀 Ver ejemplos'),
      S.readOnly ? null : h('button.btn.btn-small.te-mc-reset', { type: 'button', onclick: reset }, '↺ Restablecer valores por defecto'),
      isClass() && !S.readOnly ? h('button.btn.btn-small.btn-purple.te-mc-copy-btn', { type: 'button', disabled: !others.length, title: others.length ? '' : T.noOtherClasses, onclick: copy }, '📋 Copiar ajustes a otra clase') : null,
      isClass() && !S.readOnly && !others.length ? h('small.mx-dim', {}, T.noOtherClasses) : null));
    if (!S.readOnly) {
      parts.push(h('div.te-mc-savebar', {},
        h('button.btn.btn-green.te-mc-save', { type: 'button', disabled: S.saving, onclick: () => { sfx(ctx, 'click'); save(); } }, S.saving ? T.saving : (isClass() ? T.saveClass : T.saveDevice)),
        h(`span.te-mc-dirty${dirty ? '.on' : ''}`, {}, dirty ? T.unsaved : T.saved)));
      if (isClass() && S.hasDoc) parts.push(h('button.btn.btn-small.btn-red.te-mc-remove', { type: 'button', onclick: remove }, '🗑️ Dejar de usar ajustes de clase (los alumnos vuelven a los de su ordenador)'));
    }
    wrap.replaceChildren(...parts);
  }

  // ------------------------------------------------------------------------------------------------ arranque
  if (S.target === 'device') loadDevice(); else S.status = 'loading';
  paint();
  loadClasses().then(() => {
    if (!alive()) return;
    if (isClass() && !(S.classes || []).some((c) => c.code === S.target)) { S.target = 'device'; saveTarget('device'); loadDevice(); paint(); return; }
    paint();
    if (isClass()) loadClass();
  });
}
