// MECÁNICAS DE CONFIGURACIÓN 3.0 (dueño: agente "mechanics"). Formato de systems/MechanicsSystem.js:
//   type → { create(scene, cfg, level), update(time, dt), destroy(), ...ganchos del bus }
//   `this` = instancia (scene, cfg, level, api, mechanicType). Se usan desde level.mechanics:[{type, ...cfg}].
// Contrato, firmas y ejemplos: docs/V3_SPEC.md §10. Prefabs que las montan: data/levels/prefabs.js.
// Niveles de prueba (uno por mecánica): data/levels/lab.js.
//
//   rotatingPlatform  plataforma que gira sobre un eje (obj_hub). cfg {x, y, w=260, h=22, speed=0.6 rad/s,
//                     m='stone', tag='rotor', invulnerable=true, phase=0 (grados), start=true}
//   gravityZone       zona con otra gravedad para todo lo que entra. cfg {x, y, w, h, factor=0.35
//                     (1 = normal, 0 = flota, <0 = sube), kinds=['bird','enemy','block'], color}
//   pit               foso BAJO el nivel del suelo (búnker subterráneo). cfg {x, w=220, depth=90, abyss=false}
//   collapsingGround  terreno que se hunde por tramos. cfg {from, to, segments=4, everyTurns=1, startTurn=1,
//                     depth=70, abyss=false, order='ltr'|'rtl'|'out'|'in', warnMs=1100, trigger='turn'|'manual'}
//   suspended         estructuras colgadas de cuerdas (restricciones Matter, obj_ropehook). cfg {tag,
//                     anchors:[{x, y}], cuttable=true, cutsPerBird=2}. Un pájaro que cruza una cuerda la corta.
//   shieldGenerator   cúpula (sólida para los pájaros, inmunidad para lo de dentro) mientras viva su
//                     generador (obj_shieldgen). cfg {x, y|base, radius=220, hp=60, dome:{x, y, radius},
//                     targets='all'|'enemies'|'blocks', correct:n, streak:n, solid=true, tag}
//   cores             núcleos de energía (obj_core) que hay que destruir TODOS. cfg {cores:[{x, y, hp}],
//                     required, hp=40, blast=120, powers:'tag', defeatAll=false, fixed=true}
//   trap              trampas. cfg {kind:'glove'|'drop'|'hiddenTnt', trigger:'touch'|'turn:n'|'structure:tag'|
//                     'manual', id, …}  glove: {x, y, dir=-60, power=17, radius=90, rearm}
//                     drop: {targetTag, x, y (placa de presión)}   hiddenTnt: {tag}
//   protector         enemigos que se protegen. cfg {guardType|guardTag, radius=260, reduce=0.5, mutual}
//   phases            niveles por fases (también level.phases). cfg {phases:[{name, blocks, enemies,
//                     mechanics, birds, focusX, clear=true}]}
//
// Reglas (8-9 años): todo se ve venir, nada castiga y ningún nivel queda sin solución.

import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import AudioManager from '../../core/AudioManager.js';
import { DEPTHS, GAME_W, GROUND_Y } from '../../config/constants.js';
import Terrain from '../../physics/Terrain.js';
import { BirdTouch, segDist, makeRng, hashString } from '../util.js';
import { MechHud, releaseBlocks, segSegDist, markBird, BIRD_BIT, DOME_CAT } from './v3util.js';

const M = () => Phaser.Physics.Matter.Matter;
const STEP_G = 0.2778; // px/paso que suma la gravedad 1 en cada paso de 1/60 s (Matter, escala 0.001)
const sfx = (name, opts) => AudioManager.play(name, opts);
const alive = (o) => o && o.scene;
const kill = (o) => {
  if (alive(o)) o.destroy();
};
/** ¿La escena se está cerrando? (en destroy() no hay que animar ni tocar la física) */
const closing = (scene) => !scene.sys || !scene.sys.isActive() || (scene.systems && scene.systems.destroyed);
/** Aviso al sistema de mecanismos (triggers 'cores', 'phase:n', 'shield'…) */
const notify = (scene, kind, arg) => {
  const ms = scene.systems && scene.systems.get('MechanismsSystem');
  if (ms && typeof ms.signal === 'function') ms.signal(kind, arg);
};
const addFilter = (ent, fn) => {
  if (!ent.damageFilters) ent.damageFilters = [];
  if (!ent.damageFilters.includes(fn)) ent.damageFilters.push(fn);
};
const dropFilter = (ent, fn) => {
  if (ent && ent.damageFilters) ent.damageFilters = ent.damageFilters.filter((f) => f !== fn);
};

// =========================================================================== TRAMPAS (kinds de `trap`)
const trapBase = {
  /** trigger: 'touch' (por defecto) | 'turn:n' | 'structure:tag' | 'manual' */
  parseTrigger() {
    const [kind, arg] = String(this.cfg.trigger || 'touch').split(':');
    this.trigKind = kind;
    this.trigArg = arg ?? null;
    this.armed = true;
    this.id = this.cfg.id || null;
  },
  onAimStart(bird, turn) {
    if (this.rearmOnAim && !this.armed) this.rearm();
    if (this.armed && this.trigKind === 'turn' && turn === Number(this.trigArg || 1)) this.fire();
  },
  onStructureDestroyed(tag) {
    if (this.armed && this.trigKind === 'structure' && tag === this.trigArg) this.fire();
  },
};

