// ÁLBUM / COLECCIÓN 2.0 (dueño: agente shop-collection). Amplía la colección v1 sin quitar nada.
// Pestañas (data/collections.js → ALBUM_TABS), cada una con su % de compleción:
//  - Pájaros (11): rejilla + la vista de detalle v1 (nombre, habilidad, descripción, barras Poder /
//    Velocidad / Especial, demostración animada de la habilidad en bucle) ampliada con los 5 pájaros
//    nuevos (demos propias) y con las 5 RANURAS de cosméticos (sombrero, accesorio, aspecto, estela,
//    impacto) que se equipan aquí mismo (CosmeticsSystem.equip; los aspectos v1 siguen funcionando).
//  - Enemigos descubiertos (todos los tipos del registro ENEMIES, también mundos 7 y 8).
//  - Jefes derrotados · Cosméticos obtenidos (por ranura, con vista previa) · Mundos completados ·
//    Logros (resumen + enlace a Logros) · Objetos secretos.
// Lo no descubierto se ve como SILUETA oscura con "???" y una pista. Recompensas de colección
// (progression/Collections) que se reclaman con una ventana de premio.
// init: {tab, birdId, slot}.  QA: scene.showTab(id), scene.selectBird(id), scene.claim(id)

import { GAME_W, GAME_H, COLORS, FONTS, DEPTHS } from '../config/constants.js';
import SaveManager from '../core/SaveManager.js';
import AudioManager from '../core/AudioManager.js';
import EventBus from '../core/EventBus.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { BIRDS } from '../data/birds.js';
import { ALBUM_TABS } from '../data/collections.js';
// 4.0: esta pantalla sigue con las 5 ranuras 3.0 ('accessory' es un alias de gafas/cara/cuello/espalda) hasta que la sustituya el Álbum
import { getCosmetic, cosmeticsFor, isOwned, rarityOf, RARITIES, SLOT_INFO, LEGACY_SLOTS as SLOTS, equippedFor } from '../data/cosmetics.js';
import Theme from '../ui/Theme.js';
import Panel from '../ui/Panel.js';
import Button from '../ui/Button.js';
import Modal from '../ui/Modal.js';
import Toast from '../ui/Toast.js';
import Transitions from '../ui/Transitions.js';
import TopBar, { fitImage } from '../ui/TopBar.js';
import { attachSkin } from '../ui/SkinRenderer.js';
import CosmeticsSystem from '../systems/CosmeticsSystem.js';
import Collections from '../progression/Collections.js';
import Cuenta from '../../casa/cuenta.js';
import { initProgression } from '../progression/index.js';
import ScrollList from '../ui/shop/ScrollList.js';
import ItemCard from '../ui/shop/ItemCard.js';
import { makeItemThumb, fitTo } from '../ui/shop/ItemVisual.js';
import { ensureArt } from '../ui/shop/art.js';
import { buildDiscoveries } from '../ui/album/Discoveries.js'; // 3.0: colección de descubrimientos

// Panel de detalle de pájaros (derecha) y escenario de la vista previa
const DP = { x: 1078, y: 552, w: 1004, h: 652 };
const STAGE = { x: DP.x - 300, y: 470 };
const TAB_Y = 168;
const AREA = { x: 40, y: 300, w: 1500, h: 584 }; // rejillas de las demás pestañas

/** Texto de cómo se consigue un pájaro bloqueado */
export function unlockText(bird) {
  const u = bird.unlock || {};
  switch (u.type) {
    case 'start':
      return 'Disponible desde el principio';
    case 'level':
      return `Supera el nivel ${u.value} para conseguirlo`;
    case 'world':
      return `Llega al mundo ${u.value} para conseguirlo`;
    case 'worldComplete':
      return `Completa el mundo ${u.value} para conseguirlo`;
    case 'artifact':
      return 'Pájaro secreto: reúne las 8 piezas del Sello del Fénix';
    default:
      return 'Sigue jugando para conseguirlo';
  }
}

export default class CollectionScene extends Phaser.Scene {
  constructor() {
    super('Collection');
  }

  init(data) {
    const t = (data && data.tab) || 'birds';
    // 4.0 (agente album): el ÁLBUM nuevo (escena 'Album') sustituye a las pestañas de pájaros, enemigos, jefes,
    // cosméticos y mundos. Esta escena queda como «Diario del explorador» (habilidades de los pájaros,
    // secretos y exploración; [web] los logros son los de la web). Quien siga abriendo 'Collection' con una de las pestañas sustituidas va al álbum;
    // {classic: true} abre el diario tal cual (lo usan el propio álbum y el mapa).
    const CLASSIC_TABS = ['secrets', 'discoveries'];
    const TO_ALBUM = { birds: 'birds', enemies: 'bestiary', bosses: 'bosses', cosmetics: 'cosmetics', worlds: 'worlds' };
    this.classic = !!(data && data.classic) || CLASSIC_TABS.includes(t);
    this.redirect = null;
    if (!this.classic) {
      const slot = data && data.slot;
      const cat = { hat: 'hat', glasses: 'glasses', face: 'accessory', neck: 'accessory', accessory: 'accessory', skin: 'skin', trail: 'trail', impact: 'impact', aura: 'aura' }[slot];
      const id = data && (t === 'birds' ? data.birdId : data.item || data.id);
      this.redirect = { section: TO_ALBUM[t] || 'birds', id: id || undefined, filter: cat ? { category: cat } : undefined };
    }
    this.backTo = (data && data.back) || 'Album';
    this.tab = null;
    this.startTab = CLASSIC_TABS.includes(t) ? t : 'birds';
    this.startBird = data && data.birdId;
    this.discSection = (data && data.section) || 'resumen'; // 3.0: sección de la pestaña Exploración
  }

  /** Pestañas del diario (las cinco sustituidas por el álbum 4.0 ya no se enseñan aquí) */
  tabList() {
    const keep = ['birds', 'secrets', 'discoveries'];
    return ALBUM_TABS.filter((t) => keep.includes(t.id)).map((t) => (t.id === 'birds' ? { ...t, label: 'Habilidades' } : t));
  }

