// CANDADO MATEMÁTICO (3.0, agente "pickups"): panel amable para abrir un objeto con candado.
// Hay que acertar `need` multiplicaciones SEGUIDAS. Un fallo NO castiga: se enseña la explicación visual
// (ui/ExplanationOverlay) y la secuencia vuelve a empezar; se puede reintentar todas las veces que se
// quiera o dejarlo para más tarde. Sin cuenta atrás. Las respuestas se guardan en las estadísticas, pero no
// cuentan como fallos del nivel (no rompen la racha ni el "sin fallos").
//
//   const ui = new LockChallenge(scene, { name, texture, need, progress, onProgress(n), onSolved(), onClose() });
//   ui.answer(true|false)  → responde la pregunta visible (QA)       ui.skipExplanation() (QA)
//   ui.close()             → "Más tarde"                             ui.destroy()

import { GAME_W, GAME_H, DEPTHS, FONTS, COLORS } from '../../config/constants.js';
import Cuenta from '../../../casa/cuenta.js';
import SaveManager from '../../core/SaveManager.js';
import AudioManager from '../../core/AudioManager.js';
import EventBus from '../../core/EventBus.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import QuestionPanel from '../QuestionPanel.js';
import ExplanationOverlay from '../ExplanationOverlay.js';
import Button from '../Button.js';
import Theme from '../Theme.js';

const CHEERS = ['¡Muy bien! Otra más', '¡Eso es! Sigue así', '¡Genial! Ya casi está', '¡Perfecto! Una más'];

export default class LockChallenge {
  constructor(scene, o = {}) {
    this.scene = scene;
    this.o = o;
    this.need = Math.max(1, o.need || 1);
    this.progress = Math.min(this.need - 1, Math.max(0, o.progress || 0));
    this.closed = false;
    this.attempts = 0;
    this.explanation = null;
    this.timers = [];
    this.panel = new QuestionPanel(scene, { onAnswer: (r) => this.onAnswer(r) });
    this.build();
    this.ask(true);
  }

  build() {
    const s = this.scene;
    const root = s.add.container(0, 0).setDepth(DEPTHS.modal - 1).setScrollFactor(0);
    this.root = root;
    // fondo propio: bloquea el tirachinas y la cámara mientras el candado está abierto
    const dim = s.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0b1630, 0.5).setScrollFactor(0).setInteractive();
    dim.isUi = true;
    root.add(dim);

