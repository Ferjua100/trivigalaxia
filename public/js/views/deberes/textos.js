// TriviGalaxia — LOS DEBERES · todas las frases que lee quien los hace, y cómo se ordenan (docs/DEBERES.md §15 y §16).
// Sin página ni servidor: lo prueba tests/unit/deberes-textos.test.js. Las formas (Card, Stop, Finish, Notice) son las de §7.3.
//
//   dueText(card, today)        «Para mañana» · minutesText(10)  «unos 10 minutos» · leftText(card)  «Te faltan 2 paradas»
//   agendaOf(cards, today)      los apartados de la agenda, con lo pasado siempre detrás
//   stripOf(cards, { … })       el recuadro de Inicio: qué dice, qué pone el botón y adónde lleva
//   finOf(finish, kind)         el final de una parada · chestOf(finish, card)  el del cofre
//
// Aquí nunca se dice cuánto cuesta nada ni quién más hace qué: solo lo que toca, lo que falta y lo que ya está.

import { ASSIGNMENTS, shownMinutes, whenOf } from '/shared/assignments.js';

const DAY = 86_400_000;
const utc = (day) => new Date(`${day}T00:00:00Z`);
const daysTo = (day, today) => Math.round((utc(day) - utc(today)) / DAY);
const WEEKDAY = new Intl.DateTimeFormat('es-ES', { weekday: 'long', timeZone: 'UTC' });
const LONG = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const SHORT = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const upFirst = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
export const faltan = (n, one, more) => (n === 1 ? `Te falta 1 ${one}` : `Te faltan ${n} ${more}`);

/* ───────── fechas y duración ───────── */

/** «lunes», y con el día y el mes si no es de los seis siguientes. */
const dayName = (day, today, long = LONG) => (daysTo(day, today) < 7 ? WEEKDAY.format(utc(day)) : long.format(utc(day)).replace(',', ''));
export const whenIs = (card, today) => card.when ?? whenOf(card.dueDay, today);
/** @param {{ short?: boolean }} o  short: «Para el 19 de enero», sin el día de la semana, donde hay poco sitio */
export function dueText(card, today, { short = false } = {}) {
  if (!card.dueDay) return '';
  const when = whenIs(card, today);
  if (when === 'past') return '¡Aún puedes hacerlos!';
  if (when === 'today') return 'Para hoy';
  if (when === 'tomorrow') return 'Para mañana';
  return `Para el ${dayName(card.dueDay, today, short ? SHORT : LONG)}`;
}
/** Dentro de una frase: «para mañana». */
const dueSmall = (card, today) => (whenIs(card, today) === 'past' ? '¡aún puedes hacerlo!' : dueText(card, today).replace(/^P/, 'p'));

export function minutesText(minutes) {
  const n = shownMinutes(minutes);
  if (!(n > 0)) return '';
  return n > 20 ? 'más de 20 minutos: puedes hacerlos en dos ratos' : n === 1 ? 'un minuto' : `unos ${n} minutos`;
}

/* ───────── paradas ───────── */

const UNITS = { questions: ['pregunta', 'preguntas'], mistakes: ['pregunta', 'preguntas'], calc: ['cuenta', 'cuentas'], crossword: ['palabra', 'palabras'] };
export const unitsText = (stop) => many(stop.total, ...UNITS[stop.kind]);
/** Lo que se lee debajo de la isla: cuántas son o cómo va. */
export function underText(stop, { now = false } = {}) {
  if (stop.status === 'done') return '¡Hecha!';
  if (stop.status === 'half') return 'A medias';
  if (now) return 'Te toca';
  return stop.kind === 'mistakes' ? 'Preguntas para afianzar' : unitsText(stop);
}
const left = (stop) => Math.max(0, stop.total - stop.answered);
/** Lo que se puede hacer: una parada cuyo contenido ya no existe no cuenta. */
export const realStops = (card) => card.stops.filter((stop) => !stop.gone);
const undone = (card) => realStops(card).filter((stop) => stop.status !== 'done');

