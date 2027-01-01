// =====================================================================================================================
// 2.0 «Edificios por las arenas» — efectos visuales de los 14 edificios (B7 de design/update_2_0/buildings/abilities_buildings.md).
// Trampilla de la Bobina Sorpresa, parábola + sombra de la Pirámide Lanzadora, «+1 ⚡» del Molino, vuelta del Reloj de Arena,
// telescopio y estrella del Templo, rayo que se calienta de la Torre Lupa. Solo dibuja: lee el estado que exponen las
// habilidades (popPhase, pumpIn, pulseOn, starIn…) y escucha sus eventos. Respeta «movimiento reducido» (sin giros ni
// parpadeos, menos partículas). Lo usan renderFx2_0.js y battleRenderer.js.
// =====================================================================================================================
const TAU = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

// ------------------------------------------------------------------ Apariciones y ataques (anim de las cartas)
// Familias de renderFx2_0: pop, rise, fade, drop, fly, portal, assemble, slide.
export const BUILDING_SPAWN_FAMILY = {
  teapotPlop: 'pop', stumpSprout: 'rise', lensUnfold: 'assemble', iceBricksStack: 'assemble', hatchOpen: 'rise', sandRise: 'rise',
  hatSpin: 'portal', cloudLift: 'rise', cauldronDrop: 'drop', sandPour: 'fade', millBuild: 'assemble', prismFloat: 'rise',
  emberIgnite: 'pop', templeRise: 'rise', acornRoll: 'slide', bellySlide: 'slide', hatPopOut: 'pop', sparkJump: 'pop',
};
export const BUILDING_SPAWN_COLORS = {
  teapotPlop: ['#f8bbd0', '#ffffff', '#a5d6a7'], stumpSprout: ['#8d6e63', '#aed581', '#6d4c41'], lensUnfold: ['#ffcc80', '#ffd54f', '#ffffff'],
  iceBricksStack: ['#e1f5fe', '#b3e5fc', '#ffffff'], hatchOpen: ['#90a4ae', '#4fc3f7', '#ffffff'], sandRise: ['#ffe0b2', '#ffcc80', '#d7ccc8'],
  hatSpin: ['#7e57c2', '#311b92', '#fff59d'], cloudLift: ['#ffffff', '#e3f2fd', '#b3e5fc'], cauldronDrop: ['#aed581', '#7cb342', '#e1bee7'],
  sandPour: ['#ffe082', '#ffca28', '#fff8e1'], millBuild: ['#7986cb', '#c5cae9', '#fff59d'], prismFloat: ['#ff8a80', '#ffd54f', '#80d8ff', '#b388ff'],
  emberIgnite: ['#ffab40', '#ff7043', '#fff59d'], templeRise: ['#fff59d', '#b388ff', '#ffffff'], acornRoll: ['#a1887f', '#aed581'],
  bellySlide: ['#e1f5fe', '#ffffff', '#b3e5fc'], hatPopOut: ['#b39ddb', '#fff59d', '#ffffff'], sparkJump: ['#ffab40', '#fff59d', '#ffffff'],
};
export const BUILDING_ATTACK_KIND = {
  focusBeam: 'shot', zapArc: 'shot', catapultLob: 'shot', skyDartShot: 'shot', gooLob: 'shot', tripleBeam: 'shot', slingshotFlick: 'shot',
  snowHammerBonk: 'slam', earBop: 'slam', emberBurst: 'lunge',
};
export const BUILDING_ATTACK_COLORS = {
  focusBeam: ['#ffcc80', '#ff3d00'], zapArc: ['#4fc3f7', '#ffffff'], catapultLob: ['#ffe0b2', '#a1887f'], skyDartShot: ['#e3f2fd', '#90caf9'],
  gooLob: ['#aed581', '#7cb342'], tripleBeam: ['#ff8a80', '#ffd54f', '#80d8ff'], slingshotFlick: ['#a1887f', '#ffcc80'],
  snowHammerBonk: ['#e1f5fe', '#ffffff'], earBop: ['#b39ddb', '#ffffff'], emberBurst: ['#ffab40', '#ff7043', '#fff59d'],
};

