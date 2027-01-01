// Tarjeta de multiplicación: "a × b = ?" con 4 respuestas grandes (2×2),
// indicador de racha, barra de tiempo opcional (modo experto) y animaciones de entrada/salida.
// Acierto → ráfaga verde de estrellas; fallo → sacudida y se marca la respuesta correcta.

import { GAME_W, GAME_H, DEPTHS, FONTS, COLORS, HEX } from '../config/constants.js';
import Button from './Button.js';
import Theme from './Theme.js';
import AudioManager from '../core/AudioManager.js';

const ANSWER_COLORS = ['blue', 'primary', 'purple', 'teal'];

// barra de tiempo (experto): en el hueco entre la operación y los botones, sin tapar respuestas
const TIMER_Y = -45;

export default class QuestionPanel {
  /**
   * @param {Phaser.Scene} scene
   * @param {object} o
   * @param {(r:{value:number|null, correct:boolean, ms:number, q:object, timeout?:boolean})=>void} o.onAnswer
   */
  constructor(scene, { onAnswer }) {
    this.scene = scene;
    this.onAnswer = onAnswer;
    this.root = null;
    this.q = null;
    this.locked = true;
  }

  get visible() {
    return !!this.root;
  }

  /**
   * @param {{a,b,answer,options,table}} q
   * @param {{streak?:number, timeLimitMs?:number, subtitle?:string, powered?:boolean}} opts
   */
  show(q, opts = {}) {
    this.destroyNow();
    const s = this.scene;
    this.q = q;
    this.locked = false;
    this.startTime = s.time.now;
    this.elapsed = 0; // ms de pregunta visible (se detiene en pausa: update() no se llama)
    const cx = GAME_W / 2;
    const cy = GAME_H / 2 + 20;

    const root = s.add.container(0, 0).setDepth(DEPTHS.modal).setScrollFactor(0);
    this.root = root;

    // fondo oscurecido que bloquea los clics al juego
    const dim = s.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0b1630, 0.45).setScrollFactor(0).setInteractive();
    dim.isUi = true;
    root.add(dim);

    const card = s.add.container(cx, cy).setScrollFactor(0);
    root.add(card);
    this.card = card;
    const W = 860,
      H = 640;
    const g = s.add.graphics().setScrollFactor(0);
    Theme.drawPanel(g, -W / 2, -H / 2, W, H, { radius: 40, borderWidth: 10, shadow: 16 });
    card.add(g);

    // cinta superior
    const sub = s.add
      .text(0, -H / 2 + 54, opts.subtitle || '¡Resuelve para cargar el tirachinas!', {
        fontFamily: FONTS.body,
        fontStyle: 'bold',
        fontSize: '32px',
        color: '#8A5A2B',
      })
      .setOrigin(0.5)
      .setScrollFactor(0);
    // textos largos (objetivo del nivel): reducir la letra hasta que quepan en la tarjeta
    for (let fs = 32; sub.width > W - 90 && fs > 20; fs -= 2) sub.setFontSize(fs - 2);
    if (sub.width > W - 90) {
      // dos líneas centradas, con la misma altura de cabecera en todos los niveles
      sub.setWordWrapWidth(W - 110, true).setFontSize(24).setAlign('center').setLineSpacing(-4);
      sub.y = -H / 2 + 62;
    }
    card.add(sub);

    // operación grande
    this.opText = s.add
      .text(0, -H / 2 + 165, q.text || `${q.a} × ${q.b} = ?`, { // 4.0: q.text = pregunta de factor oculto «7 × ? = 56»
        fontFamily: FONTS.title,
        fontStyle: 'bold',
        fontSize: '120px',
        color: HEX.text,
        stroke: '#FFFFFF',
        strokeThickness: 10,
      })
      .setOrigin(0.5)
      .setScrollFactor(0);
    this.opText.setShadow(0, 6, 'rgba(93,58,26,0.35)', 0, true, true);
    if (this.opText.width > W - 90) this.opText.setScale((W - 90) / this.opText.width); // 4.0: «12 × ? = 144» cabe siempre
    card.add(this.opText);

