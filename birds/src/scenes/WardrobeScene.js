// VESTIDOR ('Wardrobe') — dueño: agente `cosmetics` (docs/V4_SPEC.md §2 y §10; petición §3 y §6).
// init: {birdId?, back?, backData?, slot?, item?, probar?}.
//   [web] `item` abre ese adorno y `probar` (lista) lo enseña puesto. Los adornos son los de la cuenta (casa/cuenta.js).
//   · Izquierda: elegir PÁJARO (flechas), vista previa grande y animada con todo lo puesto, «Probar lanzamiento»
//     (el pájaro vuela de verdad en el escenario con su estela y choca contra un gremlin de prueba con su impacto),
//     favorito y MIS CONJUNTOS (hasta 6 configuraciones con nombre: guardar, ponerse, renombrar, borrar).
//   · Derecha: pestañas de las 9 ranuras (aspecto, sombrero, gafas, cara, cuello, espalda, estela, impacto, aura),
//     filtros por RAREZA y por ESTADO (todos / los míos / por conseguir), rejilla paginada y ficha del objeto elegido.
//     Lo que se posee se pone o se quita al tocarlo. Lo bloqueado se PRUEBA en la vista previa (sin equiparlo) y la
//     ficha dice cómo se consigue (precio en la Tienda de la web o su reto). Si un casco o un aspecto tapa una pieza, se avisa.
// QA: scene.qa() → estado; scene.setTab(slot), scene.pick(id | null), scene.testLaunch(), scene.setFilter({rarity, status}).
import { COLORS } from '../config/constants.js';
import SaveManager from '../core/SaveManager.js';
import AudioManager from '../core/AudioManager.js';
import EventBus from '../core/EventBus.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import Profile from '../progression/Profile.js';
import Cuenta from '../../casa/cuenta.js';
import { BIRDS, getBird } from '../data/birds.js';
import { SLOTS, SLOT_INFO, RARITIES, cosmeticsFor, equippedFor, equip, isOwned, getCosmetic, rarityOf, howToGet } from '../data/cosmetics.js';
import TopBar from '../ui/TopBar.js';
import Button from '../ui/Button.js';
import Theme from '../ui/Theme.js';
import Toast from '../ui/Toast.js';
import Modal from '../ui/Modal.js';
import Transitions from '../ui/Transitions.js';
import { makeCosmeticPreview, renderCosmetics } from '../ui/CosmeticRenderer.js';
import { createTrail, playImpact, playLaunchBurst } from '../ui/cosmetics/effects.js';
import { visibleEquipped } from '../ui/cosmetics/compat.js';
import { cosmeticThumb } from '../ui/cosmetics/thumbs.js';
import { lazyBg, sceneBg, card } from '../ui/V4Kit.js';

// orden de las pestañas: primero el aspecto, luego las piezas de arriba abajo y al final los efectos
const TABS = ['skin', 'hat', 'glasses', 'face', 'neck', 'back', 'trail', 'impact', 'aura'];
const TAB_LABEL = { skin: 'Aspecto', hat: 'Sombrero', glasses: 'Gafas', face: 'Cara', neck: 'Cuello', back: 'Espalda', trail: 'Estela', impact: 'Impacto', aura: 'Aura' };
const RARITY_FILTERS = ['all', 'common', 'rare', 'epic', 'legendary'];
const STATUS_FILTERS = ['all', 'owned', 'locked'];
const STATUS_LABEL = { all: 'Todos', owned: 'Los míos', locked: 'Por conseguir' };
const COLS = 6;
const ROWS = 3;
const PER_PAGE = COLS * ROWS;

// escenario de la vista previa (coordenadas de pantalla)
const STAGE = { x: 60, y: 228, w: 480, h: 312, ground: 500 };
const PREVIEW = { x: 235, y: 404, size: 196 };
const TARGET = { x: 470, y: 452 };

export default class WardrobeScene extends Phaser.Scene {
  constructor() {
    super('Wardrobe');
  }

  init(data = {}) {
    const unlocked = SaveManager.get().birds.unlocked || ['red'];
    const pide = getCosmetic(data.item);
    const fav = BIRDS.find((b) => unlocked.includes(b.id) && Profile.isFavorite(b.id));
    this.birdId = [data.birdId, pide && pide.birdId, fav && fav.id, unlocked[0]].find((id) => unlocked.includes(id)) || 'red';
    this.back = data.back || 'Menu';
    this.backData = data.backData || {};
    this.slot = pide ? pide.slot : TABS.includes(data.slot) ? data.slot : 'skin';
    this.page = 0;
    this.rarity = 'all';
    this.status = 'all';
    this.selected = pide ? pide.id : undefined; // id elegido en la ficha (undefined = lo equipado en la pestaña)
    this.tryOn = {}; // {ranura: id} de cosas BLOQUEADAS que se están probando (no se guardan)
    for (const id of [pide && !isOwned(pide.id) && pide.id, ...(data.probar || [])]) {
      const c = id && getCosmetic(id);
      if (c && (!c.birdId || c.birdId === this.birdId)) this.tryOn[c.slot] = id;
    }
    this.launch = null;
  }

  preload() {
    lazyBg(this, 'bg_shop');
  }