// ------------------------------------------------------------------ Colores de la Torre Lupa (#ffcc80 → #ff3d00)
const HEAT0 = [255, 204, 128]; const HEAT1 = [255, 61, 0];
/** Color del rayo de la lupa según el calentamiento 0..1. */
export function heatColor(level, a = 1) {
  const k = clamp01(level);
  const c = HEAT0.map((v, i) => Math.round(v + (HEAT1[i] - v) * k));
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}
/** Rayo continuo de la Torre Lupa (de la lente al objetivo): más grueso y rojo cuanto más se calienta. */
export function drawHeatBeam(ctx, x1, y1, x2, y2, level, s, time, reducedMotion) {
  const k = clamp01(level);
  const flick = reducedMotion ? 0 : Math.sin(time * 30) * 0.08;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = heatColor(k, 0.35 + 0.2 * k); ctx.lineWidth = Math.max(4, s * (0.22 + 0.25 * k));
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = heatColor(k, 0.9); ctx.lineWidth = Math.max(2, s * (0.08 + 0.1 * k + flick * 0.3));
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.fillStyle = heatColor(k, 0.55); ctx.beginPath(); ctx.arc(x2, y2, s * (0.22 + 0.18 * k), 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(x2, y2, s * 0.08, 0, TAU); ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------------ Trampilla de la Bobina Sorpresa
/** Escala/alpha/giro de la animación de un edificio 2.0 (subir/bajar de la bobina, vuelta del reloj). now = state.time. */
export function buildingLook(e, now, reducedMotion) {
  let scale = 1; let alpha = 1; let rot = 0;
  if (e.popPhase === 'rising' || e.popPhase === 'sinking') {
    const k = clamp01((now - (e.popPhaseAt ?? now)) / Math.max(0.05, e.popTotal || 0.5));
    if (e.popPhase === 'rising') scale = reducedMotion ? 0.3 + 0.7 * k : (k < 0.7 ? 0.3 + 0.8 * (k / 0.7) : 1.1 - 0.1 * ((k - 0.7) / 0.3));
    else { scale = 1 - 0.7 * k; alpha = 1 - k; }
  }
  // Reloj de Arena: al darse la vuelta gira 180° en 0,4 s (con movimiento reducido no gira).
  if (e.pulseOn && !reducedMotion && e.pulseDur > 0) {
    const since = e.pulseDur - (e.pulseLeft || 0);
    if (since >= 0 && since < 0.4) rot = Math.PI * easeInOut(since / 0.4);
  }
  return { scale, alpha, rot };
}

/** Trampilla metálica redonda. open 0..1 = tapa abierta (al subir/bajar y fuera); los dos bandos la ven. */
export function drawHatch(ctx, x, y, r, open, teamColor, time, reducedMotion) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.08, r * 1.08, r * 0.52, 0, 0, TAU); ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.15, r * 0.1, x, y, r);
  g.addColorStop(0, '#cfd8dc'); g.addColorStop(1, '#607d8b');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.48, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#37474f'; ctx.lineWidth = Math.max(1.5, r * 0.08); ctx.stroke();
  if (open > 0.02) {
    // Hueco oscuro y la tapa levantada hacia atrás.
    ctx.fillStyle = '#263238'; ctx.beginPath(); ctx.ellipse(x, y, r * 0.78, r * 0.36, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#90a4ae'; ctx.beginPath(); ctx.ellipse(x, y - r * 0.36 - r * 0.5 * open, r * 0.8, r * 0.38 * (1 - open * 0.7), 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#37474f'; ctx.stroke();
  } else {
    // Cerrada: remaches y un rayito que parpadea (está «cargada»).
    ctx.fillStyle = '#455a64';
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.36, Math.max(1, r * 0.06), 0, TAU); ctx.fill(); }
    ctx.globalAlpha = reducedMotion ? 0.7 : 0.45 + 0.35 * Math.max(0, Math.sin(time * 3));
    ctx.font = `${Math.max(10, r * 0.7)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000';
    ctx.fillText('⚡', x, y);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = teamColor; ctx.lineWidth = Math.max(1.5, r * 0.07);
  ctx.beginPath(); ctx.ellipse(x, y + r * 0.12, r * 1.15, r * 0.56, 0, 0, TAU); ctx.stroke();
  ctx.restore();
}

// ------------------------------------------------------------------ Debajo del sprite
/** Aura del reloj (anillo punteado; en la vuelta se rellena de arena) y trampilla abierta bajo la bobina fuera. */
export function drawUnderBuildings(ctx, e, x, y, s, time, reducedMotion, teamColor) {
  if (e.popPhase && e.popPhase !== 'hidden') drawHatch(ctx, x, y + s * 0.15, Math.max(0.5, e.radius || 0.6) * s, 1, teamColor, time, reducedMotion);
  if (e.auraR && e.pulseDur != null) {
    const r = e.auraR * s;
    ctx.save();
    if (e.pulseOn) {
      const k = clamp01((e.pulseLeft || 0) / Math.max(0.1, e.pulseDur));
      ctx.fillStyle = `rgba(255,224,130,${0.12 + 0.18 * k})`; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, 0, 0, TAU); ctx.fill();
      // Arena que se va vaciando: arco de lo que queda de la vuelta.
      ctx.strokeStyle = 'rgba(255,202,40,0.9)'; ctx.lineWidth = Math.max(3, s * 0.12);
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, 0, -Math.PI / 2, -Math.PI / 2 + k * TAU); ctx.stroke();
    }
    ctx.strokeStyle = e.pulseOn ? 'rgba(255,236,179,0.95)' : 'rgba(255,224,130,0.55)'; ctx.lineWidth = Math.max(1.5, s * 0.05);
    ctx.setLineDash([s * 0.18, s * 0.18]); ctx.lineDashOffset = reducedMotion ? 0 : -time * s * 0.4;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ Encima del sprite
/** Tarro de energía del molino (se llena hasta la carga y brilla con el banco) y carga de la estrella del templo. */
export function drawOverBuildings(ctx, e, x, cy, topY, footY, size, s, time, reducedMotion, now = 0) {
  if (e.pumpEvery > 0 && e.pumpIn != null) {
    const k = clamp01(1 - e.pumpIn / e.pumpEvery);
    const w = s * 0.32; const h = s * 0.42; const jx = x + size * 0.36; const jy = footY - h * 0.9;
    ctx.save();
    if (e.pumpBank > 0) {
      ctx.globalAlpha = reducedMotion ? 0.7 : 0.5 + 0.3 * Math.sin(time * 6);
      const g = ctx.createRadialGradient(jx, jy + h / 2, s * 0.05, jx, jy + h / 2, s * 0.6);
      g.addColorStop(0, 'rgba(121,134,203,0.95)'); g.addColorStop(1, 'rgba(121,134,203,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(jx, jy + h / 2, s * 0.6, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    }
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(jx - w / 2, jy, w, h);
    ctx.fillStyle = e.pumpPaused ? '#90a4ae' : '#7986cb'; ctx.fillRect(jx - w / 2, jy + h * (1 - k), w, h * k);
    ctx.strokeStyle = '#283593'; ctx.lineWidth = 1.5; ctx.strokeRect(jx - w / 2, jy, w, h);
    ctx.restore();
  }
  if (e.starIn != null && e.starEvery > 0) {
    const k = clamp01(1 - e.starIn / e.starEvery);
    const r = s * 0.2; const sx = x; const sy = topY - s * 0.35 + (reducedMotion ? 0 : Math.sin(time * 2 + e.id) * s * 0.04);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,213,79,0.35)'; ctx.lineWidth = Math.max(2, s * 0.07);
    ctx.beginPath(); ctx.arc(sx, sy, r * 1.4, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#ffd54f'; ctx.beginPath(); ctx.arc(sx, sy, r * 1.4, -Math.PI / 2, -Math.PI / 2 + k * TAU); ctx.stroke();
    star5(ctx, sx, sy, r * (0.7 + 0.3 * k), k >= 1 ? '#fff59d' : '#ffe082', reducedMotion ? 0 : time);
    ctx.restore();
  }
  // Enemigos dentro del aura del reloj mientras está dado la vuelta: icono de reloj.
  if (e.hourglassUntil > now) {
    ctx.save(); ctx.font = `${s * 0.32}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000';
    ctx.fillText('⏳', x - size * 0.34, topY + s * 0.32); ctx.restore();
  }
}
function star5(ctx, x, y, r, color, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot * 0.6);
  ctx.fillStyle = color; ctx.strokeStyle = '#ff8f00'; ctx.lineWidth = 1.2; ctx.beginPath();
  for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r; const a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
}

