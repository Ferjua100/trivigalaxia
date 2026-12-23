// Áreas y perímetros en cuadrícula, coordenadas, cubos apilados y laberintos.
import { C, P, azar, circ, fallo, g, linea, mover, n, pinta, poli, rect, svg, texto } from './_trazo.mjs';

// ---------- Áreas ----------
/** Área y perímetro de una figura de cuadritos ('110/111'). */
export function mide(filas) {
  const hay = (x, y) => filas[y]?.[x] === '1'; let area = 0; let perimetro = 0;
  filas.forEach((f, y) => [...f].forEach((_, x) => { if (hay(x, y)) { area++; perimetro += [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => !hay(x + a, y + b)).length; } }));
  return { area, perimetro };
}
const cota = (x1, y1, x2, y2, t, dx, dy) => {
  const v = x1 === x2; const pt = (x, y, a) => mover(P('M-9 12L0 0L9 12', pinta('none', 4)), x, y, 1, a);
  return [linea(x1, y1, x2, y2, 4), pt(x1, y1, v ? 0 : -90), pt(x2, y2, v ? 180 : 90), texto(t, (x1 + x2) / 2 + dx, (y1 + y2) / 2 + dy, 36)];
};
const cuadricula = {
  id: 'cuadricula',
  help: '`cuadricula:AxB` (A de ancho y B de alto, de 1 a 12): rectángulo de cuadritos para contar su área o su perímetro. `cuadricula:AxB:cm` y `:m` lo dibujan SIN cuadritos y con las medidas escritas (hasta 99); con `:agua` detrás (`cuadricula:50x25:m:agua`), en azul, para piscinas. `cuadricula:AxB:cuadros-cm`, con las dos cosas. Forma libre por filas: `cuadricula:110/111/100` (1 = pintado; todas las filas igual de largas).',
  list: () => ['3x2', '4x3', '5x4', '6x2', '5x5', '8x3', '10x6', '4x3:cm', '7x5:m', '12x8:cm', '5x3:cuadros-cm', '100/111', '110/110/111', '010/111/010', '1111/1001/1111', '1110/0111', '11/01/11', '1000/1100/1110/1111'],
  names: () => 'Figura en una cuadrícula',
  render(params) {
    const [q, modo, agua, sobra] = String(params).split(':'); const rx = /^(\d{1,2})x(\d{1,2})$/.exec(q);
    if (sobra !== undefined || (agua !== undefined && !(agua === 'agua' && ['cm', 'm'].includes(modo))) || (modo !== undefined && !(rx && ['cm', 'm', 'cuadros-cm'].includes(modo)))) fallo('cuadricula', params, 'detrás de AxB puede ir cm, m o cuadros-cm');
    if (modo === 'cm' || modo === 'm') {
      const a = Number(rx[1]); const b = Number(rx[2]); if (!a || !b) fallo('cuadricula', params, 'las medidas van de 1 a 99');
      const k = Math.min(330 / a, 250 / b); const w = Math.max(60, a * k); const h = Math.max(50, b * k);
      return svg(w + 150, h + 80, [rect(8, 8, w, h, pinta(agua ? C.agua : C.lima, 8)), cota(8, h + 30, w + 8, h + 30, `${a} ${modo}`, 0, 30), cota(w + 30, 8, w + 30, h + 8, `${b} ${modo}`, 62, 0)]);
    }
    const filas = rx ? Array.from({ length: Number(rx[2]) }, () => '1'.repeat(Number(rx[1]))) : q.split('/');
    const W = filas[0]?.length ?? 0; const H = filas.length;
    if (!W || W > 12 || H > 12 || filas.some((f) => f.length !== W || !/^[01]+$/.test(f)) || !filas.join('').includes('1')) fallo('cuadricula', params, 'de 1x1 a 12x12, o filas de unos y ceros igual de largas');
    const T = Math.min(56, 440 / (W + 2)); const s = []; const X = (x) => 6 + (x + 1) * T; const Y = (y) => 6 + (y + 1) * T; const hay = (x, y) => filas[y]?.[x] === '1';
    s.push(rect(6, 6, (W + 2) * T, (H + 2) * T, { fill: '#fff' }));
    filas.forEach((f, y) => [...f].forEach((c, x) => { if (c === '1') s.push(rect(X(x), Y(y), T, T, { fill: C.lima })); }));
    let rejilla = ''; for (let x = -1; x <= W + 1; x++) rejilla += `M${n(X(x))} 6V${n(Y(H + 1))}`; for (let y = -1; y <= H + 1; y++) rejilla += `M6 ${n(Y(y))}H${n(X(W + 1))}`;
    s.push(P(rejilla, { stroke: '#8E95BD', strokeWidth: 3, fill: 'none' }));
    let borde = ''; filas.forEach((f, y) => [...f].forEach((c, x) => {
      if (c !== '1') return;
      if (!hay(x, y - 1)) borde += `M${n(X(x))} ${n(Y(y))}h${n(T)}`; if (!hay(x, y + 1)) borde += `M${n(X(x))} ${n(Y(y + 1))}h${n(T)}`;
      if (!hay(x - 1, y)) borde += `M${n(X(x))} ${n(Y(y))}v${n(T)}`; if (!hay(x + 1, y)) borde += `M${n(X(x + 1))} ${n(Y(y))}v${n(T)}`;
    }));
    s.push(P(borde, pinta('none', 7))); const w = (W + 2) * T + 12; const h = (H + 2) * T + 12;
    if (modo) { s.push(cota(X(0), h + 12, X(W), h + 12, `${W} cm`, 0, 30), cota(w + 12, Y(0), w + 12, Y(H), `${H} cm`, 58, 0)); return svg(w + 130, h + 66, s); }
    return svg(w, h, s);
  },
};