const TRAPS = {
  // ------------------------------------------------------------------ guante con muelle (trap_glove)
  glove: {
    ...trapBase,
    init() {
      const { scene, cfg } = this;
      this.parseTrigger();
      this.x = cfg.x ?? 1500;
      const size = (this.size = cfg.size ?? 84);
      this.y = cfg.y ?? (cfg.base ?? GROUND_Y) - size / 2;
      this.dir = Phaser.Math.DegToRad(cfg.dir ?? -60);
      this.power = cfg.power ?? 17;
      this.radius = cfg.radius ?? 90;
      this.rearmOnAim = cfg.rearm === true || cfg.rearm === 'turn';
      this.fired = 0;
      this.block = null;
      PlaceholderFactory.ensure(scene, 'trap_glove');
      this.api.spawnBlock(
        { m: 'wood', texture: 'trap_glove', x: this.x, y: this.y, w: size, h: size, static: true, invulnerable: true, tag: cfg.tag || 'trap-glove' },
        {
          anim: false,
          onCreated: (b) => {
            this.block = b;
            // el dibujo apunta arriba-derecha: se voltea si el guante golpea hacia la izquierda
            if (Math.cos(this.dir) < 0) b.sprite.setFlipX(true);
          },
        },
      );
      this.api.hint(cfg.hint || '¡Cuidado con el guante! Lanza por los aires lo que se le acerca');
    },
    mouth() {
      return { x: this.x + Math.cos(this.dir) * this.size * 0.35, y: this.y + Math.sin(this.dir) * this.size * 0.35 };
    },
    update() {
      if (!this.armed || this.trigKind !== 'touch') return;
      const m = this.mouth();
      for (const b of this.api.birds()) {
        if (Math.hypot(b.x - m.x, b.y - m.y) < this.radius) return this.fire();
      }
    },
    onBirdImpact(bird, other) {
      if (this.armed && this.trigKind === 'touch' && other && other === this.block) this.fire();
    },
    rearm() {
      this.armed = true;
      if (this.block && !this.block.dead) this.block.sprite.clearTint();
    },
    /** ¡PAM! Todo lo que hay delante sale despedido en la dirección del guante */
    fire() {
      if (!this.armed) return false;
      this.armed = false;
      this.fired++;
      const { scene, api } = this;
      const m = this.mouth();
      const reach = this.radius * 1.3;
      const vx = Math.cos(this.dir) * this.power;
      const vy = Math.sin(this.dir) * this.power;
      const Body = M().Body;
      const hit = [];
      for (const b of api.birds()) if (Math.hypot(b.x - m.x, b.y - m.y) < reach) hit.push(b);
      for (const e of api.enemies()) if (!e.body.isStatic && Math.hypot(e.x - m.x, e.y - m.y) < reach) hit.push(e);
      for (const b of api.blocks()) if (b !== this.block && !b.body.isStatic && Math.hypot(b.x - m.x, b.y - m.y) < reach) hit.push(b);
      if (scene.destruction) scene.destruction.wakeAll();
      for (const e of hit) {
        // al pájaro lo coloca delante del guante: sale limpio en su dirección (sin chocar con la caja)
        if (e.kind === 'bird') {
          const d = (this.size / 2 + (e.radius || 22) + 8) / Math.max(Math.abs(Math.cos(this.dir)), Math.abs(Math.sin(this.dir)));
          Body.setPosition(e.body, { x: this.x + Math.cos(this.dir) * d, y: this.y + Math.sin(this.dir) * d });
        }
        Body.setVelocity(e.body, { x: vx, y: vy });
        if (e.kind === 'enemy') api.damage(e, this.cfg.damage ?? 12, { type: 'mechanic', id: 'trap' });
      }
      sfx('mech_glove');
      api.burst('star', m.x, m.y, 10);
      api.floatText(m.x, m.y - 50, '¡PAM!', { color: '#FF5A5F', size: 44 });
      api.shake(120, 0.006);
      const b = this.block;
      if (b && !b.dead) {
        const sp = b.sprite;
        scene.tweens.add({
          targets: sp,
          scaleX: b.baseScaleX * 1.45,
          scaleY: b.baseScaleY * 1.45,
          duration: 90,
          yoyo: true,
          ease: 'Quad.easeOut',
          onComplete: () => {
            if (b.dead) return;
            sp.setScale(b.baseScaleX, b.baseScaleY);
            if (!this.rearmOnAim) sp.setTint(0x9e9e9e); // gastado: ya no dispara
          },
        });
      }
      return true;
    },
    destroy() {
      this.block = null;
    },
  },

  // ------------------------------------------------------------------ bloques que caen (rocas sujetas)
  drop: {
    ...trapBase,
    init() {
      const { scene, cfg } = this;
      this.parseTrigger();
      this.touch = new BirdTouch();
      this.blocks = this.api.blocksByTag(cfg.targetTag).filter((b) => b.body.isStatic);
      PlaceholderFactory.ensure(scene, 'trap_clamp');
      // pinza sobre cada bloque sujeto: se ve que "algo lo aguanta"
      this.clamps = this.blocks.map((b) => {
        const img = scene.add.image(b.x, b.y - b.h / 2 - 8, 'trap_clamp').setDepth(DEPTHS.blocks + 0.4);
        img.setScale(Math.min(1, Math.max(0.5, b.w / 90)) * (46 / img.width));
        return img;
      });
      this.plate = null;
      if (this.trigKind === 'touch') {
        PlaceholderFactory.ensure(scene, 'trap_plate');
        this.px = cfg.x ?? (this.blocks[0] ? this.blocks[0].x : 1500);
        this.py = cfg.y ?? GROUND_Y - 12;
        this.pr = cfg.radius ?? 34;
        this.plate = scene.add.image(this.px, this.py, 'trap_plate').setDepth(DEPTHS.blocks - 0.2);
        this.plate.setScale(64 / this.plate.width);
        this.plateTween = scene.tweens.add({ targets: this.plate, alpha: { from: 1, to: 0.6 }, duration: 600, yoyo: true, repeat: -1 });
        this.api.hint(cfg.hint || '¡Un botón rojo! Dale con un pájaro y verás lo que cae');
      }
    },
    onBirdUpdate(bird) {
      if (!this.armed || !this.plate) return;
      this.touch.step(bird, (x0, y0, x1, y1) => {
        if (this.armed && segDist(this.px, this.py, x0, y0, x1, y1) < this.pr + (bird.radius || 20) * 0.7) this.fire();
      });
    },
    onBirdFinished(bird) {
      this.touch.forget(bird);
    },
    fire() {
      if (!this.armed) return false;
      this.armed = false;
      const { scene, api } = this;
      const live = this.blocks.filter((b) => !b.dead);
      if (this.plate) {
        if (this.plateTween) this.plateTween.stop();
        this.plate.setAlpha(1).setTint(0x9e9e9e);
        this.plate.scaleY *= 0.6;
        api.burst('spark', this.px, this.py, 8, 0xff8a80);
      }
      sfx('mech_trap');
      if (!live.length) return true;
      api.floatText(live[0].x, live[0].y - 60, '¡Trampa!', { color: '#FFC93C', size: 40 });
      // aviso: las pinzas tiemblan un momento y sueltan
      this.clamps.forEach((c) => alive(c) && scene.tweens.add({ targets: c, x: c.x + 4, duration: 50, yoyo: true, repeat: 3 }));
      api.after(cfgMs(this.cfg.delay, 380), () => {
        this.clamps.forEach((c) => {
          if (!alive(c)) return;
          api.burst('spark', c.x, c.y, 5, 0xfff176);
          scene.tweens.add({ targets: c, y: c.y - 30, alpha: 0, duration: 260, onComplete: () => c.destroy() });
        });
        this.clamps = [];
        this.blocks = releaseBlocks(scene, live, { vy: this.cfg.vy ?? 2 });
        sfx('stone', { intensity: 0.7 });
      });
      return true;
    },
    destroy() {
      if (this.plateTween) this.plateTween.stop();
      kill(this.plate);
      (this.clamps || []).forEach(kill);
      this.clamps = [];
      this.blocks = [];
    },
  },

  // ------------------------------------------------------------------ TNT oculto (bloque disfrazado)
  hiddenTnt: {
    init() {
      const { scene, cfg } = this;
      this.armed = true;
      this.id = cfg.id || null;
      // los bloques (m:'tnt' con textura de otro material) están en level.blocks; aquí solo la mecha que chispea
      this.items = this.api
        .blocksByTag(cfg.tag || 'tnt-oculto')
        .map((b) => {
          const s = scene.add.image(b.x, b.y, 'particle_spark').setDepth(DEPTHS.blocks + 0.6).setBlendMode('ADD').setScale(0.9);
          const tw = scene.tweens.add({ targets: s, alpha: { from: 0.15, to: 1 }, scale: { from: 0.5, to: 1.1 }, duration: 420, yoyo: true, repeat: -1 });
          return { b, s, tw };
        });
    },
    update() {
      for (const it of this.items) {
        if (it.b.dead) {
          if (alive(it.s)) {
            it.tw.stop();
            it.s.destroy();
          }
          continue;
        }
        const a = it.b.body.angle;
        const ox = it.b.w / 2 - 6;
        const oy = -it.b.h / 2 + 4;
        it.s.setPosition(it.b.x + ox * Math.cos(a) - oy * Math.sin(a), it.b.y + ox * Math.sin(a) + oy * Math.cos(a));
      }
    },
    /** Lo detona un mecanismo (acción fireTrap) */
    fire() {
      let n = 0;
      for (const it of this.items) {
        if (it.b.dead) continue;
        this.scene.destruction.breakBlock(it.b, { source: { type: 'mechanic', id: 'trap' } });
        n++;
      }
      return n > 0;
    },
    destroy() {
      (this.items || []).forEach((it) => {
        it.tw.stop();
        kill(it.s);
      });
      this.items = [];
    },
  },
};
const cfgMs = (v, d) => (Number.isFinite(v) ? v : d);

