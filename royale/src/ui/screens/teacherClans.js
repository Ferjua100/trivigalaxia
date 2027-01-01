// Zona del profesor › 🛡️ Clanes (design/clans/ARCHITECTURE.md §8.4): moderación de los clanes del servidor.
// El servidor reconoce al profe por la CLAVE DEL PROFE que va dentro de sus reglas de Firebase (§8.1; mods/$uid). Desde aquí:
// clave y reglas para copiar, modo del chat
// (Libre / Solo frases rápidas / Desactivado), denuncias primero, borrar mensajes, silenciar y quitar silencio, sacar a
// un alumno de un clan, borrar un clan, candado de códigos de clase y otros dispositivos de profe.
// Guerras de clanes (design/clan_wars §9.6): la clasificación de la guerra de esta semana de cada clase, SOLO para mirar.
import { h } from '../dom.js';
import { clanBadge } from '../clanBadge.js';
import { onlineConfigInfo, ensureTeacher, connectTeacher, teacherClasses, teacherKey, saveTeacherKey } from '../onlineClient.js';
import { TEACHER_TEXT, isDefaultTeacherPin, validNewPin } from './teacherView.js';
import { newTeacherKey, normalizeKey, formatKey, gameRulesForKey } from '../../net/teacherKey.js';
import { copyText } from '../copyText.js';
import { ROLE_LABEL, sortMembers, weeklyDonations, lastSeenLabel, clanConfig } from '../../net/clanLogic.js';
import { messageText, MODE_TEXT, MODE_HELP, typeLabel, chatTime } from '../clanView.js';
import { standingLine, leagueEmblem } from '../clanWarView.js';

const sfx = (ctx, n) => { try { ctx.audio?.play?.(n); } catch { /* nada */ } };

/** Clave de este dispositivo (la crea si no hay). */
function ensureKey() {
  let k = normalizeKey(teacherKey());
  if (!k) { k = newTeacherKey(); saveTeacherKey(k); }
  return k;
}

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

/**
 * Bloque «Reglas de seguridad + clave del profe» (pestañas Online, Alumnos y Clanes). opts.moderating = este dispositivo ya
 * modera. opts.onCheck = volver a comprobar (Clanes, Alumnos). opts.onKey = la clave de este dispositivo ha cambiado o se
 * acaban de copiar las reglas (Online: «Mis clases» se vuelve a leer). Copia las reglas del juego con la clave de este dispositivo.
 */