  create() {
    sceneBg(this, 'bg_shop', { dim: 0.45 });
    this.topBar = new TopBar(this, { title: 'Vestir', back: this.back, backData: this.backData, ribbonColor: 0x9c6ade, coins: SaveManager.get().player.coins });
    this.left = this.add.container(0, 0);
    this.right = this.add.container(0, 0);
    this.drawLeft();
    this.drawRight();
    const alCambiar = () => {
      if (!this.sys.isActive()) return;
      this.topBar.coins.setValue(Cuenta.monedas);
      this.refreshPreview();
      this.drawRight();
    };
    EventBus.on('cuenta', alCambiar);
    this.events.once('shutdown', () => {
      EventBus.off('cuenta', alCambiar);
      this.cancelLaunch();
    });
    Transitions.enter(this);
    AudioManager.playMusic('menu');
  }

  // ---------------------------------------------------------------------------
  // Datos
  // ---------------------------------------------------------------------------
  birds() {
    const unlocked = SaveManager.get().birds.unlocked || ['red'];
    return BIRDS.filter((b) => unlocked.includes(b.id)).map((b) => b.id);
  }

  /** Lo que se dibuja en la vista previa: lo equipado + lo que se está probando */
  previewEq() {
    const eq = equippedFor(this.birdId);
    const out = {};
    for (const s of SLOTS) out[s] = this.tryOn[s] || eq[s] || null;
    return out;
  }

  /** Todos los cosméticos de la pestaña que este pájaro puede llevar (los míos primero, luego por rareza) */
  all(slot = this.slot) {
    return cosmeticsFor(this.birdId, slot)
      .map((c, i) => ({ c, i, own: isOwned(c.id) }))
      .sort((a, b) => Number(b.own) - Number(a.own) || rarityOf(a.c).order - rarityOf(b.c).order || a.i - b.i)
      .map((x) => x.c);
  }

  /** Lista filtrada por rareza y estado */
  items() {
    return this.all().filter((c) => (this.rarity === 'all' || (c.rarity || 'common') === this.rarity) && (this.status === 'all' || (this.status === 'owned') === isOwned(c.id)));
  }

  /** Celdas de la rejilla: «Nada» (quitar) + los objetos */
  cells() {
    return [null, ...this.items()];
  }

  pages() {
    return Math.max(1, Math.ceil(this.cells().length / PER_PAGE));
  }

  // ---------------------------------------------------------------------------
  // IZQUIERDA: pájaro, vista previa, conjuntos
  // ---------------------------------------------------------------------------
  drawLeft() {
    this.cancelLaunch();
    const L = this.left;
    L.removeAll(true);
    const add = (o) => (L.add(o), o);
    const b = getBird(this.birdId);
    const list = this.birds();
    add(card(this, 300, 507, 520, 745));
    add(Theme.text(this, 300, 170, b.name, { size: 36, style: 'heading', color: '#2B2D42' }));
    add(Theme.text(this, 300, 203, `${b.abilityName || ''}  ·  pájaro ${list.indexOf(this.birdId) + 1} de ${list.length}`, { size: 18, color: '#8A5A2B' }));
    if (list.length > 1) {
      add(new Button(this, 96, 180, { width: 80, height: 62, color: 'blue', drawIcon: 'back', onClick: () => this.stepBird(-1) }));
      add(new Button(this, 504, 180, { width: 80, height: 62, color: 'blue', drawIcon: 'next', onClick: () => this.stepBird(1) }));
    }
    // escenario
    const g = add(this.add.graphics());
    g.fillStyle(COLORS.border, 1).fillRoundedRect(STAGE.x - 4, STAGE.y - 4, STAGE.w + 8, STAGE.h + 8, 22);
    g.fillGradientStyle(0x7fc8ff, 0x7fc8ff, 0xe6f6ff, 0xe6f6ff, 1).fillRect(STAGE.x, STAGE.y + 16, STAGE.w, STAGE.ground - STAGE.y - 16);
    g.fillStyle(0x7fc8ff, 1).fillRoundedRect(STAGE.x, STAGE.y, STAGE.w, 40, { tl: 18, tr: 18, bl: 0, br: 0 });
    g.fillStyle(0x6fbf4a, 1).fillRoundedRect(STAGE.x, STAGE.ground, STAGE.w, STAGE.y + STAGE.h - STAGE.ground, { tl: 0, tr: 0, bl: 18, br: 18 });
    g.fillStyle(0x4f9e33, 1).fillRect(STAGE.x, STAGE.ground, STAGE.w, 6);
    g.fillStyle(0x000000, 0.14).fillEllipse(PREVIEW.x, STAGE.ground + 6, 170, 22);
    PlaceholderFactory.ensure(this, 'enemy_basic');
    this.target = add(this.add.image(TARGET.x, TARGET.y, 'enemy_basic'));
    const ts = this.target.texture.getSourceImage();
    this.target.setScale(92 / Math.max(ts.width, ts.height));
    this.targetBase = { x: TARGET.x, y: TARGET.y, s: this.target.scaleX };
    this.preview = add(makeCosmeticPreview(this, PREVIEW.x, PREVIEW.y, this.birdId, this.previewEq(), PREVIEW.size));
    this.notice = add(Theme.text(this, 300, 563, '', { size: 16, color: '#B23A2B', wrap: 470 }));
    this.updateNotice();
    add(new Button(this, 212, 610, { text: 'Probar lanzamiento', width: 300, height: 58, fontSize: 23, color: 'primary', onClick: () => this.testLaunch() }));
    const fav = Profile.isFavorite(this.birdId);
    add(new Button(this, 460, 610, { text: 'Favorito', icon: fav ? 'icon_star' : 'icon_star_empty', iconSize: 30, width: 176, height: 58, fontSize: 20, color: fav ? 'gold' : 'grey', onClick: () => this.toggleFavorite() }));
    // conjuntos guardados
    const sets = Profile.loadouts();
    add(Theme.text(this, 72, 664, 'Mis conjuntos', { size: 24, style: 'heading', color: '#5D3A1A', align: 'left' }).setOrigin(0, 0.5));
    add(Theme.text(this, 528, 664, `${sets.length} de ${Profile.MAX_LOADOUTS}`, { size: 19, color: '#8A5A2B', align: 'right' }).setOrigin(1, 0.5));
    for (let i = 0; i < Profile.MAX_LOADOUTS; i++) {
      const x = 132 + (i % 3) * 168;
      const y = 714 + Math.floor(i / 3) * 62;
      const l = sets[i];
      if (l) add(new Button(this, x, y, { text: l.name.slice(0, 14), width: 160, height: 54, fontSize: l.name.length > 12 ? 14 : l.name.length > 9 ? 16 : 19, // nombre entero con letra menor (antes se cortaba a 12)
          color: 'purple', onClick: () => this.openSet(i) }));
      else if (i === sets.length) add(new Button(this, x, y, { text: '+ Guardar', width: 160, height: 54, fontSize: 19, color: 'ok', onClick: () => this.askSaveSet() }));
      else {
        const e = add(this.add.graphics());
        e.lineStyle(3, 0xc9b48f, 1).strokeRoundedRect(x - 78, y - 25, 156, 54, 14);
        add(Theme.text(this, x, y + 3, 'Vacío', { size: 17, color: '#B9A47E' }));
      }
    }
    add(new Button(this, 426, 842, { text: 'Ponérselo a todos', width: 236, height: 54, fontSize: 20, color: 'blue', onClick: () => this.dressAll() }));
    add(new Button(this, 174, 842, { text: 'Quitar todo', width: 236, height: 54, fontSize: 20, color: 'grey', onClick: () => this.clearAll() }));
  }