const DEFS = {
  // ===================================================================== PLATAFORMA GIRATORIA
  rotatingPlatform: {
    create(scene, cfg) {
      const x = cfg.x ?? 1600;
      const y = cfg.y ?? 520;
      this.hub = null;
      this.block = null;
      this.speed = cfg.speed ?? 0.6;
      this.running = cfg.start !== false;
      this.api.spawnBlock(
        {
          m: cfg.m || 'stone',
          x,
          y,
          w: cfg.w ?? 260,
          h: cfg.h ?? 22,
          angle: cfg.phase || 0,
          static: true,
          invulnerable: cfg.invulnerable !== false,
          tag: cfg.tag || 'rotor',
          move: { type: 'rotate', speed: this.running ? this.speed : 1e-6 },
        },
        { anim: false, onCreated: (b) => (this.block = b) },
      );
      const key = PlaceholderFactory.ensure(scene, 'obj_hub');
      this.hub = scene.add.image(x, y, key).setDepth(DEPTHS.blocks + 0.5);
      this.hub.setScale((cfg.hubSize ?? 64) / Math.max(this.hub.width, this.hub.height));
    },
    /** Cambia la velocidad sin saltos (mecanismos: acción spinPlatform). 0 = parada */
    setSpeed(v) {
      const b = this.block;
      if (!b || b.dead || !b.mover) return false;
      const t = this.scene.physTime || 0;
      const nv = v || 1e-6;
      b.mover.a0 = b.body.angle - (nv * t) / 1000;
      b.mover.speed = nv;
      this.speed = v;
      this.running = !!v;
      return true;
    },
    update() {
      // el eje gira con la plataforma; si la rompen (invulnerable:false), el eje se queda quieto
      if (this.hub && this.block && !this.block.dead) this.hub.rotation = this.block.body.angle;
    },
    destroy() {
      kill(this.hub);
      this.hub = null;
    },
  },

  // ===================================================================== ZONA DE GRAVEDAD
  gravityZone: {
    create(scene, cfg) {
      const x = cfg.x ?? 1500;
      const y = cfg.y ?? 450;
      const w = cfg.w ?? 260;
      const h = cfg.h ?? 420;
      this.factor = cfg.factor ?? 0.35;
      const color = cfg.color ?? (this.factor < 0 ? 0xb388ff : this.factor < 1 ? 0x80d8ff : 0xffab91);
      this.zone = this.api.createZone({
        x,
        y,
        w,
        h,
        kinds: cfg.kinds || ['bird', 'enemy', 'block'],
        visual: { color, alpha: 0.16 },
        onStay: (e) => this.stay(e),
      });
      this.stepHandler = () => this.step();
      scene.matter.world.on('beforeupdate', this.stepHandler);
      if (scene.destruction) scene.destruction.wakeAll();
      // flechas que indican hacia dónde "pesa" la zona
      this.marks = [];
      const up = this.factor < 1;
      for (let i = 0; i < 3; i++) {
        const t = scene.add
          .image(x + (i - 1) * (w / 3.2), y, PlaceholderFactory.ensure(scene, 'fx_gz_arrow'))
          .setFlipY(!up)
          .setScale(0.56)
          .setAlpha(0.55)
          .setDepth(DEPTHS.blocks - 0.8);
        scene.tweens.add({ targets: t, y: y + (up ? -1 : 1) * (h / 2 - 30), alpha: 0, duration: 1600, delay: i * 350, repeat: -1 });
        this.marks.push(t);
      }
    },
    /**
     * Cada PASO de física (beforeupdate): fuerza vertical extra para que, dentro de la zona, la gravedad
     * total sea gravedad × factor. Es exactamente lo que hace Matter con la gravedad (masa × g × escala),
     * así que no acumula nada entre frames: da igual cuánto tarde el jugador en responder o apuntar.
     * Los cuerpos dormidos no reciben gravedad de Matter y tampoco esta corrección (siguen en reposo).
     */
    step() {
      const zone = this.zone;
      if (!zone || zone.dead || !zone.inside.size) return;
      const grav = this.scene.matter.world.engine.gravity;
      const k = (grav.scale ?? 0.001) * grav.y * (this.factor - 1);
      if (!k) return;
      for (const e of zone.inside) {
        const body = e.body;
        if (!body || e.dead || e.state === 'done' || body.isStatic || body.ignoreGravity) continue;
        if (body.isSleeping) {
          // solo la gravedad INVERTIDA tiene que despertar lo que descansa (se lo lleva hacia arriba)
          if (this.factor < 0) M().Sleeping.set(body, false);
          else continue;
        }
        body.force.y += body.mass * k;
      }
    },
    /** Cada frame, solo con gravedad invertida: tope de subida y techo blando */
    stay(e) {
      if (this.factor >= 0) return;
      const body = e.body;
      if (!body || body.isStatic || body.ignoreGravity) return;
      // INTEGRACIÓN 3.0: con gravedad invertida, enemigos y bloques no pueden salir despedidos del mundo
      // (un enemigo perdido en el cielo dejaba el nivel sin poder ganarse): tope de subida y techo blando.
      if (e !== this.api.currentBird()) {
        let vy = Math.max(body.velocity.y, -7);
        if (body.position.y < 70) vy = Math.max(vy, 1.5);
        if (vy !== body.velocity.y) M().Body.setVelocity(body, { x: body.velocity.x, y: vy });
      }
    },
    destroy() {
      if (this.stepHandler) {
        try {
          this.scene.matter.world.off('beforeupdate', this.stepHandler);
        } catch (e) {
          /* escena cerrada */
        }
        this.stepHandler = null;
      }
      if (this.zone) this.zone.destroy();
      (this.marks || []).forEach((t) => t.scene && t.destroy());
      this.marks = [];
    },
  },

  // ===================================================================== FOSO (búnker bajo el suelo)
  pit: {
    create(scene, cfg) {
      const x = cfg.x ?? 1700;
      const w = cfg.w ?? 220;
      this.hole = Terrain.get(scene).addHole({ x1: x - w / 2, x2: x + w / 2, depth: cfg.depth ?? 90, abyss: !!cfg.abyss });
    },
    destroy() {
      this.hole = null; // el gestor de terreno se limpia solo al cerrar la escena
    },
  },

  // ===================================================================== TERRENO QUE SE DERRUMBA
  collapsingGround: {
    create(scene, cfg) {
      const from = Math.min(cfg.from ?? 1300, cfg.to ?? 2100);
      const to = Math.max(cfg.from ?? 1300, cfg.to ?? 2100);
      const n = Math.max(1, Math.round(cfg.segments ?? 4));
      const w = (to - from) / n;
      let idx = [...Array(n).keys()];
      if (cfg.order === 'rtl') idx.reverse();
      else if (cfg.order === 'out' || cfg.order === 'in') {
        const c = (n - 1) / 2;
        idx.sort((a, b) => Math.abs(a - c) - Math.abs(b - c) || a - b);
        if (cfg.order === 'in') idx.reverse();
      }
      this.segs = idx.map((i) => ({ x1: from + i * w, x2: from + (i + 1) * w, done: false, warned: false }));
      this.k = 0; // siguiente tramo
      this.turns = 0;
      this.every = Math.max(1, cfg.everyTurns ?? 1);
      this.startTurn = cfg.startTurn ?? 1;
      this.depth = cfg.depth ?? 70;
      this.warnMs = cfg.warnMs ?? 1100;
      this.manual = cfg.trigger === 'manual';
      this.g = scene.add.graphics().setDepth(DEPTHS.ground + 0.7);
      this.drawCracks();
      PlaceholderFactory.ensure(scene, 'block_earth');
      this.api.hint(cfg.hint || (this.manual ? '¡El suelo está agrietado! Los aciertos lo hunden' : '¡El suelo está agrietado! Se hunde un trozo después de cada disparo'));
    },
    get remaining() {
      return this.segs.length - this.k;
    },
    /** Grietas en el tramo que va a caer (el siguiente: bien marcadas; el resto: finas) */
    drawCracks() {
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      this.segs.forEach((s, i) => {
        if (s.done) return;
        const next = i === this.k || s.warned;
        // RNG propio con semilla (las grietas no bailan al redibujar y no se toca el RNG global)
        const r = makeRng(hashString(`crack${Math.round(s.x1)}`));
        const rng = { between: (lo, hi) => Math.round(r.between(lo, hi)) };
        const lines = next ? 5 : 2;
        g.lineStyle(next ? 4 : 2, 0x2b1a10, next ? 0.95 : 0.45);
        for (let l = 0; l < lines; l++) {
          let x = s.x1 + ((l + 0.5) * (s.x2 - s.x1)) / lines + rng.between(-8, 8);
          let y = GROUND_Y + 1;
          g.beginPath();
          g.moveTo(x, y);
          const steps = next ? 5 : 3;
          for (let j = 0; j < steps; j++) {
            x += rng.between(-14, 14);
            y += rng.between(8, 16);
            g.lineTo(x, y);
          }
          g.strokePath();
        }
        if (next) {
          // borde resaltado: "este trozo es el siguiente"
          g.lineStyle(3, 0xffc93c, 0.8);
          g.lineBetween(s.x1 + 4, GROUND_Y + 2, s.x2 - 4, GROUND_Y + 2);
        }
      });
    },
    onTurnResolved() {
      if (this.manual) return null;
      this.turns++;
      if (this.turns < this.startTurn || (this.turns - this.startTurn) % this.every) return null;
      return this.collapseNext();
    },
    /** Avisa y hunde el siguiente tramo. Devuelve el interludio {waitMs, focusX} o null si no quedan */
    collapseNext() {
      const seg = this.segs[this.k];
      if (!seg) return null;
      this.k++;
      seg.warned = true;
      const { api } = this;
      const cx = (seg.x1 + seg.x2) / 2;
      this.drawCracks();
      api.warnRing(cx, GROUND_Y - 6, (seg.x2 - seg.x1) / 2, { ms: this.warnMs, color: 0xffc93c });
      api.shake(this.warnMs * 0.8, 0.004);
      sfx('mech_rumble');
      api.after(this.warnMs, () => this.collapse(seg));
      return { waitMs: this.warnMs + 1100, focusX: cx - GAME_W / 2 };
    },
    collapse(seg) {
      if (seg.done || closing(this.scene)) return;
      seg.done = true;
      const { scene, api } = this;
      // el derrumbe AUTOMÁTICO tira estructuras pero no gana el nivel solo: los gremlins que caen quedan
      // malheridos en el hoyo y hay que rematarlos (el que se gana con aciertos, trigger manual, sí cuenta)
      if (!this.manual) api.hazard(5000);
      Terrain.get(scene).addHole({ x1: seg.x1, x2: seg.x2, depth: this.depth, abyss: !!this.cfg.abyss });
      const w = seg.x2 - seg.x1;
      sfx('mech_collapse');
      api.shake(260, 0.012);
      for (let i = 0; i < 5; i++) api.burst('dust', seg.x1 + ((i + 0.5) * w) / 5, GROUND_Y + 6, 5, 0xb08d57);
      // cascotes que caen (solo visual)
      const n = Math.max(3, Math.round(w / 60));
      for (let i = 0; i < n; i++) {
        const img = scene.add.image(seg.x1 + ((i + 0.5) * w) / n, GROUND_Y + 14, 'block_earth').setDepth(DEPTHS.ground + 0.8);
        img.setDisplaySize(w / n + 4, 30);
        scene.tweens.add({ targets: img, y: GROUND_Y + Math.min(this.depth, 110) + 20, angle: Phaser.Math.Between(-40, 40), alpha: 0, duration: 420 + i * 40, ease: 'Quad.easeIn', onComplete: () => img.destroy() });
      }
      this.drawCracks();
      notify(scene, 'collapse', this.k);
    },
    destroy() {
      kill(this.g);
      this.g = null;
    },
  },

  // ===================================================================== ESTRUCTURAS SUSPENDIDAS
  suspended: {
    create(scene, cfg) {
      this.ropes = [];
      this.touch = new BirdTouch();
      this.cuttable = cfg.cuttable !== false;
      this.g = scene.add.graphics().setDepth(DEPTHS.blocks - 0.3);
      PlaceholderFactory.ensure(scene, 'obj_ropehook');
      const tagged = this.api.blocksByTag(cfg.tag).filter((b) => !b.body.isStatic);
      let hang = tagged.filter((b) => b.def.hang);
      if (!hang.length && tagged.length) hang = [tagged.slice().sort((a, b) => b.w - a.w || b.y - a.y)[0]];
      this.hang = hang;
      const anchorY = cfg.anchorY ?? -30;
      const anchors = Array.isArray(cfg.anchors) && cfg.anchors.length ? cfg.anchors : hang.flatMap((b) => (b.w > 90 ? [{ x: b.x - b.w / 2 - 20, y: anchorY }, { x: b.x + b.w / 2 + 20, y: anchorY }] : [{ x: b.x, y: anchorY }]));
      const world = scene.matter.world;
      const Mx = M();
      for (const a of anchors) {
        // cada cuerda se engancha al bloque colgado más cercano, en el extremo de su cara superior
        const b = hang.slice().sort((p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x))[0];
        if (!b) continue;
        const lx = Phaser.Math.Clamp(a.x - b.x, -(b.w / 2 - 12), b.w / 2 - 12);
        const ly = -b.h / 2;
        const ang = b.body.angle;
        const pB = { x: lx * Math.cos(ang) - ly * Math.sin(ang), y: lx * Math.sin(ang) + ly * Math.cos(ang) };
        const length = Math.hypot(b.x + pB.x - a.x, b.y + pB.y - a.y);
        const c = Mx.Constraint.create({ pointA: { x: a.x, y: a.y }, bodyB: b.body, pointB: pB, length, stiffness: cfg.stiffness ?? 1, damping: 0.12, label: 'rope' });
        world.add(c);
        const hook = scene.add.image(b.x + pB.x, b.y + pB.y, 'obj_ropehook').setOrigin(0.5, 0.86).setDepth(DEPTHS.blocks + 0.3);
        hook.setScale(58 / hook.height);
        this.ropes.push({ c, block: b, anchor: { x: a.x, y: a.y }, hook, cut: false, length });
        b.body.frictionAir = Math.max(b.body.frictionAir, 0.02); // se balancea, pero se calma pronto
        b.suspended = true;
      }
      world.engine.constraintIterations = Math.max(world.engine.constraintIterations || 2, 4);
      if (this.cuttable && !cfg.silent) this.api.hint(cfg.hint || '¡Cuelga de unas cuerdas! Si un pájaro las cruza, se cortan');
      this.draw();
    },
    get ropesLeft() {
      return this.ropes.filter((r) => !r.cut).length;
    },
    end(r) {
      return { x: r.block.x + r.c.pointB.x, y: r.block.y + r.c.pointB.y };
    },
    draw() {
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      for (const r of this.ropes) {
        if (r.cut) continue;
        const e = this.end(r);
        const a = r.anchor;
        const chain = !this.cuttable;
        g.lineStyle(9, chain ? 0x455a64 : 0x5d4037, 1).lineBetween(a.x, a.y, e.x, e.y);
        g.lineStyle(5, chain ? 0x90a4ae : 0xc49a6c, 1).lineBetween(a.x, a.y, e.x, e.y);
        // trenzado: marcas cada 16 px
        const len = Math.hypot(e.x - a.x, e.y - a.y) || 1;
        const ux = (e.x - a.x) / len;
        const uy = (e.y - a.y) / len;
        g.lineStyle(2, chain ? 0x37474f : 0x8d6e4b, 0.9);
        for (let d = 8; d < len - 30; d += 16) g.lineBetween(a.x + ux * d - uy * 3, a.y + uy * d + ux * 3, a.x + ux * (d + 5) + uy * 3, a.y + uy * (d + 5) - ux * 3);
        // argolla del anclaje (si está dentro de la pantalla)
        if (a.y > 0) {
          g.fillStyle(0x37474f, 1).fillCircle(a.x, a.y, 9);
          g.fillStyle(0xb0bec5, 1).fillCircle(a.x, a.y, 5);
        }
        r.hook.setPosition(e.x, e.y).setRotation(Math.atan2(a.y - e.y, a.x - e.x) + Math.PI / 2);
      }
    },
    update() {
      let changed = false;
      for (const r of this.ropes) {
        if (r.cut) continue;
        if (r.block.dead) {
          this.release(r);
          changed = true;
          continue;
        }
        // una cuerda no empuja: si el bloque sube (golpe desde abajo), se afloja
        const e = this.end(r);
        const d = Math.hypot(e.x - r.anchor.x, e.y - r.anchor.y);
        r.c.stiffness = d < r.length - 3 ? 0.0005 : this.cfg.stiffness ?? 1;
      }
      if (changed && this.scene.destruction) this.scene.destruction.wakeAll();
      this.draw();
    },
    onBirdUpdate(bird) {
      if (!this.cuttable) return;
      const max = this.cfg.cutsPerBird ?? 2; // un pájaro no arrasa con todas las cuerdas del nivel
      this.touch.step(bird, (x0, y0, x1, y1) => {
        for (const r of this.ropes) {
          if (r.cut || (bird.ropeCuts || 0) >= max) continue;
          const e = this.end(r);
          if (segSegDist(x0, y0, x1, y1, r.anchor.x, r.anchor.y, e.x, e.y) < (bird.radius || 20) * 0.75) this.cutRope(r, bird);
        }
      });
    },
    onBirdFinished(bird) {
      this.touch.forget(bird);
    },
    /** Quita la restricción y el dibujo de una cuerda (sin efectos) */
    release(r) {
      if (r.cut) return;
      r.cut = true;
      try {
        this.scene.matter.world.remove(r.c);
      } catch (e) {
        /* ya quitada */
      }
      kill(r.hook);
    },
    cutRope(r, by = null) {
      if (!r || r.cut) return false;
      const { scene, api } = this;
      const e = this.end(r);
      const a = r.anchor;
      this.release(r);
      if (scene.destruction) scene.destruction.wakeAll();
      M().Sleeping.set(r.block.body, false);
      sfx('mech_snap');
      const mx = by ? by.x : (a.x + e.x) / 2;
      const my = by ? by.y : (a.y + e.y) / 2;
      if (by && by.body) {
        // la cuerda frena un poco al pájaro (y cada pájaro corta como mucho `cutsPerBird` cuerdas)
        by.ropeCuts = (by.ropeCuts || 0) + 1;
        M().Body.setVelocity(by.body, { x: by.body.velocity.x * 0.75, y: by.body.velocity.y * 0.75 });
      }
      api.burst('dust', mx, my, 6, 0xc49a6c);
      api.burst('star', mx, my, 4);
      api.floatText(mx, my - 30, '¡Cuerda cortada!', { color: '#FFE082', size: 30 });
      api.addScore(300);
      // los dos cabos se recogen
      const g2 = scene.add.graphics().setDepth(DEPTHS.blocks - 0.3);
      g2.lineStyle(5, 0xc49a6c, 1).lineBetween(a.x, a.y, mx, my).lineBetween(mx, my, e.x, e.y);
      scene.tweens.add({ targets: g2, alpha: 0, duration: 350, onComplete: () => g2.destroy() });
      notify(scene, 'rope', this.cfg.tag);
      return true;
    },
    /** Corta la cuerda i (o todas con 'all'): mecanismos y QA */
    cut(i = 'all') {
      const list = i === 'all' ? this.ropes.filter((r) => !r.cut) : [this.ropes.filter((r) => !r.cut)[Number(i) || 0]];
      let n = 0;
      for (const r of list) if (this.cutRope(r)) n++;
      return n;
    },
    destroy() {
      const off = closing(this.scene);
      for (const r of this.ropes || []) {
        if (!off && !r.cut) {
          try {
            this.scene.matter.world.remove(r.c);
          } catch (e) {
            /* ya quitada */
          }
        }
        kill(r.hook);
      }
      this.ropes = [];
      kill(this.g);
      this.g = null;
    },
  },

  // ===================================================================== GENERADOR DE ESCUDO
  shieldGenerator: {
    create(scene, cfg) {
      const w = cfg.size ?? 60;
      const h = Math.round(w * 1.5);
      const gx = (this.gx = cfg.x ?? 1700);
      const gy = (this.gy = cfg.y ?? (cfg.base ?? GROUND_Y) - h / 2);
      const d = cfg.dome || {};
      this.dome = { x: d.x ?? gx, y: d.y ?? (cfg.dome ? gy : gy + h / 2), r: d.radius ?? cfg.radius ?? 220 };
      this.targets = cfg.targets || 'all';
      this.on = true;
      this.gen = null;
      this.count = 0;
      this.protected = new Set();
      this.lastBark = 0;
      this.nextScan = 0;
      // filtro que anula el daño de lo que está dentro (una función por instancia)
      this.filter = (amount, source, point, ent) => {
        if (!this.on) return amount;
        if (amount >= 3 && ent) this.ripple({ x: ent.x, y: ent.y - (ent.radius || 20) }, true);
        return 0;
      };
      // generador DENTRO de su cúpula = inalcanzable → se apaga con aciertos (3 por defecto)
      const inside = Math.hypot(gx - this.dome.x, gy - this.dome.y) < this.dome.r - 8 && cfg.solid !== false;
      this.needStreak = Number(cfg.streak) || 0;
      this.needCorrect = Number(cfg.correct) || (inside && !this.needStreak && !cfg.external ? 3 : 0);
      PlaceholderFactory.ensure(scene, 'obj_shieldgen');
      this.api.spawnBlock(
        { m: 'metal', texture: 'obj_shieldgen', x: gx, y: gy, w, h, hp: cfg.hp ?? 60, static: cfg.static !== false, tag: cfg.tag || `shieldgen${this.index ?? 0}`, id: cfg.id },
        { anim: false, onCreated: (b) => (this.gen = b) },
      );
      // cúpula sólida SOLO para los pájaros (lo de dentro no la nota)
      this.entity = {
        kind: 'shield',
        dead: false,
        x: this.dome.x,
        y: this.dome.y,
        radius: this.dome.r,
        mechanic: this,
        takeDamage: (amount, source, point) => {
          this.ripple(point);
          return false;
        },
      };
      this.body = null;
      if (cfg.solid !== false) {
        this.body = scene.matter.add.circle(this.dome.x, this.dome.y, this.dome.r, { isStatic: true, label: 'shield_dome', restitution: 0.5, friction: 0.05, collisionFilter: { category: DOME_CAT, mask: BIRD_BIT, group: 0 } }, 40);
        this.body.mbEntity = this.entity;
      }
      this.api.birds().forEach(markBird);
      // dibujo: cúpula translúcida + rayo de energía generador → cúpula
      this.g = scene.add.graphics().setDepth(DEPTHS.enemies + 0.6);
      this.beam = scene.add.graphics().setDepth(DEPTHS.blocks - 0.2);
      this.drawDome();
      this.pulse = scene.tweens.add({ targets: this.g, alpha: { from: 1, to: 0.72 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.label = null;
      if (this.needCorrect || this.needStreak) {
        this.label = scene.add
          .text(this.dome.x, Math.max(150, this.dome.y - this.dome.r - 26), '', { fontFamily: 'Fredoka, "Baloo 2", sans-serif', fontStyle: 'bold', fontSize: '26px', color: '#E1F5FE', stroke: '#01579B', strokeThickness: 6 })
          .setOrigin(0.5)
          .setDepth(DEPTHS.fx);
        this.refreshLabel();
      }
      const how = this.needStreak ? `¡acierta ${this.needStreak} seguidas para apagarlo!` : this.needCorrect ? `¡acierta ${this.needCorrect} preguntas para apagarlo!` : '¡rompe el generador para apagarlo!';
      this.api.hint(cfg.hint || `Un escudo protege la fortaleza: ${how}`);
      this.scan();
    },
    drawDome() {
      const g = this.g;
      const { x, y, r } = this.dome;
      g.clear();
      // solo la parte de la cúpula que queda por encima del suelo
      const s = Phaser.Math.Clamp((GROUND_Y - y) / r, -1, 1);
      const a = Math.asin(s);
      const path = () => {
        g.beginPath();
        g.arc(x, y, r, Math.PI - a, Math.PI * 2 + a, false);
        g.closePath();
      };
      g.fillStyle(0x4fc3f7, 0.16);
      path();
      g.fillPath();
      g.lineStyle(6, 0x81d4fa, 0.9);
      path();
      g.strokePath();
      g.lineStyle(2, 0xffffff, 0.75);
      g.beginPath();
      g.arc(x, y, r - 9, Math.PI * 1.15, Math.PI * 1.55, false);
      g.strokePath();
      // rayo desde el generador si está fuera
      this.beam.clear();
      const dist = Math.hypot(this.gx - x, this.gy - y);
      if (dist > r) {
        const k = r / dist;
        this.beam.lineStyle(7, 0x4fc3f7, 0.35).lineBetween(this.gx, this.gy - 20, x + (this.gx - x) * k, y + (this.gy - y) * k);
        this.beam.lineStyle(3, 0xe1f5fe, 0.9).lineBetween(this.gx, this.gy - 20, x + (this.gx - x) * k, y + (this.gy - y) * k);
      }
    },
    refreshLabel() {
      if (!alive(this.label)) return;
      this.label.setText(this.needStreak ? `Escudo: racha de ${this.needStreak}` : `Escudo: ${Math.min(this.count, this.needCorrect)}/${this.needCorrect} aciertos`);
    },
    covers(e) {
      return Math.hypot(e.x - this.dome.x, e.y - this.dome.y) <= this.dome.r - 4;
    },
    /** Actualiza quién está protegido (lo que sale de la cúpula deja de estarlo) */
    scan() {
      const want = new Set();
      if (this.on) {
        if (this.targets !== 'blocks') for (const e of this.api.enemies()) if (this.covers(e)) want.add(e);
        if (this.targets !== 'enemies') for (const b of this.api.blocks()) if (b !== this.gen && !b.invulnerable && this.covers(b)) want.add(b);
      }
      for (const e of this.protected) if (!want.has(e)) dropFilter(e, this.filter);
      for (const e of want) addFilter(e, this.filter);
      this.protected = want;
    },
    ripple(point, quiet = false) {
      if (!this.on || !point) return;
      const { scene, api } = this;
      const now = scene.gameTime || 0;
      const ring = scene.add.image(point.x, point.y, 'fx_ring').setDepth(DEPTHS.fx).setScale(0.15).setTint(0x81d4fa);
      scene.tweens.add({ targets: ring, scale: 0.9, alpha: 0, duration: 320, onComplete: () => ring.destroy() });
      if (quiet || now - this.lastBark < 900) return;
      this.lastBark = now;
      sfx('mech_shield_hit');
      api.burst('spark', point.x, point.y, 8, 0x81d4fa);
      api.floatText(point.x, point.y - 30, '¡Escudo!', { color: '#B3E5FC', size: 34 });
    },
    update(time) {
      if (!this.on) return;
      if (this.gen && this.gen.dead) return this.off('broken');
      if (time >= this.nextScan) {
        this.nextScan = time + 200;
        this.scan();
      }
    },
    onLaunch(bird) {
      markBird(bird);
    },
    onBlockBroken(block) {
      if (this.on && block === this.gen) this.off('broken');
    },
    onAnswer({ correct, streak }) {
      if (!this.on || !correct) return;
      this.count++;
      this.refreshLabel();
      if (alive(this.label)) this.scene.tweens.add({ targets: this.label, scale: 1.25, duration: 120, yoyo: true });
      if ((this.needCorrect && this.count >= this.needCorrect) || (this.needStreak && streak >= this.needStreak)) this.off('math');
    },
    /** Apaga el escudo para siempre. reason: 'broken' | 'math' | 'mechanism' */
    off(reason = 'mechanism') {
      if (!this.on) return false;
      this.on = false;
      this.entity.dead = true;
      const { scene, api } = this;
      for (const e of this.protected) dropFilter(e, this.filter);
      this.protected = new Set();
      if (this.body) {
        const body = this.body;
        this.body = null;
        api.defer(() => {
          try {
            scene.matter.world.remove(body);
          } catch (e) {
            /* ya quitado */
          }
        });
      }
      if (closing(scene)) return true;
      if (this.pulse) this.pulse.stop();
      const { x, y, r } = this.dome;
      for (let i = 0; i < 10; i++) {
        const a = Math.PI + (i / 9) * Math.PI;
        const py = y + Math.sin(a) * r;
        if (py < GROUND_Y) api.burst('spark', x + Math.cos(a) * r, py, 5, 0x81d4fa);
      }
      const g = this.g;
      scene.tweens.add({ targets: g, alpha: 0, scale: 1.04, duration: 380, onComplete: () => kill(g) });
      kill(this.beam);
      this.beam = null;
      kill(this.label);
      this.label = null;
      sfx('mech_shield_off');
      api.banner('¡Escudo desactivado!', { color: '#B3E5FC', stroke: '#01579B', size: 54, ms: 1300, y: 300 });
      if (this.gen && !this.gen.dead) {
        // apagado por aciertos: el generador se queda sin luz (y ya se puede romper para sumar puntos)
        this.gen.sprite.setTint(0x78909c);
        api.burst('dust', this.gx, this.gy - 30, 6, 0x90a4ae);
      }
      notify(scene, 'shield', this.cfg.id || this.cfg.tag || null);
      return true;
    },
    destroy() {
      for (const e of this.protected || []) dropFilter(e, this.filter);
      this.protected = new Set();
      if (this.pulse) this.pulse.stop();
      kill(this.g);
      kill(this.beam);
      kill(this.label);
      this.g = this.beam = this.label = null;
      this.body = null;
      this.gen = null;
    },
  },

  // ===================================================================== NÚCLEOS DE ENERGÍA
  cores: {
    create(scene, cfg) {
      const defs = Array.isArray(cfg.cores) ? cfg.cores : [];
      this.list = [];
      this.total = defs.length;
      this.required = Math.max(1, Math.min(cfg.required ?? this.total, this.total));
      this.destroyed = 0;
      this.done = this.total === 0;
      const tex = cfg.texture || 'obj_core';
      PlaceholderFactory.ensure(scene, tex);
      defs.forEach((c, i) => {
        const radius = c.radius ?? cfg.radius ?? 30;
        this.api.spawnEnemy(
          {
            type: 'core',
            x: c.x,
            y: c.y ?? (c.base ?? GROUND_Y) - radius - 1,
            hp: c.hp ?? cfg.hp ?? 40,
            // tipo propio "en línea": un núcleo ES un enemigo (ganar = no quedan enemigos) pero quieto y sin cara
            data: { name: 'Núcleo de energía', texture: tex, hurtTexture: null, radius, density: 0.004, points: cfg.points ?? 4000, vulnerability: 1, noRotate: true, hurtFx: false, defeatAnim: 'pop', behavior: undefined },
          },
          {
            anim: null,
            onCreated: (e) => {
              e.isCore = true;
              e.coreIndex = i;
              if (cfg.fixed !== false && c.fixed !== false) M().Body.setStatic(e.body, true);
              const glow = scene.add.image(e.x, e.y, 'fx_flash').setBlendMode('ADD').setTint(0xff66cc).setDepth(DEPTHS.enemies - 0.5).setAlpha(0.5);
              glow.setScale((radius * 3.2) / glow.width);
              e.attach(glow);
              e.coreTween = scene.tweens.add({ targets: glow, alpha: { from: 0.3, to: 0.7 }, duration: 700 + i * 90, yoyo: true, repeat: -1 });
              this.list.push(e);
            },
          },
        );
      });
      this.hud();
      this.api.hint(cfg.hint || (this.required > 1 ? `¡Destruye los ${this.required} núcleos de energía!` : '¡Destruye el núcleo de energía!'));
    },
    get left() {
      return Math.max(0, this.required - this.destroyed);
    },
    hud(pulse = false) {
      MechHud.get(this.scene).set(`cores${this.index ?? 0}`, { icon: this.cfg.texture || 'obj_core', text: `Núcleos ${Math.min(this.destroyed, this.required)}/${this.required}`, color: this.done ? '#1E9E54' : '#2B2D42', pulse });
    },
    update() {
      // una explosión deja "velocidad" en un cuerpo estático: se limpia para que el turno pueda terminar
      for (const e of this.list) {
        if (e.dead || !e.body.isStatic) continue;
        if (e.body.speed || e.body.angularSpeed) {
          M().Body.setVelocity(e.body, { x: 0, y: 0 });
          M().Body.setAngularVelocity(e.body, 0);
        }
      }
    },
    onEnemyKilled(e) {
      if (!e.isCore || !this.list.includes(e)) return;
      const { scene, api, cfg } = this;
      if (e.coreTween) e.coreTween.stop();
      this.destroyed++;
      sfx('mech_core');
      const blast = cfg.blast ?? 120;
      const x = e.x;
      const y = e.y;
      if (blast > 0) {
        scene.time.delayedCall(70, () => {
          if (!closing(scene)) api.explode(x, y, { radius: blast, force: cfg.blastForce ?? 12, damage: cfg.blastDamage ?? 60, source: 'core', tint: 0xff66cc });
        });
      }
      if (!this.done && this.destroyed >= this.required) this.finish();
      this.hud(true);
    },
    /** Todos los núcleos necesarios destruidos: la fortaleza se apaga */
    finish() {
      this.done = true;
      const { scene, api, cfg } = this;
      api.banner(cfg.doneText || '¡Núcleos destruidos!', { color: '#F8BBD0', stroke: '#880E4F', size: 54, ms: 1400, y: 300 });
      let delay = 250;
      const later = (fn) => {
        scene.time.delayedCall(delay, () => !closing(scene) && fn());
        delay += 180;
      };
      // los núcleos que sobran (required < total) se apagan solos
      for (const e of this.list) if (!e.dead) later(() => !e.dead && scene.destruction.killEnemy(e));
      // lo que alimentaban (barreras con tag `powers`) se rompe
      if (cfg.powers) {
        for (const b of api.blocksByTag(cfg.powers)) {
          later(() => {
            if (b.dead) return;
            api.burst('spark', b.x, b.y, 10, 0xff66cc);
            b.invulnerable = false;
            scene.destruction.breakBlock(b, { source: { type: 'mechanic', id: 'cores' } });
          });
        }
      }
      if (cfg.defeatAll) for (const e of api.enemies()) if (!e.isCore && e.kind !== 'boss') later(() => !e.dead && scene.destruction.killEnemy(e));
      notify(scene, 'cores', this.cfg.id || null);
    },
    destroy() {
      for (const e of this.list || []) if (e.coreTween) e.coreTween.stop();
      this.list = [];
    },
  },

  // ===================================================================== TRAMPAS
  trap: {
    create(scene, cfg) {
      const def = TRAPS[cfg.kind || 'glove'];
      if (!def) {
        console.warn('[mechanics] trampa desconocida:', cfg.kind);
        return null;
      }
      const inst = Object.create(def);
      Object.assign(inst, { scene, cfg, level: scene.level, api: scene.api, mechanicType: 'trap', trapKind: cfg.kind || 'glove' });
      inst.__inst = inst;
      inst.init();
      return inst;
    },
  },

  // ===================================================================== ENEMIGOS QUE SE PROTEGEN
  protector: {
    create(scene, cfg) {
      this.radius = cfg.radius ?? 260;
      this.reduce = Phaser.Math.Clamp(cfg.reduce ?? 0.5, 0, 1);
      this.mutual = !!cfg.mutual || (!cfg.guardType && !cfg.guardTag);
      this.links = []; // [{guard, e}]
      this.protected = new Set();
      this.nextScan = 0;
      this.lastFlash = 0;
      this.g = scene.add.graphics().setDepth(DEPTHS.enemies - 0.6);
      this.filter = (amount, source, point, ent) => {
        if (!this.protected.has(ent)) return amount;
        const now = scene.gameTime || 0;
        if (amount >= 3 && now - this.lastFlash > 500) {
          this.lastFlash = now;
          this.api.floatText(ent.x, ent.y - ent.radius - 20, '¡Protegido!', { color: '#B3E5FC', size: 26 });
          this.api.burst('spark', ent.x, ent.y, 5, 0x81d4fa);
          sfx('mech_shield_hit');
        }
        return amount * (1 - this.reduce);
      };
      this.scan();
      this.api.hint(cfg.hint || (this.mutual ? '¡Estos gremlins se protegen entre ellos! Sepáralos o derriba a uno' : '¡Un guardián protege a los demás! Derríbalo primero'));
    },
    isGuard(e) {
      if (e.isCore) return false;
      if (this.mutual) return true;
      return (this.cfg.guardType && e.type === this.cfg.guardType) || (this.cfg.guardTag && e.def && e.def.tag === this.cfg.guardTag);
    },
    scan() {
      const list = this.api.enemies().filter((e) => e.kind !== 'boss' && !e.isCore);
      const guards = list.filter((e) => this.isGuard(e));
      const links = [];
      const want = new Set();
      for (const e of list) {
        if (!this.mutual && guards.includes(e)) continue; // al guardián no le protege nadie
        // el guardián más cercano dentro del radio
        let best = null;
        let bd = this.radius;
        for (const g of guards) {
          if (g === e) continue;
          const d = Math.hypot(g.x - e.x, g.y - e.y);
          if (d <= bd) {
            bd = d;
            best = g;
          }
        }
        if (best) {
          want.add(e);
          if (!links.some((l) => l.guard === e && l.e === best)) links.push({ guard: best, e });
        }
      }
      for (const e of this.protected) {
        if (want.has(e)) continue;
        dropFilter(e, this.filter);
        if (!e.dead && !closing(this.scene)) this.api.floatText(e.x, e.y - e.radius - 20, '¡Sin protección!', { color: '#FFCC80', size: 26 });
      }
      for (const e of want) addFilter(e, this.filter);
      this.protected = want;
      this.links = links;
    },
    update(time) {
      if (time >= this.nextScan) {
        this.nextScan = time + 180;
        this.scan();
      }
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      const wob = 0.55 + 0.25 * Math.sin(time * 0.006);
      for (const l of this.links) {
        if (l.guard.dead || l.e.dead) continue;
        g.lineStyle(8, 0x4fc3f7, 0.22 * wob).lineBetween(l.guard.x, l.guard.y, l.e.x, l.e.y);
        g.lineStyle(3, 0xe1f5fe, wob).lineBetween(l.guard.x, l.guard.y, l.e.x, l.e.y);
      }
      for (const e of this.protected) {
        if (e.dead) continue;
        g.lineStyle(3, 0x81d4fa, wob).strokeCircle(e.x, e.y, e.radius + 6);
      }
      if (!this.mutual) {
        for (const e of this.api.enemies()) {
          if (!this.isGuard(e)) continue;
          g.lineStyle(4, 0xffd54f, 0.6 + 0.3 * Math.sin(time * 0.008)).strokeCircle(e.x, e.y, e.radius + 8);
        }
      }
    },
    onEnemyKilled() {
      this.nextScan = 0; // el enlace se rompe al momento
    },
    destroy() {
      for (const e of this.protected || []) dropFilter(e, this.filter);
      this.protected = new Set();
      this.links = [];
      kill(this.g);
      this.g = null;
    },
  },

  // ===================================================================== NIVELES POR FASES
  phases: {
    create(scene, cfg) {
      this.list = Array.isArray(cfg.phases) ? cfg.phases : [];
      this.current = 0; // fase en curso (0 = la del nivel)
      this.total = this.list.length + 1;
      this.pendingFocus = null;
      this.hud();
    },
    get remaining() {
      return this.list.length - this.current;
    },
    hud(pulse = false) {
      if (this.total > 1) MechHud.get(this.scene).set('phases', { icon: 'icon_route', text: `Fase ${this.current + 1}/${this.total}`, pulse });
    },
    someoneAlive(except = null) {
      return this.scene.enemies.some((e) => !e.dead && e !== except);
    },
    onEnemyKilled(enemy) {
      if (this.remaining > 0 && !this.someoneAlive(enemy)) this.advance();
    },
    update() {
      // red de seguridad: enemigos retirados sin "morir" (huidas) también dan paso a la siguiente fase
      if (this.remaining > 0 && !this.someoneAlive() && !this.advancing) this.advance();
    },
    canWin() {
      // con fases por delante no se puede ganar todavía (la siguiente aparece al instante)
      return !(this.remaining > 0 || (this.rescued && this.someoneAlive()));
    },
    onTurnResolved() {
      if (this.pendingFocus == null) return null;
      const f = this.pendingFocus;
      this.pendingFocus = null;
      return { waitMs: 1500, focusX: f };
    },
    /** Monta la siguiente fase: limpia cascotes, aparecen estructura, enemigos, mecánicas y pájaros */
    advance() {
      const ph = this.list[this.current];
      if (!ph || closing(this.scene)) return false;
      this.advancing = true;
      this.current++;
      const { scene, api } = this;
      const blocks = ph.blocks || [];
      const enemies = ph.enemies || [];
      const xs = [...blocks.map((b) => [b.x - b.w / 2, b.x + b.w / 2]), ...enemies.map((e) => [e.x - 40, e.x + 40])].flat();
      const x1 = xs.length ? Math.min(...xs) - 30 : 0;
      const x2 = xs.length ? Math.max(...xs) + 30 : 0;
      const ys = blocks.map((b) => b.y - b.h / 2);
      const top = (ys.length ? Math.min(...ys) : GROUND_Y - 200) - 60;
      api.defer(() => {
        if (ph.clear !== false && xs.length) {
          // los cascotes de la fase anterior que estorban desaparecen con una nube de polvo
          for (const b of api.blocks()) {
            if (b.body.isStatic || b.x + b.w / 2 < x1 || b.x - b.w / 2 > x2 || b.y + b.h / 2 < top) continue;
            api.burst('dust', b.x, b.y, 4, b.mat.dustTint);
            b.destroy();
          }
        }
        for (const d of blocks) api.spawnBlock({ ...d });
        for (const d of enemies) api.spawnEnemy({ ...d }, { anim: 'pop' });
        const ms = scene.systems.get('MechanicsSystem');
        if (ms) for (const m of ph.mechanics || []) ms.spawn(m);
        if (scene.destruction) scene.destruction.wakeAll();
        this.advancing = false;
      });
      // si la partida ya iba a darse por ganada (último enemigo retirado), se reanuda
      if (scene.winPending) {
        scene.winPending = false;
        this.rescued = true;
        if (scene.state !== 'FLIGHT' && scene.slingshot && scene.slingshot.bird) scene.slingshot.enable();
      }
      if (Array.isArray(ph.birds) && ph.birds.length) api.addBirds(ph.birds);
      sfx('mech_phase');
      api.banner(ph.banner || `¡Fase ${this.current + 1}!${ph.name ? `\n${ph.name}` : ''}`, { color: '#FFF59D', stroke: '#E65100', size: 60, ms: 1700, y: 280 });
      this.hud(true);
      const cx = xs.length ? (x1 + x2) / 2 : 1700;
      this.pendingFocus = ph.focusX ?? cx - GAME_W / 2;
      if (scene.state !== 'FLIGHT') {
        // fuera de un vuelo no hay interludio: se enseña la fase y se vuelve al tirachinas
        this.pendingFocus = null;
      }
      notify(scene, 'phase', this.current + 1);
      return true;
    },
    destroy() {
      this.list = [];
    },
  },
};

/**
 * MechanicsSystem registra en el bus un PROXY (Object.create(instancia)): sin esto, lo que un gancho
 * escribe en `this` se quedaría en el proxy y la instancia que devuelve MechanicsSystem.get() (la que usan
 * los mecanismos y las pruebas) vería valores viejos. Aquí todos los métodos se ejecutan SIEMPRE sobre la
 * instancia real (this.__inst), venga la llamada del bus o de fuera.
 */
function stable(def) {
  for (const key of Object.keys(def)) {
    const d = Object.getOwnPropertyDescriptor(def, key);
    if (!d || typeof d.value !== 'function') continue;
    const fn = d.value;
    def[key] =
      key === 'create'
        ? function create(...args) {
            this.__inst = this;
            return fn.apply(this, args);
          }
        : function hook(...args) {
            return fn.apply(this.__inst || this, args);
          };
  }
  return def;
}
Object.values(DEFS).forEach(stable);
Object.values(TRAPS).forEach(stable);

export default DEFS;
export { TRAPS };