  create() {
    if (this.redirect) {
      this.scene.start('Album', this.redirect);
      return;
    }
    initProgression(this.game);
    const save = SaveManager.get();
    this.detail = []; // objetos del panel de detalle (se destruyen al cambiar de pájaro)
    this.demoObjs = [];
    this.tab = null;

    // fondo
    const g = this.add.graphics();
    g.fillGradientStyle(0x7e57c2, 0x7e57c2, 0x4fc3f7, 0x4fc3f7, 1);
    g.fillRect(0, 0, GAME_W, GAME_H);
    if (this.textures.exists('title_art')) {
      const bg = this.add.image(GAME_W / 2, GAME_H / 2, 'title_art').setAlpha(0.22);
      bg.setScale(Math.max(GAME_W / bg.width, GAME_H / bg.height));
    }
    this.topBar = new TopBar(this, { title: 'Diario', back: this.backTo, coins: save.player.coins, ribbonColor: 0x9c6ade });
    this.overallText = this.add.text(178, 62, '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '24px', color: '#FFFFFF', stroke: '#4A2A7A', strokeThickness: 6, lineSpacing: -2 }).setOrigin(0, 0.5).setDepth(DEPTHS.hud);
    const onMoney = () => {
      if (!this.sys.isActive()) return;
      if (this.topBar.coins) this.topBar.coins.setValue(Cuenta.monedas);
    };
    EventBus.on('coins:changed', onMoney);
    this.events.once('shutdown', () => EventBus.off('coins:changed', onMoney));

    this.tabLayer = this.add.container(0, 0).setDepth(DEPTHS.hud - 1);
    this.birdLayer = this.add.container(0, 0);
    this.otherLayer = this.add.container(0, 0);
    this.buildBirdGrid();
    this.buildDetailPanel();

    const unlocked = this.unlockedSet();
    const first = this.startBird || (BIRDS.find((b) => unlocked.has(b.id)) || BIRDS[0]).id;
    this.selectBird(first, false);
    this.showTab(this.startTab);

    Transitions.enter(this);
    AudioManager.playMusic('menu');
  }

  /** Activa/desactiva la entrada de todos los objetos (recursivo) de una capa */
  setLayerInput(obj, on) {
    if (obj.input) obj.input.enabled = on;
    if (obj.list) obj.list.forEach((ch) => this.setLayerInput(ch, on));
  }

  unlockedSet() {
    return new Set(SaveManager.get().birds.unlocked || ['red']);
  }

  // ------------------------------------------------------------------
  // Pestañas
  // ------------------------------------------------------------------
  buildTabs() {
    this.tabLayer.removeAll(true);
    const TABS4 = this.tabList();
    const n = TABS4.length;
    const gap = 10;
    const w = Math.floor((GAME_W - 60 - gap * (n - 1)) / n);
    const h = 78;
    TABS4.forEach((t, i) => {
      const x = 30 + w / 2 + i * (w + gap);
      const sel = t.id === this.tab;
      const p = Collections.tabProgress(t.id);
      const c = this.add.container(x, TAB_Y);
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2, -h / 2 + 6, w, h, 20);
      g.fillStyle(COLORS.border, 1).fillRoundedRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, 22);
      g.fillStyle(sel ? t.color : 0x6d5a8a, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 20);
      g.fillStyle(0xffffff, sel ? 0.28 : 0.12).fillRoundedRect(-w / 2 + 8, -h / 2 + 5, w - 16, 14, 7);
      // barra de compleción
      const bw = w - 36;
      g.fillStyle(0x000000, 0.35).fillRoundedRect(-bw / 2, 16, bw, 12, 6);
      g.fillStyle(p.pct >= 100 ? 0x2ecc71 : 0xffd54f, 1).fillRoundedRect(-bw / 2, 16, Math.max(12, (bw * p.pct) / 100), 12, 6);
      c.add(g);
      const label = this.add.text(0, -12, t.label, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '25px', color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 5 }).setOrigin(0.5);
      if (label.width > w - 60) label.setScale((w - 60) / label.width);
      c.add(label);
      c.add(this.add.text(w / 2 - 12, -h / 2 + 6, `${p.pct}%`, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '17px', color: '#FFF59D' }).setOrigin(1, 0));
      c.setSize(w, h).setInteractive({ useHandCursor: true });
      c.on('pointerup', () => {
        if ((this.__modals || 0) > 0 || t.id === this.tab) return;
        AudioManager.play('click');
        this.showTab(t.id);
      });
      c.tabId = t.id;
      this.tabLayer.add(c);
    });
    const o = Collections.overall();
    this.overallText.setText(`Todo lo descubierto: ${o.pct}%\n${o.got} de ${o.total} conseguidos`);
  }

  showTab(tab) {
    this.tab = tab;
    this.buildTabs();
    const birds = tab === 'birds';
    this.birdLayer.setVisible(birds);
    this.setLayerInput(this.birdLayer, birds);
    if (this.bigBird && this.bigBird.active) this.bigBird.setVisible(birds); // los cosméticos siguen su visibilidad
    this.demoObjs.forEach((o) => o.setVisible && o.setVisible(birds));
    if (this.list) this.list.destroy();
    this.list = null;
    this.otherLayer.removeAll(true);
    if (birds) {
      this.refreshBirdGrid();
      this.selectBird(this.selectedBird ? this.selectedBird.id : 'red', false);
      return this.startDemo();
    }
    this.stopDemo();
    this.buildHeader(tab);
    this.list = new ScrollList(this, { ...AREA, barColor: 0xffffff });
    const builder = {
      secrets: () => this.buildSecrets(),
      discoveries: () => buildDiscoveries(this), // 3.0
    }[tab];
    if (builder) builder();
  }

  /** Cabecera: progreso grande de la pestaña */
  buildHeader(tab) {
    const L = this.otherLayer;
    const p = Collections.tabProgress(tab);
    const word = { secrets: 'Encontrados', discoveries: 'Descubiertos' }[tab] || 'Conseguidos';
    const g = this.add.graphics();
    Theme.drawPanel(g, 30, 222, 1540, 66, { radius: 22, borderWidth: 6, shadow: 6 });
    g.fillStyle(0x000000, 0.15).fillRoundedRect(340, 244, 1200, 24, 12);
    g.fillStyle(p.pct >= 100 ? 0x2ecc71 : 0xff8a00, 1).fillRoundedRect(340, 244, Math.max(24, (1200 * p.pct) / 100), 24, 12);
    L.add(g);
    L.add(this.add.text(52, 255, `${word}: ${p.got} / ${p.total}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '28px', color: '#2B2D42' }).setOrigin(0, 0.5));
    L.add(this.add.text(940, 256, `${p.pct}%`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '22px', color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 4 }).setOrigin(0.5));
  }

  // ------------------------------------------------------------------
  // Pestaña Pájaros (vista v1 ampliada)
  // ------------------------------------------------------------------
  buildBirdGrid() {
    // 3.0: 12 pájaros (el Fénix secreto es el n.º 12) → 5 filas más bajas; la 5.ª fila es la recompensa
    const cols = 3;
    const cw = 156;
    const ch = 122;
    this.cards = BIRDS.map((b, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = 112 + col * (cw + 10);
      const y = 302 + row * (ch + 22);
      const c = this.add.container(x, y);
      const g = this.add.graphics();
      c.add(g);
      c.g = g;
      c.bird = b;
      c.cw = cw;
      c.ch = ch;
      PlaceholderFactory.ensure(this, b.texture);
      const im = fitImage(this.add.image(0, -14, b.texture), 78);
      c.add(im);
      c.img = im;
      const name = this.add.text(0, 40, b.name, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '23px', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 6 }).setOrigin(0.5);
      c.add(name);
      c.nameText = name;
      c.lock = fitImage(this.add.image(cw / 2 - 24, -ch / 2 + 24, ensureArt(this, 'icon_lock')), 32);
      c.add(c.lock);
      c.setSize(cw, ch);
      c.setInteractive({ useHandCursor: true });
      c.on('pointerdown', () => this.tweens.add({ targets: c, scale: 0.94, duration: 70 }));
      c.on('pointerout', () => this.tweens.add({ targets: c, scale: 1, duration: 100 }));
      c.on('pointerup', () => {
        this.tweens.add({ targets: c, scale: 1, duration: 100 });
        if ((this.__modals || 0) > 0) return;
        AudioManager.play('click');
        this.selectBird(b.id);
      });
      this.birdLayer.add(c);
      c.setAlpha(0);
      this.tweens.add({ targets: c, alpha: 1, duration: 300, delay: 100 + i * 45 });
      return c;
    });
  }

  refreshBirdGrid() {
    const un = this.unlockedSet();
    for (const c of this.cards) {
      c.unlocked = un.has(c.bird.id);
      c.img.clearTint().setAlpha(1);
      if (!c.unlocked) c.img.setTintFill(0x1b2a49).setAlpha(0.85);
      c.nameText.setText(c.unlocked ? c.bird.name : '???');
      c.lock.setVisible(!c.unlocked);
      this.drawCard(c, this.selectedBird && c.bird.id === this.selectedBird.id);
    }
  }

  drawCard(c, selected) {
    const g = c.g;
    g.clear();
    const w = c.cw;
    const h = c.ch;
    const fill = selected ? 0xffe9b0 : c.unlocked ? COLORS.panel : 0xb8b2c8;
    Theme.drawPanel(g, -w / 2, -h / 2, w, h, { radius: 24, fill, borderWidth: selected ? 9 : 6, border: selected ? COLORS.primary : COLORS.border, shadow: 7 });
    if (c.unlocked) g.fillStyle(c.bird.color, 0.25).fillCircle(0, -14, 40);
  }

  buildDetailPanel() {
    const p = new Panel(this, DP.x, DP.y, DP.w, DP.h);
    this.birdLayer.add(p);
    const top = DP.y - DP.h / 2 + 30;
    const st = this.add.graphics();
    st.fillStyle(0xbfe6ff, 1).fillRoundedRect(STAGE.x - 190, top, 380, DP.h - 60, 26);
    st.fillStyle(0x8fd06a, 1).fillRoundedRect(STAGE.x - 190, STAGE.y + 140, 380, DP.y + DP.h / 2 - 30 - (STAGE.y + 140), { tl: 0, tr: 0, bl: 26, br: 26 });
    st.fillStyle(0x6fb24c, 1).fillRect(STAGE.x - 190, STAGE.y + 140, 380, 10);
    this.birdLayer.add(st);
    if (this.textures.exists('fx_cloud')) {
      const cl = this.add.image(STAGE.x - 60, top + 70, 'fx_cloud').setScale(0.5).setAlpha(0.9);
      this.birdLayer.add(cl);
      this.tweens.add({ targets: cl, x: STAGE.x + 60, duration: 6000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  selectBird(id, sound = true) {
    const b = BIRDS.find((x) => x.id === id) || BIRDS[0];
    this.selectedBird = b;
    this.refreshBirdGrid();
    this.detail.forEach((o) => o.destroy());
    this.detail = [];
    this.stopDemo();
    const unlocked = this.unlockedSet().has(b.id);
    const add = (o) => {
      this.birdLayer.add(o);
      this.detail.push(o);
      return o;
    };
    const tx = DP.x - 90; // columna de texto
    const tw = DP.x + DP.w / 2 - 40 - tx;
    let y = DP.y - DP.h / 2 + 56;

    add(this.add.text(tx, y, unlocked ? b.name : '???', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '60px', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 10 }).setOrigin(0, 0.5));
    if (b.secret) add(this.add.text(tx + tw, y, 'SECRETO', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '26px', color: '#FFFFFF', backgroundColor: '#7B1FA2', padding: { x: 10, y: 4 } }).setOrigin(1, 0.5).setAngle(6));
    if (b.expansion) add(this.add.text(tx + tw, y, '¡NUEVO!', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '26px', color: '#FFFFFF', backgroundColor: '#FF5A5F', padding: { x: 10, y: 4 } }).setOrigin(1, 0.5).setAngle(6));
    y += 60;
    // habilidad
    if (this.textures.exists('icon_bolt')) add(fitImage(this.add.image(tx + 18, y, 'icon_bolt'), 38));
    add(this.add.text(tx + 46, y, `Habilidad: ${unlocked ? b.abilityName : '???'}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '30px', color: '#FF8A00' }).setOrigin(0, 0.5));
    y += 30;
    const longDesc = (b.description || '').length > 130 && b.abilityDesc;
    const desc = add(
      this.add.text(tx, y, unlocked ? (longDesc ? b.abilityDesc : b.description) : 'Este pájaro todavía no se ha unido a tu equipo.', {
        fontFamily: FONTS.body,
        fontStyle: 'bold',
        fontSize: '25px',
        color: '#2B2D42',
        wordWrap: { width: tw, useAdvancedWrap: true },
        lineSpacing: -4,
      }),
    );
    if (desc.height > 104) desc.setScale(104 / desc.height);
    y = DP.y - 62;

    // barras de estadísticas
    const stats = [
      ['Poder', b.stats.power, COLORS.bad],
      ['Velocidad', b.stats.speed, COLORS.blue],
      ['Especial', b.stats.special, COLORS.enemy],
    ];
    stats.forEach(([label, v, col], i) => {
      const yy = y + i * 48;
      add(this.add.text(tx, yy, label, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '26px', color: '#2B2D42' }).setOrigin(0, 0.5));
      const g = add(this.add.graphics());
      for (let k = 0; k < 5; k++) {
        const x = tx + 160 + k * 58;
        g.fillStyle(COLORS.border, 1).fillRoundedRect(x - 2, yy - 15, 54, 30, 12);
        g.fillStyle(0xe8dcc6, 1).fillRoundedRect(x + 2, yy - 11, 46, 22, 9);
      }
      const fill = add(this.add.graphics());
      const val = unlocked ? v : 0;
      for (let k = 0; k < val; k++) {
        this.time.delayedCall(120 + k * 70 + i * 60, () => {
          if (!fill.active) return;
          const x = tx + 160 + k * 58;
          fill.fillStyle(col, 1).fillRoundedRect(x + 2, yy - 11, 46, 22, 9);
          fill.fillStyle(0xffffff, 0.35).fillRoundedRect(x + 8, yy - 8, 34, 6, 3);
        });
      }
    });

    // cosméticos (5 ranuras)
    y = DP.y + 170;
    this.buildSlots(b, unlocked, tx, y, add);

    // vista previa grande
    const shadow = add(this.add.ellipse(STAGE.x, STAGE.y + 140, 170, 30, 0x000000, 0.22));
    PlaceholderFactory.ensure(this, b.texture);
    const big = add(fitImage(this.add.image(STAGE.x, STAGE.y + 40, b.texture), 210));
    this.bigBird = big;
    this.bigShadow = shadow;
    this.bigBase = { x: big.x, y: big.y, sx: big.scaleX, sy: big.scaleY };
    if (!unlocked) {
      big.setTintFill(0x1b2a49).setAlpha(0.9);
      if (this.textures.exists('icon_lock')) add(fitImage(this.add.image(STAGE.x + 90, STAGE.y - 70, 'icon_lock'), 80));
      const ug = add(this.add.graphics());
      ug.fillStyle(COLORS.border, 1).fillRoundedRect(STAGE.x - 180, STAGE.y + 160, 360, 120, 20);
      ug.fillStyle(COLORS.panel, 1).fillRoundedRect(STAGE.x - 176, STAGE.y + 164, 352, 112, 17);
      add(Theme.text(this, STAGE.x, STAGE.y + 220, unlockText(b), { size: 25, color: '#5D3A1A', wrap: 330 }));
      this.tweens.add({ targets: big, y: big.y - 10, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    } else {
      // cosméticos equipados (sombrero, accesorio, aspecto, aura) que siguen al sprite grande
      try {
        this.bigSkin = attachSkin(this, big, b.id, big.displayWidth / 2.36);
      } catch (e) {
        /* sin cosméticos */
      }
      add(Theme.text(this, STAGE.x, STAGE.y + 215, 'Así vuela:', { size: 26, style: 'heading', color: '#FFFFFF', stroke: '#2f6b1e', strokeThickness: 6 }));
      add(Theme.text(this, STAGE.x, STAGE.y + 250, b.abilityName, { size: 30, style: 'heading', color: '#FFE082', stroke: '#2f6b1e', strokeThickness: 6 }));
      if (this.tab === 'birds' || this.tab == null) this.startDemo();
    }
    if (sound) {
      big.setScale(0);
      this.tweens.add({ targets: big, scaleX: this.bigBase.sx, scaleY: this.bigBase.sy, duration: 380, ease: 'Back.easeOut' });
    }
    const vis = this.tab === 'birds' || this.tab == null;
    this.detail.forEach((o) => o.setVisible(vis));
    this.setLayerInput(this.birdLayer, vis);
  }

  /** Fila de 5 ranuras de cosméticos: tocar una abre el selector de lo que tienes */
  buildSlots(b, unlocked, tx, y, add) {
    add(this.add.text(tx, y - 66, 'Cosméticos', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '28px', color: '#2B2D42' }).setOrigin(0, 0.5));
    const eq = equippedFor(b.id);
    SLOTS.forEach((slot, i) => {
      const x = tx + 46 + i * 104;
      const item = eq[slot] ? getCosmetic(eq[slot]) : null;
      const r = item ? rarityOf(item) : null;
      const g = add(this.add.graphics());
      g.fillStyle(r ? r.dark : COLORS.border, 1).fillRoundedRect(x - 46, y - 46, 92, 92, 20);
      g.fillStyle(r ? r.glow : 0xefe6d6, 1).fillRoundedRect(x - 41, y - 41, 82, 82, 16);
      if (item && unlocked) {
        const th = add(makeItemThumb(this, item, 70, { birdId: b.id }));
        th.setPosition(x, y);
      } else {
        const ic = add(fitTo(this.add.image(x, y - 4, ensureArt(this, slot === 'accessory' ? 'icon_cat_acc' : (SLOT_INFO[slot] || {}).icon || 'icon_star')), 50));
        ic.setAlpha(0.35);
      }
      add(this.add.text(x, y + 58, (SLOT_INFO[slot] || {}).single || slot, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '18px', color: '#7a5a3a' }).setOrigin(0.5));
      const hit = add(this.add.zone(x, y, 92, 92).setInteractive({ useHandCursor: true }));
      hit.on('pointerup', () => {
        if ((this.__modals || 0) > 0) return;
        if (!unlocked) return Toast.show(this, `Primero consigue a ${b.name}`, { icon: 'icon_lock', color: COLORS.primary });
        AudioManager.play('click');
        this.openSlotPicker(b, slot);
      });
    });
  }

  /** Ventana para equipar en una ranura lo que el jugador tiene (o quitarlo) */
  openSlotPicker(b, slot) {
    const all = cosmeticsFor(b.id, slot);
    const owned = all.filter((c) => isOwned(c.id));
    const cur = equippedFor(b.id)[slot];
    const m = Modal.open(this, { w: 1240, h: 640, title: `${(SLOT_INFO[slot] || {}).label || 'Cosméticos'} de ${b.name}`, ribbonColor: (SLOT_INFO[slot] || {}).color || COLORS.primary });
    const P = m.panel;
    const opts = [{ id: null, name: 'Nada' }, ...owned];
    const cols = 6;
    const cw = 170;
    const show = opts.slice(0, 12);
    show.forEach((it, i) => {
      const x = (i % cols - (cols - 1) / 2) * (cw + 16);
      const y = -150 + Math.floor(i / cols) * 210;
      const sel = (it.id || null) === (cur || null);
      const c = this.add.container(x, y);
      const g = this.add.graphics();
      const r = it.id ? rarityOf(it) : RARITIES.common;
      g.fillStyle(sel ? 0xff8a00 : COLORS.border, 1).fillRoundedRect(-cw / 2 - 4, -94, cw + 8, 188, 22);
      g.fillStyle(it.id ? r.glow : 0xefe6d6, 1).fillRoundedRect(-cw / 2, -90, cw, 180, 18);
      c.add(g);
      if (it.id) {
        const th = makeItemThumb(this, it, 110, { birdId: b.id });
        th.setPosition(0, -20);
        c.add(th);
      } else c.add(this.add.text(0, -20, '—', { fontFamily: FONTS.title, fontSize: '60px', color: '#8A5A2B' }).setOrigin(0.5));
      const nt = this.add.text(0, 62, it.name, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '20px', color: '#2B2D42', align: 'center', wordWrap: { width: cw - 12 } }).setOrigin(0.5);
      if (nt.height > 50) nt.setScale(50 / nt.height);
      c.add(nt);
      c.setSize(cw, 180).setInteractive({ useHandCursor: true });
      c.on('pointerup', () => {
        CosmeticsSystem.equip(b.id, slot, it.id);
        AudioManager.play(it.id ? 'star' : 'click', { intensity: 0.5 });
        m.close(() => {
          Toast.show(this, it.id ? `${b.name} lleva ahora "${it.name}"` : `${b.name} ya no lleva ${((SLOT_INFO[slot] || {}).single || '').toLowerCase()}`, { color: COLORS.ok, icon: b.texture, size: 30 });
          this.selectBird(b.id, false);
        });
      });
      P.add(c);
    });
    if (!owned.length) P.add(Theme.text(this, 120, -150, '¡Aún no tienes ninguno! Salen en los cofres, y también los hay en la Tienda.', { size: 28, color: '#8A5A2B', wrap: 760 }));
    else if (opts.length > show.length) P.add(Theme.text(this, 0, 220, `Y ${opts.length - show.length} más en «Vestir»…`, { size: 22, color: '#8A5A2B' }));
    P.add(new Button(this, -200, 250, { text: 'Ir a la Tienda', width: 320, height: 80, color: 'gold', fontSize: 30, onClick: () => m.close(() => Cuenta.tienda()) }));
    P.add(new Button(this, 200, 250, { text: 'Cerrar', width: 260, height: 80, color: 'blue', fontSize: 30, onClick: () => m.close() }));
  }

  // ------------------------------------------------------------------
  // Demostración animada de la habilidad (bucle)
  // ------------------------------------------------------------------
  startDemo() {
    this.stopDemo();
    const b = this.selectedBird;
    if (!b || !this.bigBird || !this.unlockedSet().has(b.id)) return;
    const run = () => {
      if (!this.bigBird || !this.bigBird.active || this.tab !== 'birds') return;
      this.playDemo(b.ability);
    };
    this.demoTimer = this.time.addEvent({ delay: 2800, loop: true, callback: run });
    this.time.delayedCall(450, run);
  }

  stopDemo() {
    if (this.demoTimer) this.demoTimer.remove(false);
    this.demoTimer = null;
    this.demoObjs.forEach((o) => {
      this.tweens.killTweensOf(o);
      o.destroy();
    });
    this.demoObjs = [];
    if (this.bigBird && this.bigBird.active && this.bigBase) {
      this.tweens.killTweensOf(this.bigBird);
      this.bigBird.setPosition(this.bigBase.x, this.bigBase.y).setScale(this.bigBase.sx, this.bigBase.sy).setAngle(0).setAlpha(1).setFlipX(false);
      if (this.unlockedSet().has(this.selectedBird.id)) this.bigBird.clearTint();
    }
  }

  fx(o) {
    this.demoObjs.push(o);
    return o;
  }

  burst(x, y, tex, n, o = {}) {
    if (!this.textures.exists(tex)) return;
    const em = this.fx(
      this.add.particles(x, y, tex, {
        speed: { min: o.speedMin || 120, max: o.speedMax || 320 },
        angle: o.angle || { min: 0, max: 360 },
        lifespan: o.life || 700,
        scale: { start: o.scale || 0.9, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: o.tint,
        gravityY: o.gravity ?? 300,
        emitting: false,
      }),
    );
    em.explode(n);
    this.time.delayedCall((o.life || 700) + 200, () => {
      if (em.active) em.destroy();
    });
  }

  ring(x, y, color, size = 380, dur = 600) {
    if (!this.textures.exists('fx_ring')) return;
    const r = this.fx(this.add.image(x, y, 'fx_ring').setTint(color).setScale(0.2).setAlpha(1));
    this.tweens.add({ targets: r, scale: size / 128, alpha: 0, duration: dur, ease: 'Cubic.easeOut', onComplete: () => r.destroy() });
  }

  playDemo(ability) {
    const bird = this.bigBird;
    const base = this.bigBase;
    if (!bird || !bird.active) return;
    this.tweens.killTweensOf(bird);
    bird.setPosition(base.x, base.y).setScale(base.sx, base.sy).setAngle(0).setAlpha(1).setFlipX(false).clearTint();
    const hop = (onTop) =>
      this.tweens.add({
        targets: bird,
        y: base.y - 140,
        duration: 380,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (onTop) onTop();
        },
      });
    const land = (delay = 0) =>
      this.tweens.add({
        targets: bird,
        y: base.y,
        delay,
        duration: 360,
        ease: 'Bounce.easeOut',
        onComplete: () => this.burst(base.x, base.y + 90, 'particle_dust', 6, { speedMin: 40, speedMax: 120, gravity: 0, life: 500, scale: 0.6 }),
      });
    switch (ability) {
      case 'speed': {
        // Turbo: sale disparado con líneas de velocidad
        AudioManager.play('whoosh', { intensity: 0.5 });
        for (let i = 0; i < 6; i++) {
          const ln = this.fx(this.add.rectangle(base.x - 40, base.y - 60 + i * 26, 90, 6, 0xffffff, 0.9));
          this.tweens.add({ targets: ln, x: base.x - 220, alpha: 0, duration: 380, delay: 120 + i * 25, onComplete: () => ln.destroy() });
        }
        this.tweens.add({
          targets: bird,
          x: base.x + 260,
          angle: 10,
          duration: 380,
          delay: 120,
          ease: 'Cubic.easeIn',
          onComplete: () => {
            bird.x = base.x - 260;
            bird.setAngle(0);
            this.tweens.add({ targets: bird, x: base.x, duration: 520, ease: 'Back.easeOut' });
          },
        });
        break;
      }
      case 'split': {
        // Triple: en lo alto se divide en tres
        hop(() => {
          AudioManager.play('pop', { intensity: 0.4 });
          [-1, 0, 1].forEach((d) => {
            const mini = this.fx(fitImage(this.add.image(bird.x, bird.y, bird.texture.key), 100));
            this.tweens.add({ targets: mini, x: bird.x + d * 130, y: bird.y + 60 + Math.abs(d) * 50, angle: d * 25, alpha: 0, duration: 700, ease: 'Quad.easeOut', onComplete: () => mini.destroy() });
          });
          bird.setAlpha(0);
          this.time.delayedCall(700, () => {
            if (!bird.active) return;
            bird.setAlpha(1).setY(base.y - 140);
            land();
          });
        });
        break;
      }
      case 'explode': {
        // Explosión: se hincha, parpadea y ¡BUM!
        hop(() => {
          this.tweens.add({
            targets: bird,
            scaleX: base.sx * 1.25,
            scaleY: base.sy * 1.25,
            duration: 160,
            yoyo: true,
            repeat: 1,
            onStart: () => bird.setTint(0xff7043),
            onComplete: () => {
              bird.clearTint();
              AudioManager.play('explosion', { intensity: 0.35 });
              this.ring(bird.x, bird.y, 0xffab40, 420, 520);
              this.burst(bird.x, bird.y, 'particle_spark', 26, { tint: [0xffab40, 0xffe082, 0xff5a5f], speedMin: 200, speedMax: 420 });
              land(120);
            },
          });
        });
        break;
      }
      case 'boomerang': {
        // Bumerán: vuela hacia la derecha, da media vuelta y regresa
        AudioManager.play('whoosh', { intensity: 0.4 });
        this.tweens.add({
          targets: bird,
          x: base.x + 150,
          y: base.y - 120,
          angle: 20,
          duration: 450,
          ease: 'Sine.easeOut',
          onComplete: () => {
            bird.setFlipX(true);
            this.ring(bird.x, bird.y, 0x66bb6a, 200, 400);
            this.tweens.add({
              targets: bird,
              x: base.x - 130,
              y: base.y - 40,
              angle: -20,
              duration: 520,
              ease: 'Sine.easeInOut',
              onComplete: () => {
                bird.setFlipX(false);
                this.tweens.add({ targets: bird, x: base.x, y: base.y, angle: 0, duration: 380, ease: 'Back.easeOut' });
              },
            });
          },
        });
        break;
      }
      case 'legendary': {
        // Onda legendaria: brillo dorado y ondas de choque
        hop(() => {
          AudioManager.play('star', { intensity: 0.4 });
          this.ring(bird.x, bird.y, 0xffd54f, 460, 700);
          this.time.delayedCall(180, () => this.ring(bird.x, bird.y, 0xffffff, 340, 600));
          this.burst(bird.x, bird.y, 'particle_star', 18, { tint: [0xffd54f, 0xffffff], gravity: 60, life: 900 });
          this.tweens.add({ targets: bird, angle: 360, duration: 520, ease: 'Cubic.easeOut', onComplete: () => bird.setAngle(0) });
          land(540);
        });
        break;
      }
      // ---- EXPANSIÓN 2.0: demos de los 5 pájaros nuevos ----
      case 'freeze': {
        // Congelar: onda helada azul y copos de nieve
        hop(() => {
          AudioManager.play('ice', { intensity: 0.5 });
          bird.setTint(0xb3e5fc);
          this.ring(bird.x, bird.y, 0x81d4fa, 440, 650);
          this.burst(bird.x, bird.y, PlaceholderFactory.ensure(this, this.textures.exists('fx_snowflake') ? 'fx_snowflake' : 'particle_star'), 18, { tint: [0xe1f5fe, 0x81d4fa], gravity: 80, life: 1000, scale: 0.5 });
          this.time.delayedCall(420, () => bird.active && bird.clearTint());
          land(300);
        });
        break;
      }
      case 'electric': {
        // Rayo en cadena: rayos que saltan a tres puntos
        hop(() => {
          AudioManager.play('bolt', { intensity: 0.5 });
          const pts = [[-140, 80], [0, 150], [140, 70]];
          pts.forEach(([dx, dy], i) => {
            this.time.delayedCall(i * 110, () => {
              const g = this.fx(this.add.graphics());
              g.lineStyle(7, 0xfff176, 1);
              g.beginPath();
              g.moveTo(bird.x, bird.y);
              for (let k = 1; k <= 5; k++) g.lineTo(bird.x + (dx * k) / 5 + (k < 5 ? Phaser.Math.Between(-18, 18) : 0), bird.y + (dy * k) / 5);
              g.strokePath();
              this.burst(bird.x + dx, bird.y + dy, 'particle_spark', 10, { tint: [0xfff176, 0x80f7ff], speedMin: 80, speedMax: 220, gravity: 0, life: 400 });
              this.tweens.add({ targets: g, alpha: 0, duration: 300, onComplete: () => g.destroy() });
            });
          });
          land(380);
        });
        break;
      }
      case 'ninja': {
        // Corte veloz: acelerón en línea recta con imágenes fantasma y un tajo
        AudioManager.play('whoosh', { intensity: 0.6 });
        for (let i = 1; i <= 4; i++) {
          const ghost = this.fx(fitImage(this.add.image(base.x + i * 50, base.y - i * 10, bird.texture.key), 200).setAlpha(0.45 - i * 0.08).setTint(0x455a64));
          this.tweens.add({ targets: ghost, alpha: 0, duration: 500, delay: i * 40, onComplete: () => ghost.destroy() });
        }
        const slash = this.fx(this.add.rectangle(base.x + 120, base.y - 30, 280, 8, 0xffffff, 1).setAngle(-12));
        this.tweens.add({ targets: slash, scaleX: 0, alpha: 0, duration: 420, delay: 180, onComplete: () => slash.destroy() });
        this.tweens.add({
          targets: bird,
          x: base.x + 240,
          y: base.y - 40,
          duration: 260,
          ease: 'Cubic.easeIn',
          onComplete: () => {
            bird.x = base.x - 240;
            this.tweens.add({ targets: bird, x: base.x, y: base.y, duration: 520, ease: 'Back.easeOut' });
          },
        });
        break;
      }
      case 'gravity': {
        // Agujero de gravedad: remolino morado que atrae partículas
        hop(() => {
          AudioManager.play('ability', { intensity: 0.5 });
          const v = this.fx(this.add.graphics({ x: bird.x, y: bird.y }));
          for (let i = 0; i < 4; i++) {
            v.lineStyle(6 - i, 0xb388ff, 0.9 - i * 0.18);
            v.beginPath();
            v.arc(0, 0, 30 + i * 26, i, i + 4.2);
            v.strokePath();
          }
          this.tweens.add({ targets: v, angle: -720, scale: 0.2, alpha: 0, duration: 900, onComplete: () => v.destroy() });
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2;
            const p = this.fx(this.add.circle(bird.x + Math.cos(a) * 170, bird.y + Math.sin(a) * 170, 8, 0xd1c4e9));
            this.tweens.add({ targets: p, x: bird.x, y: bird.y, alpha: 0, duration: 700, ease: 'Quad.easeIn', onComplete: () => p.destroy() });
          }
          land(700);
        });
        break;
      }
      case 'meteor': {
        // Lluvia de fuego: sube muy alto y cae en llamas con un gran impacto
        this.tweens.add({
          targets: bird,
          y: base.y - 260,
          duration: 420,
          ease: 'Quad.easeOut',
          onComplete: () => {
            bird.setTint(0xff8a50);
            this.tweens.add({
              targets: bird,
              y: base.y,
              duration: 260,
              ease: 'Quad.easeIn',
              onUpdate: () => {
                if (Math.random() < 0.6) this.burst(bird.x, bird.y - 30, 'particle_spark', 2, { tint: [0xffab40, 0xff5a5f], speedMin: 20, speedMax: 80, gravity: -100, life: 400 });
              },
              onComplete: () => {
                bird.clearTint();
                AudioManager.play('explosion', { intensity: 0.4 });
                this.ring(base.x, base.y + 80, 0xff7043, 480, 600);
                this.burst(base.x, base.y + 80, 'particle_spark', 24, { tint: [0xffab40, 0xffe082, 0xff5a5f], speedMin: 180, speedMax: 420, angle: { min: 200, max: 340 } });
              },
            });
          },
        });
        break;
      }
      case 'phoenix': {
        // Renacer (3.0): cae, arde hasta quedar en cenizas y renace disparado hacia arriba con todos los colores
        const cols = [0xff5252, 0xffab40, 0xffee58, 0x69f0ae, 0x40c4ff, 0xb388ff];
        hop(() => {
          this.tweens.add({
            targets: bird,
            y: base.y,
            duration: 300,
            ease: 'Quad.easeIn',
            onComplete: () => {
              AudioManager.play('pk_rebirth', { intensity: 0.5 });
              bird.setTint(0xff7043);
              this.burst(base.x, base.y + 40, 'particle_dust', 10, { speedMin: 40, speedMax: 140, gravity: 0, life: 600, scale: 0.7, tint: 0x9e9e9e });
              this.tweens.add({ targets: bird, scaleX: base.sx * 0.25, scaleY: base.sy * 0.25, alpha: 0.5, duration: 260 });
              this.time.delayedCall(420, () => {
                if (!bird.active) return;
                bird.clearTint().setAlpha(1);
                cols.forEach((c, i) => this.time.delayedCall(i * 45, () => this.ring(base.x, base.y, c, 260 + i * 50, 520)));
                this.burst(base.x, base.y, 'particle_star', 16, { gravity: 120, life: 800, scale: 0.8 });
                this.tweens.add({ targets: bird, scaleX: base.sx, scaleY: base.sy, duration: 220, ease: 'Back.easeOut' });
                this.tweens.add({ targets: bird, y: base.y - 170, x: base.x + 60, angle: -18, duration: 420, ease: 'Quad.easeOut', onComplete: () => this.tweens.add({ targets: bird, x: base.x, y: base.y, angle: 0, duration: 420, ease: 'Bounce.easeOut' }) });
              });
            },
          });
        });
        break;
      }
      default: {
        // Equilibrado: salto con estiramiento y aplastamiento
        this.tweens.add({ targets: bird, scaleY: base.sy * 0.8, scaleX: base.sx * 1.15, duration: 140, yoyo: true });
        this.time.delayedCall(150, () =>
          hop(() => {
            this.burst(bird.x, bird.y - 40, 'particle_star', 8, { gravity: 200, life: 700, scale: 0.7 });
            land();
          }),
        );
      }
    }
  }

  // ------------------------------------------------------------------
  // Rejillas genéricas de las demás pestañas
  // ------------------------------------------------------------------
  /** Coloca tarjetas en columnas dentro de la lista. make(entry, x, y, w, h) → card */
  grid(entries, cols, h, make, { gapX = 18, gapY = 20, top = 16 } = {}) {
    const w = (AREA.w - (cols - 1) * gapX) / cols;
    entries.forEach((e, i) => {
      const x = (i % cols) * (w + gapX) + w / 2;
      const y = top + Math.floor(i / cols) * (h + gapY) + h / 2;
      const card = make(e, x, y, w - 6, h);
      if (card) {
        this.list.content.add(card);
        card.setAlpha(0);
        this.tweens.add({ targets: card, alpha: 1, duration: 240, delay: Math.min(i, 14) * 30 });
      }
    });
    const end = top + Math.ceil(entries.length / cols) * (h + gapY);
    this.list.setContentHeight(end);
    return end;
  }

  imageThumb(key, size) {
    const c = this.add.container(0, 0);
    PlaceholderFactory.ensure(this, key);
    c.add(fitTo(this.add.image(0, 0, key), size));
    return c;
  }

  /** Ventana de detalle de una entrada del álbum */
  openEntry({ title, image, thumb, text, lines = [], color = COLORS.primary, silhouette = false, buttons = [] }) {
    const m = Modal.open(this, { w: 1000, h: 560, title, ribbonColor: color });
    const P = m.panel;
    const g = this.add.graphics();
    g.fillStyle(0xffffff, 0.8).fillCircle(-290, -10, 170);
    g.lineStyle(6, COLORS.border, 0.6).strokeCircle(-290, -10, 170);
    P.add(g);
    const vis = thumb || this.imageThumb(image, 280);
    vis.setPosition(-290, -10);
    if (silhouette) {
      const walk = (o) => {
        if (o.setTintFill) o.setTintFill(0x14102a);
        if (o.list) o.list.forEach(walk);
      };
      walk(vis);
    }
    P.add(vis);
    this.tweens.add({ targets: vis, y: -22, duration: 1000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    P.add(this.add.text(-80, -170, text || '', { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '28px', color: '#2B2D42', wordWrap: { width: 520, useAdvancedWrap: true } }).setOrigin(0, 0));
    // una línea puede ser texto o {text, icon, count}: el texto seguido de `count` iconos (corazones…)
    lines.forEach((l, i) => {
      const o = typeof l === 'object' && l ? l : { text: l };
      const t = this.add.text(-80, 30 + i * 40, o.text || '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '25px', color: '#C25E00', wordWrap: { width: 520 } }).setOrigin(0, 0.5);
      P.add(t);
      if (o.icon && o.count > 0) {
        const key = PlaceholderFactory.ensure(this, o.icon);
        for (let k = 0; k < o.count; k++) {
          const im = this.add.image(-80 + t.width + 24 + k * 34, 30 + i * 40, key);
          im.setScale(30 / Math.max(im.width, im.height));
          P.add(im);
        }
      }
    });
    const btns = [...buttons, { text: 'Cerrar', color: 'blue' }];
    btns.forEach((b, i) => {
      const x = (i - (btns.length - 1) / 2) * 330;
      P.add(new Button(this, x, 200, { text: b.text, width: 300, height: 80, color: b.color || 'ok', fontSize: 28, onClick: () => m.close(b.onClick) }));
    });
    return m;
  }

  // ---- Secretos -----------------------------------------------------
  buildSecrets() {
    const list = Collections.secretEntries();
    this.grid(list, 6, 250, (e, x, y, w, h) => {
      const s = e.secret;
      const th = this.imageThumb(s.texture, 130);
      return new ItemCard(this, x, y, { w, h, rarity: RARITIES.epic, thumb: th, name: s.name, list: this.list, state: e.got ? 'owned' : 'silhouette', okText: 'ENCONTRADO', lockText: s.hint, onTap: () => this.openSecret(e) });
    });
  }

  openSecret(e) {
    const s = e.secret;
    const d = e.when ? new Date(e.when) : null;
    this.openEntry({
      title: e.got ? s.name : '???',
      image: s.texture,
      silhouette: !e.got,
      color: 0x00897b,
      text: e.got ? s.description : 'Un objeto secreto escondido en algún nivel. ¡Lanza tus pájaros por todas partes!',
      lines: e.got ? [`Encontrado en el nivel ${s.levelId}`, d ? `El ${d.toLocaleDateString('es-ES')}` : ''] : [`Pista: ${s.hint}`],
    });
  }
}