// ---------- Coordenadas ----------
const SITIOS = {
  punto: () => circ(0, 0, 17, { fill: C.senal, stroke: '#fff', strokeWidth: 4 }),
  estrella: () => poli(Array.from({ length: 10 }, (_, i) => [Math.sin((i * 36 * Math.PI) / 180) * (i % 2 ? 11 : 24), -Math.cos((i * 36 * Math.PI) / 180) * (i % 2 ? 11 : 24)]), pinta(C.amarillo, 4)),
  casa: () => [rect(-16, -6, 32, 26, pinta(C.crema, 4)), poli([[-23, -4], [0, -25], [23, -4]], pinta(C.rojo, 4)), rect(-5, 6, 10, 14, { fill: C.marron })],
  arbol: () => [rect(-5, 6, 10, 17, pinta(C.marron, 3)), circ(0, -5, 17, pinta(C.verde, 4))],
  tesoro: () => [rect(-21, -4, 42, 24, pinta(C.marron, 4), 3), P('M-21-4C-21-24 21-24 21-4Z', pinta(C.dorado, 4)), circ(0, 0, 6, pinta(C.amarillo, 3))],
  barco: () => [P('M-23 6H23L14 21H-14Z', pinta(C.azul, 4)), P('M0 4V-24L18 0H0', pinta(C.blanco, 4))],
};
const coordenadas = {
  id: 'coordenadas',
  help: '`coordenadas:3,4` pone un punto en (3, 4) en un plano de 0 a 6. Con negativos (`coordenadas:-3,2`) salen los cuatro cuadrantes, de −5 a 5. Varias cosas con `+`: `coordenadas:casa=1,5+arbol=4,2+a=3,3`; cada una es punto, estrella, casa, arbol, tesoro, barco o una letra de la a a la h (punto con su letra). Juego de casillas, con letras en las columnas: `coordenadas:tablero:c4+tesoro=e2` (columnas a-f, filas 1-6).',
  list: () => ['3,4', '5,2', '1,6', '0,3', '-3,2', '-2,-4', '4,-1', 'a=2,5+b=5,2+c=1,1+d=4,4', 'casa=1,5+arbol=4,2+tesoro=5,5', 'tablero:c4', 'tablero:tesoro=e2', 'tablero:casa=b5+barco=d3+arbol=f1'],
  names: () => 'Plano con coordenadas',
  render(params) {
    const tablero = params.startsWith('tablero:'); const cosas = [];
    for (const t of params.slice(tablero ? 8 : 0).split('+')) {
      const m = /^(?:([a-z]+)=)?(?:(-?\d),(-?\d)|([a-f])([1-6]))$/.exec(t);
      if (!m || (tablero ? !m[4] : !m[2]) || (m[1] && !Object.hasOwn(SITIOS, m[1]) && !/^[a-h]$/.test(m[1]))) fallo('coordenadas', params, `no entiendo «${t}»; mira la sintaxis`);
      cosas.push({ que: m[1] ?? 'punto', x: tablero ? m[4].charCodeAt(0) - 97 : Number(m[2]), y: tablero ? Number(m[5]) - 1 : Number(m[3]) });
    }
    if (new Set(cosas.map((c) => `${c.x},${c.y}`)).size !== cosas.length || cosas.length > 8) fallo('coordenadas', params, 'dos cosas en el mismo sitio, o más de 8');
    const s = []; const T = 56;
    const pon = (c, x, y) => mover(c.que.length === 1 ? [circ(0, 0, 21, { fill: C.senal, stroke: '#fff', strokeWidth: 4 }), texto(c.que.toUpperCase(), 0, 0, 30, { color: '#fff' })] : SITIOS[c.que](), x, y, 1);
    if (tablero) {
      for (let y = 0; y < 6; y++) { s.push(texto(String(y + 1), 24, 26 + (5 - y) * T, 32)); for (let x = 0; x < 6; x++) s.push(rect(50 + x * T, (5 - y) * T + 5, T, T, pinta((x + y) % 2 ? '#fff' : '#E6F5D5', 3, '#7C93A8'))); }
      for (let x = 0; x < 6; x++) s.push(texto('ABCDEF'[x], 50 + (x + 0.5) * T, 364, 32));
      return svg(394, 386, [s, rect(50, 5, 6 * T, 6 * T, pinta('none', 5)), cosas.map((c) => pon(c, 50 + (c.x + 0.5) * T, 5 + (5.5 - c.y) * T))]);
    }
    const neg = cosas.some((c) => c.x < 0 || c.y < 0); const [min, max] = neg ? [-5, 5] : [0, 6];
    if (cosas.some((c) => c.x < min || c.x > max || c.y < min || c.y > max)) fallo('coordenadas', params, neg ? 'con negativos, de −5 a 5' : 'de 0 a 6');
    const K = neg ? 40 : 56; const o = neg ? 26 : 62; const X = (v) => o + (v - min) * K; const L = X(max) + 26; const Y = (v) => L - X(v);
    let rej = ''; for (let i = min; i <= max; i++) rej += `M${X(i)} ${Y(max)}V${Y(min)}M${X(min)} ${Y(i)}H${X(max)}`;
    const punta = (x, y, a) => mover(P('M-9 13L0 0L9 13', pinta('none', 6)), x, y, 1, a);
    s.push(P(rej, { stroke: '#B9BFDB', strokeWidth: 3, fill: 'none' }), linea(X(neg ? min : 0) - (neg ? 14 : 0), Y(0), L - 6, Y(0), 6), linea(X(0), Y(min) + (neg ? 14 : 0), X(0), 6, 6), punta(L - 5, Y(0), 90), punta(X(0), 5, 0));
    for (let i = min; i <= max; i++) { const t = neg ? 22 : 30; if (i || !neg) s.push(texto(String(i), X(i) - (neg && i < 0 ? 4 : 0), Y(0) + (neg ? 18 : 36), t)); if (i || !neg) s.push(texto(String(i), X(0) - (neg ? 9 : 24), Y(i), t, { ancla: 'd' })); }
    return svg(L, L, [s, cosas.map((c) => pon(c, X(c.x), Y(c.y)))]);
  },
};

