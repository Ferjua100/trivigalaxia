// Las manos: girar con el dedo o el ratón, las teclas y qué se ha tocado. Decorando, tirar de una cosa de la tierra propia es moverla ('tira'), no girar. También los botones de verdad (invisibles, encima de cada cosa) para el teclado
// y los lectores de pantalla. No cambia el planeta: avisa a motor.js por las funciones que le pasan (M).
import { BUZON, FONDO_EDIFICIO, TAU, alturaDeFondo, angulo, entre, fondoDeAltura, medida, mod } from './geometria.js';
import { zona } from './zonas.js';
import { mide } from './arte.js';
import { claveEdificio } from './pincel.js';
import { crea, pon } from './capas.js';

export function crearManos(S, caja, capas, M) {
  // ───────── qué hay en un punto de la caja. Siempre con al menos 44 px de blanco
  function que(px, py) {
    const m = S.m, dx = px - m.cx, dy = py - m.cy, r = Math.hypot(dx, dy), a = Math.atan2(dx, -dy), l = M.dondeLuna(),
      enLuna = () => l && Math.hypot(px - l.x, py - l.y) < Math.max(24, l.r);
    if (S.v < .5) {
      if (!S.esLuna && r < Math.max(26, m.R * .42)) return { tipo: 'corazon' };
      if (r < m.R + 600 * m.b * .95 + 8) {
        let c = null; for (const q of M.visibles()) { const d = Math.abs(mod(a - q.a + Math.PI, TAU) - Math.PI); if (!c || d < c.d) c = { d, i: q.s.i }; }
        return { tipo: 'zona', zona: c.i };
      }
      return enLuna() ? { tipo: 'luna' } : enCielo(px, py);
    }
    for (const q of M.visibles().sort((p, z) => Math.abs(p.a) - Math.abs(z.a))) {
      const cerca = Math.abs(a - q.a) < m.alfa * .5;
      if (Math.abs(q.a) > m.alfa * .55) { if (cerca && r > m.R - 70 * m.k && r < m.R + 200 * m.k) return { tipo: 'zona', zona: q.s.i }; continue; }
      if (S.decorando && S.permisos && cerrada(q.s.i)) { const p = M.dondeCandado(q); if (Math.hypot(px - p.x, py - p.y) < 30) return { tipo: 'candado', zona: q.s.i }; }
      const t = q.s.abierta ? enZona(q, a, r) : cerca && r > m.R - 60 * m.k && r < m.R + 150 * m.k ? { tipo: 'dormida', zona: q.s.i } : null; if (t) return t;
    }
    return enLuna() ? { tipo: 'luna' } : enCielo(px, py);
  }
  /** Lo que flota en el cielo también se toca. */
  const enCielo = (px, py) => { const c = S.enCielo?.find((q) => Math.hypot(px - q.x, py - q.y) < Math.max(24, q.r)); return c ? { tipo: 'cielo', cosa: c.c } : null; };
  /** ¿Está con candado? Se puede tocar lo que hay, para que haga lo suyo, pero no cambiarlo. */
  const cerrada = (i) => S.decorando && ['ajena', 'espera', 'dormida'].includes(S.permisos?.(i));
  function enZona(q, a, r) {
    const m = S.m, s = q.s, min = 22, local = (x, f) => { const A = a - q.a - angulo(m, x); return [Math.sin(A) * r, Math.cos(A) * r - m.R - alturaDeFondo(f) * m.s]; };
    /** La cosa que mejor cae bajo el dedo: entre dos que se pisan, la que tiene el centro más cerca, y un poco antes la de delante. */
    let c = null, mejor = 9; const todas = []; for (const p of s.cosas) {
      const { w, h } = medida(p), [x, y] = local(p.x, p.f), W = Math.max(min, w * m.d * .5), H = Math.max(44, h * m.d); if (Math.abs(x) > W || y < -12 || y > H) continue; const nota = (x / W) ** 2 + (y * 2 / H - 1) ** 2 - p.f * .008; todas.push([nota, p.n]); if (nota < mejor) { mejor = nota; c = p; }
    }
    /** `todas`: lo que hay bajo ese punto, la mejor primero: otro clic en el mismo sitio elige la de debajo. */
    const dado = () => ({ tipo: 'cosa', zona: s.i, n: c.n, id: c.id, px, py, todas: todas.sort((p, z) => p[0] - z[0]).map((p) => p[1]) }), px = m.cx + Math.sin(a) * r, py = m.cy - Math.cos(a) * r;
    if (S.est.lumi === s.i && !S.decorando) { const [x, y] = local(58, 34); if (Math.abs(x) < min && y > -10 && y < 44 * m.k) return { tipo: 'lumi', zona: s.i }; }
    if (s.mascota && !S.decorando) { const [x, y] = local(s.pasea ?? 0, 104); if (Math.abs(x) < min && y > -8 && y < 46 * m.k) return { tipo: 'mascota', zona: s.i, pieza: s.mascota }; }
    if (s.buzon && !S.decorando) { const [x, y] = local(BUZON.x, BUZON.f); if (Math.abs(x) < min && y > -12 && y < Math.max(44, BUZON.h * m.k + 8) - 8) return { tipo: 'buzon', zona: s.i }; }
    if (c && c.f > FONDO_EDIFICIO) return dado();                              // las de delante mandan sobre el edificio; las de detrás, no
    const [w, h] = mide(claveEdificio(s)), [x, y] = local(0, FONDO_EDIFICIO);
    if (Math.abs(x) < w * m.b * .44 && y > (S.decorando ? 8 * m.k : -10) && y < h * m.b * .97) return { tipo: 'edificio', zona: s.i, id: s.id, etapa: s.etapa, juego: zona(s.id).juego };
    if (c) return dado(); if (!S.decorando) return null; if (cerrada(s.i)) return r > m.R - 60 * m.k && r < m.R + 200 * m.k ? { tipo: 'candado', zona: s.i } : null; const f = fondoDeAltura((r - m.R) / m.s), u = (a - q.a) / m.alfa * 400; return f > -8 && f < 116 && Math.abs(u) < 200 ? { tipo: 'suelo', zona: s.i, x: u, f } : null;
  }

  // ───────── el dedo
  const punto = (e) => {
    const r = caja.getBoundingClientRect(); return [(e.clientX - r.left) * S.W / r.width, (e.clientY - r.top) * S.H / r.height];
  }, enMando = (e) => e.target.closest?.('.pl-mando, .pl-suelta');
  function baja(e) {
    if ((e.pointerType === 'mouse' && e.button) || enMando(e) || S.vuelo || S.dedo) return; const [px, py] = punto(e);
    S.dedo = { id: e.pointerId, x0: px, y0: py, x: px, y: py, a: Math.atan2(px - S.m.cx, S.m.cy - py), mueve: false, huella: [], g0: S.giro, sobre: S.decorando && S.v > .5 ? que(px, py) : null };
    if (S.v > .5) S.meta = null; S.vel = 0;
  }
  function mueve(e) {
    const d = S.dedo, m = S.m;
    if (!d || e.pointerId !== d.id) {
      if (!d && e.pointerType === 'mouse' && !enMando(e) && !S.vuelo) pon(caja, 'cursor', que(...punto(e)) ? 'pointer' : 'grab'); return;
    }
    const [px, py] = punto(e);
    if (!d.mueve) {
      const dx = Math.abs(px - d.x0), dy = Math.abs(py - d.y0); if (dx < 7 && dy < 7) return;
      if (d.sobre?.tipo === 'cosa' && d.sobre.zona === S.mirada && !cerrada(S.mirada)) { const { x0, y0 } = d; S.dedo = null; M.tocar({ ...d.sobre, tipo: 'tira', px: x0, py: y0, p: e.pointerId, dedo: e.pointerType === 'touch', x: e.clientX, y: e.clientY }); return; }
      if (S.v > .5 && dy > dx * 1.6 && e.pointerType === 'touch') { S.dedo = null; return; }   // hacia abajo se mueve la página, no el planeta
      if (S.fiesta) return; d.mueve = true; pon(caja, 'cursor', 'grabbing'); try { caja.setPointerCapture(e.pointerId); } catch { /* ya no está */ }
    }
    const a = Math.atan2(px - m.cx, m.cy - py), da = S.v > .5 ? (px - d.x) / Math.max(m.R, 200) : mod(a - d.a + Math.PI, TAU) - Math.PI;
    S.giro -= da / m.alfa; d.a = a; d.x = px; d.y = py;
    const t = e.timeStamp; d.huella.push([t, S.giro]);                          // la hora del toque, no la de ahora: así un aparato lento no se come el tirón
    while (d.huella.length > 2 && t - d.huella[0][0] > 90) d.huella.shift(); S.sucio = true;
  }
  function suelta(e) {
    const d = S.dedo; if (!d || e.pointerId !== d.id) return; S.dedo = null; S.reposo = S.ahora(); pon(caja, 'cursor', '');
    if (!d.mueve) {
      if (e.type === 'pointerup') { if (S.fiesta) { M.saltar(); return; } M.tocar(que(...punto(e))); }
      if (S.v > .5 && S.meta === null && Math.abs(S.giro - Math.round(S.giro)) > .001) S.meta = Math.round(S.giro); return;
    }
    const h = d.huella, n = h.length; let u = 0;
    if (n > 1 && e.timeStamp - h[n - 1][0] < 80) u = entre((h[n - 1][1] - h[0][1]) / Math.max(.016, (h[n - 1][0] - h[0][0]) / 1000), -9, 9);
    if (S.v <= .5) { if (!S.quieto) S.vel = u; return; }
    const de = Math.round(d.g0), va = S.giro - d.g0, tira = Math.abs(u) > .55 ? Math.sign(u) : Math.abs(va) > .2 && va * u > -.05 ? Math.sign(va) : 0;
    let a = Math.round(S.giro + u * .2);   // basta un tirón, o llevarla un quinto del camino aunque sea despacio
    if (tira && (a - de) * tira < 1) a = de + tira; M.parate(entre(a, Math.round(S.giro) - 3, Math.round(S.giro) + 3), u);
  }
  const rueda = (e) => {
    if (Math.abs(e.deltaX) < 14 || Math.abs(e.deltaX) < Math.abs(e.deltaY)) return; e.preventDefault();
    if (S.ahora() - S.reposo > 260) M.paso(Math.sign(e.deltaX));
  };
  function teclas(e) {
    const f = {
      ArrowLeft: () => M.paso(-1), ArrowRight: () => M.paso(1), ArrowUp: () => M.vista('cerca'), '+': () => M.vista('cerca'),
      ArrowDown: () => M.vista('entero'), '-': () => M.vista('entero'), Escape: S.fiesta ? M.saltar : S.v > .5 ? () => M.vista('entero') : null
    }[e.key];
    if (!f || e.altKey || e.ctrlKey || e.metaKey) return; e.preventDefault(); f();
  }
  const OIDOS = [
    ['pointerdown', baja], ['pointermove', mueve], ['pointerup', suelta], ['pointercancel', suelta], ['keydown', teclas],
    ['wheel', rueda, { passive: false }]
  ];
  for (const o of OIDOS) caja.addEventListener(...o);

  // ───────── botones para el teclado y los lectores
  let hechos = '';
  function lista() {
    const l = [];
    if (S.v < .5) {
      if (!S.esLuna) l.push(['Corazón del planeta', { tipo: 'corazon' }]);
      for (const s of S.secs) l.push([M.texto(s) + (s.abierta ? ' Acercarse.' : ''), { tipo: 'zona', zona: s.i }]);
    } else {
      const s = S.secs[M.enFrente()], z = zona(s.id); if (s.abierta) {
        if (!S.decorando || s.casa) l.push([s.casa ? M.texto(s) : `${z.ed[s.etapa - 1]}${z.juego ? `. Jugar a ${z.juego}` : ''}`, { tipo: 'edificio', zona: s.i, id: s.id, etapa: s.etapa, juego: z.juego }]);
        if (S.est.lumi === s.i && !S.decorando) l.push(['Aquí está Lumi', { tipo: 'lumi', zona: s.i }]);
        if (s.buzon && !S.decorando) l.push(['El buzón', { tipo: 'buzon', zona: s.i }]);
        if (!cerrada(s.i)) for (const c of [...s.cosas].sort((a, b) => a.x - b.x)) l.push([M.nombrePieza(c.id), { tipo: 'cosa', zona: s.i, n: c.n, id: c.id }]);
      }
    }
    if (S.est.casas.length && !S.decorando) l.push(['La luna de las casas', { tipo: 'luna' }]); return l;
  }
  function botones() {
    const l = lista(), k = JSON.stringify(l); if (k === hechos) { sincroniza(); return; } hechos = k;
    const tenia = capas.botones.contains(document.activeElement), i = tenia ? [...capas.botones.children].indexOf(document.activeElement) : -1;
    capas.botones.replaceChildren(...l.map(([t, q], n) => {
      const b = crea('button', 'pl-boton', { type: 'button', 'aria-label': t }); b._q = q; b.addEventListener('click', () => M.tocar(q));
      b.addEventListener('focus', () => {
        S.foco = n; if (q.tipo === 'zona' && S.v < .5) { S.meta = M.cercana(q.zona); S.reposo = S.ahora(); } S.sucio = true; sincroniza();
      });
      b.addEventListener('blur', () => { S.foco = -1; }); return b;
    })); if (tenia) (capas.botones.children[Math.min(i, l.length - 1)] ?? capas.botones.firstElementChild)?.focus({ preventScroll: true }); sincroniza();
  }
  function sincroniza() {                                                     // cada botón, encima de lo suyo
    const m = S.m; if (!m) return;
    for (const b of capas.botones.children) {
      const q = b._q; let r = null;
      if (q.tipo === 'corazon') r = [m.cx, m.cy, 74 * m.q, 70 * m.q]; else if (q.tipo === 'luna') {
        const l = M.dondeLuna(); if (l) r = [l.x, l.y, l.r * 1.8, l.r * 1.8];
      } else {
        const s = S.secs[q.zona]; if (!s) continue;
        let a = m.alfa * (M.cercana(q.zona) - S.giro), R = m.R + 34 * m.q, w = Math.max(44, m.arco * .8), h = Math.max(44, 70 * m.q);
        if (q.tipo === 'edificio') { const [w0, h0] = mide(claveEdificio(s)); w = w0 * m.b * .9; h = h0 * m.b; R = m.R + alturaDeFondo(FONDO_EDIFICIO) * m.s + h / 2; }
        const en = (x, f, W, H) => { a += angulo(m, x); w = Math.max(44, W); h = Math.max(44, H); R = m.R + alturaDeFondo(f) * m.s + h / 2 - 2; };
        if (q.tipo === 'cosa') { const c = s.cosas.find((p) => p.n === q.n); if (!c) continue; const g = medida(c); en(c.x, c.f, g.w * m.d, g.h * m.d); }
        if (q.tipo === 'lumi') en(58, 34, 44, 44); if (q.tipo === 'buzon') en(BUZON.x, BUZON.f, 44, 48);
        r = [m.cx + Math.sin(a) * R, m.cy - Math.cos(a) * R, w, h];
      }
      if (r) {
        pon(b, 'width', r[2].toFixed(0) + 'px'); pon(b, 'height', r[3].toFixed(0) + 'px');
        pon(b, 'transform', `translate(${(r[0] - r[2] / 2).toFixed(0)}px,${(r[1] - r[3] / 2).toFixed(0)}px)`);
      }
    }
  }
  return { que, cerrada, botones, sincroniza, fuera() { for (const o of OIDOS) caja.removeEventListener(...o); } };
}
