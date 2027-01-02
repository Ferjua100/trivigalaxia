// TriviGalaxia — piezas comunes de las pantallas donde se ELIGE Y PREPARA una partida
// (modos.js, preparar.js, aventura.js, planeta.js, repaso.js, reto-diario.js).
//
//   import { MODES, modeArt, recordLine, unlockInfo, DifficultyPicker, errorState, loadPacks } from '/js/views/modos/comun.js';
//
// Aquí no se calcula ningún premio: solo textos, arte y pequeñas ayudas de composición. Los datos mandan desde el servidor.

import { h, mount, fmtNumber, animate } from '/js/core/dom.js';
import { Button, Segmented, EmptyState, DifficultyIcon, Chip, artIcon, ProgressBar, Price } from '/js/ui/index.js';
import { icon, rocketEl, planetEl } from '/js/art/index.js';
import { control } from '/js/core/control.js';
import { session } from '/js/core/session.js';
import { ladderIcon, ladderCardEl, recordMedalEl } from '/js/art/escalera.js';
import { DIFFICULTIES, DIFFICULTY_IDS, MAX_DIFFICULTY, SOLO_MODES, ADAPTIVE, autoMaxDifficulty, gradeToDifficulty, POWERUPS, POWERUP_LIMITS } from '/shared/constants.js';
import * as SHARED from '/shared/constants.js';

// Lo de la Escalera estelar se pide a /shared/constants.js con `import * as`, no por su nombre: este archivo lo usan piezas que
// otras pantallas reparten con import() (mis-clases/…), y esas le llegan también a una pestaña abierta con la versión anterior,
// que tiene en memoria un /shared/constants.js sin la Escalera. Pedido por su nombre, allí no se abriría nada de lo que cuelga
// de este archivo (docs/CLIENT.md §4.10 quater). En esa pestaña la Escalera, sencillamente, no está en la lista de modos.
const { LADDER = { steps: 15 }, ladderCoins = () => 0, ladderDifficulties = () => [] } = SHARED;
import { RULES as LADDER_RULES, planText } from '/js/views/escalera/textos.js';

/** Palabra en singular o plural SIN el número delante (el `plural` de dom.js lo incluye). */
export const pl = (n, one, many) => (Math.abs(n) === 1 ? one : many);

/* ------------------------------------------------------------------ */
/* Modos individuales                                                   */
/* ------------------------------------------------------------------ */

/** Datos de presentación de cada modo (los números salen de shared/constants.js). */
export const MODES = {
  classic: {
    id: 'classic', name: SOLO_MODES.classic.name, tone: 'gold', icon: 'rayo',
    desc: `${SOLO_MODES.classic.questions} preguntas de tus planetas`,
    rules: [`${SOLO_MODES.classic.questions} preguntas de los planetas que elijas.`, 'Cuanto antes aciertes, más puntos. ¡Y las rachas dan extra!'],
  },
  timeattack: {
    id: 'timeattack', name: SOLO_MODES.timeattack.name, tone: 'blue', icon: 'cronometro',
    desc: `${SOLO_MODES.timeattack.seconds} segundos a toda velocidad`,
    rules: [`Tienes ${SOLO_MODES.timeattack.seconds} segundos para empezar y, como mucho, ${SOLO_MODES.timeattack.maxSeconds / 60} minutos. ¡Acierta todas las que puedas!`, 'Cada acierto te regala 2 segundos; cada fallo te quita 3. Aquí no hay que unir, ordenar, escribir ni tocar mapas.'],
  },
  survival: {
    id: 'survival', name: SOLO_MODES.survival.name, tone: 'pink', icon: 'corazon',
    desc: `${SOLO_MODES.survival.lives} vidas. ¿Hasta dónde llegas?`,
    rules: [`Tienes ${SOLO_MODES.survival.lives} vidas y las preguntas no se acaban.`, 'Cada 5 aciertos se pone un poco más difícil. ¿Hasta dónde llegas?'],
  },
  // Escalera estelar (docs/ESCALERA.md): sin reloj, marcar y confirmar, plantarse y tres comodines propios
  ...(SOLO_MODES.ladder ? {
    ladder: {
      id: 'ladder', name: SOLO_MODES.ladder.name, tone: 'green', icon: 'flecha-arriba',
      desc: `${LADDER.steps} peldaños. ¿Te plantas o sigues?`,
      rules: LADDER_RULES,
    },
  } : {}),
};
export const PREPARABLE_MODES = Object.keys(MODES);

