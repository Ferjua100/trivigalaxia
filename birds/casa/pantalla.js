// Multiplica Birds en la web · PINTAR SOLO LOS PUNTOS QUE SE VEN (docs/BIRDS.md §5). El juego de origen pinta siempre 1600×900 y el navegador lo encoge
// a lo que mida la pantalla; en un portátil de 1366×657 eso es casi el doble de trabajo para el mismo dibujo. Aquí se pinta ya a su tamaño.
// El juego no se entera: sigue midiendo 1600×900 en todas sus cuentas. Solo cambia el lienzo y lo que recibe la tarjeta gráfica.
import { GAME_H, GAME_W } from '../src/config/constants.js';

export function ajusta(game) {
  const { canvas, renderer, scale } = game;
  let k = 1, alCambiar;

  if (renderer.gl) {
    const { gl } = renderer, { viewport, scissor, bindFramebuffer } = gl;
    // lo último que ha pedido el juego. En la pantalla se encoge; en sus texturas de paso (máscaras, efectos), tal cual
    let aparte = null, vista = [0, 0, GAME_W, GAME_H], corte = [0, 0, GAME_W, GAME_H];
    const veo = () => (aparte ? viewport.apply(gl, vista) : viewport.apply(gl, vista.map((n) => Math.round(n * k))));
    const corto = () => {
      if (aparte) return scissor.apply(gl, corte);
      const [x, y, w, h] = corte, x0 = Math.floor(x * k), y0 = Math.floor(y * k);
      return scissor.call(gl, x0, y0, Math.max(0, Math.ceil((x + w) * k) - x0), Math.max(0, Math.ceil((y + h) * k) - y0));
    };
    gl.viewport = (...v) => { vista = v; veo(); };
    gl.scissor = (...c) => { corte = c; corto(); };
    gl.bindFramebuffer = (donde, cual) => { bindFramebuffer.call(gl, donde, cual); if (!!cual !== !!aparte) { aparte = cual; veo(); corto(); } };
    Object.defineProperty(gl, 'drawingBufferWidth', { get: () => GAME_W });
    Object.defineProperty(gl, 'drawingBufferHeight', { get: () => GAME_H });
    alCambiar = () => { veo(); corto(); };
  } else {
    const ctx = renderer.gameContext, { setTransform } = ctx;
    const pon = (...m) => setTransform.apply(ctx, m.map((n) => n * k));
    ctx.setTransform = (a, ...mas) => (typeof a === 'object' ? pon(a.a, a.b, a.c, a.d, a.e, a.f) : pon(a, ...mas));
    alCambiar = () => pon(1, 0, 0, 1, 0, 0);
  }

  function mide() {
    const ancho = scale.displaySize.width * (window.devicePixelRatio || 1), nuevo = Math.min(1, Math.max(0.4, ancho / GAME_W)), w = Math.round(GAME_W * nuevo);
    if (!ancho || w === canvas.width) return;
    k = w / GAME_W; canvas.width = w; canvas.height = Math.round(GAME_H * k);
    alCambiar();
  }
  scale.on('resize', mide); mide();
  return mide;
}
