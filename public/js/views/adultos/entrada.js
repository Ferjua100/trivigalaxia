// TriviGalaxia — ENTRADA a la zona de adultos (docs/API.md §17.1).
//
//   const card = EntryCard(ctx, { status, onEnter: (res) => abrirZona(res) });   // res = { adultToken, expiresAt, expiresInSeconds }
//   host.append(card);  card.focusFirst();
//   const ok = await pinDialog(ctx, { onUnlocked: (res) => adult.set(res) });     // volver a pedir el PIN sin cambiar de pantalla
//
// Dos modos (GET /adults/status → pinMode):
//   'master'   PIN de adultos de la instalación (decisión del dueño): solo «unlock» y «locked». No hay puerta, ni crear
//              PIN, ni «olvidé el PIN» con el código de recuperación; si se olvida, lo restablece quien gestiona el servidor.
//   'account'  cada cuenta tiene su PIN (pasos de abajo).
//
// Pasos de la tarjeta (cada uno sustituye al anterior con una animación corta):
//   gate     puerta parental: «¿Cuánto es 347 × 68?» (la operación la propone el servidor; 3 intentos, caduca a los 2 min)
//   create   primera vez: elegir PIN y repetirlo → POST /adults/pin
//   unlock   ya hay PIN: PinPad → POST /adults/unlock (fallos con «te quedan N intentos»)
//   locked   PIN bloqueado: cuenta atrás hasta `lockedUntil` (también bloquea el restablecimiento)
//   forgot   PIN olvidado: explica qué hace falta → puerta → código de recuperación + PIN nuevo → POST /adults/pin/reset
//   blocked  puerta bloqueada por fallos (429 gate_blocked): cuenta atrás