/**
 * Arte de un modo para ModeCard / cabeceras (nodo SVG sin tamaño: lo dimensiona el CSS). `card`: la ilustración grande de la
 * tarjeta de «Jugar», si el modo tiene una propia (la Escalera estelar); sin él, su icono.
 */
export function modeArt(mode, { animated = false, card = false } = {}) {
  if (mode === 'classic') return rocketEl({ size: null, animated });
  if (mode === 'ladder') return card ? ladderCardEl({ size: null, animated }) : ladderIcon({ size: null });
  return icon(MODES[mode]?.icon ?? 'jugar', { size: null });
}

/**
 * Icono para la línea de récord de un modo: en la Escalera estelar, su medalla (cambia de metal con las estaciones pasadas);
 * en los demás, el trofeo de siempre (o la estrella si aún no hay récord). Devuelve un nodo o el nombre de un icono.
 */
export function recordIcon(mode, rec) {
  if (mode === 'ladder' && rec?.games && rec.bestCorrect > 0) { const el = recordMedalEl({ size: null, step: rec.bestCorrect }); el.classList.add('icon-art'); return el; }
  return rec?.games ? 'trofeo' : 'estrella';
}

/** Línea de récord de un modo a partir de `records.modes[modo]` (docs/API.md §10). `null` si aún no ha jugado. */
export function recordLine(mode, rec) {
  if (!rec || !rec.games) return null;
  if (mode === 'ladder') return rec.bestCorrect >= LADDER.steps ? 'Récord: ¡la cima!' : rec.bestCorrect > 0 ? `Récord: peldaño ${fmtNumber(rec.bestCorrect)}` : null;      // el récord es el peldaño más alto
  if (mode === 'timeattack' || mode === 'survival') return `Récord: ${fmtNumber(rec.bestCorrect)} ${pl(rec.bestCorrect, 'acierto', 'aciertos')}`;
  return `Récord: ${fmtNumber(rec.bestScore)} puntos`;
}

/* ------------------------------------------------------------------ */
/* Planetas                                                             */
/* ------------------------------------------------------------------ */

/** «Planeta Númerix» → «Númerix» (para etiquetas pequeñas del mapa). */
export const shortName = (name = '') => name.replace(/^Planeta\s+|^Planet\s+/i, '') || name;

/** Planeta de una lista de `GET /api/packs` por id. */
export const packById = (packs, id) => (packs ?? []).find((p) => p.id === id) ?? null;

/** Paquetes de profe (`teacherPacks` de la API) con la misma forma que un planeta, para mezclarlos en listas y partidas. */
export const asPacks = (teacherPacks) => (teacherPacks ?? []).map((p) => ({ ...p, id: p.packId ?? p.id, custom: true }));

/** «planetas» o, si entre los elegidos hay algún paquete de profe, «temas» (un paquete no es un planeta). */
export const topicWord = (ids) => ((ids ?? []).some((id) => String(id).startsWith('custom:')) ? pl(ids.length, 'tema', 'temas') : pl(ids?.length ?? 0, 'planeta', 'planetas'));

/** Arte de un planeta aunque falten sus datos (respaldo: icono «planeta»). */
export function planetArt(pack, opts = {}) {
  if (pack?.colors) return planetEl(pack, { size: null, animated: false, ...opts });
  return icon('planeta', { size: opts.size ?? null });
}

/**
 * Cómo se consigue un planeta que aún no es tuyo, listo para pintar.
 * @param pack  planeta de `GET /api/packs` (con `unlock` y `unlockProgress`)
 * @param achievements  (opcional) lista de `GET /api/achievements` para nombrar el logro
 * @returns {{ type, icon, short, long, hint, progress: {current,target,label}|null, action: {label, href, icon}|null, price: {kind, amount, short}|null }}
 */