/** Para el lector: «Parada 2 de 3, Crucigrama, 6 palabras, a medias». */
export function stopAria(stop, i, n, { now = false } = {}) {
  const state = stop.gone ? 'ya no está' : stop.status === 'done' ? `hecha${Number.isInteger(stop.right) ? `, ${stop.right} de ${stop.total} a la primera` : ''}`
    : stop.status === 'half' ? `a medias, ${faltan(left(stop), ...UNITS[stop.kind]).replace(/^T/, 't')}` : now ? 'te toca' : 'por hacer';
  return `Parada ${i + 1} de ${n}, ${stop.label}, ${unitsText(stop)}, ${state}`;
}

/** «Te faltan 4 preguntas» si solo queda una parada; con más, «Te faltan 2 paradas». */
export function leftText(card) {
  if (card.kind === 'classic') { const hw = card.homework; return faltan(Math.max(0, (hw?.total ?? hw?.questionCount ?? 0) - (hw?.answered ?? 0)), 'pregunta', 'preguntas'); }
  const rest = undone(card);
  if (rest.length !== 1) return faltan(rest.length, 'parada', 'paradas');
  return faltan(left(rest[0]), ...UNITS[rest[0].kind]);
}
/** Al seguir una parada: «¡Seguimos! Te faltan 4 preguntas.» */
export const resumeText = (playing) => `¡Seguimos! ${faltan(Math.max(0, playing.total - playing.answered), ...(UNITS[playing.kind] ?? UNITS.questions))}.`;
/** Encima de la pregunta: «Parada 1 de 3 · Matemáticas». */
export const headText = (playing) => ({ top: playing.review ? 'Deberes' : `Parada ${playing.pos} de ${playing.stops}`, name: playing.review ? 'Repaso' : playing.label });

/** La tarjeta de «prepárate»: al empezar y al volver. */
export const introOf = (playing) => (playing.review ? { title: 'Repaso', text: fixIntro(playing.review.total) }
  : { title: playing.label, text: playing.answered > 0 ? resumeText(playing) : `${many(playing.total, ...(UNITS[playing.kind] ?? UNITS.questions))}. Aquí no hay reloj: piensa con calma.` });

/* ───────── la agenda ───────── */

const RANK = { today: 0, tomorrow: 1, soon: 2, later: 3, past: 4 };
export const isDone = (card) => card.status === 'done';
/** Hecho, o cerrado por el profe: ya no se puede seguir. */
const over = (card) => isDone(card) || card.closed;
/**
 * Las que quedan por hacer, por orden: a medias para hoy o mañana, hoy, mañana y el resto; dentro, la fecha.
 */
export function pendingOf(cards, today) {
  const rank = (card) => { const r = RANK[whenIs(card, today)]; return card.status === 'half' && r < 2 ? -1 : r * 2 + (card.status === 'half' ? 0 : 1); };
  // de lo pasado, primero lo más reciente
  const date = (a, b) => (whenIs(a, today) === 'past' ? b.dueDay.localeCompare(a.dueDay) : a.dueDay.localeCompare(b.dueDay));
  return cards.filter((card) => !over(card)).sort((a, b) => rank(a) - rank(b) || date(a, b) || a.id - b.id);
}
const OLD_DAYS = 30;
export const PAST_SHOWN = 2;
/** Los apartados que tengan algo: [{ id, title, icon, cards }]. La primera tarjeta de todas es la grande. */
export function agendaOf(cards, today) {
  const weekday = utc(today).getUTCDay();                       // 0 = domingo
  const soon = [0, 5, 6].includes(weekday) ? 'Los próximos días' : 'Esta semana';
  const todo = pendingOf(cards, today), by = (when) => todo.filter((card) => whenIs(card, today) === when);
  const past = by('past'), old = past.filter((card) => daysTo(card.dueDay, today) < -OLD_DAYS);
  const done = cards.filter(over).sort((a, b) => (b.dueDay ?? '').localeCompare(a.dueDay ?? '') || b.id - a.id);
  return [
    { id: 'today', title: 'Para hoy', icon: 'estrella', cards: by('today') },
    { id: 'tomorrow', title: 'Para mañana', icon: 'calendario', cards: by('tomorrow') },
    { id: 'soon', title: soon, icon: 'calendario', cards: by('soon') },
    { id: 'later', title: 'Más adelante', icon: 'calendario', cards: by('later') },
    { id: 'past', title: 'Aún puedes hacerlos', icon: 'corazon', cards: past.filter((card) => !old.includes(card)) },
    { id: 'old', title: 'Más antiguos', icon: 'mochila', cards: old },
    { id: 'done', title: 'Ya hechos', icon: 'trofeo', cards: done },
  ].filter((section) => section.cards.length);
}

