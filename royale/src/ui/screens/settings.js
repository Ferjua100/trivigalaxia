// Pantalla Ajustes: sonido, movimiento reducido, matemáticas, nombre, guardar/cargar partida,
// reiniciar, versiones, créditos y acceso a la zona del profesor.
import { keepTeacherMath } from '../../persistence/deviceFields.js';
import { clear } from '../dom.js';
import { createDefaultSave } from '../../persistence/saveManager.js';
import { h, sfx } from '../components/shell.js';
import { openTutorial } from './home.js';
import { puente } from '../../../casa/puente.js';
import { ROYALE_NAME } from '../../../../shared/royale/contrato.js';

/** «Ver tutorial»: volver al tutorial completo (si se saltó), repetir una batalla de práctica (sin premios) o ver la guía rápida. */
export function openTutorialMenu(ctx) {
  const list = ctx.tutorial?.practiceList?.() || [];
  let m = null;
  const pick = () => {
    m?.close();
    const body = h('div.settings-tuto-opts', {},
      h('p.dim', {}, 'Elige una batalla. Al repetirlas no se ganan premios ni copas… ¡pero entrenas un montón!'),
      list.map((p, i) => h('button.btn.btn-blue.btn-big.set-tuto-practice', { dataset: { practice: String(i) }, onclick: () => {
        mm?.close();
        const params = ctx.tutorial.battleParams(i, { replay: true });
        if (params) ctx.router.go('battle', params);
      } }, `${p.icon || '⚔️'} ${i + 1}. ${p.name}`)));
    const mm = ctx.ui.modal.open({ title: '⚔️ Batallas de práctica', content: body, className: 'settings-tuto-modal' });
  };
  const t = ctx.tutorial?.get?.() || {};
  const canRestart = !!ctx.tutorial?.canRestart?.();
  const restart = () => {
    m?.close();
    if (!ctx.tutorial.restart()) return;
    sfx(ctx, 'levelUp');
    if (ctx.router.current !== 'home') ctx.router.go('home'); else ctx.tutorialUi?.refresh?.();
  };
  const body = h('div.settings-tuto-opts', {},
    canRestart ? h('button.btn.btn-green.btn-big.set-tuto-full', { onclick: restart },
      h('span', {}, '🎓 Hacer el tutorial completo', h('small', {}, 'Cofres, cartas y mazo, ¡con sus regalos!'))) : null,
    t.skipped && !canRestart ? h('p.dim.set-tuto-note', {}, 'Saltaste el tutorial y ya has jugado por trofeos: las lecciones de cofres, mejoras y mazo ya no se repiten (en 🎁 Cofres tienes «¿Cómo funcionan los cofres?»). Las batallas de práctica sí se pueden repetir.') : null,
    list.length ? h(`button.btn.${canRestart ? 'btn-blue' : 'btn-primary'}.btn-big.set-tuto-replay`, { onclick: pick }, h('span', {}, '⚔️ Repetir las batallas de práctica', h('small', {}, 'Con el Profe Búho, sin premios'))) : null,
    h('button.btn.btn-blue.btn-big.set-tuto-guide', { onclick: () => { m?.close(); setTimeout(() => openTutorial(ctx), 200); } }, h('span', {}, '📖 Ver la guía rápida', h('small', {}, 'Cómo se juega, en 5 dibujos'))));
  m = ctx.ui.modal.open({ title: '📖 Tutorial', content: body, className: 'settings-tuto-modal' });
  return m;
}

// ------------------------------------------------------------------ Lógica pura

export const ANSWER_MODES = [
  { id: 'auto', label: '✨ Automático', hint: 'El juego elige: opciones en batalla y teclado al entrenar.' },
  { id: 'choices', label: '🅰️ Opciones', hint: 'Siempre eliges entre varias respuestas.' },
  { id: 'keypad', label: '🔢 Teclado', hint: 'Siempre escribes tú la respuesta.' },
];
export const MATH_DIFFICULTIES = [
  { id: 'easy', label: '🙂 Fácil' }, { id: 'normal', label: '😎 Normal' }, { id: 'hard', label: '🔥 Difícil' },
];
/** Convierte el valor de un deslizador (0..100) en volumen 0..1. */
export const sliderToVolume = (v) => Math.max(0, Math.min(1, Math.round(Number(v) || 0) / 100));
export const volumeToSlider = (v) => Math.round(Math.max(0, Math.min(1, Number(v) || 0)) * 100);
// ------------------------------------------------------------------ Controles