  /** Aviso bajo el escenario: qué se está probando y qué queda tapado */
  updateNotice() {
    if (!this.notice || !this.notice.scene) return;
    const eq = this.previewEq();
    const { hidden } = visibleEquipped(eq);
    const lines = [];
    const trying = Object.values(this.tryOn).filter(Boolean).map((id) => getCosmetic(id)).filter(Boolean);
    if (trying.length) lines.push(`Probando: ${trying.map((c) => c.name).join(', ')}. ${trying.every((c) => isOwned(c.id)) ? 'Tócalo para ponértelo.' : 'Todavía no es tuyo.'}`);
    const hid = Object.values(hidden);
    if (hid.length) lines.push(`No se ve: ${hid.map((h) => (getCosmetic(h.id) || {}).name).join(', ')}. ${hid[0].reason}`);
    this.notice.setText(lines.join('\n'));
    this.notice.setColor(hid.length ? '#B23A2B' : '#6B3FB0');
  }

  refreshPreview() {
    this.cancelLaunch();
    if (this.preview && this.preview.scene) this.preview.setEquipped(this.previewEq());
    this.updateNotice();
  }

  // ---------------------------------------------------------------------------
  // DERECHA: pestañas, filtros, rejilla y ficha
  // ---------------------------------------------------------------------------
  drawRight() {
    const R = this.right;
    R.removeAll(true);
    const add = (o) => (R.add(o), o);
    const eq = equippedFor(this.birdId);
    add(card(this, 1075, 507, 990, 745));
    // pestañas
    TABS.forEach((slot, i) => {
      const x = 643 + i * 108;
      const on = slot === this.slot;
      add(new Button(this, x, 178, { text: TAB_LABEL[slot], width: 104, height: on ? 64 : 58, fontSize: 18, // auditoría 4.0: pestañas más altas (≥ 36 px en tablet 1024)
        color: on ? 'primary' : 'blue', onClick: () => this.setTab(slot) }));
      if (eq[slot] || this.tryOn[slot]) {
        const d = add(this.add.graphics());
        d.fillStyle(0xffffff, 1).fillCircle(x + 44, 150, 9);
        d.fillStyle(this.tryOn[slot] ? 0x9c6ade : 0x2ecc71, 1).fillCircle(x + 44, 150, 6.5);
      }
    });
    // filtros
    const all = this.all();
    const rl = this.rarity === 'all' ? 'Todas' : RARITIES[this.rarity].label;
    add(new Button(this, 712, 250, { text: `Rareza: ${rl}`, width: 236, height: 56, fontSize: 19, color: this.rarity === 'all' ? 'grey' : [RARITIES[this.rarity].color, RARITIES[this.rarity].dark], onClick: () => this.cycleFilter('rarity') }));
    add(new Button(this, 962, 250, { text: `Ver: ${STATUS_LABEL[this.status]}`, width: 236, height: 56, fontSize: 19, color: this.status === 'all' ? 'grey' : 'teal', onClick: () => this.cycleFilter('status') }));
    add(Theme.text(this, 1100, 248, `Tienes ${all.filter((c) => isOwned(c.id)).length} de ${all.length}`, { size: 20, color: '#5D3A1A', align: 'left' }).setOrigin(0, 0.5));
    const pages = this.pages();
    this.page = Math.min(this.page, pages - 1);
    if (pages > 1) {
      add(new Button(this, 1396, 250, { width: 64, height: 56, color: 'blue', drawIcon: 'back', onClick: () => this.setPage(this.page - 1) }));
      add(Theme.text(this, 1460, 248, `${this.page + 1} / ${pages}`, { size: 21, style: 'heading', color: '#5D3A1A' }));
      add(new Button(this, 1524, 250, { width: 64, height: 56, color: 'blue', drawIcon: 'next', onClick: () => this.setPage(this.page + 1) }));
    }
    // rejilla
    const cells = this.cells().slice(this.page * PER_PAGE, (this.page + 1) * PER_PAGE);
    const cur = this.tryOn[this.slot] || eq[this.slot] || null;
    cells.forEach((item, i) => add(this.makeCell(item, 680 + (i % COLS) * 158, 356 + Math.floor(i / COLS) * 146, { equipped: item ? eq[this.slot] === item.id : !cur, trying: !!item && this.tryOn[this.slot] === item.id })));
    if (cells.length <= 1 && !this.items().length) add(Theme.text(this, 1075, 500, 'No hay nada con esos filtros.\nPrueba con otra rareza u otro estado.', { size: 24, color: '#8A5A2B' }));
    this.drawInfo(add, eq);
  }

