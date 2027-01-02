// TriviGalaxia — LO QUE EL PROFE HA APAGADO, visto desde el cliente (docs/CONTROL.md §1 y §5).
//
// El servidor manda (403 `locked` con su motivo); esto solo sirve para no enseñar lo que no se puede usar.
// El estado llega en GET /api/me → control y al momento por WebSocket (`control_changed`, online/global.js), y vive en
// `store.meta.control` = { packsOff: [id], modesOff: [id], difficultiesOff: [d], soundsOff: bool, messagesOn: bool, plansOn: bool, globeOn: bool, reportsOff: bool, emotesOff: bool, clansOff: bool }.
//
//   import { control, onControl, offReason } from '/js/core/control.js';
//   control.modeOn('survival')      ¿se puede jugar? (classic, homework y class siempre)
//   control.packOn('mates')         ¿está encendido ese planeta?
//   control.difficultyOn(3)         ¿se puede elegir? ('auto' siempre)
//   control.soundsOn()              ¿pueden salir preguntas con sonido? (docs/SONIDO.md §3)
//   control.messagesOn()            ¿pueden escribirse mensajes con sus palabras? Nace apagado: solo vale un `true` (docs/CRUCIGRAMAS.md §12)
//   control.plansOn() · control.globeOn()   los deberes que salen solos y el globo de la clase. También nacen apagados (docs/DEBERES.md §11.1)
//   control.reportsOn()             ¿pueden avisar los alumnos de que una pregunta está mal? Sin `reportsOff`, encendido (docs/AVISOS.md)
//   control.emotesOn()              ¿hay emotes y frases en las partidas? Sin `emotesOff`, encendido (docs/EMOTES.md §7)
//   control.clansOn()               ¿puede haber clanes de clase? Sin `clansOff`, sí; cada clase tiene además el suyo apagado hasta que su profe lo prepara (docs/CLAN.md §2)
//   control.effective(4)            la encendida más alta que no la supere (como hace el servidor); 'auto' se queda igual
//   control.maxDifficulty()         la más alta encendida
//   onControl(ctx, () => repintar())   avisa cuando cambia DE VERDAD, agrupando varios clics seguidos; se quita sola con la vista
//   onPacksChanged(ctx, () => cargar())   un profe ha cambiado sus paquetes de la tienda: toca volver a pedirlos al servidor
//   offReason(error)                'mode_off' | 'pack_off' | 'difficulty_off' | 'sounds_off' | 'reports_off' | null

import { store } from './store.js';
import { DIFFICULTY_IDS } from '/shared/constants.js';

const NONE = Object.freeze({ packsOff: [], modesOff: [], difficultiesOff: [], soundsOff: false, messagesOn: false, plansOn: false, globeOn: false, reportsOff: false, emotesOff: false, clansOff: false });
const read = () => store.get('meta')?.control ?? NONE;
const has = (key, id) => (read()[key] ?? []).includes(id);
const signature = (c = read()) => JSON.stringify([c.packsOff, c.modesOff, c.difficultiesOff, !!c.soundsOff, c.messagesOn === true, c.plansOn === true, c.globeOn === true, c.reportsOff === true, c.emotesOff === true, c.clansOff === true]);

export const control = {
  modeOn: (mode) => !has('modesOff', mode),
  packOn: (id) => !has('packsOff', id),
  difficultyOn: (d) => !has('difficultiesOff', d),
  soundsOn: () => !read().soundsOff,
  messagesOn: () => read().messagesOn === true,
  plansOn: () => read().plansOn === true,
  globeOn: () => read().globeOn === true,
  reportsOn: () => read().reportsOff !== true,
  emotesOn: () => read().emotesOff !== true,
  clansOn: () => read().clansOff !== true,
  /** Dificultades que se pueden elegir (sin «Automática»). Fácil siempre está. */
  difficulties: () => DIFFICULTY_IDS.filter(control.difficultyOn),
  maxDifficulty: () => control.difficulties().at(-1),
  effective: (d) => (DIFFICULTY_IDS.includes(d) ? control.difficulties().filter((x) => x <= d).at(-1) : d),
  /** Cambia con cada cambio del panel: para saber si hay que repintar. */
  signature,
  /** Estado nuevo que llega del servidor. */
  set(next) {
    if (next && signature(next) !== signature()) store.patch('meta', { control: next });
  },
};

/** Avisa a una vista cuando el profe apaga o enciende algo. `fn` se llama una vez por tanda de cambios. */
export function onControl(ctx, fn, { delay = 200 } = {}) {
  let seen = signature();
  let timer = 0;
  const check = () => {
    timer = 0;
    if (ctx.signal.aborted || signature() === seen) return;
    seen = signature();
    fn();
  };
  const off = store.subscribe('meta', () => {
    if (signature() === seen || timer) return;
    if (delay) timer = setTimeout(check, delay); else check();
  });
  ctx.onCleanup(() => { off(); clearTimeout(timer); });
}

// Los paquetes de los profes NO están en `control` (son suyos y cambian solos): el mismo aviso `control_changed` dice que
// algo ha cambiado y quien los esté enseñando los vuelve a pedir.
const packWatchers = new Set();
export const packsChanged = () => { for (const fn of [...packWatchers]) fn(); };

/** Para vistas que enseñan paquetes de profe. Con un respiro al azar: el aviso les llega a todos los alumnos a la vez. */
export function onPacksChanged(ctx, fn) {
  let timer = 0;
  const watch = () => { timer ||= setTimeout(() => { timer = 0; if (!ctx.signal.aborted) fn(); }, 250 + Math.random() * 950); };
  packWatchers.add(watch);
  ctx.onCleanup(() => { packWatchers.delete(watch); clearTimeout(timer); });
}

const REASONS = ['mode_off', 'pack_off', 'difficulty_off', 'sounds_off', 'reports_off'];
/** ¿Es un «lo ha apagado tu profe»? (errores de la API y del WebSocket) */
export const offReason = (e) => (e?.code === 'locked' && REASONS.includes(e.details?.reason) ? e.details.reason : null);
