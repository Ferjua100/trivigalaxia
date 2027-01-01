// Clases del modo Online (design/online/ARCHITECTURE.md §4 y §7.5): código de clase del profe, quién está conectado
// (presencia) y limpieza de datos viejos (sin Cloud Functions en el plan gratuito: lo hacen los propios clientes).
//
//   /classes/$code/meta        { owner, label, createdAt, closed, v, season? }   season = «Empezar curso nuevo» (3.2)
//   /presence/$code/$uid       { nick, avatar, status: lobby|searching|playing, mode, v, at, tr?, ti? }   tr = copas Online de `mode` (3.2)
//                              ti = id del título de campeón de un desafío online (3.5); la sala lo busca en el contenido
//                              lg = Competitivo Online: 0 lo conoce pero lo tiene bloqueado · 1 desbloqueado · 2 buscando liga
//                              (un cliente antiguo no publica lg: no se le puede retar ni emparejar en Competitivo)
//                              tv = modo 2 vs 2: 0 este juego lo conoce · 1 busca compañero · 2 en equipo, buscando rivales;
//                              td = copas 2 vs 2 (un cliente antiguo no publica tv: no se le puede invitar a 2 vs 2)
//   /roomIndex/$code/$room     createdAt
import { generateClassCode, isClassCode, normalizeClassCode } from './classCode.js';
import { readOnce } from './firebaseClient.js';
import { soloMira } from '../../casa/juego/enlinea.js';   // [web]

export const PRESENCE_STATUSES = ['lobby', 'searching', 'playing'];
const HOUR = 3600 * 1000;
export const CLASS_LOCKED_MESSAGE = 'Solo un dispositivo de profe registrado puede crear códigos. Desactiva el candado en Clanes desde ese dispositivo.';

/** El profe crea un código de clase nuevo (reintenta si el código ya existía). Devuelve { code, label }. */
export async function createClass(fb, { label = '', rng = null } = {}) {
  const S = fb.sdk;
  const lab = String(label || '').replace(/\s+/g, ' ').trim().slice(0, 20);
  for (let i = 0; i < 8; i++) {
    const code = generateClassCode(rng);
    let res;
    try {
      res = await S.runTransaction(fb.ref(`classes/${code}/meta`), (cur) => {
        if (cur) return undefined;   // ocupado: se aborta y se prueba otro código
        const meta = { owner: fb.uid, createdAt: fb.serverNow(), closed: false, v: 1 };
        if (lab) meta.label = lab;
        return meta;
      });
    } catch (e) {
      // Candado de códigos (clanes, design/clans/ARCHITECTURE.md §8.3): solo los dispositivos de profe registrados crean códigos.
      if (/permission|denied/i.test(String(e?.code || e?.message)) && (await readOnce(fb, 'serverCfg/lockClasses').catch(() => null)) === true) {
        const err = new Error(CLASS_LOCKED_MESSAGE); err.code = 'class-locked'; throw err;
      }
      throw e;
    }
    if (res.committed && res.snapshot.val()?.owner === fb.uid) return { code, label: lab };
  }
  throw new Error('No se pudo crear el código de clase. Prueba otra vez.');
}

/** ¿Existe la clase? → { ok, closed, label, season, reason } (reason en español; season = último «curso nuevo» o null). */
export async function checkClass(fb, codeIn) {
  const code = normalizeClassCode(codeIn);
  if (!isClassCode(code)) return { ok: false, code, reason: 'El código tiene 6 letras o números. Revísalo.' };
  const meta = await readOnce(fb, `classes/${code}/meta`);
  if (!meta) return { ok: false, code, reason: 'Ese código no existe. Pídeselo a tu profe.' };
  if (meta.closed) return { ok: false, code, closed: true, reason: 'Esa clase está cerrada. Pregunta a tu profe.' };
  return { ok: true, code, label: meta.label || '', closed: false, season: Number.isFinite(Number(meta.season)) && Number(meta.season) > 0 ? Number(meta.season) : null };
}

export async function closeClass(fb, code, closed = true) {
  await fb.sdk.update(fb.ref(`classes/${code}/meta`), { closed: !!closed });
}

/** ¿Error de permisos del servidor (reglas antiguas o sin permiso)? */
export const isPermissionDenied = (e) => /permission|denied/i.test(String(e?.code || '') + ' ' + String(e?.message || ''));

/**
 * «Empezar curso nuevo» (Zona del profesor › Online; el dispositivo que creó la clase o cualquiera con la clave de profe): classes/$code/meta.season = hora
 * del servidor. Cada alumno, al entrar en la sala, pone sus copas Online a 0 (los premios ya cobrados se conservan).
 * Si las reglas del servidor son antiguas (sin `season`) lanza un Error con code 'rules-outdated' (pegar las reglas otra vez).
 */
