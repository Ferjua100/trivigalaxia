// Tirachinas: horquilla de madera (pieza trasera + delantera), gomas elásticas y
// puntos de trayectoria prevista. Pensado para pantallas táctiles: zona de agarre grande.

import { SLING_X, SLING_Y, GROUND_Y, MAX_STRETCH, GRAB_RADIUS, LAUNCH_SPEED_MAX, DEPTHS, PHYS, WORLD_W } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import { BIRD_FRICTION_AIR } from './Bird.js';

const BAND_COLOR = 0x4a2a12;
const BAND_HIGHLIGHT = 0x7a4a24;
const DOTS = 34;

export default class Slingshot {
  constructor(scene, { x = SLING_X, onLaunch = () => {}, showTrajectory = true, speedScale = 1 } = {}) {
    this.scene = scene;
    this.x = x;
    this.rest = { x, y: SLING_Y };
    this.onLaunch = onLaunch;
    this.showTrajectory = showTrajectory;
    // multiplicador de la velocidad máxima (nivel.launchScale; <1 en niveles tutoriales)
    this.speedScale = speedScale;
    this.enabled = false;
    this.dragging = false;
    this.bird = null;
    this.pull = { x: 0, y: 0 };
    this.pocket = { x: this.rest.x, y: this.rest.y };
    this.lastStretchSfx = 0;

    const baseY = GROUND_Y + 10;
    this.back = scene.add.image(x, baseY, 'slingshot_back').setOrigin(0.5, 1).setDepth(DEPTHS.slingBack);
    this.front = scene.add.image(x, baseY, 'slingshot_front').setOrigin(0.5, 1).setDepth(DEPTHS.slingFront);
    // puntos de anclaje de las gomas (puntas de la horquilla, según el dibujo procedural 150×240)
    const top = baseY - 240;
    this.anchorBack = { x: x + 36, y: top + 50 };
    this.anchorFront = { x: x - 36, y: top + 50 };

    this.gBack = scene.add.graphics().setDepth(DEPTHS.bandBack);
    this.gFront = scene.add.graphics().setDepth(DEPTHS.bandFront);

    this.dots = [];
    for (let i = 0; i < DOTS; i++) {
      this.dots.push(scene.add.image(0, 0, 'trajectory_dot').setDepth(DEPTHS.trajectory).setVisible(false));
    }

    // anillo pulsante que indica "arrastra desde aquí"
    this.hint = scene.add.image(this.rest.x, this.rest.y, 'fx_ring').setDepth(DEPTHS.bandFront + 1).setAlpha(0).setScale(0.9);
    this.hintTween = null;

    this.onDown = this.onDown.bind(this);
    this.onMove = this.onMove.bind(this);
    this.onUp = this.onUp.bind(this);
    scene.input.on('pointerdown', this.onDown);
    scene.input.on('pointermove', this.onMove);
    scene.input.on('pointerup', this.onUp);
    scene.input.on('pointerupoutside', this.onUp);
    scene.events.once('shutdown', () => this.destroy());

    this.drawBands();
  }

  destroy() {
    const i = this.scene.input;
    i.off('pointerdown', this.onDown);
    i.off('pointermove', this.onMove);
    i.off('pointerup', this.onUp);
    i.off('pointerupoutside', this.onUp);
  }

  /** Coloca un pájaro en el bolsillo */
  load(bird) {
    this.bird = bird;
    bird.state = 'loaded';
    bird.sprite.setPosition(this.rest.x, this.rest.y).setDepth(DEPTHS.bird).setRotation(0);
    this.pocket = { ...this.rest };
    this.drawBands();
  }

  enable() {
    this.enabled = true;
    // indicación visual de agarre
    this.hint.setAlpha(0.9).setScale(0.7);
    this.hintTween = this.scene.tweens.add({ targets: this.hint, scale: 1.4, alpha: 0, duration: 900, repeat: -1 });
  }

  disable() {
    this.enabled = false;
    this.dragging = false;
    this.stopHint();
    this.hideDots();
  }

  stopHint() {
    if (this.hintTween) this.hintTween.stop();
    this.hintTween = null;
    this.hint.setAlpha(0);
  }

  // ---------------------------------------------------------------------------
  // Entrada
  // ---------------------------------------------------------------------------
  onDown(p) {
    if (!this.enabled || !this.bird || this.dragging) return;
    if (this.scene.isUiBlocking && this.scene.isUiBlocking(p)) return;
    const d = Phaser.Math.Distance.Between(p.worldX, p.worldY, this.rest.x, this.rest.y);
    if (d > GRAB_RADIUS) return;
    this.dragging = true;
    this.pointerId = p.id;
    this.stopHint();
    this.scene.tweens.killTweensOf(this.bird.sprite);
    this.updatePull(p.worldX, p.worldY);
    AudioManager.unlock();
  }