export function rulesBlock(ctx, { moderating = false, onCheck = null, onKey = null, compact = false } = {}) {
  const toast = (t, icon = 'ℹ️', type = 'info') => ctx.ui.toast?.show(t, { icon, type });
  const box = h('div.te-clan-key');
  let lastRules = '';   // las últimas reglas copiadas (siguen en el cuadro al repintar)
  const paint = () => {
    const k = normalizeKey(teacherKey());
    let shown = false;
    const keyText = h('code.te-clan-keytext', {}, k ? '••••-••••-••••-••••' : 'todavía no hay');
    const area = h('textarea.te-input.te-clan-rules', { readonly: '', rows: '6', 'aria-label': 'Reglas de seguridad con tu clave', onclick: (e) => e.target.select() });
    area.value = lastRules;
    const details = h('details.te-clan-rules-box', { ontoggle: async () => {
      if (!details.open || area.value) return;
      if (!k && needPin(copyBtn)) { details.open = false; return; }
      area.value = lastRules = await gameRulesForKey(ensureKey());
    } },
      h('summary', {}, 'Ver las reglas (si no se copian solas, selecciónalas aquí y cópialas)'), area);
    // Con el PIN inicial de la zona (el de la guía) este ordenador no puede tener clave de profe: ni crearla ni escribirla.
    // Así, donde haya una clave guardada, el PIN lo ha puesto quien la guardó.
    let retry = null;
    const needPin = (btn) => { if (!usesDefaultPin(ctx)) return false; sfx(ctx, 'error'); retry = btn; gate.hidden = false; gate.scrollIntoView?.({ block: 'center' }); return true; };
    const copyBtn = h('button.btn.btn-primary.te-clan-copy-rules', { onclick: async () => {
      const fresh = !k;
      if (fresh && needPin(copyBtn)) return;
      const key = ensureKey();
      const txt = await gameRulesForKey(key);
      lastRules = txt; area.value = txt;
      copyText(ctx, txt);
      if (fresh) paint();
      onKey?.();
    } }, k ? '📋 Copiar reglas (con mi clave)' : '🔑 Crear mi clave y copiar las reglas');
    const input = h('input.te-input.te-clan-keyinput', { maxlength: '24', placeholder: 'ABCD-EFGH-JKMN-PQRS', 'aria-label': 'Clave de profe de otro dispositivo', autocomplete: 'off' });
    const useBtn = h('button.btn.btn-small.te-clan-keysave', { onclick: () => {
      sfx(ctx, 'click');
      const nk = normalizeKey(input.value);
      if (!nk) { sfx(ctx, 'error'); toast('La clave tiene 16 letras y números (por ejemplo ABCD-EFGH-JKMN-PQRS).', '⚠️', 'warn'); return; }
      if (needPin(useBtn)) return;
      saveTeacherKey(nk); toast('Clave guardada en este dispositivo', '🔑', 'success');
      if (onCheck) onCheck(); else { paint(); onKey?.(); }
    } }, 'Usar esta clave');
    const gate = pinGateBlock(ctx, TEACHER_TEXT.pinGateKey, () => { gate.hidden = true; retry?.click(); });
    gate.hidden = true;
    // Ordenadores compartidos: la profe puede quitar su clave (y el permiso de este dispositivo) cuando termine.
    const forgetBtn = k ? h('button.btn.btn-small.te-clan-keyforget', { onclick: async () => {
      sfx(ctx, 'click');
      const ok = await ctx.ui.modal.confirm('¿Quitar la clave de este ordenador?', 'Este ordenador dejará de ver tus clases y a tus alumnos y de moderar los clanes. Tu clave sigue valiendo: puedes volver a escribirla cuando quieras. (No cambia nada en el servidor ni en tus otros dispositivos.)', { okLabel: 'Sí, quitarla', cancelLabel: 'Cancelar' });
      if (!ok) return;
      try { const s = await connectTeacher(ctx); if (s?.fb?.uid) await s.fb.sdk.remove(s.fb.ref(`mods/${s.fb.uid}`)); } catch { /* sin conexión: sin la clave guardada no vuelve a registrarse */ }
      saveTeacherKey(null);
      lastRules = '';
      toast('Clave quitada de este ordenador', '🔑', 'success');
      if (onCheck) onCheck(); else { paint(); onKey?.(); }
    } }, 'Quitar la clave de este ordenador') : null;
    const showBtn = k ? h('button.btn.btn-small.te-clan-keyshow', { onclick: () => { sfx(ctx, 'tap'); shown = !shown; keyText.textContent = shown ? formatKey(k) : '••••-••••-••••-••••'; showBtn.textContent = shown ? '🙈 Ocultar' : '👁️ Ver'; } }, '👁️ Ver') : null;
    const changeBtn = moderating ? h('button.btn.btn-small.te-clan-keychange', { onclick: async () => {
      sfx(ctx, 'click');
      const ok = await ctx.ui.modal.confirm('¿Cambiar la clave?', 'Se crea una clave nueva y se copian las reglas con ella. Hasta que las pegues en Firebase este dispositivo no moderará; los demás dispositivos de profe tendrán que escribir la clave nueva.', { okLabel: 'Sí, cambiar', cancelLabel: 'Cancelar' });
      if (!ok) return;
      const nk = newTeacherKey(); saveTeacherKey(nk);
      lastRules = await gameRulesForKey(nk);
      copyText(ctx, lastRules);
      paint();
    } }, 'Cambiar clave') : null;
    box.replaceChildren(...[   // (sin nulos: replaceChildren(null) escribiría «null» en la pantalla)
      h('h3', {}, '🔐 Reglas de seguridad y clave de profe'),
      h('p.mx-dim', {}, 'El servidor reconoce al profe por una clave que solo está en TUS reglas de Firebase (los alumnos no pueden verlas). Copia las reglas desde aquí, no desde el archivo database.rules.json.'),
      compact ? null : h('ol.te-clan-steps', {},
        h('li', {}, 'Pulsa el botón de abajo para copiar las reglas con tu clave.'),
        h('li', {}, 'En la consola de Firebase: Realtime Database › Reglas. Borra todo, pega y pulsa Publicar.'),
        h('li', {}, onCheck ? 'Vuelve aquí y pulsa «Comprobar».' : 'En la pestaña 🛡️ Clanes, comprueba que «Moderas los clanes».')),
      h('div.mx-row', {}, copyBtn, onCheck ? h('button.btn.btn-blue.te-clan-check', { onclick: () => { sfx(ctx, 'click'); onCheck(); } }, '✅ Comprobar') : null),
      details,
      h('p.te-clan-keyline', {}, ...['Clave de este dispositivo: ', keyText, ' ', showBtn, ' ', changeBtn, ' ', forgetBtn].filter(Boolean)),
      h('p.mx-dim', {}, k ? `Apúntala en un papel: en otro dispositivo de profe basta con escribirla aquí. No se la des a los alumnos. ${TEACHER_TEXT.sharedComputer}` : '¿Ya tienes una clave en otro dispositivo de profe? Escríbela aquí.'),
      h('div.mx-row', {}, input, useBtn), gate].filter(Boolean));
  };
  paint();
  return box;
}