export async function startNewCourse(fb, code) {
  try {
    await fb.sdk.update(fb.ref(`classes/${code}/meta`), { season: fb.sdk.serverTimestamp() });
  } catch (e) {
    if (isPermissionDenied(e)) { const err = new Error('El servidor no aceptó el curso nuevo: pega otra vez las reglas en la consola de Firebase.'); err.code = 'rules-outdated'; err.cause = e; throw err; }
    throw e;
  }
}

/**
 * «🗑️ Eliminar código» (Zona del profesor › Online; el dispositivo que creó la clase o cualquiera con la clave de profe): borra classes/$code/meta. Desde
 * entonces el código dice «Ese código no existe». El progreso de los alumnos (en sus dispositivos) no se toca.
 * Con reglas antiguas (sin permiso de borrar) lanza un Error con code 'rules-outdated'.
 */
export async function deleteClass(fb, code) {
  try {
    // Primero sus ajustes de matemáticas (design/math_class §2.4; el dueño solo puede borrarlos mientras la clase existe).
    // «Mejor esfuerzo»: con reglas antiguas no existen y no pasa nada.
    try { await fb.sdk.remove(fb.ref(`classMath/${code}`)); } catch { /* nada */ }
    await fb.sdk.remove(fb.ref(`classes/${code}/meta`));
  } catch (e) {
    if (isPermissionDenied(e)) { const err = new Error('El servidor no dejó eliminar el código: pega otra vez las reglas en la consola de Firebase (o hazlo desde el dispositivo que lo creó o desde uno con tu clave de profe).'); err.code = 'rules-outdated'; err.cause = e; throw err; }
    throw e;
  }
}

/** Copas válidas para la presencia (0..100000) o null. */
export const presenceTrophies = (tr) => (Number.isFinite(Number(tr)) && tr !== null && tr !== '' ? Math.max(0, Math.min(100000, Math.floor(Number(tr)))) : null);

/** Id de título válido para la presencia (id de cosmético: minúsculas, números y _; máx. 60) o null. Nunca texto libre. */
export const presenceTitle = (ti) => (typeof ti === 'string' && /^[a-z0-9_]{1,60}$/.test(ti) ? ti : null);
/** Marca del Competitivo Online válida para la presencia (0 bloqueado | 1 desbloqueado) o null (no publicar). */
export const presenceLeague = (lg) => (lg === 0 || lg === 1 ? lg : lg === true ? 1 : lg === false ? 0 : null);
/** Marca del 2 vs 2 válida para la presencia (0 lo conozco | 1 busco compañero | 2 en equipo) o null (no publicar). */
export const presenceDuo = (tv) => (tv === 0 || tv === 1 || tv === 2 ? tv : null);
/**
 * Entra en la sala de la clase: escribe la presencia propia (se borra sola al desconectar) y la mantiene.
 * me = { nick, avatar, v, tr? } (tr = copas Online de la modalidad elegida). Devuelve { setStatus(status, mode), setTrophies(tr), leave() }.
 * Compatibilidad (3.2): si el servidor aún tiene las reglas antiguas, escribir `tr` da PERMISSION_DENIED; entonces se
 * vuelve a escribir SIN `tr` (y ya no se intenta más en esta sesión): la sala nunca se rompe.
 */
