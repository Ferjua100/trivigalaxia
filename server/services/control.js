// Panel del profe (docs/CONTROL.md §1.1 y §1.2): qué planetas, modos y dificultades están encendidos en TODO el juego, y si
// salen las preguntas con sonido (docs/SONIDO.md §3).
//
// El estado vive en memoria (se consulta en cada partida, compra y listado) con copia en app_kv. Sin nada apagado
// todas estas funciones responden lo mismo que si no existieran, y sin consultar la base de datos.
// Los demás servicios preguntan aquí: isPackOn / assertPackOn, isModeOn / assertMode, assertDifficulty,
// effectiveDifficulty, difficultyLimit e isSoundsOn. Quien tenga que reaccionar a un cambio se apunta con onChange().
import { CONTROL, DIFFICULTY_AUTO, DIFFICULTY_IDS } from '../../shared/constants.js';
import { REPORT_TEXTS } from '../../shared/question-reports.js';
import { parseJson } from '../db/index.js';
import { gameDay, toIso } from '../lib/dates.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { highestAllowed } from './adaptive.js';
import { AUTO_UNLOCK_TYPES } from './packs.js';

/** app_kv: { packsOff, modesOff, difficultiesOff, soundsOff, emotesOff, messagesOn, plansOn, globeOn, reportsOff, clansOff, plansSince, updatedAt, updatedBy, unlocksDay }. */
export const CONTROL_KEY = 'teacher:control';

const OFF_MESSAGES = Object.freeze({
  pack_off: ['Tu profe ha apagado este planeta por ahora.', 'Ese planeta está apagado. Enciéndelo en el Panel del profe.'],
  mode_off: ['Tu profe ha apagado este modo por ahora.', 'Ese modo está apagado. Enciéndelo en el Panel del profe.'],
  difficulty_off: ['Tu profe ha apagado esta dificultad por ahora.', 'Esa dificultad está apagada. Enciéndela en el Panel del profe.'],
  sounds_off: ['Aquí solo hay preguntas con sonido, y tu profe las ha apagado por ahora.', 'Ahí solo hay preguntas con sonido, y están apagadas. Enciéndelas en el Panel del profe.'],
  plans_off: ['Tu profe ha apagado esto por ahora.', 'Los deberes que salen solos están apagados. Enciéndelos en el Panel del profe.'],
});
/** 403 'locked' con su motivo. `teacher`: quien lo pide está haciendo algo de profe (preparar deberes, dirigir una clase). */
const offError = (reason, details, teacher = false) => errors.locked(OFF_MESSAGES[reason][teacher ? 1 : 0], { reason, ...details });

const listOf = (value) => (Array.isArray(value) ? value : []);