/** Dos con el mismo título ya vienen del servidor cada uno con su día: «Matemáticas (del 5 de febrero)». */
export const titleIn = (card) => card.title;

/** Lo que dice el guía en la agenda. */
export function guideAgenda(cards, today) {
  const todo = pendingOf(cards, today), [first] = todo;
  if (!first) return 'Cuando haya deberes nuevos, saldrán aquí.';
  const title = titleIn(first, cards), when = whenIs(first, today);
  if (first.status === 'half') return `¡Ya casi! ${leftText(first)} de «${title}».`;
  if (when === 'today') return `Hoy toca «${title}». Aquí no hay reloj: ¡piensa con calma!`;
  if (when === 'past') return 'No pasa nada. Si haces una parada, ya has empezado.';
  return 'Vas con tiempo. ¿Hacemos una parada hoy?';
}

export const EMPTY = Object.freeze({ title: 'No te queda nada por hacer', text: 'Cuando haya deberes nuevos, saldrán aquí.', button: '¡A jugar!' });
export const SEES = 'Tu profe ve qué paradas haces, qué día y qué preguntas se te resisten. Nadie más de la clase lo ve.';
export const COMPANION = '¿Le ayudas en casa? Puedes leerle las preguntas y animar, pero deja que conteste. Si se equivoca no pasa nada: así su profe sabe qué explicar otra vez. Se puede parar cuando haga falta.';
export const GONE = 'Estos deberes ya no están. Lo que has ganado es tuyo.';
export const FAILED = Object.freeze({ title: 'No hemos podido cargar tus deberes.', button: 'Probar otra vez' });
export const notYou = (name) => `¿No eres ${name}?`;

/* ───────── el globo ───────── */

const GLOBE = ['Un globo nuevo espera.', '¡Empieza a hincharse!', 'Ya va por la mitad.', '¡Ya casi vuela!', '¡Ha volado entre todos!'];
export const globeName = (globe) => `El globo de ${globe.groupName}`;
export const globeText = (globe) => GLOBE[globe.stage] ?? GLOBE[0];
export const GLOBE_NIGHT = 'El globo cambia cada noche.';
export const flownText = (n) => (n > 1 ? `Ya han volado ${n} globos` : n === 1 ? 'Ya ha volado 1 globo' : '');

/* ───────── el recuadro (§15.1) ───────── */

/** ¿Hace más de 30 minutos de la última respuesta? Entonces «Seguir» va al camino: en casa la tableta es de varios. */
export const isCold = (card, now) => !card.lastAt || now - Date.parse(card.lastAt) > ASSIGNMENTS.resumeAskMs;

/**
 * @param {object[]} cards @param {{ name: string, today: string, now: number }} o  now: la hora del servidor, en milisegundos
 * @returns {{ kind: string, title: string, sub: string, button: string|null, to: 'path'|'play'|'agenda'|'message', card: object|null }}
 */
