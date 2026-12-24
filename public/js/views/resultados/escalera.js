// TriviGalaxia — RESULTADOS · el bloque de la ESCALERA ESTELAR (docs/ESCALERA.md §4.8 y §4.12).
//
// Lo propio del modo en la pantalla de resultados, aparte del resto para no reorganizarla: hasta qué peldaño se llegó, con cuál se
// cobra y por qué (plantándose, cayendo a una estación, llegando a la cima o saliendo), el récord y la escalera en pequeño.
// Nada de esto calcula premios: sale de `summary.ladder`, `summary.records` y `rewards`.
//
//   import { LadderResult, describeLadder, ladderResultCss } from './resultados/escalera.js';
//   await ladderResultCss();                      // antes de pintar (solo si summary.ladder)
//   LadderResult(summary)                         // el bloque
//   describeLadder(summary)                       // { kind, kicker, title, text, mood, party, noPrize } para la cabecera

import { h, useCss, fmtNumber } from '/js/core/dom.js';
import { Chip, DifficultyChip } from '/js/ui/index.js';
import { coinEl } from '/js/art/index.js';
import { stationEl, summitEl, climberEl, lifelineIcon, recordMedalEl, LADDER_ART_CSS } from '/js/art/escalera.js';
import { LADDER, LADDER_LIFELINES, SOLO_MODES } from '/shared/constants.js';
import { LadderMini } from '../escalera/escalera.js';
import { coinsText, stepsText } from '../escalera/textos.js';

export const ladderResultCss = () => Promise.all([useCss('/css/views/escalera.css'), useCss(LADDER_ART_CSS)]);

const NAME = SOLO_MODES.ladder.name;

/** Cómo se celebra una Escalera según cómo terminó. Nunca culpa: caer también es haber subido. */
export function describeLadder(s) {
  const l = s.ladder ?? {};
  const step = l.step ?? s.correct ?? 0, final = l.finalStep ?? 0;
  const record = !!s.records?.newBestCorrect && step > 0;
  const recTxt = record ? ' ¡Es tu récord!' : '';
  if (l.outcome === 'top' || l.top) {
    return { kind: 'perfect', kicker: `${NAME} · ¡completa!`, title: '¡Has llegado a la cima!', mood: 'celebrate', party: 3,
      text: `Los ${LADDER.steps} peldaños, uno detrás de otro. ¡Eres una estrella!` };
  }
  if (l.outcome === 'walked') {
    return { kind: record ? 'record' : step >= 10 ? 'good' : 'ok', kicker: NAME, title: step >= 10 ? '¡Te has plantado en lo alto!' : '¡Te has plantado a tiempo!', mood: step >= 5 ? 'celebrate' : 'cheer', party: record ? 3 : step >= 10 ? 2 : 1,
      text: `Has subido ${stepsText(step)} y te llevas el premio del último. Saber parar también es de sabios.${recTxt}` };
  }
  if (l.outcome === 'left') {
    return { kind: record ? 'record' : 'ok', kicker: NAME, title: '¡Premio guardado!', mood: 'happy', party: record ? 2 : 1,
      text: l.expired ? `La partida llevaba un buen rato parada, así que se cerró sola. Te quedas con el premio del peldaño ${final}.${recTxt}`
        : `Saliste en el peldaño ${final}: es como plantarse. Te llevas su premio.${recTxt}` };
  }
  // caída
  if (final > 0) {
    return { kind: record ? 'record' : 'ok', kicker: NAME, title: '¡Qué subida!', mood: 'cheer', party: record ? 2 : 1,
      text: `Llegaste al peldaño ${step}. Con el fallo bajas a la estación del peldaño ${final} y te llevas su premio.${recTxt}` };
  }
  return { kind: 'weak', kicker: NAME, title: step > 0 ? '¡Buen intento!' : '¡A por la siguiente!', mood: 'cheer', party: 0,
    text: step > 0 ? `Llegaste al peldaño ${step}, pero aún no habías pasado ninguna estación. ¡La próxima, más alto!${recTxt}` : 'La primera era difícil. Mira el repaso de abajo y vuelve a subir.',
    noPrize: 'Esta vez no hay monedas: la primera estación está en el peldaño 5. Lo aprendido se queda contigo.' };
}

const OUTCOME = {
  top: () => 'Has llegado a lo más alto',
  walked: () => 'Te plantaste y te llevas el premio',
  left: (l) => (l.expired ? 'La partida se cerró sola y guardamos tu premio' : 'Saliste: es como plantarse'),
  fell: (l) => ((l.finalStep ?? 0) > 0 ? `Caíste a la estación del peldaño ${l.finalStep}` : 'Caíste antes de la primera estación'),
};

/** La medalla del récord (cambia de metal con las estaciones pasadas), como icono de un Chip. */
const medal = (step, animated = false) => { const el = recordMedalEl({ size: null, step, animated }); el.classList.add('icon-art'); return el; };

/** El bloque. `s` = summary (con summary.ladder). */
export function LadderResult(s) {
  const l = s.ladder ?? {};
  const step = l.step ?? 0, final = l.finalStep ?? 0;
  const top = l.outcome === 'top' || !!l.top;
  const art = top ? summitEl({ size: null, lit: true, animated: true }) : l.outcome === 'fell' ? stationEl({ size: null, lit: final > 0, animated: final > 0 }) : climberEl({ size: null, animated: true });
  const best = s.records?.bestCorrect ?? 0;
  const newBest = !!s.records?.newBestCorrect && step > 0;
  const used = l.lifelinesUsed ?? [];
  const headline = top ? '¡La cima! Peldaño 15 de 15' : step === final || l.outcome !== 'fell' ? `Peldaño ${final} de ${LADDER.steps}` : `Llegaste al peldaño ${step} de ${LADDER.steps}`;
  const facts = [
    Chip({ icon: coinEl({ size: null }), label: final > 0 ? `Premio del peldaño ${final}: ${coinsText(l.coins ?? 0)}` : 'Sin premio de monedas', variant: final > 0 ? 'accent' : null }),
    newBest ? Chip({ icon: medal(best, true), label: best >= LADDER.steps ? '¡Récord nuevo: la cima!' : `¡Récord nuevo: peldaño ${fmtNumber(best)}!`, variant: 'ok' })
      : best > 0 ? Chip({ icon: medal(best), label: best >= LADDER.steps ? 'Tu récord: la cima' : `Tu récord: peldaño ${fmtNumber(best)}` }) : null,
    h('span.chip.esc-result__aids', { role: 'img', aria: { label: used.length ? `Comodines gastados: ${used.map((id) => LADDER_LIFELINES[id]?.name ?? id).join(', ')}` : 'No gastaste ningún comodín' } },
      used.length ? [...used.map((id) => lifelineIcon(id, { size: null })), h('span', { aria: { hidden: 'true' } }, used.length === 1 ? '1 comodín' : `${used.length} comodines`)] : h('span', { aria: { hidden: 'true' } }, 'Sin comodines')),
    l.table ? DifficultyChip(l.table) : null,
  ].filter(Boolean);
  return h('section.esc-result', { dataset: { outcome: l.outcome ?? '' }, aria: { label: `Tu ${NAME}` } },
    h('div.esc-result__head',
      h('span.esc-result__art', { aria: { hidden: 'true' } }, art),
      h('div.esc-result__what', h('b', headline), h('span', (OUTCOME[l.outcome] ?? OUTCOME.walked)(l)))),
    LadderMini({ table: l.table, step, finalStep: final, outcome: l.outcome }),
    h('ul.esc-result__facts', facts.map((f) => h('li', f))));
}