export async function joinPresence(fb, code, me) {
  const S = fb.sdk;
  const r = fb.ref(`presence/${code}/${fb.uid}`);
  let cur = { nick: me.nick, avatar: me.avatar || null, status: 'lobby', mode: null, v: me.v || '' };
  let tr = presenceTrophies(me.tr);
  let trRejected = false;
  let ti = presenceTitle(me.ti);
  let tiRejected = false;
  let dr = false;            // buscando Elección (design/draft): la lista de la sala dice «buscando Elección»
  let drRejected = false;
  // Competitivo Online (design/competitive_online): lgBase = 0 (bloqueado) | 1 (desbloqueado) | null (no se publica);
  // mientras se busca partida de liga se publica 2.
  let lgBase = presenceLeague(me.lg);
  let lgSearching = false;
  let lgRejected = false;
  // 2 vs 2 (design/two_v_two): tv = 0 | 1 | 2 | null (no se publica) y td = copas 2 vs 2. Van juntos: con reglas antiguas se
  // quitan los dos a la vez.
  let tv = presenceDuo(me.tv);
  let td = presenceTrophies(me.td);
  let duoRejected = false;
  const write = async () => {
    if (soloMira(fb)) { await S.remove(r); return; }   // [web] un profe que mira no sale en la sala
    const data = { ...cur, at: S.serverTimestamp() };
    // Reglas antiguas: se van quitando los campos nuevos de uno en uno, del más reciente al más antiguo: primero los del
    // 2 vs 2 (tv y td), luego la marca del Competitivo Online (lg), después la de Elección (dr), el título (ti, Eventos 2.0) y, si aún falla, las copas (tr,
    // Caminos Online). Lo rechazado no se vuelve a intentar en esta sesión (salvo lg: ver setLeague).
    for (;;) {
      const lg = lgSearching && lgBase !== null ? 2 : lgBase;
      const extra = { ...(tr !== null && !trRejected ? { tr } : {}), ...(ti !== null && !tiRejected ? { ti } : {}), ...(dr && !drRejected ? { dr: true } : {}),
        ...(lg !== null && !lgRejected ? { lg } : {}),
        ...(tv !== null && !duoRejected ? { tv, ...(td !== null ? { td } : {}) } : {}) };
      try { return await S.set(r, { ...data, ...extra }); } catch (e) {
        if (!isPermissionDenied(e)) throw e;
        if ('tv' in extra) duoRejected = true;
        else if ('lg' in extra) lgRejected = true;
        else if ('dr' in extra) drRejected = true;
        else if ('ti' in extra) tiRejected = true;
        else if ('tr' in extra) trRejected = true;
        else throw e;
      }
    }
  };
  await S.onDisconnect(r).remove();
  await write();
  // Al reconectar (corte de red) se vuelve a escribir y a programar el borrado.
  const offConn = fb.onConnected((on) => { if (on) { S.onDisconnect(r).remove().catch(() => {}); write().catch(() => {}); } });
  return {
    async setStatus(status, mode = null, { draft = false, league = false } = {}) {
      if (!PRESENCE_STATUSES.includes(status)) throw new Error(`estado no válido ${status}`);
      cur = { ...cur, status, mode: mode || null };
      dr = !!draft && status === 'searching';
      lgSearching = !!league && status === 'searching';
      await write();
    },
    /**
     * Competitivo Online: 0 = lo conozco pero lo tengo bloqueado, 1 = desbloqueado, null = no publicar. Se vuelve a intentar
     * aunque antes se rechazara (el profe puede haber pegado las reglas nuevas con el juego abierto).
     */
    async setLeague(value) {
      lgBase = presenceLeague(value);
      lgRejected = false;
      await write();
    },
    get leagueRejected() { return lgRejected; },
    /**
     * 2 vs 2: value = 0 (lo conozco) | 1 (busco compañero) | 2 (en equipo, buscando rivales) | null (no publicar); trophies =
     * copas 2 vs 2 (undefined = no cambiarlas). Si antes se rechazó (reglas antiguas) no se insiste: ver retryDuo.
     */
    async setDuo(value, trophies = undefined) {
      tv = presenceDuo(value);
      if (trophies !== undefined) td = presenceTrophies(trophies);
      if (duoRejected) return;
      await write();
    },
    /** El servidor ya tiene las reglas del 2 vs 2 (lo dijo la sonda): se vuelve a publicar la marca. */
    async retryDuo() { if (!duoRejected) return; duoRejected = false; await write(); },
    get duoRejected() { return duoRejected; },
    /** Copas Online de la modalidad elegida (las ve la lista de la sala). null = quitar. */
    async setTrophies(value) {
      tr = presenceTrophies(value);
      await write();
    },
    get trophiesRejected() { return trRejected; },
    /** Título de campeón (id de cosmético) que ve la lista de la sala. null = quitar. */
    async setTitle(value) {
      ti = presenceTitle(value);
      await write();
    },
    get titleRejected() { return tiRejected; },
    async leave() {
      offConn();
      try { await S.onDisconnect(r).cancel(); } catch { /* nada */ }
      try { await S.remove(r); } catch { /* nada */ }
    },
  };
}

/**
 * Escucha classes/$code/meta/season («Empezar curso nuevo»): fn(season|null) al entrar y cada vez que el profe lo pulse.
 * Así el curso nuevo se aplica en cuanto se pulsa (aunque el alumno ya esté en la sala o jugando). → función para dejar de escuchar.
 */
export function watchSeason(fb, code, fn) {
  return fb.sdk.onValue(fb.ref(`classes/${code}/meta/season`), (snap) => {
    const n = Number(snap.val());
    fn(Number.isFinite(n) && n > 0 ? n : null);
  }, () => {});
}

