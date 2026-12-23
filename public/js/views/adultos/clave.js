// TriviGalaxia — zona de adultos · CUENTAS · «Contraseña nueva» para un alumno (docs/CONTROL.md §1.5).
//
//   openPasswordDialog(ctx, zona, cuenta, { onChanged })    escribirla o «Proponer una» → POST /adults/accounts/:id/password
//
// Aquí solo se enseña la que se acaba de escribir. Para volver a verla está «Ver», en la lista de Cuentas.

import { h, fx } from '/js/core/dom.js';
import { ACCOUNT } from '/shared/constants.js';
import { proposePassword } from '/shared/passwords.js';
import { Button, TextField, openModal } from '/js/ui/index.js';
import { avatarEl, icon } from '/js/art/index.js';
import { CopyButton } from '/js/views/sala/comun.js';

/** @param {{ onChanged?: () => void }} [o] onChanged: la contraseña ya se ha cambiado (el diálogo la sigue enseñando) */
export function openPasswordDialog(ctx, z, account, o = {}) {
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
      // Muchos teclados de móvil dejan un espacio al final: no se vería en la tarjeta y el alumno no podría entrar.
      const newPassword = field.value.trim();
      if (newPassword.length < ACCOUNT.passwordMin) { field.setError(`Tiene que tener al menos ${ACCOUNT.passwordMin} letras o números${field.value === newPassword ? '' : ', sin contar los espacios de los extremos'}.`); field.focus(); return; }
      busy = true; go.setLoading(true);
      try {
        const res = await z.adult.post(`/adults/accounts/${account.id}/password`, { newPassword });
        o.onChanged?.();
        done(newPassword, res.visible);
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
      h('p', 'Escribe una o pide que te propongamos una. ', h('b', 'La de ahora dejará de valer'), ' y se cerrarán las sesiones que tenga abiertas. Podrás volver a verla en Cuentas: no pongas una que uses tú en otros sitios.'),
      h('div.adultos-clave__row', field, propose)),
    actions: [Button({ label: 'Cancelar', variant: 'ghost', onClick: () => m.close() }), go],
  });

  /** `visible`: se podrá volver a ver en Cuentas (si no, hay que apuntarla ahora). */
  function done(password, visible) {
    ctx.sfx.play('correct');
    const box = h('p.adultos-clave__seen', { tabindex: '-1', dataset: { clave: '' } }, password);
    m.setTitle('Contraseña cambiada');
    m.setContent(h('div.adultos-clave', { role: 'status' },
      h('p', h('b', account.username), ' ya puede entrar con esta contraseña:'),
      h('div.adultos-clave__show', box, CopyButton({ text: password, size: 'md', dataset: { act: 'copiar-clave' }, onCopy: (ok) => { if (!ok) { getSelection()?.selectAllChildren(box); } } })),
      h('ul.adultos-clave__notes',
        h('li', icon('ojo', { size: 22 }), visible
          ? h('span', 'Si se le olvida, la podrás ', h('b', 'volver a ver en Cuentas'), ' con el botón «Ver».')
          : h('span', h('b', 'Apúntala o cópiala ahora: '), 'este servidor no puede guardarla para volver a enseñarla.')),
        h('li', icon('perfil', { size: 22 }), h('span', 'La puede cambiar en Ajustes. Si lo hace, dejarás de verla: la suya no la ve nadie.')),
        h('li', icon('candado', { size: 22 }), h('span', 'Su código secreto para recuperar la cuenta sigue siendo el mismo.')))));
    const close = Button({ label: 'Ya la tengo', icon: 'check', dataset: { act: 'clave-lista' }, onClick: () => m.close(true) });
    m.setActions([close]);
    close.focus({ preventScroll: true });
  }
  return m;
}
