// Lo que se mueve solo: el aire de cada zona, el humo, el faro, la noria, las nubes y lo que cruza el cielo.
// Nada guarda estado: cada copo o cada hoja se calcula con la hora (t, en segundos) y su número. Así no hay basura que recoger y se puede parar en cualquier instante.
import { redondo } from './respaldo.js';
import { lienzo, ficha } from './arte.js';
import { resplandor } from './cielo.js';
import { mod, entre, TAU } from './geometria.js';
const LADO = 48, hechos = new Map(), S = (i, k) => mod(Math.sin(i * 127.1 + k * 311.7) * 43758.5453, 1);   // azar fijo por número
export const pinta = (id, f) => {
  let c = hechos.get(id);
  if (!c) { c = lienzo(LADO, LADO); const x = c.getContext('2d'); x.translate(LADO / 2, LADO / 2); x.lineCap = x.lineJoin = 'round'; f(x); hechos.set(id, c); }
  return c;
};
const COPO = () => pinta('copo', (x) => {
  x.strokeStyle = '#fff'; x.lineWidth = 3.4;
  for (let i = 0; i < 6; i++) {
    x.save(); x.rotate(i * TAU / 6); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -18); x.moveTo(0, -11); x.lineTo(6, -16); x.moveTo(0, -11);
    x.lineTo(-6, -16); x.stroke(); x.restore();
  }
});
export const BOLITA = () => pinta('bolita', (x) => {
  const g = x.createRadialGradient(-3, -3, 1, 0, 0, 15); g.addColorStop(0, '#fff'); g.addColorStop(.7, 'rgba(255,255,255,.95)');
  g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-20, -20, 40, 40);
});
export const HOJA = (n) => pinta('hoja' + n, (x) => {
  x.fillStyle = ['#E8762B', '#F2B32E', '#C9432F'][n]; x.strokeStyle = '#6B3420'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(0, -19);
  x.bezierCurveTo(15, -12, 14, 8, 0, 17); x.bezierCurveTo(-14, 8, -15, -12, 0, -19); x.fill(); x.stroke(); x.beginPath(); x.moveTo(0, -12);
  x.lineTo(0, 21); x.moveTo(0, -2); x.lineTo(7, -7); x.moveTo(0, 5); x.lineTo(-7, 0); x.stroke();
});
const PETALO = (n) => pinta('petalo' + n, (x) => {
  x.fillStyle = ['#FFB7CF', '#FFE3EC', '#FF97B8'][n]; x.strokeStyle = 'rgba(160,60,100,.55)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 15);
  x.bezierCurveTo(-18, 2, -11, -18, 0, -10); x.bezierCurveTo(11, -18, 18, 2, 0, 15); x.fill(); x.stroke();
});
export const BURBUJA = () => pinta('burbuja', (x) => {
  const g = x.createRadialGradient(-5, -6, 1, 0, 0, 19); g.addColorStop(0, 'rgba(255,255,255,.65)'); g.addColorStop(.55, 'rgba(190,240,255,.14)');
  g.addColorStop(1, 'rgba(190,240,255,.55)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 18, 0, 7); x.fill(); x.lineWidth = 2;
  x.strokeStyle = 'rgba(235,252,255,.9)'; x.stroke(); x.lineWidth = 3.4; x.beginPath(); x.arc(0, 0, 12, 3.5, 4.5); x.stroke();
});
export const ESTRELLA = (c = '#FFF6D8') => pinta('estrella' + c, (x) => {
  x.drawImage(resplandor(c), -24, -24, 48, 48); x.globalAlpha = 1; x.fillStyle = '#fff'; x.beginPath();
  for (let i = 0; i < 8; i++) { const r = i % 2 ? 4 : 22, a = i * TAU / 8; x.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } x.closePath();
  x.globalAlpha = .95; x.fill();
});
const SEMILLA = () => pinta('semilla', (x) => {
  x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 1.8;
  for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(0, 2); x.lineTo(Math.sin(i * .38) * 17, 2 - Math.cos(i * .38) * 17); x.stroke(); } x.beginPath();
  x.moveTo(0, 2); x.lineTo(0, 17); x.stroke(); x.fillStyle = '#C89B5E'; x.beginPath(); x.ellipse(0, 18, 2.4, 4, 0, 0, 7); x.fill();
});
const ALA = (n) => pinta('ala' + n, (x) => {
  x.fillStyle = ['#FF9E4A', '#7FC8FF', '#FFD84A', '#E58CF0'][n]; x.strokeStyle = '#51304A'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(-22, 0);
  x.bezierCurveTo(-14, -26, 20, -22, 16, -4); x.bezierCurveTo(14, 2, 0, 3, -22, 0); x.fill(); x.stroke(); x.beginPath(); x.moveTo(-22, 1);
  x.bezierCurveTo(-8, 2, 10, 4, 8, 14); x.bezierCurveTo(4, 22, -14, 14, -22, 1); x.fill(); x.stroke(); x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath();
  x.arc(4, -10, 4, 0, 7); x.fill();
});
const GLOBO = (n) => pinta('globo' + n, (x) => {
  x.fillStyle = ['#FF6B81', '#FFC93C', '#56C1F0', '#8BD450', '#B28DFF'][n]; x.strokeStyle = '#553048'; x.lineWidth = 2; x.beginPath();
  x.ellipse(0, -7, 12, 15, 0, 0, 7); x.fill(); x.stroke(); x.beginPath(); x.moveTo(0, 8); x.quadraticCurveTo(4, 15, 0, 23); x.stroke();
  x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.ellipse(-4.5, -12, 3, 5, .5, 0, 7); x.fill();
});
export const NOTA = (n) => pinta('nota' + n, (x) => {
  x.fillStyle = ['#FF6B9E', '#FFC93C', '#56C1F0', '#B28DFF'][n]; x.strokeStyle = '#4A2C5A'; x.lineWidth = 2.4; x.beginPath(); x.ellipse(-8, 13, 7, 5.4, -.4, 0, 7); x.ellipse(10, 9, 7, 5.4, -.4, 0, 7); x.fill(); x.stroke();
  x.beginPath(); x.moveTo(-1.500, 12); x.lineTo(-1.500, -13); x.lineTo(16.500, -18); x.lineTo(16.500, 8); x.lineWidth = 4; x.stroke(); x.lineWidth = 7; x.beginPath(); x.moveTo(-1.500, -11); x.lineTo(16.500, -16); x.stroke();
});
export const CORAZON = () => pinta('amor', (x) => { x.fillStyle = '#FF5C7F'; x.strokeStyle = '#8E2448'; x.lineWidth = 2.600; x.beginPath(); x.moveTo(0, 17); x.bezierCurveTo(-26, -1, -15, -20, 0, -8); x.bezierCurveTo(15, -20, 26, -1, 0, 17); x.fill(); x.stroke(); });
const PAPEL = ['#FF6B81', '#FFC93C', '#56C1F0', '#8BD450', '#B28DFF', '#FFFFFF'];

