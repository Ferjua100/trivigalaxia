// TriviGalaxia — TU CÓDIGO SECRETO · #/codigo-secreto (con sesión)
//
// Enseña el código de recuperación recién creado (tras #/registro o #/recuperar): grande, con «Copiar», «Descargar»
// e «Imprimir», y la casilla «Lo he guardado» obligatoria para continuar.
// El código llega por `pendingCode` (sessionStorage de esta pestaña): así una recarga accidental no lo pierde.
// Al continuar se borra y se va a /tutorial (primera vez) o a `volver` / /inicio. Si `volver` es «unirse», manda él.

import '/js/core/stale.js?e=2';   // siempre la primera: recarga las pestañas que se quedaron con una versión anterior
import { h, useCss, fx } from '../core/dom.js';
import { Button, confirmDialog } from '../ui/index.js';
import { AuthScene, StepBar, pendingCode } from './registro/escena.js';
import { RecoveryCode } from './registro/codigo.js';

const PASOS = ['¿Quién?', 'Apodo', 'Contraseña', 'Curso', 'Avatar', 'Código'];

export default async function registroCodigo(ctx) {
  await useCss('/css/views/registro.css');
  const me = ctx.session.me;
  const pendiente = pendingCode.for(me?.username);
  // quien se registra para entrar en su clase o en una sala va directo allí: el tutorial puede esperar
  const aUnirse = /^\/(mis-clases\/)?unirse(\/|$)/.test(pendiente?.volver ?? '');
  const destino = () => (!aUnirse && pendiente?.origin === 'registro' && !ctx.session.me?.flags?.tutorialDone ? '/tutorial' : (pendiente?.volver ?? '/inicio'));

  // sin código que enseñar (ya guardado, otra pestaña…): no hay nada que hacer aquí
  if (!pendiente) { ctx.navigate('/inicio', { replace: true }); return h('div'); }

  const esRegistro = pendiente.origin === 'registro';
  let saliendo = false;

  const continuar = Button({
    label: esRegistro ? '¡A jugar!' : 'Continuar', iconRight: 'next', size: 'lg', shine: true, class: 'registro-code__go',
    onClick: () => {
      if (!tarjeta.confirmed) { tarjeta.nudge(); escena.say('¡Espera! Primero guarda tu código y marca la casilla.', 'think', 2200); return; }
      saliendo = true;
      pendingCode.clear();
      return ctx.navigate(destino(), { replace: true, transition: 'zoom' });
    },
  });
  continuar.classList.add('is-waiting');

  const tarjeta = RecoveryCode({
    code: pendiente.code, username: pendiente.username,
    onConfirm: (ok) => {
      continuar.classList.toggle('is-waiting', !ok);
      if (ok) { escena.say('¡Perfecto! Ya tienes tu llave de emergencia.', 'cheer', 1600); ctx.particles.sparks(tarjeta.checkbox.parentElement, { count: 12 }); fx.bump(continuar, { duration: 380 }); }
    },
  });

  const escena = AuthScene(ctx, {
    mood: 'celebrate', back: false, settings: false, class: 'registro-scene--code',
    say: esRegistro ? `¡Bienvenido a bordo, ${pendiente.username}! Antes de despegar, guarda tu código secreto.` : '¡Contraseña cambiada! Te doy un código nuevo: el anterior ya no vale.',
    steps: esRegistro ? StepBar({ steps: PASOS, current: 5, label: 'Pasos para crear tu jugador' }) : null,
    title: esRegistro ? '¡Guarda tu código secreto!' : 'Guarda tu código nuevo',
    content: [tarjeta],
    footer: [continuar],
  });
  escena.footer.classList.add('registro-footer--end');

  // No dejar salir sin guardar el código: solo se enseña esta vez.
  ctx.setLeaveGuard(async () => {
    if (saliendo || tarjeta.confirmed || !ctx.session.authed) { if (tarjeta.confirmed) pendingCode.clear(); return true; }
    const salir = await confirmDialog({
      title: '¿Has guardado tu código?', icon: 'llave',
      message: 'Solo se enseña esta vez. Si sales sin apuntarlo, no podrás recuperar tu cuenta si olvidas la contraseña.',
      confirmLabel: 'Salir sin guardarlo', cancelLabel: 'Volver al código', danger: true,
    });
    if (salir) pendingCode.clear();
    return salir;
  });
  const antesDeCerrar = (e) => { if (!tarjeta.confirmed && !saliendo) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', antesDeCerrar);
  ctx.onCleanup(() => window.removeEventListener('beforeunload', antesDeCerrar));
  ctx.keys({ Enter: () => continuar.press() });

  fx.enter(tarjeta.ticket, 'popIn', { duration: 520, delay: 80 });
  return {
    el: escena.el,
    onShow() {
      escena.onShow();
      ctx.sfx.play('achievement');
      ctx.particles.confetti({ count: 70 });
      ctx.timeout(() => escena.lumi.setMood('happy'), 2600);
    },
  };
}
