// TriviGalaxia — zona de adultos · CUENTA (docs/API.md §17.2).
//
//   const cuenta = Cuenta(ctx, zona, { onDeleted });   (.load() al mostrarla)
//
//   Contraseña de adultos POST /adults/adult-password            (la de TODA la instalación: actual + nueva dos veces, en un diálogo;
//                                                                 cierra las demás sesiones de adulto)
//   Código de recuperación POST /adults/recovery-code            (confirmación + tarjeta RecoveryCode de registro/codigo.js)
//   Contraseña del jugador POST /adults/password                 (nueva + repetir; cierra los demás dispositivos)
//   Descargar los datos    GET  /adults/export                    (JSON con un Blob: lleva la cabecera X-Adult-Token)
//   Borrar la cuenta       POST /adults/delete-account            (doble confirmación: apodo + contraseña; luego portada)

import { h, fx, useCss, fmtNumber, plural } from '/js/core/dom.js';
import { Panel, Button, TextField, openModal, confirmDialog, toast } from '/js/ui/index.js';
import { avatarEl, icon } from '/js/art/index.js';
import { ACCOUNT } from '/shared/constants.js';
import { SecHead, SaveNote, failBox, loadingBox, downloadJson, fmtDate, gradeName } from './comun.js';
import { AdultPasswordField, ADULT_PASSWORD_MIN, ADULT_PASSWORD_MAX, attemptsText, lockReason, waitText } from './entrada.js';

const TABLE_NAMES = {
  owned_items: 'objetos de la colección', owned_packs: 'planetas', powerups: 'comodines', sessions: 'sesiones abiertas', wallet_log: 'movimientos de monedas',
  custom_packs: 'paquetes creados', custom_questions: 'preguntas creadas', owned_custom_packs: 'paquetes de los profes', teacher_gifts: 'premios de monedas de su profe', friends: 'amistades', friend_requests: 'solicitudes de amistad',
  answer_stats: 'estadísticas de respuestas', game_results: 'partidas', achievements: 'logros', missions: 'misiones', adventure_progress: 'niveles de Campaña',
};

