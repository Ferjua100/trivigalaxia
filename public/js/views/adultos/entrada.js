// TriviGalaxia — ENTRADA a la zona de adultos (docs/API.md §17.1).
//
//   const card = EntryCard(ctx, { status, onEnter: (res) => abrirZona(res) });   // res = { adultToken, expiresAt, expiresInSeconds }
//   host.append(card);  card.focusFirst();
//   const ok = await passwordDialog(ctx, { onUnlocked: (res) => adult.set(res) });   // volver a pedirla sin cambiar de pantalla
//
// Se entra con la CONTRASEÑA DE ADULTOS de la instalación (decisión del dueño): una sola para todo el servidor, la pone
// quien lo gestiona (ADULT_PASSWORD) y se cambia desde la propia zona. Pasos de la tarjeta:
//   unlock    campo de contraseña → POST /adults/unlock (fallos con «te quedan N intentos»)
//   locked    bloqueo por fallos (de esta cuenta, de esta conexión o del total): cuenta atrás hasta `lockedUntil`
//   missing   el servidor no tiene contraseña de adultos (status.configured === false): explicación para quien lo gestiona

import { h, fx } from '/js/core/dom.js';
import { Button, LinkButton, TextField, openModal, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { fmtClock, fmtWait } from './sesion.js';

const Q = { silent429: true };   // los bloqueos (429) los explica la propia pantalla con su cuenta atrás
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
export const ADULT_PASSWORD_MIN = 8;
export const ADULT_PASSWORD_MAX = 64;

/** Fecha local equivalente a una fecha del servidor (corrige el desfase de reloj si el WS lo conoce). */
function localDeadline(ctx, { retryAfterSeconds, lockedUntil } = {}) {
  if (Number(retryAfterSeconds) > 0) return Date.now() + Number(retryAfterSeconds) * 1000;
  const t = Date.parse(lockedUntil ?? '');
  if (!Number.isFinite(t)) return Date.now() + 60_000;
  try { return ctx.ws.toLocal(t); } catch { return t; }
}

/** Cuenta atrás grande «mm:ss». Llama a onEnd al llegar a 0. Devuelve { el, stop }. */
function Countdown(deadline, onEnd, label) {
  const num = h('span.adultos-countdown__num.t-num', fmtClock(deadline - Date.now()));
  const el = h('div.adultos-countdown', { role: 'timer', aria: { label } }, icon('reloj', { size: 30 }), num);
  let t = setInterval(tick, 500);
  function tick() {
    const left = deadline - Date.now();
    num.textContent = left > 3_600_000 ? fmtWait(left / 1000) : fmtClock(left);
    if (left <= 0) { stop(); onEnd?.(); }
  }
  function stop() { clearInterval(t); t = 0; }
  return { el, stop };
}

/** Por qué está bloqueada la entrada (details.scope del 429 o status.lockScope). A una cuenta de profe solo le llega «account». */
export function lockReason(scope) {
  return {
    global: 'Se han escrito demasiadas contraseñas equivocadas en este servidor y la entrada está en pausa. Con una cuenta de profe se puede entrar sin esperar.',
    ip: 'Se han escrito demasiadas contraseñas equivocadas desde esta conexión. Con una cuenta de profe se puede entrar sin esperar.',
  }[scope] ?? 'Se ha escrito mal la contraseña de adultos demasiadas veces seguidas desde esta cuenta.';
}

/** «Te quedan N intentos» a partir del error 400 wrong_adult_password. */
export const attemptsText = (left) => (Number(left) > 0 ? ` ${left === 1 ? 'Te queda 1 intento' : `Te quedan ${left} intentos`} antes de un bloqueo temporal.` : '');

/** «Podrás volver a probar dentro de N minutos» a partir de un 429 (cadena vacía si no dice cuánto). */
export const waitText = (d) => (Number(d?.retryAfterSeconds) > 0 ? ` Podrás volver a probar dentro de ${fmtWait(d.retryAfterSeconds)}.` : '');

/** Campo de la contraseña de adultos (con el ojo para verla). */
export function AdultPasswordField(o = {}) {
  return TextField({
    label: o.label ?? 'Contraseña de adultos', type: 'password', name: o.name ?? 'contrasena-adultos', autocomplete: o.autocomplete ?? 'current-password',
    maxLength: 200, icon: 'candado', placeholder: o.placeholder ?? 'Escribe la contraseña', hint: o.hint ?? '', onEnter: o.onEnter, onInput: o.onInput,
  });
}

/** Explicación para quien gestiona el servidor cuando falta ADULT_PASSWORD (docs/DEPLOY.md). */
export function MissingConfigHelp(o = {}) {
  return h('div.adultos-missing', { class: o.class },
    h('ol.adultos-steps-list',
      h('li', 'En la configuración del servidor del juego, añade la variable ', h('span.adultos-mono', 'ADULT_PASSWORD'),
        ` con una contraseña de ${ADULT_PASSWORD_MIN} a ${ADULT_PASSWORD_MAX} caracteres que solo sepan las personas adultas.`),
      h('li', 'En Render: el servicio › ', h('b', 'Environment'), ' › ', h('b', 'Add Environment Variable'), '. Al guardar, el juego se reinicia solo.'),
      h('li', 'Vuelve aquí y entra con esa contraseña. Después se puede cambiar desde esta misma zona.')),
    h('p.adultos-step__note', 'Si antes usabais un PIN de 4 cifras (ADULT_MASTER_PIN), ya no sirve: se puede borrar esa variable.'));
}

/**
 * Tarjeta de entrada.
 * o: { status (GET /adults/status), onEnter(res), onMood(mood, ms) (para que Lumi reaccione), onRetry() (volver a pedir el estado) }
 */
export function EntryCard(ctx, o = {}) {
  const body = h('div.adultos-entry__body', { aria: { live: 'polite' } });
  const el = h('div.adultos-entry__card.panel.panel--glass', body);
  let cleanups = [];
  let busy = false;
  const cleanup = () => { cleanups.forEach((fn) => { try { fn(); } catch { /* */ } }); cleanups = []; };
  ctx.onCleanup(cleanup);

  function show(...nodes) {
    cleanup();
    body.replaceChildren(...nodes);
    fx.stagger([body], { duration: 300 });
    queueMicrotask(() => el.focusFirst());
  }
  el.focusFirst = () => {
    const t = body.querySelector('[data-first]') ?? body.querySelector('input, button');
    t?.focus({ preventScroll: true });
  };

  const head = (kicker, title, text) => h('div.adultos-step__head',
    kicker ? h('span.adultos-step__kicker', kicker) : null,
    h('h2.adultos-step__title', title),
    text ? h('p.adultos-step__text', text) : null);

  const forgotHelp = () => h('div.adultos-callout.adultos-forgot', { role: 'note' },
    icon('info', { size: 26 }),
    h('div', h('p', h('b', '¿La has olvidado? '), 'Quien gestiona el servidor del juego puede volver a poner la inicial.'),
      LinkButton({ label: 'Cómo se restablece', onClick: () => ctx.navigate('/ayuda', { query: { seccion: 'familias' } }) })));

  /* ---------------- entrar con la contraseña ---------------- */
  function unlock(note) {
    const field = AdultPasswordField({ hint: note ?? 'La misma para todas las cuentas de este juego.', onEnter: () => enterBtn.press() });
    field.input.setAttribute('data-first', ''); field.input.setAttribute('data-autofocus', '');
    const enterBtn = Button({
      label: 'Entrar', icon: 'check', size: 'lg', block: true,
      onClick: async () => {
        if (busy) return;
        const password = field.value;
        if (!password.trim()) { field.setError('Escribe la contraseña de adultos.'); field.focus(); return; }
        busy = true; el.classList.add('is-busy');
        try {
          const res = await ctx.api.post('/adults/unlock', { password }, Q);
          ctx.sfx.play('unlock');
          o.onEnter?.(res);
        } catch (e) {
          if (e?.name === 'AbortError') return;
          const d = e.details ?? {};
          if (d.reason === 'wrong_adult_password') { o.onMood?.('think', 1800); field.value = ''; field.setError(`No es la contraseña de adultos.${attemptsText(d.attemptsLeft)}`); field.focus(); }
          else if (d.reason === 'adult_password_locked') locked(d);
          else if (d.reason === 'adult_password_missing') missing();
          else field.setError(ctx.api.messageOf(e));
        } finally { busy = false; el.classList.remove('is-busy'); }
      },
    });
    show(h('div.adultos-step.adultos-unlock',
      head(null, 'Escribe la contraseña de adultos', 'Es la contraseña de adultos de este juego: la misma para todas las cuentas. Los peques no la saben.'),
      h('div.adultos-unlock__form', field, enterBtn),
      forgotHelp()));
  }

  /* ---------------- bloqueo por fallos ---------------- */
  function locked(details) {
    const deadline = localDeadline(ctx, details);
    const cd = Countdown(deadline, () => { ctx.sfx.play('unlock'); unlock('Ya puedes volver a probar.'); }, 'Tiempo hasta poder volver a escribir la contraseña');
    show(h('div.adultos-step.adultos-step--center',
      h('span.adultos-step__badge.is-warn', icon('candado', { size: 44 })),
      head(null, 'Entrada en pausa por seguridad', `${lockReason(details?.scope)} Con esta cuenta no se puede entrar mientras dura la pausa, ni con la contraseña buena. Podrás volver a probar en:`),
      cd.el,
      forgotHelp()));
    cleanups.push(cd.stop);
  }

  /* ---------------- el servidor no tiene contraseña de adultos ---------------- */
  function missing() {
    const retry = Button({
      label: 'Comprobar de nuevo', icon: 'recargar', size: 'lg', attrs: { 'data-first': '' },
      onClick: async () => {
        try {
          const status = await ctx.api.get('/adults/status');
          if (status.configured) { ctx.sfx.play('unlock'); el.start(status); }
          else toast.info('Todavía falta configurar la contraseña de adultos en el servidor.', { id: 'adultos-entrada' });
        } catch (e) { if (e?.name !== 'AbortError') toast.error(ctx.api.messageOf(e), { id: 'adultos-entrada' }); }
      },
    });
    show(h('div.adultos-step.adultos-missing-step', { dataset: { missing: '' } },
      h('span.adultos-step__badge.is-warn', icon('ajustes', { size: 44 })),
      head('Aviso para quien gestiona el juego', 'Falta configurar la contraseña de adultos en el servidor',
        'La zona de adultos se abre con una contraseña de adultos que pone quien gestiona el servidor del juego. Todavía no hay ninguna, así que de momento nadie puede entrar aquí ni crear cuentas de profe.'),
      MissingConfigHelp(),
      h('div.adultos-step__actions', retry)));
  }

  /* ---------------- arranque ---------------- */
  el.start = (status) => {
    if (status && status.configured === false) return missing();
    if (status?.lockedUntil) return locked({ lockedUntil: status.lockedUntil, scope: status.lockScope ?? undefined });
    return unlock();
  };
  el.start(o.status);
  return el;
}

/**
 * Vuelve a pedir la contraseña de adultos en un diálogo (la sesión de adulto caducó). No cambia de pantalla: lo que se
 * estaba viendo sigue detrás. Resuelve true si se ha vuelto a entrar (y llama a onUnlocked(res)), false si se sale.
 * o: { onUnlocked(res), onExit(), reason: 'expired'|'invalid'|'missing' }
 */
export function passwordDialog(ctx, o = {}) {
  let busy = false, done = false, timer = 0;
  const msg = h('p.adultos-reauth__text', o.reason === 'invalid'
    ? 'La sesión de adulto se ha cerrado. Escribe la contraseña de adultos para seguir donde estabas.'
    : 'Por seguridad, la sesión de adulto dura 10 minutos. Escribe la contraseña de adultos para seguir donde estabas.');
  const lockBox = h('div.adultos-reauth__lock', { hidden: true });
  const field = AdultPasswordField({ onEnter: () => enterBtn.press() });
  const enterBtn = Button({
    label: 'Seguir', icon: 'check', block: true,
    onClick: async () => {
      if (busy) return;
      if (!field.value.trim()) { field.setError('Escribe la contraseña de adultos.'); field.focus(); return; }
      busy = true;
      try {
        const res = await ctx.api.post('/adults/unlock', { password: field.value }, Q);
        ctx.sfx.play('unlock');
        done = true;
        o.onUnlocked?.(res);
        m.close(true);
      } catch (e) {
        if (e?.name === 'AbortError') return;
        const d = e.details ?? {};
        if (d.reason === 'wrong_adult_password') { field.value = ''; field.setError(`No es la contraseña de adultos.${attemptsText(d.attemptsLeft)}`); field.focus(); }
        else if (d.reason === 'adult_password_locked') showLock(d);
        else field.setError(ctx.api.messageOf(e));
      } finally { busy = false; }
    },
  });
  const form = h('div.adultos-reauth__form', field, enterBtn);
  function showLock(d) {
    const deadline = localDeadline(ctx, d);
    form.hidden = true; lockBox.hidden = false;
    const num = h('b.t-num');
    lockBox.replaceChildren(icon('candado', { size: 34 }), h('p', `${lockReason(d.scope)} Podrás volver a probar en `, num, '.'));
    const tick = () => {
      const left = deadline - Date.now();
      num.textContent = left > 3_600_000 ? fmtWait(left / 1000) : fmtClock(left);
      if (left <= 0) { clearInterval(timer); form.hidden = false; lockBox.hidden = true; field.clearState(); field.setHint('Ya puedes volver a probar.'); field.focus(); }
    };
    clearInterval(timer); timer = setInterval(tick, 500); tick();
  }
  const salir = Button({ label: 'Salir de la zona de adultos', icon: 'salir', variant: 'ghost', onClick: () => m.close(false) });
  const m = openModal({
    title: 'Escribe la contraseña de adultos', size: 'sm', dismissible: false, closeButton: false, class: 'adultos-reauth', role: 'alertdialog',
    hero: h('span.adultos-reauth__hero', icon('adultos', { size: 64 })),
    content: [msg, lockBox, form],
    actions: [salir],
  });
  queueMicrotask(() => field.focus());
  return m.closed.then((r) => {
    clearInterval(timer);
    if (!done) o.onExit?.();
    return r === true && done;
  });
}

export { plural };
