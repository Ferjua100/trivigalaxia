// TriviGalaxia · Arte — Lumi, la mascota: un pequeño alienígena luminoso con forma de gota menta.
//   createMascot({ size = 200, mood = 'idle', title = 'Lumi', bubble = 'right', flip = false })
//     → { el, svg, mood, setMood(mood, revertMs?), say(text, ms?), hush(), setFlip(bool), destroy() }
//   lumiEl({ size = 120, mood = 'idle', animated = false, title })  → <svg> suelto (sin bocadillo)
// Estados: idle, happy, cheer, think, sad-soft, surprised, wave, sleep, celebrate, point.
// IMPRESCINDIBLE enlazar public/js/art/art.css: las poses y animaciones de cada estado viven ahí
// (selector .tg-lumi[data-mood="…"]). Sin el CSS se ve a Lumi en reposo, estático.
import { el, g, P, C, E, R, f, stroke, root, defs, starD, spark } from './core.js';

export const LUMI_MOODS = ['idle', 'happy', 'cheer', 'think', 'sad-soft', 'surprised', 'wave', 'sleep', 'celebrate', 'point'];
const ALIAS = { sad: 'sad-soft', animo: 'sad-soft', alegre: 'happy', pensar: 'think', celebrar: 'celebrate', reposo: 'idle', saludo: 'wave', dormir: 'sleep', sorpresa: 'surprised', senalar: 'point' };
const norm = (m) => { m = ALIAS[m] ?? m; return LUMI_MOODS.includes(m) ? m : 'idle'; };

const MINT = '#7CF5C4', MINT_D = '#2EC4A6', INK = '#14806F', NAVY = '#232B63', STAR = '#FFE66D';
const BODY = 'M120 58C137 60 151 77 162 98C172 117 178 135 178 154C178 190 153 212 120 212C87 212 62 190 62 154C62 135 68 117 78 98C89 77 103 60 120 58Z';
const CONFETTI = ['#FFD166', '#EF476F', '#4CC9F0', '#B79CFF', '#80ED99', '#FF9ECD', '#FFFFFF'];
const alt = (cls, kids) => g({ class: `lm-alt ${cls}`, opacity: 0 }, kids);   // partes alternativas: ocultas salvo que el CSS del estado las encienda

