// TriviGalaxia — «AVISAR»: el botón para avisar de una pregunta al ver su solución (docs/AVISOS.md §7 y docs/CLIENT.md §6.9).
//
//   import { ReportButton } from '/js/ui/question-report.js';      // de su archivo, no de ui/index.js
//   card.showExplanation(texto, { correct, report: ReportButton({ ctx, questionId: q.id, packId: q.packId, rev: r.reportRev }) });
//   ReportButton({ ctx, questionId, packId, rev, compact, onlyTeacher }) → nodo, o null si no toca
//
//   ctx          el de la pantalla: con él se abre el editor del profe
//   rev          el `reportRev` que viene con la solución, si viene: qué versión de la pregunta se ha enseñado
//   compact      solo el dibujo (el nombre entero, para el lector de pantalla): en las listas del final y en la pizarra
//   onlyTeacher  solo con cuenta de profe: lo que se proyecta
//   null: sin sesión, sin id, y lo que no es una pregunta de un planeta (una cuenta de los deberes, una palabra de crucigrama).
//
// El interruptor del profe no se mira al crearlo: quita y pone el botón en vivo con la clase `reports-off` de <html>, así que da igual dónde esté el nodo.
// El recuadro va en #overlay-root, busca un sitio donde no tape «Siguiente» ni la respuesta buena, y mientras está abierto las teclas son suyas.
import { h, animate } from '../core/dom.js';
import { api } from '../core/api.js';
import { control, offReason } from '../core/control.js';
import { store } from '../core/store.js';
import { sfx } from '../audio/sfx.js';
import { icon } from '../art/index.js';
import { glyph } from './glyphs.js';
import { toast } from './toast.js';
import { REPORT_REASONS, REPORT_TEXTS } from '/shared/question-reports.js';

const TEACHER_TEXTS = Object.freeze({
  title: 'Esta pregunta', edit: 'Editar esta pregunta', off: 'Apagarla', on: 'Encenderla', own: 'Editarla en tu paquete', others: 'Es del paquete de otro profe.', orTell: 'O avisa de lo que le pasa:',
  sure: '¿Apagar esta pregunta? No le saldrá a nadie. Puedes encenderla cuando quieras.', yes: 'Sí, apagarla', no: 'Cancelar',
  isOff: 'Apagada. Ya no saldrá más.', isOn: 'Encendida. Ya puede volver a salir.', started: 'Las partidas empezadas y los deberes ya mandados siguen con la de antes.',
  told: 'Avisada. La tienes en el Panel, en las preguntas avisadas.', toldOther: 'Avisada. La verá quien hizo el paquete.',
});

// ───────── el interruptor, en vivo ─────────
const sync = () => document.documentElement.classList.toggle('reports-off', !(control.reportsOn?.() ?? true));      // `?.`: una pestaña de la versión anterior tiene en memoria un `control` sin esto
store.subscribe('meta', sync);
sync();

/** Las que ya ha avisado esta persona desde que abrió el juego: al volver a verlas salen «Avisadas». */
const told = new Set();
const keyOf = (id, rev) => `${store.get('me')?.id}|${id}|${rev ?? ''}`;
/** Las cuentas y las palabras de los deberes no son de ningún planeta, y las de su repaso llevan un número que solo vale allí. */
const isOwnId = (id, packId) => typeof id === 'string' && id !== '' && !/^(calc|fix|word):/.test(id) && !['calculo', 'crucigrama'].includes(packId);

let shown = null;                  // el recuadro abierto: solo hay uno