    // cabecera (por encima de la tarjeta de la pregunta)
    const head = s.add.container(GAME_W / 2, 74).setDepth(DEPTHS.modal + 2).setScrollFactor(0);
    this.head = head;
    const W = 900;
    const g = s.add.graphics();
    Theme.drawPanel(g, -W / 2, -58, W, 116, { radius: 30, borderWidth: 8, shadow: 10, fill: 0xfff3c4 });
    head.add(g);
    const key = PlaceholderFactory.ensure(s, this.o.texture || 'obj_chest_wood');
    const im = s.add.image(-W / 2 + 70, 0, key);
    im.setScale(88 / Math.max(im.width, im.height));
    head.add(im);
    this.icon = im;
    const lockKey = PlaceholderFactory.ensure(s, 'icon_locked');
    const lk = s.add.image(-W / 2 + 104, 26, lockKey);
    lk.setScale(44 / Math.max(lk.width, lk.height));
    head.add(lk);
    this.lockIcon = lk;
    head.add(s.add.text(-W / 2 + 150, -22, 'Candado matemático', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '38px', color: '#C25E00' }).setOrigin(0, 0.5));
    this.sub = s.add.text(-W / 2 + 150, 22, '', { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '25px', color: '#5D3A1A' }).setOrigin(0, 0.5);
    head.add(this.sub);
    this.pipG = s.add.graphics();
    head.add(this.pipG);
    this.pipX = W / 2 - 40;
    this.drawPips();
    head.setAlpha(0).setY(20);
    s.tweens.add({ targets: head, alpha: 1, y: 74, duration: 260, ease: 'Back.easeOut' });

    // "Más tarde"
    this.later = new Button(s, GAME_W - 190, GAME_H - 52, { text: 'Más tarde', width: 300, height: 72, fontSize: 28, color: 'blue', onClick: () => this.close() });
    this.later.setDepth(DEPTHS.modal + 2).setScrollFactor(0);
    AudioManager.play('pk_lock_open_ui');
  }

  subtitle() {
    const left = this.need - this.progress;
    if (this.progress === 0) return this.need === 1 ? 'Acierta esta multiplicación para abrirlo' : `Acierta ${this.need} seguidas para abrirlo`;
    return left === 1 ? '¡Solo falta una!' : `¡Faltan ${left} seguidas!`;
  }

  drawPips(pulse = -1) {
    const g = this.pipG;
    g.clear();
    const n = this.need;
    const r = n > 5 ? 14 : 18;
    const gap = r * 2 + 10;
    for (let i = 0; i < n; i++) {
      const x = this.pipX - (n - 1 - i) * gap;
      g.fillStyle(COLORS.border, 1).fillCircle(x, 0, r + 4);
      g.fillStyle(i < this.progress ? COLORS.ok : 0xe8dcc6, 1).fillCircle(x, 0, r);
      if (i < this.progress) {
        g.lineStyle(5, 0xffffff, 1).beginPath();
        g.moveTo(x - r * 0.5, 0);
        g.lineTo(x - r * 0.1, r * 0.4);
        g.lineTo(x + r * 0.5, -r * 0.4);
        g.strokePath();
      }
      if (i === pulse) g.lineStyle(4, 0xffffff, 0.9).strokeCircle(x, 0, r + 8);
    }
    this.sub.setText(this.subtitle());
  }

  later_(ms, fn) {
    const t = this.scene.time.delayedCall(ms, () => {
      if (!this.closed) fn();
    });
    this.timers.push(t);
    return t;
  }

  ask(first = false) {
    if (this.closed) return;
    const s = this.scene;
    const q = s.qgen.next({});
    delete q.timeLimitMs; // sin prisas
    this.q = q;
    const sub = first ? this.subtitle() : this.progress === 0 ? '¡Tú puedes! Empezamos otra vez' : CHEERS[(this.progress - 1) % CHEERS.length];
    this.panel.show(q, { subtitle: sub });
  }

  /** Respuesta programática (QA): acierta o falla la pregunta visible */
  answer(correct = true) {
    if (this.closed || !this.panel.visible || this.panel.locked || !this.q) return false;
    const q = this.q;
    this.panel.choose(correct ? q.answer : q.options.find((o) => o !== q.answer), null);
    return true;
  }

  skipExplanation() {
    if (!this.explanation) return false;
    this.explanation.skip();
    this.explanation.close();
    return true;
  }

  onAnswer({ value, correct, ms, q, timeout }) {
    if (this.closed) return;
    const s = this.scene;
    this.attempts++;
    Cuenta.apunta({ q, value, ms, timeout }, true); // [web]
    try {
      SaveManager.recordAnswer({ a: q.a, b: q.b, correct, ms, mode: s.mode, table: q.table });
      if (s.qgen && s.qgen.report) s.qgen.report(q.a, q.b, correct);
      EventBus.emit('answer', { a: q.a, b: q.b, correct, ms, table: q.table, mode: s.mode, shielded: false, lock: true });
    } catch (e) {
      /* las estadísticas nunca bloquean el candado */
    }
    if (correct) {
      this.progress++;
      this.drawPips(this.progress - 1);
      AudioManager.play('pk_lock_click', { index: this.progress });
      s.tweens.add({ targets: this.lockIcon, angle: { from: -18, to: 18 }, duration: 70, yoyo: true, repeat: 2, onComplete: () => this.lockIcon && this.lockIcon.active && this.lockIcon.setAngle(0) });
      if (this.o.onProgress) this.o.onProgress(this.progress);
      if (this.progress >= this.need) return this.solved();
      this.later_(120, () => this.ask());
    } else {
      // un fallo solo reinicia la secuencia: explicación visual y a intentarlo otra vez
      this.progress = 0;
      this.drawPips();
      if (this.o.onProgress) this.o.onProgress(0);
      s.tweens.add({ targets: this.head, x: this.head.x + 10, duration: 50, yoyo: true, repeat: 3 });
      this.explanation = new ExplanationOverlay(s, q, {
        chosen: timeout ? null : value,
        onDone: () => {
          this.explanation = null;
          if (!this.closed) this.ask();
        },
      });
    }
  }

  solved() {
    const s = this.scene;
    this.sub.setText('¡Candado abierto!');
    AudioManager.play('v3_unlock');
    s.tweens.add({ targets: this.lockIcon, y: this.lockIcon.y + 40, angle: 60, alpha: 0, duration: 420, ease: 'Quad.easeIn' });
    s.tweens.add({ targets: this.icon, scale: this.icon.scale * 1.25, duration: 180, yoyo: true });
    this.later_(650, () => {
      const cb = this.o.onSolved;
      this.destroy();
      if (cb) cb();
    });
  }

  /** "Más tarde": se cierra sin perder nada (el progreso de la secuencia se guarda en el objeto) */
  close() {
    if (this.closed) return;
    const cb = this.o.onClose;
    const p = this.progress;
    this.destroy();
    if (cb) cb(p);
  }

  destroy() {
    if (this.closed) return;
    this.closed = true;
    this.timers.forEach((t) => t.remove(false));
    this.timers = [];
    if (this.explanation) {
      this.explanation.onDone = null;
      this.explanation.destroyNow();
      this.explanation = null;
    }
    this.panel.destroyNow();
    const s = this.scene;
    for (const o of [this.root, this.head, this.later]) {
      if (!o || !o.scene) continue;
      s.tweens.killTweensOf(o);
      o.destroy();
    }
    if (this.lockIcon) s.tweens.killTweensOf(this.lockIcon);
    if (this.icon) s.tweens.killTweensOf(this.icon);
  }
}
