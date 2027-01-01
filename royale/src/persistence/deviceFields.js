// Ajustes que son del DISPOSITIVO y no del niño (design/accounts/ARCHITECTURE.md §6.3, D7): los decide la profe en ese
// ordenador (PIN de la Zona del profesor, cofres sin espera, dificultad bloqueada, operaciones y forma de responder,
// interruptores de eventos). No viajan con la cuenta: se quitan del guardado que se sube y se reponen al bajar. Puro.
const clone = (o) => JSON.parse(JSON.stringify(o));
const DEFAULT_SETTINGS = { teacherPin: '', mathDifficultyLocked: false, chestTimers: 'normal' };
const DEFAULT_MATH = { difficulty: 'normal', adaptive: true, answerMode: 'auto' };
const DEFAULT_EVENTS_TEACHER = { off: {}, challengesOff: false, forced: {} };
const ANSWER_MODES = ['auto', 'keypad', 'choices'];

/** Ajustes de matemáticas que sobreviven a «Empezar de cero» y a cambiar de cuenta (los que decide el profesor). */
export function keepTeacherMath(oldMath = {}, freshMath = {}, locked = false) {
  const out = { ...freshMath };
  if (oldMath?.operationOverrides && typeof oldMath.operationOverrides === 'object') out.operationOverrides = JSON.parse(JSON.stringify(oldMath.operationOverrides));
  // «Este ordenador (sin clase)» de 🧮 Operaciones (design/math_class): también es de la profe.
  if (oldMath?.deviceMath && typeof oldMath.deviceMath === 'object') out.deviceMath = JSON.parse(JSON.stringify(oldMath.deviceMath));
  if (locked && oldMath?.difficulty) out.difficulty = oldMath.difficulty;
  if (typeof oldMath?.adaptive === 'boolean') out.adaptive = oldMath.adaptive;
  // «Forma de responder» también se elige en la Zona del profesor: se conserva como el resto de su configuración.
  if (ANSWER_MODES.includes(oldMath?.answerMode)) out.answerMode = oldMath.answerMode;
  return out;
}

/** Copia de los ajustes del dispositivo que hay en `save` (null si no hay guardado). */
export function pickDeviceFields(save) {
  if (!save || typeof save !== 'object') return null;
  const st = save.settings || {}; const ms = save.math?.settings || {};
  const out = {
    settings: {
      teacherPin: typeof st.teacherPin === 'string' ? st.teacherPin : DEFAULT_SETTINGS.teacherPin,
      mathDifficultyLocked: !!st.mathDifficultyLocked,
      chestTimers: st.chestTimers === 'off' ? 'off' : 'normal',
    },
    math: {},
    eventsTeacher: save.events?.teacher && typeof save.events.teacher === 'object' ? clone(save.events.teacher) : null,
  };
  if (ms.operationOverrides && typeof ms.operationOverrides === 'object') out.math.operationOverrides = clone(ms.operationOverrides);
  if (ms.deviceMath && typeof ms.deviceMath === 'object') out.math.deviceMath = clone(ms.deviceMath);
  if (st.mathDifficultyLocked && ms.difficulty) out.math.difficulty = ms.difficulty;
  if (typeof ms.adaptive === 'boolean') out.math.adaptive = ms.adaptive;
  if (ANSWER_MODES.includes(ms.answerMode)) out.math.answerMode = ms.answerMode;
  return out;
}

/** Copia de `save` SIN los ajustes del dispositivo (a su valor por defecto): es lo que se sube a la nube. */
export function stripDeviceFields(save) {
  const out = clone(save);
  out.settings = { ...(out.settings || {}), ...DEFAULT_SETTINGS };
  if (out.math) {
    const ms = { ...(out.math.settings || {}) };
    const locked = !!save.settings?.mathDifficultyLocked;
    delete ms.operationOverrides;
    delete ms.deviceMath;
    if (locked) ms.difficulty = DEFAULT_MATH.difficulty;   // la dificultad elegida por el niño sí viaja; la bloqueada por la profe no
    ms.adaptive = DEFAULT_MATH.adaptive; ms.answerMode = DEFAULT_MATH.answerMode;
    out.math.settings = ms;
  }
  if (out.events && typeof out.events === 'object') out.events.teacher = clone(DEFAULT_EVENTS_TEACHER);
  return out;
}

/** Pone en `save` (mutándolo) los ajustes del dispositivo `fields` (de pickDeviceFields). Sin `fields` no cambia nada. */
export function applyDeviceFields(save, fields) {
  if (!save || !fields) return save;
  save.settings = { ...(save.settings || {}), ...fields.settings };
  if (save.math) {
    const ms = { ...(save.math.settings || {}) };
    delete ms.operationOverrides;
    delete ms.deviceMath;
    Object.assign(ms, clone(fields.math || {}));
    save.math.settings = ms;
  }
  if (fields.eventsTeacher && save.events && typeof save.events === 'object') save.events.teacher = clone(fields.eventsTeacher);
  return save;
}
