// TriviGalaxia — RECUPERAR LA CONTRASEÑA · #/recuperar
//
// Apodo + código de recuperación + contraseña nueva → POST /api/auth/recover. El servidor abre sesión y devuelve un
// código NUEVO (el usado deja de valer): se enseña en #/codigo-secreto igual que en el registro.
// Acepta `?apodo=` (lo pasa #/entrar) y `?volver=`.

import '/js/core/stale.js?e=2';   // siempre la primera: recarga las pestañas que se quedaron con una versión anterior
import { h, useCss, animate } from '../core/dom.js';
import { ACCOUNT } from '/shared/constants.js';
import { Button, LinkButton, TextField, alertDialog } from '../ui/index.js';
import { artIcon } from '../ui/glyphs.js';
import { AuthScene, cooldown, retrySeconds, safeReturnPath, pendingCode, rememberNewDay } from './registro/escena.js';

const norm = (s) => String(s ?? '').trim().toLowerCase();

export default async function recuperar(ctx) {
  await useCss('/css/views/registro.css');
  const volver = safeReturnPath(ctx.query.volver);
  const punteroFino = window.matchMedia?.('(pointer: fine)').matches;
  const apodoInicial = typeof ctx.query.apodo === 'string' ? ctx.query.apodo.slice(0, ACCOUNT.usernameMax) : '';
  let enviando = false;

  const fUser = TextField({
    label: 'Tu apodo', name: 'username', icon: 'perfil', placeholder: 'El apodo con el que juegas', maxLength: 40, autocomplete: 'username',
    value: apodoInicial, autofocus: punteroFino && !apodoInicial,
    onInput: () => { aviso.hidden = true; sincronizarBloqueo(); }, onEnter: () => fCode.focus(),
  });
  const fCode = TextField({
    label: 'Tu código de recuperación', name: 'recovery-code', icon: 'llave', placeholder: 'LUNA-COMETA-1234', maxLength: 60, autocomplete: 'off',
    autocapitalize: 'characters', autofocus: punteroFino && !!apodoInicial, class: 'registro-codefield',
    hint: 'Es el que guardaste al crear tu jugador: dos palabras y cuatro números.',
    transform: (t) => t.toUpperCase().replace(/\s+/g, '-').replace(/-{2,}/g, '-'),
    onInput: () => { aviso.hidden = true; }, onEnter: () => fPass.focus(),
  });
  const fPass = TextField({
    label: 'Tu contraseña nueva', name: 'new-password', type: 'password', icon: 'candado', placeholder: 'Invéntate una nueva', maxLength: ACCOUNT.passwordMax, autocomplete: 'new-password',
    hint: `Mínimo ${ACCOUNT.passwordMin} letras o números. Pulsa el ojo para verla.`,
    onInput: () => { aviso.hidden = true; }, onEnter: () => enviar.press(),
  });
  const aviso = h('div.registro-alert', { role: 'alert', hidden: true });
  const espera = h('div.registro-alert.registro-alert--wait', { role: 'status', hidden: true });
  const enviar = Button({ label: 'Cambiar contraseña', iconRight: 'next', size: 'lg', shine: true, onClick: () => cambiar() });
  const entrar = LinkButton({ label: 'Ya me acuerdo: entrar', onClick: () => ctx.navigate('/entrar', { query: { ...(fUser.value.trim() ? { apodo: fUser.value.trim() } : {}), ...(volver ? { volver } : {}) } }) });

  const sinCodigo = LinkButton({
    label: 'No encuentro mi código',
    onClick: () => alertDialog({
      title: '¿No encuentras tu código?', icon: 'llave', size: 'md', okLabel: 'Entendido',
      message: h('ul.registro-help',
        h('li', 'Búscalo donde lo guardaste: un papel, una foto o un archivo llamado ', h('b', '«trivigalaxia-codigo-…»'), ' en la carpeta de descargas.'),
        h('li', 'Si tu jugador sigue abierto en otro ordenador o tableta, una persona adulta puede crear un código nuevo en ', h('b', 'Ajustes › Zona de adultos'), '.'),
        h('li', 'Si juegas en el cole, díselo a tu ', h('b', 'profe'), ': puede ponerte una contraseña nueva.'),
        h('li', 'TriviGalaxia no guarda correos ni teléfonos: sin contraseña y sin código solo puede ayudarte una persona adulta de tu cole o de tu familia.')),
    }),
  });

  const form = h('form.registro-step', { novalidate: '', 'on:submit': (e) => e.preventDefault() }, fUser, fCode, fPass);
  const escena = AuthScene(ctx, {
    mood: 'think', say: '¿Se te ha olvidado? ¡No pasa nada! Con tu código de recuperación lo arreglamos.',
    back: () => ctx.back('/entrar'),
    title: 'Recuperar mi cuenta',
    content: [form, aviso, espera],
    footer: [enviar, h('div.registro-links', sinCodigo, entrar)],
  });
  escena.footer.classList.add('registro-footer--stack');

  const bloqueo = cooldown(ctx, {
    key: 'recuperar', button: enviar, note: espera,
    text: (t) => `Demasiados intentos seguidos. Podrás probar otra vez en ${t}.`,
    onEnd: () => escena.say('¡Ya puedes probar otra vez! Mira bien el código, letra a letra.', 'happy', 2200),
  });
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

  async function cambiar() {
    if (enviando) return;
    const username = fUser.value.trim(), recoveryCode = fCode.value.trim(), newPassword = fPass.value;
    if (bloqueo.active && (!bloqueo.scope || bloqueo.scope === norm(username))) return;
    aviso.hidden = true;
    if (!username) { fUser.setError('Escribe tu apodo.'); fUser.focus(); return; }
    if (!recoveryCode) { fCode.setError('Escribe tu código de recuperación.'); fCode.focus(); return; }
    if (newPassword.length < ACCOUNT.passwordMin) { fPass.setError(`La contraseña nueva necesita al menos ${ACCOUNT.passwordMin} letras o números.`); fPass.focus(); return; }
    if (newPassword.toLowerCase() === username.toLowerCase()) { fPass.setError('No uses tu apodo como contraseña: sería muy fácil de adivinar.'); fPass.focus(); return; }
    enviando = true;
    try {
      const res = await ctx.api.post('/auth/recover', { username, recoveryCode, newPassword }, { silent429: true });   // la tarjeta explica la espera
      if (res.recoveryCode) pendingCode.set({ username: res.user.username, code: res.recoveryCode, origin: 'recuperar', volver });
      rememberNewDay(ctx, res);
      ctx.sfx.play('unlock');
      ctx.session.setMe(res.user);
      await ctx.navigate(res.recoveryCode ? '/codigo-secreto' : (volver ?? '/inicio'), { replace: true, transition: 'slide' });
    } catch (e) {
      enviando = false;
      if (e.name === 'AbortError') return;
      if (ctx.api.is(e, 'rate_limited')) {
        bloqueo.start(retrySeconds(e), { scope: norm(username) });
        escena.say('¡Uy, muchos intentos! Descansamos un momento. Busca bien tu código mientras tanto.', 'think', 0);
        ctx.sfx.play('error');
        return;
      }
      if (ctx.api.is(e, 'invalid_recovery')) {
        fCode.setError('El apodo o el código no coinciden. Míralos despacio y prueba otra vez.');
        fCode.focus();
        escena.say('¡Casi! Comprueba el apodo y copia el código letra a letra.', 'sad-soft', 2400);
        return;
      }
      const campo = e.details?.field;
      if (campo === 'username') { fUser.setError(e.message); fUser.focus(); return; }
      if (campo === 'recoveryCode') { fCode.setError(e.message); fCode.focus(); return; }
      if (campo === 'newPassword' || campo === 'password') { fPass.setError(e.message); fPass.focus(); return; }
      ctx.sfx.play('error');
      escena.say('¡Vaya! Algo no ha ido bien. Vamos a intentarlo otra vez.', 'sad-soft', 2400);
      mostrarAviso(e.isNetwork ? 'No hay conexión con el juego. Comprueba el wifi y pulsa el botón otra vez.' : ctx.api.messageOf(e));
    }
  }

  return { el: escena.el, onShow: escena.onShow };
}