// ---------- Cubos apilados ----------
/** Primera torre (o hueco) cuya cara de arriba no se ve porque la tapan las de delante, o null. */
export function tapada(alt) {
  const v = (x, y) => alt[y]?.[x] ?? 0;
  for (let y = 0; y < alt.length; y++) for (let x = 0; x < alt[y].length; x++) {
    let izq = false; let der = false; const h = alt[y][x];
    for (let d = 0; d < 6; d++) { if (d && v(x + d, y + d) >= h + d) izq = der = true; if (v(x + d + 1, y + d) > h + d) der = true; if (v(x + d, y + d + 1) > h + d) izq = true; }
    if (izq && der) return [y + 1, x + 1];
  }
  return null;
}
const cubos = {
  id: 'cubos',
  help: '`cubos:321/210/100`: alturas de cada torre, vistas desde arriba; la primera fila es la del fondo y la primera columna la de la izquierda (hasta 5×5, alturas de 0 a 5). El total es la suma. No vale si una torre tapa del todo a otra (se avisa), para que se puedan contar.',
  list: () => ['1', '11', '2', '21', '111', '11/11', '22/11', '31/11', '321', '221/110', '222/111', '321/211/100', '333/222/111', '21/10', '2222'],
  names: (p) => { const t = [...p].reduce((s, c) => s + (Number(c) || 0), 0); return `${t} ${t === 1 ? 'cubo' : 'cubos'}`; },
  render(params) {
    const f = String(params).split('/'); const W = f[0].length;
    if (f.length > 5 || W > 5 || !W || f.some((x) => x.length !== W || !/^[0-5]+$/.test(x)) || !/[1-5]/.test(params)) fallo('cubos', params, 'hasta 5×5 torres de 0 a 5');
    const alt = f.map((x) => [...x].map(Number));
    if (tapada(alt)) fallo('cubos', params, `la torre de la fila ${tapada(alt)[0]}, columna ${tapada(alt)[1]} queda tapada`);
    const a = 52; const b = 30; const H = 60; const caras = []; const pt = (x, y, z) => [(x - y) * a, (x + y) * b - z * H];
    const col = [['#FFE07A', '#FFC02E', '#E89A1C'], ['#A9D3FF', '#5C9BFA', '#3570DE'], ['#B4EDB4', '#62C96D', '#3A9F4D'], ['#FFC1DA', '#FF86B5', '#DE5A92'], ['#D8C7FF', '#A17DF5', '#7650DB']];
    alt.forEach((r, y) => r.forEach((h, x) => { for (let z = 0; z < h; z++) {
      const c = col[z];
      caras.push([[pt(x, y, z + 1), pt(x + 1, y, z + 1), pt(x + 1, y + 1, z + 1), pt(x, y + 1, z + 1)], c[0]], [[pt(x, y + 1, z + 1), pt(x + 1, y + 1, z + 1), pt(x + 1, y + 1, z), pt(x, y + 1, z)], c[1]], [[pt(x + 1, y, z + 1), pt(x + 1, y + 1, z + 1), pt(x + 1, y + 1, z), pt(x + 1, y, z)], c[2]]);
    } }));
    const t = caras.flatMap((c) => c[0]); const x0 = Math.min(...t.map((p) => p[0])) - 6; const y0 = Math.min(...t.map((p) => p[1])) - 6; const w = Math.max(...t.map((p) => p[0])) - x0 + 6; const h = Math.max(...t.map((p) => p[1])) - y0 + 6;
    return svg(w, h, g(caras.map(([p, c]) => poli(p, pinta(c, 5))), { transform: `translate(${n(-x0)} ${n(-y0)})` }));
  },
};

