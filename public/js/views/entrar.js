// TriviGalaxia — ENTRAR (ya tengo cuenta) · #/entrar
//
// Apodo + contraseña → POST /api/auth/login. Mensajes amables, bloqueo con cuenta atrás cuando el servidor dice
// «demasiados intentos» (429, por apodo), enlace a recuperar la contraseña y respeto de `?volver=`.

import '/js/core/stale.js?e=2';   // siempre la primera: recarga las pestañas que se quedaron con una versión anterior
import { h, useCss, animate } from '../core/dom.js';
import { ACCOUNT } from '/shared/constants.js';
import { Button, LinkButton, TextField } from '../ui/index.js';
import { artIcon } from '../ui/glyphs.js';
import { AuthScene, cooldown, retrySeconds, safeReturnPath, pendingCode, rememberNewDay } from './registro/escena.js';

const norm = (s) => String(s ?? '').trim().toLowerCase();

export default async function entrar(ctx) {
  await useCss('/css/views/registro.css');
  const volver = safeReturnPath(ctx.query.volver);
  const punteroFino = window.matchMedia?.('(pointer: fine)').matches;
  const apodoInicial = typeof ctx.query.apodo === 'string' ? ctx.query.apodo.slice(0, ACCOUNT.usernameMax) : '';
  let fallos = 0, enviando = false;

  const fUser = TextField({
    label: 'Tu apodo', name: 'username', icon: 'perfil', placeholder: 'El apodo con el que juegas', maxLength: 40, autocomplete: 'username',
    value: apodoInicial, autofocus: punteroFino && !apodoInicial,
    onInput: () => { aviso.hidden = true; sincronizarBloqueo(); },
    onEnter: () => (fPass.value ? enviar.press() : fPass.focus()),
  });
  const fPass = TextField({
    label: 'Tu contraseña', name: 'password', type: 'password', icon: 'candado', placeholder: 'Tu contraseña secreta', maxLength: 200, autocomplete: 'current-password',
    autofocus: punteroFino && !!apodoInicial,
    onInput: () => { aviso.hidden = true; },
    onEnter: () => enviar.press(),
  });
  const aviso = h('div.registro-alert', { role: 'alert', hidden: true });
  const espera = h('div.registro-alert.registro-alert--wait', { role: 'status', hidden: true });
  const enviar = Button({ label: '¡Entrar!', iconRight: 'next', size: 'lg', shine: true, onClick: () => entrarYa() });
  const olvidada = LinkButton({ label: 'He olvidado mi contraseña', onClick: () => ctx.navigate('/recuperar', { query: { ...(fUser.value.trim() ? { apodo: fUser.value.trim() } : {}), ...(volver ? { volver } : {}) } }) });
  const crear = LinkButton({ label: 'Crear un jugador nuevo', onClick: () => ctx.navigate('/registro', volver ? { query: { volver } } : undefined) });

  const form = h('form.registro-step', { novalidate: '', 'on:submit': (e) => { e.preventDefault(); } }, fUser, fPass);
  const escena = AuthScene(ctx, {
    mood: 'wave', say: '¡Hola otra vez! Dime tu apodo y tu contraseña y despegamos.',
    title: '¡Bienvenido de nuevo!', subtitle: 'Entra con tu apodo y tu contraseña.',
    content: [form, aviso, espera],
    footer: [enviar, h('div.registro-links', olvidada, crear)],
  });
  escena.footer.classList.add('registro-footer--stack');

  const bloqueo = cooldown(ctx, {
    key: 'entrar', button: enviar, note: espera,
    text: (t) => `Demasiados intentos seguidos. Podrás probar otra vez en ${t}.`,
    onEnd: () => { escena.say('¡Ya puedes probar otra vez! Con calma, seguro que sale.', 'happy', 2000); },
  });
  /** El bloqueo del servidor va por apodo: si escribe otro apodo, puede intentarlo. */
  function sincronizarBloqueo() {
    if (!bloqueo.active) return;
    const mismo = !bloqueo.scope || bloqueo.scope === norm(fUser.value);
    enviar.setDisabled(mismo); espera.hidden = !mismo;
  }
  sincronizarBloqueo();

  function mostrarAviso(msg) {
    aviso.replaceChildren(artIcon('info'), h('span', msg)); aviso.hidden = false;
    animate(aviso, [{ transform: 'scale(.95)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: 'spring', fill: 'none' });
  }

  async function entrarYa() {
    if (enviando) return;
    const username = fUser.value.trim(), password = fPass.value;
    if (bloqueo.active && (!bloqueo.scope || bloqueo.scope === norm(username))) return;
    aviso.hidden = true;
    if (!username) { fUser.setError('Escribe tu apodo.'); fUser.focus(); return; }
    if (!password) { fPass.setError('Escribe tu contraseña.'); fPass.focus(); return; }
    enviando = true;
    try {
      const res = await ctx.api.post('/auth/login', { username, password }, { silent429: true });   // la tarjeta explica la espera con su cuenta atrás
      rememberNewDay(ctx, res);
      ctx.sfx.play('unlock');
      escena.say(`¡Hola, ${res.user.username}! ¡Despegamos!`, 'celebrate', 0);
      ctx.session.setMe(res.user);
      const destino = pendingCode.for(res.user.username) ? '/codigo-secreto' : (volver ?? '/inicio');
      await ctx.navigate(destino, { replace: true, transition: 'zoom' });
    } catch (e) {
      enviando = false;
      if (e.name === 'AbortError') return;
      if (ctx.api.is(e, 'rate_limited')) {
        bloqueo.start(retrySeconds(e), { scope: norm(username) });
        escena.say('¡Uy, muchos intentos! Descansamos un momento. Si no recuerdas la contraseña, puedes recuperarla.', 'think', 0);
        ctx.sfx.play('error');
        return;
      }
      if (ctx.api.is(e, 'invalid_credentials')) {
        fallos++;
        fPass.setError('El apodo o la contraseña no coinciden. ¡Prueba otra vez!');
        fPass.input.select?.(); fPass.focus();
        escena.say(fallos >= 2 ? '¿No te acuerdas? Tranqui: con tu código de recuperación puedes poner una contraseña nueva.' : '¡Casi! Revisa las mayúsculas y prueba otra vez.', 'sad-soft', 2200);
        if (fallos >= 2) animate(olvidada, [{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 500, easing: 'spring', fill: 'none' });
        return;
      }
      const campo = e.details?.field;
      if (campo === 'username') { fUser.setError(e.message); fUser.focus(); return; }
      if (campo === 'password') { fPass.setError(e.message); fPass.focus(); return; }
      ctx.sfx.play('error');
      escena.say('¡Vaya! Algo no ha ido bien. Vamos a intentarlo otra vez.', 'sad-soft', 2400);
      mostrarAviso(e.isNetwork ? 'No hay conexión con el juego. Comprueba el wifi y pulsa «¡Entrar!» otra vez.' : ctx.api.messageOf(e));
    }
  }

  return { el: escena.el, onShow: escena.onShow };
}
