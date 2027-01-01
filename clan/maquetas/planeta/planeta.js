// MAQUETA · El planeta del clan, dibujado con las piezas pintadas para el dueño (copia de ../../../planeta/piezas). La forma de curvar la tira en rebanadas sale de la prueba de esa carpeta
// (planeta/maqueta/prueba2.html): aquí solo se mete en las pantallas del clan. El planeta de verdad y su contrato se hacen allí.
const B = new URL('./piezas/', import.meta.url).href, mem = {};
const img = (n) => mem[n] ??= new Promise((r) => { const i = new Image(); i.onload = () => r(mem[n] = i); i.onerror = () => { console.log('falta', n); r(mem[n] = null); }; i.src = B + n + '.webp'; });
const Z = [['pradera', ['d-molino', 'd-robot', 'd-tulipanes', 'm-perrito']], ['bosque', ['d-setas-luz', 'd-elefante', 'd-hamaca', 'm-zorro']], ['playa', ['d-castillo-arena', 'd-sombrilla', 'd-ancla', 'm-tortuga']], ['nieve', ['d-muneco-nieve', 'd-abeto', 'd-bola-nieve', 'm-pinguino']],
  ['otono', ['d-libro-rosa', 'd-espantapajaros', 'd-calabaza', 'm-erizo']], ['jardin', ['d-caballo-ajedrez', 'd-arco-rosas', 'd-fuente', 'm-unicornio']], ['desierto', ['d-piramide', 'd-dado', 'd-globo-atado', 'm-triceratops']], ['feria', ['d-carro-globos', 'd-caballito', 'd-carrito-helados', 'm-hamster']],
  ['volcan', ['d-antorcha', 'd-caldero', 'd-dino', 'm-loro']], ['cristal', ['d-bombilla', 'd-reloj-arena', 'd-sistema-solar', 'm-ballena']], ['jungla', ['d-dino', 'd-cofre-loro', 'd-puente', 'm-loro']], ['nubes', ['d-pilar-estrella', 'd-escalera-estrella', 'd-caballo-alado', 'm-nube']],
  ['mar', ['d-fuente-ballena', 'd-cofre-loro', 'd-ancla', 'm-rana']], ['dulces', ['d-helado', 'd-casa-jengibre', 'd-tetera', 'm-conejo']], ['futuro', ['d-perro-robot', 'd-robot', 'd-eolico', 'm-alien']]];