/**
 * El aire de una zona, en px de pantalla. e = { W, suelo, k, corre, alfa, noche, cuanto }: `corre` es lo que se ha desplazado el planeta (así los copos giran con él).
 */
export function ambiente(x, tipo, t, e) {
  const { W, suelo, k, noche } = e, A = W + 120 * k, B = suelo + 70 * k, N = (n) => Math.round(n * e.cuanto * entre(W / 390, 1, 2.2)), base = x.globalAlpha;
  const pon = (img, px, py, l, g = 0, a = 1, ex = 1) => {
    if (a <= .01) return; x.save(); x.globalAlpha = base * e.alfa * a; x.translate(px, py); if (g) x.rotate(g); if (ex !== 1) x.scale(ex, 1);
    x.drawImage(img, -l / 2, -l / 2, l, l); x.restore();
  };
  const en = (i, vx, par = 1) => mod(S(i, 1) * A + vx * t * k - e.corre * par, A) - 60 * k,
    cae = (i, vy, alto = B) => mod(S(i, 2) * alto + vy * t * k, alto) - 14 * k, borde = (y, alto = B) => entre((alto - y) / (50 * k), 0, 1);
  const f = {
    nieve() {
      for (let i = 0; i < N(30); i++) {
        const z = .5 + S(i, 3), y = cae(i, 22 + 26 * z);
        pon(z > 1.05 ? COPO() : BOLITA(), en(i, 5 + 8 * z, .7 + .3 * z) + Math.sin(t * .8 + i) * 10 * k, y, (z > 1.05 ? 13 : 9) * z * k, t * .4 * (i % 2 ? 1 : -1), .92 * borde(y));
      }
    },
    hojas() {
      for (let i = 0; i < N(11); i++) {
        const y = cae(i, 20 + 14 * S(i, 3)), u = t * (1 + S(i, 4)) + i;
        pon(HOJA(i % 3), en(i, 14) + Math.sin(u) * 22 * k, y, (13 + 7 * S(i, 5)) * k, Math.sin(u) * 1.1 + i, borde(y), .55 + .45 * Math.abs(Math.cos(u * 1.3)));
      }
    },
    petalos() {
      for (let i = 0; i < N(12); i++) {
        const y = cae(i, 15 + 12 * S(i, 3)), u = t * (.9 + S(i, 4)) + i * 2;
        pon(PETALO(i % 3), en(i, 17) + Math.sin(u) * 18 * k, y, (9 + 6 * S(i, 5)) * k, u * .6, .95 * borde(y), .5 + .5 * Math.abs(Math.cos(u)));
      }
    },
    burbujas() {
      for (let i = 0; i < N(14); i++) {
        const p = mod(S(i, 2) + t * (.05 + .05 * S(i, 3)), 1), l = (6 + 14 * S(i, 4) ** 2) * k * (.7 + .3 * p);
        pon(BURBUJA(), en(i, 0) + Math.sin(t * 1.6 + i * 3) * 7 * k, B - 40 * k - p * (B - 10 * k), l, 0, .9 * entre(p * 8, 0, 1) * entre((1 - p) * 6, 0, 1));
      }
    },
    ascuas() {
      x.globalCompositeOperation = 'lighter'; const g = resplandor('#FF8A2A'), h = resplandor('#FFD36B');
      for (let i = 0; i < N(18); i++) {
        const p = mod(S(i, 2) + t * (.07 + .07 * S(i, 3)), 1);
        pon(i % 3 ? g : h, en(i, 6) + Math.sin(t * 2 + i * 2) * 12 * k * p, suelo + 10 * k - p * suelo * .85, (5 + 6 * S(i, 4)) * k, 0, (1 - p) * entre(p * 9, 0, 1) * (.65 + .35 * Math.sin(t * 7 + i * 5)));
      }
      x.globalCompositeOperation = 'source-over';
    },
    luciernagas() {
      const fuerte = .35 + .65 * noche, g = resplandor('#FFF08A'); x.globalCompositeOperation = 'lighter';
      for (let i = 0; i < N(13); i++) {
        const y = suelo * (.38 + .56 * S(i, 2)) + Math.sin(t * .7 + i * 2.1) * 16 * k;
        pon(g, en(i, 3) + Math.sin(t * .5 + i * 4) * 26 * k, y, (13 + 8 * S(i, 4)) * k, 0, fuerte * (.3 + .7 * entre(Math.sin(t * 1.5 + i * 2.7) * 1.4, 0, 1)));
      }
      x.globalCompositeOperation = 'source-over';
    },
    destellos() {
      for (let i = 0; i < N(13); i++) {
        const c = ['#F3C6FF', '#BFF4FF', '#FFE9C9'][i % 3], q = entre(Math.sin(t * (.9 + S(i, 3)) + i * 5), 0, 1);
        pon(ESTRELLA(c), en(i, 0), suelo * (.2 + .82 * S(i, 2)), (12 + 13 * S(i, 4)) * k * (.5 + .5 * q), 0, q);
      }
    },
    estrellitas() {
      for (let i = 0; i < N(10); i++) {
        const q = entre(Math.sin(t * .8 + i * 3.3) * 1.3, 0, 1);
        pon(ESTRELLA('#FFE39A'), en(i, 5), suelo * (.15 + .75 * S(i, 2)) + Math.sin(t * .6 + i) * 6 * k, (13 + 9 * S(i, 4)) * k * (.5 + .5 * q), .3 * Math.sin(t + i), q);
      }
    },
    semillas() {
      const dia = 1 - noche * .7;
      for (let i = 0; i < N(7); i++) {
        const y = suelo * (.25 + .6 * S(i, 2)) + Math.sin(t * .6 + i * 2) * 20 * k;
        pon(SEMILLA(), en(i, 13 + 8 * S(i, 3)), y, (13 + 5 * S(i, 4)) * k, .35 * Math.sin(t * .9 + i), .9 * dia);
      }
      this.alas(2, dia); if (noche > .5) { x.globalAlpha *= .6; this.luciernagas(); x.globalAlpha = base; }
    },
    mariposas() {
      this.alas(4, 1 - noche);
      if (noche > .3) this.luciernagas(); else for (let i = 0; i < N(4); i++) {
        const y = cae(i, 12); pon(HOJA(1), en(i, 8), y, 9 * k, t + i, .6 * borde(y), Math.cos(t + i));
      }
    },
    alas(n, a) {
      if (a < .05) return;
      for (let i = 0; i < n; i++) {
        const px = en(i + 60, 9) + Math.sin(t * .8 + i * 2) * 30 * k, py = suelo * (.46 + .36 * S(i, 7)) + Math.sin(t * 1.9 + i) * 15 * k,
          ab = .25 + .75 * Math.abs(Math.sin(t * 8 + i * 2)), l = 15 * k;
        for (const d of [1, -1]) {
          x.save(); x.globalAlpha = base * e.alfa * a; x.translate(px, py); x.rotate(.35 * Math.sin(t + i)); x.scale(d * ab, 1);
          x.drawImage(ALA(i % 4), -l * .04, -l / 2, l, l); x.restore();
        }
      }
    },
    gaviotas() {
      const a = 1 - noche * .75; x.save(); x.strokeStyle = '#fff'; x.lineCap = 'round'; x.lineJoin = 'round';
      for (let i = 0; i < 4; i++) {
        const px = en(i + 30, 16 + 6 * S(i, 3), .5), py = suelo * (.16 + .3 * S(i, 5)) + Math.sin(t * .7 + i * 2) * 10 * k, l = (9 + 6 * S(i, 4)) * k,
          q = Math.sin(t * 5 + i * 2) * .5 * (Math.sin(t * .8 + i) > -.2 ? 1 : .15);
        for (const [g, c] of [[4.2, 'rgba(70,90,130,.55)'], [2.4, '#fff']]) {
          x.globalAlpha = base * e.alfa * a; x.lineWidth = g * k * .8; x.strokeStyle = c; x.beginPath(); x.moveTo(px - l, py - l * (.35 + q));
          x.quadraticCurveTo(px - l * .4, py - l * (.55 + q * .4), px, py);
          x.quadraticCurveTo(px + l * .4, py - l * (.55 + q * .4), px + l, py - l * (.35 + q)); x.stroke();
        }
      }
      x.restore();
      for (let i = 0; i < N(7); i++) {
        const q = entre(Math.sin(t * 1.7 + i * 4), 0, 1); pon(ESTRELLA('#E9FBFF'), en(i, 0), suelo - (54 - 16 * S(i, 2)) * k, 11 * k * q, 0, q * a);
      }
    },
    arena() {
      x.save(); x.lineCap = 'round';
      for (let i = 0; i < N(12); i++) {
        const px = en(i, 62 + 40 * S(i, 3)), py = suelo * (.55 + .45 * S(i, 2)) + Math.sin(t + i) * 8 * k, l = (16 + 26 * S(i, 4)) * k;
        x.globalAlpha = base * e.alfa * .5 * (.4 + .6 * Math.sin(t * .8 + i * 2) ** 2); x.strokeStyle = '#FFE9BE'; x.lineWidth = 1.5 * k; x.beginPath();
        x.moveTo(px, py); x.quadraticCurveTo(px + l / 2, py - 5 * k * Math.sin(t * 2 + i), px + l, py); x.stroke();
      }
      x.restore();
    },
    confeti() {
      for (let i = 0; i < N(3); i++) {
        const p = mod(S(i, 2) + t * .035, 1);
        pon(GLOBO(i % 5), en(i + 9, 4) + Math.sin(t + i * 2) * 10 * k, suelo - 40 * k - p * suelo, 34 * k, .12 * Math.sin(t * 1.2 + i), entre(p * 7, 0, 1) * entre((1 - p) * 6, 0, 1));
      }
      x.save();
      for (let i = 0; i < N(16); i++) {
        const y = cae(i, 24 + 16 * S(i, 3)), u = t * (2 + 2 * S(i, 4)) + i, l = (4 + 3 * S(i, 5)) * k; x.setTransform(e.D, 0, 0, e.D, 0, 0);
        x.translate(en(i, 5) + Math.sin(u * .6) * 12 * k, y); x.rotate(u * .7); x.scale(1, .25 + .75 * Math.abs(Math.cos(u)));
        x.globalAlpha = base * e.alfa * .95 * borde(y); x.fillStyle = PAPEL[i % 6]; x.fillRect(-l / 2, -l * .8, l, l * 1.6);
      }
      x.restore();
    },
    azucar() {
      x.save();
      for (let i = 0; i < N(18); i++) {
        const y = cae(i, 17 + 13 * S(i, 3)), l = (7 + 4 * S(i, 5)) * k; x.setTransform(e.D, 0, 0, e.D, 0, 0);
        x.translate(en(i, 4) + Math.sin(t + i) * 9 * k, y); x.rotate(i + t * .7 * (i % 2 ? 1 : -1)); x.globalAlpha = base * e.alfa * .95 * borde(y);
        x.fillStyle = PAPEL[i % 6]; x.beginPath(); redondo(x, -l / 2, -1.7 * k, l, 3.4 * k, 1.7 * k); x.fill();
      }
      x.restore();
    },
    luces() {
      x.globalCompositeOperation = 'lighter'; const g = resplandor('#5CF0FF'), h = resplandor('#C9A6FF');
      for (let i = 0; i < N(14); i++) {
        const p = mod(S(i, 2) + t * (.06 + .05 * S(i, 3)), 1), l = (7 + 6 * S(i, 4)) * k;
        pon(i % 3 ? g : h, en(i, 0), suelo - p * suelo * .8, l, 0, (.45 + .5 * noche) * entre(p * 6, 0, 1) * (1 - p));
      }
      x.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 2; i++) {
        const px = en(i + 40, (i ? -1 : 1) * 46, .6), py = suelo * (.2 + .16 * i); pon(h, px, py, 15 * k, 0, .8);
        pon(g, px - (i ? -1 : 1) * 7 * k, py, 24 * k, 0, .5, 1.6);
      }
    },
    polvo() {
      for (let i = 0; i < N(8); i++) pon(BOLITA(), en(i, 3), suelo * (.35 + .62 * S(i, 2)) + Math.sin(t * .5 + i) * 9 * k, (2.5 + 2 * S(i, 4)) * k, 0, .35 + .3 * Math.sin(t * .9 + i * 3));
    },
  };
  f[tipo]?.call(f); x.globalAlpha = base;
}

