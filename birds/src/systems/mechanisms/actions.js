// ACCIONES de mecanismos (dueño: agente "mechanics"): id → { run(ctx, entry) , label? }.
// Las dispara systems/MechanismsSystem.js cuando se cumple el `trigger` de una entrada de
//   level.mechanisms: [{ id, trigger:'correct'|'correct:n'|'streak:n'|'structure:tag'|'pickup:id'|'turn:n'|…,
//                        action:'openGate', targetTag:'puerta', once:true, lever:{x,y}?, ...params }]
// ctx = { scene, api, level, system, targets() → bloques vivos con targetTag, focus → {x,y} del objetivo }
// run() puede devolver false si no ha podido hacer nada (no se marca como hecho).
// Reglas: todo se VE (animación + sonido + aviso), nada castiga y nada deja el nivel sin solución.
//
//   openGate        la compuerta (bloques con targetTag) sube y desaparece        {rise=150, ms=900}
//   dropBridge      lo estático con targetTag cae (puente, rocas, plataforma)
//   lowerBridge     puente levadizo: gira sobre su bisagra hasta quedar tumbado    {angle=90, hinge:'bottom-left'|
//                   'bottom-right'|{x,y}, ms=1100}
//   disableShield   apaga generadores de escudo (mecánica shieldGenerator), barreras con targetTag y burbujas
//                   de escudo de los enemigos                                      {shieldId, radius}
//   movePlatform    la plataforma estática empieza a moverse (ida y vuelta)        {dx, dy, period} | {move}
//   slidePlatform   la plataforma se desplaza UNA vez (ascensor, compuerta lateral) {dx, dy, ms=1200}
//   spinPlatform    arranca / para / invierte plataformas giratorias               {speed, targetTag}
//   cutRope         corta cuerdas de la mecánica suspended                         {targetTag = tag colgado, rope:'all'|n}
//   fireTrap        dispara una trampa                                             {trapId | targetTag}
//   collapseGround  hunde el siguiente tramo de la mecánica collapsingGround       {n=1}
//   lever           solo la palanca y el aviso (para encadenar con trigger 'mechanism:id')

import AudioManager from '../../core/AudioManager.js';
import { releaseBlocks, moveStatic, mechs } from '../mechanics/v3util.js';

const M = () => Phaser.Physics.Matter.Matter;