// ---------- Laberinto ----------
/** Tres entradas (A, B, C) y una sola que llega al queso. Los caminos de las tres no se tocan. */
export function laberinto(buena, semilla) {
  const N = 9; const M = 7; const r = azar(semilla * 131 + 'abc'.indexOf(buena) * 17 + 3);
  const puertas = [[0, 1], [0, 3], [0, 5]]; const meta = [N - 1, 3];
  for (let intento = 0; ; intento++) {
    const de = Array.from({ length: M }, () => Array(N).fill(-1)); const pasos = new Set(); const frentes = puertas.map(([x, y], i) => { de[y][x] = i; return [[x, y]]; });
    // Crecen los tres a la vez, sin mezclarse, hasta llenar la cuadrícula.
    let vivos = true;
    while (vivos) {
      vivos = false;
      for (let i = 0; i < 3; i++) for (let v = 0; v < 2; v++) while (frentes[i].length) {
        const k = r() < 0.8 ? frentes[i].length - 1 : Math.floor(r() * frentes[i].length); const [x, y] = frentes[i][k];
        const op = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a, y + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < M && de[b][a] === -1);
        if (!op.length) { frentes[i].splice(k, 1); continue; }
        const [a, b] = op[Math.floor(r() * op.length)]; de[b][a] = i; pasos.add(`${x},${y}>${a},${b}`); pasos.add(`${a},${b}>${x},${y}`); frentes[i].push([a, b]); vivos = true; break;
      }
    }
    const tam = [0, 1, 2].map((i) => de.flat().filter((v) => v === i).length);
    if (de[meta[1]][meta[0]] === 'abc'.indexOf(buena) && Math.min(...tam) >= 12) return { N, M, puertas, meta, pasos, de };
    if (intento > 5000) throw new Error('No sale el laberinto');
  }
}
const lab = {
  id: 'laberinto',
  help: '`laberinto:a:K`, `laberinto:b:K` o `laberinto:c:K` (K de 1 a 50): tres entradas A, B y C, y SOLO la indicada llega al queso. La K cambia el dibujo.',
  list: () => ['a:1', 'b:1', 'c:1', 'a:2', 'b:2', 'c:2'],
  names: () => 'Laberinto con tres entradas',
  render(params) {
    const m = /^([abc]):(\d{1,2})$/.exec(params); if (!m || !(Number(m[2]) >= 1 && Number(m[2]) <= 50)) fallo('laberinto', params, 'es a, b o c, y un número de 1 a 50');
    const { N, M, puertas, meta, pasos } = laberinto(m[1], Number(m[2])); const T = 48; const X = (x) => 62 + x * T; const Y = (y) => 10 + y * T; let d = '';
    for (let y = 0; y < M; y++) for (let x = 0; x < N; x++) {
      if (x === 0 && !puertas.some((p) => p[1] === y)) d += `M${X(0)} ${Y(y)}v${T}`;
      if (x === N - 1) d += `M${X(N)} ${Y(y)}v${T}`; else if (!pasos.has(`${x},${y}>${x + 1},${y}`)) d += `M${X(x + 1)} ${Y(y)}v${T}`;
      if (y === 0) d += `M${X(x)} ${Y(0)}h${T}`; if (y === M - 1) d += `M${X(x)} ${Y(M)}h${T}`; else if (!pasos.has(`${x},${y}>${x},${y + 1}`)) d += `M${X(x)} ${Y(y + 1)}h${T}`;
    }
    return svg(X(N) + 10, Y(M) + 10, [rect(X(0), Y(0), N * T, M * T, { fill: '#F0FBE4' }), P(d, pinta('none', 8, C.verdeOsc)),
      puertas.map(([, y], i) => [circ(32, Y(y) + T / 2, 23, { fill: [C.azul, C.senal, C.morado][i] }), texto('ABC'[i], 32, Y(y) + T / 2, 34, { color: '#fff' })]),
      mover([P('M-17 13V-1L13-15C19-12 19-4 17-1V13Z', pinta(C.amarillo, 4)), P('M-17-1H17', pinta('none', 4)), circ(-6, 6, 3.5, { fill: C.dorado }), circ(7, 7, 3, { fill: C.dorado })], X(meta[0]) + T / 2 - 2, Y(meta[1]) + T / 2 + 1, 1.15)]);
  },
};
export const familias = [cuadricula, coordenadas, cubos, lab];