export function stripOf(cards, { name, today, now }) {
  const todo = pendingOf(cards, today), [first] = todo, fresh = todo.filter((card) => whenIs(card, today) !== 'past');
  const urgent = first && ['today', 'tomorrow'].includes(whenIs(first, today));
  const letter = cards.find((card) => card.message?.isNew);
  const half = () => ({ kind: 'half', title: `${name}, sigue con «${titleIn(first, cards)}»`, sub: leftText(first), button: 'Seguir', to: first.kind === 'path' && isCold(first, now) ? 'path' : 'play', card: first });
  const agenda = (o) => ({ button: 'Ver', to: 'agenda', card: null, ...o });
  const work = () => {
    if (first.status === 'half' && (urgent || fresh.length < 2)) return half();
    if (!fresh.length) return agenda({ kind: 'past', title: '¿Te animas con uno?', sub: `${titleIn(first, cards)} · ¡aún puedes hacerlo!` });
    if (fresh.length === 1) return { kind: 'one', title: `Deberes: ${titleIn(first, cards)}`, sub: [dueText(first, today), minutesText(first.minutes)].filter(Boolean).join(' · '), button: 'Empezar', to: first.kind === 'path' ? 'path' : 'play', card: first };
    if (fresh.length < 4) return agenda({ kind: 'some', title: `Tienes ${fresh.length} deberes`, sub: `El primero, ${dueSmall(first, today)}` });
    return agenda({ kind: 'many', title: 'Tienes varios deberes', sub: `Empieza por uno: ${minutesText(first.minutes)}` });
  };
  if (urgent) return work();
  if (letter) return { kind: 'message', title: 'Tu profe te ha escrito', sub: `Sobre «${letter.title}»`, button: 'Leer', to: 'message', card: letter };
  return first ? work() : agenda({ kind: 'none', title: 'Deberes al día', sub: 'No te queda nada por hacer', button: null });
}

/* ───────── el camino (§15.3) ───────── */

export const EACH = 'Aquí cada cual va a lo suyo.';
export const FIRST_TIME = Object.freeze({ guide: 'Cada isla es una parada. ¡Toca el botón grande!', text: 'Hazlas en el orden que quieras. Todo se guarda.' });
const LONG_GONE_DAYS = 14;
/** ¿Lleva 14 días o más sin hacer deberes? Solo si alguna vez los hizo. */
export function longGone(cards, now) {
  const last = Math.max(0, ...cards.map((card) => Date.parse(card.lastAt ?? '') || 0));
  return last > 0 && now - last >= LONG_GONE_DAYS * DAY;
}
/** La más corta de las que quedan. */
const WEIGHT = { questions: 36, mistakes: 36, calc: 11, crossword: 33 };
export const shortestStop = (card) => undone(card).reduce((best, stop) => (!best || left(stop) * WEIGHT[stop.kind] < left(best) * WEIGHT[best.kind] ? stop : best), null);
/** La que toca: la que dice el servidor (`next`) y, si no vale, la que está a medias o la primera sin hacer. */
export const nextStop = (card) => { const rest = undone(card); return rest.find((stop) => stop.id === card.next) ?? rest.find((stop) => stop.status === 'half') ?? rest[0] ?? null; };

/** Lo que dice el guía en el camino, o null. */
export function guidePath(card, { today, first = false, back = false }) {
  if (card.closed && !isDone(card)) return 'Tu profe ya ha cerrado estos deberes. Lo que hiciste está guardado.';
  if (card.again && card.status === 'todo') return 'Tu profe te los ha vuelto a poner.';
  if (card.extended && !isDone(card) && whenIs(card, today) !== 'past') return `Tu profe te ha dado hasta el ${dayName(card.dueDay, today)}.`;
  if (back && card.status === 'todo') return '¡Qué bien verte! Empezamos por una cortita.';
  if (first && !isDone(card)) return FIRST_TIME.guide;
  return null;
}
/** Lo que pone el botón grande del camino. */
export function pathButton(card, { stop, chest = false } = {}) {
  if (chest) return 'Abrir el cofre';
  if (!stop) return isDone(card) && card.canFix > 0 ? resistText(card.canFix) : 'Volver a mis deberes';
  if (stop.status === 'half') return 'Seguir';
  return realStops(card).some((s) => s.status === 'done') ? 'Siguiente parada' : '¡Vamos!';
}
export const CHEST_ARIA = Object.freeze({ locked: 'Cofre. Se abre al terminar las paradas', look: 'Cofre. Te está esperando', given: 'Cofre. Abierto' });