export default {
  /** Abre una puerta: los bloques (normalmente estáticos) con targetTag suben y desaparecen */
  openGate: {
    label: '¡Puerta abierta!',
    run(ctx, entry) {
      const blocks = ctx.targets();
      if (!blocks.length) return false;
      const sc = ctx.scene;
      const rise = entry.rise ?? 150;
      AudioManager.play('stone', { intensity: 0.6 });
      for (const b of blocks) {
        const y0 = b.y;
        const o = { t: 0 };
        b.invulnerable = true;
        sc.tweens.add({
          targets: o,
          t: 1,
          duration: entry.ms ?? 900,
          ease: 'Sine.easeInOut',
          onUpdate: () => {
            if (b.dead) return;
            M().Body.setPosition(b.body, { x: b.body.position.x, y: y0 - rise * o.t });
            b.sprite.setAlpha(1 - 0.85 * o.t);
          },
          onComplete: () => {
            if (b.dead) return;
            sc.api.burst('dust', b.x, b.y, 8, b.mat && b.mat.dustTint);
            b.destroy();
            if (sc.destruction) sc.destruction.wakeAll();
          },
        });
      }
      return true;
    },
  },

  /** Suelta un puente/plataforma: los bloques ESTÁTICOS con targetTag pasan a ser dinámicos y caen */
  dropBridge: {
    label: '¡El puente cae!',
    run(ctx) {
      const blocks = ctx.targets().filter((b) => b.body.isStatic);
      if (!blocks.length) return false;
      AudioManager.play('wood', { intensity: 0.8 });
      releaseBlocks(ctx.scene, blocks);
      return true;
    },
  },

  /** Puente levadizo: los bloques estáticos con targetTag giran sobre la bisagra hasta quedar tumbados */
  lowerBridge: {
    label: '¡El puente baja!',
    run(ctx, entry) {
      const blocks = ctx.targets().filter((b) => b.body.isStatic && !b.lowered);
      if (!blocks.length) return false;
      const sc = ctx.scene;
      AudioManager.play('mech_gate');
      for (const b of blocks) {
        b.lowered = true;
        const right = entry.hinge === 'bottom-right';
        const pivot = entry.hinge && typeof entry.hinge === 'object' ? entry.hinge : { x: b.x + (right ? b.w / 2 : -b.w / 2), y: b.y + b.h / 2 };
        const angle = entry.angle ?? (right ? 90 : -90);
        moveStatic(sc, [b], {
          angle,
          pivot,
          ms: entry.ms ?? 1100,
          ease: 'Bounce.easeOut',
          onDone: () => {
            sc.api.burst('dust', b.x, b.y + 10, 8, b.mat && b.mat.dustTint);
            sc.api.shake(120, 0.005);
          },
        });
      }
      return true;
    },
  },

  /** Apaga un escudo: generadores (shieldGenerator), barreras con targetTag y burbujas de los enemigos */
  disableShield: {
    label: '¡Escudo desactivado!',
    run(ctx, entry) {
      const sc = ctx.scene;
      let n = 0;
      for (const g of mechs(sc, 'shieldGenerator')) {
        if (entry.shieldId && g.cfg.id !== entry.shieldId && g.cfg.tag !== entry.shieldId) continue;
        if (g.off('mechanism')) n++;
      }
      for (const b of ctx.targets()) {
        if (b.def && b.def.texture === 'obj_shieldgen') continue; // el generador se queda (apagado)
        sc.api.burst('spark', b.x, b.y, 10, 0x80d8ff);
        sc.tweens.add({ targets: b.sprite, alpha: 0, duration: 300, onComplete: () => !b.dead && b.destroy() });
        b.body.isSensor = true;
        n++;
      }
      for (const e of sc.api.enemies()) {
        if (!e.hasShield) continue;
        if (entry.radius && ctx.focus && Math.hypot(e.x - ctx.focus.x, e.y - ctx.focus.y) > entry.radius) continue;
        e.breakShield();
        n++;
      }
      if (n) AudioManager.play('glass', { intensity: 0.8 });
      return n > 0;
    },
  },

  /** Pone en marcha una plataforma: los bloques estáticos con targetTag empiezan a moverse (entry.move) */
  movePlatform: {
    label: '¡La plataforma se mueve!',
    run(ctx, entry) {
      const blocks = ctx.targets().filter((b) => b.body.isStatic && !b.mover);
      if (!blocks.length) return false;
      const sc = ctx.scene;
      const mv = entry.move || { type: 'linear', dx: entry.dx ?? 0, dy: entry.dy ?? -120, period: entry.period ?? 4000 };
      for (const b of blocks) {
        // fase ajustada para que el movimiento empiece desde donde está (sin salto)
        const t0 = sc.physTime;
        b.mover = { ...mv, x0: b.x, y0: b.y, phase: (mv.phase || 0) - t0, a0: b.body.angle - ((mv.speed || 1) * t0) / 1000 };
        if (!sc.movers.includes(b)) sc.movers.push(b);
      }
      AudioManager.play('mech_gate');
      return true;
    },
  },

  /** Desplaza una plataforma estática UNA vez (ascensor, compuerta lateral); lo que lleva encima viaja con ella */
  slidePlatform: {
    label: '¡La plataforma se mueve!',
    run(ctx, entry) {
      const blocks = ctx.targets().filter((b) => b.body.isStatic && !b.mover);
      if (!blocks.length) return false;
      AudioManager.play('mech_gate');
      const sc = ctx.scene;
      return !!moveStatic(sc, blocks, { dx: entry.dx ?? 0, dy: entry.dy ?? -120, ms: entry.ms ?? 1200, onDone: () => sc.destruction && sc.destruction.wakeAll() });
    },
  },

  /** Arranca, para o invierte plataformas giratorias (mecánica rotatingPlatform). speed 0 = parar */
  spinPlatform: {
    label: '¡La plataforma gira!',
    run(ctx, entry) {
      let n = 0;
      for (const r of mechs(ctx.scene, 'rotatingPlatform')) {
        if (entry.targetTag && (r.cfg.tag || 'rotor') !== entry.targetTag) continue;
        const v = entry.speed === 'reverse' ? -(r.speed || r.cfg.speed || 0.6) : entry.speed ?? r.cfg.speed ?? 0.6;
        if (r.setSpeed(v)) n++;
      }
      if (n) AudioManager.play('mech_gate');
      return n > 0;
    },
  },

  /** Corta cuerdas de las estructuras suspendidas (targetTag = tag colgado; sin tag = todas) */
  cutRope: {
    label: '¡Cuerda cortada!',
    run(ctx, entry) {
      let n = 0;
      for (const s of mechs(ctx.scene, 'suspended')) {
        if (entry.targetTag && s.cfg.tag !== entry.targetTag) continue;
        n += s.cut(entry.rope ?? 'all');
      }
      return n > 0;
    },
  },

  /** Dispara trampas (mecánica trap): por id (trapId) o por el tag que sujetan (targetTag) */
  fireTrap: {
    label: '¡Trampa activada!',
    run(ctx, entry) {
      let n = 0;
      for (const t of mechs(ctx.scene, 'trap')) {
        if (entry.trapId && t.cfg.id !== entry.trapId) continue;
        if (!entry.trapId && entry.targetTag && t.cfg.targetTag !== entry.targetTag && t.cfg.tag !== entry.targetTag) continue;
        if (t.fire && t.fire()) n++;
      }
      return n > 0;
    },
  },

  /** Hunde el siguiente tramo (o `n` tramos) del terreno que se derrumba */
  collapseGround: {
    label: '¡El suelo se hunde!',
    run(ctx, entry) {
      let done = 0;
      for (const c of mechs(ctx.scene, 'collapsingGround')) {
        for (let i = 0; i < (entry.n ?? 1); i++) if (c.collapseNext()) done++;
      }
      return done > 0;
    },
  },

  /** Solo la palanca y el aviso (útil para encadenar otros mecanismos con trigger 'mechanism:id') */
  lever: {
    label: '¡Palanca activada!',
    run() {
      return true;
    },
  },
};
