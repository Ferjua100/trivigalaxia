// El anillo del planeta: muchos aros finos de polvo, hielo y oro, con sus huecos. Por delante es más ancho y brillante que por detrás, deja su sombra en
// el planeta y lleva piedrecitas que dan vueltas. La mitad de atrás va detrás del planeta y la de delante pasa por debajo del corazón, sin taparlo.
import { lienzo } from './arte.js';
import { TAU, entre, suave } from './geometria.js';
const GIRO = -.2, DELANTE = 1.13, DETRAS = .82, azar = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const HIELO = ['#FFF1C4', '#FFD27A', '#DDF0FF', '#F3C3E4', '#FFFFFF'], PIEDRAS = [];
{
  const r = azar(77);
  for (let i = 0; i < 40; i++) PIEDRAS.push({
    a: r() * TAU, f: .82 + r() * .18, t: 1.1 + r() ** 2.4 * 4.6, c: HIELO[Math.floor(r() * 5)], v: .8 + r() * .5, g: r() * TAU, n: 5 + Math.floor(r() * 3)
  });
}
// de fuera a dentro: dónde (0-1 del radio), color
const COLORES = [
  [1, [255, 158, 74]], [.965, [255, 196, 92]], [.92, [255, 232, 150]], [.885, [255, 250, 222]], [.855, [255, 150, 178]], [.815, [232, 128, 232]],
  [.775, [116, 196, 255]], [.73, [96, 224, 240]]
];
const HUECOS = [[.972, .006], [.888, .010], [.80, .007]];
// de punta a punta (0-1): cuánta luz y cuánto se ve. En las puntas las dos mitades valen lo mismo, para que no se note dónde se juntan; detrás se apaga en medio
const DE_LADO = {
  delante: [[0, 1, .75], [.135, 1.07, .92], [.22, 1.1, .74], [.45, 1.04, .6], [.75, .94, .68], [.865, .834, .862], [1, .78, .7]],
  detras: [[0, 1, .75], [.135, 1.07, .92], [.32, 1.06, .72], [.68, .9, .72], [.865, .834, .862], [1, .78, .7]],
};
function color(e) {
  let i = 1; while (i < COLORES.length - 1 && COLORES[i][0] > e) i++;
  const [a, p] = COLORES[i - 1], [b, q] = COLORES[i], t = entre((a - e) / (a - b), 0, 1); return p.map((v, k) => Math.round(v + (q[k] - v) * t));
}

/** Prepara las dos mitades. A = medio ancho en px de pantalla. */
export function bandas(A, D) {
  const B = A * .30, w = (A + 8) * 2, h = (B * DELANTE + 16) * 2, N = 40, paso = .20 / N;
  const hacer = (delante) => {
    const c = lienzo(w * D, h * D), x = c.getContext('2d'), r = azar(5), Y = B * (delante ? DELANTE : DETRAS), monta = delante ? .7 / (Y * D) : 0;   // la de delante monta un pelo sobre la otra: si no, se ve un hilo donde se tocan
    const de = (delante ? 0 : Math.PI) - monta, hasta = de + Math.PI + 2 * monta; x.scale(D, D);
    x.translate(w / 2, h / 2);
    const media = (e, dy = 0) => { x.beginPath(); x.ellipse(0, dy, A * e, Y * e, 0, de, de + Math.PI); };
    if (delante) {                                                             // su sombra, solo donde cae sobre el planeta
      const g = x.createLinearGradient(-A, 0, A, 0); for (const [p, o] of [[.13, 0], [.24, .085], [.76, .085], [.87, 0]]) g.addColorStop(p, `rgba(28,10,46,${o})`);
      x.strokeStyle = g; for (let i = 0; i < 4; i++) { media(.87, 7 + i * 1.6); x.lineWidth = A * (.17 - i * .025); x.stroke(); }
    }
    for (let i = 0; i < N; i++) {
      const e = 1 - i * paso, hueco = HUECOS.some(([p, d]) => Math.abs(e - p) < d), grano = .80 + .20 * Math.sin(i * 1.7 + 3 * Math.sin(i * .61)),
        borde = suave((1 - e) / .03) * suave((e - .80) / .03), o = (hueco ? .10 : grano) * (.25 + .75 * borde), [a, b, d] = color(e);
      const g = x.createLinearGradient(-A, 0, A, 0);
      for (const [p, l, z] of delante ? DE_LADO.delante : DE_LADO.detras) g.addColorStop(p, `rgba(${[a, b, d].map((v) => Math.min(255, Math.round(v * l)))},${(o * z).toFixed(3)})`);
      const fuera = A * e, dentro = A * (e - paso * 1.25); x.beginPath(); x.ellipse(0, 0, fuera, Y * e, 0, de, hasta);
      x.ellipse(0, 0, dentro, Y * (e - paso * 1.25), 0, hasta, de, true); x.closePath(); x.fillStyle = g; x.fill();
    }
    for (const [e, o, l] of delante ? [[.995, .55, 1.1], [.905, .75, 1.3], [.825, .45, .9]] : [[.905, .35, .9]]) {
      const g = x.createLinearGradient(-A, 0, A, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.28, `rgba(255,255,255,${o})`);
      g.addColorStop(.7, `rgba(255,255,255,${o * .25})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.strokeStyle = g; x.lineWidth = l; media(e);
      x.stroke();
    }
    for (let i = 0; i < 300; i++) {
      const a = de + r() * Math.PI, f = .81 + r() * .19, l = .35 + r() ** 2 * 1.2; x.globalAlpha = (delante ? .85 : .45) * r();
      x.fillStyle = HIELO[Math.floor(r() * 5)]; x.beginPath(); x.arc(Math.cos(a) * A * f, Math.sin(a) * Y * f, l, 0, 7); x.fill();
    }
    return c;
  };
  return { A, B, w, h, atras: hacer(false), delante: hacer(true) };
}
/** Pinta media vuelta del anillo. x con su escala puesta y el origen en el centro del planeta. */
export function anillo(x, b, t, delante, alfa = 1) {
  x.save(); x.rotate(GIRO); x.globalAlpha = alfa; x.drawImage(delante ? b.delante : b.atras, -b.w / 2, -b.h / 2, b.w, b.h);
  const Y = b.B * (delante ? DELANTE : DETRAS), base = Math.max(.85, b.A / 190);
  for (const p of PIEDRAS) {
    const a = p.a + t * .07 * p.v, s = Math.sin(a); if (s > 0 !== delante) continue;
    const e = (.6 + .4 * (s + 1) / 2) * p.t * base, px = Math.cos(a) * b.A * p.f, py = s * Y * p.f, forma = (l, dx, dy) => {
      x.beginPath();
      for (let k = 0; k < p.n; k++) {
        const q = p.g + k * TAU / p.n + t * .35 * p.v, m = l * (k % 2 ? .78 : 1); x.lineTo(px + dx + Math.cos(q) * m, py + dy + Math.sin(q) * m * .85);
      }
      x.closePath(); x.fill();
    };
    x.globalAlpha = alfa * (delante ? 1 : .6); x.fillStyle = '#6A4A7E'; forma(e * 1.18, 0, e * .12); x.fillStyle = p.c; forma(e, -e * .06, -e * .06);
  }
  x.restore();
}
