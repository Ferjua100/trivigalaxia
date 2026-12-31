// DESAFÍOS LEGENDARIOS ('LegendaryChallenges') — 4.0, agente `profile-ranks`. Entrada: { back, backData, open: idDeReto }.
// Siete retos jugables (data/legendary.js) con su progreso guardado, su recompensa y el botón «Jugar». Antes de
// empezar se abre una ficha con las reglas (las aplica el motor: progression/Legendary.js) y, si el reto lo pide, el
// selector de pájaro o de jefe.
// QA: scene.openBrief(id), scene.choose(optionId), scene.startChallenge().
import { GAME_W, COLORS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import Legendary from '../progression/Legendary.js';
import Profile from '../progression/Profile.js';
import { getLegendary, LEGEND_TIME_LIMIT_MS } from '../data/legendary.js';
import { getTitle } from '../data/profile.js';
import TopBar from '../ui/TopBar.js';
import Button from '../ui/Button.js';
import Theme from '../ui/Theme.js';
import Toast from '../ui/Toast.js';
import Modal from '../ui/Modal.js';
import Transitions from '../ui/Transitions.js';
import { lazyBg, sceneBg, card, pic, fmtTime } from '../ui/V4Kit.js';

const INK = '#2B2D42';
const BROWN = '#5D3A1A';

export default class LegendaryChallengesScene extends Phaser.Scene {
  constructor() {
    super('LegendaryChallenges');
  }

  init(data = {}) {
    this.back = data.back || 'EndgameHub';
    this.backData = data.backData || {};
    this.openId = data.open || null;
    this.brief = null;
  }

  preload() {
    lazyBg(this, 'bg_endgame_hub');
  }

  create() {
    sceneBg(this, 'bg_endgame_hub', { dim: 0.55 });
    new TopBar(this, { title: 'Desafíos legendarios', back: this.back, backData: this.backData, ribbonColor: COLORS.goldDark });
    Legendary.sweep({ silent: true });
    Profile.check({ silent: true });
    this.layer = this.add.container(0, 0);
    this.draw();
    Transitions.enter(this);
    AudioManager.playMusic('menu');
    if (this.openId) this.time.delayedCall(350, () => this.openBrief(this.openId));
  }

  draw() {
    const L = this.layer;
    L.removeAll(true);
    const add = (o) => (L.add(o), o);
    const text = (x, y, str, o = {}) => {
      const t = Theme.text(this, x, y, str, o);
      if (o.left) t.setOrigin(0, 0.5);
      if (o.right) t.setOrigin(1, 0.5);
      if (o.maxW && t.width > o.maxW) t.setScale(o.maxW / t.width);
      return add(t);
    };
    const list = Legendary.list();
    const cw = 750;
    const ch = 156;
    list.forEach((c, i) => {
      const x = i % 2 ? GAME_W / 2 + 386 : GAME_W / 2 - 386;
      const y = 216 + Math.floor(i / 2) * 168;
      const st = c.state;
      add(card(this, x, y, cw, ch, { fill: st.done ? 0xe6f7d9 : COLORS.panel }));
      const g = add(this.add.graphics());
      g.fillStyle(st.done ? 0x1e9e54 : 0xd99a10, 1).fillCircle(x - cw / 2 + 78, y, 56);
      g.fillStyle(0xffffff, 1).fillCircle(x - cw / 2 + 78, y, 50);
      const ic = add(pic(this, x - cw / 2 + 78, y, c.icon, 78));
      if (c.locked) ic.setAlpha(0.45);
      if (st.done) add(pic(this, x - cw / 2 + 120, y + 40, 'icon_trophy4', 48));
      const tx = x - cw / 2 + 152;
      text(tx, y - 48, c.name, { size: 29, style: 'heading', color: INK, left: true, maxW: 400 });
      text(tx, y - 14, c.description, { size: 19, color: BROWN, left: true, maxW: 410 });
      // progreso
      const bw = 250;
      const by = y + 22;
      const frac = st.done ? 1 : st.current / st.target;
      g.fillStyle(0x5d3a1a, 1).fillRoundedRect(tx, by - 11, bw, 22, 11);
      g.fillStyle(0xe8dcc6, 1).fillRoundedRect(tx + 3, by - 8, bw - 6, 16, 8);
      if (frac > 0) g.fillStyle(st.done ? 0x2ecc71 : 0xffc93c, 1).fillRoundedRect(tx + 3, by - 8, Math.max(16, (bw - 6) * frac), 16, 8);
      const rec = c.id === 'legend_boss_time' && st.bestTime ? ` · récord ${fmtTime(st.bestTime)}` : '';
      text(tx + bw + 14, by, st.done ? `¡Conseguido!${rec}` : `${st.current} / ${st.target} ${c.unit}`, { size: 20, style: 'heading', color: st.done ? '#1E9E54' : '#C25E00', left: true, maxW: 190 });
      // recompensa
      const title = getTitle((c.reward || {}).title);
      text(tx, y + 54, `Premio: título «${title ? title.name : ''}», cofre épico y ${c.reward.coins} monedas`, { size: 17, color: '#8A5A2B', left: true, maxW: 440 });
      // botón
      add(
        new Button(this, x + cw / 2 - 92, y, {
          text: c.locked ? 'Cerrado' : st.done ? 'Repetir' : 'Jugar',
          width: 150,
          height: 76,
          fontSize: 27,
          color: c.locked ? 'grey' : st.done ? 'blue' : 'ok',
          fixed: false,
          onClick: () => (c.locked ? Toast.show(this, c.locked, { color: COLORS.primary, duration: 2600 }) : this.openBrief(c.id)),
        }),
      );
    });
    // resumen (octava casilla)
    const done = list.filter((c) => c.state.done).length;
    const x = GAME_W / 2 + 386;
    const y = 216 + 3 * 168;
    add(card(this, x, y, cw, ch, { fill: done === list.length ? 0xfff0b8 : 0xfff6e5 }));
    add(pic(this, x - cw / 2 + 78, y, 'icon_laurel', 104));
    text(x - cw / 2 + 152, y - 40, `${done} de ${list.length} desafíos superados`, { size: 29, style: 'heading', color: INK, left: true, maxW: 560 });
    text(x - cw / 2 + 152, y + 2, done === list.length ? '¡Eres la «Leyenda de los Desafíos»!' : 'Supera los siete y ganarás el título «Leyenda de los Desafíos».', { size: 20, color: BROWN, left: true, maxW: 560 });
    text(x - cw / 2 + 152, y + 40, 'Los desafíos también cuentan para subir de rango.', { size: 18, color: '#8A5A2B', left: true, maxW: 560 });
  }

  // ---- ficha del reto: reglas + selector + empezar ------------------------------------------------------------------
  openBrief(id) {
    const def = getLegendary(id);
    if (!def || this.brief || Legendary.canStart(id)) return false;
    const options = Legendary.options(id);
    const m = Modal.open(this, { w: 1120, h: options.length ? 680 : 520, title: def.name, ribbonColor: COLORS.goldDark, onClose: () => (this.brief = null) });
    const p = m.panel;
    const H = options.length ? 680 : 520;
    const top = -H / 2;
    p.add(pic(this, -450, top + 130, def.icon, 120));
    def.rules.forEach((r, i) => {
      const g = this.add.graphics();
      g.fillStyle(0xd99a10, 1).fillCircle(-350, top + 92 + i * 48, 9);
      p.add(g);
      const t = Theme.text(this, -326, top + 92 + i * 48, r, { size: 21, color: BROWN, align: 'left', wrap: 840 }).setOrigin(0, 0.5);
      t.setLineSpacing(-4);
      p.add(t);
    });
    const st = Legendary.list().find((c) => c.id === id).state;
    this.brief = { id, def, modal: m, options, choice: null, marks: [] };
    if (options.length) {
      const oy = top + 92 + def.rules.length * 48 + 34;
      p.add(Theme.text(this, 0, oy, def.pick === 'bird' ? 'Elige a tu pájaro' : 'Elige a tu rival', { size: 26, style: 'heading', color: INK }));
      const per = Math.min(options.length, 9);
      const rows = Math.ceil(options.length / per);
      const step = 112;
      const ring = this.add.graphics();
      p.add(ring);
      this.brief.ring = ring;
      options.forEach((o, i) => {
        const row = Math.floor(i / per);
        const inRow = row === rows - 1 ? options.length - per * (rows - 1) : per;
        const x = (i % per - (inRow - 1) / 2) * step;
        const y = oy + 78 + row * 104;
        const bg = this.add.graphics();
        bg.fillStyle(0x5d3a1a, 0.25).fillCircle(x, y, 47);
        bg.fillStyle(0xffffff, 1).fillCircle(x, y, 43);
        p.add(bg);
        const im = pic(this, x, y, o.texture, 74);
        if (o.locked) im.setTint(0x555555).setAlpha(0.5);
        p.add(im);
        if (o.locked) p.add(pic(this, x + 26, y + 26, 'icon_lock4', 30));
        const z = this.add.rectangle(x, y, 100, 96, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
        z.on('pointerup', () => this.choose(o.id));
        p.add(z);
        o.px = x;
        o.py = y;
      });
      this.brief.label = Theme.text(this, 0, oy + 78 + rows * 104 - 28, '', { size: 22, style: 'heading', color: INK });
      p.add(this.brief.label);
      const first = options.find((o) => !o.locked);
      if (first) this.choose(first.id, true);
    }
    const by = H / 2 - 72;
    const extra = id === 'legend_boss_time' ? `Tiempo: ${fmtTime(LEGEND_TIME_LIMIT_MS)}${st.bestTime ? ` · tu récord ${fmtTime(st.bestTime)}` : ''}` : st.done ? 'Ya lo has superado: puedes repetirlo cuando quieras.' : st.current > 0 ? `Tu mejor marca: ${st.current} de ${st.target}` : 'Si no sale a la primera, ¡se vuelve a intentar!';
    p.add(Theme.text(this, -235, by, extra, { size: 20, color: '#8A5A2B', wrap: 560 }));
    p.add(new Button(this, 180, by, { text: 'Volver', width: 190, height: 76, fontSize: 28, color: 'grey', fixed: false, onClick: () => m.close() }));
    p.add(new Button(this, 415, by, { text: '¡Empezar!', width: 240, height: 76, fontSize: 30, color: 'ok', fixed: false, onClick: () => this.startChallenge() }));
    return true;
  }

  choose(optionId, quiet = false) {
    const b = this.brief;
    if (!b) return false;
    const o = b.options.find((x) => x.id === optionId);
    if (!o) return false;
    if (o.locked) {
      b.label.setText(`${o.name}: ${o.locked}`).setColor('#9AA0A6');
      if (b.label.width > 1000) b.label.setScale(1000 / b.label.width);
      else b.label.setScale(1);
      return false;
    }
    b.choice = o.id;
    b.ring.clear();
    b.ring.lineStyle(7, 0x2ecc71, 1).strokeCircle(o.px, o.py, 49);
    b.label.setText(o.sub ? `${o.name} · ${o.sub}` : o.name).setColor(INK);
    b.label.setScale(b.label.width > 1000 ? 1000 / b.label.width : 1);
    if (!quiet) AudioManager.play('pf_select');
    return true;
  }

  startChallenge() {
    const b = this.brief;
    if (!b) return false;
    const opts = b.def.pick === 'bird' ? { bird: b.choice } : b.def.pick ? { boss: b.choice } : {};
    const run = Legendary.firstRun(b.id, opts);
    if (!run) {
      Toast.show(this, 'Este desafío aún no se puede jugar', { color: COLORS.primary });
      return false;
    }
    Transitions.go(this, 'Game', { mode: 'legendary', run });
    return true;
  }
}