// ------------------------------------------------------------------ Piedra numerada en parábola (lob_shot)
/** Altura (casillas) de la piedra a mitad de vuelo: máx. 2,5. */
export const lobHeight = (prog, total) => Math.sin(clamp01(prog) * Math.PI) * Math.min(2.5, 0.8 + total * 0.3);
/** Sombra amarilla en el punto de impacto que se cierra mientras vuela (aviso amable) — dibujar bajo el proyectil. */
export function drawLobMarker(ctx, X, Y, p, prog, s, time, reducedMotion) {
  if (!p.lob || p.lob.marker === false) return;
  const r = (p.lob.radius || 1.5) * s;
  const k = clamp01(prog);
  ctx.save();
  ctx.fillStyle = `rgba(0,0,0,${0.1 + 0.18 * k})`; ctx.beginPath(); ctx.ellipse(X(p.tx), Y(p.ty), r * (0.3 + 0.4 * k), r * (0.3 + 0.4 * k) * 0.7, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = `rgba(255,213,79,${0.55 + (reducedMotion ? 0 : 0.25 * Math.sin(time * 12))})`; ctx.lineWidth = Math.max(2, s * 0.07);
  const rr = r * (1 - 0.65 * k);
  ctx.beginPath(); ctx.ellipse(X(p.tx), Y(p.ty), rr, rr * 0.7, 0, 0, TAU); ctx.stroke();
  ctx.restore();
}
/** La piedra con su número 1-9 (solo visual). */
export function drawNumberStone(ctx, x, y, s, n, spin) {
  const r = s * 0.24;
  ctx.save(); ctx.translate(x, y); ctx.rotate(spin);
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  g.addColorStop(0, '#efebe9'); g.addColorStop(1, '#8d6e63');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#5d4037'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.rotate(-spin);
  ctx.fillStyle = '#3e2723'; ctx.font = `900 ${r * 1.2}px 'Nunito', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(n || 1), 0, r * 0.06);
  ctx.restore();
}

// ------------------------------------------------------------------ Telegrafía «Lluvia de estrellas» del Templo
/** Devuelve true si la telegrafía es de los edificios y se ha dibujado. */
export function drawTelegraphBuildings(ctx, t, X, Y, s, time, reducedMotion) {
  if (t.kind !== 'starFall') return false;
  const k = clamp01(t.t / (t.duration || 1));
  const r = (t.radius || 2) * s;
  ctx.save();
  ctx.fillStyle = `rgba(255,213,79,${0.12 + 0.14 * k})`; ctx.beginPath(); ctx.ellipse(X(t.x), Y(t.y), r, r * 0.8, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,213,79,0.95)'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]); ctx.lineDashOffset = reducedMotion ? 0 : -time * 30;
  ctx.beginPath(); ctx.ellipse(X(t.x), Y(t.y), r, r * 0.8, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  // Estrella de 5 puntas que cae con estela.
  const h = (1 - k) * s * 7; const sx = X(t.x) + (1 - k) * s * 1.5; const sy = Y(t.y) - h;
  ctx.strokeStyle = 'rgba(255,245,157,0.6)'; ctx.lineWidth = Math.max(2, s * 0.12); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx + s * 0.9, sy - s * 1.6); ctx.lineTo(sx, sy); ctx.stroke();
  star5(ctx, sx, sy, s * 0.38, '#fff59d', reducedMotion ? 0 : time * 3);
  ctx.restore();
  return true;
}

// ------------------------------------------------------------------ Eventos del motor → efectos
/** on(evt, fn) del renderizador; fx = sistema de efectos. energyBar = punto de la barra de energía del jugador (casillas). */
export function installFxBuildings(on, fx, { reducedMotion = false, cap = (n) => Math.min(16, n), energyBar = { x: 9, y: 31.6 } } = {}) {
  const B = (x, y, o) => fx.burst(x, y, { ...o, count: cap(reducedMotion ? Math.ceil((o.count || 8) / 2) : (o.count || 8)) });
  // Bobina: sale con 6 chispas azules; al esconderse, un poco de humo.
  on('popUp', (e) => {
    fx.ring(e.x, e.y, { radius: 0.9, color: '#4fc3f7', life: 0.35, width: 0.1 });
    B(e.x, e.y - 0.5, { count: 6, colors: ['#4fc3f7', '#e1f5fe', '#ffffff'], speed: 2.6, life: 0.4, size: 0.12, shape: 'star', glow: true });
  });
  on('popSink', (e) => B(e.x, e.y, { count: 4, colors: ['#90a4ae', '#cfd8dc'], speed: 0.8, life: 0.45, size: 0.25, shape: 'smoke' }));
  // Pirámide: polvo al lanzar y al caer; la piedra numerada se ve en el suelo un momento.
  on('lob', (e) => B(e.fromX, e.fromY - 0.6, { count: 5, colors: ['#ffe0b2', '#d7ccc8'], speed: 1.4, life: 0.35, size: 0.2, shape: 'smoke' }));
  on('lobLand', (e) => {
    fx.ring(e.x, e.y, { radius: e.radius || 1.5, color: '#ffcc80', life: 0.4, width: 0.14, fill: 'rgba(255,204,128,0.18)' });
    B(e.x, e.y, { count: 10, colors: ['#ffe0b2', '#d7ccc8', '#a1887f'], speed: 2.6, life: 0.5, size: 0.24, shape: 'smoke' });
    fx.text(e.x, e.y - 0.9, String(e.n || 1), { color: '#ffe0b2', size: 0.55, life: 0.6 });
  });
  // Molino: rayito morado hasta la barra de energía y «+1 ⚡» (estilo bonusElixir, color #7986cb).
  on('pumpElixir', (e) => {
    if (!(e.amount > 0)) return;
    const txt = `+${Math.round(e.amount * 10) / 10} ⚡`;
    if (e.side === 0) {
      if (e.x != null) fx.beam(e.x, e.y - 1, energyBar.x, energyBar.y, { kind: 'straight', color: 'rgba(121,134,203,0.85)', life: 0.35, width: 0.1 });
      fx.text(9, 27, txt, { color: '#7986cb', size: 0.9, life: 1.4 });
    } else if (e.x != null) fx.text(e.x, e.y - 2, txt, { color: '#7986cb', size: 0.55, life: 1 });
    if (e.x != null) B(e.x, e.y - 1, { count: 5, colors: ['#7986cb', '#c5cae9', '#ffffff'], speed: 1.6, life: 0.4, size: 0.12, shape: 'star' });
  });
  on('pumpBank', (e) => fx.ring(e.x, e.y - 0.3, { radius: 0.8, color: '#7986cb', life: 0.5, width: 0.12, fill: 'rgba(121,134,203,0.2)' }));
  // Reloj: la vuelta levanta un remolino de arena por el aura.
  on('hourglassFlip', (e) => {
    for (let i = 0; i < 2; i++) fx.ring(e.x, e.y, { radius: (e.radius || 3) * (0.55 + i * 0.45), color: i ? '#ffe082' : '#ffca28', life: 0.5 + i * 0.15, width: 0.12 });
    B(e.x, e.y - 0.8, { count: 10, colors: ['#ffe082', '#ffca28', '#fff8e1'], speed: 2, life: 0.7, size: 0.12, shape: 'circle' });
  });
  // Templo: el telescopio apunta (línea dorada) y la estrella estalla en 10 estrellitas.
  on('starAim', (e) => {
    const u = e.unit;
    if (u) fx.beam(u.x, u.y - 1.6, e.x, e.y, { kind: 'straight', color: 'rgba(255,213,79,0.45)', life: Math.min(1, e.delay || 1), width: 0.05 });
  });
  on('starFall', (e) => {
    fx.ring(e.x, e.y, { radius: e.radius || 2, color: '#ffd54f', life: 0.45, width: 0.18, fill: 'rgba(255,245,157,0.2)' });
    B(e.x, e.y - 0.4, { count: 10, colors: ['#fff59d', '#ffd54f', '#ffffff'], speed: 4, life: 0.6, size: 0.18, shape: 'star', glow: true });
  });
}