  onMove(p) {
    if (!this.dragging || p.id !== this.pointerId) return;
    this.updatePull(p.worldX, p.worldY);
  }

  onUp(p) {
    if (!this.dragging || p.id !== this.pointerId) return;
    this.dragging = false;
    const len = Math.hypot(this.pull.x, this.pull.y);
    if (len < 22) {
      // estiramiento insuficiente: el pájaro vuelve al bolsillo
      this.returnToRest();
      this.enable();
      return;
    }
    this.fire();
  }

  updatePull(px, py) {
    let dx = px - this.rest.x;
    let dy = py - this.rest.y;
    const len = Math.hypot(dx, dy);
    if (len > MAX_STRETCH) {
      dx = (dx / len) * MAX_STRETCH;
      dy = (dy / len) * MAX_STRETCH;
    }
    // no dejar que el pájaro se hunda en el suelo
    if (this.rest.y + dy > GROUND_Y - this.bird.radius) dy = GROUND_Y - this.bird.radius - this.rest.y;
    this.pull = { x: dx, y: dy };
    this.pocket = { x: this.rest.x + dx, y: this.rest.y + dy };
    const s = this.bird.sprite;
    s.setPosition(this.pocket.x, this.pocket.y);
    // el pájaro mira hacia donde saldrá disparado
    if (Math.hypot(dx, dy) > 10) s.setRotation(Math.atan2(-dy, -dx));
    this.drawBands();
    const k = Math.hypot(dx, dy) / MAX_STRETCH;
    const now = this.scene.time.now;
    if (now - this.lastStretchSfx > 90 && Math.abs(k - (this.lastK || 0)) > 0.04) {
      this.lastStretchSfx = now;
      this.lastK = k;
      AudioManager.play('stretch', { pitch: k, minGap: 0.05 });
    }
    if (this.showTrajectory) this.updateDots();
  }

  returnToRest() {
    const s = this.bird.sprite;
    this.pull = { x: 0, y: 0 };
    this.scene.tweens.add({
      targets: s,
      x: this.rest.x,
      y: this.rest.y,
      rotation: 0,
      duration: 250,
      ease: 'Back.easeOut',
      onUpdate: () => {
        this.pocket = { x: s.x, y: s.y };
        this.drawBands();
      },
    });
    this.hideDots();
  }

  /** Velocidad de lanzamiento para un estiramiento dado */
  velocityFor(pull) {
    const len = Math.hypot(pull.x, pull.y);
    const k = Math.min(1, len / MAX_STRETCH);
    const speed = k * LAUNCH_SPEED_MAX * this.speedScale;
    return { x: (-pull.x / (len || 1)) * speed, y: (-pull.y / (len || 1)) * speed };
  }

  /** Dispara con el estiramiento actual */
  fire() {
    const bird = this.bird;
    if (!bird) return;
    const v = this.velocityFor(this.pull);
    const from = { x: this.pocket.x, y: this.pocket.y };
    this.bird = null;
    this.disable();
    // la goma vuelve con un rebote elástico
    const p = { x: from.x, y: from.y };
    this.scene.tweens.add({
      targets: p,
      x: this.rest.x,
      y: this.rest.y,
      duration: 380,
      ease: 'Elastic.easeOut',
      easeParams: [1.2, 0.35],
      onUpdate: () => {
        this.pocket = { x: p.x, y: p.y };
        this.drawBands();
      },
    });
    this.pull = { x: 0, y: 0 };
    AudioManager.play('launch');
    this.onLaunch(bird, v.x, v.y, from);
  }

  /** Disparo programático (ganchos de test): ángulo en grados (0 = derecha, 45 = arriba-derecha) */
  fireAt(angleDeg, power01) {
    if (!this.bird) return false;
    const a = Phaser.Math.DegToRad(angleDeg);
    const len = Phaser.Math.Clamp(power01, 0.05, 1) * MAX_STRETCH;
    const pull = { x: -Math.cos(a) * len, y: Math.sin(a) * len };
    this.pull = pull;
    this.pocket = { x: this.rest.x + pull.x, y: this.rest.y + pull.y };
    this.bird.sprite.setPosition(this.pocket.x, this.pocket.y);
    this.fire();
    return true;
  }