export function unlockInfo(pack, achievements = null) {
  const u = pack?.unlock ?? { type: 'free' };
  const p = pack?.unlockProgress ?? {};
  const cur = p.current ?? 0;
  const tgt = p.target ?? u.value ?? u.price ?? 1;
  const tienda = { label: 'Ir a la tienda', href: '#/tienda', icon: 'tienda' };
  switch (u.type) {
    case 'coins': {
      const falta = Math.max(0, u.price - cur);
      return {
        type: u.type, icon: 'moneda', short: `${fmtNumber(u.price)} monedas`,
        long: `Se compra en la tienda por ${fmtNumber(u.price)} monedas.`,
        hint: falta ? `Te faltan ${fmtNumber(falta)} ${pl(falta, 'moneda', 'monedas')}. ¡Cada partida te da más!` : '¡Ya tienes monedas de sobra para comprarlo!',
        progress: { current: Math.min(cur, u.price), target: u.price, label: `${fmtNumber(Math.min(cur, u.price))} / ${fmtNumber(u.price)}` },
        price: { kind: 'coin', amount: u.price, short: falta > 0 }, action: tienda, color: 'coin',
      };
    }
    case 'gems': {
      const falta = Math.max(0, u.price - cur);
      return {
        type: u.type, icon: 'gema', short: `${fmtNumber(u.price)} gemas`,
        long: `Se compra en la tienda por ${fmtNumber(u.price)} gemas.`,
        hint: falta ? `Te faltan ${fmtNumber(falta)} ${pl(falta, 'gema', 'gemas')}. Las gemas salen al subir de nivel, en cofres y venciendo jefes.` : '¡Ya tienes gemas de sobra para comprarlo!',
        progress: { current: Math.min(cur, u.price), target: u.price, label: `${fmtNumber(Math.min(cur, u.price))} / ${fmtNumber(u.price)}` },
        price: { kind: 'gem', amount: u.price, short: falta > 0 }, action: tienda, color: 'info',
      };
    }
    case 'level':
      return {
        type: u.type, icon: 'rayo', short: `Nivel ${u.value}`,
        long: `Se abre solo cuando llegues al nivel ${u.value}.`,
        hint: `Vas por el nivel ${cur}. ¡Cada acierto te da experiencia!`,
        progress: { current: cur, target: tgt, label: `Nivel ${cur} / ${tgt}` }, price: null,
        action: { label: 'Jugar para subir de nivel', href: '#/jugar', icon: 'jugar' }, color: 'xp',
      };
    case 'stars':
      return {
        type: u.type, icon: 'estrella', short: `${fmtNumber(u.value)} estrellas`,
        long: `Se abre solo al reunir ${fmtNumber(u.value)} estrellas en la Campaña.`,
        hint: control.modeOn('adventure') ? `Llevas ${fmtNumber(cur)}. ¡Consigue más estrellas en tus planetas!` : `Llevas ${fmtNumber(cur)}. La Campaña está descansando: podrás seguir cuando tu profe la encienda.`,
        progress: { current: cur, target: tgt, label: `${fmtNumber(cur)} / ${fmtNumber(tgt)}` }, price: null,
        action: control.modeOn('adventure') ? { label: 'Ir a la Campaña', href: '#/aventura', icon: 'aventura' } : null, color: 'accent',
      };
    case 'streak': {
      const days = Math.max(cur, session.me?.streak?.current ?? 0);      // `cur` no pasa del objetivo
      return {
        type: u.type, icon: 'calendario', short: `Ven ${u.value} días`,
        long: `Se abre solo cuando hayas venido ${u.value} días.`,
        hint: `Has venido ${days} ${pl(days, 'día', 'días')}. ¡Cada día que entras cuenta!`,
        progress: { current: cur, target: tgt, label: `${cur} / ${tgt} días` }, price: null, action: null, color: 'warn',
      };
    }
    case 'achievement': {
      const a = (achievements ?? []).find((x) => x.id === u.value);
      const meta = a ? (a.tiers?.[0]?.target ?? a.target) : null;
      const prog = a && !a.tier ? { current: Math.min(a.progress ?? 0, meta), target: meta, label: `${fmtNumber(Math.min(a.progress ?? 0, meta))} / ${fmtNumber(meta)}` } : null;
      return {
        type: u.type, icon: 'logros', short: a ? `Logro «${a.name}»` : 'Un logro especial',
        long: a ? `Se abre solo al conseguir el logro «${a.name}».` : 'Se abre solo al conseguir un logro especial.',
        hint: a?.description ? `${a.description} ¡Tú puedes!` : 'Mira tus logros para saber cuál es.',
        progress: prog, price: null, action: { label: 'Ver mis logros', href: '#/logros', icon: 'logros' }, color: 'accent',
      };
    }
    case 'season':
      return {
        type: u.type, icon: 'calendario', short: 'De temporada', long: 'Este planeta se gana jugando en su temporada. No se compra.',
        hint: '', progress: null, price: null, action: null, color: 'accent',
      };
    default:
      return { type: 'free', icon: 'check', short: 'Gratis', long: 'Este planeta es tuyo desde el principio.', hint: '', progress: null, price: null, action: null, color: 'ok' };
  }
}

