// TriviGalaxia — zona de adultos · CUENTA (docs/API.md §17.2).
//
//   const cuenta = Cuenta(ctx, zona, { onDeleted });   (.load() al mostrarla)
//
//   PIN de adultos        POST /adults/pin/change                (PinPad dos veces, en un diálogo; en modo maestro, PIN actual + nuevo dos
//                                                                 veces, con aviso de que es el de toda la instalación)
//   Código de recuperación POST /adults/recovery-code            (confirmación + tarjeta RecoveryCode de registro/codigo.js)
//   Contraseña del jugador POST /adults/password                 (nueva + repetir; cierra los demás dispositivos)
//   Descargar los datos    GET  /adults/export                    (JSON con un Blob: lleva la cabecera X-Adult-Token)
//   Borrar la cuenta       POST /adults/delete-account            (doble confirmación: apodo + contraseña; luego portada)

import { h, fx, useCss, fmtNumber, plural } from '/js/core/dom.js';
import { Panel, Button, PinPad, TextField, openModal, confirmDialog, toast } from '/js/ui/index.js';
import { avatarEl, icon } from '/js/art/index.js';
import { ACCOUNT } from '/shared/constants.js';
import { SecHead, SaveNote, failBox, loadingBox, downloadJson, fmtDate, gradeName, fmtWhen, pinResetPending, markPinResetSeen } from './comun.js';

const TABLE_NAMES = {
  owned_items: 'objetos de la colección', owned_packs: 'planetas', powerups: 'comodines', sessions: 'sesiones abiertas', wallet_log: 'movimientos de monedas',
  custom_packs: 'paquetes propios', custom_questions: 'preguntas propias', friends: 'amistades', friend_requests: 'solicitudes de amistad',
  answer_stats: 'estadísticas de respuestas', game_results: 'partidas', achievements: 'logros', missions: 'misiones', adventure_progress: 'niveles de Campaña',
};

