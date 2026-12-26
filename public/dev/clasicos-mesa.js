// «Clásicos» · MUESTRA de la mesa de La Última Carta, sin servidor, con los mensajes de clasicos-ejemplos.js.
//   (sin parámetros) el índice · ?ver=<ejemplo> una situación · ?ver=baraja las cartas y los dorsos · ?ver=tutorial (&tipo=cards|calc|all) · ?ver=repasar
//   ?cinta=1 las 60 instantáneas de clasicos-cinta.js, una detrás de otra (&prisa=1 sin esperar entre ellas); al acabar, window.muestra.cinta lleva los fotogramas
//   ?vacia=1 la mesa montada y nada más: los mensajes los manda quien mira (las pruebas)
//   &elegida=<carta> la deja elegida por adelantado · &abre=<carta> la toca · &letra=grande · &letra=facil · &contraste=alto · &quieto=1 · &voz=1
// window.muestra: { mesa, enviar(room), hecho: [jugadas mandadas], act: función que contesta (se puede cambiar), ver(id): otra mesa, con ese ejemplo }
import { h } from '/js/core/dom.js';
import { BACKS } from '/shared/clasicos/premios.js';
import { COLORS } from '/shared/clasicos/cartas.js';
import { cartaEl, reversoEl } from '/js/art/clasicos/cartas.js';
import { mountTable } from '/js/views/clasicos-sala/mesa.js';
import { openTutorial } from '/js/views/clasicos-sala/tutorial.js';
import { openReview } from '/js/views/clasicos-sala/repasar.js';
import { EXAMPLES } from '/dev/clasicos-ejemplos.js';

const q = new URLSearchParams(location.search), main = document.getElementById('mesa-dev'), root = document.documentElement;
root.classList.toggle('large-text', q.get('letra') === 'grande'); root.classList.toggle('dyslexia', q.get('letra') === 'facil'); root.classList.toggle('high-contrast', q.get('contraste') === 'alto');
root.classList.toggle('reduce-motion', q.has('quieto') || matchMedia('(prefers-reduced-motion: reduce)').matches);

const muestra = window.muestra = { EXAMPLES, mesa: null, hecho: [], act: async () => null, ver: (id) => { abrir(); muestra.enviar(EXAMPLES[id]); } };
const note = (name) => async (...a) => { muestra.hecho.push([name, ...a]); return null; };
/** El reloj de los ejemplos va por su cuenta: la mesa se ajusta al `now` de cada mensaje. */
function abrir() {
  muestra.mesa?.destroy();
  muestra.mesa = mountTable(main, { act: (move) => { muestra.hecho.push(['act', move]); return muestra.act(move); }, emote: note('emote'), leave: note('leave'), here: note('here'), finish: note('finish'), mute: note('mute') });
  muestra.enviar = (room) => (room.phase === 'finished' ? muestra.mesa.end(room) : muestra.mesa.update(room));
}

const ver = q.get('ver');
if (ver === 'baraja') {
  const signs = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'turn', '+2'], ops = { 7: { text: '7 × 8', mark: 0 }, 4: { text: '1000 − 340', mark: 8 }, 9: { text: 'doble de 19', mark: 10 }, 6: { text: '(6 + 4) × 3', mark: 1 } };
  main.append(h('div.baraja', ...COLORS.flatMap((color) => signs.map((sign) => cartaEl({ color, sign }))), cartaEl({ sign: 'wild' }), cartaEl({ sign: '+4' }), ...Object.entries(ops).map(([sign, op], i) => cartaEl({ color: COLORS[i], sign, op })), ...BACKS.map((b) => reversoEl(b.id, { title: b.name }))));
} else if (ver === 'tutorial') { openTutorial(q.get('tipo') ?? 'cards'); }
else if (ver === 'repasar') {
  const items = EXAMPLES['final-calculo'].final.you.calc.resisted;
  openReview(items, { send: async (key, value) => { const x = items.find((i) => i.key === key); return { right: value === x.result, result: x.result, trick: x.trick, gone: false }; } });
} else if (q.has('vacia')) abrir();
else if (q.has('cinta')) {
  abrir();
  const { TAPE } = await import('/dev/clasicos-cinta.js'), frames = [];
  let last = 0, on = true;
  const beat = (t) => { if (last) frames.push(t - last); last = t; if (on) requestAnimationFrame(beat); };
  await document.fonts.ready; await new Promise((ok) => { setTimeout(ok, 500); });
  // la primera instantánea monta la mesa entera: su primer fotograma se cuenta aparte (muestra.abrir)
  const t0 = performance.now(); muestra.enviar(TAPE[0]); await new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); }); muestra.abrir = performance.now() - t0;
  requestAnimationFrame(beat); await new Promise((ok) => { setTimeout(ok, Math.min(3400, TAPE[0].animMs) + 260); });
  for (const room of TAPE.slice(1)) { muestra.enviar(room); await new Promise((ok) => { setTimeout(ok, q.has('prisa') ? 40 : Math.min(3400, room.animMs) + 260); }); }
  on = false; muestra.cinta = frames;
} else if (ver && EXAMPLES[ver]) {
  abrir();
  muestra.enviar(EXAMPLES[ver]);
  const tap = (id) => document.querySelector(`.cme__carta[data-card="${id}"]`)?.click();
  if (q.has('elegida')) tap(q.get('elegida')); if (q.has('abre')) tap(q.get('abre'));
} else {
  const link = (href, name) => h('li', h('a', { href }, name));
  main.append(h('section.indice', h('h1', 'La mesa de La Última Carta'), h('ul', link('?ver=baraja', 'La baraja'), link('?ver=tutorial&tipo=all', 'Cómo se juega'), link('?ver=repasar', 'Repasar'), link('?cinta=1', 'La cinta de 60'), ...Object.keys(EXAMPLES).map((id) => link(`?ver=${id}`, id)))));
}