  makeCell(item, x, y, { equipped, trying }) {
    const W = 148;
    const H = 140;
    const c = this.add.container(x, y);
    const own = !item || isOwned(item.id);
    const rar = item ? rarityOf(item) : null;
    const sel = item ? this.infoId() === item.id : this.infoId() === null;
    const g = this.add.graphics();
    if (sel) g.fillStyle(0xffd54f, 1).fillRoundedRect(-W / 2 - 5, -H / 2 - 5, W + 10, H + 10, 20);
    g.fillStyle(rar ? rar.dark : 0x8a7355, 1).fillRoundedRect(-W / 2, -H / 2, W, H, 16);
    g.fillStyle(own ? 0xfffaf0 : 0xe9e2d6, 1).fillRoundedRect(-W / 2 + 4, -H / 2 + 4, W - 8, H - 8, 13);
    if (rar) g.fillStyle(rar.color, own ? 0.9 : 0.55).fillRoundedRect(-W / 2 + 4, H / 2 - 40, W - 8, 36, { tl: 0, tr: 0, bl: 13, br: 13 });
    c.add(g);
    if (item) {
      const th = cosmeticThumb(this, item, 84, { birdId: this.birdId });
      th.y = -20;
      if (!own) th.setAlpha(0.72);
      c.add(th);
      const name = this.add.text(0, H / 2 - 22, item.name, { fontFamily: Theme.FONTS.body, fontStyle: 'bold', fontSize: '15px', color: '#FFFFFF', align: 'center', wordWrap: { width: W - 12, useAdvancedWrap: true }, lineSpacing: -4 }).setOrigin(0.5);
      if (name.height > 36) name.setFontSize(13);
      c.add(name);
      if (!own) {
        PlaceholderFactory.ensure(this, 'icon_lock');
        const lock = this.add.image(W / 2 - 22, -H / 2 + 22, 'icon_lock');
        const ls = lock.texture.getSourceImage();
        lock.setScale(32 / Math.max(ls.width, ls.height));
        c.add(lock);
      }
    } else {
      // «Nada»: quitar lo que haya en esta ranura
      const n = this.add.graphics();
      n.lineStyle(7, 0xb9a47e, 1).strokeCircle(0, -18, 32);
      n.lineBetween(-22, 4, 22, -40);
      c.add(n);
      c.add(this.add.text(0, H / 2 - 22, 'Nada', { fontFamily: Theme.FONTS.body, fontStyle: 'bold', fontSize: '17px', color: '#5D3A1A' }).setOrigin(0.5));
    }
    if (equipped || trying) {
      const b = this.add.graphics();
      b.fillStyle(0xffffff, 1).fillCircle(-W / 2 + 22, -H / 2 + 22, 17);
      b.fillStyle(trying ? 0x9c6ade : 0x2ecc71, 1).fillCircle(-W / 2 + 22, -H / 2 + 22, 14);
      b.lineStyle(4, 0xffffff, 1);
      if (trying) b.strokeCircle(-W / 2 + 22, -H / 2 + 22, 6);
      else {
        b.lineBetween(-W / 2 + 15, -H / 2 + 22, -W / 2 + 20, -H / 2 + 28);
        b.lineBetween(-W / 2 + 20, -H / 2 + 28, -W / 2 + 30, -H / 2 + 16);
      }
      c.add(b);
    }
    c.setSize(W, H);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerover', () => c.setScale(1.04));
    c.on('pointerout', () => c.setScale(1));
    c.on('pointerdown', () => c.setScale(0.96));
    c.on('pointerup', () => {
      c.setScale(1);
      this.pick(item ? item.id : null);
    });
    c.itemId = item ? item.id : null;
    return c;
  }

