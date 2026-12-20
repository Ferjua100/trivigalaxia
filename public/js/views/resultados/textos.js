// TriviGalaxia — textos y pequeñas ayudas de la pantalla de resultados (nada de esto calcula premios).

import { fmtNumber } from '/js/core/dom.js';
import { bossName, shortPlanet } from '../partida/textos.js';

/** «3,2 s» */
export const fmtSeconds = (ms) => `${(Math.max(0, Number(ms) || 0) / 1000).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;

const MISSION_ICONS = [
  ['aciertos', 'check'], ['partidas', 'jugar'], ['puntos', 'estrella'], ['combo', 'fuego'], ['rapidas', 'rayo'], ['perfecta', 'corona'],
  ['planetas', 'planeta'], ['reto', 'calendario'], ['campana', 'bandera'], ['estrellas', 'estrella'], ['supervivencia', 'corazon'],
  ['contrarreloj', 'cronometro'], ['repaso', 'cerebro'], ['online', 'online'], ['dias', 'calendario'],
];
/** Icono del arte para una misión, por su id (`d-combo-5`, `w-online-3`...). El campo `icon` del servidor es un emoji: no se pinta. */
export function missionIcon(mission) {
  const id = String(mission?.id ?? '');
  for (const [key, icon] of MISSION_ICONS) if (id.includes(`-${key}`)) return icon;
  return 'misiones';
}

/**
 * Cómo se celebra una partida. Devuelve { kind, kicker, title, text, mood (de Lumi), bossMood, party (0-3: cuánta fiesta), noPrize }.
 * Nunca culpa al jugador: si ha ido flojo, anima.
 */
export function describe(s, pack) {
  const a = s.adventure;
  const noPrize = 'Esta vez no hay premios, pero lo que has aprendido se queda contigo.';
  const base = { bossMood: 'desafiante', noPrize };
  if (s.abandoned) {
    return { ...base, kind: 'abandoned', kicker: 'Partida sin terminar', title: '¡Otra vez será!', mood: 'sad-soft', party: 0,
      text: s.answered ? `Contestaste ${plural(s.answered, 'pregunta', 'preguntas')} y acertaste ${s.correct}. Las partidas sin terminar no dan premios.` : 'Saliste antes de empezar. ¡Cuando quieras, aquí estamos!',
      bossMood: 'desafiante' };
  }
  if (!s.counted) {
    return { ...base, kind: 'empty', kicker: 'Partida sin respuestas', title: '¡No ha dado tiempo!', mood: 'idle', party: 0,
      text: 'No llegaste a contestar ninguna pregunta. ¡La próxima seguro que sí!', noPrize: 'Sin respuestas no hay premios. ¡A por la siguiente!' };
  }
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
    return { ...base, kind: record ? 'record' : kind, kicker: 'Contrarreloj', title: s.correct >= 12 ? '¡Qué velocidad!' : '¡Se acabó el tiempo!', mood: record || s.correct >= 12 ? 'celebrate' : 'cheer', party: record ? 3 : s.correct >= 12 ? 2 : 1,
      text: `Has contestado ${plural(s.answered, 'pregunta', 'preguntas')} y has acertado ${s.correct}.${record && s.correct < 12 ? '' : recTxt}` };
  }
  if (s.mode === 'survival') {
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

function plural(n, one, many) { return `${fmtNumber(n)} ${n === 1 ? one : many}`; }

/** Desglose de lo que ha dado la partida, tal cual lo manda el servidor en `summary.earnings` (solo las líneas con algo). */
export function earningsLines(s) {
  const e = s.earnings ?? {};
  const coins = (n) => `+${fmtNumber(n)} ${n === 1 ? 'moneda' : 'monedas'}`;
  const out = [];
  if (e.answerCoins > 0) out.push({ label: 'Por tus aciertos', value: coins(e.answerCoins) });
  if (e.perfectCoins > 0) out.push({ label: 'Partida perfecta', value: coins(e.perfectCoins) });
  if (e.starCoins > 0) out.push({ label: 'Estrellas nuevas', value: coins(e.starCoins) });
  if (e.bossCoins > 0 || e.bossGems > 0) out.push({ label: 'Jefe vencido', value: [e.bossCoins > 0 ? coins(e.bossCoins) : null, e.bossGems > 0 ? `+${e.bossGems} ${e.bossGems === 1 ? 'gema' : 'gemas'}` : null].filter(Boolean).join(' y ') });
  if (e.dailyCoins > 0) out.push({ label: 'Reto diario', value: coins(e.dailyCoins) });
  if (e.answerXp > 0) out.push({ label: 'Experiencia por aciertos', value: `+${fmtNumber(e.answerXp)} XP` });
  if (e.completionXp > 0) out.push({ label: 'Por terminar la partida', value: `+${fmtNumber(e.completionXp)} XP` });
  return out;
}