/* ------------------------------------------------------------------ */
/* Dificultad                                                           */
/* ------------------------------------------------------------------ */

const DIFF_PHRASE = {
  1: '¡Para empezar con buen pie! Preguntas sencillas y tiempo de sobra.',
  2: 'Un poco más de reto. ¡Hay que pensar un pelín más!',
  3: '¡Para valientes! Preguntas con miga y menos tiempo.',
  4: '¡Para retarse! Preguntas de pensar, con miga de verdad. ¿Te atreves?',
};

/** Normaliza un valor de dificultad venido del servidor o de un control (1-4 o 'auto'). */
export const normDifficulty = (v) => {
  const n = typeof v === 'string' && /^\d$/.test(v) ? Number(v) : v;
  return DIFFICULTY_IDS.includes(n) ? n : 'auto';
};

// La más alta a la que puede llegar la Automática: ni pasa de su tope por curso ni usa las que ha apagado el profe.
const autoTop = (grade) => control.effective(autoMaxDifficulty(grade));

/**
 * Explicación de una dificultad: { title, grades, text, time, mult }.
 * `mode` cambia la línea del tiempo (contrarreloj no tiene tiempo por pregunta). Es «o más» porque unir, ordenar, poner el reloj o pagar dan más. En la Escalera estelar (`ladder`) la dificultad
 * elegida vale para las 15 (solo la Automática sube cada 5 preguntas, y el texto lo cuenta), no hay reloj y, en vez de multiplicador, `top` = premio de la cima.
 */
export function difficultyInfo(value, { grade = 3, mode = 'classic' } = {}) {
  const v = normDifficulty(value);
  const d = DIFFICULTIES[v === 'auto' ? control.effective(gradeToDifficulty(grade)) : v];
  if (mode === 'ladder') {
    // el mismo plan que hará el servidor: 15 dificultades, cada una bajada a la encendida más alta que no la supere
    const start = v === 'auto' ? control.effective(gradeToDifficulty(grade)) : v;
    const plan = ladderDifficulties(v, grade, start).map((x) => control.effective(x));
    return {
      title: v === 'auto' ? 'Automática' : d.name, grades: v === 'auto' ? 'Sale de tu nivel' : v === 4 ? 'Más allá de 6.º' : `${d.grades} de primaria`,
      text: planText(plan), time: 'Sin reloj', mult: null, top: ladderCoins(plan[0], LADDER.steps), plan,
    };
  }
  const perQuestion = mode !== 'timeattack';
  if (v === 'auto') {
    // segundos por pregunta: el menor y el mayor de todas las que puede poner
    const seconds = control.difficulties().map((id) => DIFFICULTIES[id].seconds);
    const min = Math.min(...seconds), max = Math.max(...seconds);
    const still = control.difficulties().length === 1;       // solo queda Fácil: no hay a qué subir ni bajar
    return {
      title: 'Automática', grades: 'Se adapta a ti',
      text: still ? `Las preguntas serán de nivel ${d.name.toLowerCase()}.` : mode === 'survival'
        ? `Empieza en tu nivel (${d.name.toLowerCase()}) y va subiendo cada 5 aciertos.`
        : `Empieza en tu nivel (${d.name.toLowerCase()}) y se adapta: sube tras ${ADAPTIVE.upAfterCorrect} aciertos seguidos${autoTop(grade) === MAX_DIFFICULTY ? ' (¡hasta Experto!)' : ''} y baja tras ${ADAPTIVE.downAfterWrong} fallos.`,
      time: perQuestion ? `${min === max ? min : `De ${min} a ${max}`} segundos o más por pregunta` : `${SOLO_MODES.timeattack.seconds} segundos para empezar`,
      mult: null,
    };
  }
  return {
    title: d.name, grades: v === 4 ? 'Más allá de 6.º' : `${d.grades} de primaria`,
    text: DIFF_PHRASE[v],
    time: perQuestion ? `${d.seconds} segundos o más por pregunta` : `${SOLO_MODES.timeattack.seconds} segundos para empezar`,
    mult: d.mult,
  };
}