function build(d) {
  const gBody = d.rad([[0, '#E6FFF5'], [0.38, MINT], [1, MINT_D]], 0.34, 0.26, 0.86);
  const gLimb = d.rad([[0, '#B4FFE1'], [0.6, MINT], [1, MINT_D]], 0.35, 0.3, 0.8);
  const gEye = d.lin([[0, '#1B2152'], [0.55, NAVY], [1, '#3B56C9']]);
  const clip = d.clip(P(BODY));
  const arm = (dd) => [P(dd, null, stroke(INK, 21.5)), P(dd, null, stroke(gLimb, 15.5)), P(dd, null, stroke('#E3FFF4', 3.6, { opacity: 0.75, transform: 'translate(-2 -3)' }))];
  const oneEye = (x) => g(null, [
    E(x, 141, 15.5, 19, gEye, stroke('#141A45', 1.6)),
    E(x, 151, 9.6, 6, '#6E93FF', { opacity: 0.55 }),
    C(x - 5, 133.5, 5.8, '#FFFFFF'), C(x + 5.4, 148, 2.7, '#FFFFFF', { opacity: 0.9 }),
  ]);
  const confetti = [];
  for (let i = 0; i < 16; i++) {
    const a = -90 + (i - 7.5) * 21 + (i % 2 ? 6 : -6), dist = 78 + (i * 37 % 46), col = CONFETTI[i % CONFETTI.length];
    const n = i % 3 === 0 ? C(0, 0, 4.2, col) : i % 3 === 1 ? R(-4.5, -2.6, 9, 5.2, 1.4, col) : P('M0-5L4.6 3.4H-4.6Z', col);
    n.setAttribute('class', 'lm-conf');
    n.style.setProperty('--dx', `${f(Math.cos(a * Math.PI / 180) * dist)}px`);
    n.style.setProperty('--dy', `${f(Math.sin(a * Math.PI / 180) * dist - 20)}px`);
    n.style.setProperty('--rot', `${(i * 97) % 360 + 240}deg`);
    n.style.setProperty('--dl', `${-(i % 5) * 0.07}s`);
    confetti.push(n);
  }
  const zed = (x, y, s2, cls) => g({ transform: `translate(${x} ${y}) scale(${s2})` }, [g({ class: `lm-z ${cls}` }, [P('M0 0H11L0 13H11', null, stroke(NAVY, 6)), P('M0 0H11L0 13H11', null, stroke('#FFFFFF', 2.8))])]);

  return [
    E(120, 249, 44, 6.5, '#0B1030', { opacity: 0.2, class: 'lm-shadow' }),
    // estela de brillo
    g({ class: 'lm-trail' }, [
      spark(98, 226, 5, '#C9FFE9', { class: 'lm-tr lm-tr1' }), C(120, 230, 3.4, '#FFFFFF', { class: 'lm-tr lm-tr2' }),
      spark(142, 226, 4.2, STAR, { class: 'lm-tr lm-tr3' }), C(108, 232, 2.2, '#9BFFD9', { class: 'lm-tr lm-tr4' }), C(133, 234, 2.4, '#FFFFFF', { class: 'lm-tr lm-tr5' }),
    ]),
    g({ class: 'lm-pose' }, [g({ class: 'lm-move' }, [
      C(120, 140, 104, d.rad([[0, MINT, 0.5], [0.55, MINT, 0.16], [1, MINT, 0]], 0.5, 0.5, 0.5), { class: 'lm-aura' }),
      // antena con estrellita de luz
      g({ class: 'lm-ant-pose' }, [g({ class: 'lm-ant' }, [
        P('M119 64Q116 38 136 27', null, stroke(INK, 7.5)), P('M119 64Q116 38 136 27', null, stroke(MINT, 3.2)),
        g({ class: 'lm-star' }, [
          C(139, 24, 21, d.rad([[0, STAR, 0.75], [0.5, STAR, 0.25], [1, STAR, 0]], 0.5, 0.5, 0.5), { class: 'lm-starglow' }),
          P(starD(139, 24, 12.5, 6.4, 5, -78), d.lin([[0, '#FFFBD1'], [1, '#FFD23F']]), stroke('#C98A00', 2.4)),
          C(135.4, 20.4, 2.4, '#FFFFFF', { opacity: 0.9 }),
        ]),
      ])]),
      // pies
      g({ class: 'lm-feet' }, [E(101, 212, 14.5, 8.5, gLimb, stroke(INK, 3)), E(139, 212, 14.5, 8.5, gLimb, stroke(INK, 3))]),
      // cuerpo
      P(BODY, gBody, stroke(INK, 3.4)),
      g({ 'clip-path': clip }, [
        E(120, 190, 40, 26, '#E9FFF7', { opacity: 0.6 }),
        P(BODY, null, { stroke: '#FFFFFF', 'stroke-width': 7, opacity: 0.55, transform: 'translate(4.5 5)' }),
        P(BODY, null, { stroke: '#0E7C6B', 'stroke-width': 12, opacity: 0.2, transform: 'translate(-5 -6)' }),
        E(93, 98, 17, 9, '#FFFFFF', { opacity: 0.75, transform: 'rotate(-48 93 98)' }), C(80, 122, 3.6, '#FFFFFF', { opacity: 0.7 }),
      ]),
      // cara
      g({ class: 'lm-look' }, [
        g({ class: 'lm-cheeks', fill: '#FF8FB1', opacity: 0.62 }, [E(87, 163, 11.5, 7.5), E(153, 163, 11.5, 7.5)]),
        g({ class: 'lm-eyes' }, [g({ class: 'lm-eyes-open' }, [g({ class: 'lm-blink' }, [oneEye(95), oneEye(145)])])]),
        alt('lm-eyes-happy', [P('M83 144Q96 124 109 144M131 144Q144 124 157 144', null, stroke(NAVY, 6.4))]),
        alt('lm-eyes-sleep', [P('M84 140Q96 152 108 140M132 140Q144 152 156 140', null, stroke(NAVY, 5.6))]),
        alt('lm-brow-soft', [P('M84 117Q94 109 106 110M156 117Q146 109 134 110', null, stroke(INK, 4.4))]),
        alt('lm-brow-think', [P('M132 111Q143 103 155 110', null, stroke(INK, 4.4)), P('M85 116Q95 113 106 116', null, stroke(INK, 4.4))]),
        alt('lm-brow-wow', [P('M84 111Q95 102 106 108M156 111Q145 102 134 108', null, stroke(INK, 4.4))]),
        g({ class: 'lm-m-smile' }, [P('M109 165Q120 177 131 165', null, stroke(NAVY, 4.2))]),
        alt('lm-m-open', [P('M106 163Q120 190 134 163Q120 168 106 163Z', '#7A2540', stroke(NAVY, 3.4)), P('M112.5 176Q120 170.5 127.500 176Q120 183.500 112.5 176Z', '#FF7A9A')]),
        alt('lm-m-o', [E(120, 171, 6, 7.5, '#7A2540', stroke(NAVY, 3.2))]),
        alt('lm-m-soft', [P('M111 168Q119 175 129 166', null, stroke(NAVY, 4.2))]),
        alt('lm-m-think', [P('M112 170Q118 165 126 169', null, stroke(NAVY, 4.2))]),
      ]),
      // bracitos (por delante, para poder llevarse la mano a la barbilla)
      g({ class: 'lm-armL-pose' }, [g({ class: 'lm-armL' }, arm('M71 162L56.5 180'))]),
      g({ class: 'lm-armR-pose' }, [g({ class: 'lm-armR' }, arm('M169 162L183.5 180'))]),
    ])]),
    // efectos propios de cada estado
    alt('lm-fx lm-fx-cheer', [
      g({ class: 'lm-pop lm-p1' }, [P(starD(34, 92, 12, 6), STAR, stroke('#C98A00', 2.4))]), g({ class: 'lm-pop lm-p2' }, [spark(206, 74, 11)]),
      g({ class: 'lm-pop lm-p3' }, [spark(52, 44, 8, '#9BFFD9')]), g({ class: 'lm-pop lm-p4' }, [P(starD(210, 130, 9, 4.5), '#FF9ECD', stroke('#B8437E', 2.2))]),
      g({ class: 'lm-pop lm-p5' }, [spark(22, 146, 6)]),
    ]),
    alt('lm-fx lm-fx-think', [g({ fill: '#FFFFFF', ...stroke(NAVY, 2.6) }, [C(180, 78, 5, undefined, { class: 'lm-dot lm-p1' }), C(196, 60, 7, undefined, { class: 'lm-dot lm-p2' }), C(215, 40, 9.5, undefined, { class: 'lm-dot lm-p3' })])]),
    alt('lm-fx lm-fx-sleep', [zed(176, 86, 0.8, 'lm-p1'), zed(192, 62, 1.05, 'lm-p2'), zed(210, 34, 1.35, 'lm-p3')]),
    alt('lm-fx lm-fx-wow', [g({ class: 'lm-bang' }, [P('M52 30L62 28L60 62L55 62Z', STAR, stroke('#C98A00', 2.6)), C(58, 73, 5, STAR, stroke('#C98A00', 2.6)), P('M196 52l8-12M206 66l14-6M184 42l2-13', null, stroke('#FFFFFF', 4))])]),
    alt('lm-fx lm-fx-soft', [g({ class: 'lm-pop lm-p1' }, [spark(200, 96, 8, STAR)]), g({ class: 'lm-pop lm-p3' }, [spark(212, 118, 4.6)])]),
    alt('lm-fx lm-fx-celebrate', [g({ transform: 'translate(120 120)' }, confetti)]),
  ];
}