/* ───────── dentro de una parada (§15.4) ───────── */

export const HALFWAY = 'Vas por la mitad. Puedes parar aquí si quieres: está guardado.';
/** A mitad de una de 10 o más, una vez. */
export const isHalfway = (playing) => !playing.review && playing.total >= 10 && playing.answered === Math.ceil(playing.total / 2);
export const PAUSE = Object.freeze({ title: 'Deberes en pausa', text: 'Tus respuestas están guardadas. Sigue cuando quieras, hoy u otro día.', go: 'Seguir', leave: 'Dejarlo para luego' });
export const SAVED = '¡Guardado! Te esperan en «Deberes».';
export const ELSEWHERE = Object.freeze({ text: 'Has seguido estos deberes en otra pantalla. Aquí ya no hace falta.', button: 'Ver mis deberes' });
export const OFFLINE = Object.freeze({ text: 'No hay conexión. Lo que has contestado está guardado; en cuanto vuelva, seguimos.', button: 'Probar otra vez' });

/* ───────── fin de parada (§15.5) ───────── */

export const firstTry = (right, total) => `${right} de ${total} a la primera`;
/** Un elogio que no toca se nota. Por debajo de la mitad, se dice lo que es verdad: que ha llegado hasta el final. */
const WELL = 0.5, SHOWN = 0.4;
export const TO_THE_END = 'Has llegado hasta el final. Eso cuenta.';
/** «8 de 10 a la primera» o, si han salido muy pocas, «Has hecho las 10», sin cuenta ni luces vacías. */
export const showsCount = (right, total) => !total || right / total >= SHOWN;
export const didText = (total) => (total === 1 ? 'La has hecho' : `Has hecho las ${total}`);
/** @param {object} finish @param {{ kind?: string, words?: string[] }} o  words: las del crucigrama que se resistieron */
export function finOf(finish, { kind, words = [] } = {}) {
  const share = finish.total ? finish.right / finish.total : 1;
  if (kind === 'crossword') {
    const [word] = words;
    return { title: '¡Crucigrama completo!', guide: words.length > 1 ? `${upFirst(word.toLowerCase())} y otras se te resistieron. ¡Ya las sabes!` : word ? `${upFirst(word.toLowerCase())} se te resistió. ¡Ya la sabes!` : share < 1 ? '¡Al final las has sacado todas tú!' : '¡Todas! Da gusto verte.', mood: 'celebrate' };
  }
  if (share >= 1) return { title: '¡Parada perfecta!', guide: '¡Todas! Da gusto verte.', mood: 'celebrate' };
  if (share >= 0.7) return { title: '¡Parada hecha!', guide: '¡Muy bien!', mood: 'cheer' };
  if (share >= WELL) return { title: '¡Parada hecha!', guide: '¡Bien hecho! Las que se te resistieron están explicadas.', mood: 'happy' };
  return { title: '¡Parada hecha!', guide: TO_THE_END, mood: 'happy' };
}
export const secretText = (word) => ['¡Has descubierto la palabra secreta: ', word, '!'];
export const remainText = (n) => (n > 1 ? `Quedan ${n} paradas.` : n === 1 ? 'Queda una parada.' : '¡Solo falta el cofre!');

/* ───────── el cofre (§15.6) ───────── */