/**
 * Opciones para un `Segmented` de dificultad: solo las encendidas. `compact` quita la línea de cursos. En la Escalera estelar
 * (`mode: 'ladder'`) la Automática no se adapta durante la partida: sale del nivel del curso.
 */
export function difficultyOptions({ compact = false, mode = 'classic' } = {}) {
  return [
    { value: 1, label: 'Fácil', icon: DifficultyIcon(1), sub: compact ? undefined : '1.º-2.º' },
    { value: 2, label: 'Media', icon: DifficultyIcon(2), sub: compact ? undefined : '3.º-4.º' },
    { value: 3, label: 'Difícil', icon: DifficultyIcon(3), sub: compact ? undefined : '5.º-6.º' },
    { value: 4, label: 'Experto', icon: DifficultyIcon(4), sub: compact ? undefined : 'Reto' },
    // «Auto» (no «Automática»): con Experto son cinco opciones y en el panel lateral de «preparar» no cabe la palabra larga.
    { value: 'auto', label: 'Auto', icon: DifficultyIcon('auto'), sub: compact ? undefined : mode === 'ladder' ? 'Tu nivel' : 'Se adapta' },
  ].filter((option) => control.difficultyOn(option.value));
}

/**
 * Selector de dificultad con su explicación debajo (frase + segundos por pregunta + premios).
 * Una dificultad guardada que el profe ha apagado baja a la encendida que toque, como hace el servidor.
 * o: { value, grade, mode, onChange(v), compact, label }
 * Propiedad `value`; método `setValue(v)`.
 */