export function Cuenta(ctx, z, o = {}) {
  const body = h('div.adultos-sec__body');
  const el = h('section.adultos-sec', SecHead({ icon: 'perfil', title: 'Cuenta', text: 'PIN, código de recuperación, contraseña, descarga de datos y borrado de la cuenta.' }), body);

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
    const master = ov.session?.pinMode === 'master';

    /* --- ficha --- */
    const ficha = Panel({ pad: 'md', class: 'adultos-ficha' },
      avatarEl(me.equipped?.avatar, { size: 72, frame: me.equipped?.frame }),
      h('dl.adultos-ficha__dl',
        h('div', h('dt', 'Apodo'), h('dd', acc.username)),
        h('div', h('dt', 'Curso'), h('dd', gradeName(acc.grade))),
        acc.createdAt ? h('div', h('dt', 'Alta'), h('dd', fmtDate(acc.createdAt))) : null,
        h('div', h('dt', 'PIN de adultos'), h('dd', icon('check', { size: 18 }), master ? ' El de la instalación' : ' Activo'))));

    /* --- PIN --- */
    const pinNote = SaveNote();
    const pinPanel = master
      ? Panel({ pad: 'md', title: 'PIN de adultos', icon: 'candado', class: 'adultos-acc adultos-acc--master' },
        h('div.adultos-callout', { role: 'note' }, icon('adultos', { size: 24 }),
          h('p', h('b', 'Es el mismo para todos los jugadores de esta instalación.'), ' Con él se entra en la zona de adultos de cualquier cuenta. Si lo cambias, cambia para todos.')),
        h('p.adultos-muted', 'Cámbialo si crees que los peques lo conocen. Hace falta el PIN actual. Esta sesión sigue abierta y las demás sesiones de adulto se cierran.'),
        Button({ label: 'Cambiar el PIN de adultos', icon: 'editar', variant: 'secondary', onClick: () => changeMasterPin(pinNote) }), pinNote)
      : Panel({ pad: 'md', title: 'PIN de adultos', icon: 'candado', class: 'adultos-acc' },
        h('p.adultos-muted', 'Cámbialo si crees que los peques lo conocen. La sesión actual sigue abierta.'),
        Button({ label: 'Cambiar el PIN', icon: 'editar', variant: 'secondary', onClick: () => changePin(pinNote) }), pinNote);

    /* --- código de recuperación --- */
    const codeNote = SaveNote();
    const resetAt = ov.session?.pinResetAt ?? null;
    const resetPending = pinResetPending(acc.username, resetAt);
    const codePanel = Panel({ pad: 'md', title: 'Código de recuperación', icon: 'sala', class: ['adultos-acc', { 'adultos-acc--warn': resetPending }] },
      h('p.adultos-muted', master
        ? 'Sirve para poner una contraseña nueva si se olvida (el PIN de adultos no se puede cambiar con él). El que se enseñó al registrarse también lo vio el jugador: si quieres, crea uno nuevo y guárdalo tú. El anterior dejará de valer.'
        : 'Sirve para poner una contraseña nueva o un PIN nuevo si se olvidan. El que se enseñó al registrarse también lo vio el jugador: si aún no lo has hecho, crea uno nuevo y guárdalo tú. El anterior dejará de valer.'),
      resetAt ? h('div', { class: ['adultos-callout', { 'adultos-callout--warn': resetPending }], role: 'note' }, icon(resetPending ? 'candado' : 'info', { size: 24 }),
        h('p', h('b', `El PIN se cambió con este código el ${fmtWhen(resetAt)}.`), resetPending ? ' Si no fuiste tú, crea un código nuevo ahora.' : ' Después ya se creó un código nuevo.')) : null,
      Button({ label: 'Crear un código nuevo', icon: 'recargar', variant: resetPending ? 'primary' : 'secondary', onClick: async () => { if (await newCode(acc.username, codeNote)) el.load(); } }), codeNote);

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
      h('p.adultos-muted', 'Un archivo JSON con todo lo que el juego guarda de esta cuenta (sin contraseñas, PIN ni códigos).'),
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

    const grid = h('div.adultos-acc-grid', pinPanel, codePanel, passPanel, expPanel);
    body.replaceChildren(h('div.adultos-stack', ficha, grid, delPanel));
    fx.stagger([ficha, ...grid.children, delPanel], { step: 55 });
  }

  /* ------------------------------------------------------------------ */
  async function changePin(note) {
    let first = null, busy = false;
    const pad = PinPad({
      label: 'PIN nuevo', hint: 'Elige 4 cifras.',
      onComplete: async (pin) => {
        if (busy) return;
        if (first === null) { first = pin; pad.clear(); pad.querySelector('.pinpad__label').textContent = 'Repite el PIN nuevo'; pad.setHint('Escribe el mismo PIN otra vez.'); return; }
        if (pin !== first) { first = null; pad.querySelector('.pinpad__label').textContent = 'PIN nuevo'; pad.setError('Los dos PIN no coinciden. Vuelve a elegirlo.'); return; }
        busy = true;
        try {
          await z.adult.post('/adults/pin/change', { pin });
          ctx.sfx.play('unlock');
          m.close(true);
        } catch (e) {
          if (e?.name === 'AbortError') return;
          first = null; pad.querySelector('.pinpad__label').textContent = 'PIN nuevo'; pad.setError(ctx.api.messageOf(e));
        } finally { busy = false; }
      },
    });
    const m = openModal({ title: 'Cambiar el PIN', size: 'sm', class: 'adultos-pin-modal', content: [h('p.adultos-muted', 'El PIN se pedirá la próxima vez que alguien entre en esta zona.'), pad],
      actions: [Button({ label: 'Cancelar', variant: 'ghost', onClick: () => m.close(false) })] });
    queueMicrotask(() => pad.focus());
    if (await m.closed) { note.ok('PIN cambiado. Recuérdalo para la próxima vez.'); toast.success('PIN cambiado.', { id: 'adultos-guardado' }); }
  }

  /**
   * Modo maestro: cambia el PIN de adultos de TODA la instalación (POST /adults/pin/change con currentPin).
   * Tres pasos con el mismo teclado: PIN actual → PIN nuevo → repetirlo.
   */
  async function changeMasterPin(note) {
    let current = null, first = null, busy = false, result = null;
    const steps = h('p.adultos-pin-steps', { aria: { live: 'polite' } });
    const pad = PinPad({ label: 'PIN actual', onComplete: (pin) => step(pin) });
    const label = (t) => { pad.querySelector('.pinpad__label').textContent = t; pad.setAttribute('aria-label', t); };
    function goTo(n, error) {
      if (n === 1) { current = null; first = null; label('PIN actual'); }
      if (n === 2) { first = null; label('PIN nuevo'); }
      if (n === 3) label('Repite el PIN nuevo');
      steps.textContent = `Paso ${n} de 3`;
      pad.clear();
      if (error) { pad.setError(error); pad.querySelector('.pinpad__hint')?.scrollIntoView({ block: 'nearest' }); }
      else pad.setHint(['', 'Escribe el PIN de adultos que usas ahora.', 'Elige 4 cifras nuevas. Evita fechas o números fáciles de adivinar.', 'Escribe el mismo PIN otra vez.'][n]);
      pad.focus();
    }
    async function step(pin) {
      if (busy) return;
      if (current === null) { current = pin; goTo(2); return; }
      if (first === null) {
        if (pin === current) { goTo(2, 'El PIN nuevo es igual que el actual. Elige otro.'); return; }
        first = pin; goTo(3); fx.bump(pad.querySelector('.pinpad__dots')); return;
      }
      if (pin !== first) { goTo(2, 'Los dos PIN nuevos no coinciden. Vuelve a elegirlo.'); return; }
      busy = true;
      try {
        result = await z.adult.post('/adults/pin/change', { currentPin: current, pin }, { silent429: true });
        ctx.sfx.play('unlock');
        m.close(true);
      } catch (e) {
        if (e?.name === 'AbortError') return;
        const d = e.details ?? {};
        if (d.field === 'currentPin' && d.reason === 'wrong_pin') goTo(1, `Ese no es el PIN actual. ${d.attemptsLeft === 1 ? 'Te queda 1 intento' : `Te quedan ${d.attemptsLeft} intentos`} antes de un bloqueo temporal.`);
        else if (d.reason === 'pin_locked') goTo(1, ctx.api.messageOf(e));
        else goTo(d.field === 'pin' ? 2 : 1, ctx.api.messageOf(e));
      } finally { busy = false; }
    }
    const m = openModal({
      title: 'Cambiar el PIN de adultos', size: 'sm', class: 'adultos-pin-modal',
      content: [
        h('div.adultos-callout.adultos-callout--warn', { role: 'note' }, icon('adultos', { size: 24 }),
          h('p', h('b', 'Cambia para todos los jugadores de esta instalación.'), ' Las demás sesiones de adulto abiertas se cerrarán.')),
        steps, pad],
      actions: [Button({ label: 'Cancelar', variant: 'ghost', onClick: () => m.close(false) })],
    });
    goTo(1);
    queueMicrotask(() => pad.focus());
    if (await m.closed && result) {
      const closed = result.sessionsClosed ?? 0;
      note.ok(`PIN de adultos cambiado para toda la instalación.${closed ? ` Se ${closed === 1 ? 'ha cerrado 1 sesión de adulto' : `han cerrado ${closed} sesiones de adulto`} abierta${closed === 1 ? '' : 's'}.` : ''} Recuérdalo para la próxima vez.`);
      toast.success('PIN de adultos cambiado para todos.', { id: 'adultos-guardado' });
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
 * Crea un código de recuperación nuevo (POST /adults/recovery-code) y lo enseña una sola vez. El anterior deja de
 * valer, así que el aviso de «PIN cambiado con el código» se da por resuelto en este navegador.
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
    z.overview({ fresh: true }).then((ov) => markPinResetSeen(username, ov?.session?.pinResetAt)).catch(() => {});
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
