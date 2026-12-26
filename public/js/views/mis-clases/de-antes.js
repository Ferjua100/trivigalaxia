// TriviGalaxia — MIS CLASES · la tarjeta de los deberes de antes (docs/CLASES.md §5): por hacer y hechos. Salen igual en la agenda (#/deberes) y en
// «Mis clases». Estilos, en css/views/mis-clases.css.
//
//   HomeworkCard(hw, { main, color, onPlay })     DoneRow(hw, { color, onPlay })

import { h, plural } from '/js/core/dom.js';
import { Button, Chip, DifficultyChip, ProgressBar } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { PlanetStack, dueInfo, halfDone, leftText, planetNames } from './alumno-comun.js';

/** Cómo han ido unos deberes hechos, siempre en positivo. */
function gradeInfo(pct) {
  if (pct >= 100) return { text: '¡Perfectos!', tone: 'top' };
  if (pct >= 80) return { text: '¡Genial!', tone: 'top' };
  if (pct >= 60) return { text: '¡Muy bien!', tone: 'good' };
  return { text: '¡Hechos!', tone: 'good' };
}

export function HomeworkCard(hw, { main = false, color = 'var(--accent)', onPlay }) {
  const due = dueInfo(hw), started = halfDone(hw);
  return h('article.mis-clases-card', { class: { 'is-main': main, 'is-late': due.tone === 'late' }, style: { '--clase': color }, aria: { label: `Deberes: ${hw.title}` }, dataset: { id: hw.id } },
    PlanetStack(hw.packs),
    h('div.mis-clases-card__text',
      h('p.mis-clases-card__due', { class: `is-${due.tone}` }, icon('calendario', { size: 20 }), h('span', due.text)),
      h('h3.mis-clases-card__title', hw.title),
      h('p.mis-clases-card__sub', h('span.mis-clases-dot', { aria: { hidden: 'true' } }), h('span', `${hw.groupName} · ${planetNames(hw.packs)}`)),
      h('div.mis-clases-card__chips',
        Chip({ icon: 'misiones', label: plural(hw.questionCount, 'pregunta', 'preguntas') }), DifficultyChip(hw.difficulty),
        hw.withSounds ? Chip({ icon: 'sonido-on', label: 'Con sonido' }) : null,
        hw.firstRewardPending ? Chip({ icon: 'coin', label: 'Con premio', variant: 'accent' }) : null),
      started ? h('div.mis-clases-card__progress',
        ProgressBar({ value: hw.answered / hw.total, color: 'ok', ariaLabel: `Llevas ${hw.answered} de ${hw.total}` }),
        h('span', h('b', leftText(hw)), ` · llevas ${hw.answered} de ${hw.total}`)) : null),
    h('div.mis-clases-card__go', Button({
      label: started ? 'Seguir' : 'Empezar', icon: 'jugar', size: 'lg', variant: started ? 'success' : 'primary', shine: main, block: true,
      ariaLabel: `${started ? 'Seguir con' : 'Empezar'} los deberes ${hw.title}`, attrs: { 'data-focus-key': `hw-${hw.id}`, ...(main ? { 'data-autofocus': '' } : {}) }, onClick: () => onPlay(hw),
    })));
}

export function DoneRow(hw, { color = 'var(--accent)', onPlay }) {
  const g = gradeInfo(hw.bestPct ?? 0), open = halfDone(hw);
  return h('li.mis-clases-done', { style: { '--clase': color }, dataset: { id: hw.id } },
    h('span', { class: ['mis-clases-done__mark', `is-${g.tone}`], aria: { hidden: 'true' } }, icon(g.tone === 'top' ? 'estrella' : 'check', { size: null })),
    h('div.mis-clases-done__text',
      h('h3', hw.title),
      h('p', h('b', g.text), ` ${plural(hw.bestCorrect ?? 0, 'acierto', 'aciertos')} de ${hw.questionCount}`, hw.attempts > 1 && !open ? ' en tu mejor intento' : ''),
      open ? h('p.mis-clases-done__open', `Los estás repitiendo. ${leftText(hw)}.`) : null),
    hw.canPlay ? Button({
      label: open ? 'Seguir' : 'Repetir', icon: open ? 'jugar' : 'recargar', size: 'sm', variant: open ? 'success' : 'secondary',
      ariaLabel: `${open ? 'Seguir con' : 'Repetir'} los deberes ${hw.title}`, attrs: { 'data-focus-key': `hw-${hw.id}` }, onClick: () => onPlay(hw),
    }) : null);
}