  /** Id del objeto que enseña la ficha: el elegido, lo que se prueba o lo equipado en esta pestaña (null = «Nada») */
  infoId() {
    if (this.selected !== undefined) return this.selected;
    return this.tryOn[this.slot] || equippedFor(this.birdId)[this.slot] || null;
  }

  drawInfo(add, eq) {
    const g = add(this.add.graphics());
    g.fillStyle(0xf3e3c3, 1).fillRoundedRect(596, 736, 958, 132, 18);
    const id = this.infoId();
    const item = id ? getCosmetic(id) : null;
    if (!item) {
      add(Theme.text(this, 1075, 786, `${SLOT_INFO[this.slot].single}: nada puesto`, { size: 26, style: 'heading', color: '#5D3A1A' }));
      add(Theme.text(this, 1075, 826, 'Toca un objeto para ponértelo. Los que tienen candado se pueden probar.', { size: 19, color: '#8A5A2B' }));
      return;
    }
    const rar = rarityOf(item);
    const own = isOwned(item.id);
    const deOtro = item.birdId && item.birdId !== this.birdId ? getBird(item.birdId).name : null; // [web] un aspecto de un pájaro que aún no tiene
    const on = eq[this.slot] === item.id;
    const th = add(cosmeticThumb(this, item, 104, { birdId: this.birdId }));
    th.setPosition(660, 802);
    add(Theme.text(this, 728, 762, item.name, { size: 27, style: 'heading', color: '#2B2D42', align: 'left' }).setOrigin(0, 0.5));
    const tag = add(this.add.graphics());
    const rt = add(Theme.text(this, 0, 0, rar.label, { size: 17, style: 'heading', color: '#FFFFFF' }));
    const nameW = Math.min(520, R_width(this, item.name, 27));
    const tx = 728 + nameW + 22 + rt.width / 2;
    rt.setPosition(tx, 762);
    tag.fillStyle(rar.color, 1).fillRoundedRect(tx - rt.width / 2 - 10, 748, rt.width + 20, 28, 12);
    add(Theme.text(this, 728, 801, item.description || '', { size: 19, color: '#5D3A1A', align: 'left', wrap: 600 }).setOrigin(0, 0.5));
    // cómo se consigue / estado / piezas tapadas
    const how = howToGet(item);
    const hiddenNow = visibleEquipped(this.previewEq()).hidden[this.slot];
    let line = '';
    let col = '#2E7D32';
    if (!own) {
      line = `Cómo conseguirlo: ${how.text}`;
      col = '#6B3FB0';
    } else if (on && hiddenNow && hiddenNow.id === item.id) {
      line = `Lo llevas puesto, pero no se ve: ${hiddenNow.reason}`;
      col = '#B23A2B';
    } else if (deOtro) line = `Es un aspecto de ${deOtro}. Cuando tengas ese pájaro, se lo podrás poner.`;
    else if (on) line = 'Lo llevas puesto.';
    else line = 'Es tuyo. Tócalo para ponértelo.';
    add(Theme.text(this, 728, 843, line, { size: 19, style: 'heading', color: col, align: 'left', wrap: 610 }).setOrigin(0, 0.5));
    // botón de acción
    if (own && deOtro) return;
    if (own) add(new Button(this, 1440, 802, { text: on ? 'Quitar' : 'Poner', width: 190, height: 70, fontSize: 26, color: on ? 'grey' : 'ok', onClick: () => this.pick(item.id) }));
    else if (how.kind === 'shop') {
      add(new Button(this, 1440, 788, { text: 'Ir a la Tienda', width: 200, height: 62, fontSize: 21, color: 'gold', onClick: () => Cuenta.tienda({ articulo: item.id }) }));
      add(Theme.text(this, 1440, 842, how.coins ? `${how.coins} monedas` : '', { size: 20, style: 'heading', color: '#8A5A2B' }));
    } else {
      PlaceholderFactory.ensure(this, 'icon_lock');
      const lock = add(this.add.image(1440, 790, 'icon_lock'));
      const ls = lock.texture.getSourceImage();
      lock.setScale(56 / Math.max(ls.width, ls.height));
      add(Theme.text(this, 1440, 842, 'Se gana jugando', { size: 18, style: 'heading', color: '#8A5A2B' }));
    }
  }

  // ---------------------------------------------------------------------------
  // Acciones
  // ---------------------------------------------------------------------------
  setTab(slot) {
    if (!TABS.includes(slot)) return false;
    this.slot = slot;
    this.page = 0;
    this.selected = undefined;
    this.drawRight();
    return true;
  }

  setPage(p) {
    const n = this.pages();
    this.page = ((p % n) + n) % n;
    this.drawRight();
    return this.page;
  }

  cycleFilter(kind) {
    if (kind === 'rarity') this.rarity = RARITY_FILTERS[(RARITY_FILTERS.indexOf(this.rarity) + 1) % RARITY_FILTERS.length];
    else this.status = STATUS_FILTERS[(STATUS_FILTERS.indexOf(this.status) + 1) % STATUS_FILTERS.length];
    this.page = 0;
    this.drawRight();
  }