/**
 * Lumi como <svg> suelto. Con animated=false queda en la pose del estado, sin moverse.
 * @param {{size?:number|string|null, mood?:string, animated?:boolean, title?:string}} o
 */
export function lumiEl({ size = 120, mood = 'idle', animated = false, title } = {}) {
  const d = defs();
  const s = root('0 0 240 260', { size, title, cls: `tg-lumi${animated ? '' : ' tg-lumi--still'}` });
  s.setAttribute('data-mood', norm(mood));
  s.appendChild(d.el);
  for (const n of build(d)) s.appendChild(n);
  return s;
}

/**
 * Mascota viva con estados y bocadillo.
 * `draw` dibuja al personaje: Lumi o, desde guias/index.js, otro guía. Tiene que devolver un <svg> con los mismos estados.
 * @param {{size?:number, mood?:string, title?:string, bubble?:'right'|'left'|'top', flip?:boolean, draw?:typeof lumiEl}} o
 * @returns {{el:HTMLElement, svg:SVGElement, readonly mood:string, setMood(mood:string, revertMs?:number):void,
 *            say(text:string, ms?:number):Promise<void>, hush():void, setFlip(on:boolean):void, destroy():void}}
 */
export function createMascot({ size = 200, mood = 'idle', title = 'Lumi', bubble = 'right', flip = false, draw = lumiEl } = {}) {
  const wrap = document.createElement('div');
  wrap.className = `tg-lumi-wrap tg-lumi-wrap--${bubble}`;
  wrap.style.width = typeof size === 'number' ? `${size}px` : size;
  const svg = draw({ size: null, mood, animated: true, title });
  const say = document.createElement('div');
  say.className = 'tg-lumi-say';
  say.setAttribute('role', 'status');
  say.setAttribute('aria-live', 'polite');
  say.hidden = true;
  wrap.append(svg, say);
  let base = norm(mood), tMood = 0, tSay = 0, done = null, dead = false;
  const apply = (m) => svg.setAttribute('data-mood', m);
  const api = {
    el: wrap, svg,
    get mood() { return svg.getAttribute('data-mood'); },
    /** Cambia de estado. Con revertMs > 0 vuelve solo al estado anterior pasado ese tiempo. */
    setMood(m, revertMs = 0) {
      if (dead) return;
      clearTimeout(tMood);
      m = norm(m);
      if (revertMs > 0) { apply(m); tMood = setTimeout(() => apply(base), revertMs); } else { base = m; apply(m); }
    },
    /** Bocadillo de cómic. ms = 0 lo deja fijo hasta hush(); por defecto dura según la longitud del texto. Resuelve al ocultarse. */
    say(text, ms) {
      if (dead) return Promise.resolve();
      clearTimeout(tSay); done?.(); done = null;
      if (!text) { api.hush(); return Promise.resolve(); }
      say.textContent = text;
      say.hidden = false;
      say.classList.remove('is-in'); void say.offsetWidth; say.classList.add('is-in');
      const dur = ms ?? Math.max(2200, 1200 + String(text).length * 60);
      return new Promise((res) => { done = res; if (dur > 0) tSay = setTimeout(() => api.hush(), dur); });
    },
    hush() { clearTimeout(tSay); say.classList.remove('is-in'); say.hidden = true; done?.(); done = null; },
    /** Espejo horizontal (para que mire/señale hacia la izquierda). El bocadillo no se invierte. */
    setFlip(on) { svg.classList.toggle('tg-lumi--flip', !!on); },
    destroy() { dead = true; clearTimeout(tMood); clearTimeout(tSay); done?.(); done = null; wrap.remove(); },
  };
  api.setFlip(flip);
  return api;
}