    // racha
    const streak = opts.streak || 0;
    if (streak >= 2) {
      const badge = s.add.container(W / 2 - 110, -H / 2 + 54).setScrollFactor(0);
      const bg = s.add.graphics().setScrollFactor(0);
      bg.fillStyle(COLORS.border, 1).fillRoundedRect(-96, -30, 192, 60, 30);
      bg.fillStyle(streak >= 3 ? COLORS.primary : COLORS.gold, 1).fillRoundedRect(-92, -26, 184, 52, 26);
      badge.add(bg);
      if (s.textures.exists('icon_bolt')) {
        const ic = s.add.image(-62, -2, 'icon_bolt').setScrollFactor(0);
        ic.setScale(44 / ic.height);
        badge.add(ic);
      }
      badge.add(
        s.add
          .text(14, -3, `Racha ×${streak}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '28px', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 5 })
          .setOrigin(0.5)
          .setScrollFactor(0),
      );
      card.add(badge);
      s.tweens.add({ targets: badge, scale: 1.08, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    // 4 respuestas en 2×2
    this.buttons = [];
    const bw = 360,
      bh = 124,
      gapX = 30,
      gapY = 30;
    q.options.forEach((val, i) => {
      const col = i % 2,
        row = Math.floor(i / 2);
      const bx = (col === 0 ? -1 : 1) * (bw / 2 + gapX / 2);
      const by = 40 + row * (bh + gapY) + bh / 2 - 20;
      const btn = new Button(s, bx, by, {
        text: String(val),
        width: bw,
        height: bh,
        color: ANSWER_COLORS[i],
        fontSize: 72,
        sfx: false,
        onClick: () => this.choose(val, btn),
      });
      btn.value = val;
      card.add(btn);
      btn.setScrollFactor(0);
      this.buttons.push(btn);
      // entrada escalonada
      btn.setScale(0);
      s.tweens.add({ targets: btn, scale: 1, duration: 300, delay: 180 + i * 70, ease: 'Back.easeOut' });
    });

    // barra de tiempo (experto)
    this.timeLimit = opts.timeLimitMs || 0;
    if (this.timeLimit > 0) {
      this.timerBg = s.add.graphics().setScrollFactor(0);
      this.timerBg.fillStyle(COLORS.border, 1).fillRoundedRect(-W / 2 + 60, TIMER_Y - 13, W - 120, 26, 13);
      card.add(this.timerBg);
      this.timerBar = s.add.graphics().setScrollFactor(0);
      card.add(this.timerBar);
    }

    // entrada de la tarjeta
    card.setScale(0.5).setAlpha(0);
    dim.setAlpha(0);
    s.tweens.add({ targets: dim, alpha: 1, duration: 200 });
    s.tweens.add({ targets: card, scale: 1, alpha: 1, duration: 380, ease: 'Back.easeOut' });

    // teclado: 1-4 para responder (accesibilidad / pruebas)
    this.keyHandler = (ev) => {
      const k = Number(ev.key);
      if (s.paused) return; // pausa o resumen de entrenamiento abiertos: no se responde a ciegas
      if (k >= 1 && k <= 4 && this.buttons[k - 1] && !this.buttons[k - 1].eliminated) this.choose(this.buttons[k - 1].value, this.buttons[k - 1]);
    };
    s.input.keyboard && s.input.keyboard.on('keydown', this.keyHandler);
  }

  /**
   * Potenciador "Pista": quita `n` respuestas incorrectas (quedan atenuadas y sin poder pulsarse).
   * Devuelve cuántas se han quitado. (Añadido para el inventario; lo usa GameScene.)
   */
  eliminateWrong(n = 2) {
    if (!this.root || this.locked || !this.q) return 0;
    const wrong = Phaser.Utils.Array.Shuffle(this.buttons.filter((b) => b.value !== this.q.answer && !b.eliminated));
    const out = wrong.slice(0, n);
    out.forEach((b) => {
      b.eliminated = true;
      b.disableInteractive();
      this.recolor(b, COLORS.grey, COLORS.greyDark);
      this.scene.tweens.add({ targets: b, alpha: 0.3, scale: 0.88, duration: 250, ease: 'Quad.easeOut' });
    });
    return out.length;
  }

  /** Llamar cada frame (barra de tiempo) */
  update(delta = 0) {
    if (!this.root || this.locked) return;
    this.elapsed += delta;
    if (!this.timeLimit) return;
    const left = 1 - this.elapsed / this.timeLimit;
    const W = 860,
      H = 640;
    this.timerBar.clear();
    if (left <= 0) {
      this.timeout();
      return;
    }
    const col = left > 0.5 ? COLORS.ok : left > 0.25 ? COLORS.gold : COLORS.bad;
    this.timerBar.fillStyle(col, 1).fillRoundedRect(-W / 2 + 64, TIMER_Y - 9, (W - 128) * left, 18, 9);
  }

  timeout() {
    if (this.locked) return;
    this.choose(null, null, true);
  }

  /** Respuesta del jugador (o programática desde los ganchos de test) */
  choose(value, btn, isTimeout = false) {
    if (this.locked || !this.q) return;
    this.locked = true;
    const s = this.scene;
    const q = this.q;
    // tiempo de respuesta sin contar pausas (si el dueño llama a update(delta))
    const ms = Math.round(this.elapsed > 0 ? this.elapsed : s.time.now - this.startTime);
    const correct = value === q.answer;
    this.buttons.forEach((b) => b.disableInteractive());
    if (!btn && value != null) btn = this.buttons.find((b) => b.value === value);

    if (correct) {
      AudioManager.play('correct');
      this.opText.setText(q.reveal || `${q.a} × ${q.b} = ${q.answer}`).setColor('#1E9E54');
      s.tweens.add({ targets: this.opText, scale: 1.15, duration: 140, yoyo: true });
      if (btn) {
        this.recolor(btn, COLORS.ok, COLORS.okDark);
        this.burstAt(this.card.x + btn.x, this.card.y + btn.y, 0x2ecc71);
      }
      this.burstAt(this.card.x, this.card.y - 150, 0xffd54f);
      this.flashText('¡Correcto!', '#2ECC71');
    } else {
      AudioManager.play('wrong');
      if (btn) this.recolor(btn, COLORS.bad, COLORS.badDark);
      const good = this.buttons.find((b) => b.value === q.answer);
      if (good) {
        this.recolor(good, COLORS.ok, COLORS.okDark);
        s.tweens.add({ targets: good, scale: 1.1, duration: 180, yoyo: true, repeat: 2 });
      }
      // sacudida de la tarjeta
      s.tweens.add({ targets: this.card, x: this.card.x + 18, duration: 50, yoyo: true, repeat: 5, ease: 'Sine.easeInOut' });
      this.flashText(isTimeout ? '¡Se acabó el tiempo!' : '¡Uy! Casi...', '#FF5A5F');
    }

    s.time.delayedCall(correct ? 700 : 1000, () => {
      this.hide(() => this.onAnswer({ value, correct, ms, q, timeout: isTimeout }));
    });
  }

  recolor(btn, col, dark) {
    btn.col = col;
    btn.dark = dark;
    btn.drawBg(false);
    if (btn.label) btn.label.setStroke(Phaser.Display.Color.IntegerToColor(dark).rgba, 10);
  }

  flashText(str, color) {
    const s = this.scene;
    const t = s.add
      .text(0, -40, str, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '64px', color, stroke: '#FFFFFF', strokeThickness: 10 })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setScale(0.2);
    this.card.add(t);
    s.tweens.add({ targets: t, scale: 1, duration: 260, ease: 'Back.easeOut' });
  }

  burstAt(x, y, tint) {
    const s = this.scene;
    const e = s.add.particles(x, y, 'particle_star', {
      speed: { min: 200, max: 520 },
      angle: { min: 0, max: 360 },
      lifespan: 700,
      scale: { start: 0.9, end: 0 },
      rotate: { start: 0, end: 360 },
      gravityY: 500,
      tint,
      emitting: false,
    });
    e.setScrollFactor(0).setDepth(DEPTHS.modal + 5);
    e.explode(18);
    s.time.delayedCall(900, () => e.destroy());
  }

  hide(onDone) {
    if (!this.root) {
      if (onDone) onDone();
      return;
    }
    const s = this.scene;
    const root = this.root;
    this.root = null;
    if (this.keyHandler && s.input.keyboard) s.input.keyboard.off('keydown', this.keyHandler);
    s.tweens.add({
      targets: this.card,
      scale: 0.6,
      alpha: 0,
      duration: 220,
      ease: 'Back.easeIn',
    });
    s.tweens.add({
      targets: root.list[0],
      alpha: 0,
      duration: 240,
      onComplete: () => {
        root.destroy();
        if (onDone) onDone();
      },
    });
  }

  destroyNow() {
    if (this.root) {
      if (this.keyHandler && this.scene.input.keyboard) this.scene.input.keyboard.off('keydown', this.keyHandler);
      this.root.destroy();
      this.root = null;
    }
  }
}