  setFilter({ rarity, status } = {}) {
    if (RARITY_FILTERS.includes(rarity)) this.rarity = rarity;
    if (STATUS_FILTERS.includes(status)) this.status = status;
    this.page = 0;
    this.drawRight();
    return this.items().map((c) => c.id);
  }

  stepBird(dir) {
    const list = this.birds();
    this.birdId = list[(list.indexOf(this.birdId) + dir + list.length) % list.length];
    this.tryOn = {};
    this.selected = undefined;
    this.page = 0;
    this.drawLeft();
    this.drawRight();
    return this.birdId;
  }

  setBird(id) {
    if (!this.birds().includes(id)) return false;
    this.birdId = id;
    this.tryOn = {};
    this.selected = undefined;
    this.page = 0;
    this.drawLeft();
    this.drawRight();
    return true;
  }

  /**
   * Toca un objeto de la pestaña actual (null = «Nada»).
   * Mío → se pone (o se quita si ya estaba puesto). Bloqueado → se prueba en la vista previa (o se deja de probar).
   * → 'equipped' | 'removed' | 'trying' | 'untried' | false
   */
  pick(id) {
    const slot = this.slot;
    const item = id ? getCosmetic(id) : null;
    if (id && (!item || item.slot !== slot || (item.birdId && item.birdId !== this.birdId))) return false;
    let res;
    if (!item) {
      delete this.tryOn[slot];
      equip(this.birdId, slot, null);
      this.selected = null;
      res = 'removed';
      AudioManager.play('cos4_unequip');
    } else if (isOwned(id)) {
      delete this.tryOn[slot];
      const cur = equippedFor(this.birdId)[slot];
      if (cur === id) {
        equip(this.birdId, slot, null);
        res = 'removed';
        AudioManager.play('cos4_unequip');
      } else {
        equip(this.birdId, slot, id);
        res = 'equipped';
        AudioManager.play(item.rarity === 'legendary' ? 'cos_legendary' : 'cos4_equip');
      }
      this.selected = id;
    } else {
      if (this.tryOn[slot] === id) {
        delete this.tryOn[slot];
        res = 'untried';
      } else {
        this.tryOn[slot] = id;
        res = 'trying';
      }
      this.selected = id;
      AudioManager.play('cos4_locked');
    }
    this.refreshPreview();
    this.drawRight();
    if (res === 'equipped' || res === 'trying') {
      if (this.preview && this.preview.scene) this.tweens.add({ targets: this.preview, scale: 1.08, duration: 110, yoyo: true, ease: 'Sine.easeOut' });
      // las estelas y los impactos se enseñan solos con un lanzamiento de prueba
      if (slot === 'trail' || slot === 'impact') this.testLaunch();
    }
    return res;
  }

  clearAll() {
    this.tryOn = {};
    this.selected = undefined;
    for (const s of SLOTS) if (equippedFor(this.birdId)[s]) equip(this.birdId, s, null);
    AudioManager.play('cos4_unequip');
    this.refreshPreview();
    this.drawRight();
  }

  /** [web] Lo que lleva este pájaro, a todos los demás. Cada uno se queda con lo suyo donde no le vale (un aspecto de otro pájaro) o donde este no lleva nada. */
  dressAll() {
    const puesto = Object.entries(equippedFor(this.birdId)).filter(([s, id]) => SLOTS.includes(s) && id && !getCosmetic(id).birdId);
    if (!puesto.length) return void Toast.show(this, 'Ponle algo primero a este pájaro', { color: COLORS.primary, size: 28 });
    for (const b of this.birds()) for (const [s, id] of puesto) if (b !== this.birdId) equip(b, s, id);
    AudioManager.play('cos4_equip');
    Toast.show(this, '¡Todos tus pájaros van igual!', { color: COLORS.ok, size: 28 });
  }

  toggleFavorite() {
    const was = Profile.isFavorite(this.birdId);
    Profile.toggleFavorite(this.birdId);
    const now = Profile.isFavorite(this.birdId);
    if (!was && !now) Toast.show(this, 'Ya tienes 3 pájaros favoritos. Quita uno primero.', { color: COLORS.primary, size: 28 });
    this.drawLeft();
    return now;
  }

  // ---------------------------------------------------------------------------
  // Conjuntos (progression/Profile.js: hasta 6, con nombre)
  // ---------------------------------------------------------------------------
  suggestName() {
    const eq = equippedFor(this.birdId);
    const main = getCosmetic(eq.skin) || getCosmetic(eq.hat) || getCosmetic(eq.back);
    const base = main ? main.name.replace(/^(Pájaro|Sombrero|Casco|Corona|Gorro|Capa|Alas) (de |del |de la |de los )?/i, '') : getBird(this.birdId).name;
    // auditoría 4.0: se corta por PALABRAS completas (antes «Pirata legenda»), máximo 14 letras
    const full = base.charAt(0).toUpperCase() + base.slice(1);
    if (full.length <= 14) return full;
    let out = '';
    for (const w of full.split(' ')) {
      if ((out ? out.length + 1 : 0) + w.length > 14) break;
      out += (out ? ' ' : '') + w;
    }
    out = out.replace(/ (de|del|la|las|los|el|y)$/i, '');
    return out || full.slice(0, 14);
  }