import { h, fx } from '/js/core/dom.js';
import { Button, LinkButton, PinPad, TextField, openModal, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { fmtClock, fmtWait } from './sesion.js';
import { fmtWhen, pinResetPending } from './comun.js';

const Q = { silent429: true };   // los bloqueos (429) los explica la propia pantalla con su cuenta atrás
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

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

/**
 * Tarjeta de entrada.
 * o: { status (GET /adults/status), onEnter(res, { created, reset }), onMood(mood, ms) (para que Lumi reaccione) }
 */
export function EntryCard(ctx, o = {}) {
  const body = h('div.adultos-entry__body', { aria: { live: 'polite' } });
  let master = o.status?.pinMode === 'master';
  const el = h('div.adultos-entry__card.panel.panel--glass', body);
  let cleanups = [];
  let busy = false;
  const cleanup = () => { cleanups.forEach((fn) => { try { fn(); } catch { /* */ } }); cleanups = []; };
  ctx.onCleanup(cleanup);

  function show(...nodes) {
    cleanup();
    body.replaceChildren(...nodes);
    fx.slideUp(body, { duration: 300 });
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

  // Si el PIN se cambió con el código de recuperación (y aún no se ha creado un código nuevo aquí), se avisa al adulto:
  // puede haberlo hecho un niño que vio el código al registrarse (docs/API.md §17.1).
  const resetAt = o.status?.pinResetAt ?? null;
  const resetNotice = () => (pinResetPending(ctx.session.me?.username, resetAt)
    ? h('div.adultos-callout.adultos-callout--warn', { role: 'note', dataset: { pinReset: '' } },
      icon('candado', { size: 26 }),
      h('p', h('b', `El PIN se cambió con el código de recuperación el ${fmtWhen(resetAt)}.`),
        ' Si no fuiste tú (el jugador vio ese código al registrarse), entra con «¿Has olvidado el PIN?» y crea después un código nuevo en ', h('b', 'Cuenta'), '.'))
    : null);

  // Modo maestro: en lugar de «¿Has olvidado el PIN?» (que usaría el código de recuperación que ve el niño).
  const masterHelp = () => h('div.adultos-callout.adultos-master-help', { role: 'note' },
    icon('info', { size: 26 }),
    h('div', h('p', h('b', '¿Lo has olvidado? '), 'Quien gestiona el servidor del juego puede restablecerlo.'),
      LinkButton({ label: 'Cómo se restablece', onClick: () => ctx.navigate('/ayuda', { query: { seccion: 'familias' } }) })));

  // El servidor dice que se entra con el PIN de la instalación (p. ej. lo acaban de activar): se pasa a pedirlo.
  const toMaster = () => { master = true; unlock(null, 'En este servidor se entra con el PIN de adultos de la instalación.'); };

  const fail = (e) => {
    if (e?.name === 'AbortError') return;
    toast.error(ctx.api.messageOf(e), { id: 'adultos-entrada' });
  };

  /* ---------------- puerta parental ---------------- */
  async function gate(purpose = 'create') {
    const loading = h('div.adultos-step', head(purpose === 'reset' ? 'PIN olvidado · paso 1 de 2' : 'Primera vez · paso 1 de 2', 'Comprueba que eres una persona adulta', 'Preparando la operación…'),
      h('div.adultos-gate__q.is-loading', h('span.skeleton.skeleton--text')));
    show(loading);
    let ch;
    try { ch = await ctx.api.post('/adults/gate', {}, Q); }
    catch (e) {
      if (e?.name === 'AbortError') return;
      // pedir demasiadas operaciones seguidas también bloquea un rato (el servidor lo dice en el mensaje): se explica así,
      // no con «demasiados intentos», que es para cuando se ha fallado la respuesta
      if (ctx.api.is(e, 'rate_limited') && e.details?.reason === 'gate_blocked') return blocked(purpose, e.details, { asked: /operaciones/i.test(e.message ?? '') });
      if (e.details?.reason === 'master_pin_mode') return toMaster();
      return show(h('div.adultos-step', head(null, 'No hemos podido preparar la operación', ctx.api.messageOf(e)),
        h('div.adultos-step__actions', Button({ label: 'Reintentar', icon: 'recargar', size: 'lg', attrs: { 'data-first': '' }, onClick: () => gate(purpose) }),
          backLink(purpose))));
    }
    paintGate(ch, purpose);
  }

  function paintGate(ch, purpose, note) {
    let left = ch.attempts ?? 3;
    const field = TextField({
      label: 'Resultado', type: 'text', inputmode: 'numeric', maxLength: 5, autocomplete: 'off', name: 'resultado',
      hint: `Tienes ${plural(left, 'intento', 'intentos')}.`, onEnter: () => check.press(),
      transform: (v) => v.replace(/\D/g, ''),
    });
    field.input.setAttribute('data-first', '');
    const check = Button({
      label: 'Comprobar', icon: 'check', size: 'lg', block: true,
      onClick: async () => {
        const answer = field.value.trim();
        if (!answer) { field.setError('Escribe el resultado.'); ctx.sfx.play('error'); field.focus(); return; }
        try {
          const res = await ctx.api.post('/adults/gate/answer', { challengeId: ch.challengeId, answer: Number(answer) }, Q);
          ctx.sfx.play('unlock'); o.onMood?.('cheer', 1600);
          if (purpose === 'reset') resetForm(res.gateToken);
          else if (res.hasPin) unlock(null, 'Esta cuenta ya tiene PIN: escríbelo para entrar.');
          else createPin(res.gateToken);
        } catch (e) {
          if (e?.name === 'AbortError') return;
          const reason = e.details?.reason;
          if (reason === 'wrong_answer') {
            o.onMood?.('think', 1800);
            left = e.details.attemptsLeft ?? 0;
            if (left > 0) { field.setError(`No es correcto. Te ${left === 1 ? 'queda' : 'quedan'} ${plural(left, 'intento', 'intentos')}.`); field.value = ''; field.focus(); }
            else { await gate(purpose); toast.info('Se acabaron los intentos de esa operación. Prueba con esta.', { id: 'adultos-gate' }); }
          } else if (reason === 'gate_expired') { await gate(purpose); toast.info('Esa operación había caducado. Aquí tienes otra.', { id: 'adultos-gate' }); }
          else if (reason === 'gate_blocked') blocked(purpose, e.details);
          else if (reason === 'master_pin_mode') toMaster();
          else fail(e);
        }
      },
    });
    const [a, b] = [ch.a, ch.b];
    const q = h('div.adultos-gate__q', { role: 'img', aria: { label: `¿Cuánto es ${a} por ${b}?` } },
      h('span.t-num', String(a)), h('span.adultos-gate__op', '×'), h('span.t-num', String(b)), h('span.adultos-gate__op', '='), h('span.adultos-gate__blank', '?'));
    const otra = LinkButton({ label: 'Otra operación', onClick: () => gate(purpose) });
    show(h('div.adultos-step',
      head(purpose === 'reset' ? 'PIN olvidado · paso 1 de 2' : 'Primera vez · paso 1 de 2', 'Comprueba que eres una persona adulta',
        'Resuelve esta multiplicación para continuar. Puedes usar papel y lápiz.'),
      q,
      h('div.adultos-gate__form', field, check),
      note ? h('p.adultos-step__note', note) : null,
      h('div.adultos-step__links', otra, backLink(purpose))));
  }

  function blocked(purpose, details, { asked = false } = {}) {
    const deadline = localDeadline(ctx, details);
    const cd = Countdown(deadline, () => gate(purpose), 'Tiempo hasta poder volver a probar');
    show(h('div.adultos-step.adultos-step--center',
      h('span.adultos-step__badge.is-warn', icon('candado', { size: 44 })),
      asked
        ? head(null, 'Has pedido muchas operaciones seguidas', 'Por seguridad, hay que esperar unos minutos antes de pedir otra. Podrás volver a probar en:')
        : head(null, 'Demasiados intentos', 'Por seguridad, la operación queda en pausa unos minutos. Podrás volver a probar en:'),
      cd.el,
      h('div.adultos-step__links', backLink(purpose))));
    cleanups.push(cd.stop);
  }

  const backLink = (purpose) => (purpose === 'reset'
    ? LinkButton({ label: 'Volver a escribir el PIN', onClick: () => unlock() })
    : null);

  /* ---------------- crear PIN ---------------- */
  function createPin(gateToken, kicker = 'Primera vez · paso 2 de 2') {
    let first = null;
    const pad = PinPad({
      label: 'Elige un PIN de 4 cifras', hint: 'Evita fechas o números fáciles de adivinar.',
      onComplete: async (pin) => {
        if (busy) return;
        if (first === null) {
          first = pin; pad.clear();
          pad.querySelector('.pinpad__label').textContent = 'Repítelo para confirmar';
          pad.setHint('Escribe el mismo PIN otra vez.');
          fx.bump(pad.querySelector('.pinpad__dots'));
          return;
        }
        if (pin !== first) {
          first = null;
          pad.querySelector('.pinpad__label').textContent = 'Elige un PIN de 4 cifras';
          pad.setError('Los dos PIN no coinciden. Vuelve a elegirlo.');
          return;
        }
        busy = true; el.classList.add('is-busy');
        try {
          const res = await ctx.api.post('/adults/pin', { gateToken, pin });
          ctx.sfx.play('unlock');
          o.onEnter?.(res, { created: true });
        } catch (e) {
          if (e?.name === 'AbortError') return;
          const reason = e.details?.reason;
          if (reason === 'gate_required') { toast.info('Ha pasado demasiado tiempo. Resuelve otra operación, por favor.', { id: 'adultos-gate' }); gate('create'); }
          else if (reason === 'pin_exists') unlock(null, 'Esta cuenta ya tiene PIN: escríbelo para entrar.');
          else if (reason === 'master_pin_mode') toMaster();
          else { first = null; pad.setError(ctx.api.messageOf(e)); }
        } finally { busy = false; el.classList.remove('is-busy'); }
      },
    });
    show(h('div.adultos-step.adultos-step--center',
      head(kicker, 'Crea el PIN de adultos', 'Lo pediremos cada vez que alguien quiera entrar aquí. Guárdalo donde no lo vean los peques.'),
      pad));
    queueMicrotask(() => pad.focus());
  }

  /* ---------------- entrar con PIN ---------------- */
  function unlock(_, note) {
    const pad = PinPad({
      label: 'PIN de adultos', hint: note ?? '',
      onComplete: async (pin) => {
        if (busy) return;
        busy = true; el.classList.add('is-busy');
        try {
          const res = await ctx.api.post('/adults/unlock', { pin }, Q);
          ctx.sfx.play('unlock');
          o.onEnter?.(res, { created: false });
        } catch (e) {
          if (e?.name === 'AbortError') return;
          const d = e.details ?? {};
          if (d.reason === 'wrong_pin') pad.setError(`PIN incorrecto. ${d.attemptsLeft === 1 ? 'Te queda 1 intento' : `Te quedan ${d.attemptsLeft} intentos`} antes de un bloqueo temporal.`);
          else if (d.reason === 'pin_locked') locked(d);
          else if (d.reason === 'no_pin' && !master) gate('create');
          else { pad.setError(ctx.api.messageOf(e)); }
        } finally { busy = false; el.classList.remove('is-busy'); }
      },
    });
    show(master
      ? h('div.adultos-step.adultos-step--center',
        head(null, 'Escribe el PIN de adultos', 'El PIN de 4 cifras de esta instalación del juego.'),
        pad,
        masterHelp())
      : h('div.adultos-step.adultos-step--center',
        head(null, 'Escribe el PIN', 'El PIN de 4 cifras que se creó la primera vez que se entró aquí.'),
        resetNotice(),
        pad,
        h('div.adultos-step__links', LinkButton({ label: '¿Has olvidado el PIN?', onClick: forgot }))));
    queueMicrotask(() => pad.focus());
  }

  /* ---------------- PIN bloqueado ---------------- */
  function locked(details) {
    const deadline = localDeadline(ctx, details);
    const cd = Countdown(deadline, () => { ctx.sfx.play('unlock'); unlock(null, 'Ya puedes volver a probar.'); }, 'Tiempo hasta poder volver a escribir el PIN');
    if (master) {
      // details.scope: 'global' (pausa para todos), 'ip' (esta conexión) o sin scope (esta cuenta)
      const why = { global: 'Se han escrito demasiados PIN equivocados en este servidor y la entrada está en pausa para todos.',
        ip: 'Se han escrito demasiados PIN equivocados desde esta conexión.' }[details?.scope] ?? 'Se ha escrito mal el PIN demasiadas veces seguidas.';
      show(h('div.adultos-step.adultos-step--center',
        h('span.adultos-step__badge.is-warn', icon('candado', { size: 44 })),
        head(null, 'PIN bloqueado por seguridad', `${why} Podrás volver a probar en:`),
        cd.el,
        masterHelp()));
      cleanups.push(cd.stop);
      return;
    }
    show(h('div.adultos-step.adultos-step--center',
      h('span.adultos-step__badge.is-warn', icon('candado', { size: 44 })),
      head(null, 'PIN bloqueado por seguridad', 'Se ha escrito mal demasiadas veces seguidas. Mientras dura el bloqueo no se puede entrar ni poner un PIN nuevo. Podrás volver a probar en:'),
      resetNotice(),
      cd.el,
      h('p.adultos-step__note', 'Cada bloqueo seguido dura el doble que el anterior (hasta 24 horas).'),
      h('div.adultos-step__links', LinkButton({ label: '¿Has olvidado el PIN?', onClick: forgot }))));
    cleanups.push(cd.stop);
  }

  /* ---------------- PIN olvidado ---------------- */
  function forgot() {
    show(h('div.adultos-step',
      head('PIN olvidado', '¿Cómo se pone un PIN nuevo?', null),
      h('ol.adultos-steps-list',
        h('li', h('b', 'Resuelve una multiplicación'), ' para comprobar que eres una persona adulta.'),
        h('li', 'Escribe el ', h('b', 'código de recuperación'), ' de la cuenta (el que se apuntó al crear el jugador, algo como ', h('span.adultos-mono', 'LUNA-COMETA-4821'), ').'),
        h('li', 'Elige el ', h('b', 'PIN nuevo'), '. El código de recuperación sigue valiendo.')),
      h('div.adultos-step__actions',
        Button({ label: 'Tengo el código', icon: 'sala', size: 'lg', attrs: { 'data-first': '' }, onClick: () => gate('reset') }),
        Button({ label: 'Volver', icon: 'back', variant: 'ghost', onClick: () => unlock() })),
      h('div.adultos-callout',
        icon('info', { size: 26 }),
        h('p', h('b', '¿Tampoco tienes el código? '), 'Por seguridad, solo quien administra el servidor del juego (en un colegio, la persona responsable de informática) puede quitar el PIN de una cuenta. Si el jugador sigue abierto en otro dispositivo, allí puede crearse un código nuevo desde esta misma zona.'))));
  }

  function resetForm(gateToken) {
    let newPin = null;
    const code = TextField({
      label: 'Código de recuperación', placeholder: 'LUNA-COMETA-4821', name: 'codigo', autocomplete: 'off', maxLength: 40,
      transform: (v) => v.toUpperCase().replace(/\s+/g, '-'), hint: 'Con guiones, tal como se apuntó.',
      onEnter: () => pad.focus(),
    });
    code.input.setAttribute('data-first', '');
    const pad = PinPad({
      label: 'PIN nuevo', hint: 'Elige 4 cifras y después repítelas.',
      onComplete: async (pin) => {
        if (busy) return;
        if (!code.value.trim()) { code.setError('Escribe primero el código de recuperación.'); pad.clear(); code.focus(); ctx.sfx.play('error'); return; }
        if (newPin === null) { newPin = pin; pad.clear(); pad.querySelector('.pinpad__label').textContent = 'Repite el PIN nuevo'; pad.setHint('Escribe el mismo PIN otra vez.'); return; }
        if (pin !== newPin) { newPin = null; pad.querySelector('.pinpad__label').textContent = 'PIN nuevo'; pad.setError('Los dos PIN no coinciden. Vuelve a elegirlo.'); return; }
        busy = true; el.classList.add('is-busy');
        try {
          const res = await ctx.api.post('/adults/pin/reset', { gateToken, recoveryCode: code.value.trim(), pin }, Q);
          ctx.sfx.play('unlock');
          toast.success('PIN nuevo guardado.', { id: 'adultos-entrada' });
          o.onEnter?.(res, { reset: true });
        } catch (e) {
          if (e?.name === 'AbortError') return;
          const d = e.details ?? {};
          newPin = null; pad.clear(); pad.querySelector('.pinpad__label').textContent = 'PIN nuevo';
          if (d.reason === 'wrong_code') { code.setError(`Ese código no es correcto. ${d.attemptsLeft === 1 ? 'Queda 1 intento' : `Quedan ${d.attemptsLeft} intentos`} antes de un bloqueo temporal.`); code.focus(); }
          else if (d.reason === 'pin_locked') locked(d);
          else if (d.reason === 'gate_required') { toast.info('Ha pasado demasiado tiempo. Resuelve otra operación, por favor.', { id: 'adultos-gate' }); gate('reset'); }
          else if (d.reason === 'master_pin_mode') toMaster();
          else if (d.field === 'recoveryCode') { code.setError(e.message); code.focus(); }
          else pad.setError(ctx.api.messageOf(e));
        } finally { busy = false; el.classList.remove('is-busy'); }
      },
    });
    show(h('div.adultos-step',
      head('PIN olvidado · paso 2 de 2', 'Código de recuperación y PIN nuevo', null),
      h('div.adultos-reset', code, pad),
      h('div.adultos-step__links', LinkButton({ label: 'Volver a escribir el PIN', onClick: () => unlock() }))));
  }

  /* ---------------- arranque ---------------- */
  el.start = (status) => {
    master = status?.pinMode === 'master';
    if (status?.pinLockedUntil) return locked({ lockedUntil: status.pinLockedUntil, scope: status.pinLockScope ?? undefined });
    if (status?.hasPin || master) return unlock();
    return gate('create');
  };
  el.start(o.status);
  return el;
}

/**
 * Vuelve a pedir el PIN en un diálogo (la sesión de adulto caducó). No cambia de pantalla: lo que se estaba
 * viendo sigue detrás. Resuelve true si se ha vuelto a entrar (y llama a onUnlocked(res)), false si se sale.
 * o: { onUnlocked(res), onExit(), reason: 'expired'|'invalid'|'missing' }
 */
export function pinDialog(ctx, o = {}) {
  let busy = false, done = false, timer = 0;
  const msg = h('p.adultos-reauth__text', o.reason === 'invalid'
    ? 'La sesión de adulto se ha cerrado. Escribe el PIN para seguir donde estabas.'
    : 'Por seguridad, la sesión de adulto dura 10 minutos. Escribe el PIN para seguir donde estabas.');
  const lockBox = h('div.adultos-reauth__lock', { hidden: true });
  const pad = PinPad({
    label: 'PIN de adultos',
    onComplete: async (pin) => {
      if (busy) return;
      busy = true;
      try {
        const res = await ctx.api.post('/adults/unlock', { pin }, Q);
        ctx.sfx.play('unlock');
        done = true;
        o.onUnlocked?.(res);
        m.close(true);
      } catch (e) {
        if (e?.name === 'AbortError') return;
        const d = e.details ?? {};
        if (d.reason === 'wrong_pin') pad.setError(`PIN incorrecto. ${d.attemptsLeft === 1 ? 'Te queda 1 intento' : `Te quedan ${d.attemptsLeft} intentos`}.`);
        else if (d.reason === 'pin_locked') showLock(d);
        else pad.setError(ctx.api.messageOf(e));
      } finally { busy = false; }
    },
  });
  function showLock(d) {
    const deadline = localDeadline(ctx, d);
    pad.hidden = true; lockBox.hidden = false;
    const num = h('b.t-num');
    lockBox.replaceChildren(icon('candado', { size: 34 }), h('p', 'PIN bloqueado por demasiados fallos. Podrás volver a probar en ', num, '.'));
    const tick = () => {
      const left = deadline - Date.now();
      num.textContent = left > 3_600_000 ? fmtWait(left / 1000) : fmtClock(left);
      if (left <= 0) { clearInterval(timer); pad.hidden = false; lockBox.hidden = true; pad.clear(); pad.setHint('Ya puedes volver a probar.'); pad.focus(); }
    };
    clearInterval(timer); timer = setInterval(tick, 500); tick();
  }
  const salir = Button({ label: 'Salir de la zona de adultos', icon: 'salir', variant: 'ghost', onClick: () => m.close(false) });
  const m = openModal({
    title: 'Escribe el PIN', size: 'sm', dismissible: false, closeButton: false, class: 'adultos-reauth', role: 'alertdialog',
    hero: h('span.adultos-reauth__hero', icon('adultos', { size: 64 })),
    content: [msg, lockBox, pad],
    actions: [salir],
  });
  queueMicrotask(() => pad.focus());
  return m.closed.then((r) => {
    clearInterval(timer);
    if (!done) o.onExit?.();
    return r === true && done;
  });
}

