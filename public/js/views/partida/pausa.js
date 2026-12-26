// TriviGalaxia — menú de pausa de la partida.
//
// El servidor NO tiene pausa (docs/API.md §10.1): mientras hay una pregunta en juego su reloj corre siempre;
// solo descansa entre preguntas (fase «feedback») y antes de empezar (fase «ready»). El menú lo dice con claridad
// y enseña el tiempo que queda en vivo, así nadie puede «parar el reloj» para pensar con trampa.
//
//   calm: { text, go, leave }: los deberes nuevos, con sus frases (docs/DEBERES.md §15.4)
//   const pausa = openPause(ctx, { running: () => bool, remaining: () => ms, canFinish, timeattack, homework });
//   const eleccion = await pausa.closed;      // 'resume' | 'finish' | 'abandon' | undefined (cerrado = seguir)
//   pausa.close()                             // p. ej. si se agota el tiempo con el menú abierto

import { h } from '/js/core/dom.js';
import { Button, Switch, SettingRow, openModal } from '/js/ui/index.js';
import { guideEl } from '/js/art/index.js';
import { artIcon } from '/js/ui/glyphs.js';

export function openPause(ctx, { running, remaining, canFinish = false, timeattack = false, homework = false, calm = null }) {
  const s = ctx.settings;
  let changed = false;
  const save = () => { changed = true; };

  const clockIcon = h('span.partida-pause__icon', { aria: { hidden: 'true' } });
  const clockTitle = h('strong');
  const clockText = h('span');
  const clock = h('div.partida-pause__clock', { role: 'status', aria: { live: 'polite' } }, clockIcon, h('div', clockTitle, clockText));
  let lastState = null;
  function paint() {
    const on = !!running();
    const secs = Math.max(0, Math.ceil((remaining() ?? 0) / 1000));
    if (on !== lastState) {
      lastState = on;
      clock.classList.toggle('is-running', on);
      clockIcon.replaceChildren(artIcon(on ? 'cronometro' : homework ? 'mochila' : 'pausa'));
      clockTitle.textContent = calm ? 'Sin prisa' : homework ? 'Tus respuestas están guardadas' : on ? '¡Ojo! El reloj sigue corriendo' : 'El reloj está parado';
    }
    clockText.textContent = calm ? calm.text : homework ? 'Aquí no hay reloj. Descansa y sigue cuando quieras, hoy u otro día.' : on
      ? (timeattack ? `En Contrarreloj el tiempo no se detiene. Te quedan ${secs} s.` : `El tiempo de una pregunta no se puede parar. Te quedan ${secs} s para responder.`)
      : 'Entre pregunta y pregunta no corre el tiempo. Descansa lo que necesites.';
  }
  paint();
  const timer = setInterval(paint, 250);

  const rows = h('div.partida-pause__settings',
    SettingRow({ icon: 'sonido-on', label: 'Sonidos', control: Switch({ checked: !!s.get('sfxOn'), ariaLabel: 'Sonidos', onChange: (v) => { s.set('sfxOn', v); save(); } }) }),
    SettingRow({ icon: 'musica-on', label: 'Música', control: Switch({ checked: !!s.get('musicOn'), ariaLabel: 'Música', onChange: (v) => { s.set('musicOn', v); save(); } }) }),
    ctx.tts.supported && !calm ? SettingRow({ icon: 'altavoz-voz', label: 'Leer las preguntas en voz alta', control: Switch({ checked: !!s.get('voice'), ariaLabel: 'Leer las preguntas en voz alta', onChange: (v) => { s.set('voice', v); save(); } }) }) : null);

  let m;
  const actions = [
    Button({ label: calm?.go ?? 'Seguir jugando', icon: 'jugar', size: 'lg', block: true, attrs: { 'data-autofocus': '' }, onClick: () => m.close('resume') }),
    canFinish ? Button({ label: 'Terminar aquí', icon: 'bandera', variant: 'secondary', size: 'sm', title: 'Termina la partida y te llevas los premios de lo que has acertado', onClick: () => m.close('finish') }) : null,
    homework ? Button({ label: calm?.leave ?? 'Dejarlo para luego', icon: 'salir', variant: 'secondary', size: 'md', title: 'Sales y tus respuestas se quedan guardadas', onClick: () => m.close('abandon') }) : Button({ label: canFinish ? 'Abandonar' : 'Abandonar partida', icon: 'salir', variant: 'ghost', size: canFinish ? 'sm' : 'md', title: 'Sales de la partida sin premios', onClick: () => m.close('abandon') }),
  ].filter(Boolean);

  m = openModal({
    title: homework ? 'Deberes en pausa' : 'Partida en pausa',
    hero: guideEl({ size: 110, mood: 'think', animated: true }),
    size: 'sm',
    class: 'partida-pause',
    content: [clock, rows],
    actions,
    onClose: () => {
      clearInterval(timer);
      if (changed) ctx.session.saveSettings();
    },
  });
  return m;
}