export function Cuenta(ctx, z, o = {}) {
  const body = h('div.adultos-sec__body');
  const el = h('section.adultos-sec', SecHead({ icon: 'perfil', title: 'Cuenta', text: 'Contraseña de adultos, código de recuperación, contraseña del jugador, descarga de datos y borrado de la cuenta.' }), body);

  el.load = async () => {
    body.replaceChildren(loadingBox(4, { label: 'Cargando la cuenta' }));
    try { paint(await z.overview()); }
    catch (e) {
      if (e?.name === 'AbortError' || ctx.api.is(e, 'unauthorized')) return;
      body.replaceChildren(failBox(ctx, e, el.load));
    }
  };

  function paint(ov) {
    const me = ctx.session.me ?? {};
    const acc = ov.account ?? { username: me.username, grade: me.grade, createdAt: me.createdAt };

    /* --- ficha --- */
    const ficha = Panel({ pad: 'md', class: 'adultos-ficha' },
      avatarEl(me.equipped?.avatar, { size: 72, frame: me.equipped?.frame }),
      h('dl.adultos-ficha__dl',
        h('div', h('dt', 'Apodo'), h('dd', acc.username)),
        h('div', h('dt', 'Curso'), h('dd', gradeName(acc.grade))),
        acc.createdAt ? h('div', h('dt', 'Alta'), h('dd', fmtDate(acc.createdAt))) : null,
        h('div', h('dt', 'Tipo de cuenta'), h('dd', ov.teacher?.enabled ? 'Cuenta de profe' : 'Alumno o alumna'))));

    /* --- contraseña de adultos (de toda la instalación) --- */
    const adultNote = SaveNote();
    const adultPanel = Panel({ pad: 'md', title: 'Contraseña de adultos', icon: 'candado', class: 'adultos-acc adultos-acc--adult' },
      h('div.adultos-callout', { role: 'note' }, icon('adultos', { size: 24 }),
        h('p', h('b', 'Es la misma para todas las cuentas de este juego.'), ' Con ella se entra en esta zona desde cualquier cuenta y se crean cuentas de profe. Si la cambias, cambia para todos.')),
      h('p.adultos-muted', 'Cámbiala si crees que los peques la conocen. Hace falta la actual. Esta sesión sigue abierta y las demás sesiones de adulto se cierran.'),
      Button({ label: 'Cambiar la contraseña de adultos', icon: 'editar', variant: 'secondary', onClick: () => { changeAdultPassword(adultNote); } }), adultNote);

    /* --- código de recuperación --- */
    const codeNote = SaveNote();
    const codePanel = Panel({ pad: 'md', title: 'Código de recuperación', icon: 'sala', class: 'adultos-acc' },
      h('p.adultos-muted', 'Sirve para poner una contraseña nueva al jugador si la olvida (no abre esta zona). El que se enseñó al registrarse también lo vio el jugador: si quieres, crea uno nuevo y guárdalo tú. El anterior dejará de valer.'),
      Button({ label: 'Crear un código nuevo', icon: 'recargar', variant: 'secondary', onClick: async () => { if (await newCode(acc.username, codeNote)) el.load(); } }), codeNote);

    /* --- contraseña --- */
    const passNote = SaveNote();
    const p1 = TextField({ label: 'Contraseña nueva', type: 'password', name: 'nueva', autocomplete: 'new-password', maxLength: ACCOUNT.passwordMax, hint: `Al menos ${ACCOUNT.passwordMin} caracteres.`, onEnter: () => p2.focus() });
    const p2 = TextField({ label: 'Repítela', type: 'password', name: 'repetir', autocomplete: 'new-password', maxLength: ACCOUNT.passwordMax, onEnter: () => passBtn.press() });
    const passBtn = Button({
      label: 'Cambiar contraseña', icon: 'check',
      onClick: async () => {
        const a = p1.value, b = p2.value;
        if (a.length < ACCOUNT.passwordMin) { p1.setError(`Tiene que tener al menos ${ACCOUNT.passwordMin} caracteres.`); p1.focus(); return; }
        if (a !== b) { p2.setError('Las dos contraseñas no coinciden.'); p2.focus(); return; }
        passNote.saving();
        try {
          await z.adult.post('/adults/password', { newPassword: a });
          p1.value = ''; p2.value = ''; p1.clearState(); p2.clearState();
          passNote.ok('Contraseña cambiada. En los demás dispositivos tendrá que volver a entrar con la nueva.');
          ctx.sfx.play('unlock');
          toast.success('Contraseña cambiada.', { id: 'adultos-guardado' });
        } catch (e) {
          if (e?.name === 'AbortError') return;
          if (e.details?.field === 'newPassword') { p1.setError(e.message); passNote.clear(); }
          else passNote.error(ctx.api.messageOf(e));
        }
      },
    });
    const passPanel = Panel({ pad: 'md', title: 'Contraseña del jugador', icon: 'perfil', class: 'adultos-acc adultos-pass' },
      h('p.adultos-muted', 'Para cuando se olvida: no hace falta saber la anterior.'),
      h('div.adultos-pass__fields', p1, p2), passBtn, passNote);

    /* --- exportar --- */
    const expNote = SaveNote();
    const expPanel = Panel({ pad: 'md', title: 'Descargar todos los datos', icon: 'descargar', class: 'adultos-acc' },
      h('p.adultos-muted', 'Un archivo JSON con todo lo que el juego guarda de esta cuenta (sin contraseñas ni códigos).'),
      Button({ label: 'Descargar datos', icon: 'descargar', onClick: async () => {
        expNote.saving('Preparando el archivo…');
        try {
          const data = await z.exportData({ fresh: true });
          const day = (data.exportedAt ?? new Date().toISOString()).slice(0, 10);
          const bytes = downloadJson(`trivigalaxia-datos-${day}.json`, data);
          const tables = Object.entries(data.tables ?? {});
          const rows = tables.reduce((a, [, r]) => a + (Array.isArray(r) ? r.length : 0), 0);
          expNote.ok(`Descargado: ${plural(tables.length + 1, 'apartado', 'apartados')}, ${fmtNumber(rows + 1)} registros (${fmtNumber(Math.max(1, Math.round(bytes / 1024)))} kB).`);
          el.querySelector('.adultos-export-sum')?.remove();
          expPanel.body.append(h('ul.adultos-export-sum', h('li', 'Datos de la cuenta'),
            tables.map(([k, r]) => { const n = TABLE_NAMES[k] ?? k.replace(/_/g, ' '); return h('li', `${n[0].toUpperCase()}${n.slice(1)}: ${fmtNumber(r.length)}`); })));
          ctx.sfx.play('pop');
        } catch (e) {
          if (e?.name === 'AbortError') return;
          expNote.error(ctx.api.messageOf(e));
        }
      } }), expNote);

    /* --- borrar --- */
    const delPanel = Panel({ pad: 'md', title: 'Borrar la cuenta', icon: 'borrar', class: 'adultos-acc adultos-danger' },
      h('p', 'Borra ', h('b', 'para siempre'), ' el jugador y todo su progreso: nivel, monedas, planetas, amigos, paquetes propios y estadísticas. ',
        h('b', 'No se puede deshacer'), '. Si queréis conservar algo, descargad antes los datos.'),
      Button({ label: 'Borrar la cuenta…', icon: 'borrar', variant: 'danger', onClick: () => deleteFlow(acc.username) }));

    const grid = h('div.adultos-acc-grid', adultPanel, codePanel, passPanel, expPanel);
    body.replaceChildren(h('div.adultos-stack', ficha, grid, delPanel));
    fx.stagger([ficha, ...grid.children, delPanel], { step: 55 });
  }

  /* ------------------------------------------------------------------ */
  /**
   * Cambia la contraseña de adultos de TODA la instalación (POST /adults/adult-password): la actual y la nueva dos veces.
   */
  async function changeAdultPassword(note) {
    let busy = false, result = null;
    const current = AdultPasswordField({ label: 'Contraseña de adultos actual', name: 'actual', onEnter: () => next1.focus() });
    const next1 = AdultPasswordField({ label: 'Contraseña nueva', name: 'nueva-adultos', autocomplete: 'new-password', placeholder: 'Escribe la nueva',
      hint: `De ${ADULT_PASSWORD_MIN} a ${ADULT_PASSWORD_MAX} caracteres.`, onEnter: () => next2.focus() });
    const next2 = AdultPasswordField({ label: 'Repite la contraseña nueva', name: 'repetir-adultos', autocomplete: 'new-password', placeholder: 'Otra vez la nueva', onEnter: () => save.press() });
    const save = Button({
      label: 'Cambiar para todos', icon: 'check',
      onClick: async () => {
        if (busy) return;
        const a = next1.value.trim(), b = next2.value.trim();
        if (!current.value.trim()) { current.setError('Escribe la contraseña de adultos actual.'); current.focus(); return; }
        if (a.length < ADULT_PASSWORD_MIN) { next1.setError(`Tiene que tener al menos ${ADULT_PASSWORD_MIN} caracteres.`); next1.focus(); return; }
        if (a.length > ADULT_PASSWORD_MAX) { next1.setError(`No puede pasar de ${ADULT_PASSWORD_MAX} caracteres.`); next1.focus(); return; }
        if (a !== b) { next2.setError('Las dos contraseñas nuevas no coinciden.'); next2.focus(); return; }
        if (a === current.value.trim()) { next1.setError('La nueva es igual que la actual. Elige otra.'); next1.focus(); return; }
        busy = true; save.classList.add('is-busy');
        try {
          result = await z.adult.post('/adults/adult-password', { currentPassword: current.value, newPassword: a }, { silent429: true });
          ctx.sfx.play('unlock');
          m.close(true);
        } catch (e) {
          if (e?.name === 'AbortError') return;
          const d = e.details ?? {};
          if (d.reason === 'wrong_adult_password') { current.value = ''; current.setError(`Esa no es la contraseña de adultos actual.${attemptsText(d.attemptsLeft)}`); current.focus(); }
          else if (d.reason === 'adult_password_locked') current.setError(`${lockReason(d.scope)}${waitText(d)}`);
          else if (d.field === 'newPassword') { next1.setError(e.message); next1.focus(); }
          else if (d.field === 'currentPassword') { current.setError(e.message); current.focus(); }
          else toast.error(ctx.api.messageOf(e), { id: 'adultos-guardado' });
        } finally { busy = false; save.classList.remove('is-busy'); }
      },
    });
    const m = openModal({
      title: 'Cambiar la contraseña de adultos', size: 'lg', align: 'left', class: 'adultos-pass-modal',
      content: [
        h('div.adultos-callout.adultos-callout--warn', { role: 'note' }, icon('adultos', { size: 24 }),
          h('p', h('b', 'Cambia para todas las cuentas de este juego.'), ' Las demás sesiones de adulto abiertas se cerrarán. Mejor una frase que solo sepáis las personas adultas.')),
        h('div.adultos-pass-modal__fields', current, next1, next2)],
      actions: [Button({ label: 'Cancelar', variant: 'ghost', onClick: () => m.close(false) }), save],
    });
    queueMicrotask(() => current.focus());
    if (await m.closed && result) {
      const closed = result.sessionsClosed ?? 0;
      note.ok(`Contraseña de adultos cambiada para todo el juego.${closed ? ` Se ${closed === 1 ? 'ha cerrado 1 sesión de adulto' : `han cerrado ${closed} sesiones de adulto`} abierta${closed === 1 ? '' : 's'}.` : ''} Recuérdala para la próxima vez.`);
      toast.success('Contraseña de adultos cambiada para todos.', { id: 'adultos-guardado' });
    }
  }

  const newCode = (username, note) => createRecoveryCode(ctx, z, username, { note });

  async function deleteFlow(username) {
    let step = 1;
    const nick = TextField({ label: `Escribe el apodo: ${username}`, name: 'apodo', autocomplete: 'off', maxLength: 32, onEnter: () => next.press() });
    const pass = TextField({ label: 'Contraseña de la cuenta', type: 'password', name: 'contrasena', autocomplete: 'current-password', maxLength: 200, onEnter: () => next.press() });
    const stepHost = h('div.adultos-del__step');
    const paintStep = () => {
      if (step === 1) {
        stepHost.replaceChildren(
          h('p', 'Se borrará ', h('b', 'todo'), ' lo de ', h('b', username), ':'),
          h('ul.adultos-checklist.is-no',
            h('li', 'Nivel, experiencia, monedas, gemas y comodines.'),
            h('li', 'Planetas, colección, logros, misiones y Campaña.'),
            h('li', 'Amigos, paquetes propios y estadísticas.')),
          h('p.adultos-muted', 'En las partidas online de otros jugadores aparecerá como «Jugador eliminado». El apodo quedará libre.'),
          nick);
        nick.focus();
      } else {
        stepHost.replaceChildren(
          h('p', h('b', 'Último paso.'), ' Escribe la contraseña de la cuenta para confirmar. Después no habrá vuelta atrás.'),
          pass);
        pass.focus();
      }
      fx.slideUp(stepHost, { duration: 260 });
    };
    const next = Button({
      label: 'Continuar', variant: 'danger', icon: 'flecha-derecha',
      onClick: async () => {
        if (step === 1) {
          if (nick.value.trim().toLowerCase() !== username.toLowerCase()) { nick.setError('El apodo no coincide. Escríbelo tal cual.'); nick.focus(); return; }
          step = 2; next.setLabel('Borrar para siempre'); next.setIcon('borrar'); paintStep(); return;
        }
        if (!pass.value) { pass.setError('Escribe la contraseña.'); pass.focus(); return; }
        // El servidor cierra los WebSockets de la cuenta al borrarla (4002) y eso haría que la app diera la sesión por
        // caducada antes de despedirnos: cerramos antes el socket con un cierre limpio y lo reabrimos si algo falla.
        z.deleting = true;
        ctx.ws.close();
        try {
          await z.adult.post('/adults/delete-account', { password: pass.value }, { silent429: true });
          m.close(true);
        } catch (e) {
          z.deleting = false;
          ctx.ws.connect();
          if (e?.name === 'AbortError') return;
          if (e.details?.field === 'password') { pass.setError(e.message); pass.value = ''; pass.focus(); }
          else toast.error(ctx.api.messageOf(e), { id: 'adultos-borrar' });
        }
      },
    });
    const m = openModal({
      title: 'Borrar la cuenta para siempre', size: 'md', align: 'left', class: 'adultos-del',
      hero: h('span.adultos-del__hero', icon('borrar', { size: 60 })),
      content: stepHost,
      actions: [Button({ label: 'Cancelar', variant: 'ghost', onClick: () => m.close(false) }), next],
    });
    paintStep();
    if (await m.closed === true) o.onDeleted?.(username);
  }

  return el;
}

