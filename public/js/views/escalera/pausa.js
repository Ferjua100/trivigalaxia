// TriviGalaxia — ESCALERA ESTELAR · menú de pausa.
//
// Aquí no hay reloj que vigilar: se puede descansar lo que haga falta. Salir es plantarse (docs/ESCALERA.md §4.9), así que el menú
// lo dice antes de que nadie pulse.
//
//   const pausa = openLadderPause(ctx, { ladder: game.ladder, canWalk });
//   const eleccion = await pausa.closed;      // 'resume' | 'walk' | 'leave' | undefined (cerrado = seguir)

import { h } from '/js/core/dom.js';
import { Button, Switch, SettingRow, openModal } from '/js/ui/index.js';
import { guideEl } from '/js/art/guias/index.js';
import { ladderIcon } from '/js/art/escalera.js';
import { takeHome } from './textos.js';

export function openLadderPause(ctx, { ladder, canWalk = false }) {
  const s = ctx.settings;
  let changed = false;
  const save = () => { changed = true; };
  const step = ladder?.step ?? 0;

  const calm = h('div.partida-pause__clock', { role: 'status' },
    h('span.partida-pause__icon', { aria: { hidden: 'true' } }, ladderIcon({ size: null })),
    h('div', h('strong', 'Aquí no hay reloj'),
      h('span', step > 0 ? `Vas por el peldaño ${step}. Descansa y piensa lo que necesites.` : 'Descansa y piensa lo que necesites.')));

  const rows = h('div.partida-pause__settings',
    SettingRow({ icon: 'sonido-on', label: 'Sonidos', control: Switch({ checked: !!s.get('sfxOn'), ariaLabel: 'Sonidos', onChange: (v) => { s.set('sfxOn', v); save(); } }) }),
    SettingRow({ icon: 'musica-on', label: 'Música', control: Switch({ checked: !!s.get('musicOn'), ariaLabel: 'Música', onChange: (v) => { s.set('musicOn', v); save(); } }) }),
    ctx.tts.supported ? SettingRow({ icon: 'altavoz-voz', label: 'Leer las preguntas en voz alta', control: Switch({ checked: !!s.get('voice'), ariaLabel: 'Leer las preguntas en voz alta', onChange: (v) => { s.set('voice', v); save(); } }) }) : null);

  let m;
  const actions = [
    Button({ label: 'Seguir jugando', icon: 'jugar', size: 'lg', block: true, attrs: { 'data-autofocus': '' }, onClick: () => m.close('resume') }),
    canWalk ? Button({ label: 'Me planto', icon: 'bandera', variant: 'secondary', size: 'sm', title: takeHome(ladder?.coins ?? 0, ladder?.coinsLeftToday), onClick: () => m.close('walk') }) : null,
    Button({ label: 'Salir', icon: 'salir', variant: 'ghost', size: canWalk ? 'sm' : 'md', title: step > 0 ? 'Salir es plantarse: te llevas lo que tienes ganado' : 'La partida se cierra sin premio', onClick: () => m.close('leave') }),
  ].filter(Boolean);

  m = openModal({
    title: 'Partida en pausa',
    hero: guideEl({ size: 110, mood: 'think', animated: true }),
    size: 'sm',
    class: 'partida-pause',
    content: [calm, rows],
    actions,
    onClose: () => { if (changed) ctx.session.saveSettings(); },
  });
  return m;
}