/** Lo que se mueve en un edificio o en una decoración. El origen de x es la esquina de arriba a la izquierda del dibujo y la unidad, sus px. */
export function efectos(x, lista, t, noche, alfa = 1) {
  for (const [q, a, b, r] of lista) {
    if (q === 'humo') {
      const g = resplandor('#FFFFFF');
      for (let i = 0; i < 5; i++) {
        const p = mod(t / 4.6 + i / 5, 1), l = 20 + p * 52; x.globalAlpha = alfa * .62 * (1 - p) * entre(p * 7, 0, 1) * (1 - .55 * noche);
        x.drawImage(g, a + p * p * 46 + Math.sin(p * 6 + i) * 6 - l / 2, b - p * 104 - l / 2, l, l);
      }
    }
    if (q === 'llama') {
      x.globalCompositeOperation = 'lighter'; const l = 58 + 10 * Math.sin(t * 9 + a) + 6 * Math.sin(t * 17 + b);
      x.globalAlpha = alfa * (.34 + .5 * noche); x.drawImage(resplandor('#FF9A3D'), a - l / 2, b - l / 2, l, l);
      x.globalCompositeOperation = 'source-over';
    }
    if (q === 'baliza') {
      const p = mod(t / 1.7 + a * .13, 1), o = p < .5 ? Math.sin(p * TAU) : 0;
      if (o > .02) {
        x.globalCompositeOperation = 'lighter'; x.globalAlpha = alfa * o * (.6 + .4 * noche); x.drawImage(resplandor('#FF6A5A'), a - 26, b - 26, 52, 52);
        x.globalCompositeOperation = 'source-over';
      }
    }
    if (q === 'agua') for (let i = 0; i < 7; i++) {
      const p = mod(t * .8 + i / 7, 1), l = 7 * (1 - p) + 3; x.globalAlpha = alfa * .85 * (1 - p);
      x.drawImage(BOLITA(), a + Math.sin(i * 5) * 34 * (.4 + p) - l, b - Math.sin(p * 3.1) * 22 - l, l * 2, l * 2);
    }
    if (q === 'burbuja') for (let i = 0; i < 6; i++) {
      const p = mod(t * .16 + i / 6, 1), l = 9 + 13 * S(i, 8); x.globalAlpha = alfa * .9 * entre(p * 8, 0, 1) * (1 - p);
      x.drawImage(BURBUJA(), a + Math.sin(t * 1.4 + i * 2) * 14 + (S(i, 9) - .5) * 70 - l / 2, b - p * 130 - l / 2, l, l);
    }
    if (q === 'aliento') {
      const p = mod(t / 8.5, 1) * 8.5;
      if (p < 1.3) {
        x.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 9; i++) {
          const u = entre(p * 1.5 - i * .09, 0, 1); if (u <= 0 || u >= 1) continue; const l = 16 + u * 62; x.globalAlpha = alfa * (1 - u) * .85;
          x.drawImage(resplandor(i % 2 ? '#FFC24A' : '#FF7A2E'), a - u * 118 - l / 2, b + 6 + u * 24 + Math.sin(i * 3) * 9 * u - l / 2, l, l);
        }
        x.globalCompositeOperation = 'source-over';
      }
    }
    if (q === 'noria') {
      x.globalCompositeOperation = 'lighter'; const n = 22;
      for (let i = 0; i < n; i++) {
        const an = i / n * TAU, on = (Math.sin(t * 3 - i * TAU / n * 3) + 1) / 2, l = 24 + 12 * on;
        x.globalAlpha = alfa * (.10 + .85 * noche) * (.3 + .7 * on);
        x.drawImage(resplandor(['#FFD86B', '#FF8FB8', '#8FE3FF'][i % 3]), a + Math.cos(an) * r - l / 2, b + Math.sin(an) * r - l / 2, l, l);
      }
      x.globalCompositeOperation = 'source-over';
    }
    if (q === 'haz') {
      const c = Math.cos(t * .85), o = Math.abs(c), l = 90 + 420 * o, h = 26 + 96 * o; x.globalCompositeOperation = 'lighter';
      for (const d of [1, -1]) {
        x.save(); x.translate(a, b); x.scale(d, 1); x.globalAlpha = alfa * (.10 + .62 * noche) * (d * c > 0 ? 1 : .55) * o;
        x.drawImage(RAYO(), 0, -h / 2, l, h); x.restore();
      }
      const g = 90 + 60 * (1 - o); x.globalAlpha = alfa * (.25 + .6 * noche); x.drawImage(resplandor('#FFE79A'), a - g / 2, b - g / 2, g, g);
      x.globalCompositeOperation = 'source-over';
    }
  }
  x.globalAlpha = 1;
}
let rayo = null;
function RAYO() {
  if (rayo) return rayo; rayo = lienzo(256, 128); const x = rayo.getContext('2d');
  for (let y = 0; y < 128; y++) {
    const v = Math.abs(y - 63.5) / 63.5;
    for (let i = 0; i < 64; i++) {
      const u = i / 63, ab = .08 + .92 * u, q = v < ab ? (1 - v / ab) ** .7 : 0; if (q <= 0) continue;
      x.fillStyle = `rgba(255,236,160,${(q * (1 - u) ** 1.3).toFixed(3)})`; x.fillRect(i * 4, y, 4, 1);
    }
  }
  return rayo;
}

