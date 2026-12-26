// TriviGalaxia — vista previa en vivo de una pregunta con las piezas REALES de la partida (QuestionCard + AnswerGrid / TrueFalse / FormatBoard).
//
//   const prev = Preview(ctx, { pack });     prev.update(draft)   prev.setPack(pack)   prev.destroy()
//
// Dos caras: «Pregunta» (lo que ve el jugador al llegar) y «Corrección» (respuesta correcta marcada + explicación).
// Es una miniatura fiel (ScaledGame): mismas piezas y mismos estilos, reducidas para caber. No es interactiva.

import { h } from '/js/core/dom.js';
import { QuestionCard, AnswerGrid, TrueFalse, FormatBoard, Segmented } from '/js/ui/index.js';
import { ListenButton } from '/js/ui/listen.js';   // de su archivo y no de ui/index.js: ver docs/CLIENT.md §4.10 quater
import { icon } from '/js/art/index.js';
import { DIFFICULTIES } from '/shared/constants.js';
import { isNewFormat, timeFactor } from '/shared/formats.js';
import { drawable } from './jugable.js';
import { TypeArt } from './tipos.js';
import { packArt, ScaledGame, cleanText } from './comun.js';
import * as comun from './comun.js';   // con * y no por su nombre: una pestaña de la versión anterior puede tener en memoria el archivo de antes (docs/CLIENT.md §4.10 quater)

export function Preview(ctx, { pack }) {
  let face = 'pregunta', draft = null, raf = 0, current = pack;
  const card = QuestionCard({ guide: 'lumi', text: '' });
  const answersHost = h('div.pqe-prev__answers');
  const mini = ScaledGame({ label: 'Vista previa de la pregunta, tal como la verá el jugador', class: 'pqe-prev__mini', width: '44rem' }, card, answersHost);
  const faces = Segmented({
    label: 'Qué enseñar en la vista previa', value: face, size: 'sm', fill: true,
    options: [{ value: 'pregunta', label: 'Pregunta' }, { value: 'correccion', label: 'Corrección' }],
    onChange: (v) => { face = v; paint(); },
  });
  const time = h('span');
  const mix = h('li', icon('ruleta', { size: 20 }), h('span'));
  const hear = ListenButton({ src: null, name: 'el sonido de la pregunta' }), heard = h('span');
  const sound = h('div.pqe-prev__sound', { hidden: true }, hear, heard);
  const note = h('ul.pqe-prev__notes', h('li', icon('cronometro', { size: 20 }), time), mix);
  const warn = h('p.pqe-prev__warn', { role: 'status' }); warn.hidden = true;
  const el = h('section.pqe-prev', { aria: { label: 'Vista previa' } },
    h('header.pqe-prev__head', h('h2.pqe-prev__title', icon('ojo', { size: 24 }), h('span', 'Así se verá')), faces),
    h('div.pqe-prev__frame', mini), sound, warn, note);

  function paint() {
    if (!draft) return;
    const tf = draft.t === 'truefalse', own = isNewFormat(draft.t);
    let missing = '';
    const q = cleanText(draft.q);
    card.setQuestion({ image: draft.img && draft.t !== 'tap' ? { ...draft.img, alt: cleanText(draft.alt) } : null, text: q || (tf ? 'Escribe aquí tu afirmación…' : 'Escribe aquí tu pregunta…'), category: current.name, categoryIcon: packArt(current, { size: 30 }), difficulty: draft.d, sound: draft.snd }, { animate: false });
    card.classList.toggle('is-placeholder', !q);
    let answers;
    if (own) {
      const { q: question, correct, chosen, texts, missing: empty } = drawable(draft);
      answers = empty ? h('p.pqe-prev__empty', TypeArt(draft.t), h('span', empty)) : FormatBoard({ keys: false, sound: false, animateIn: false, autofocus: false, hint: false });
      answersHost.replaceChildren(answers);              // las líneas de unir se miden ya en su sitio
      if (!empty) answers.setQuestion(question);
      if (face === 'correccion' && draft.t === 'write' && !correct) missing = 'Aún no has escrito la respuesta correcta.';
      else if (face === 'correccion' && draft.t === 'tap' && !empty && !correct.length) missing = 'Aún no has marcado qué hay que tocar.';
      else if (face === 'correccion' && !empty) answers.reveal({ correct, chosen, ok: true, animate: false, texts });
    } else if (tf) {
      answers = TrueFalse({ keys: false, sound: false, keyHint: false });
      if (face === 'correccion' && typeof draft.tf === 'boolean') answers.reveal({ correct: draft.tf, chosen: null });
    } else {
      answers = AnswerGrid({ keys: false, sound: false, animateIn: false, keyHint: false });
      answers.setOptions(draft.o.map((t, i) => cleanText(t) || (draft.conImg ? `Imagen ${i + 1}` : `Respuesta ${i + 1}`)), { images: draft.conImg ? draft.oi : null });
      if (face === 'correccion' && Number.isInteger(draft.a)) answers.reveal({ correct: draft.a, chosen: null, sound: false });
    }
    answers.lock?.();
    if (!own) answersHost.replaceChildren(answers);
    const x = cleanText(draft.x), say = draft.snd ? cleanText(draft.say) : '';
    if (face === 'correccion' && (x || say)) card.showExplanation(x, { correct: null, say }); else card.hideExplanation();
    // la animación de entrada de la explicación no pinta en una miniatura inerte: se termina al momento
    for (const a of mini.screen.getAnimations({ subtree: true })) { try { a.finish(); } catch { /* infinita */ } }
    time.textContent = `Tiempo para responder: ${String((DIFFICULTIES[draft.d]?.seconds ?? 20) * timeFactor(draft.t)).replace('.', ',')} segundos (${(DIFFICULTIES[draft.d]?.name ?? '').toLowerCase()}).`;
    paintSound();
    mix.hidden = tf || !['multiple', 'match', 'order'].includes(draft.t);
    mix.lastChild.textContent = own ? 'En la partida, las tarjetas salen cada vez en un orden distinto.' : 'En la partida, las respuestas salen cada vez en un orden distinto.';
    if (face === 'correccion' && tf && typeof draft.tf !== 'boolean') missing = 'Aún no has dicho si es verdadera o falsa.';
    if (face === 'correccion' && draft.t === 'multiple' && !Number.isInteger(draft.a)) missing = 'Aún no has marcado la respuesta correcta.';
    if (face === 'correccion' && !missing && draft.snd && !say) missing = 'Aún no has escrito qué se oye.';
    warn.hidden = !missing; warn.textContent = missing;
    mini.refresh();
  }

  let src = null;
  /** El sonido se oye aquí: la miniatura no se puede tocar. */
  function paintSound() {
    const { snd } = draft;
    sound.hidden = !snd || face === 'correccion';
    if ((snd?.src ?? null) !== src) { src = snd?.src ?? null; hear.setSrc(src); }
    if (!snd) return;
    heard.replaceChildren(h('b', 'Suena solo al salir la pregunta'), ` (${comun.secondsText(snd.ms / 1000)}). El tiempo empieza a contar después.`);
  }

  el.update = (d) => { draft = d; cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); return el; };
  el.setPack = (p) => { current = p; if (draft) paint(); return el; };
  el.setFace = (f) => { face = f; faces.setValue(f); paint(); return el; };
  el.destroy = () => { cancelAnimationFrame(raf); mini.destroy(); };
  return el;
}