export function DifficultyPicker(o = {}) {
  let value = control.effective(normDifficulty(o.value));
  const seg = Segmented({
    label: o.label ?? 'Dificultad', value, fill: true, size: o.compact ? 'md' : 'lg', class: 'jgc-diff__seg',
    options: difficultyOptions({ compact: o.compact, mode: o.mode }),
    onChange: (v) => { value = v; paint(true); o.onChange?.(v); },
  });
  const text = h('p.jgc-diff__text');
  const chips = h('div.jgc-diff__chips');
  const info = h('div.jgc-diff__info', { role: 'status' }, text, chips);
  function paint(pop) {
    const d = difficultyInfo(value, { grade: o.grade, mode: o.mode });
    text.replaceChildren(h('b', `${d.title} · ${d.grades}. `), d.text);
    mount(chips,
      Chip({ icon: 'cronometro', label: d.time }),
      d.mult && d.mult > 1 ? Chip({ icon: 'estrella', label: `Puntos y premios ×${String(d.mult).replace('.', ',')}`, variant: 'accent' }) : null,
      d.top ? Chip({ icon: 'moneda', label: `Premio de la cima: ${fmtNumber(d.top)} monedas`, variant: 'accent' }) : null);
    if (pop) animate(info, [{ opacity: .4, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'out', fill: 'none' });
  }
  paint(false);
  const el = h('div', { class: ['jgc-diff', { 'jgc-diff--compact': o.compact }, o.class] }, seg, info);
  el.setValue = (v) => { value = control.effective(normDifficulty(v)); seg.setValue(value); paint(false); return el; };
  Object.defineProperty(el, 'value', { get: () => value });
  return el;
}

/* ------------------------------------------------------------------ */
/* Comodines                                                            */
/* ------------------------------------------------------------------ */

/** Tira compacta con los comodines del jugador (solo informativa). inventory = { id: cantidad }. */
export function PowerupStrip(inventory = {}, { allowed = true } = {}) {
  const items = Object.values(POWERUPS).map((p) => {
    const n = inventory?.[p.id] ?? 0;
    return h('li', { class: ['jgc-pu', { 'is-empty': !n }], title: `${p.name}: ${p.desc}` },
      h('span.jgc-pu__icon', { aria: { hidden: 'true' } }, icon(p.id, { size: null, mono: !n })),
      h('span.jgc-pu__n.t-num', { aria: { hidden: 'true' } }, `×${n}`),
      h('span.sr-only', `${p.name}: tienes ${n}. ${p.desc}`));
  });
  return h('div.jgc-pus',
    h('ul.jgc-pus__list', { aria: { label: 'Tus comodines' } }, items),
    h('p.jgc-pus__note', allowed ? `Puedes usar hasta ${POWERUP_LIMITS.perGame} por partida.` : 'En este modo no se usan comodines.'));
}

/* ------------------------------------------------------------------ */
/* Estados de carga y error                                             */
/* ------------------------------------------------------------------ */

/** Estado de error amable con «Reintentar». */
export function errorState(ctx, error, onRetry, o = {}) {
  const sinRed = error?.isNetwork;
  return EmptyState({
    kind: sinRed ? 'conexion' : 'error', size: o.size ?? 180, class: 'jgc-error',
    title: o.title ?? (sinRed ? 'No hay conexión con la galaxia' : 'Algo no ha salido bien'),
    text: o.text ?? (sinRed ? 'Comprueba tu conexión y vuelve a intentarlo.' : (error?.status >= 500 || error?.status == null ? 'No es culpa tuya. Vuelve a intentarlo en un momento.' : (ctx.api.messageOf?.(error) ?? 'Vuelve a intentarlo en un momento.'))),
    action: Button({ label: 'Reintentar', icon: 'recargar', onClick: onRetry, attrs: { 'data-autofocus': '' } }),
  });
}

/** Carga con cancelación: devuelve `null` si la vista se cerró (AbortError); relanza el resto. */
export async function safeGet(ctx, path, opts = {}) {
  try { return await ctx.api.get(path, { signal: ctx.signal, ...opts }); } catch (e) { if (e?.name === 'AbortError' || ctx.signal.aborted) return null; throw e; }
}

/** Igual que safeGet pero sin fallar nunca (dato opcional): `fallback` si no se pudo. */
export async function softGet(ctx, path, fallback = null, opts = {}) {
  try { return await ctx.api.get(path, { signal: ctx.signal, retries: 0, ...opts }); } catch { return fallback; }
}

/** `artIcon` + texto en una línea (para frases con icono). */
export const iconLine = (name, ...text) => h('span.jgc-iconline', artIcon(name), h('span', text));

/** 3723000 → «1 h 2 min» · 59000 → «59 s» · para cuentas atrás largas «06:02:11» usa fmtClock. */
export function fmtClock(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const hh = Math.floor(t / 3600), mm = Math.floor((t % 3600) / 60), ss = t % 60;
  const p = (n) => String(n).padStart(2, '0');
  return `${p(hh)}:${p(mm)}:${p(ss)}`;
}

/* ------------------------------------------------------------------ */
/* Cómo conseguir un planeta (bloque reutilizable)                      */
/* ------------------------------------------------------------------ */

/**
 * Bloque «cómo se consigue» de un planeta que no es tuyo: frase, precio o barra de progreso y un ánimo.
 * info = unlockInfo(pack, achievements).
 */
export function UnlockBlock(info, o = {}) {
  const prog = info.progress;
  return h('div', { class: ['jgc-unlock', o.class] },
    h('div.jgc-unlock__head',
      h('span.jgc-unlock__icon', { aria: { hidden: 'true' } }, icon(info.icon, { size: null })),
      h('p.jgc-unlock__long', info.long),
      info.price ? h('span.jgc-unlock__price', Price(info.price)) : null),
    prog ? h('div.jgc-unlock__bar', ProgressBar({ value: prog.target ? prog.current / prog.target : 0, color: info.color ?? 'accent', size: 'md', label: prog.label, shine: false, ariaLabel: `Progreso: ${prog.label}` })) : null,
    info.hint ? h('p.jgc-unlock__hint', info.hint) : null);
}