/** Nubes de cerca: van más despacio que el planeta, así parecen lejos. */
export function nubes(x, t, { W, suelo, k, corre, alfa, luz }) {
  if (alfa < .02) return; const L = W + 380 * k;
  for (let i = 0; i < Math.round(5 * entre(W / 390, 1, 2)); i++) {
    const f = ficha('nube-' + (i % 3 + 1), 1); if (!f.img) continue;
    const z = .45 + .55 * S(i, 21), w = (i % 3 === 2 ? 74 : 128) * z * k, h = w * f.img.height / f.img.width; x.globalAlpha = alfa * (.55 + .4 * z) * luz;
    x.drawImage(f.img, mod(S(i, 22) * L + t * (3 + 5 * z) * k - corre * .22 * z, L) - 190 * k, suelo * (.10 + .46 * S(i, 23)), w, h);
  }
  x.globalAlpha = 1;
}
/** Una estrella fugaz de vez en cuando (más de noche). */
export function fugaz(x, t, W, alto, k, alfa) {
  const T = 9, n = Math.floor(t / T), p = (t - n * T) / 1.1; if (p > 1 || alfa < .05) return;
  const d = S(n, 41) < .5 ? 1 : -1, x0 = W * (d > 0 ? .08 + .5 * S(n, 42) : .92 - .5 * S(n, 42)), y0 = alto * (.05 + .3 * S(n, 43)), l = 150 * k,
    px = x0 + d * p * l, py = y0 + p * l * .42, c = 70 * k * Math.sin(p * Math.PI);
  x.save(); x.globalAlpha = alfa * Math.sin(p * Math.PI); const g = x.createLinearGradient(px - d * c, py - c * .42, px, py);
  g.addColorStop(0, 'rgba(190,220,255,0)'); g.addColorStop(1, '#fff'); x.strokeStyle = g; x.lineWidth = 2.6 * k; x.lineCap = 'round'; x.beginPath();
  x.moveTo(px - d * c, py - c * .42); x.lineTo(px, py); x.stroke(); x.drawImage(ESTRELLA(), px - 9 * k, py - 9 * k, 18 * k, 18 * k); x.restore();
}
export { S as azarDe, PAPEL };