function toggle(checked, onChange, label) {
  const b = h('button.switch', { role: 'switch', 'aria-checked': String(!!checked), 'aria-label': label, onclick: () => {
    const v = b.getAttribute('aria-checked') !== 'true';
    b.setAttribute('aria-checked', String(v)); onChange(v);
  } });
  return b;
}
function seg(options, value, onChange, { disabled = false } = {}) {
  const wrap = h('div.seg');
  const render = (v) => {
    clear(wrap);
    for (const o of options) wrap.appendChild(h(`button${o.id === v ? '.active' : ''}`, { disabled, 'aria-pressed': String(o.id === v), onclick: () => { render(o.id); onChange(o.id); } }, o.label));
  };
  render(value);
  return wrap;
}
function slider(value, onInput, onCommit, label) {
  const input = h('input.range', { type: 'range', min: '0', max: '100', step: '1', value: String(value), 'aria-label': label });
  const out = h('span.set-slider-val', {}, `${value} %`);
  const sync = () => { input.style.setProperty('--v', String(input.value / 100)); out.textContent = `${input.value} %`; };
  input.addEventListener('input', () => { sync(); onInput(Number(input.value)); });
  input.addEventListener('change', () => onCommit(Number(input.value)));
  sync();
  return h('div.set-slider', {}, input, out);
}
const row = (iconText, title, hint, control) => h('div.set-row', {},
  h('span.set-row-icon', {}, iconText),
  h('div.set-row-text', {}, h('div.set-row-title', {}, title), hint ? h('div.set-row-hint', {}, hint) : null),
  h('div.set-row-ctrl', {}, control));
const section = (iconText, title, ...rows) => h('section.panel.set-section', {}, h('div.panel-header', {}, h('span.panel-icon', {}, iconText), h('h2', {}, title)), ...rows);

// ------------------------------------------------------------------ Acciones de partida
// [web] La partida vive en la cuenta de MultiGalaxia: no se saca ni se mete con un código (sería la de otro).

// keepTeacherMath vive en persistence/deviceFields.js (la usan también las cuentas); se reexporta aquí por compatibilidad.
export { keepTeacherMath };

async function resetGame(ctx) {
  const classMode = ctx.store.get().settings?.chestTimers === 'off';
  const keepNote = `<br><small>Se conservan los ajustes de la Zona del profesor (operaciones${classMode ? ' y <b>⏩ Cofres sin espera</b>: el tutorial enseñará igualmente el reloj de los cofres y lo adelantará solo' : ''}).</small>`;
  const ok1 = await ctx.ui.modal.confirm('¿Empezar de cero?', `Se borrarán <b>todas</b> tus cartas, cofres, trofeos y progreso.${keepNote}`, { okLabel: 'Continuar', cancelLabel: 'No, volver' });
  if (!ok1) return;
  const ok2 = await ctx.ui.modal.confirm('¿Seguro, seguro?', `⚠️ Esto <b>no se puede deshacer</b>. ¿Borrar la partida y empezar una nueva?`, { okLabel: 'Sí, borrar todo', cancelLabel: 'No' });
  if (!ok2) return;
  const fresh = { settings: {}, math: { settings: createDefaultSave(ctx.content).math.settings } };   // [web] la partida nueva la hace la orden
  // Conserva los ajustes del profesor.
  const old = ctx.store.get().settings || {};
  fresh.settings = { ...fresh.settings, teacherPin: old.teacherPin ?? fresh.settings.teacherPin, mathDifficultyLocked: !!old.mathDifficultyLocked, chestTimers: old.chestTimers === 'off' ? 'off' : 'normal' };
  // …y la configuración de clase de matemáticas: operaciones activadas/desactivadas, la dificultad si está
  // bloqueada por el profe y el modo adaptativo.
  fresh.math.settings = keepTeacherMath(ctx.store.get().math?.settings, fresh.math.settings, !!old.mathDifficultyLocked);
  ctx.ordenes.deCero(fresh);
  ctx.ui.toast.show('Partida nueva creada', { icon: '🌱', type: 'success' });
  setTimeout(() => puente.recargar(), 600);
}