const WORDS = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco'];
export const resistText = (n) => `Repasar ${n} que se ${n === 1 ? 'me resistió' : 'me resistieron'}`;
export const LOOK_BUTTON = 'Vale, a mirarlas';
export const lookText = (n) => `¡Uy, qué deprisa! Mira ${n === 1 ? 'esta' : `estas ${WORDS[n] ?? n}`} con calma y el cofre es tuyo.`;
export const LOOK_DONE = '¡Ahora sí! Aquí está tu cofre.';
/** Sumadas todas las paradas terminadas: { right, total }. */
export const sumOf = (card) => realStops(card).reduce((sum, stop) => (Number.isInteger(stop.right) ? { right: sum.right + stop.right, total: sum.total + stop.total } : sum), { right: 0, total: 0 });
/** @param {'wood'|'coins'|'look'|'none'|null} chest @param {object} card */
export function chestOf(chest, card, { today, bonus = ASSIGNMENTS.bonusCoins } = {}) {
  const { right, total } = sumOf(card), all = total > 0 && right === total;
  const guide = chest === 'look' ? lookText(Math.min(ASSIGNMENTS.lookCount, card.canFix || ASSIGNMENTS.lookCount))
    : chest === 'coins' ? `¡Otra vez! Hoy ya abriste tu cofre: aquí van ${bonus} monedas.`
      : chest === 'none' ? '¡Otra vez! Hoy ya tienes todos los premios de deberes.'
        : whenIs(card, today) === 'past' ? '¡Los has hecho! Eso es lo que cuenta.' : all ? '¡Todas! Da gusto verte.' : right / (total || 1) >= 0.7 ? '¡Muy bien!' : right / (total || 1) >= WELL ? '¡Bien hecho!' : TO_THE_END;
  return { title: all ? '¡Deberes perfectos!' : '¡Deberes terminados!', first: !total ? '' : showsCount(right, total) ? `A la primera: ${right} de ${total}` : didText(total), guide };
}
export const fixedText = (n) => `Arregladas: ${n}`;
export const PRACTICE = Object.freeze({ button: 'Practicar otra vez', text: 'Practicar no da premios, pero cada vez te sale mejor.' });
export const OTHER_PERSON = 'Dejar la tableta a otra persona';

/* ───────── lo que además se gana ───────── */

const ITEMS = { avatar: 'Un avatar', frame: 'Un marco', theme: 'Un tema', title: 'Un título' };
/** Junta lo ganado en varias paradas, para enseñarlo una sola vez al final. Las monedas de subir en el Camino también cuentan. */
export function joinExtra(before, rewards, { chest = ASSIGNMENTS.chest } = {}) {
  const out = structuredClone(before ?? { level: 0, coins: 0, gems: 0, items: [], achievements: [], packs: [], missions: [], chests: [], powerups: {}, helps: {}, guides: [] });
  const add = (r, inside) => {
    if (!r) return;
    if (inside) out.coins += r.coins ?? 0;                          // las de la parada ya se ven en su final
    out.gems += r.gems ?? 0;
    out.items.push(...(r.items ?? []).filter((it) => !it.duplicate)); out.packs.push(...(r.packs ?? [])); out.achievements.push(...(r.achievements ?? [])); out.missions.push(...(r.missions ?? [])); out.guides.push(...(r.guides ?? []));
    out.chests.push(...(r.chests ?? (r.chest ? [r.chest] : [])).filter((type) => inside || type !== chest));
    for (const key of ['powerups', 'helps']) for (const [id, n] of Object.entries(r[key] ?? {})) if (n > 0) out[key][id] = (out[key][id] ?? 0) + n;
    for (const up of r.levelUps ?? []) { out.level = Math.max(out.level, up.level); add(up.rewards, true); }
  };
  add(rewards, false);
  out.packs = [...new Set(out.packs)]; out.guides = [...new Set(out.guides)];
  return out;
}
/** ¿Hay algo que contar? (los guías nuevos tienen su propia fiesta) */
export const hasExtra = (x) => Boolean(x && (x.level || x.coins || x.gems || x.items.length || x.achievements.length || x.packs.length || x.missions.length || x.chests.length || Object.keys(x.powerups).length || Object.keys(x.helps).length));
/** En una línea cada cosa: «En el Camino ya vas por el 3», «Un título: Explorador». @param {(it) => string} nameOf @param {(id) => string} packName */
export function extraLines(x, { nameOf = () => '', packName = () => '' } = {}) {
  const named = (text, name) => (name ? `${text}: ${name}` : text);
  return [
    x.level ? { icon: 'corona', text: `En el Camino ya vas por el ${x.level}` } : null,
    ...x.items.map((it) => ({ icon: it.kind === 'title' ? 'corona' : 'mochila', text: named(ITEMS[it.kind] ?? 'Algo nuevo', nameOf(it)) })),
    ...x.packs.map((id) => ({ icon: 'planeta', text: named('Un planeta', packName(id)) })),
    !x.achievements.length ? null : { icon: 'logros', text: x.achievements.length < 3 ? `${x.achievements.length === 1 ? 'Un logro' : 'Dos logros'}: ${x.achievements.map((one) => one.name).join(' y ')}` : `${x.achievements.length} logros` },
    !x.missions.length ? null : { icon: 'misiones', text: x.missions.length === 1 ? 'Una misión completada' : `${x.missions.length} misiones completadas` },
  ].filter(Boolean);
}

