// COFRES ('ChestOpen') — agente chests-shop. Inventario de las cinco categorías, apertura espectacular
// (ui/ChestOpening.js) y probabilidades SIEMPRE a la vista. Núcleo: progression/Chests.js.
//   init: {tier?, back?, backData?, auto?: true (abre nada más entrar)}
//   · abajo: las cinco categorías con su contador (tocar = elegir)
//   · centro: el cofre elegido (flota y brilla), «Abrir» y «Abrir todos»; sin cofres → cómo se consigue
//   · derecha: «¿Qué puede salir?»: botín, rareza de los cosméticos (con la suerte actual) y barras de suerte
//   · «Información»: tabla completa de las cinco categorías, la protección contra la mala suerte explicada y las fuentes
// QA: scene.select(tier) · scene.open(tier) → resultado (lanza la animación; scene.opening = manejador) ·
//     scene.openAll(tier) → [resultados] · scene.showInfo(pestaña) · scene.closeInfo()
import { GAME_W, GAME_H, COLORS, FONTS, DEPTHS } from '../config/constants.js';
import SaveManager from '../core/SaveManager.js';
import AudioManager from '../core/AudioManager.js';
import EventBus from '../core/EventBus.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import Chests from '../progression/Chests.js';
import { RARITIES, getCosmetic } from '../data/cosmetics.js';
import { POWERUP_ITEMS } from '../data/shop.js';
import TopBar, { makeCounter } from '../ui/TopBar.js';
import Button from '../ui/Button.js';
import Theme from '../ui/Theme.js';
import Toast from '../ui/Toast.js';
import Modal from '../ui/Modal.js';
import Transitions from '../ui/Transitions.js';
import ChestOpening, { STYLE } from '../ui/ChestOpening.js';
import { lazyBg, sceneBg, card, pic } from '../ui/V4Kit.js';

const RAR = ['common', 'rare', 'epic', 'legendary'];
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
export const pct = (v) => {
  const p = v * 100;
  if (p === 0) return '0 %';
  if (p >= 99.95) return '100 %';
  return `${p >= 10 ? Math.round(p) : p.toFixed(1).replace('.', ',')} %`;
};
const range = ([a, b]) => (a === b ? `${a}` : `${a}-${b}`);
const MAX_ALL = 10;

export default class ChestOpenScene extends Phaser.Scene {
  constructor() {
    super('ChestOpen');
  }

  init(data) {
    this.back = (data && data.back) || 'Menu';
    this.backData = (data && data.backData) || {};
    this.sel = (data && data.tier && Chests.TIERS.includes(data.tier) ? data.tier : null) || Chests.best() || 'wood';
    this.auto = !!(data && data.auto);
    this.opening = null;
    this.infoModal = null;
  }

  preload() {
    lazyBg(this, 'bg_shop');
  }

  create() {
    sceneBg(this, 'bg_shop', { dim: 0.62, color: 0x1a0f2e });
    this.bar = new TopBar(this, { title: 'Cofres', back: this.back, backData: this.backData, coins: SaveManager.get().player.coins, ribbonColor: COLORS.goldDark });
    ['icon_fragment4', 'icon_shop_info', 'icon_luck', 'fx_chest_glow', 'fx_chest_ray'].forEach((k) => PlaceholderFactory.ensure(this, k));
    this.fragCounter = makeCounter(this, GAME_W - 345, 62, 'icon_fragment4', Chests.fragments()).setDepth(DEPTHS.hud);
    this.stage = this.add.container(0, 0);
    this.panel = this.add.container(0, 0);
    this.strip = this.add.container(0, 0);
    new Button(this, 1290, 628, { text: 'Información', icon: 'icon_shop_info', width: 330, height: 66, fontSize: 28, color: 'blue', onClick: () => this.showInfo() });
    this.draw();

    const refresh = () => this.sys.isActive() && this.refreshCounters();
    ['coins:changed', 'chest:fragments'].forEach((ev) => EventBus.on(ev, refresh));
    const onGranted = () => this.sys.isActive() && !this.opening && this.draw();
    EventBus.on('chest:granted', onGranted);
    this.events.once('shutdown', () => {
      ['coins:changed', 'chest:fragments'].forEach((ev) => EventBus.off(ev, refresh));
      EventBus.off('chest:granted', onGranted);
      this.opening = null;
      this.infoModal = null;
    });
    Transitions.enter(this);
    AudioManager.playMusic('menu');
    if (this.auto && Chests.count(this.sel) > 0) this.time.delayedCall(450, () => this.open(this.sel));
  }