function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// ------------------------------------------------------------------ Pantalla

let rootEl = null;
let offs = [];

function render(ctx) {
  const root = rootEl; if (!root) return;
  clear(root);
  const s = ctx.store.get();
  const st = s.settings || {};
  // Lo que fija la profe (candado de este ordenador o ajustes de la clase, SPEC math_class §5.5) se ve con candado.
  const fixedBy = (() => { try { return ctx.math?.getClassInfo?.()?.fixed || {}; } catch { return {}; } })();
  const locked = !!st.mathDifficultyLocked || !!fixedBy.diff || !!ctx.math?.isDifficultyLocked?.();
  const ansLocked = !!fixedBy.ans; const adaptLocked = !!fixedBy.adapt;
  const lockedToast = () => { sfx(ctx, 'error'); ctx.ui.toast.show('Lo ha decidido tu profe.', { icon: '🔒', type: 'warn' }); };
  const lockWrap = (el, isLocked) => (isLocked ? h('div.set-locked', { onclick: lockedToast, title: 'Lo ha decidido tu profe.' }, el) : el);
  const mathDiff = (() => { try { return ctx.math?.getDifficulty?.() || s.math?.settings?.difficulty || 'normal'; } catch { return 'normal'; } })();
  const answerMode = (() => { try { return ctx.math?.getAnswerMode?.() || s.math?.settings?.answerMode || 'auto'; } catch { return s.math?.settings?.answerMode || 'auto'; } })();
  const adaptive = (() => { try { return adaptLocked ? !!ctx.math.isAdaptive() : s.math?.settings?.adaptive !== false; } catch { return s.math?.settings?.adaptive !== false; } })();
  const modeHint = h('div.set-row-hint', {}, ANSWER_MODES.find((m) => m.id === answerMode)?.hint || '');

  const commitVolume = (key, v) => {
    ctx.store.update((d) => { d.settings[key] = sliderToVolume(v); });
  };
  let testTimer = null;

  root.appendChild(h('div.page.settings-page', {},
    h('div.screen-header', {},
      h('button.btn.btn-icon.btn-small.btn-blue.back-btn', { 'aria-label': 'Volver', onclick: () => ctx.router.back('home') }, '←'),
      h('span.screen-header-icon', {}, '⚙️'), h('h1', {}, 'Ajustes')),
    h('div.settings-grid', {},
      section('👤', 'Mi cuenta',
        row('☁️', 'MultiGalaxia', 'Tu partida se guarda sola en tu cuenta.',
          h('button.btn.btn-small.btn-blue.set-account-btn', { onclick: () => puente.mapa() }, 'Mapa'))),
      section('🔊', 'Sonido',
        row('🔔', 'Efectos', null, slider(volumeToSlider(st.sfx ?? 0.8), (v) => {
          ctx.audio?.setVolumes?.({ sfx: sliderToVolume(v) });
          clearTimeout(testTimer); testTimer = setTimeout(() => sfx(ctx, 'coin'), 120);
        }, (v) => commitVolume('sfx', v), 'Volumen de efectos')),
        row('🎵', 'Música', null, slider(volumeToSlider(st.music ?? 0.5), (v) => ctx.audio?.setVolumes?.({ music: sliderToVolume(v) }), (v) => commitVolume('music', v), 'Volumen de música'))),
      section('🖥️', 'Pantalla',
        row('🌀', 'Menos animaciones', 'Quita destellos y movimientos si te marean.', toggle(st.reducedMotion, (v) => {
          ctx.store.update((d) => { d.settings.reducedMotion = v; });
          document.body.classList.toggle('reduced-motion', v);
        }, 'Menos animaciones')),
        row('📖', 'Tutorial', '¿Quieres repasar cómo se juega?', h('button.btn.btn-small.btn-blue.set-tuto-btn', { onclick: () => openTutorialMenu(ctx) }, 'Ver tutorial'))),
      section('✖️', 'Matemáticas',
        h('div.set-row.set-row-col', {},
          h('span.set-row-icon', {}, '🎚️'),
          h('div.set-row-text', {}, h('div.set-row-title', {}, 'Dificultad de las operaciones'), h('div.set-row-hint', {}, locked ? '🔒 Tu profe ha fijado la dificultad.' : 'Cambia lo difíciles que son las multiplicaciones.')),
          h('div.set-row-ctrl', {}, lockWrap(seg(MATH_DIFFICULTIES, mathDiff, (d) => { if (ctx.math?.setDifficulty?.(d) === false) ctx.ui.toast.show('La dificultad está bloqueada por tu profe.', { icon: '🔒', type: 'warn' }); }, { disabled: locked }), locked))),
        h('div.set-row.set-row-col', {},
          h('span.set-row-icon', {}, '✍️'),
          h('div.set-row-text', {}, h('div.set-row-title', {}, 'Forma de responder'), ansLocked ? h('div.set-row-hint.set-lock-hint', {}, '🔒 Tu profe ha elegido cómo se responde.') : modeHint),
          h('div.set-row-ctrl', {}, lockWrap(seg(ANSWER_MODES, answerMode, (m) => {
            ctx.store.update((d) => { d.math ||= {}; d.math.settings ||= {}; d.math.settings.answerMode = m; });
            modeHint.textContent = ANSWER_MODES.find((x) => x.id === m)?.hint || '';
          }, { disabled: ansLocked }), ansLocked))),
        row('🧠', 'Repaso inteligente', adaptLocked ? '🔒 Lo ha decidido tu profe.' : 'Repite más las operaciones que te cuestan.', adaptLocked
          ? lockWrap(h('button.switch.set-switch-locked', { role: 'switch', disabled: true, 'aria-checked': String(adaptive), 'aria-label': 'Repaso inteligente' }), true)
          : toggle(adaptive, (v) => {
            ctx.store.update((d) => { d.math ||= {}; d.math.settings ||= {}; d.math.settings.adaptive = v; });
          }, 'Repaso inteligente')),
        row('📊', 'Mis tablas', 'Mira qué tablas dominas.', h('button.btn.btn-small.btn-green', { onclick: () => ctx.router.go('mathStats') }, 'Ver'))),
      section('🧑', 'Jugador',
        row('✏️', 'Nombre', s.profile?.name || 'Aprendiz', null),
        row('🎨', 'Personalizar', 'Avatar, marcos, torres y más.', h('button.btn.btn-small.btn-purple', { onclick: () => ctx.router.go('customize') }, 'Abrir'))),
      section('💾', 'Partida',
        row('🗑️', 'Empezar de cero', 'Borra todo el progreso.', h('button.btn.btn-small.btn-red', { onclick: () => resetGame(ctx) }, 'Reiniciar'))),
      section('👩‍🏫', 'Familias y profes',
        row('🔐', 'Zona del profesor', 'Ajustes de clase, informes y operaciones.', h('button.btn.btn-small.btn-purple', { onclick: () => ctx.router.go('teacher') }, 'Entrar'))),
      section('ℹ️', 'Acerca de',
        h('div.set-about', {},
          h('div.set-logo', {}, ROYALE_NAME.split(' ')[0], h('span', {}, ROYALE_NAME.split(' ')[1])),
          h('div.set-versions', {},
            h('span.badge', {}, `Motor ${ctx.engineVersion || '1.0.0'}`),
            h('span.badge.badge-blue', {}, `Contenido ${ctx.content?.version || ctx.content?.manifest?.contentVersion || '—'}`)),
          ctx.content?.manifest?.releaseNotes ? h('p.dim', {}, ctx.content.manifest.releaseNotes) : null,
          h('div.set-credits', {},
            h('h3', {}, 'Créditos'),
            h('p', {}, 'Un juego para aprender las tablas de multiplicar jugando, pensado para 3.º de Primaria.'),
            h('p.dim', {}, `Diseño, programación, música y efectos de sonido sintetizados: equipo de ${ROYALE_NAME}. Ilustraciones generadas para este juego. Tipografías: Lilita One y Nunito (Google Fonts).`),
            h('p.dim', {}, '¡Gracias por jugar y por practicar cada día! ✖️💙')))))));
}

export default {
  id: 'settings', title: 'Ajustes', showTopBar: true, showNav: true,
  mount(root, params, ctx) {
    rootEl = root;
    render(ctx);
    offs = [];
  },
  unmount() { offs.forEach((f) => f?.()); offs = []; rootEl = null; },
};
