// Modo «2 VS 2» online (design/two_v_two/SPEC.md): TEXTOS y funciones PURAS de vista (sin DOM, sin red, sin ctx), para que la
// sala (duoLobby.js), la batalla (duoBattle.js), los resultados y las pruebas digan exactamente lo mismo.
// Solo personas: aquí no existe ningún texto que ofrezca jugar contra la IA ni rellenar un hueco.

const fmtN = (n) => Math.max(0, Math.floor(Number(n) || 0)).toLocaleString('es-ES');
const name = (v, d) => (typeof v === 'string' && v.trim() ? v.trim() : d);

export const DUO_TEXT = {
  mode: '👫 2 vs 2', icon: '👫', name: '2 vs 2',
  lockedName: '🔒 2 vs 2', lockedSub: 'Falta actualizar',
  lockTitle: '🔒 2 vs 2 todavía no está disponible',
  lockBody: 'El servidor de tu clase tiene las reglas antiguas. Dile a tu profe que pegue las reglas nuevas (Ajustes → Zona del profesor → Online). ¡Mientras tanto puedes jugar Clásico, Touchdown y lo demás!',
  lockOk: 'Entendido',
  explain: 'Dos contra dos con tus compañeros de clase. Cada uno con su mazo. ¡Solo personas!',
  fair: (level) => `⚖️ Todas las cartas a nivel ${Number(level) || 9} para los cuatro. Torres del equipo y energía de cada uno.`,
  findMate: '🔎 Buscar compañero',
  inviteHint: 'O invita a un amigo de la lista: «👫 Invitar».',
  invite: '👫 Invitar',
  road: '🛣️ Camino 2 vs 2',
  empty: 'Ahora mismo no hay nadie más de tu clase en línea. Para 2 vs 2 hacen falta cuatro. Pulsa «🔎 Buscar compañero» y espera a que entren.',
  oldVersion: (nick) => `${name(nick, 'Tu compañero')} tiene una versión antigua del juego y todavía no puede jugar 2 vs 2. ¡Que actualice!`,
  oldVersionRow: 'versión antigua del juego',
  waitingInvite: (nick, secs) => `⏳ Esperando a ${name(nick, 'tu compañero')}… (${Math.max(0, Math.ceil(Number(secs) || 0))})`,
  inviteTitle: (nick) => `👫 ${name(nick, 'Un compañero')} te invita a su equipo`,
  inviteBody: 'Jugaréis juntos un 2 vs 2 contra otros dos compañeros. Con copas 2 vs 2.',
  inviteYes: '¡Vamos!', inviteNo: 'Ahora no',
  declined: (nick) => `${name(nick, 'Tu compañero')} no puede ahora. Prueba con otro compañero o pulsa «Buscar compañero».`,
  inviteWithdrawn: (nick) => `${name(nick, 'Tu compañero')} ya no está esperando. Prueba con otro compañero o pulsa «Buscar compañero».`,
  inviteFailed: (nick) => `No se pudo invitar a ${name(nick, 'tu compañero')}. Prueba otra vez.`,
  team: (a, b) => `¡Sois equipo! ${name(a, 'Tú')} y ${name(b, 'tu compañero')}`,
  mateLeftTeam: (nick) => `${name(nick, 'Tu compañero')} ha salido del equipo.`,
  findAnother: '🔎 Buscar otro compañero', backLobby: 'Volver a la sala',
  searchingMate: '⏳ Buscando compañero…', searchingRivals: '⏳ Buscando a los rivales…',
  ready4: '¡Ya sois 4! Preparando la partida…',
  lonely: 'Todavía faltan jugadores. Para 2 vs 2 hacen falta cuatro compañeros conectados. ¡Avisa a tus amigos!',
  keepWaiting: 'Seguir esperando', cancel: 'Cancelar',
  alreadyMatched: '¡Ya había partida! Entrando…',
  notArrived: 'Un jugador no ha llegado. Volvemos a buscar.',
  notArrivedLobby: 'Un jugador no ha llegado y la partida no ha empezado. Nadie pierde copas.',
  notStartedSelf: 'Saliste antes de que empezara el 2 vs 2: la partida no cuenta y no pierdes copas.',
  endedWhileAway: 'Tu 2 vs 2 ya había terminado:',
  endedTitle: 'La partida ya había terminado',
  notStartedTitle: 'La partida no llegó a empezar',
  searchFailed: 'No se pudo buscar 2 vs 2. Prueba otra vez.',
  deck: 'Tu mazo necesita 8 cartas distintas. Prepáralo en Mazos.',
  // Batalla
  chip: '👫 2 vs 2', chipTitle: '2 vs 2: con copas 2 vs 2',
  versusExtra: (level) => `👫 2 vs 2 · Nv ${Number(level) || 9} · 👥 Compañeros`,
  towersOf: (nick) => `Torres del equipo: las de ${name(nick, 'tu equipo')}`,
  waitingFor: (nicks) => `⏳ Esperando a ${joinNames(nicks) || 'un jugador'}…`,
  waitingLong: (nicks, secs) => `Si no vuelve${(nicks || []).length > 1 ? 'n' : ''} en ${Math.max(1, Math.ceil(Number(secs) || 0))} s, la partida sigue sin ${joinNames(nicks) || 'ese jugador'}.`,
  lostConnection: '📡 Conexión perdida, reconectando…',
  left: (nick) => `${name(nick, 'Un jugador')} se ha ido.`,
  alone: '¡Tu compañero se ha ido!', aloneSub: '⚡ Sigues tú: ¡a por todas!',
  rivalAlone: (nick) => `${name(nick, 'Tu rival')} sigue sin compañero: ¡es vuestra oportunidad!`,
  rivalsGone: 'Los rivales se han ido. ¡Ganáis!',
  rivalsGoneOne: 'Los rivales se han ido. ¡Ganas!',
  leaveTitle: '¿Salir de la partida?',
  leaveBody: (nick, mateHere) => (mateHere
    ? `${name(nick, '') ? `${name(nick, '')}, de tu equipo,` : 'Quien juega contigo'} seguirá jugando sin ti y a ti te contará como derrota. La partida sigue mientras decides.`
    : 'Te contará como derrota y ganarán los rivales. La partida sigue mientras decides.'),
  leaveYes: 'Salir', leaveNo: 'Seguir jugando',
  kicked: 'Estuviste sin conexión demasiado tiempo. La partida siguió sin ti.',
  wonAlone: '¡Ganaste tú solo!',
  // Reincorporación
  rejoinTitle: 'Partida 2 vs 2 a medias',
  rejoinLine: (mate) => `Tu 2 vs 2${mate ? ` con ${mate}` : ''} sigue en marcha`,
  rejoinHurry: 'Vuelve ya: si tardas, la partida sigue sin ti y cuenta como derrota.',
  rejoinLeave: 'Abandonar (cuenta como derrota)',
  rejoinOverTitle: 'La partida siguió sin ti',
};