  refreshCounters() {
    if (this.bar.coins) this.bar.coins.setValue(SaveManager.get().player.coins);
    this.fragCounter.setValue(Chests.fragments());
  }

  draw() {
    this.drawStage();
    this.drawPanel();
    this.drawStrip();
    this.refreshCounters();
  }

  // ---------------------------------------------------------------------------
  // Centro: el cofre elegido
  // ---------------------------------------------------------------------------
  drawStage() {
    const L = this.stage;
    this.tweens.killTweensOf(L.list);
    L.removeAll(true);
    const add = (o) => (L.add(o), o);
    const t = this.sel;
    const info = Chests.TIER_INFO[t];
    const st = STYLE[t];
    const n = Chests.count(t);
    const cx = 500;
    const cy = 350;
    // foco de luz del color de la categoría
    const glow = add(pic(this, cx, cy + 10, 'fx_chest_glow', 560)).setTint(st.color).setAlpha(n ? 0.5 : 0.18).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: glow, alpha: n ? 0.72 : 0.24, scale: glow.scale * 1.08, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    if (n) {
      const rays = add(this.add.container(cx, cy + 10));
      for (let i = 0; i < st.rays; i++) {
        const r = pic(this, 0, 0, 'fx_chest_ray', 64).setOrigin(0.5, 1).setBlendMode(Phaser.BlendModes.ADD);
        r.setAngle((i / st.rays) * 360).setScale(1, 1.45 + (i % 2) * 0.3).setTint(st.rainbow ? STYLE.legend.tints[i % 7] : st.color).setAlpha(st.rayAlpha * 0.7);
        rays.add(r);
      }
      this.tweens.add({ targets: rays, angle: 360, duration: 26000, repeat: -1 });
    }
    add(this.add.ellipse(cx, cy + 150, 300, 44, 0x000000, 0.35));
    const im = add(pic(this, cx, cy, `${info.texture}_closed`, 300));
    if (!n) im.setAlpha(0.5);
    this.tweens.add({ targets: im, y: cy - 14, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    if (n) this.tweens.add({ targets: im, angle: { from: -3, to: 3 }, duration: 80, yoyo: true, repeat: -1, repeatDelay: 2400, delay: 1500, onRepeat: () => im.setAngle(0) });
    add(Theme.text(this, cx, 162, info.name, { size: 50, style: 'title', color: st.title, stroke: '#3B2414', strokeThickness: 10 }));
    if (n) {
      // contador
      const bc = add(this.add.container(cx + 150, cy - 110));
      const bg = this.add.graphics();
      bg.fillStyle(COLORS.border, 1).fillCircle(0, 0, 44);
      bg.fillStyle(0xe53935, 1).fillCircle(0, 0, 38);
      bg.fillStyle(0xffffff, 0.25).fillEllipse(-8, -14, 40, 22);
      const bt = this.add.text(0, -2, `×${n}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: n > 99 ? '26px' : '34px', color: '#FFFFFF' }).setOrigin(0.5);
      bc.add([bg, bt]);
      this.tweens.add({ targets: bc, scale: 1.1, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const many = n > 1;
      add(new Button(this, many ? cx - 170 : cx, 578, { text: 'Abrir', width: many ? 280 : 360, height: 92, fontSize: 40, color: 'ok', onClick: () => this.open(t) }));
      if (many) add(new Button(this, cx + 150, 578, { text: n > MAX_ALL ? `Abrir ${MAX_ALL}` : `Abrir todos (${n})`, width: 340, height: 92, fontSize: 32, color: 'gold', onClick: () => this.openAll(t) }));
    } else {
      add(Theme.text(this, cx, 548, 'Aún no tienes ninguno. ¡Así se consigue!', { size: 28, style: 'heading', color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 6 }));
      const src = Chests.sourcesList().filter((s) => s.tier === t).slice(0, 3);
      src.forEach((s, i) => add(Theme.text(this, cx, 588 + i * 30, `· ${s.label}`, { size: 22, color: '#FFE0B2', stroke: '#3B2414', strokeThickness: 4 })));
    }
  }

  // ---------------------------------------------------------------------------
  // Derecha: ¿qué puede salir? (probabilidades visibles + suerte acumulada)
  // ---------------------------------------------------------------------------
  drawPanel() {
    const L = this.panel;
    L.removeAll(true);
    const add = (o) => (L.add(o), o);
    const t = this.sel;
    const I = Chests.info(t);
    const X = 1290;
    const W = 560;
    const x0 = X - W / 2 + 28;
    add(card(this, X, 360, W, 440));
    add(Theme.text(this, X, 168, '¿Qué puede salir?', { size: 32, style: 'heading', color: '#2B2D42' }));
    // botín fijo
    const row = (y, icon, text) => {
      add(pic(this, x0 + 18, y, icon, 36));
      add(Theme.text(this, x0 + 46, y, text, { size: 22, color: '#5D3A1A', align: 'left' }).setOrigin(0, 0.5));
    };
    row(212, 'icon_coin', `${range(I.coins)} monedas`);
    add(pic(this, X + 36, 212, 'icon_gem', 34));
    add(Theme.text(this, X + 62, 212, `${range(I.gems)} gemas${I.gemChance < 1 ? ` (${pct(I.gemChance)})` : ''}`, { size: 22, color: '#5D3A1A', align: 'left' }).setOrigin(0, 0.5));
    row(250, 'icon_fragment4', `${range(I.fragments)} ${I.fragments[1] === 1 ? 'fragmento' : 'fragmentos'}`);
    add(pic(this, X + 36, 250, 'icon_bolt', 34));
    add(Theme.text(this, X + 62, 250, `Potenciador (${pct(I.powerupChance)})`, { size: 22, color: '#5D3A1A', align: 'left' }).setOrigin(0, 0.5));
    // cosméticos
    const cosText = I.itemChance >= 1 ? `${I.rolls} ${I.rolls === 1 ? 'cosmético seguro' : 'cosméticos seguros'}` : `Cosmético: ${pct(I.itemChance)} de las veces`;
    add(Theme.text(this, x0, 292, cosText, { size: 24, style: 'heading', color: '#2B2D42', align: 'left' }).setOrigin(0, 0.5));
    const g = add(this.add.graphics());
    const barX = x0 + 150;
    const barW = W - 56 - 150 - 100;
    RAR.forEach((r, i) => {
      const y = 330 + i * 34;
      const R = RARITIES[r];
      add(Theme.text(this, x0, y, R.label, { size: 22, style: 'heading', color: hex(R.dark), align: 'left' }).setOrigin(0, 0.5));
      g.fillStyle(0x000000, 0.14).fillRoundedRect(barX, y - 10, barW, 20, 10);
      const w = Math.max(I.now[r] > 0 ? 8 : 0, barW * I.now[r]);
      if (w > 0) g.fillStyle(R.color, 1).fillRoundedRect(barX, y - 10, w, 20, Math.min(10, w / 2));
      const up = I.now[r] > I.base[r] + 0.0005;
      add(Theme.text(this, barX + barW + 12, y, pct(I.now[r]), { size: 22, style: 'heading', color: up ? '#1E9E54' : '#2B2D42', align: 'left' }).setOrigin(0, 0.5));
    });
    // garantía de este cofre
    let gText = 'Los cofres sin suerte llenan las barras de abajo';
    if (I.guaranteed) gText = `Tu próximo cofre trae seguro: ${RARITIES[I.guaranteed].label}${I.guaranteed === 'legendary' ? '' : ' o mejor'}`;
    add(Theme.text(this, X, 470, gText, { size: 20, style: 'heading', color: I.guaranteed ? '#1E9E54' : '#8A5A2B', wrap: W - 50 }));
    // suerte acumulada (pity)
    add(pic(this, x0 + 16, 512, 'icon_luck', 40));
    add(Theme.text(this, x0 + 44, 512, 'Suerte acumulada', { size: 22, style: 'heading', color: '#2B2D42', align: 'left' }).setOrigin(0, 0.5));
    const lw = (W - 56 - 24) / 3;
    I.luck.forEach((l, i) => {
      const R = RARITIES[l.rarity];
      const x = x0 + i * (lw + 12);
      const y = 548;
      g.fillStyle(COLORS.border, 1).fillRoundedRect(x - 2, y - 13, lw + 4, 26, 13);
      g.fillStyle(0xf3e3c3, 1).fillRoundedRect(x, y - 11, lw, 22, 11);
      const w = lw * l.pct;
      if (w > 4) g.fillStyle(R.color, 1).fillRoundedRect(x, y - 11, Math.max(22, w), 22, 11);
      add(Theme.text(this, x + lw / 2, y, `${R.label} ${Math.min(l.points, l.hard)}/${l.hard}`, { size: 16, style: 'heading', color: '#2B2D42' }));
    });
  }

  // ---------------------------------------------------------------------------
  // Abajo: las cinco categorías
  // ---------------------------------------------------------------------------
  drawStrip() {
    const L = this.strip;
    L.removeAll(true);
    const add = (o) => (L.add(o), o);
    const W = 286;
    const H = 178;
    const gap = 20;
    const x0 = GAME_W / 2 - (5 * W + 4 * gap) / 2 + W / 2;
    this.tierCards = {};
    Chests.TIERS.forEach((t, i) => {
      const info = Chests.TIER_INFO[t];
      const n = Chests.count(t);
      const x = x0 + i * (W + gap);
      const y = 782;
      const sel = this.sel === t;
      const c = add(this.add.container(x, y));
      const g = this.add.graphics();
      Theme.drawPanel(g, -W / 2, -H / 2, W, H, { radius: 24, fill: sel ? 0xfff0c2 : COLORS.panel, border: sel ? info.color : COLORS.border, borderWidth: sel ? 10 : 6, shadow: 8 });
      c.add(g);
      const im = pic(this, -74, -6, `${info.texture}_closed`, 124);
      if (!n) im.setAlpha(0.45);
      c.add(im);
      c.add(Theme.text(this, 58, -44, info.short, { size: 28, style: 'heading', color: '#2B2D42' }));
      c.add(Theme.text(this, 58, 2, `×${n}`, { size: 44, style: 'heading', color: n ? '#C25E00' : '#B0A090' }));
      c.add(Theme.text(this, 58, 46, n ? (sel ? 'Elegido' : 'Tocar para ver') : 'Ninguno', { size: 18, color: '#8A5A2B' }));
      c.setSize(W, H).setInteractive({ useHandCursor: true });
      c.on('pointerup', () => {
        if ((this.__modals || 0) > 0) return;
        AudioManager.play('shop_tab');
        this.select(t);
      });
      if (sel) c.setScale(1.04);
      this.tierCards[t] = c;
    });
  }

  select(t) {
    if (!Chests.TIERS.includes(t)) return;
    this.sel = t;
    this.draw();
  }

  // ---------------------------------------------------------------------------
  // Abrir
  // ---------------------------------------------------------------------------
  /** Abre un cofre de esa categoría: el botín se aplica y se guarda YA; la animación solo lo enseña */
  open(t = this.sel) {
    if (this.opening && this.opening.state() !== 'closed') return null;
    const res = Chests.open(t);
    if (!res) {
      Toast.show(this, 'No tienes cofres de esa categoría', { color: COLORS.primary });
      return null;
    }
    this.sel = t;
    this.lastResult = res;
    this.play(t, { rewards: res });
    return res;
  }

  /** Abre todos los de esa categoría (como mucho 10 de una vez) y enseña un resumen con todo */
  openAll(t = this.sel) {
    if (this.opening && this.opening.state() !== 'closed') return null;
    const results = Chests.openMany(t, null, { max: MAX_ALL });
    if (!results.length) {
      Toast.show(this, 'No tienes cofres de esa categoría', { color: COLORS.primary });
      return null;
    }
    this.sel = t;
    this.lastResult = results[results.length - 1];
    AudioManager.play('chest_all');
    this.play(t, results.length === 1 ? { rewards: results[0] } : { results });
    return results;
  }

  play(t, payload) {
    const left = Chests.count(t);
    const actions = [];
    if (left > 0) actions.push({ text: `Abrir otro (${left})`, color: 'gold', width: 340, onClick: () => this.afterOpening(() => this.open(t)) });
    if (left > 1) actions.push({ text: left > MAX_ALL ? `Abrir ${MAX_ALL}` : 'Abrir todos', color: 'purple', width: 300, onClick: () => this.afterOpening(() => this.openAll(t)) });
    const h = ChestOpening.play(this, { tier: t, ...payload, actions, doneText: left > 0 ? 'Seguir' : '¡Genial!', onDone: () => this.afterOpening() });
    const state = h.state;
    let closed = false;
    h.root.once('destroy', () => (closed = true));
    h.state = () => (closed ? 'closed' : state());
    this.opening = h;
    this.draw();
  }

  afterOpening(next) {
    this.opening = null;
    // si esa categoría se ha quedado vacía, pasa a la mejor que quede
    if (!Chests.count(this.sel) && Chests.best()) this.sel = Chests.best();
    this.draw();
    if (next) next();
  }

  // ---------------------------------------------------------------------------
  // Pantalla de información: probabilidades de TODO, suerte y fuentes
  // ---------------------------------------------------------------------------
  showInfo(tab = 'odds') {
    this.closeInfo(true);
    const m = Modal.open(this, { w: 1420, h: 720, title: 'Información de los cofres', ribbonColor: COLORS.blue });
    this.infoModal = m;
    this.infoTab = tab;
    const P = m.panel;
    const body = this.add.container(0, 0);
    P.add(body);
    const tabs = [
      ['odds', 'Probabilidades'],
      ['luck', 'Suerte'],
      ['sources', 'Cómo se consiguen'],
    ];
    const tabBtns = tabs.map(([id, label], i) => {
      const b = new Button(this, -330 + i * 330, -292, { text: label, width: 310, height: 60, fontSize: 26, color: id === tab ? 'primary' : 'grey', onClick: () => this.showInfo(id) });
      P.add(b);
      return b;
    });
    m.tabBtns = tabBtns;
    P.add(new Button(this, 0, 316, { text: 'Entendido', width: 300, height: 70, fontSize: 30, color: 'ok', onClick: () => this.closeInfo() }));
    if (tab === 'odds') this.infoOdds(body);
    else if (tab === 'luck') this.infoLuck(body);
    else this.infoSources(body);
    return m;
  }

  closeInfo(instant = false) {
    const m = this.infoModal;
    this.infoModal = null;
    if (!m) return;
    if (instant) {
      // cambio de pestaña: sin animación de salida
      this.__modals = Math.max(0, (this.__modals || 1) - 1);
      m.shade.destroy();
      m.panel.destroy();
    } else m.close();
  }

  infoOdds(body) {
    const add = (o) => (body.add(o), o);
    const cols = Chests.TIERS;
    const cw = 216;
    const x0 = -700 + 250;
    const xOf = (i) => x0 + i * cw + cw / 2;
    const g = add(this.add.graphics());
    cols.forEach((t, i) => {
      const x = xOf(i);
      g.fillStyle(Chests.TIER_INFO[t].color, 0.22).fillRoundedRect(x - cw / 2 + 5, -246, cw - 10, 520, 16);
      add(pic(this, x, -200, `chest_${t}_closed`, 84));
      add(Theme.text(this, x, -146, Chests.TIER_INFO[t].short, { size: 24, style: 'heading', color: '#2B2D42' }));
    });
    const rows = [
      ['Monedas', (I) => range(I.coins), 'icon_coin'],
      ['Gemas', (I) => `${range(I.gems)}${I.gemChance < 1 ? ` (${pct(I.gemChance)})` : ''}`, 'icon_gem'],
      ['Fragmentos', (I) => range(I.fragments), 'icon_fragment4'],
      ['Potenciador', (I) => pct(I.powerupChance), 'icon_bolt'],
      ['Cosméticos', (I) => (I.itemChance >= 1 ? `${I.rolls} ${I.rolls === 1 ? 'seguro' : 'seguros'}` : `1 (${pct(I.itemChance)})`), null],
      ['Común', (I) => pct(I.base.common), null, 'common'],
      ['Raro', (I) => pct(I.base.rare), null, 'rare'],
      ['Épico', (I) => pct(I.base.epic), null, 'epic'],
      ['Legendario', (I) => pct(I.base.legendary), null, 'legendary'],
      ['Garantizado', (I) => (I.min ? `1 ${RARITIES[I.min].label.toLowerCase()}` : '—'), null],
    ];
    const infos = cols.map((t) => Chests.info(t));
    rows.forEach(([label, fn, icon, rar], k) => {
      const y = -110 + k * 35;
      if (k % 2 === 0) g.fillStyle(0x000000, 0.05).fillRect(-690, y - 18, 1380, 36);
      if (icon) add(pic(this, -672, y, icon, 30));
      add(Theme.text(this, -648, y, label, { size: 22, style: 'heading', color: rar ? hex(RARITIES[rar].dark) : '#5D3A1A', align: 'left' }).setOrigin(0, 0.5));
      infos.forEach((I, i) => add(Theme.text(this, xOf(i), y, fn(I), { size: 22, color: '#2B2D42' })));
    });
    const ex = infos[4].exclusive.map((id) => (getCosmetic(id) || {}).name).filter(Boolean);
    const note = `Los porcentajes de rareza son por cada cosmético que sale, sin contar tu suerte acumulada. Nunca salen repetidos: si ya lo tienes todo, recibes monedas y fragmentos.${ex.length ? ` Solo en los cofres épicos y legendarios: ${ex.join(', ')}.` : ''}`;
    add(Theme.text(this, 0, 272, note, { size: 17, color: '#8A5A2B', wrap: 1340 }).setOrigin(0.5, 1));
  }

  infoLuck(body) {
    const add = (o) => (body.add(o), o);
    add(pic(this, -560, -190, 'icon_luck', 120));
    add(Theme.text(this, -470, -230, 'Protección contra la mala suerte', { size: 34, style: 'heading', color: '#2B2D42', align: 'left' }).setOrigin(0, 0.5));
    add(
      Theme.text(this, -470, -206, 'Cada cofre que abres sin que salga un cosmético raro, épico o legendario llena sus barras de suerte. Cuanto más llena está una barra, más fácil es que salga esa rareza. Y con la barra llena, ¡el siguiente cofre te lo da seguro!', {
        size: 23,
        color: '#5D3A1A',
        align: 'left',
        wrap: 1100,
      }).setOrigin(0, 0),
    );
    const I = Chests.info(this.sel);
    const g = add(this.add.graphics());
    const tierName = (t) => Chests.TIER_INFO[t].short.toLowerCase();
    I.luck.forEach((l, i) => {
      const R = RARITIES[l.rarity];
      const y = -40 + i * 92;
      const P = Chests.PITY[l.rarity];
      add(Theme.text(this, -640, y - 16, R.label, { size: 28, style: 'heading', color: hex(R.dark), align: 'left' }).setOrigin(0, 0.5));
      const bx = -440;
      const bw = 560;
      g.fillStyle(COLORS.border, 1).fillRoundedRect(bx - 3, y - 33, bw + 6, 34, 17);
      g.fillStyle(0xf3e3c3, 1).fillRoundedRect(bx, y - 30, bw, 28, 14);
      if (l.pct > 0) g.fillStyle(R.color, 1).fillRoundedRect(bx, y - 30, Math.max(28, bw * l.pct), 28, 14);
      add(Theme.text(this, bx + bw / 2, y - 16, `${Math.min(l.points, l.hard)} de ${l.hard} puntos`, { size: 20, style: 'heading', color: '#2B2D42' }));
      const mult = 1 + l.points / P.soft;
      add(Theme.text(this, bx + bw + 24, y - 16, l.points > 0 ? `Ahora sale ${mult.toFixed(1).replace('.', ',')} veces más` : 'Aún sin puntos', { size: 21, color: l.points > 0 ? '#1E9E54' : '#8A5A2B', align: 'left' }).setOrigin(0, 0.5));
      add(Theme.text(this, -640, y + 20, `Con la barra llena, lo garantiza cualquier cofre de ${tierName(P.minTier)}${P.minTier === 'legend' ? '' : ' o mejor'}.`, { size: 19, color: '#8A5A2B', align: 'left' }).setOrigin(0, 0.5));
    });
    const pts = Chests.TIERS.map((t) => `${Chests.TIER_INFO[t].short} +${Chests.LOOT[t].pityPoints}`).join('   ·   ');
    add(Theme.text(this, 0, 244, `Puntos de suerte por cofre abierto:   ${pts}`, { size: 21, style: 'heading', color: '#2B2D42' }));
    add(Theme.text(this, 0, 276, 'Cuando sale un cosmético de una rareza, su barra y las de las rarezas más bajas vuelven a empezar.', { size: 19, color: '#8A5A2B' }));
  }

  infoSources(body) {
    const add = (o) => (body.add(o), o);
    const list = Chests.sourcesList();
    const cw = 272;
    const g = add(this.add.graphics());
    Chests.TIERS.forEach((t, i) => {
      const x = -700 + 22 + i * cw + cw / 2;
      g.fillStyle(Chests.TIER_INFO[t].color, 0.22).fillRoundedRect(x - cw / 2 + 5, -246, cw - 10, 486, 16);
      add(pic(this, x - 84, -204, `chest_${t}_closed`, 70));
      add(Theme.text(this, x + 26, -204, Chests.TIER_INFO[t].short, { size: 26, style: 'heading', color: '#2B2D42' }));
      const mine = list.filter((s) => s.tier === t);
      let y = -160;
      mine.forEach((s) => {
        const tx = add(Theme.text(this, x - cw / 2 + 18, y, `· ${s.label}`, { size: 17, color: '#5D3A1A', align: 'left', wrap: cw - 34 }).setOrigin(0, 0));
        y += tx.height + 5;
      });
    });
    add(Theme.text(this, 0, 266, 'Todos los cofres se ganan jugando. ¡Nunca con dinero de verdad!', { size: 22, style: 'heading', color: '#1E9E54' }));
  }
}

// Ganchos de QA (docs/V4_SPEC.md §11): sin editar main.js
EventBus.on('qa:ready', (MB) =>
  Object.assign(MB, {
    /** Ficha de probabilidades de una categoría (con la suerte actual) */
    chestInfo: (tier) => Chests.info(tier),
    /** Abre la pantalla de cofres: gotoChests('gold', {auto: true}) */
    gotoChests: (tier, data = {}) => MB.goto('ChestOpen', { tier, ...data }),
    /** Catálogo de potenciadores que pueden salir en los cofres */
    chestPowerups: () => POWERUP_ITEMS.map((p) => p.id),
    /** Pone los puntos de suerte: setPity({rare, epic, legendary}) → contadores */
    setPity(p = {}) {
      SaveManager.update((s) => Object.assign(s.chests.pity, p));
      return { ...SaveManager.get().chests.pity };
    },
  }),
);
