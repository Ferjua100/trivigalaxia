// TriviGalaxia — zona de adultos · CUENTAS · «Contraseña nueva» para un alumno (docs/CONTROL.md §1.5).
//
//   openPasswordDialog(ctx, zona, cuenta)    escribirla o «Proponer una» → POST /adults/accounts/:id/password → se enseña una vez
//
// La contraseña solo existe en este diálogo: ni se guarda ni se vuelve a pedir al servidor.

import { h, fx } from '/js/core/dom.js';
import { ACCOUNT } from '/shared/constants.js';
import { Button, TextField, openModal } from '/js/ui/index.js';
import { avatarEl, icon } from '/js/art/index.js';
import { CopyButton } from '/js/views/sala/comun.js';

// Fáciles de leer y de escribir para un niño: cortas, sin tildes y sin «ñ». El adjetivo vale para él y para ella.
const NOUNS = ['tigre', 'luna', 'cometa', 'delfin', 'planeta', 'rana', 'panda', 'koala', 'leon', 'loro', 'pulpo', 'robot', 'limon', 'pera', 'tren', 'pirata', 'dado', 'faro', 'sol', 'marte', 'saturno', 'canguro', 'nube', 'barco', 'pelota', 'guitarra', 'castillo', 'puente'];
const MORE = ['azul', 'rosa', 'gris', 'verde', 'naranja', 'celeste', 'feliz', 'alegre', 'dulce', 'amable', 'valiente', 'brillante', 'elegante', 'puntual', 'veloz', 'suave'];
/** Número al azar de 0 a n-1, sin favorecer a ninguno. */
function random(n) {
  const limit = Math.floor(2 ** 32 / n) * n, buffer = new Uint32Array(1);
  do crypto.getRandomValues(buffer); while (buffer[0] >= limit);
  return buffer[0] % n;
}
/** Dos palabras y dos cifras: «tigre-azul-47». */
export const proposePassword = () => `${NOUNS[random(NOUNS.length)]}-${MORE[random(MORE.length)]}-${10 + random(90)}`;

export function openPasswordDialog(ctx, z, account) {
  let busy = false;
  const field = TextField({
    label: 'Contraseña nueva', name: 'clave-alumno', autocomplete: 'off', maxLength: ACCOUNT.passwordMax, icon: 'candado',
    hint: `Al menos ${ACCOUNT.passwordMin} letras o números. Mejor si es fácil de escribir.`, autofocus: true, onEnter: () => go.press(),
  });
  const propose = Button({ label: 'Proponer una', icon: 'recargar', variant: 'secondary', dataset: { act: 'proponer' }, onClick: () => { field.value = proposePassword(); field.clearState(); fx.bump(field.querySelector('.field__box')); } });
  const hero = h('span.adultos-clave__hero', avatarEl(account.avatar, { size: 92, frame: account.frame }));

  const go = Button({
    label: 'Cambiar contraseña', icon: 'check', dataset: { act: 'cambiar-clave' },
    onClick: async () => {
      if (busy) return;
      const newPassword = field.value;
      if (newPassword.length < ACCOUNT.passwordMin) { field.setError(`Tiene que tener al menos ${ACCOUNT.passwordMin} letras o números.`); field.focus(); return; }
      busy = true; go.setLoading(true);
      try {
        await z.adult.post(`/adults/accounts/${account.id}/password`, { newPassword });
        done(newPassword);
      } catch (e) {
        if (e?.name === 'AbortError') return;
        field.setError(e.isNetwork ? 'No hay conexión: comprueba internet y vuelve a pulsar.' : ctx.api.messageOf(e));
        field.focus();
      } finally { busy = false; go.setLoading(false); }
    },
  });
  const m = openModal({
    title: `Contraseña nueva para ${account.username}`, size: 'md', align: 'left', class: 'adultos-clave-modal', hero,
    content: h('div.adultos-clave',
      h('p', 'Escribe una o pide que te propongamos una. ', h('b', 'La de ahora dejará de valer'), ' y se cerrarán las sesiones que tenga abiertas.'),
      h('div.adultos-clave__row', field, propose)),
    actions: [Button({ label: 'Cancelar', variant: 'ghost', onClick: () => m.close() }), go],
  });

  /** Se enseña una sola vez: aquí el adulto la copia o la apunta. */
  function done(password) {
    ctx.sfx.play('correct');
    const box = h('p.adultos-clave__seen', { tabindex: '-1', dataset: { clave: '' } }, password);
    m.setTitle('Contraseña cambiada');
    m.setContent(h('div.adultos-clave', { role: 'status' },
      h('p', h('b', account.username), ' ya puede entrar con esta contraseña:'),
      h('div.adultos-clave__show', box, CopyButton({ text: password, size: 'md', dataset: { act: 'copiar-clave' }, onCopy: (ok) => { if (!ok) { getSelection()?.selectAllChildren(box); } } })),
      h('ul.adultos-clave__notes',
        h('li', icon('ojo', { size: 22 }), h('span', h('b', 'Apúntala o cópiala ahora: '), 'no se volverá a enseñar.')),
        h('li', icon('perfil', { size: 22 }), h('span', 'Después la puede cambiar en Ajustes.')),
        h('li', icon('candado', { size: 22 }), h('span', 'Su código secreto para recuperar la cuenta sigue siendo el mismo.')))));
    const close = Button({ label: 'Ya la tengo', icon: 'check', dataset: { act: 'clave-lista' }, onClick: () => m.close(true) });
    m.setActions([close]);
    close.focus({ preventScroll: true });
  }
  return m;
}