export const ZONAS = Z.map((z) => z[0]);
const CASAS = ['casa-seta', 'casa-tejado', 'casa-barco', 'casa-magdalena', 'casa-capsula', 'casa-caracol', 'casa-libro', 'casa-iglu'];
const etapa = (i, n) => Math.max(1, Math.min(3, n < 4 ? 1 : n < 8 ? (i < n / 2 ? 2 : 1) : i < n * .7 ? 3 : 2));
async function lienzo(W, H) {
  const D = Math.min(3, devicePixelRatio || 1), c = document.createElement('canvas'); c.width = W * D; c.height = H * D; c.style.cssText = `display:block;width:100%;height:100%;object-fit:cover`; const x = c.getContext('2d'); x.scale(D, D); x.imageSmoothingQuality = 'high';
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0B0D38'); g.addColorStop(.5, '#241F6E'); g.addColorStop(1, '#4B2F96'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (const [a, b, rr, cc] of [[.15, .2, .5, 'rgba(34,211,238,.20)'], [.9, .75, .6, 'rgba(255,90,200,.20)'], [.8, .1, .4, 'rgba(120,90,255,.3)']]) { const e = x.createRadialGradient(W * a, H * b, 0, W * a, H * b, Math.max(W, H) * rr); e.addColorStop(0, cc); e.addColorStop(1, 'transparent'); x.fillStyle = e; x.fillRect(0, 0, W, H); }
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; x.fillStyle = '#fff'; for (let i = 0; i < 110; i++) { x.globalAlpha = .25 + .7 * r(); x.beginPath(); x.arc(r() * W, r() * H, r() ** 3 * 1.5 + .3, 0, 7); x.fill(); } x.globalAlpha = 1;
  const tira = (t, R, ancho, esc, ini, ang, f = .09) => { const im = mem['t-' + t], fin = ini + ancho / esc, n = Math.ceil(ancho / 1.2), paso = (fin - ini) / n; for (let i = 0; i < n; i++) { const u = (i + .5) / n; x.save(); x.globalAlpha = f ? Math.min(1, u / f, (1 - u) / f) : 1; x.rotate(ang + (u - .5) * ancho / R); x.drawImage(im, (ini + i * paso) % 1950, 0, paso + 1.5, 505, -paso * esc / 2 - .4, -R - 360 * esc, (paso + 1.5) * esc + .8, 505 * esc); x.restore(); } };
  const pieza = (n, R, ang, alto, baja = 0) => { const i = mem[n]; if (!i) return; const w = alto * i.width / i.height; x.save(); x.rotate(ang); x.drawImage(i, -w / 2, -R - alto + baja, w, alto); x.restore(); };
  const suelta = (n, px, py, alto) => { const i = mem[n], w = alto * i.width / i.height; x.drawImage(i, px - w / 2, py - alto / 2, w, alto); };
  const luna = (px, py, R, casas) => { x.save(); x.translate(px, py); x.drawImage(mem['s-luna'], -R * 1.27, -R * 1.27, R * 2.54, R * 2.54); casas.forEach((n, k) => pieza(n, R * .93, k * 2 * Math.PI / casas.length - .3, R * .86, 3)); x.restore(); };
  const halo = (R, a, b = .55) => { const h = x.createRadialGradient(0, 0, R - 20, 0, 0, R + a); h.addColorStop(0, `rgba(150,225,255,${b})`); h.addColorStop(1, 'rgba(150,225,255,0)'); x.fillStyle = h; x.beginPath(); x.arc(0, 0, R + a, 0, 7); x.fill(); };
  const hueco = (R, ang, alto, baja, lleno) => { x.save(); x.rotate(ang); x.translate(0, -R + baja); const w = alto * .62; x.beginPath(); x.ellipse(0, 0, w, w * .34, 0, 0, 7); x.fillStyle = lleno ? 'rgba(255,209,102,.40)' : 'rgba(255,255,255,.30)'; x.fill(); x.lineWidth = 2.4; x.setLineDash(lleno ? [] : [7, 5]); x.strokeStyle = lleno ? '#FFD166' : '#fff'; x.stroke(); x.setLineDash([]); if (!lleno) { x.lineWidth = 4; x.lineCap = 'round'; x.beginPath(); x.moveTo(-8, -alto * .34); x.lineTo(8, -alto * .34); x.moveTo(0, -alto * .34 - 8); x.lineTo(0, -alto * .34 + 8); x.strokeStyle = '#3B2FB0'; x.beginPath(); x.arc(0, -alto * .34, 15, 0, 7); x.fillStyle = '#FFD166'; x.fill(); x.lineWidth = 3.6; x.beginPath(); x.moveTo(-7, -alto * .34); x.lineTo(7, -alto * .34); x.moveTo(0, -alto * .34 - 7); x.lineTo(0, -alto * .34 + 7); x.stroke(); } x.restore(); };
  return { c, x, r, tira, pieza, suelta, luna, halo, hueco };
}
/** El planeta entero: n zonas abiertas (1-15). */
export async function entero(W, H, { n = 9, giro = 0, cx = .5, cy = .5, radio = null, cielo = true, luna: conLuna = true } = {}) {
  const zz = Z.slice(0, n); await Promise.all([...zz.flatMap((z, i) => ['t-' + z[0], `ed-${z[0]}-${etapa(i, n)}`]), 'nucleo', 's-luna', 's-isla', 's-estacion', 's-cometa', 's-ballena', 's-globo', ...CASAS].map(img));
  const { c, x, tira, pieza, suelta, luna, halo, r } = await lienzo(W, H), T = Math.min(W, H), RB = radio ?? T * .27, R = RB * (.42 + .58 * Math.min(1, n / 15)), paso = 2 * Math.PI / n, L = R * paso, esc = RB / 118 * .17 * (.78 + .22 * n / 15) * 1.12;
  const an = (ini, fin) => { x.save(); x.translate(W * cx, H * cy); x.rotate(-.28); x.beginPath(); x.ellipse(0, 0, R * 1.95, R * .48, 0, ini, fin); x.lineWidth = R * .1; x.strokeStyle = 'rgba(255,214,120,.6)'; x.stroke(); x.lineWidth = R * .014; x.strokeStyle = '#FFF6CF'; x.stroke(); x.restore(); };
  if (n >= 12) an(Math.PI, 2 * Math.PI); x.save(); x.translate(W * cx, H * cy); halo(R, R * .95 + 12, .6); const rn = R - 126 * esc; x.save(); x.beginPath(); x.arc(0, 0, rn + 3, 0, 7); x.clip(); x.drawImage(mem.nucleo, -rn * 1.03, -rn * 1.03, 2.06 * rn, 2.06 * rn); x.restore();
  zz.forEach((z, k) => tira(z[0], R, L * 1.22, esc, 470, (k + giro) * paso)); zz.forEach((z, k) => pieza(`ed-${z[0]}-${etapa(k, n)}`, R, (k + giro) * paso, Math.min(L * 1.55, R * .95, RB * .78), R * .02 - 6 * esc)); x.restore(); if (n >= 12) an(0, Math.PI);
  if (conLuna) luna(W * cx + Math.min(RB * 1.42, W * .39), H * cy - Math.min(RB * 1.42, H * .33), RB * .25, CASAS.slice(0, 6));
  if (cielo) { if (n >= 5) suelta('s-isla', W * cx - Math.min(RB * 1.45, W * .4), H * cy - Math.min(RB * 1.4, H * .34), RB * .5); if (n >= 8) suelta('s-estacion', W * cx - Math.min(RB * 1.4, W * .4), H * cy + Math.min(RB * 1.4, H * (W < 500 ? .24 : .38)), RB * .42); if (n >= 12) suelta('s-ballena', W * cx + Math.min(RB * 1.45, W * .39), H * cy + Math.min(RB * 1.38, H * .39), RB * .42); }
  return c;
}
/** De cerca. `ancla` (0-1) es dónde cae el suelo; `huecos`: índices sin poner; `marca`: enseñar los sitios. */
export async function cerca(W, H, { zona = 'jardin', etapaDe = 3, ancla = .72, zoom = 1, marca = false, vacios = [], cosas = null, cielo = true } = {}) {
  const i0 = ZONAS.indexOf(zona), ve = [-1, 0, 1].map((k) => Z[(i0 + k + 15) % 15]), centro = cosas ?? Z[i0][1]; await Promise.all([...ve.flatMap((z) => ['t-' + z[0], `ed-${z[0]}-3`, ...z[1]]), `ed-${zona}-${etapaDe}`, ...centro, 's-luna', 's-globo', 's-isla', ...CASAS].filter(Boolean).map(img));
  const { c, x, tira, pieza, suelta, luna, halo, hueco } = await lienzo(W, H), R = 620 * zoom, L = 470 * zoom, esc = .42 * zoom, paso = L / R, cy = H * ancla + R;
  if (cielo) { luna(W * .85, H * .14, 26 * zoom, CASAS.slice(0, 5)); suelta('s-globo', W * .16, H * .17, 60 * zoom); }
  x.translate(W / 2, cy); halo(R, 230 * zoom); const f = x.createRadialGradient(0, 0, R - 420 * zoom, 0, 0, R - 60 * zoom); f.addColorStop(0, '#FFB04A'); f.addColorStop(.35, '#B4492F'); f.addColorStop(.7, '#54305A'); f.addColorStop(1, '#3E3260'); x.fillStyle = f; x.beginPath(); x.arc(0, 0, R - 58 * esc, 0, 7); x.fill();
  [-1, 1, 0].forEach((k) => tira(ve[k + 1][0], R, L * 1.2, esc, 440, k * paso)); [-1, 1].forEach((k) => { pieza(`ed-${ve[k + 1][0]}-3`, R, k * paso, 196 * zoom, -1); });
  pieza(`ed-${zona}-${etapaDe}`, R, 0, 196 * zoom, -1); const sitios = [[-.243, 86, -5], [.243, 82, -4], [-.135, 58, 10], [.135, 58, 10], [-.40, 56, 7], [.40, 56, 7]];
  sitios.forEach(([a, al, b], i) => { const d = centro[i], vac = vacios.includes(i) || !d; if (marca) hueco(R, a, al * zoom, b * zoom - 3, !vac); if (!vac) pieza(d, R, a, al * zoom, b * zoom); });
  return c;
}
/** El rincón de una persona, en la luna de las casitas. */
export async function rincon(W, H, { casa = 'casa-seta', cosas = ['d-cerezo', 'd-estanque', 'd-farol', 'm-gatito', 'd-buzon', 'd-telescopio'], ancla = .70, zoom = 1, marca = false, vacios = [], vecinas = ['casa-barco', 'casa-caracol'] } = {}) {
  await Promise.all(['t-barrio', 's-planeta-anillo', 's-isla', casa, ...cosas, ...vecinas, 'd-tulipanes', 'd-valla-rosas', 'nucleo'].filter(Boolean).map(img)); const { c, x, tira, pieza, suelta, halo, hueco } = await lienzo(W, H), R = 560 * zoom, L = 470 * zoom, esc = .42 * zoom, paso = L / R, cy = H * ancla + R;
  suelta('s-planeta-anillo', W * .16, H * .16, 46 * zoom); suelta('s-isla', W * .86, H * .19, 66 * zoom); x.translate(W / 2, cy); halo(R, 200 * zoom, .45); const f = x.createRadialGradient(0, 0, R - 420 * zoom, 0, 0, R - 60 * zoom); f.addColorStop(0, '#EFE3C2'); f.addColorStop(.6, '#8E84B4'); f.addColorStop(1, '#5B5590'); x.fillStyle = f; x.beginPath(); x.arc(0, 0, R - 58 * esc, 0, 7); x.fill();
  [-1, 1, 0].forEach((k) => tira('barrio', R, L * 1.2, esc, 440, k * paso)); vecinas.forEach((n, k) => pieza(n, R, (k ? 1 : -1) * paso * .98, 150 * zoom, 0));
  pieza(casa, R, 0, 188 * zoom, 0); const sitios = [[-.265, 104, -4], [.262, 66, 4], [-.16, 74, 8], [.13, 54, 12], [-.375, 58, 8], [.37, 84, 0]];
  sitios.forEach(([a, al, b], i) => { const d = cosas[i], vac = vacios.includes(i) || !d; if (marca) hueco(R, a, al * zoom, b * zoom - 3, !vac); if (!vac) pieza(d, R, a, al * zoom, b * zoom); });
  return c;
}