/** «Sara», «Sara y Hugo», «Sara, Hugo y Marco». */
export function joinNames(list) {
  const a = (Array.isArray(list) ? list : []).filter((x) => typeof x === 'string' && x);
  if (a.length <= 1) return a[0] || '';
  return `${a.slice(0, -1).join(', ')} y ${a[a.length - 1]}`;
}

/** mm:ss de la espera (SPEC §4). */
export function duoClock(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Textos de la espera «Sois N de 4» (SPEC §4). n = personas reales buscando (1..4); hasMate = ya tengo compañero.
 * → { n, main, sub, ready } (ready = ya hay cuatro: sin botón Cancelar).
 */
export function duoWaitText(n, { hasMate = false } = {}) {
  const k = Math.max(hasMate ? 2 : 1, Math.min(4, Math.floor(Number(n) || 0)));
  if (k >= 4) return { n: 4, main: DUO_TEXT.ready4, sub: '', ready: true };
  const left = 4 - k;
  return { n: k, main: `Sois ${k} de 4. ${left === 1 ? 'Falta 1 jugador.' : `Faltan ${left} jugadores.`}`, sub: hasMate ? DUO_TEXT.searchingRivals : DUO_TEXT.searchingMate, ready: false };
}

/**
 * Botón del cuarto modo (SPEC §2.1). o = { enabled (hay contenido), support: 'ok' | 'rulesOld' | null, trophies }.
 * → { show, lock: 'rulesOld' | null, icon, name, sub, aria }
 */
export function duoModeInfo({ enabled = false, support = null, trophies = 0 } = {}) {
  if (!enabled) return { show: false, lock: 'off', icon: DUO_TEXT.icon, name: DUO_TEXT.name, sub: '', aria: '' };
  if (support === 'rulesOld') return { show: true, lock: 'rulesOld', icon: '🔒', name: DUO_TEXT.name, sub: DUO_TEXT.lockedSub, aria: '2 vs 2: necesita las reglas nuevas del servidor' };
  return { show: true, lock: null, icon: DUO_TEXT.icon, name: DUO_TEXT.name, sub: `🏆 ${fmtN(trophies)}`, aria: `2 vs 2, ${fmtN(trophies)} copas 2 vs 2` };
}

/** Estado de un compañero en la lista de la sala (presencia; SPEC §2.2). Solo lo que añade el 2 vs 2; si no, null. */
export function duoMateStatus(p = {}) {
  if (p.status === 'searching' && p.tv === 1) return 'buscando compañero (2 vs 2)';
  if (p.status === 'searching' && p.tv === 2) return 'en equipo, buscando rivales (2 vs 2)';
  return null;
}

/**
 * Fila de un compañero con el modo 2 vs 2 elegido (SPEC §2.2). p = presencia + sameVersion.
 * → { canInvite, old (versión sin 2 vs 2), why (texto al tocarle si no se le puede invitar) | null, chip («👫🏆 210») | null }
 */
export function duoMateRow(p = {}, { inLobby = true } = {}) {
  const knows = p.tv === 0 || p.tv === 1 || p.tv === 2;
  const old = p.sameVersion === true && !knows;
  const td = Number(p.td);
  return {
    canInvite: p.sameVersion === true && knows && p.status === 'lobby' && inLobby,
    old,
    why: old ? DUO_TEXT.oldVersion(p.nick) : null,
    chip: knows && p.td != null && Number.isFinite(td) && td >= 0 ? `👫🏆 ${fmtN(td)}` : null,
  };
}

/** Título de una línea 2 vs 2 del historial (SPEC §10): «2 vs 2 · con Marco contra Sara y Hugo». */
export function duoHistoryTitle(x = {}) {
  return `2 vs 2 · ${x.mate ? `con ${x.mate} ` : ''}${x.rivalNick ? `contra ${x.rivalNick}` : ''}`.trim();
}

/**
 * Equipos para la pantalla de resultados (SPEC §9). info = fichas de los cuatro en orden de asiento ({ nick, seat, … }),
 * seats = result.seats ([null | 'leave' | 'out' ×4]), mySeat. → { mine: [{ nick, left, me }], rivals: [{ nick, left }], mineName, rivalsName, mate }
 */
export function duoTeams(info, seats, mySeat) {
  const list = (Array.isArray(info) ? info : []).map((p, i) => ({ seat: i, nick: name(p?.nick, `Jugador ${i + 1}`), uid: p?.uid || null, avatar: p?.avatar || null, left: Array.isArray(seats) ? seats[i] != null : false, me: i === mySeat }));
  const side = mySeat < 2 ? 0 : 1;
  const mine = list.filter((p) => (p.seat < 2 ? 0 : 1) === side).sort((a, b) => (b.me ? 1 : 0) - (a.me ? 1 : 0));
  const rivals = list.filter((p) => (p.seat < 2 ? 0 : 1) !== side);
  return { mine, rivals, mineName: joinNames(mine.map((p) => p.nick)), rivalsName: joinNames(rivals.map((p) => p.nick)), mate: mine.find((p) => !p.me) || null };
}

/** Resultado de MI asiento (ARCHITECTURE §7.3). → 'win' | 'lose' | 'draw' */
export function duoResultOf(winner, mySide) { return winner == null ? 'draw' : winner === mySide ? 'win' : 'lose'; }

/** Aviso al abrir el juego tras abandonar un 2 vs 2 (SPEC §6.2). outcome = ctx.duo.settleAbandon(...). */
export function duoAbandonNotice(outcome) {
  // La partida no llegó a empezar (se cerró en la cuenta atrás): no cuenta.
  if (outcome?.notStarted) return DUO_TEXT.notStartedSelf;
  // La partida ya había terminado cuando se recargó: vale su resultado de verdad (no es un abandono).
  if (outcome && outcome.abandoned === false && ['win', 'lose', 'draw'].includes(outcome.result)) return `${DUO_TEXT.endedWhileAway} ${outcome.line?.text || ''}`.trim();
  const d = Math.abs(Number(outcome?.delta) || 0);
  return `Saliste de un 2 vs 2 antes de terminar: cuenta como derrota${d ? ` (−${d} copas 2 vs 2)` : outcome?.protectedBy === 'low' ? ' (no pierdes copas: estás protegido)' : ''}.`;
}

/**
 * Datos de la caja de copas de los resultados (SPEC §9). outcome = ctx.duo.recordResult(...), road = ctx.duo.road().
 * → { before, after, delta, deltaText, best, next, pctBefore, pctAfter, hint, line }
 */
export function duoBoxData(outcome = {}, road = null) {
  const before = Math.max(0, Number(outcome.before) || 0); const after = Math.max(0, Number(outcome.after) || 0);
  const delta = after - before;
  const steps = Array.isArray(road?.steps) ? road.steps : [];
  const best = Math.max(Number(road?.best) || 0, after);
  const next = steps.find((s) => s.trophies > best) || null;
  const prev = [...steps].reverse().find((s) => s.trophies <= best)?.trophies || 0;
  const span = next ? Math.max(1, next.trophies - prev) : 1;
  const pct = (v) => (next ? Math.max(0, Math.min(1, (v - prev) / span)) : 1);
  return { before, after, delta, deltaText: delta > 0 ? `+${delta}` : delta < 0 ? `−${Math.abs(delta)}` : '0', best, next: next ? next.trophies : null,
    pctBefore: pct(Math.min(before, best)), pctAfter: pct(best),
    hint: next ? `¡${fmtN(next.trophies - best)} copas 2 vs 2 más para el siguiente premio del Camino 2 vs 2!` : '¡Camino 2 vs 2 completado!',
    line: outcome.line || null };
}