export function ReportButton({ ctx = null, questionId, packId = null, rev = '', compact = false, onlyTeacher = false } = {}) {
  const me = store.get('me');
  if (!me || !isOwnId(questionId, packId) || (onlyTeacher && !me.isTeacher)) return null;
  const teacher = !!me.isTeacher, key = () => keyOf(questionId, rev), label = h('span.report-btn__text', REPORT_TEXTS.button);
  let sending = false, from = null;
  const btn = h('button', { type: 'button', class: ['report-btn', compact && 'is-compact', teacher && 'is-teacher'], aria: { haspopup: 'dialog', expanded: 'false' }, title: REPORT_TEXTS.hint }, icon('bandera', { size: null, mono: true }), label);
  /** `aria-disabled` y no `disabled`: si tenía el foco no lo pierde, y con Intro se sigue jugando. */
  function paint() {
    const done = !teacher && told.has(key());
    label.textContent = done ? 'Avisada' : REPORT_TEXTS.button;
    if (done && !btn.classList.contains('is-done')) btn.querySelector('svg')?.replaceWith(glyph('check'));
    btn.classList.toggle('is-done', done);
    if (done || sending) btn.setAttribute('aria-disabled', 'true'); else btn.removeAttribute('aria-disabled');
  }
  const idle = () => btn.getAttribute('aria-disabled') !== 'true';

  async function send(reason) {
    if (sending) return;
    sending = true; paint();
    try {
      const { already } = await api.post('/question-reports', { questionId, reason, ...(rev && { rev }) }, { silent429: true });
      told.add(key());
      toast(already ? REPORT_TEXTS.already : teacher ? (String(questionId).startsWith('custom:') ? TEACHER_TEXTS.toldOther : TEACHER_TEXTS.told) : REPORT_TEXTS.thanks, { type: 'success', id: 'aviso-pregunta', sound: 'pop' });
    } catch (e) {
      const known = e?.code === 'rate_limited' || e?.code === 'locked';
      toast(known ? e.message : REPORT_TEXTS.failed, { type: known ? 'info' : 'warn', id: 'aviso-pregunta', duration: 5000 });
      if (offReason(e) === 'reports_off') store.patch('meta', { control: { ...store.get('meta')?.control, reportsOff: true } });      // el aviso en vivo aún no había llegado
    } finally { sending = false; paint(); }
  }

  btn.addEventListener('focusin', (ev) => { if (ev.relatedTarget && !ev.relatedTarget.closest('.report-box')) from = ev.relatedTarget; });
  btn.addEventListener('keydown', (ev) => { if ((ev.key === 'Enter' || ev.key === ' ') && idle()) ev.stopPropagation(); });      // que Intro lo abra, y no pase a la siguiente
  btn.addEventListener('click', () => {
    if (shown?.btn === btn) { shown.close(); return; }
    if (!idle()) return;
    sfx.play('click');
    const now = document.activeElement;
    openBox({ btn, ctx, questionId, teacher, send, told: told.has(key()), back: now === btn || now === document.body ? from : now });
  });
  /** Junto al título de la explicación no puede añadir alto: si por él el título se parte en dos renglones, va abajo, sobre el borde del recuadro. */
  btn.fit = () => {
    const title = btn.previousElementSibling;
    if (compact || !title || !btn.offsetWidth) return;
    const twoLines = () => title.offsetHeight > parseFloat(getComputedStyle(title).lineHeight) * 1.5;
    btn.classList.remove('is-corner');
    if (twoLines()) btn.classList.add('is-corner');
  };
  paint();
  return btn;
}

// ───────── el recuadro ─────────
const KEEP_OFF = '.gplay__bottom .btn, .via-seguir .btn, .vm-end__foot .btn, .clase-controls, .dbz > footer .btn, .modal__actions .btn, .answer.is-correct';
const KEEP_NEAR = '.qcard__explain:not([hidden]), .qcard__text, .is-revealed';        // la explicación, el enunciado y las piezas de unir, ordenar…: mejor si se ven, pero no a costa de lo de arriba
const EDGE = 8, GAP = 6;
const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const visible = (selector) => [...document.querySelectorAll(selector)].map((node) => node.getBoundingClientRect()).filter((r) => r.width && r.height);

/** De todos los sitios de la pantalla, el más pegado al botón que no tape lo que hay que ver. */
function place(box, btn) {
  const at = btn.getBoundingClientRect(), w = box.offsetWidth, height = box.offsetHeight, never = [...visible(KEEP_OFF), at], rather = visible(KEEP_NEAR);
  let best = null;
  const tryAt = (left, top) => {
    const r = { left, top, right: left + w, bottom: top + height };
    const far = Math.hypot(Math.max(0, at.left - r.right, r.left - at.right), Math.max(0, at.top - r.bottom, r.top - at.bottom));
    const cost = never.reduce((sum, one) => sum + overlap(r, one), 0) * 50 + rather.reduce((sum, one) => sum + overlap(r, one) * 0.05, 0) + Math.abs(far - GAP) * 20 + Math.abs(r.right - at.right) * 0.5;
    if (!best || cost < best.cost) best = { cost, left, top };
  };
  const maxLeft = Math.max(EDGE, innerWidth - w - EDGE), maxTop = Math.max(EDGE, innerHeight - height - EDGE), lefts = [at.right - w, at.left, at.left - w - GAP, at.right + GAP], tops = [at.top - height - GAP, at.bottom + GAP];
  for (let x = EDGE; x < maxLeft; x += 24) lefts.push(x);
  for (let y = EDGE; y < maxTop; y += 12) tops.push(y);
  lefts.push(maxLeft); tops.push(maxTop);
  for (const x of lefts) for (const y of tops) tryAt(Math.min(maxLeft, Math.max(EDGE, x)), Math.min(maxTop, Math.max(EDGE, y)));
  box.style.left = `${best.left}px`; box.style.top = `${best.top}px`;
}