/** Quita los vigilantes de la pestaña (al cambiar de pestaña o salir). */
export function stopTeacherClans(screen) {
  for (const f of screen.clanOffs?.splice?.(0) || []) { try { f?.(); } catch { /* nada */ } }
  screen.clanOffs = [];
  screen.clanToken = (screen.clanToken || 0) + 1;
}

/** Pinta la pestaña. screen = la pantalla teacher (this). */
export async function tabClans(screen, body) {
  const { ctx } = screen;
  const token = screen.clanToken;
  const alive = () => screen.alive !== false && screen.tab === 'clans' && screen.clanToken === token;
  const toast = (t, icon = 'ℹ️', type = 'info') => ctx.ui.toast?.show(t, { icon, type });
  const goOnline = h('button.btn.btn-blue.te-clan-go-online', { onclick: () => { sfx(ctx, 'click'); screen.tab = 'online'; screen.renderPanel(); } }, '🌐 Ir a la pestaña Online');
  body.append(h('h2', {}, '🛡️ Clanes: moderación'),
    h('p.mx-dim', {}, 'Los alumnos del servidor pueden crear clanes, pedirse y donarse cartas y chatear. Aquí moderas todo: el modo del chat, las denuncias, los mensajes, los silencios y los clanes.'));
  const info = onlineConfigInfo(ctx);
  if (!info.config) {
    body.append(h('p.te-clan-status', {}, 'Primero configura el servidor de la clase (Firebase) en la pestaña Online.'), goOnline);
    return;
  }
  let classes = teacherClasses();   // (un dispositivo de profe las lee del servidor: ver más abajo)
  const status = h('p.te-clan-status', {}, 'Conectando…');
  body.append(status);
  let svc;
  let session = null;
  let noKey = false;
  try {
    // Sesión de PROFE (anónima) + registro con la clave de este dispositivo (design/accounts/ARCHITECTURE.md §10).
    const t = await ensureTeacher(ctx);
    session = t.session;
    svc = session.clans;
    const ok = t.moderating;
    const k = normalizeKey(teacherKey());
    if (!ok) { noKey = true; throw new Error(k ? 'Este dispositivo todavía no modera: su clave no está en las reglas publicadas. Copia las reglas y pégalas en Firebase (o escribe la clave de tu otro dispositivo de profe).' : 'Para moderar los clanes, este dispositivo necesita la clave de profe en las reglas de Firebase.'); }
  } catch (e) {
    if (!alive()) return;
    status.textContent = e?.message || 'No se pudo conectar con el servidor.';
    status.className = 'te-clan-status ko';
    if (noKey) body.append(rulesBlock(ctx, { onCheck: () => screen.renderPanel() }));
    else body.append(h('button.btn.btn-small', { onclick: () => screen.renderPanel() }, '🔄 Reintentar'));
    return;
  }
  if (!alive()) return;
  // Mis clases (design/accounts): la guerra de cada clase del SERVIDOR, no solo las creadas en este dispositivo.
  try { const { listClasses } = await import('../../net/accountService.js'); const all = await listClasses(session.fb); if (all.length) classes = all; } catch { /* reglas antiguas: la lista local */ }
  if (!alive()) return;
  status.textContent = 'Moderas los clanes de este servidor ✔';
  status.className = 'te-clan-status ok';

  // ---------------------------------------------------------------- modo del chat
  const modeBox = h('div.te-clan-modes', { role: 'radiogroup', 'aria-label': 'Chat de los clanes' });
  let cfgNow = await svc.getServerCfg().catch(() => ({ chat: 'free', lockClasses: false }));
  const paintModes = () => modeBox.replaceChildren(...['free', 'quick', 'off'].map((m) => h(`button.te-clan-mode${cfgNow.chat === m ? '.on' : ''}`, {
    role: 'radio', 'aria-checked': String(cfgNow.chat === m), dataset: { mode: m },
    onclick: async () => {
      sfx(ctx, 'click');
      try { await svc.setChatMode(m); cfgNow = { ...cfgNow, chat: m }; paintModes(); toast(`Chat de los clanes: ${MODE_TEXT[m]}`, '💬', 'success'); }
      catch (e) { toast(e?.message || 'No se pudo cambiar.', '⚠️', 'warn'); }
    } }, h('span', {}, cfgNow.chat === m ? '🔘' : '⚪'), h('span', {}, h('b', {}, MODE_TEXT[m]), h('small', {}, MODE_HELP[m])))));
  paintModes();

  // ---------------------------------------------------------------- guerra de clanes (solo lectura)
  const warBox = h('div.te-clan-list.te-clan-war');
  const paintWar = async () => {
    if (!classes.length) { warBox.replaceChildren(h('p.mx-dim', {}, 'Crea un código de clase en la pestaña Online para ver la guerra de tu clase.')); return; }
    if (!warBox.childElementCount) warBox.replaceChildren(h('p.mx-dim', {}, 'Cargando…'));
    const war = session.clanWar;
    let ph = null; try { ph = war.phase(); } catch { ph = null; }
    const out = [h('p.mx-dim.te-war-phase', {}, ph?.phase === 'rest' ? 'La guerra de esta semana ha terminado (clasificación final). La siguiente empieza sola el lunes.'
      : 'La guerra empieza sola cada lunes y se juega de lunes a viernes. Cada alumno juega hasta 4 batallas al día contra otros clanes de su clase.')];
    for (const cl of classes) {
      let list = null; let err = null; let leagueOld = false;
      try { list = await war.standings(cl.code); } catch (e) { err = e; }
      // LIGAS: la liga de cada clan (puntos de todas las semanas). Si no se puede leer, la clasificación se ve igual, sin liga.
      if (list?.length && war.leagues) {
        try { const lg = await war.leagues(cl.code, list.map((c) => c.cid)); for (const c of list) c.league = lg.byCid[c.cid]?.league || null; leagueOld = lg.rules === 'old'; } catch { /* sin liga */ }
      }
      if (!alive()) return;
      out.push(h('div.te-war-class', { dataset: { code: cl.code, state: err ? (err.code === 'rules' ? 'rules' : 'error') : list.length ? 'ok' : 'empty' } },
        h('div.te-clan-item-head', {}, h('b', {}, `Clase ${cl.label ? `${cl.label} ` : ''}(${cl.code})`)),
        err ? h('p.te-clan-status.ko', {}, err.code === 'rules' ? 'Las reglas publicadas en Firebase son antiguas: copia y pega las reglas nuevas (botón de más abajo) para activar las guerras.' : 'No se pudo leer la clasificación. Pulsa «Actualizar».')
          : list.length ? h('div.te-war-rows', {}, list.map((c) => h('div.te-clan-row.te-war-row', { dataset: { cid: c.cid, rank: String(c.rank), points: String(c.points), league: c.league?.id || '' } },
            c.league ? leagueEmblem(c.league, 30, 'is-rank') : null, h('span', {}, standingLine(c)), c.league ? h('small.te-war-league', {}, `Liga ${c.league.name}`) : null)))
            : h('p.mx-dim', {}, 'Todavía no hay clanes de esta clase en la guerra de esta semana (aparecen cuando un miembro abre el juego).'),
        leagueOld ? h('p.te-clan-status.ko.te-war-league-rules', {}, 'Ligas: las reglas publicadas son de antes de las ligas. Las ligas se calculan solo con esta clase hasta que copies y pegues las reglas nuevas.') : null));
    }
    warBox.replaceChildren(...out);
  };

  // ---------------------------------------------------------------- denuncias (primero)
  const reportsBox = h('div.te-clan-list.te-clan-reports');
  const reportsTitle = h('h3', {}, '🚩 Mensajes denunciados');
  let clansCache = [];
  let mutes = [];
  const clanName = (cid) => clansCache.find((c) => c.cid === cid)?.name || 'Clan borrado';
  const isMuted = (uid) => mutes.some((m) => m.uid === uid);
  const refreshMutes = async () => { mutes = await svc.listMutes().catch(() => []); paintMutes(); };
  const muteBtn = (uid, nick) => (isMuted(uid)
    ? h('button.btn.btn-small.te-clan-unmute', { dataset: { uid }, onclick: async () => { sfx(ctx, 'click'); try { await svc.unmute(uid); toast(`${nick || 'El alumno'} ya puede escribir`, '💬', 'success'); await refreshMutes(); rerenderAll(); } catch (e) { toast(e?.message || 'No se pudo.', '⚠️', 'warn'); } } }, 'Quitar silencio')
    : h('button.btn.btn-small.btn-purple.te-clan-mute', { dataset: { uid }, onclick: async () => { sfx(ctx, 'click'); try { await svc.mute(uid, nick); toast(`${nick || 'El alumno'} no puede escribir en el chat`, '🔇', 'success'); await refreshMutes(); rerenderAll(); } catch (e) { toast(e?.message || 'No se pudo.', '⚠️', 'warn'); } } }, `Silenciar a ${nick || 'este alumno'}`));
  let reports = [];
  const paintReports = () => {
    reportsTitle.textContent = `🚩 Mensajes denunciados (${reports.length})`;
    const tabBtn = document.querySelector('.te-tabs [data-tab="clans"]');
    if (tabBtn) tabBtn.textContent = reports.length ? `🛡️ Clanes (${reports.length})` : '🛡️ Clanes';
    if (!reports.length) { reportsBox.replaceChildren(h('p.mx-dim', {}, 'No hay mensajes denunciados.')); return; }
    reportsBox.replaceChildren(...reports.map((r) => h('div.te-clan-report', { dataset: { cid: r.cid, mid: r.mid } },
      h('div.te-clan-item-head', {}, h('b', {}, clanName(r.cid)), h('span', {}, `${r.count} ${r.count === 1 ? 'denuncia' : 'denuncias'}`), h('small.mx-dim', {}, chatTime(r.at))),
      h('p', {}, h('b', {}, `${r.msg.n || '¿?'}: `), h('q', {}, messageText(r.msg, ctx.content))),
      h('div.te-clan-btns', {},
        h('button.btn.btn-small.btn-red.te-clan-del-report', { onclick: async () => { sfx(ctx, 'click'); try { await svc.deleteMessage(r.cid, r.mid); toast('Mensaje borrado', '🗑️', 'success'); } catch (e) { toast(e?.message || 'No se pudo borrar.', '⚠️', 'warn'); } } }, 'Borrar mensaje'),
        h('button.btn.btn-small.te-clan-ignore', { onclick: async () => { sfx(ctx, 'click'); try { await svc.dismissReports(r.cid, r.mid); toast('Denuncia ignorada', '✔'); } catch (e) { toast(e?.message || 'No se pudo.', '⚠️', 'warn'); } } }, 'Ignorar'),
        muteBtn(r.msg.u, r.msg.n)))));
  };

  // ---------------------------------------------------------------- clanes
  const clansTitle = h('h3', {}, '🛡️ Clanes');
  const clansBox = h('div.te-clan-list.te-clan-clans', {}, h('p.mx-dim', {}, 'Cargando…'));
  const open = new Set();
  const paintClans = async () => {
    try { clansCache = await svc.listClans(); } catch (e) { clansBox.replaceChildren(h('p.mx-dim', {}, e?.message || 'No se pudo leer la lista.')); return; }
    if (!alive()) return;
    clansTitle.textContent = `🛡️ Clanes (${clansCache.length})`;
    if (!clansCache.length) { clansBox.replaceChildren(h('p.mx-dim', {}, 'Todavía no hay clanes.')); return; }
    clansBox.replaceChildren(...clansCache.map((c) => {
      const detail = h('div.te-clan-detail');
      const item = h('div.te-clan-item', { dataset: { cid: c.cid } },
        h('div.te-clan-item-head', {}, clanBadge(c.badge, ctx.content, 32), h('b', {}, c.name), h('span', {}, `${typeLabel(c.type)} · 👥 ${c.n}/${clanConfig(ctx.content).maxMembers}`),
          h('button.btn.btn-small.te-clan-open', { onclick: () => { sfx(ctx, 'tap'); if (open.has(c.cid)) { open.delete(c.cid); detail.replaceChildren(); } else { open.add(c.cid); paintDetail(c, detail); } } }, open.has(c.cid) ? 'Cerrar' : 'Ver')),
        detail);
      if (open.has(c.cid)) paintDetail(c, detail);
      return item;
    }));
    paintReports();
  };
  const paintDetail = async (c, detail) => {
    detail.replaceChildren(h('p.mx-dim', {}, 'Cargando…'));
    let full; let chat;
    try { [full, chat] = await Promise.all([svc.getClan(c.cid), svc.getChat(c.cid)]); } catch (e) { detail.replaceChildren(h('p.mx-dim', {}, e?.message || 'No se pudo leer.')); return; }
    if (!alive()) return;
    if (!full) { detail.replaceChildren(h('p.mx-dim', {}, 'Este clan ya no existe.')); return; }
    const now = svc.serverNow();
    const members = sortMembers(full.members);
    detail.replaceChildren(
      ...(full.meta.desc ? [h('p.mx-dim', {}, `«${full.meta.desc}»`)] : []),   // (sin null: se vería «null»)
      h('h4', {}, `Miembros (${members.length})`),
      ...members.map((m) => h('div.te-clan-row.te-clan-member', { dataset: { uid: m.uid } },
        h('span', {}, h('b', {}, m.nick), ` · ${ROLE_LABEL[m.r]} · 🏆 ${m.tr || 0} · donadas esta semana: ${weeklyDonations(m, now)} · ${lastSeenLabel(m.at, now, ctx.content)}`),
        h('button.btn.btn-small.te-clan-kick', { onclick: async () => {
          sfx(ctx, 'click');
          if (!(await ctx.ui.modal.confirm('Sacar del clan', `¿Sacar a ${m.nick} del clan «${c.name}»?`, { okLabel: 'Sí, sacar', cancelLabel: 'Cancelar' }))) return;
          try { const r = await svc.teacherKick(c.cid, m.uid); toast(r?.dissolved ? 'Era el último: el clan se ha borrado' : `${m.nick} ya no está en el clan`, '🛡️', 'success'); await paintClans(); }
          catch (e) { toast(e?.message || 'No se pudo.', '⚠️', 'warn'); }
        } }, 'Sacar del clan'),
        muteBtn(m.uid, m.nick))),
      h('h4', {}, `Chat (${chat.length})`),
      h('div.te-clan-chat', {}, chat.length ? chat.map((m) => h('div.te-clan-row.te-clan-msg', { dataset: { mid: m.mid } },
        h('span', {}, h('small.mx-dim', {}, `${chatTime(m.at)} `), m.k === 'sys' ? h('i', {}, messageText(m, ctx.content)) : [h('b', {}, `${m.n || '¿?'}: `), messageText(m, ctx.content)]),
        m.k === 'sys' || m.k === 'req' ? null : h('button.btn.btn-small.btn-red.te-clan-del-msg', { onclick: async () => {
          sfx(ctx, 'click');
          try { await svc.deleteMessage(c.cid, m.mid); toast('Mensaje borrado', '🗑️', 'success'); paintDetail(c, detail); } catch (e) { toast(e?.message || 'No se pudo borrar.', '⚠️', 'warn'); }
        } }, 'Borrar'))) : h('p.mx-dim', {}, 'Sin mensajes.')),
      h('div.te-clan-btns', {},
        h('button.btn.btn-small', { onclick: () => { sfx(ctx, 'tap'); paintDetail(c, detail); } }, '🔄 Actualizar'),
        h('button.btn.btn-small.btn-red.te-clan-delete', { onclick: async () => {
          sfx(ctx, 'click');
          if (!(await ctx.ui.modal.confirm('Borrar clan', `¿Borrar el clan «${c.name}»? Sus miembros quedarán sin clan. No se puede deshacer.`, { okLabel: 'Sí, borrar', cancelLabel: 'Cancelar' }))) return;
          try { await svc.deleteClan(c.cid); open.delete(c.cid); toast(`Clan «${c.name}» borrado`, '🗑️', 'success'); await paintClans(); } catch (e) { toast(e?.message || 'No se pudo borrar.', '⚠️', 'warn'); }
        } }, '🗑️ Borrar clan')));
  };

  // ---------------------------------------------------------------- silenciados, candado y profes
  const mutesTitle = h('h3', {}, '🔇 Alumnos silenciados');
  const mutesBox = h('div.te-clan-list.te-clan-mutes');
  const paintMutes = () => {
    mutesTitle.textContent = `🔇 Alumnos silenciados (${mutes.length})`;
    mutesBox.replaceChildren(...(mutes.length ? mutes.map((m) => h('div.te-clan-row', { dataset: { uid: m.uid } }, h('span', {}, m.nick || 'Alumno'), muteBtn(m.uid, m.nick)))
      : [h('p.mx-dim', {}, 'Nadie está silenciado.')]));
  };
  const rerenderAll = () => { paintReports(); paintMutes(); for (const d of clansBox.querySelectorAll('.te-clan-item')) { const cid = d.dataset.cid; const c = clansCache.find((x) => x.cid === cid); if (c && open.has(cid)) paintDetail(c, d.querySelector('.te-clan-detail')); } };
  const lockToggle = h('label.te-clan-lock', {}, h('input', { type: 'checkbox', checked: cfgNow.lockClasses, onchange: async (e) => {
    sfx(ctx, 'click');
    try { await svc.setLockClasses(e.target.checked); toast(e.target.checked ? 'Solo los dispositivos de profe pueden crear códigos' : 'Cualquier dispositivo puede crear códigos', '🔒', 'success'); }
    catch (err) { e.target.checked = !e.target.checked; toast(err?.message || 'No se pudo.', '⚠️', 'warn'); }
  } }), ' 🔒 Solo los dispositivos de profe pueden crear códigos de clase');
  const modsBox = h('div.te-clan-mods');
  const paintMods = async () => {
    const list = await svc.listMods().catch(() => []);
    if (!alive()) return;
    const myKey = normalizeKey(teacherKey());
    // Con la clave actual nadie quita el permiso a otro (para eso se cambia la clave); los de una clave antigua sí se quitan.
    modsBox.replaceChildren(...list.map((m) => {
      const old = myKey && m.k !== myKey;
      return h('div.te-clan-row', {}, h('span', {}, `${m.code ? `Código ${m.code}` : 'Dispositivo de profe'}${m.uid === svc.uid ? ' (este dispositivo)' : ''}${old ? ' · clave antigua' : ''} · desde ${m.at ? new Date(m.at).toLocaleDateString('es-ES') : '—'}`),
        old && m.uid !== svc.uid ? h('button.btn.btn-small', { onclick: async () => { sfx(ctx, 'click'); try { await svc.removeMod(m.uid); paintMods(); } catch (e) { toast(e?.message || 'No se pudo.', '⚠️', 'warn'); } } }, 'Quitar de la lista') : null);
    }));
  };

  body.append(
    h('h3', {}, '💬 Chat de los clanes'), modeBox,
    reportsTitle, reportsBox,
    h('div.mx-row', {}, clansTitle, h('button.btn.btn-small.te-clan-refresh', { onclick: () => { sfx(ctx, 'tap'); paintClans(); refreshMutes(); } }, '🔄 Actualizar')), clansBox,
    mutesTitle, mutesBox,
    h('div.mx-row', {}, h('h3', {}, '⚔️ Guerra de esta semana'), h('button.btn.btn-small.te-war-refresh', { onclick: () => { sfx(ctx, 'tap'); paintWar(); } }, '🔄 Actualizar')), warBox,
    h('p.mx-dim', {}, 'Solo para mirar: los puntos los ganan los alumnos jugando (victoria 200, empate 150, derrota 100). Las batallas de guerra no cambian trofeos.'),
    h('h3', {}, '🔒 Códigos de clase'), lockToggle,
    h('p.mx-dim', {}, 'Con el candado, solo un dispositivo de profe (con tu clave) puede crear códigos de clase. Cambia también el PIN de la Zona del profesor (pestaña Datos).'),
    h('h3', {}, '🎓 Dispositivos de profe con permiso'), modsBox,
    h('p.mx-dim', {}, 'Para quitarle el permiso a un dispositivo (por ejemplo, uno perdido), cambia la clave y vuelve a pegar las reglas.'),
    rulesBlock(ctx, { moderating: true, compact: true }),
    h('div.te-online-privacy', {},
      h('h3', {}, '🔒 Privacidad'),
      h('p', {}, 'Solo se guardan apodos, avatar, el código de clase y datos del juego (trofeos, cartas pedidas y donadas). Los mensajes del chat se borran a los 7 días (y solo se guardan los últimos 100 por clan). Nunca nombres reales ni correos.'),
      h('p', {}, 'El filtro del chat ayuda pero no es perfecto: revisa las denuncias. Consulta con el responsable de protección de datos (DPD) del centro; si lo prefieres, empieza con «Solo frases rápidas». Más información en docs/GUIA_ONLINE.md › Clanes.')));
  await refreshMutes();
  paintMods();
  paintWar();
  await paintClans();
  if (!alive()) return;
  screen.clanOffs.push(svc.watchReports((list) => { if (!alive()) return; reports = list; paintReports(); }));
  svc.housekeepingAll().catch(() => {});
}
