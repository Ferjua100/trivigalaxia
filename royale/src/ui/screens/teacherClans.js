// Zona del profesor › 🛡️ Clanes. [web] En origen se moderaba un chat con la clave del servidor de Firebase. Aquí solo hay frases ya hechas, y su profe es quien ha entrado
// con su cuenta: ve los clanes de su clase, les cambia el nombre, los borra y mueve a sus alumnos. Lo hace el servidor (server/routes/royale-clanes.js).
import { h } from '../dom.js';
import { clanBadge } from '../clanBadge.js';
import { conexion } from '../../../casa/juego/firebase.js';
import { TEACHER_TEXT, isDefaultTeacherPin, validNewPin } from './teacherView.js';
import { ROLE_LABEL } from '../../net/clanLogic.js';
import { rankLabel } from '../clanWarView.js';

const sfx = (ctx, n) => { try { ctx.audio?.play?.(n); } catch { /* nada */ } };

/** ¿Sigue este dispositivo con el PIN inicial de la Zona del profesor (el de la guía)? */
export const usesDefaultPin = (ctx) => isDefaultTeacherPin(ctx.store.get().settings?.teacherPin);

/**
 * Aviso «cambia antes el PIN de la Zona del profesor» con el formulario para cambiarlo ahí mismo. Con el PIN inicial no se
 * enseña nada de los alumnos (lista, progreso, «Ver PIN»): si no, cualquier niño que lo conozca vería los PIN de sus compañeros.
 * onDone() tras guardar el PIN nuevo. → elemento
 */
export function pinGateBlock(ctx, text, onDone) {
  const a = h('input.te-input.te-gate-pin1', { type: 'password', inputmode: 'numeric', maxlength: '6', 'aria-label': 'PIN nuevo de la Zona del profesor' });
  const b = h('input.te-input.te-gate-pin2', { type: 'password', inputmode: 'numeric', maxlength: '6', 'aria-label': 'Repite el PIN nuevo' });
  const msg = h('p.te-online-msg.te-gate-msg', { role: 'status' });
  const save = () => {
    const v = validNewPin(a.value.trim(), b.value.trim(), { strict: true });
    if (!v.ok) { sfx(ctx, 'error'); msg.textContent = v.reason; msg.className = 'te-online-msg te-gate-msg ko'; return; }
    ctx.store.update((s) => { s.settings.teacherPin = a.value.trim(); });
    sfx(ctx, 'correct');
    ctx.ui.toast?.show('PIN de la Zona del profesor cambiado', { icon: '🔑', type: 'success' });
    onDone?.();
  };
  return h('div.te-clan-key.te-pin-gate', {},
    h('h3', {}, '🔑 Primero, cambia el PIN de esta zona'),
    h('p', {}, text),
    h('div.mx-row', {}, h('label.te-gate-label', {}, 'PIN nuevo (4 a 6 números): ', a), h('label.te-gate-label', {}, 'Repítelo: ', b),
      h('button.btn.btn-blue.te-gate-save', { onclick: save }, 'Guardar PIN')),
    msg,
    h('p.mx-dim', {}, 'Es el PIN con el que se entra en la Zona del profesor en ESTE ordenador. Apúntalo: no se lo digas a los alumnos.'));
}

/** Al cambiar de pestaña o salir. */
export function stopTeacherClans(screen) { screen.clanToken = (screen.clanToken || 0) + 1; }

async function pide(ruta, metodo = 'GET', cuerpo) {
  const r = await fetch(`/api/royale/clanes/${ruta}`, { method: metodo, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: cuerpo && JSON.stringify(cuerpo) });
  const dice = await r.json().catch(() => null);
  if (!r.ok) throw new Error(dice?.error?.message || 'No se ha podido hacer. Prueba otra vez.');
  return dice;
}