  /** Guarda lo que lleva puesto el pájaro. index null = conjunto nuevo. → índice o -1 */
  saveSet(index = null, name = null) {
    const prev = Number.isInteger(index) ? Profile.loadouts()[index] : null;
    const i = Profile.saveLoadout(index, { bird: this.birdId, name: name || (prev && prev.name) || this.suggestName() });
    if (i >= 0) AudioManager.play('cos4_save');
    Toast.show(this, i >= 0 ? 'Conjunto guardado' : 'Ya tienes el máximo de conjuntos', { color: i >= 0 ? COLORS.ok : COLORS.primary });
    this.drawLeft();
    return i;
  }

  askSaveSet(index = null) {
    const prev = Number.isInteger(index) ? Profile.loadouts()[index] : null;
    Modal.keyboard(this, { title: 'Nombre del conjunto', value: prev ? prev.name : this.suggestName(), maxLength: 14, onDone: (v) => (prev ? this.renameSet(index, v) : this.saveSet(null, String(v || '').trim() || this.suggestName())) });
  }

  renameSet(index, name) {
    const l = Profile.loadouts()[index];
    if (!l) return false;
    Profile.saveLoadout(index, { bird: l.bird, name: String(name || '').trim() || l.name, slots: l.slots });
    this.drawLeft();
    return true;
  }

  applySet(i) {
    const l = Profile.loadouts()[i];
    if (!l || !Profile.applyLoadout(i)) {
      if (l) Toast.show(this, 'Ese pájaro todavía no está desbloqueado', { color: COLORS.primary });
      return false;
    }
    this.birdId = l.bird;
    this.tryOn = {};
    this.selected = undefined;
    AudioManager.play('cos4_equip');
    Toast.show(this, `Conjunto «${l.name}» puesto`, { color: COLORS.ok });
    this.drawLeft();
    this.drawRight();
    return true;
  }

  deleteSet(i) {
    const ok = Profile.deleteLoadout(i);
    this.drawLeft();
    return ok;
  }

  /** Ventana de un conjunto guardado: ponérselo, guardar encima, cambiar nombre, borrar */
  openSet(i) {
    const l = Profile.loadouts()[i];
    if (!l) return;
    const m = Modal.open(this, { w: 760, h: 520, title: l.name, ribbonColor: 0x9c6ade });
    const P = m.panel;
    const b = getBird(l.bird);
    const pv = makeCosmeticPreview(this, -230, -30, l.bird, l.slots, 150);
    P.add(pv);
    P.add(Theme.text(this, -230, 110, b.name, { size: 24, style: 'heading', color: '#5D3A1A' }));
    const n = SLOTS.filter((s) => l.slots && l.slots[s]).length;
    P.add(Theme.text(this, -230, 142, n === 1 ? '1 objeto' : `${n} objetos`, { size: 19, color: '#8A5A2B' }));
    const act = (fn) => () => m.close(() => fn());
    P.add(new Button(this, 150, -120, { text: 'Ponérmelo', width: 330, height: 70, fontSize: 26, color: 'ok', onClick: act(() => this.applySet(i)) }));
    P.add(new Button(this, 150, -36, { text: 'Guardar aquí lo que llevo', width: 330, height: 62, fontSize: 20, color: 'blue', onClick: act(() => this.saveSet(i)) }));
    P.add(new Button(this, 150, 42, { text: 'Cambiar nombre', width: 330, height: 62, fontSize: 21, color: 'purple', onClick: act(() => this.askSaveSet(i)) }));
    P.add(new Button(this, 150, 120, { text: 'Borrar', width: 330, height: 62, fontSize: 21, color: 'bad', onClick: act(() => this.deleteSet(i)) }));
    P.add(new Button(this, 0, 205, { text: 'Cerrar', width: 220, height: 56, fontSize: 21, color: 'grey', onClick: () => m.close() }));
    P.list.forEach((c) => c.setScrollFactor && c.setScrollFactor(0));
    this.setModal = m;
  }

