// TriviGalaxia — textos y pequeñas ayudas de la pantalla de resultados (nada de esto calcula premios).

import { fmtNumber } from '/js/core/dom.js';
import { ECONOMY, SOLO_MODES } from '/shared/constants.js';
import { bossName, shortPlanet } from '../partida/textos.js';
import { describeLadder } from './escalera.js';

/** «3,2 s» */
export const fmtSeconds = (ms) => `${(Math.max(0, Number(ms) || 0) / 1000).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;

const MISSION_ICONS = [
  ['aciertos', 'check'], ['partidas', 'jugar'], ['puntos', 'estrella'], ['combo', 'fuego'], ['rapidas', 'rayo'], ['perfecta', 'corona'],
  ['planetas', 'planeta'], ['reto', 'calendario'], ['campana', 'bandera'], ['estrellas', 'estrella'], ['supervivencia', 'corazon'],
  ['contrarreloj', 'cronometro'], ['escalera', 'flecha-arriba'], ['repaso', 'cerebro'], ['online', 'online'], ['dias', 'calendario'],
];
/** Icono del arte para una misión, por su id (`d-combo-5`, `w-online-3`...). El campo `icon` del servidor es un emoji: no se pinta. */
export function missionIcon(mission) {
  const id = String(mission?.id ?? '');
  for (const [key, icon] of MISSION_ICONS) if (id.includes(`-${key}`)) return icon;
  return 'misiones';
}

/**
 * ¿Ha terminado porque se han contestado todas las preguntas? Solo pasa en las partidas sin fin jugadas nada más que con paquetes
 * de profe (no repiten). Lo dice el servidor; en un resultado guardado antes de que lo dijera se deduce: en Supervivencia quedan
 * vidas, y en Contrarreloj, tiempo (+2 s por acierto y -3 s por fallo; entonces aún no había tope).
 */
function allAnswered(s) {
  if (typeof s.outOfQuestions === 'boolean') return s.outOfQuestions;
  if (!s.packIds?.length || !s.packIds.every((id) => String(id).startsWith('custom:'))) return false;
  return s.mode === 'survival' ? s.lives > 0 : s.durationMs < (SOLO_MODES.timeattack.seconds + 2 * s.correct - 3 * s.wrong) * 1000 - 500;
}

/**
 * Cómo se celebra una partida. Devuelve { kind, kicker, title, text, mood (de Lumi), bossMood, party (0-3: cuánta fiesta), noPrize }.
 * Nunca culpa al jugador: si ha ido flojo, anima.
 */
export function describe(s, pack) {
  const a = s.adventure;
  const noPrize = 'Esta vez no hay premios, pero lo que has aprendido se queda contigo.';
  const base = { bossMood: 'desafiante', noPrize };
  if (s.homework) return { ...base, ...describeHomework(s.homework) };
  if (s.abandoned) {
    return { ...base, kind: 'abandoned', kicker: 'Partida sin terminar', title: '¡Otra vez será!', mood: 'sad-soft', party: 0,
      text: s.answered ? `Contestaste ${plural(s.answered, 'pregunta', 'preguntas')} y acertaste ${s.correct}. Las partidas sin terminar no dan premios.` : 'Saliste antes de empezar. ¡Cuando quieras, aquí estamos!',
      bossMood: 'desafiante' };
  }
  if (!s.counted) {
    return { ...base, kind: 'empty', kicker: 'Partida sin respuestas', title: '¡No ha dado tiempo!', mood: 'idle', party: 0,
      text: 'No llegaste a contestar ninguna pregunta. ¡La próxima seguro que sí!', noPrize: 'Sin respuestas no hay premios. ¡A por la siguiente!' };
  }
  if (s.mode === 'ladder' && s.ladder) return { ...base, ...describeLadder(s) };      // Escalera estelar: lo cuenta su bloque (resultados/escalera.js)
  const record = !!s.records?.newBestScore && s.score > 0;
  const recTxt = record ? ' ¡Y has batido tu récord!' : '';

  if (s.mode === 'adventure' && a) {
    const need = Math.max(0, 5 - s.correct);
    if (a.boss) {
      if (a.passed) return { ...base, kind: 'boss-win', kicker: a.firstClear ? '¡Planeta conquistado!' : '¡Jefe vencido otra vez!', title: `¡Has vencido al ${bossName(pack)}!`, mood: 'celebrate', bossMood: 'vencido', party: 3,
        text: `${s.correct} de ${s.total} aciertos y ${plural(s.lives ?? 0, 'vida', 'vidas')} de sobra. ${shortPlanet(pack)} ya tiene quien lo cuide.` };
      return { ...base, kind: 'boss-lose', kicker: 'El jefe ha resistido… por ahora', title: '¡Casi lo tienes!', mood: 'cheer', bossMood: s.correct >= (s.total ?? 12) / 2 ? 'danado' : 'desafiante', party: 0,
        text: s.correct > 0 ? `Le has dado ${plural(s.correct, 'golpe', 'golpes')}. Repasa los fallos y vuelve a por él: ¡cada vez estás más cerca!` : 'Este jefe es duro, pero tú aprendes rápido. ¡Vuelve a intentarlo!',
        noPrize: 'Las monedas de tus aciertos ya están en tu hucha.' };
    }
    if (!a.passed) return { ...base, kind: 'level-fail', kicker: `Nivel ${a.level} · ${pack.name}`, title: '¡Casi, casi!', mood: 'cheer', party: 0,
      text: need === 1 ? 'Te ha faltado un solo acierto para superar el nivel. ¡Lo tienes a punto!' : `Te han faltado ${need} aciertos para superar el nivel. ¡Otra vez y lo consigues!` };
    const stars = a.stars ?? s.stars ?? 0;
    const better = (a.newStars ?? 0) > 0 && !a.firstClear ? ' ¡Has mejorado tus estrellas!' : '';
    if (stars >= 3) return { ...base, kind: 'level-3', kicker: `Nivel ${a.level} · ${pack.name}`, title: '¡Nivel perfecto!', mood: 'celebrate', party: 3, text: `¡Tres estrellas! Has acertado ${s.correct} de ${s.total}.${better}` };
    if (stars === 2) return { ...base, kind: 'level-2', kicker: `Nivel ${a.level} · ${pack.name}`, title: '¡Nivel superado!', mood: 'celebrate', party: 2, text: `${s.correct} de ${s.total} aciertos. ¡Con uno más, tres estrellas!${better}` };
    return { ...base, kind: 'level-1', kicker: `Nivel ${a.level} · ${pack.name}`, title: '¡Nivel superado!', mood: 'cheer', party: 1, text: `${s.correct} de ${s.total} aciertos. Repítelo cuando quieras para ganar más estrellas.${better}` };
  }

  if (s.mode === 'daily') {
    const d = s.daily;
    const rank = d?.rank ? (d.players > 1 ? ` Vas en el puesto ${fmtNumber(d.rank)} de ${fmtNumber(d.players)}.` : ' ¡Eres el primero en jugarlo hoy!') : '';
    return { ...base, kind: s.perfect ? 'perfect' : 'daily', kicker: 'Reto diario', title: s.perfect ? '¡Reto perfecto!' : '¡Reto completado!', mood: 'celebrate', party: s.perfect ? 3 : 2,
      text: `${s.correct} de ${s.total} aciertos.${rank} Mañana hay uno nuevo.` };
  }
  if (s.mode === 'review') {
    const r = s.review ?? {};
    const cleared = r.cleared > 0 ? ` ${r.cleared === 1 ? 'Una pregunta ya está dominada' : `${r.cleared} preguntas ya están dominadas`}.` : '';
    const left = r.remaining > 0 ? ` Te ${r.remaining === 1 ? 'queda 1' : `quedan ${r.remaining}`} por repasar.` : ' ¡Tu Repaso está vacío!';
    return { ...base, kind: s.accuracy >= 70 ? 'good' : 'ok', kicker: 'Repaso', title: s.wrong === 0 ? '¡Repaso redondo!' : '¡Buen repaso!', mood: s.wrong === 0 ? 'celebrate' : 'cheer', party: s.wrong === 0 ? 2 : 1,
      text: `${s.correct} de ${s.answered} aciertos.${cleared}${left}` };
  }
  if (s.mode === 'timeattack') {
    const kind = s.correct >= 12 ? 'good' : 'ok';
    if (allAnswered(s)) return { ...base, kind: record ? 'record' : 'good', kicker: 'Contrarreloj', title: '¡Las has contestado todas!', mood: 'celebrate', party: record ? 3 : 2,
      text: `Has acertado ${s.correct} de ${s.answered} y aún te sobraba tiempo.${recTxt}` };
    return { ...base, kind: record ? 'record' : kind, kicker: 'Contrarreloj', title: s.correct >= 12 ? '¡Qué velocidad!' : '¡Se acabó el tiempo!', mood: record || s.correct >= 12 ? 'celebrate' : 'cheer', party: record ? 3 : s.correct >= 12 ? 2 : 1,
      text: `${s.maxTime ? `¡Has llegado al máximo: ${SOLO_MODES.timeattack.maxSeconds / 60} minutos! ` : ''}Has contestado ${plural(s.answered, 'pregunta', 'preguntas')} y has acertado ${s.correct}.${record && s.correct < 12 ? '' : recTxt}` };
  }
  if (s.mode === 'survival') {
    if (allAnswered(s)) return { ...base, kind: record ? 'record' : 'good', kicker: 'Supervivencia', title: '¡Las has contestado todas!', mood: 'celebrate', party: record ? 3 : 2,
      text: `Has acertado ${s.correct} de ${s.answered} y ${s.lives === 1 ? 'te queda una vida' : `te quedan ${s.lives} vidas`}.${recTxt}` };
    return { ...base, kind: record ? 'record' : (s.correct >= 10 ? 'good' : 'ok'), kicker: 'Supervivencia', title: s.correct >= 10 ? '¡Qué aguante!' : (s.correct >= 4 ? '¡Bien jugado!' : '¡Buen intento!'), mood: record || s.correct >= 10 ? 'celebrate' : 'cheer', party: record ? 3 : s.correct >= 10 ? 2 : 1,
      text: `Has aguantado ${plural(s.answered, 'pregunta', 'preguntas')} y has acertado ${s.correct}. ${s.lives > 0 ? 'Te has plantado con vidas de sobra.' : '¡A la próxima, más lejos!'}` };
  }
  // partida rápida (y prueba del día)
  if (s.perfect) return { ...base, kind: 'perfect', kicker: '¡Sin un solo fallo!', title: '¡Partida perfecta!', mood: 'celebrate', party: 3, text: `${s.correct} de ${s.total} aciertos. ¡Eres una estrella!${recTxt}` };
  if (s.accuracy >= 70) return { ...base, kind: record ? 'record' : 'good', kicker: '¡Buen trabajo!', title: '¡Muy bien jugado!', mood: 'celebrate', party: record ? 3 : 2, text: `${s.correct} de ${s.total ?? s.answered} aciertos.${recTxt || ' ¡Vas como un cohete!'}` };
  if (s.accuracy >= 40) return { ...base, kind: 'ok', kicker: 'Partida terminada', title: '¡Buen intento!', mood: 'cheer', party: 1, text: `${s.correct} de ${s.total ?? s.answered} aciertos. Mira el repaso de abajo y la próxima sale mejor.${recTxt}` };
  return { ...base, kind: 'weak', kicker: 'Partida terminada', title: '¡A seguir practicando!', mood: 'cheer', party: 0,
    text: s.correct > 0 ? `Has acertado ${s.correct}. Cada partida te hace un poco más sabio: echa un ojo al repaso de abajo.` : 'Estas preguntas eran difíciles. Echa un ojo al repaso de abajo: ¡la próxima te las sabes!' };
}

/** Deberes: se cuenta el intento entero. Dejarlos a medias es guardarlos, no perderlos. */
function describeHomework(hw) {
  const again = 'Repetir es para practicar: no da premios, pero cada vez te lo sabes mejor.';
  if (!hw.finished) {
    const left = hw.total - hw.answered;
    return { kind: 'paused', kicker: hw.title, title: '¡Guardado!', mood: 'happy', party: 0,
      text: `Te ${left === 1 ? 'falta 1 pregunta' : `faltan ${left} preguntas`}. Sigue cuando quieras, hoy u otro día.`,
      noPrize: hw.rewarded ? 'Con cada acierto ganas monedas, y al terminar te espera un premio.' : again };
  }
  const best = hw.attempt > 1 && hw.pct >= hw.bestPct ? ' ¡Es tu mejor nota!' : '';
  const out = { kicker: hw.title, noPrize: hw.rewarded ? 'Has terminado los deberes: ¡eso es lo que cuenta!' : again };
  if (hw.correct === hw.total) return { ...out, kind: 'perfect', title: '¡Deberes perfectos!', mood: 'celebrate', party: 3, text: '¡Todas bien! Da gusto trabajar así.' };
  if (hw.pct >= 70) return { ...out, kind: 'good', title: '¡Deberes terminados!', mood: 'celebrate', party: 2, text: `¡Muy buen trabajo!${best}` };
  if (hw.pct >= 40) return { ...out, kind: 'ok', title: '¡Deberes terminados!', mood: 'cheer', party: 1, text: `¡Bien hecho! Abajo tienes explicadas las que se te han resistido.${best}` };
  return { ...out, kind: 'ok', title: '¡Deberes terminados!', mood: 'cheer', party: 1, text: `Eran difíciles y has llegado hasta el final. Abajo tienes cada una explicada.${best}` };
}

function plural(n, one, many) { return `${fmtNumber(n)} ${n === 1 ? one : many}`; }

const num = (n) => Math.max(0, Number(n) || 0);
const coinsTxt = (n) => `+${fmtNumber(n)} ${n === 1 ? 'moneda' : 'monedas'}`;
const gemsTxt = (n) => `+${fmtNumber(n)} ${n === 1 ? 'gema' : 'gemas'}`;
const both = (c, g) => [c > 0 ? coinsTxt(c) : null, g > 0 ? gemsTxt(g) : null].filter(Boolean).join(' y ');

/** Lo que dan las subidas de nivel (no va sumado en `rewards`, docs/API.md §0.2): monedas, gemas y, con el Camino de
 *  niveles (docs/NIVELES.md), también comodines ({ id: n }) y cofres ([tipo]). */
export function levelUpTotals(rw = {}) {
  const out = { coins: 0, gems: 0, powerups: {}, chests: [] };
  for (const x of rw.levelUps ?? []) {
    out.coins += num(x.rewards?.coins); out.gems += num(x.rewards?.gems);
    for (const [id, n] of Object.entries(x.rewards?.powerups ?? {})) if (n > 0) out.powerups[id] = (out.powerups[id] ?? 0) + n;
    out.chests.push(...(x.rewards?.chests ?? []));
  }
  return out;
}

/**
 * Desglose de lo que ha dado la partida. Sale de `summary.earnings` (la partida) y de `rewards` (lo que se cobró de
 * verdad, con logros y subidas de nivel), de modo que las líneas cuadran con el total de «Has ganado»:
 *   · si el tope diario recortó las monedas (`rewards.coinsCapped`), las de aciertos, partida perfecta y premio de la escalera salen tachadas
 *     (`struck`) y una línea dice cuántas han cabido de verdad en la hucha;
 *   · logros nuevos y subidas de nivel tienen su propia línea.
 * opts.levelBase(nivel) → { coins, gems } que da ese nivel según la tabla del Camino (niveles/comun.js); sin ella se usa lo
 * mínimo de cada nivel (ECONOMY).
 * Devuelve [{ label, value, struck?, note? }].
 */
export function earningsLines(s, rw = {}, { levelBase } = {}) {
  const e = s.earnings ?? {};
  const out = [];
  const gameCoins = num(e.answerCoins) + num(e.perfectCoins) + num(e.homeworkCoins) + num(e.ladderCoins);      // ladderCoins: el premio del peldaño (Escalera estelar)
  const fixed = num(e.starCoins) + num(e.bossCoins) + num(e.dailyCoins);
  const ach = (rw.achievements ?? []).reduce((acc, a) => ({ coins: acc.coins + num(a.reward?.coins), gems: acc.gems + num(a.reward?.gems) }), { coins: 0, gems: 0 });
  // Un logro que salta dentro de una subida de nivel (p. ej. «Nuevo mundo» al abrirse un planeta) llega sumado en
  // `levelUps[].rewards` y no en `rewards.coins` (docs/API.md, logros): se separa para no contarlo dos veces.
  const lu = levelUpTotals(rw);
  const nLevels = rw.levelUps?.length ?? 0;
  // lo que da cada nivel lo dice la tabla del Camino (ya no son siempre 50 monedas y 1 gema)
  const table = (rw.levelUps ?? []).reduce((acc, x) => { const b = levelBase?.(x.level) ?? { coins: ECONOMY.levelUpCoins, gems: ECONOMY.levelUpGems }; return { coins: acc.coins + b.coins, gems: acc.gems + b.gems }; }, { coins: 0, gems: 0 });
  const luBase = { coins: Math.min(lu.coins, table.coins), gems: Math.min(lu.gems, table.gems) };
  const achInLevels = Math.min(ach.coins, lu.coins - luBase.coins);
  // lo que queda de `rewards.coins` tras quitar lo que no tiene tope: lo que de verdad entró por jugar (y, si sobra, otros premios)
  const rest = Number.isFinite(rw.coins) ? Math.max(0, rw.coins - fixed - (ach.coins - achInLevels)) : gameCoins;
  const capped = !!rw.coinsCapped && gameCoins > 0;
  const paid = capped ? Math.min(gameCoins, rest) : gameCoins;
  if (e.answerCoins > 0) out.push({ label: 'Por tus aciertos', value: coinsTxt(e.answerCoins), struck: capped });
  if (e.perfectCoins > 0) out.push({ label: 'Partida perfecta', value: coinsTxt(e.perfectCoins), struck: capped });
  if (e.homeworkCoins > 0) out.push({ label: 'Deberes terminados', value: coinsTxt(e.homeworkCoins), struck: capped });
  if (e.ladderCoins > 0) out.push({ label: 'Premio de la escalera', value: coinsTxt(e.ladderCoins), struck: capped });
  if (capped) out.push(paid > 0 ? { label: 'Han cabido en tu hucha de hoy', value: coinsTxt(paid), note: true } : { label: 'Tu hucha de hoy ya está llena', value: coinsTxt(0), note: true });
  if (e.starCoins > 0) out.push({ label: 'Estrellas nuevas', value: coinsTxt(e.starCoins) });
  if (e.bossCoins > 0 || e.bossGems > 0) out.push({ label: 'Jefe vencido', value: both(num(e.bossCoins), num(e.bossGems)) });
  if (e.dailyCoins > 0) out.push({ label: 'Reto diario', value: coinsTxt(e.dailyCoins) });
  if (ach.coins > 0 || ach.gems > 0) out.push({ label: (rw.achievements?.length ?? 0) === 1 ? 'Logro nuevo' : 'Logros nuevos', value: both(ach.coins, ach.gems) });
  if (luBase.coins > 0 || luBase.gems > 0) out.push({ label: nLevels === 1 ? 'Subida de nivel' : 'Subidas de nivel', value: both(luBase.coins, luBase.gems) });
  const other = rest - paid;
  if (other > 0) out.push({ label: 'Otros premios', value: coinsTxt(other) });
  if (e.answerXp > 0) out.push({ label: 'Experiencia por aciertos', value: `+${fmtNumber(e.answerXp)} XP` });
  if (e.completionXp > 0) out.push({ label: 'Por terminar la partida', value: `+${fmtNumber(e.completionXp)} XP` });
  return out;
}