/** Pinta los clanes de la clase elegida. screen = la pantalla (this). */
export async function tabClans(screen, body) {
  const { ctx } = screen, token = (screen.clanToken = screen.clanToken || 0), clase = conexion.clase;
  const sigue = () => screen.alive !== false && screen.clanToken === token && body.isConnected;
  const avisa = (texto, icon = '🛡️', type = 'info') => ctx.ui.toast?.show(texto, { icon, type });
  const zona = h('div.te-clan-list', {}, h('p.mx-dim', {}, 'Cargando los clanes…'));
  body.append(h('h2', {}, '🛡️ Clanes de Operation Royale'),
    h('p.mx-dim', {}, 'Son equipos pequeños que hacen tus alumnos dentro de este juego, para donarse cartas y jugar guerras entre ellos. Solo se mandan frases ya hechas. No tienen que ver con el resto de la web.'), zona);

  async function hace(que, bien) {
    sfx(ctx, 'click');
    for (const x of zona.querySelectorAll('button, select, input')) x.disabled = true;
    try { const dato = await que(); if (!sigue()) return; pinta(dato); avisa(bien, '✅', 'success'); } catch (e) {
      if (!sigue()) return;
      avisa(e.message, '⚠️', 'warn'); await carga();      // como esté ahora: puede que lo haya cambiado un alumno
    }
  }
  async function carga() {
    try { const dato = await pide(clase); if (sigue()) pinta(dato); } catch (e) {
      if (sigue()) zona.replaceChildren(h('p.te-clan-status.ko', {}, e.message), h('button.btn.btn-small', { onclick: carga }, '🔄 Probar otra vez'));
    }
  }

  /** «Mover a…»: los clanes con sitio, y quedarse sin clan. */
  const mover = ({ id, apodo }, suyo, { clanes, max }) => {
  const elige = h('select.ol-input.te-clan-mover', { style: { width: '220px', flex: '0 0 220px', fontSize: '16px' }, 'aria-label': `Mover a ${apodo}`, onchange: () => { va.disabled = !elige.value; } }, h('option', { value: '', selected: true, disabled: true }, suyo ? 'Mover a…' : 'Meter en…'),
  clanes.filter((c) => c !== suyo).map((c) => h('option', { value: c.id, disabled: c.miembros.length >= max }, c.miembros.length >= max ? `${c.nombre} (completo)` : c.nombre)),
  suyo ? h('option', { value: '-' }, 'Sin clan') : null);
  const va = h('button.btn.btn-small.te-clan-va', { disabled: true, 'aria-label': `Mover a ${apodo} ahora`, onclick: () => {
    const clan = elige.value === '-' ? null : elige.value, nombre = clanes.find((c) => c.id === clan)?.nombre;
    hace(() => pide(`${clase}/alumnos/${id}`, 'PUT', { clan }), clan ? `${apodo} ya está en «${nombre}»` : `${apodo} ya no está en ningún clan`);
  } }, suyo ? 'Mover' : 'Meter');
  return [elige, va];
  };
  const fila = (alumno, suyo, dato) => h('div.te-clan-row', { dataset: { alumno: alumno.id } }, h('span', {}, h('b', {}, alumno.apodo), alumno.rango > 1 ? ` · ${ROLE_LABEL[alumno.rango]}` : ''), ...mover(alumno, suyo, dato));

  function tarjeta(clan, dato) {
    const nombre = h('input.ol-input.te-clan-nombre', { style: { width: '240px', flex: '0 1 240px' }, maxlength: '16', value: clan.nombre, 'aria-label': `Nombre del clan ${clan.nombre}`, autocomplete: 'off' });
    const guarda = h('button.btn.btn-small.te-clan-renombra', { disabled: true, onclick: () => hace(() => pide(`${clase}/${clan.id}`, 'PATCH', { nombre: nombre.value }), 'Nombre cambiado') }, 'Cambiar nombre');
    nombre.addEventListener('input', () => { guarda.disabled = nombre.value.trim() === clan.nombre || nombre.value.trim().length < 3; });
    nombre.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !guarda.disabled) guarda.click(); });
    const borra = h('button.btn.btn-small.btn-red.te-clan-borra', { onclick: async () => {
      sfx(ctx, 'click');
      if (await ctx.ui.modal.confirm('🗑️ ¿Borrar este clan?', `«${clan.nombre}» desaparece, y ${clan.miembros.length === 1 ? 'su único miembro se queda' : `sus ${clan.miembros.length} miembros se quedan`} sin clan. Sus cartas y sus monedas no se tocan. No se puede deshacer.`, { peligro: true, okLabel: 'Sí, borrar', cancelLabel: 'No' }) && sigue()) hace(() => pide(`${clase}/${clan.id}`, 'DELETE'), `El clan «${clan.nombre}» se ha borrado`);
    } }, '🗑️ Borrar clan');
    const { guerra } = clan;
    return h('div.te-clan-item', { dataset: { clan: clan.id } },
      h('div.te-clan-item-head', {}, clanBadge(clan.escudo, ctx.content, 40), nombre, guarda, borra),
      h('p.mx-dim', {}, `${clan.miembros.length} de ${dato.max} miembros · ${guerra?.batallas ? `En la guerra de esta semana: ${rankLabel(guerra.puesto)}, con ${guerra.puntos} puntos y ${guerra.batallas} ${guerra.batallas === 1 ? 'batalla' : 'batallas'}` : 'Esta semana aún no ha jugado batallas de guerra'}`),
      clan.miembros.map((alumno) => fila(alumno, clan, dato)));
  }
  function pinta(dato) {
    const { clanes, sueltos } = dato;
    zona.replaceChildren(...[
      clanes.length === 0 ? h('p.te-clan-status', {}, 'Tus alumnos todavía no han hecho ningún clan. Se hacen en el juego, en «Clan».') : null,
      clanes.length === 1 ? h('p.te-clan-status', {}, 'Solo hay un clan. Para que haya guerra hacen falta dos.') : null,
      ...clanes.map((clan) => tarjeta(clan, dato)),
      sueltos.length && clanes.length ? h('div.te-clan-item', {}, h('div.te-clan-item-head', {}, h('b', {}, `Sin clan (${sueltos.length})`)), sueltos.map((alumno) => fila(alumno, null, dato))) : null,
    ].filter(Boolean));
  }
  await carga();
}
