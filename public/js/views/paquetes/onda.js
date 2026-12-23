// TriviGalaxia — la onda de un sonido, en barras: mientras se graba y al enseñar lo grabado.
//
//   const wave = Wave();              wave.push(0.4)            una barra más por la derecha (grabando)
//   wave.set(alturas)                 la onda entera, de 0 a 1  (paquetes/sonido.js → peaks)
//   wave.progress = 0.5               pinta de otro color lo que ya ha sonado (null = nada)
//   wave.range = [0.2, 0.4]           resalta un trozo y apaga lo demás (null = todo)

import { h } from '/js/core/dom.js';

const BAR = 5, GAP = 3;              // px

export function Wave({ class: cls } = {}) {
  const canvas = h('canvas');
  const el = h('div', { class: ['wave', cls], aria: { hidden: 'true' } }, canvas);
  let bars = [], progress = null, range = null, frame = 0;
  const room = () => Math.max(8, Math.floor((el.clientWidth + GAP) / (BAR + GAP)));

  function draw() {
    frame = 0;
    const w = el.clientWidth, height = el.clientHeight;
    if (!w || !height) return;
    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * scale); canvas.height = Math.round(height * scale);
    const g = canvas.getContext('2d'), css = getComputedStyle(el), n = room();
    const [on, off] = [css.color, css.getPropertyValue('--wave-off').trim() || 'gray'];
    g.scale(scale, scale);
    // Con más alturas que barras caben, se queda la mayor de cada grupo.
    const shown = bars.length <= n ? bars : Array.from({ length: n }, (_, i) => Math.max(...bars.slice(Math.floor(i * bars.length / n), Math.max(Math.floor(i * bars.length / n) + 1, Math.floor((i + 1) * bars.length / n)))));
    const left = (w - shown.length * (BAR + GAP) + GAP) / 2;
    shown.forEach((v, i) => {
      const at = i / shown.length, tall = Math.max(BAR, v * height);
      g.fillStyle = (progress === null || at < progress) && (!range || (at >= range[0] && at < range[1])) ? on : off;
      g.beginPath();
      if (g.roundRect) g.roundRect(left + i * (BAR + GAP), (height - tall) / 2, BAR, tall, BAR / 2); else g.rect(left + i * (BAR + GAP), (height - tall) / 2, BAR, tall);
      g.fill();
    });
  }
  const paint = () => { frame ||= requestAnimationFrame(draw); };
  new ResizeObserver(paint).observe(el);

  el.set = (list) => { bars = [...list]; paint(); return el; };
  el.push = (v) => { bars.push(v); while (bars.length > room()) bars.shift(); paint(); return el; };
  Object.defineProperties(el, {
    progress: { set(v) { progress = v; paint(); } },
    range: { set(v) { range = v; paint(); } },
  });
  return el;
}