  // ---------------------------------------------------------------------------
  // Dibujo
  // ---------------------------------------------------------------------------
  drawBands() {
    const gB = this.gBack;
    const gF = this.gFront;
    gB.clear();
    gF.clear();
    const p = this.pocket;
    const stretch = Math.hypot(p.x - this.rest.x, p.y - this.rest.y) / MAX_STRETCH;
    const w = Phaser.Math.Linear(11, 6, Math.min(1, stretch));
    const r = this.bird ? this.bird.radius : 16;
    // punto de agarre: detrás del pájaro (lado opuesto a la dirección de salida)
    let dirx = this.rest.x - p.x,
      diry = this.rest.y - p.y;
    const dl = Math.hypot(dirx, diry);
    if (dl > 1) {
      dirx /= dl;
      diry /= dl;
    } else {
      dirx = 1;
      diry = 0;
    }
    const hold = this.bird ? { x: p.x - dirx * r * 0.85, y: p.y - diry * r * 0.85 } : { x: p.x, y: p.y + 6 };

    // goma trasera + bolsa de cuero (detrás del pájaro)
    gB.lineStyle(w, BAND_COLOR, 1);
    gB.lineBetween(this.anchorBack.x, this.anchorBack.y, hold.x, hold.y);
    gB.lineStyle(w * 0.35, BAND_HIGHLIGHT, 1);
    gB.lineBetween(this.anchorBack.x, this.anchorBack.y - 2, hold.x, hold.y - 2);
    gB.fillStyle(0x3b2414, 1);
    gB.fillEllipse(hold.x, hold.y, 18, Math.max(18, r * 1.3));

    // goma delantera (por delante del pájaro)
    gF.lineStyle(w, BAND_COLOR, 1);
    gF.lineBetween(this.anchorFront.x, this.anchorFront.y, hold.x, hold.y);
    gF.lineStyle(w * 0.35, BAND_HIGHLIGHT, 1);
    gF.lineBetween(this.anchorFront.x, this.anchorFront.y - 2, hold.x, hold.y - 2);
  }

  /**
   * Simula la trayectoria con el mismo integrador que Matter (Verlet con frictionAir).
   * EXPANSIÓN 2.0: usa la gravedad ACTUAL del nivel (scene.gravity, p.ej. level.gravity {y:0.55})
   * y la escala de gravedad del pájaro cargado (bird.gravityScale {x,y}, por defecto 1).
   */
  predict(vx, vy, x0, y0, steps = 160) {
    const grav = this.scene.gravity || { x: 0, y: PHYS.gravityY };
    const gs = (this.bird && this.bird.gravityScale) || { x: 1, y: 1 };
    const gy = (grav.y ?? PHYS.gravityY) * (gs.y ?? 1);
    // mismo orden de operaciones que la v1 (resultado idéntico con gravedad 1)
    const g = gy * 0.001 * PHYS.fixedDelta * PHYS.fixedDelta;
    // 3.0: el viento (scene.wind, solo empuja a los pájaros) se suma a la gravedad lateral
    const wind = (this.scene.wind && this.scene.wind.x) || 0;
    const gx = ((grav.x || 0) + wind) * (gs.x ?? 1) * 0.001 * PHYS.fixedDelta * PHYS.fixedDelta;
    const fa = 1 - BIRD_FRICTION_AIR;
    const pts = [];
    let x = x0,
      y = y0;
    // 4.0 (world11, aditivo): scene.trajectoryMods = [fn(st, g, i)] permite que una mecánica corrija la trayectoria
    // prevista (zonas de gravedad invertida, portales): st = {x, y, vx, vy} ANTES del paso i (1…); g = gravedad por paso.
    const mods = this.scene.trajectoryMods && this.scene.trajectoryMods.length ? this.scene.trajectoryMods : null;
    const st = mods ? { x, y, vx, vy } : null;
    for (let i = 1; i <= steps; i++) {
      if (mods) {
        st.x = x;
        st.y = y;
        st.vx = vx;
        st.vy = vy;
        for (const fn of mods) fn(st, g, i);
        x = st.x;
        y = st.y;
        vx = st.vx;
        vy = st.vy;
      }
      vx = vx * fa + gx;
      vy = vy * fa + g;
      x += vx;
      y += vy;
      pts.push({ x, y });
      if (y > GROUND_Y || x > WORLD_W || x < 0) break;
    }
    return pts;
  }

  updateDots() {
    const v = this.velocityFor(this.pull);
    const pts = this.predict(v.x, v.y, this.pocket.x, this.pocket.y);
    const every = 4;
    let di = 0;
    // 4.0 (world11, aditivo): scene.aimDotLimit (0…1) acorta la línea de puntería (Destructor de Dimensiones)
    const maxDots = Math.max(4, Math.round(DOTS * (this.scene.aimDotLimit ?? 1)));
    for (let i = every - 1; i < pts.length && di < maxDots; i += every, di++) {
      const d = this.dots[di];
      const t = di / DOTS;
      d.setPosition(pts[i].x, pts[i].y)
        .setVisible(true)
        .setAlpha(0.95 - t * 0.7)
        .setScale(0.75 - t * 0.4);
    }
    for (; di < DOTS; di++) this.dots[di].setVisible(false);
  }

  hideDots() {
    for (const d of this.dots) d.setVisible(false);
  }
}