  // ---------------------------------------------------------------------------
  // LANZAMIENTO DE PRUEBA: el pájaro, vestido con el MISMO renderizador que en partida, vuela por el escenario con
  // su estela y choca contra el gremlin de prueba con su efecto de impacto.
  // ---------------------------------------------------------------------------
  testLaunch() {
    this.cancelLaunch();
    if (!this.preview || !this.preview.scene) return false;
    const eq = this.previewEq();
    const b = getBird(this.birdId);
    const R = 31;
    const from = { x: STAGE.x + 44, y: STAGE.ground - 34 };
    const to = { x: TARGET.x - 52, y: TARGET.y - 6 };
    const H = 190;
    PlaceholderFactory.ensure(this, b.texture);
    const sp = this.add.image(from.x, from.y, b.texture).setDepth(60);
    const src = sp.texture.getSourceImage();
    const w = src.width || 1;
    const h = src.height || 1;
    sp.setScale((R * 2.36) / w).setOrigin(0.5, Phaser.Math.Clamp(1 - (1.1 * w) / (2.36 * h), 0.3, 0.7));
    const handle = renderCosmetics(this, sp, this.birdId, R, eq);
    if (handle) handle.setFlying(true);
    const trailItem = eq.trail ? getCosmetic(eq.trail) : null;
    const impactItem = eq.impact ? getCosmetic(eq.impact) : null;
    const trail = trailItem ? createTrail(this, sp, trailItem.fx, { r: R, legendary: trailItem.rarity === 'legendary', depth: 59 }) : null;
    if (trailItem && trailItem.launch) playLaunchBurst(this, from.x, from.y, trailItem.fx, { r: R });
    this.preview.setVisible(false);
    AudioManager.play('cos4_launch');
    const st = { t: 0 };
    const L = { sp, handle, trail, timers: [], done: false, trailId: trailItem ? trailItem.id : null, impactId: impactItem ? impactItem.id : null, impacted: false };
    this.launch = L;
    const pos = (t) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - H * 4 * t * (1 - t) });
    L.tween = this.tweens.add({
      targets: st,
      t: 1,
      duration: 950,
      onUpdate: () => {
        const p = pos(st.t);
        const q = pos(Math.min(1, st.t + 0.02));
        sp.setPosition(p.x, p.y);
        sp.setRotation(Math.atan2(q.y - p.y, q.x - p.x) * 0.6);
        if (trail) trail.update(p.x, p.y);
      },
      onComplete: () => {
        L.impacted = true;
        if (trail) trail.stop();
        if (handle) handle.setFlying(false);
        let dur = 500;
        if (impactItem) dur = Math.max(dur, playImpact(this, to.x + 26, to.y, impactItem.fx, { r: R, depth: 61, legendary: impactItem.rarity === 'legendary', shake: false }));
        else AudioManager.play('click');
        // el gremlin de prueba se tambalea y vuelve a su sitio
        const tg = this.target;
        if (tg && tg.scene) this.tweens.add({ targets: tg, x: this.targetBase.x + 16, angle: 16, scaleY: this.targetBase.s * 0.86, duration: 120, yoyo: true, ease: 'Sine.easeOut', onComplete: () => tg.scene && tg.setPosition(this.targetBase.x, this.targetBase.y).setAngle(0).setScale(this.targetBase.s) });
        // el pájaro rebota y cae
        L.tween = this.tweens.add({ targets: sp, x: to.x - 70, y: STAGE.ground - 30, angle: -200, duration: 520, ease: 'Quad.easeIn' });
        L.timers.push(this.time.delayedCall(Math.max(900, Math.min(1700, dur + 150)), () => this.cancelLaunch()));
      },
    });
    return true;
  }

  /** Termina (o corta) el lanzamiento de prueba y vuelve a enseñar la vista previa */
  cancelLaunch() {
    const L = this.launch;
    this.launch = null;
    if (L) {
      if (L.tween) L.tween.remove();
      for (const t of L.timers) t.remove(false);
      if (L.trail) L.trail.destroy(); // corte limpio: la siguiente prueba no se mezcla con esta
      if (L.handle) L.handle.destroy();
      if (L.sp && L.sp.scene) {
        this.tweens.killTweensOf(L.sp);
        L.sp.destroy();
      }
    }
    if (this.target && this.target.scene && this.targetBase) {
      this.tweens.killTweensOf(this.target);
      this.target.setPosition(this.targetBase.x, this.targetBase.y).setAngle(0).setScale(this.targetBase.s);
    }
    if (this.preview && this.preview.scene) this.preview.setVisible(true);
  }

  // ---------------------------------------------------------------------------
  // QA
  // ---------------------------------------------------------------------------
  qa() {
    const eq = equippedFor(this.birdId);
    const pv = this.previewEq();
    return {
      bird: this.birdId,
      birds: this.birds(),
      slot: this.slot,
      page: this.page,
      pages: this.pages(),
      rarity: this.rarity,
      status: this.status,
      items: this.items().map((c) => ({ id: c.id, owned: isOwned(c.id), equipped: eq[c.slot] === c.id, rarity: c.rarity })),
      equipped: { ...eq },
      tryOn: { ...this.tryOn },
      hidden: Object.keys(visibleEquipped(pv).hidden),
      notice: this.notice ? this.notice.text : '',
      info: this.infoId(),
      loadouts: Profile.loadouts(),
      launching: !!this.launch,
      launch: this.launch ? { trail: this.launch.trailId, impact: this.launch.impactId, impacted: this.launch.impacted } : null,
      favorite: Profile.isFavorite(this.birdId),
    };
  }
}

/** Ancho aproximado de un texto de título (para colocar la etiqueta de rareza a su derecha) */
function R_width(scene, str, size) {
  const t = Theme.text(scene, -9999, -9999, str, { size, style: 'heading' });
  const w = t.width;
  t.destroy();
  return w;
}

// La Tienda y el Álbum pueden abrir el vestidor en una ranura: scene.start('Wardrobe', {birdId, slot, back})
EventBus.on('qa:ready', (MB) => {
  if (!MB) return;
  Object.assign(MB, {
    /** Abre el vestidor: wardrobe({birdId, slot}) y devuelve la escena */
    wardrobe(data = {}) {
      const g = MB.game;
      const cur = g.scene.getScenes(true).filter((s) => s.scene.key !== 'Overlay')[0];
      if (cur) cur.scene.start('Wardrobe', data);
      return true;
    },
    wardrobeState: () => {
      const s = MB.game.scene.getScene('Wardrobe');
      return s && s.sys.isActive() ? s.qa() : null;
    },
  });
});
