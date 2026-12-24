// TriviGalaxia · «El Gran Viaje» · CÁMARA del móvil, común a todos los mapas.
// Del mapa solo usa su spec: W, H, k, r.cell y el centro y el radio de cada casilla.
import { f } from '../core.js';

/**
 * Cámara para pantallas pequeñas: acerca el mapa, sigue a la ficha, encuadra varios destinos a la vez y se deja arrastrar
 * con un dedo y acercar o alejar con dos. `stage` recorta y `board` se mueve dentro.
 * El zum no es fijo: se calcula para que una casilla mida al menos `minCell` píxeles en cualquier móvil (con «texto
 * grande», una cuarta parte más), y las etiquetas de las fichas crecen si su letra se fuera a quedar pequeña.
 * @param {{zoom?:number, minCell?:number, onChange?:(on:boolean)=>void, onMove?:()=>void}} o
 *   zoom: zum mínimo al acercar · onChange: al acercar o alejar · onMove: cada vez que cambia el encuadre
 * @returns {{ on:boolean, set(on), toggle(), follow(cellId), fit(cellIds), fits(cellIds), view(), sees(cellId), where(cellId), refresh(), destroy() }}
 */
export function boardCamera(stage, board, { zoom = 1.6, minCell = 46, onChange = null, onMove = null } = {}) {
  const L = board.spec, cam = { on: false, x: 0.5, y: 0.5, z: zoom }, ac = new AbortController(), o = { signal: ac.signal };
  // ox, oy: dónde pone la página el mapa sin acercar. Centrado; si es mayor que el visor, empieza en el borde
  const size = () => { const sw = stage.clientWidth, sh = stage.clientHeight, bw = board.offsetWidth, bh = board.offsetHeight; return { sw, sh, bw, bh, ox: Math.max(0, (sw - bw) / 2), oy: Math.max(0, (sh - bh) / 2) }; };
  /** Zum de trabajo: el que deja la casilla en `minCell` píxeles (nunca menos que `zoom`). */
  const large = () => document.documentElement.classList.contains('large-text');
  const base = () => { const { bw } = size(); return Math.max(zoom, minCell * (large() ? 1.26 : 1) / Math.max(1, 2 * L.r.cell * bw / L.W)); };
  /** La letra de las etiquetas de las fichas (20 unidades del mapa) no baja de 10,5 píxeles (15 con «texto grande»): si el mapa se ve pequeño, crecen ellas. */
  const tags = (bw) => { if (bw) board.setTagScale(Math.min(1.7, Math.max(1, (large() ? 15 : 10.5) / (20.2 * (board.spec.tokenScale ?? (L.vertical ? 1.14 : 1)) * bw * (cam.on ? base() : 1) / L.W)))); };
  const apply = (instant = false) => {
    const { sw, sh, bw, bh, ox, oy } = size();
    tags(bw);
    board.classList.toggle('is-instant', instant);
    if (!cam.on) { board.style.transform = ''; onMove?.(); return; }
    const w = bw * cam.z, hh = bh * cam.z;
    const clamp = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));       // si el mapa es menor que el visor, se centra
    const tx = clamp(sw / 2 - cam.x * w, sw - w, 0) - ox, ty = clamp(sh / 2 - cam.y * hh, sh - hh, 0) - oy;
    board.style.transform = `translate(${f(tx)}px, ${f(ty)}px) scale(${f(cam.z * 1000) / 1000})`;
    cam.tx = tx + ox; cam.ty = ty + oy;
    onMove?.();
  };
  cam.set = (on) => { cam.on = !!on; cam.z = base(); stage.classList.toggle('is-zoom', cam.on); apply(); onChange?.(cam.on); return cam; };
  cam.toggle = () => cam.set(!cam.on);
  /** Centra la ficha de una casilla, al zum de trabajo. */
  cam.follow = (cellId) => { const c = L.cells[cellId]; cam.z = base(); cam.x = c.x / L.W; cam.y = (c.y - 30) / L.H; apply(); return cam; };
  // la caja de unas casillas (ids) o cosas del mapa ({ x, y, r }), con aire para las cúpulas de las fichas y las chapas de las letras
  const around = (ids, pad) => {
    const cs = ids.map((id) => (typeof id === 'object' ? id : L.cells[id])).filter(Boolean), m = pad * L.k, { sw, sh, bw } = size(), u = bw / L.W;
    const cut = (lo, hi, max) => [Math.max(0, lo), Math.min(max, hi)];      // lo que se sale del mapa no hace falta enseñarlo
    const [x0, x1] = cut(Math.min(...cs.map((c) => c.x - c.r)) - m, Math.max(...cs.map((c) => c.x + c.r)) + m, L.W), [y0, y1] = cut(Math.min(...cs.map((c) => c.y - c.r)) - m * 1.2, Math.max(...cs.map((c) => c.y + c.r)) + m, L.H);
    return { x: (x0 + x1) / 2 / L.W, y: (y0 + y1) / 2 / L.H, z: Math.min(sw / ((x1 - x0) * u), sh / ((y1 - y0) * u)) };
  };
  /** Encuadra a la vez todas esas casillas (la ficha y sus destinos): centra su caja y aleja lo justo para que quepan enteras, con sus letras (como mucho, hasta ver el mapa entero). */
  cam.fit = (ids, { pad = 84 } = {}) => {
    if (!ids.length) return cam;
    const a = around(ids, pad);
    cam.z = Math.max(1, Math.min(base(), a.z)); cam.x = a.x; cam.y = a.y; apply();
    return cam;
  };
  /** Qué trozo del mapa se ve en el visor, en unidades del mapa, y cuántos píxeles mide una: { x0, y0, x1, y1, unit } (para colocar carteles que quepan y se lean). */
  cam.view = () => {
    const { sw, sh, bw } = size(), unit = bw / L.W * (cam.on ? cam.z : 1), x0 = cam.on ? Math.max(0, -cam.tx / unit) : 0, y0 = cam.on ? Math.max(0, -cam.ty / unit) : 0;
    return { x0, y0, x1: cam.on ? Math.min(L.W, (sw - cam.tx) / unit) : L.W, y1: cam.on ? Math.min(L.H, (sh - cam.ty) / unit) : L.H, unit };
  };
  /** ¿Caben a la vez en el visor sin alejar casi el mapa? (si no, mejor dejar la cámara quieta que marear) */
  cam.fits = (ids, { pad = 40 } = {}) => around(ids, pad).z >= base() * 0.72;
  /** Dónde cae una casilla en el visor, en píxeles de `stage`, y si se ve entera: { x, y, visible }. */
  cam.where = (cellId) => {
    const c = L.cells[cellId], { sw, sh, bw, ox, oy } = size(), u = bw / L.W * (cam.on ? cam.z : 1), x = (cam.on ? cam.tx : ox) + c.x * u, y = (cam.on ? cam.ty : oy) + c.y * u, m = c.r * u * 0.7;
    return { x, y, visible: !cam.on || (x > m && x < sw - m && y > m && y < sh - m) };
  };
  /** ¿Se ve ahora mismo esa casilla en el visor? (para ofrecer un botón «Mi ficha» o una flecha en el borde cuando no) */
  cam.sees = (cellId) => cam.where(cellId).visible;
  cam.refresh = () => { if (cam.on) cam.z = base(); apply(true); };
  const pts = new Map(); let drag = null, pinch = null;
  const span = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  stage.addEventListener('pointerdown', (ev) => {
    if (!cam.on) return;
    pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pts.size === 2) { pinch = { d: span(), z: cam.z }; drag = null; return; }
    if (!ev.target.closest?.('[data-target], .tb-tray.is-ready, button')) drag = { x: ev.clientX, y: ev.clientY, cx: cam.x, cy: cam.y, moved: false };
  }, o);
  stage.addEventListener('pointermove', (ev) => {
    if (!pts.has(ev.pointerId)) return;
    pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pinch && pts.size === 2) { cam.z = Math.min(base() * 1.6, Math.max(1, pinch.z * span() / Math.max(1, pinch.d))); apply(true); return; }
    if (!drag) return;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    cam.x = Math.min(1, Math.max(0, drag.cx - dx / (board.offsetWidth * cam.z))); cam.y = Math.min(1, Math.max(0, drag.cy - dy / (board.offsetHeight * cam.z)));
    apply(true);
  }, o);
  const end = (ev) => { pts.delete(ev.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) drag = null; board.classList.remove('is-instant'); };
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) stage.addEventListener(type, end, o);
  /** Suelta los oyentes y deja el mapa sin acercar (llámalo antes de reconstruir el tablero o al salir). */
  cam.destroy = () => { ac.abort(); pts.clear(); cam.on = false; stage.classList.remove('is-zoom'); board.style.transform = ''; };
  return cam;
}