/**
 * Crea un código de recuperación nuevo (POST /adults/recovery-code) y lo enseña una sola vez. El anterior deja de valer.
 * o: { note (SaveNote opcional), confirm = true (pedir confirmación antes) }. Resuelve true si se ha creado.
 */
export async function createRecoveryCode(ctx, z, username, o = {}) {
  const note = o.note ?? null;
  if (o.confirm !== false && !await confirmDialog({
    title: '¿Crear un código nuevo?', message: 'El código de recuperación anterior dejará de valer y el nuevo solo se enseñará esta vez.',
    confirmLabel: 'Crear código', cancelLabel: 'Cancelar',
  })) return false;
  note?.saving('Creando…');
  try {
    const [res, mod] = await Promise.all([z.adult.post('/adults/recovery-code', {}), import('/js/views/registro/codigo.js'), useCss('/css/views/registro.css')]);
    note?.ok('Código nuevo creado. El anterior ya no vale.');
    ctx.sfx.play('unlock');
    const card = mod.RecoveryCode({ code: res.recoveryCode, username, checkLabel: 'Lo he guardado en un lugar seguro' });
    const done = Button({ label: 'Hecho', icon: 'check', onClick: () => (card.confirmed ? m.close() : card.nudge()) });
    const m = openModal({ title: 'Código de recuperación nuevo', size: 'lg', class: 'adultos-code-modal', dismissible: false, content: card, actions: [done] });
    await m.closed;
    return true;
  } catch (e) {
    if (e?.name === 'AbortError') return false;
    if (note) note.error(ctx.api.messageOf(e)); else toast.error(ctx.api.messageOf(e), { id: 'adultos-codigo' });
    return false;
  }
}