/** Lista de compañeros conectados en la clase (sin uno mismo). fn([{ uid, nick, avatar, status, mode, v, at, tr? }]). */
export function watchPresence(fb, code, fn) {
  return fb.sdk.onValue(fb.ref(`presence/${code}`), (snap) => {
    const val = snap.val() || {};
    const list = Object.entries(val).filter(([uid]) => uid !== fb.uid).map(([uid, p]) => ({ uid, ...p }))
      .sort((a, b) => String(a.nick).localeCompare(String(b.nick), 'es') || (a.uid < b.uid ? -1 : 1));
    fn(list);
  }, () => fn([]));
}

/**
 * Limpieza (como mucho una vez cada 10 min por dispositivo, la decide quien llama): salas y presencias de hace más de
 * `hours` horas y retos viejos dirigidos a uno mismo. Devuelve cuántas cosas borró.
 */
export async function housekeeping(fb, code, { hours = 2 } = {}) {
  const S = fb.sdk; const old = fb.serverNow() - hours * HOUR;
  let removed = 0;
  try {
    const q = S.query(fb.ref(`roomIndex/${code}`), S.orderByValue(), S.endAt(old), S.limitToFirst(20));
    const snap = await S.get(q);
    const rooms = Object.keys(snap.val() || {});
    for (const room of rooms) {
      try { await S.remove(fb.ref(`rooms/${code}/${room}`)); removed++; } catch { /* sin permiso o ya borrada */ }
      try { await S.remove(fb.ref(`roomIndex/${code}/${room}`)); } catch { /* nada */ }
    }
  } catch { /* nada */ }
  try {
    const q = S.query(fb.ref(`presence/${code}`), S.orderByChild('at'), S.endAt(old), S.limitToFirst(50));
    const snap = await S.get(q);
    for (const uid of Object.keys(snap.val() || {})) {
      try { await S.remove(fb.ref(`presence/${code}/${uid}`)); removed++; } catch { /* nada */ }
    }
  } catch { /* nada */ }
  try {
    const all = (await readOnce(fb, `challenges/${code}/${fb.uid}`)) || {};
    for (const [from, c] of Object.entries(all)) {
      if (!(Number(c?.at) > old)) { try { await S.remove(fb.ref(`challenges/${code}/${fb.uid}/${from}`)); removed++; } catch { /* nada */ } }
    }
  } catch { /* nada */ }
  // 2 vs 2 (nodos aparte): salas de 4 de hace más de `hours` horas, invitaciones viejas dirigidas a mí y consentimientos de
  // compañero sin latido. Con reglas antiguas las lecturas fallan: no pasa nada.
  try {
    const q = S.query(fb.ref(`duoRoomIndex/${code}`), S.orderByValue(), S.endAt(old), S.limitToFirst(20));
    const snap = await S.get(q);
    for (const room of Object.keys(snap.val() || {})) {
      try { await S.remove(fb.ref(`duoRooms/${code}/${room}`)); removed++; } catch { /* sin permiso o ya borrada */ }
      try { await S.remove(fb.ref(`duoRoomIndex/${code}/${room}`)); } catch { /* nada */ }
    }
  } catch { /* nada */ }
  try {
    const all = (await readOnce(fb, `duoInvites/${code}/${fb.uid}`)) || {};
    for (const [from, c] of Object.entries(all)) {
      if (!(Number(c?.at) > old)) { try { await S.remove(fb.ref(`duoInvites/${code}/${fb.uid}/${from}`)); removed++; } catch { /* nada */ } }
    }
  } catch { /* nada */ }
  try {
    const all = (await readOnce(fb, `duoMates/${code}`)) || {};
    const stale = fb.serverNow() - 60000;
    for (const [uid, m] of Object.entries(all)) {
      if (uid !== fb.uid && !(Number(m?.hb) > stale)) { try { await S.remove(fb.ref(`duoMates/${code}/${uid}`)); removed++; } catch { /* nada */ } }
    }
  } catch { /* nada */ }
  // Retos de Competitivo Online (nodo aparte). Con reglas antiguas la lectura falla: no pasa nada.
  try {
    const all = (await readOnce(fb, `leagueChallenges/${code}/${fb.uid}`)) || {};
    for (const [from, c] of Object.entries(all)) {
      if (!(Number(c?.at) > old)) { try { await S.remove(fb.ref(`leagueChallenges/${code}/${fb.uid}/${from}`)); removed++; } catch { /* nada */ } }
    }
  } catch { /* nada */ }
  return removed;
}