/* ───────── repasar (§15.7) ───────── */

export const fixIntro = (n) => (n === 1 ? 'Vamos a por la que se te resistió.' : `Vamos a por las que se te resistieron. Son ${n}.`);
/** Lo que se dice encima de la que toca ahora. */
export const fixSays = (playing) => (!playing.review.same ? 'Una parecida. ¡Sin prisa!' : playing.kind === 'crossword' ? 'Esta palabra se te resistió. Te doy otra pista.' : '¡Esta otra vez! Ahora ya sabes el truco.');
export const FIX_RIGHT = '¡Arreglada!';
export const FIX_WRONG = 'Todavía se resiste. Mira por qué:';
export function fixEnd(fixed, total, { review = true } = {}) {
  if (fixed >= total) return total === 1 ? '¡1 arreglada!' : `¡${fixed} de ${total} arregladas!`;
  if (!fixed) return 'Son difíciles de verdad. Pregúntaselas a tu profe: seguro que le gusta.';
  const one = total - fixed === 1;
  const rest = review ? (one ? 'La otra te espera en Repaso, sin prisa.' : 'Las otras te esperan en Repaso, sin prisa.') : `Pídele a tu profe que te ${one ? 'la' : 'las'} explique.`;
  return `¡${many(fixed, 'arreglada', 'arregladas')}! ${rest}`;
}

/* ───────── avisos (§16) ───────── */

/** @returns {{ text: string, go: string|null, later: boolean }} */
export function noticeText(notice, today) {
  if (notice.kind === 'globe') return { text: notice.coins ? `¡${globeName({ groupName: notice.title })} ha volado! ${notice.coins} monedas para cada persona de la clase.` : `¡${globeName({ groupName: notice.title })} ha volado otra vez!`, go: null, later: false };
  if (notice.kind === 'tomorrow') return { text: `Mañana es el día de «${notice.title}».${notice.minutes ? ` ${notice.minutes === 1 ? 'Es' : 'Son'} ${minutesText(notice.minutes)}.` : ''}`, go: 'Empezar', later: true };
  if (notice.count > 1) return { text: `Tienes ${notice.count} deberes nuevos.`, go: 'Verlos', later: false };
  const due = notice.dueDay ? dueText({ dueDay: notice.dueDay }, today) : '';
  return { text: `Tienes deberes nuevos: «${notice.title}».${due && !due.startsWith('¡') ? ` ${due}.` : ''}`, go: 'Verlos', later: false };
}