/** @param {{ db: import('better-sqlite3').Database, now: () => number, log: any, gateway: any, services: any }} ctx */
export default function createControlService(ctx) {
  const { packs } = ctx.services;
  const sql = {
    get: ctx.db.prepare('SELECT value FROM app_kv WHERE key = ?'),
    set: ctx.db.prepare('INSERT INTO app_kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'),
    owners: ctx.db.prepare('SELECT pack_id AS id, COUNT(*) AS n FROM owned_packs GROUP BY pack_id'),
  };
  const packIds = packs.allIds;   // también los que esperan a su temporada: si se guardó uno apagado, sigue apagado el día que se abre
  const freeIds = packs.freeIds();
  const listeners = [];
  let version = 1;
  let state = load();

  /**
   * Estado interno a partir de lo guardado. Los ids que no existen se ignoran, pero los de planetas se conservan
   * (`unknownPacks`): si un planeta falla al cargar un día, no vuelve encendido por sorpresa.
   */
  function load() {
    const saved = parseJson(sql.get.get(CONTROL_KEY)?.value, null) ?? {};
    const savedPacks = listOf(saved.packsOff).filter((id) => typeof id === 'string');
    const next = {
      packsOff: new Set(packIds.filter((id) => savedPacks.includes(id))),
      unknownPacks: savedPacks.filter((id) => !packIds.includes(id)),
      modesOff: new Set(CONTROL.switchableModes.filter((id) => listOf(saved.modesOff).includes(id))),
      difficultiesOff: new Set(CONTROL.switchableDifficulties.filter((d) => listOf(saved.difficultiesOff).includes(d))),
      soundsOff: saved.soundsOff === true,
      emotesOff: saved.emotesOff === true,
      // Nacen apagados estos tres: los mensajes (docs/CRUCIGRAMAS.md §12), los deberes que salen solos y el globo (docs/DEBERES.md §11.1): sin un `true` guardado, los alumnos no se escriben con sus palabras. Por eso va al
      // revés que los demás: una base de antes, o que haya pasado por una versión que no lo conoce, vuelve apagado y nunca encendido.
      messagesOn: saved.messagesOn === true,
      plansOn: saved.plansOn === true,
      globeOn: saved.globeOn === true,
      // El botón «Esta pregunta está mal» (docs/AVISOS.md): encendido si no se dice otra cosa.
      reportsOff: saved.reportsOff === true,
      // «Clanes de clase» (docs/CLAN.md §2): aquí solo se apagan todos de golpe. Encendido, ninguna clase tiene clan hasta que su profe lo prepara.
      clansOff: saved.clansOff === true,
      // Cuándo se encendieron por última vez: lo que tocaba antes no sale con retraso
      plansSince: Number.isInteger(saved.plansSince) ? saved.plansSince : 0,
      updatedAt: Number.isInteger(saved.updatedAt) ? saved.updatedAt : null,
      updatedBy: Number.isInteger(saved.updatedBy) ? saved.updatedBy : null,
      unlocksDay: typeof saved.unlocksDay === 'string' ? saved.unlocksDay : null,
    };
    if (freeIds.length && freeIds.every((id) => next.packsOff.has(id))) {
      // Solo puede pasar si cambian los planetas del juego: una cuenta nueva siempre tiene que poder jugar.
      ctx.log.warn('panel del profe: no quedaba ningún planeta gratis encendido; se encienden todos los gratis.');
      for (const id of freeIds) next.packsOff.delete(id);
    }
    return next;
  }

  function save() {
    sql.set.run(CONTROL_KEY, JSON.stringify({
      ...view(), packsOff: [...state.packsOff, ...state.unknownPacks], updatedAt: state.updatedAt, updatedBy: state.updatedBy, unlocksDay: state.unlocksDay, plansSince: state.plansSince,
    }), ctx.now());
  }

  // ───────────────────────── consultas ─────────────────────────

  /** Lo que ve todo el mundo (GET /api/me → control y el mensaje control_changed). */
  const view = () => ({ packsOff: [...state.packsOff], modesOff: [...state.modesOff], difficultiesOff: [...state.difficultiesOff], soundsOff: state.soundsOff, emotesOff: state.emotesOff, messagesOn: state.messagesOn, plansOn: state.plansOn, globeOn: state.globeOn, reportsOff: state.reportsOff, clansOff: state.clansOff });

  /** ¿Hay algo apagado? Para ahorrarse comprobaciones caras cuando no. */
  const anyOff = () => state.packsOff.size + state.modesOff.size + state.difficultiesOff.size > 0 || state.soundsOff;

  /** ¿Se puede usar ese planeta? (los paquetes que no son planetas no se apagan aquí) */
  const isPackOn = (packId) => !state.packsOff.has(packId);
  const isModeOn = (mode) => !state.modesOff.has(mode);
  const isDifficultyOn = (d) => !state.difficultiesOff.has(d);
  /** ¿Pueden salir preguntas con sonido? Vale para todo: planetas, paquetes de profe, salas, clases, repaso y deberes nuevos. */
  const isSoundsOn = () => !state.soundsOff;
  /** «Emotes y frases en las partidas» (docs/EMOTES.md §7): lo miran las cuatro familias de salas al mandar uno (realtime/lib/emotes.js). */
  const isEmotesOn = () => !state.emotesOff;

  /** ¿Pueden escribirse los alumnos con sus palabras? Quién y a quién lo decide services/crosswordMessages.js. */
  const isMessagesOn = () => state.messagesOn;

  /** «Deberes que salen solos» y «El globo de la clase» (docs/DEBERES.md §11.1): apagados, ni corren ni se ven. */
  const isPlansOn = () => state.plansOn;
  const isGlobeOn = () => state.globeOn;
  /** ¿Puede haber clanes de clase? Si los hay en una clase y quién entra, solo services/clanAccess.js. */
  const isClansOn = () => !state.clansOff;
  /** ¿Pueden avisar los alumnos de una pregunta mal hecha (docs/AVISOS.md)? El profe, siempre. */
  const isReportsOn = () => !state.reportsOff;
  function assertReports(user) {
    if (state.reportsOff && !user.isTeacher) throw errors.locked(REPORT_TEXTS.off, { reason: 'reports_off' });
  }
  function assertPlans() {
    if (!state.plansOn) throw offError('plans_off', {}, true);
  }

  /** Error para cuando, sin las de sonido, no queda nada que jugar. */
  const soundsOffError = ({ teacher = false } = {}) => offError('sounds_off', {}, teacher);

  function assertPackOn(packId, { teacher = false } = {}) {
    if (!isPackOn(packId)) throw offError('pack_off', { packId }, teacher);
  }

  function assertMode(mode, { teacher = false } = {}) {
    if (!isModeOn(mode)) throw offError('mode_off', { mode }, teacher);
  }

  /** Para una dificultad ELEGIDA por alguien ('auto' siempre vale: la pone el juego). */
  function assertDifficulty(d, { teacher = false } = {}) {
    if (!isDifficultyOn(d)) throw offError('difficulty_off', { difficulty: d }, teacher);
  }

  /** Dificultades encendidas, o null si lo están todas (null = no hay nada que limitar). */
  const difficultyLimit = () => (state.difficultiesOff.size ? DIFFICULTY_IDS.filter(isDifficultyOn) : null);

  /** La encendida más alta que no supera `d`: para las dificultades que pone el juego. 'auto' se queda igual. */
  const effectiveDifficulty = (d) => (d === DIFFICULTY_AUTO ? d : highestAllowed(d, difficultyLimit()));

  /** Planetas encendidos, en el orden del juego. */
  const activePacks = () => (state.packsOff.size ? packs.list().filter((pack) => isPackOn(pack.id)) : packs.list());
  /** ids de los planetas gratuitos encendidos (nunca vacío si el juego tiene alguno). */
  const activeFreeIds = () => freeIds.filter(isPackOn);

  /** ¿Lo ve este jugador en listas y mapas? Lo apagado, solo quien ya lo tenía (y los profes, que lo pueden encender). */
  const isPackVisible = (user, packId, owned) => owned || isPackOn(packId) || Boolean(user?.isTeacher);

  /**
   * ¿Hay que repasar hoy los desbloqueos automáticos al terminar una partida? Solo el día en que se vuelve a encender
   * un planeta que se consigue jugando; los demás días ya se repasan al entrar (login_day).
   */
  const unlocksPending = () => state.unlocksDay !== null && state.unlocksDay === gameDay(ctx.now());

  // ───────────────────────── panel (profe) ─────────────────────────

  /** GET /api/teacher/control. @param {number} viewerId profe que lo mira (para saber qué paquetes son suyos) */
  function panel(viewerId) {
    const { users } = ctx.services;
    const owners = new Map(sql.owners.all().map((row) => [row.id, row.n]));
    const everyone = users.count();
    return {
      packs: packs.list().map(({ id, name, subject, emoji, colors, style, unlock }) => {
        const free = unlock.type === 'free';
        return { id, name, subject, emoji, colors, style, unlock, free, on: isPackOn(id), owners: free ? everyone : owners.get(id) ?? 0 };
      }),
      modes: CONTROL.switchableModes.map((id) => ({ id, on: isModeOn(id) })),
      difficulties: DIFFICULTY_IDS.map((d) => ({ d, on: isDifficultyOn(d), locked: !CONTROL.switchableDifficulties.includes(d) })),
      sounds: isSoundsOn(),
      emotes: isEmotesOn(),
      messages: isMessagesOn(),
      plans: isPlansOn(),
      globe: isGlobeOn(),
      reports: isReportsOn(),
      clans: isClansOn(),
      storePacks: ctx.services.customPacks?.storePacks(viewerId) ?? [],
      updatedAt: toIso(state.updatedAt),
      updatedBy: state.updatedBy === null ? null : users.getById(state.updatedBy)?.username ?? null,
    };
  }

  /** { clave: sí|no } de un interruptor, con las claves ya comprobadas. */
  function parseSwitches(value, name, field, parseKey) {
    return Object.entries(v.object(value, name, { field, default: {} })).map(([key, on]) => [parseKey(key), v.boolean(on, name, { field })]);
  }

  function parsePatch(input) {
    const body = v.object(input);
    return {
      packs: parseSwitches(body.packs, 'planetas', 'packs', (id) => {
        if (!packs.get(id)) throw errors.validation('Uno de los planetas no existe.', { field: 'packs' });
        return id;
      }),
      modes: parseSwitches(body.modes, 'modos', 'modes', (id) => {
        if (!CONTROL.switchableModes.includes(id)) throw errors.validation('Ese modo no se puede apagar.', { field: 'modes' });
        return id;
      }),
      difficulties: parseSwitches(body.difficulties, 'dificultades', 'difficulties', (key) => {
        const d = Number(key);
        if (!CONTROL.switchableDifficulties.includes(d)) throw errors.validation('Esa dificultad no se puede apagar: Fácil siempre está encendida.', { field: 'difficulties' });
        return d;
      }),
      sounds: v.boolean(body.sounds, 'Preguntas con sonido', { field: 'sounds', default: isSoundsOn() }),
      emotes: v.boolean(body.emotes, 'Emotes y frases en las partidas', { field: 'emotes', default: isEmotesOn() }),
      messages: v.boolean(body.messages, 'Mensajes escritos por los alumnos', { field: 'messages', default: isMessagesOn() }),
      plans: v.boolean(body.plans, 'Deberes que salen solos', { field: 'plans', default: isPlansOn() }),
      globe: v.boolean(body.globe, 'El globo de la clase', { field: 'globe', default: isGlobeOn() }),
      reports: v.boolean(body.reports, 'Botón «Esta pregunta está mal»', { field: 'reports', default: isReportsOn() }),
      clans: v.boolean(body.clans, 'Clanes de clase', { field: 'clans', default: isClansOn() }),
    };
  }

  /** Aplica los interruptores a una copia del conjunto de apagados. Devuelve el conjunto nuevo, o el mismo si no cambia nada. */
  function applySwitches(offSet, switches) {
    const next = new Set(offSet);
    for (const [key, on] of switches) if (on) next.delete(key); else next.add(key);
    return next.size === offSet.size && [...next].every((key) => offSet.has(key)) ? offSet : next;
  }

  /**
   * Cambia los interruptores que vengan en `input` (los demás se quedan como estén: dos profes a la vez no se pisan).
   * Todo o nada. Avisa a todos solo si algo ha cambiado de verdad.
   * @param {number} teacherId  @param {{ packs?: object, modes?: object, difficulties?: object, sounds?: boolean, emotes?: boolean, messages?: boolean, plans?: boolean, globe?: boolean, reports?: boolean, clans?: boolean }} input
   * @returns {boolean} si ha cambiado algo
   */
  function update(teacherId, input) {
    const patch = parsePatch(input);
    const packsOff = applySwitches(state.packsOff, patch.packs);
    const modesOff = applySwitches(state.modesOff, patch.modes);
    const difficultiesOff = applySwitches(state.difficultiesOff, patch.difficulties);
    const soundsOff = !patch.sounds, emotesOff = !patch.emotes;
    if (packsOff === state.packsOff && modesOff === state.modesOff && difficultiesOff === state.difficultiesOff && soundsOff === state.soundsOff && emotesOff === state.emotesOff
      && patch.messages === state.messagesOn && patch.plans === state.plansOn && patch.globe === state.globeOn && patch.reports === isReportsOn() && patch.clans === isClansOn()) return false;
    if (packsOff !== state.packsOff && freeIds.length && freeIds.every((id) => packsOff.has(id))) {
      throw errors.conflict('Tiene que quedar encendido al menos un planeta gratis.', { reason: 'last_free_pack' });
    }
    const backOn = [...state.packsOff].some((id) => !packsOff.has(id) && AUTO_UNLOCK_TYPES.includes(packs.get(id).unlock.type));
    const now = ctx.now();
    const previous = state;
    // En el orden del juego, no en el de los clics.
    const sorted = (ids, off) => new Set(ids.filter((id) => off.has(id)));
    state = {
      ...state,
      packsOff: sorted(packIds, packsOff),
      modesOff: sorted(CONTROL.switchableModes, modesOff),
      difficultiesOff: sorted(CONTROL.switchableDifficulties, difficultiesOff),
      soundsOff,
      emotesOff,
      messagesOn: patch.messages,
      plansOn: patch.plans,
      globeOn: patch.globe,
      reportsOff: !patch.reports,
      clansOff: !patch.clans,
      plansSince: patch.plans && !state.plansOn ? now : state.plansSince,
      updatedAt: now,
      updatedBy: teacherId,
      unlocksDay: backOn ? gameDay(now) : state.unlocksDay,
    };
    try {
      save();
    } catch (err) {
      state = previous;
      throw err;
    }
    announce();
    return true;
  }

  // ───────────────────────── avisos ─────────────────────────

  /** `fn()` se llama después de cada cambio (salas, cola...). Un fallo en uno no estropea los demás. */
  const onChange = (fn) => { listeners.push(fn); };

  /** Aplica el cambio a lo que está en marcha (salas en espera, cola) sin avisar a nadie más. */
  function applyChange() {
    version += 1;
    for (const fn of listeners) {
      try {
        fn();
      } catch (err) {
        ctx.log.error('panel del profe: fallo al aplicar un cambio:', err);
      }
    }
  }

  /** Aplica el cambio y avisa a todos los conectados. También al encender o apagar un paquete de la tienda. */
  function announce() {
    applyChange();
    ctx.gateway.broadcast(ctx.gateway.connections(), { t: 'control_changed', control: view() });
  }

  return {
    view, anyOff, isPackOn, isModeOn, isDifficultyOn, isSoundsOn, isEmotesOn, isMessagesOn, isPlansOn, isGlobeOn, isReportsOn, isClansOn, assertPlans, assertReports, soundsOffError, assertPackOn, assertMode, assertDifficulty,
    difficultyLimit, effectiveDifficulty, activePacks, activeFreeIds, isPackVisible, unlocksPending,
    panel, update, onChange, applyChange, announce,
    /** Desde cuándo están encendidos los que salen solos (ms). */
    plansSince: () => state.plansSince,
    /** Cambia con cada modificación del panel (para no repetir comprobaciones ya hechas). */
    version: () => version,
  };
}