function openBox({ btn, ctx, questionId, teacher, send, told: already, back }) {
  shown?.close({ focus: false });
  const life = new AbortController(), on = { signal: life.signal, capture: true };
  const title = h('p.report-box__title', { id: 'report-box-t' }), body = h('div.report-box__body'), box = h('div.report-box', { role: 'dialog', aria: { labelledby: 'report-box-t' }, tabindex: '-1' }, title, body);
  let open = true, frame = 0, spot = '';
  const items = () => [...box.querySelectorAll('button:not([disabled]), a[href]')].filter((n) => n.offsetWidth);
  const Item = (text, onClick, o = {}) => h(o.href ? 'a' : 'button', { ...(o.href ? { href: o.href, target: '_blank', rel: 'noopener' } : { type: 'button' }), class: ['report-box__item', o.class], dataset: { act: o.act }, 'on:click': onClick }, o.icon ? icon(o.icon, { size: 22 }) : null, h('span', text));

  function close({ focus = true, toGame = false } = {}) {
    if (!open) return;
    open = false; shown = null; life.abort(); cancelAnimationFrame(frame);
    const mine = box.contains(document.activeElement) || document.activeElement === btn || document.activeElement === document.body;
    box.remove(); btn.setAttribute('aria-expanded', 'false');
    // de vuelta a donde estaba: a «Siguiente», si se abrió tocando o ya se ha avisado; al propio botón, si se abrió con el teclado y se deja
    const game = back?.isConnected && back.offsetWidth ? back : null;
    if (focus && mine) (toGame ? game ?? btn : btn).focus({ preventScroll: true });
  }

  const reasons = () => h('div.report-box__reasons', { role: 'group', aria: { labelledby: 'report-box-t' } }, already ? h('p.report-box__note', REPORT_TEXTS.already) : [teacher ? h('p.report-box__note', TEACHER_TEXTS.orTell) : null,
    REPORT_REASONS.map(({ id, label }) => Item(label, () => { close({ toGame: true }); send(id); }, { act: id, class: 'is-reason' }))]);
  const fill = (text, ...nodes) => { title.textContent = text; body.replaceChildren(...nodes.filter(Boolean)); spot = ''; };

  // ───── con cuenta de profe ─────
  let item = null, loading = null;
  const load = () => (loading ??= api.get(`/teacher/questions/${encodeURIComponent(questionId)}`).then((res) => { item = res.item; return item; }).finally(() => { loading = null; }));
  const actions = h('div.report-box__acts'), note = h('p.report-box__error', { role: 'alert' });
  const complain = (e) => { note.textContent = api.messageOf(e); spot = ''; };
  function paintActions() {
    const own = String(questionId).startsWith('custom:'), had = actions.contains(document.activeElement);
    if (own) actions.replaceChildren(item?.editPath ? Item(TEACHER_TEXTS.own, () => close({ toGame: true }), { href: item.editPath, icon: 'editar', act: 'paquete' }) : h('p.report-box__note', loading ? 'Un momento…' : TEACHER_TEXTS.others));
    else actions.replaceChildren(Item(TEACHER_TEXTS.edit, edit, { icon: 'editar', act: 'editar', class: 'is-main' }), Item(item?.state === 'off' ? TEACHER_TEXTS.on : TEACHER_TEXTS.off, () => (item?.state === 'off' ? turn(false) : ask()), { act: 'apagar' }));
    if (had) items()[0]?.focus({ preventScroll: true });
    spot = '';
  }
  async function edit() {
    close({ toGame: true });
    try { (await import('/js/views/avisos-profe/editar.js')).openQuestionEditor(ctx, { id: questionId, onDone() { /* lo que se está viendo ya está contestado: no cambia */ } }); }
    catch (e) { console.error(e); toast('No se ha podido abrir el editor. Prueba otra vez.', { type: 'warn', id: 'aviso-pregunta' }); }
  }
  function ask() {
    note.textContent = '';
    fill(TEACHER_TEXTS.sure, note, h('div.report-box__acts', Item(TEACHER_TEXTS.yes, () => turn(true), { act: 'si', class: 'is-main' }), Item(TEACHER_TEXTS.no, () => { main(); box.querySelector('[data-act=apagar]')?.focus({ preventScroll: true }); }, { act: 'no' })));
    items().at(-1)?.focus({ preventScroll: true });                  // el foco, en «Cancelar»: un Intro de más no apaga nada
  }
  let busy = false;
  async function turn(off) {
    if (busy) return;
    busy = true; note.textContent = ''; box.setAttribute('aria-busy', 'true');
    try {
      if (!item) await load();
      ({ item } = await api.put(`/teacher/questions/${encodeURIComponent(questionId)}/off`, { version: item.version, off }));
      toast(h('span', h('b', off ? TEACHER_TEXTS.isOff : TEACHER_TEXTS.isOn), off ? ` ${TEACHER_TEXTS.started}` : null), { type: 'success', id: 'aviso-pregunta', duration: 5000, sound: 'pop' });
      close({ toGame: true });
    } catch (e) {
      if (e?.details?.reason === 'changed_meanwhile' && e.details.item) ({ item } = e.details);
      if (open) complain(e); else toast(api.messageOf(e), { type: 'warn', id: 'aviso-pregunta', duration: 6000 });
    } finally { busy = false; box.removeAttribute('aria-busy'); }
  }
  function main() {
    if (!teacher) { fill(REPORT_TEXTS.title, reasons()); return; }
    note.textContent = '';
    fill(TEACHER_TEXTS.title, note, actions, reasons());
    paintActions();
  }
  main();
  if (teacher) { load().then(() => { if (open) paintActions(); }, (e) => { if (open) { paintActions(); if (e?.code !== 'not_found') complain(e); } }); paintActions(); }

  // ───── teclas, foco y dejar de estar ─────
  const move = (step) => { const list = items(), i = list.indexOf(document.activeElement); list[(i < 0 ? 0 : i + step + list.length) % list.length]?.focus({ preventScroll: true }); };
  function onKey(ev) {
    ev.stopImmediatePropagation();                               // cerrado, todo como antes; abierto, al juego no le llega ninguna
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const inside = box.contains(document.activeElement), digit = '123456789'.indexOf(ev.key);
    if (ev.key === 'Escape') { ev.preventDefault(); close(); }
    else if (ev.key === 'Tab') { ev.preventDefault(); move(ev.shiftKey ? -1 : 1); }
    else if (['ArrowDown', 'ArrowRight'].includes(ev.key)) { ev.preventDefault(); move(1); }
    else if (['ArrowUp', 'ArrowLeft'].includes(ev.key)) { ev.preventDefault(); move(-1); }
    else if (ev.key === 'Enter' || ev.key === ' ') { if (ev.repeat || !inside) ev.preventDefault(); if (!inside) move(0); }      // con Intro apretado no se manda nada sin querer
    else if (ev.key.length === 1 && digit >= 0 && !ev.repeat) { ev.preventDefault(); items().filter((n) => n.classList.contains('is-reason'))[digit]?.click(); }
  }
  addEventListener('keydown', onKey, on);
  document.addEventListener('pointerdown', (ev) => { if (!box.contains(ev.target) && !btn.contains(ev.target)) close({ toGame: true }); }, on);
  document.addEventListener('focusin', (ev) => { if (!box.contains(ev.target) && ev.target !== btn) close({ focus: false }); }, on);      // otra cosa se ha llevado el foco: una pregunta nueva, una ventana
  /** La pantalla ha cambiado (otra pregunta, una ventana encima, el interruptor) → fuera, sin mandar. Si solo se ha movido, detrás del botón. */
  function follow() {
    const r = btn.getBoundingClientRect();
    if (!btn.isConnected || !r.width || btn.closest('[inert]')) { close({ focus: false }); return; }
    const now = [r.left, r.top, r.width, innerWidth, innerHeight, box.offsetHeight].map(Math.round).join();
    if (now !== spot) { place(box, btn); spot = now; }
    frame = requestAnimationFrame(follow);
  }
  (document.getElementById('overlay-root') ?? document.body).append(box);
  shown = { btn, close };
  btn.setAttribute('aria-expanded', 'true');
  follow();
  if (!open) return;
  animate(box, [{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'out', fill: 'none' });
  (items()[0] ?? box).focus({ preventScroll: true });
}
