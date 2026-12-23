// TriviGalaxia — oír el sonido de una pregunta fuera de la partida (docs/SONIDO.md): listas, informes, biblioteca y editor.
//
//   import { ListenButton, SoundLine } from '/js/ui/index.js';
//   ListenButton({ src, name: 'Canta un gallo' })     // botón redondo: oír / parar. label: con texto («Oírlo») en vez de solo icono
//   SoundLine(q)                                      // línea «se oye: Canta un gallo» con su botón; null si q no lleva sonido
//
// Solo suena uno a la vez (core/listen.js). Quien quite el botón de la pantalla mientras suena llama a
// listen.stop() (el router ya lo hace al cambiar de pantalla). Estilos en css/listen.css.

import { h } from '../core/dom.js';
import { listen } from '../core/listen.js';
import { Button } from './button.js';
import { toast } from './toast.js';

const WHY = {
  blocked: 'El navegador no ha dejado que suene. Prueba a pulsar otra vez.',
  broken: 'No hemos podido oír ese sonido. Comprueba la conexión y prueba otra vez.',
};
/** Ondas del altavoz: tres barras que bailan mientras suena. */
const waves = () => h('span.listen__waves', { aria: { hidden: 'true' } }, h('i'), h('i'), h('i'));

let lit = null;                            // el botón encendido: a los demás no hay que avisarles de nada
listen.onChange(() => { const btn = lit; if (btn && !btn.isPlaying()) lit = null; btn?.paint(); });

/**
 * o: { src, name (qué se oye, para el lector de pantalla), label (texto visible; sin él, solo icono), size='sm', variant='secondary', class }
 * Métodos: setSrc(src, name)
 */
export function ListenButton(o = {}) {
  let { src, name = '' } = o;
  const key = {};                          // cada botón se enciende solo él, aunque otro tenga el mismo sonido
  const el = Button({
    label: o.label ?? 'Oír', icon: 'sonido-on', iconOnly: !o.label, round: !o.label, size: o.size ?? 'sm', variant: o.variant ?? 'secondary', class: ['listen', o.class], sound: false, dataset: { act: 'oir' },
    onClick: (e) => {
      e.stopPropagation();
      if (listen.is(key)) { listen.stop(key); return; }
      listen.stop();
      lit = el;
      listen.play(src, { key }).then((how) => { if (WHY[how]) toast.info(WHY[how], { id: 'oir', icon: 'sonido-off' }); });     // sin devolverla: el botón esperaría girando
    },
  });
  el.querySelector('.btn__face').prepend(waves());
  el.isPlaying = () => listen.is(key);
  el.paint = () => {
    const on = listen.is(key), what = on ? 'Parar' : o.label ?? 'Oír';
    el.classList.toggle('is-playing', on);
    if (o.label) el.setLabel(what); else el.title = what;
    el.setAttribute('aria-label', `${what}${name ? `: ${name}` : ' el sonido'}`);
  };
  el.setSrc = (next, text = name) => { listen.stop(key); src = next; name = text; el.setDisabled(!src); el.paint(); return el; };
  el.setSrc(src);
  return el;
}

/** Lo que se oye en una pregunta ya corregida, con su botón. q: { sound: { src, ms } | null, say } */
export function SoundLine(q, o = {}) {
  if (!q?.sound) return null;
  return h('div', { class: ['listenline', o.class] },
    q.sound.src ? ListenButton({ src: q.sound.src, name: q.say }) : null,
    h('span', h('span.listenline__lead', q.sound.src ? 'Se oye: ' : 'Llevaba un sonido que ya no está: '), h('b', `«${q.say ?? ''}»`)));
}
