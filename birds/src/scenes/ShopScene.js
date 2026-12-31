// TIENDA 4.0 (agente chests-shop; base 2.0 de shop-collection) — identidad propia: interior de tienda (bg_shop),
// estanterías de madera y un mostrador con vista previa animada.
//  ┌ raíl izquierdo de categorías (data/shop.js → SHOP_CATEGORIES): Destacados, Sombreros, Accesorios, Aspectos,
//  │ Efectos (estelas / impactos / auras), Mundos (exclusivos de cada mundo), Mercado legendario, Pájaros,
//  │ Potenciadores, Cofres (con el contador de cofres sin abrir)
//  ├ centro: FILTROS — rareza (Todos / Común / Raro / Épico / Legendario), estado (Todos / Por comprar / Tuyos /
//  │ Bloqueados) y TIPO dentro de la categoría (Gafas, Cara, Cuello, Espalda · Estelas, Impactos, Auras) + rejilla
//  │ de tarjetas con marco de rareza (ui/shop/ItemCard)
//  └ derecha: VISTA PREVIA ANIMADA del pájaro elegido llevando la selección (ui/CosmeticRenderer.makeCosmeticPreview;
//    las estelas y los impactos se demuestran solos al elegirlos), «Probar», Comprar / Equipar / Quitar.
// Destacados: legendario del día (-15 %), 3 rebajas (20-40 %), OFERTA ESPECIAL de la semana (-50 %) y ESCAPARATE
//   de hoy (rotación diaria de 6 productos, -10 %): todo determinista por fecha (progression/ShopOffers.js).
// Mundos: cosméticos que solo se venden al COMPLETAR su mundo (1-12) — data/shop.js WORLD_EXCLUSIVES.
// Mercado legendario: se abre con el endgame; se paga con FRAGMENTOS de colección (solo salen de los cofres).
// Compras: cosméticos con monedas (ShopOffers.buyCosmetic, con la mejor rebaja vigente); pájaros, potenciadores y
//   cofres con Progression.buy; mercado con ShopOffers.buyMarket. NUNCA dinero real: solo monedas, gemas y fragmentos.
// Datos de entrada (init): {tab: id de categoría (o los antiguos 'trail', 'impact', 'skins', 'birds'…), birdId, item,
//   type, rarity, state}.
// QA: scene.selectCategory(id), selectItem(id), setRarity(r), setType(t), setState(s), setBird(id), tryBuy(item,
//   price), doBuy(item, price), scene.cards (tarjetas visibles con .itemId).

import { GAME_W, GAME_H, COLORS, FONTS, DEPTHS } from '../config/constants.js';
import SaveManager from '../core/SaveManager.js';
import AudioManager from '../core/AudioManager.js';
import EventBus from '../core/EventBus.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { BIRDS, getBird } from '../data/birds.js';
import { BIRD_ITEMS, POWERUP_ITEMS, CHEST_ITEMS, SHOP_CATEGORIES, SHOP_TAB_ALIASES, WORLD_EXCLUSIVES, getShopCategory } from '../data/shop.js';
import { getCosmetic, bySlot, cosmeticsFor, isOwned, rarityOf, RARITIES, SLOT_INFO, exclusiveLabel, textureKeyFor, equippedFor, isEndgameSecret } from '../data/cosmetics.js';
import { WORLD_REWARDS, BOSS_REWARDS } from '../data/collections.js';
import { getWorld } from '../data/worlds.js';
import { isWorldComplete } from '../ui/MapProgress.js';
import { lazyBg, sceneBg } from '../ui/V4Kit.js';
import Theme from '../ui/Theme.js';
import Button from '../ui/Button.js';
import Toast from '../ui/Toast.js';
import Modal from '../ui/Modal.js';
import Transitions from '../ui/Transitions.js';
import TopBar, { makeCounter } from '../ui/TopBar.js';
import ChestOpening from '../ui/ChestOpening.js';
import { chestKey } from '../ui/Badges.js';
import { makeCosmeticPreview, demoTrail, demoImpact } from '../ui/CosmeticRenderer.js';
import CosmeticsSystem from '../systems/CosmeticsSystem.js';
import { initProgression, Progression, Chests } from '../progression/index.js';
import ShopOffers from '../progression/ShopOffers.js';
import WorldRewards, { toBoss } from '../progression/WorldRewards.js';
import ScrollList from '../ui/shop/ScrollList.js';
import ItemCard from '../ui/shop/ItemCard.js';
import { makeItemThumb, fitTo } from '../ui/shop/ItemVisual.js';
import RewardModal from '../ui/shop/RewardModal.js';
import Celebration from '../ui/shop/Celebration.js';
import { ensureArt } from '../ui/shop/art.js';

// Geometría (resolución lógica 1600×900)
const RAIL = { x: 18, y: 134, w: 214, h: 748 };
const GRID = { x: 258, y: 200, w: 792, h: 684 };
const GRID_TYPES_Y = 246; // con fila de filtro de tipo, la rejilla empieza más abajo
const STATES = [
  { id: 'all', label: 'Estado: todos' },
  { id: 'buy', label: 'Por comprar' },
  { id: 'owned', label: 'Tuyos' },
  { id: 'locked', label: 'Bloqueados' },
];
const PANEL = { x: 1076, y: 132, w: 506, h: 752 };
const PCX = PANEL.x + PANEL.w / 2;
const STAGE = { x: PANEL.x + 22, y: 222, w: PANEL.w - 44, h: 276 };
const CARD_W = 186;
const CARD_H = 232;
const CARD_GAP = 16;

const V1_TABS = { skins: 'skin', birds: 'birds', powerups: 'powerups', chests: 'chests' };
const BIRD_RARITY = { red: 'common', yellow: 'common', blue: 'rare', black: 'rare', green: 'rare', gold: 'legendary' };

function priceIcon(price) {
  return price && price.fragments ? 'icon_fragment4' : price && price.gems ? 'icon_gem' : 'icon_coin';
}
function priceWords(price) {
  if (!price) return '';
  if (price.fragments) return `${price.fragments} ${price.fragments === 1 ? 'fragmento' : 'fragmentos'}`;
  if (price.gems) return `${price.gems} ${price.gems === 1 ? 'gema' : 'gemas'}`;
  return `${price.coins} monedas`;
}

/** Texto "también gratis" para cosméticos que son premio de mundo o de jefe */
function rewardSourceText(id) {
  for (const [w, r] of Object.entries(WORLD_REWARDS)) if (r.cosmetic === id) return `También es el premio por completar el mundo ${w}: ${(getWorld(Number(w)) || {}).name || ''}.`;
  for (const [b, r] of Object.entries(BOSS_REWARDS)) if (r.cosmetic === id) return `También es la recompensa por vencer ${toBoss(b)}.`;
  return '';
}

export default class ShopScene extends Phaser.Scene {
  constructor() {
    super('Shop');
  }

  init(data = {}) {
    const tab = data.tab || 'featured';
    const alias = SHOP_TAB_ALIASES[V1_TABS[tab] || tab];
    this.cat = alias ? alias[0] : V1_TABS[tab] || (SHOP_CATEGORIES.some((c) => c.id === tab) ? tab : 'featured');
    this.birdId = data.birdId || null;
    this.selectedId = data.item || null;
    this.forceItem = this.selectedId;
    this.rarity = data.rarity && RARITIES[data.rarity] ? data.rarity : 'all';
    this.type = data.type || (alias && alias[1]) || 'all';
    this.state = STATES.some((x) => x.id === data.state) ? data.state : 'all';
    // INTEGRACIÓN 4.0: quien abre la Tienda (Vestidor, Álbum) puede pedir que «Volver» regrese a su pantalla
    this.backScene = typeof data.back === 'string' ? data.back : 'Menu';
    this.backSceneData = data.backData || undefined;
  }

  preload() {
    lazyBg(this, 'bg_shop');
  }

  create() {
    initProgression(this.game); // idempotente: por si la escena se abre antes de Boot (QA)
    WorldRewards.attachGame(this.game);
    ShopOffers.current(); // ofertas del día (las genera y guarda si cambió la fecha)
    const save = SaveManager.get();
    const owned = this.ownedBirds();
    if (!this.birdId || !owned.includes(this.birdId)) this.birdId = owned[0] || 'red';

    this.drawBackground();
    this.topBar = new TopBar(this, { title: 'Tienda', back: this.backScene, backData: this.backSceneData, coins: save.player.coins, ribbonColor: COLORS.goldDark });
    this.gemCounter = makeCounter(this, GAME_W - 345, 62, 'icon_gem', Progression.gems).setDepth(DEPTHS.hud);
    // 4.0: acceso al inventario de cofres con su contador (también en la categoría «Cofres»)
    ['icon_fragment4', 'icon_shop_world', 'icon_lock', 'icon_chest'].forEach((k) => ensureArt(this, k));
    this.chestBtn = new Button(this, 300, 62, { text: `×${Chests.count()}`, icon: chestKey(this, Chests.best() || 'wood'), width: 190, height: 84, color: 'teal', fontSize: 32, onClick: () => this.gotoChests() }).setDepth(DEPTHS.hud);

    this.buildRail();
    this.chipLayer = this.add.container(0, 0);
    this.headLayer = this.add.container(0, 0);
    this.list = new ScrollList(this, { ...GRID, barColor: 0xffe082 });
    this.buildPanel();

    this.selectCategory(this.cat, { keepSelection: !!this.selectedId, keepFilters: true });

    const onMoney = () => this.refreshCounters();
    const events = ['coins:changed', 'gems:changed', 'chest:granted', 'chest:opened', 'chest:fragments'];
    events.forEach((ev) => EventBus.on(ev, onMoney));
    this.events.once('shutdown', () => {
      events.forEach((ev) => EventBus.off(ev, onMoney));
      this.stopDemo();
    });
    this.refreshCounters();

    // premios de mundo/jefe pendientes de guardados antiguos
    WorldRewards.checkAll();
    this.time.delayedCall(700, () => WorldRewards.showPending(this));

    Transitions.enter(this);
    AudioManager.playMusic('menu');
  }

  drawBackground() {
    // interior de la tienda (arte 4.0) con un velo cálido para que se lean las tarjetas
    sceneBg(this, 'bg_shop', { dim: 0.42, color: 0x2a1408 });
    const f = this.add.graphics();
    // estantería central (madera) donde van las tarjetas
    f.fillStyle(0x000000, 0.3).fillRoundedRect(GRID.x - 18, 136, GRID.w + 54, PANEL.h, 28);
    f.fillStyle(0x3b2414, 0.88).fillRoundedRect(GRID.x - 18, 128, GRID.w + 54, PANEL.h, 28);
    f.fillStyle(0x6b4423, 0.55).fillRoundedRect(GRID.x - 12, 134, GRID.w + 42, PANEL.h - 12, 24);
    f.fillStyle(0xffffff, 0.06).fillRoundedRect(GRID.x - 6, 140, GRID.w + 30, 24, 12);
  }

  /** Va a la pantalla de cofres (inventario y apertura) y vuelve a esta categoría */
  gotoChests(tier) {
    Transitions.go(this, 'ChestOpen', { tier: tier || Chests.best() || 'wood', back: 'Shop', backData: { tab: this.cat } });
  }

  refreshCounters() {
    if (!this.sys.isActive()) return;
    if (this.topBar.coins) this.topBar.coins.setValue(Progression.coins);
    this.gemCounter.setValue(Progression.gems);
    const n = Chests.count();
    if (this.chestBtn && this.chestBtn.label) this.chestBtn.label.setText(`×${n}`);
    if (this.chestBadge) this.chestBadge.setCount(n);
    if (this.fragText && this.fragText.active) this.fragText.setText(`${ShopOffers.fragments()}`);
  }

  ownedBirds() {
    const un = new Set(SaveManager.get().birds.unlocked || ['red']);
    return BIRDS.filter((b) => un.has(b.id)).map((b) => b.id);
  }

  // ---------------------------------------------------------------------------
  // Raíl de categorías
  // ---------------------------------------------------------------------------
  buildRail() {
    const n = SHOP_CATEGORIES.length;
    const gap = 6;
    const h = Math.floor((RAIL.h - gap * (n - 1)) / n);
    this.railItems = SHOP_CATEGORIES.map((cat, i) => {
      const y = RAIL.y + i * (h + gap) + h / 2;
      const c = this.add.container(RAIL.x + RAIL.w / 2, y).setDepth(5);
      const g = this.add.graphics();
      c.add(g);
      ensureArt(this, cat.icon);
      const ic = fitTo(this.add.image(-RAIL.w / 2 + 38, 0, cat.icon), 50);
      c.add(ic);
      // sin spoilers: el Mercado legendario es un misterio hasta que se abre
      const t = this.add.text(-RAIL.w / 2 + 70, 0, cat.kind === 'market' && !ShopOffers.marketOpen() ? '???' : cat.label, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '24px', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 5 }).setOrigin(0, 0.5);
      if (t.width > RAIL.w - 80) t.setScale((RAIL.w - 80) / t.width);
      c.add(t);
      c.cat = cat;
      c.g = g;
      c.h = h;
      c.setSize(RAIL.w, h).setInteractive({ useHandCursor: true });
      c.on('pointerup', () => {
        if ((this.__modals || 0) > 0) return;
        AudioManager.play(cat.kind === 'market' && ShopOffers.marketOpen() ? 'shop_market' : 'shop_tab');
        this.selectCategory(cat.id);
      });
      // 4.0: contador de cofres sin abrir en «Cofres» y candado en el Mercado legendario cerrado
      if (cat.kind === 'chests') {
        const bc = this.add.container(RAIL.w / 2 - 20, -h / 2 + 16);
        const bg = this.add.graphics();
        const bt = this.add.text(0, -1, '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '20px', color: '#FFFFFF' }).setOrigin(0.5);
        bc.add([bg, bt]);
        bc.setCount = (k) => {
          bc.setVisible(k > 0);
          bt.setText(k > 99 ? '99+' : String(k));
          const bw = Math.max(34, bt.width + 18);
          bg.clear();
          bg.fillStyle(COLORS.border, 1).fillRoundedRect(-bw / 2 - 3, -17, bw + 6, 34, 17);
          bg.fillStyle(0xe53935, 1).fillRoundedRect(-bw / 2, -14, bw, 28, 14);
        };
        bc.setCount(Chests.count());
        c.add(bc);
        this.chestBadge = bc;
      }
      if (cat.kind === 'market' && !ShopOffers.marketOpen()) {
        const lk = fitTo(this.add.image(RAIL.w / 2 - 22, -h / 2 + 18, ensureArt(this, 'icon_lock')), 30);
        c.add(lk);
      }
      // aviso de ofertas
      if (cat.kind === 'featured') {
        const dot = this.add.graphics();
        dot.fillStyle(COLORS.border, 1).fillCircle(RAIL.w / 2 - 16, -h / 2 + 14, 13);
        dot.fillStyle(0xff3b3b, 1).fillCircle(RAIL.w / 2 - 16, -h / 2 + 14, 10);
        c.add(dot);
        this.tweens.add({ targets: dot, alpha: 0.4, duration: 600, yoyo: true, repeat: -1 });
      }
      return c;
    });
  }

  drawRail() {
    for (const c of this.railItems) {
      const sel = c.cat.id === this.cat;
      const g = c.g;
      const w = RAIL.w;
      const h = c.h;
      g.clear();
      g.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2, -h / 2 + 5, w, h, 18);
      g.fillStyle(COLORS.border, 1).fillRoundedRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, 20);
      g.fillStyle(sel ? c.cat.color : 0x8a6a4a, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 18);
      g.fillStyle(0xffffff, sel ? 0.3 : 0.12).fillRoundedRect(-w / 2 + 8, -h / 2 + 5, w - 16, h * 0.3, 10);
      c.x = RAIL.x + RAIL.w / 2 + (sel ? 10 : 0);
    }
  }

  // ---------------------------------------------------------------------------
  // Categoría / filtros
  // ---------------------------------------------------------------------------
  selectCategory(id, { keepSelection = false, keepFilters = false } = {}) {
    const alias = SHOP_TAB_ALIASES[id];
    const cat = getShopCategory(id);
    const changed = cat.id !== this.cat;
    this.cat = cat.id;
    if (!keepSelection) this.selectedId = null;
    if (alias && alias[1]) this.type = alias[1];
    else if (changed && !keepFilters) this.type = 'all';
    if (!(cat.types || []).some((t) => t.id === this.type)) this.type = 'all';
    // la ventana de la rejilla depende de si hay fila de filtro de tipo
    const y = cat.types ? GRID_TYPES_Y : GRID.y;
    if (this.list.view.y !== y) {
      this.list.destroy();
      this.list = new ScrollList(this, { ...GRID, y, h: GRID.y + GRID.h - y, barColor: 0xffe082 });
    }
    this.drawRail();
    this.stopDemo();
    this.buildChips();
    this.buildGrid();
  }

  setRarity(r) {
    this.rarity = RARITIES[r] ? r : 'all';
    this.buildChips();
    this.buildGrid();
  }

  /** Filtro de TIPO dentro de la categoría ('all' o el id de un tipo: 'glasses', 'trail'…) */
  setType(t) {
    const cat = getShopCategory(this.cat);
    this.type = (cat.types || []).some((x) => x.id === t) ? t : 'all';
    this.buildChips();
    this.buildGrid();
  }

  /** Filtro de ESTADO: 'all' | 'buy' (por comprar) | 'owned' (tuyos) | 'locked' (bloqueados) */
  setState(st) {
    this.state = STATES.some((x) => x.id === st) ? st : 'all';
    this.buildChips();
    this.buildGrid();
  }

  /** Pastilla de filtro. Devuelve su ancho. */
  chip(x, y, label, { color = 0x8d6e63, sel = false, h = 46, size = 22, min = 96, icon = null, onTap } = {}) {
    const t = this.add.text(icon ? 14 : 0, 0, label, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: `${size}px`, color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 4 }).setOrigin(0.5);
    const w = Math.max(min, t.width + 34 + (icon ? 30 : 0));
    const c = this.add.container(x + w / 2, y);
    const g = this.add.graphics();
    g.fillStyle(COLORS.border, 1).fillRoundedRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, h / 2 + 3);
    g.fillStyle(color, sel ? 1 : 0.55).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.fillStyle(0xffffff, sel ? 0.35 : 0.15).fillRoundedRect(-w / 2 + 10, -h / 2 + 4, w - 20, 10, 5);
    if (sel) g.lineStyle(4, 0xffffff, 1).strokeRoundedRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12, h / 2 + 6);
    c.add([g, t]);
    if (icon) c.add(fitTo(this.add.image(-w / 2 + 26, 0, ensureArt(this, icon)), 26));
    c.setSize(w, h + 8).setInteractive({ useHandCursor: true });
    c.on('pointerup', () => {
      if ((this.__modals || 0) > 0) return;
      AudioManager.play('click');
      if (onTap) onTap();
    });
    this.chipLayer.add(c);
    return w;
  }

  buildChips() {
    this.chipLayer.removeAll(true);
    this.headLayer.removeAll(true);
    this.fragText = null;
    this.countdown = null;
    const cat = getShopCategory(this.cat);
    if (cat.kind !== 'cosmetic') {
      // título de la sección
      const txt = { featured: '¡Ofertas del día!', birds: 'Pájaros', powerups: 'Potenciadores', chests: 'Cofres', worlds: 'Exclusivos de cada mundo', market: ShopOffers.marketOpen() ? 'Mercado legendario' : '???' }[cat.kind] || cat.label;
      const t = Theme.text(this, GRID.x + 6, 164, txt, { size: 38, style: 'heading', color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 8, align: 'left' }).setOrigin(0, 0.5);
      this.headLayer.add(t);
      if (cat.kind === 'featured') {
        const cd = Theme.text(this, GRID.x + GRID.w, 164, `Nuevas ofertas en ${ShopOffers.refreshText()}`, { size: 24, color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 5, align: 'right' }).setOrigin(1, 0.5);
        this.headLayer.add(cd);
        this.countdown = cd;
      }
      if (cat.kind === 'market') {
        // tus fragmentos de colección (la moneda del mercado)
        const g = this.add.graphics();
        const x = GRID.x + GRID.w - 150;
        g.fillStyle(COLORS.border, 1).fillRoundedRect(x - 4, 138, 158, 52, 26);
        g.fillStyle(COLORS.panel, 1).fillRoundedRect(x, 142, 150, 44, 22);
        this.headLayer.add(g);
        this.headLayer.add(fitTo(this.add.image(x + 26, 164, ensureArt(this, 'icon_fragment4')), 40));
        this.fragText = this.add.text(x + 92, 163, `${ShopOffers.fragments()}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '30px', color: '#2B2D42' }).setOrigin(0.5);
        this.headLayer.add(this.fragText);
      }
      return;
    }
    // fila 1: rareza + estado
    const chips = [{ id: 'all', label: 'Todos', color: 0x8d6e63 }, ...Object.values(RARITIES).map((r) => ({ id: r.id, label: r.label, color: r.color }))];
    let x = GRID.x;
    for (const ch of chips) x += this.chip(x, 164, ch.label, { color: ch.color, sel: this.rarity === ch.id, min: 84, onTap: () => this.setRarity(ch.id) }) + 9;
    const st = STATES.find((z) => z.id === this.state) || STATES[0];
    const next = STATES[(STATES.indexOf(st) + 1) % STATES.length];
    const probe = this.add.text(0, 0, 'Estado: todos', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '20px' });
    const sw = probe.width + 64;
    probe.destroy();
    this.chip(GRID.x + GRID.w - sw + 10, 164, st.label, { color: 0x15907e, sel: this.state !== 'all', size: 20, min: sw, icon: 'icon_shop_filter', onTap: () => this.setState(next.id) });
    // fila 2: tipo dentro de la categoría
    if (cat.types) {
      let tx = GRID.x;
      const types = [{ id: 'all', label: 'Todo' }, ...cat.types];
      for (const ty of types) tx += this.chip(tx, 216, ty.label, { color: cat.color, sel: this.type === ty.id, h: 40, size: 20, min: 90, onTap: () => this.setType(ty.id) }) + 9;
    }
  }

  /** Artículos de la categoría actual (con filtros de tipo, rareza y estado) */
  itemsFor(cat) {
    if (cat.kind === 'cosmetic') {
      let list = cat.slots ? cat.slots.flatMap((sl) => bySlot(sl)) : bySlot(cat.slot);
      // aspectos v1: solo los del pájaro de la vista previa (son de un pájaro concreto)
      if (cat.slot === 'skin') list = [...cosmeticsFor(this.birdId, 'skin').filter((c) => c.legacy), ...list];
      if (cat.types && this.type !== 'all') list = list.filter((c) => c.slot === this.type);
      if (this.rarity !== 'all') list = list.filter((c) => (c.rarity || 'common') === this.rarity);
      if (this.state !== 'all') {
        list = list.filter((c) => {
          const st = this.cosmeticState(c).state;
          if (this.state === 'buy') return st === 'buy';
          if (this.state === 'owned') return st === 'owned' || st === 'equipped';
          return st === 'locked';
        });
      }
      const ord = (c) => (c.price ? 0 : 1) * 10 + rarityOf(c).order;
      return list.slice().sort((a, b) => ord(a) - ord(b) || (a.price && b.price ? (a.price.coins || 0) - (b.price.coins || 0) : 0));
    }
    if (cat.kind === 'birds') return BIRD_ITEMS;
    if (cat.kind === 'powerups') return POWERUP_ITEMS;
    if (cat.kind === 'chests') return CHEST_ITEMS;
    if (cat.kind === 'market') return ShopOffers.marketOpen() ? ShopOffers.marketItems() : []; // cerrado: sin escaparate (sin spoilers)
    if (cat.kind === 'worlds') return Object.values(WORLD_EXCLUSIVES).flat().map((id) => getCosmetic(id)).filter((c) => c && !isEndgameSecret(c)); // sin spoilers: los de los mundos 9-12 salen al abrir el Endgame
    return [];
  }

  /** Estado de una tarjeta de cosmético */
  cosmeticState(item) {
    const eq = equippedFor(this.birdId);
    if (isOwned(item.id)) return eq[item.slot] === item.id ? { state: 'equipped' } : { state: 'owned' };
    if (!item.price) return { state: 'locked', lockText: `Recompensa: ${exclusiveLabel(item) || 'exclusivo'}` };
    if (item.legacy && item.birdId && !Progression.isBirdUnlocked(item.birdId)) return { state: 'locked', lockText: `Consigue antes a ${getBird(item.birdId).name}` };
    if (ShopOffers.isWorldLocked(item.id)) return { state: 'locked', world: ShopOffers.worldLockOf(item.id), lockText: `Completa el mundo ${ShopOffers.worldLockOf(item.id)}` };
    const offer = ShopOffers.offerFor(item.id);
    const price = ShopOffers.priceFor(item);
    return { state: 'buy', price, oldPrice: offer ? item.price : null, discount: offer ? offer.discount : 0 };
  }

  makeCard(x, y, item, { w = CARD_W, h = CARD_H, thumbSize = 128 } = {}) {
    let st;
    let rarity;
    let name = item.name;
    if (item.kind && item.price && item.price.fragments) {
      // Mercado legendario
      const cos = item.cosmetic ? getCosmetic(item.cosmetic) : null;
      rarity = cos ? rarityOf(cos) : item.chest === 'legend' ? RARITIES.legendary : RARITIES.epic;
      if (!ShopOffers.marketOpen()) st = { state: 'locked', lockText: 'Todavía es un misterio' };
      else if (item.owned) st = { state: 'owned' };
      else st = { state: 'buy', price: item.price, badge: item.rotating ? 'Semana' : null, badgeColor: 0xb4571f };
    } else if (item.type === 'cosmetic' || item.slot) {
      st = this.cosmeticState(item);
      rarity = rarityOf(item);
    } else if (item.type === 'bird') {
      const b = getBird(item.birdId);
      name = b.name;
      rarity = RARITIES[item.rarity || BIRD_RARITY[b.id] || 'rare'];
      st = Progression.isBirdUnlocked(b.id) ? { state: 'owned' } : { state: 'buy', price: item.price || item.altPrice };
    } else if (item.type === 'powerup') {
      rarity = RARITIES.rare;
      st = { state: 'buy', price: item.price, badge: `Tienes ${Progression.getInventory()[item.id] || 0}`, badgeColor: 0x3a8ee6 };
    } else {
      rarity = { wood: RARITIES.common, silver: RARITIES.rare, gold: RARITIES.legendary }[item.chest] || RARITIES.common;
      st = { state: 'buy', price: item.price, badge: Chests.count(item.chest) ? `Tienes ${Chests.count(item.chest)}` : null, badgeColor: 0x26a69a };
    }
    const thumb = makeItemThumb(this, item, thumbSize, { birdId: this.birdId });
    const card = new ItemCard(this, x, y, { w, h, rarity, thumb, name, list: this.list, ...st, onTap: () => this.selectItem(item.id) });
    card.itemId = item.id;
    this.list.content.add(card);
    this.cards.push(card);
    return card;
  }

  buildGrid() {
    this.list.clear();
    this.cards = [];
    const cat = getShopCategory(this.cat);
    let items = [];
    let contentH = 0;
    if (cat.kind === 'featured') {
      contentH = this.buildFeatured();
      items = [...ShopOffers.current(), ShopOffers.special(), ...ShopOffers.rotation()].filter(Boolean).map((o) => getCosmetic(o.id));
    } else if (cat.kind === 'worlds') {
      items = this.itemsFor(cat);
      contentH = this.buildWorlds();
    } else {
      items = this.itemsFor(cat);
      const cols = 4;
      const pad = 12; // margen para el marco de selección (la ventana recorta)
      const cw = (GRID.w - 2 * pad - (cols - 1) * CARD_GAP) / cols;
      let top = 18;
      if (cat.kind === 'market') top = this.buildMarketHead();
      items.forEach((it, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const card = this.makeCard(pad + col * (cw + CARD_GAP) + cw / 2, top + row * (CARD_H + 22) + CARD_H / 2, it, { w: cw - 4 });
        card.setAlpha(0);
        this.tweens.add({ targets: card, alpha: 1, duration: 220, delay: Math.min(i, 12) * 30 });
      });
      contentH = top - 2 + Math.ceil(items.length / cols) * (CARD_H + 22) + 10;
      if (!items.length) {
        this.list.content.add(Theme.text(this, GRID.w / 2, 200, 'No hay artículos con estos filtros.\n¡Prueba con otros!', { size: 32, color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 6 }));
      }
      if (cat.kind === 'chests') contentH = this.buildChestExtras(contentH);
      if (cat.kind === 'powerups') {
        this.list.content.add(Theme.text(this, GRID.w / 2, contentH + 20, 'Se usan solos en tus partidas. La Pista aparece junto a la pregunta.', { size: 22, color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 5, wrap: GRID.w - 20 }));
        contentH += 60;
      }
    }
    this.list.setContentHeight(contentH);
    // selección: la pedida, o la primera
    const first = items.find(Boolean);
    // la selección se conserva si sigue en la lista (o si es el artículo pedido al entrar: init {item})
    const keep = this.selectedId && (items.some((i) => i && i.id === this.selectedId) || (this.forceItem === this.selectedId && this.findItem(this.selectedId)));
    this.forceItem = null;
    this.selectItem(keep ? this.selectedId : first ? first.id : null, { silent: true });
  }

  /** Mundos: una fila por mundo con sus cosméticos exclusivos (a la venta al completarlo) */
  buildWorlds() {
    const L = this.list.content;
    const rowH = CARD_H + 30;
    const labelW = 236;
    const cw = 168;
    let y = 8;
    for (const [w, ids] of Object.entries(WORLD_EXCLUSIVES)) {
      const world = getWorld(Number(w));
      const list = ids.map((id) => getCosmetic(id)).filter((c) => c && !isEndgameSecret(c)); // sin destripes: las filas de los mundos 9-12 salen al abrirse el endgame
      if (!world || !list.length) continue;
      const done = isWorldComplete(world.id);
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.25).fillRoundedRect(4, y + 6, GRID.w - 8, rowH - 12, 22);
      g.fillStyle(world.color || 0x8d6e63, done ? 0.85 : 0.45).fillRoundedRect(4, y, labelW, rowH - 12, { tl: 22, bl: 22, tr: 0, br: 0 });
      g.fillStyle(0xffffff, 0.12).fillRoundedRect(12, y + 6, labelW - 16, 16, 8);
      L.add(g);
      L.add(this.add.text(labelW / 2 + 4, y + 46, `Mundo ${world.id}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '32px', color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 7 }).setOrigin(0.5));
      L.add(this.add.text(labelW / 2 + 4, y + 108, world.name, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '21px', color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 4, align: 'center', wordWrap: { width: labelW - 26, useAdvancedWrap: true } }).setOrigin(0.5));
      if (done) {
        const pill = this.add.graphics();
        pill.fillStyle(0x1e9e54, 1).fillRoundedRect(labelW / 2 + 4 - 86, y + rowH - 74, 172, 36, 18);
        L.add(pill);
        L.add(this.add.text(labelW / 2 + 4, y + rowH - 56, 'Completado', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '21px', color: '#FFFFFF' }).setOrigin(0.5));
      } else {
        L.add(fitTo(this.add.image(labelW / 2 + 4 - 76, y + rowH - 56, ensureArt(this, 'icon_lock')), 34));
        L.add(this.add.text(labelW / 2 + 22, y + rowH - 56, 'Complétalo', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '21px', color: '#FFE0B2', stroke: '#3B2414', strokeThickness: 4 }).setOrigin(0.5));
      }
      // dos artículos → tarjetas anchas; tres → estrechas (siempre llenan la fila)
      const w2 = list.length <= 2 ? 258 : cw;
      list.forEach((it, i) => this.makeCard(labelW + 24 + w2 / 2 + i * (w2 + 16), y + (rowH - 12) / 2, it, { w: w2, h: CARD_H - 14, thumbSize: list.length <= 2 ? 124 : 108 }));
      y += rowH;
    }
    return y + 10;
  }

  /** Mercado legendario: cartel explicativo (o candado si aún no hay endgame). Devuelve la y de las tarjetas. */
  buildMarketHead() {
    const L = this.list.content;
    const open = ShopOffers.marketOpen();
    const g = this.add.graphics();
    g.fillStyle(0x3b2414, 1).fillRoundedRect(0, 8, GRID.w, 116, 24);
    g.fillGradientStyle(0x4a1d6e, 0x4a1d6e, 0xb4571f, 0xff8a3d, 1);
    g.fillRect(6, 14, GRID.w - 12, 104);
    g.fillStyle(0xffffff, 0.12).fillRoundedRect(14, 20, GRID.w - 28, 22, 10);
    L.add(g);
    L.add(fitTo(this.add.image(66, 66, ensureArt(this, open ? 'icon_fragment4' : 'icon_lock')), 84));
    const title = open ? 'Se paga con fragmentos de colección' : 'Cerrado: un misterio te espera…';
    const days = ShopOffers.daysUntilWeek();
    const sub = open
      ? `Los fragmentos salen de los cofres. El surtido de la semana cambia en ${days} ${days === 1 ? 'día' : 'días'}.`
      : 'Se abrirá cuando termines tu aventura. Mientras tanto, ¡guarda los fragmentos de tus cofres!';
    L.add(this.add.text(126, 46, title, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '29px', color: '#FFF59D', stroke: '#3B2414', strokeThickness: 6 }).setOrigin(0, 0.5));
    L.add(this.add.text(126, 88, sub, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '20px', color: '#FFFFFF', wordWrap: { width: GRID.w - 150, useAdvancedWrap: true } }).setOrigin(0, 0.5));
    return 146;
  }

  /** Destacados: legendario del día en grande + 3 ofertas */
  buildFeatured() {
    const L = this.list.content;
    const fo = ShopOffers.featured();
    const fItem = fo && getCosmetic(fo.id);
    if (fItem) {
      // cartel promocional
      const banner = this.add.graphics();
      banner.fillStyle(0x3b2414, 1).fillRoundedRect(0, 10, GRID.w, 380, 30);
      banner.fillGradientStyle(0x5b1fb0, 0x5b1fb0, 0xff8a00, 0xffb300, 1);
      banner.fillRect(6, 16, GRID.w - 12, 368);
      banner.fillStyle(0xffffff, 0.15).fillRoundedRect(14, 22, GRID.w - 28, 40, 16);
      L.add(banner);
      const rays = Celebration.rays(this, 200, 200, { r: 260, color: 0xfff59d, alpha: 0.25, n: 14 });
      L.add(rays);
      const card = this.makeCard(200, 200, fItem, { w: 270, h: 340, thumbSize: 190 });
      card.setDepth(1);
      const tx = 380;
      L.add(this.add.text(tx, 52, '¡LEGENDARIO DESTACADO!', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '30px', color: '#FFF59D', stroke: '#3B2414', strokeThickness: 7 }).setOrigin(0, 0.5));
      L.add(this.add.text(tx, 108, fItem.name, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '42px', color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 8, wordWrap: { width: GRID.w - tx - 20 } }).setOrigin(0, 0.5));
      L.add(this.add.text(tx, 160, `${(SLOT_INFO[fItem.slot] || {}).single || ''} · ${rarityOf(fItem).label}`, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '24px', color: '#FFE0B2' }).setOrigin(0, 0.5));
      L.add(this.add.text(tx, 210, fItem.description || '', { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '24px', color: '#FFFFFF', wordWrap: { width: GRID.w - tx - 24, useAdvancedWrap: true } }).setOrigin(0, 0));
      L.add(this.add.text(tx, 330, `¡Solo hoy un ${fo.discount}% más barato!`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '28px', color: '#FFF59D', stroke: '#B71C1C', strokeThickness: 6 }).setOrigin(0, 0.5));
    }
    const offers = ShopOffers.discounted();
    const special = ShopOffers.special();
    const sItem = special && getCosmetic(special.id);
    const y0 = 420;
    const n = offers.length + (sItem ? 1 : 0);
    const gap = 14;
    const cw = (GRID.w - 24 - (n - 1) * gap) / Math.max(1, n);
    const head = (x, text, color = '#FFFFFF') => {
      const t = this.add.text(x, y0, text, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '28px', color, stroke: '#3B2414', strokeThickness: 7 }).setOrigin(0, 0.5);
      L.add(t);
      return t;
    };
    head(12, 'Rebajas de hoy');
    offers.forEach((o, i) => {
      const it = getCosmetic(o.id);
      if (!it) return;
      this.makeCard(12 + i * (cw + gap) + cw / 2, y0 + 36 + 135, it, { w: cw - 4, h: 262, thumbSize: 132 });
    });
    if (sItem) {
      // oferta especial de la semana (mitad de precio) con su propio marco
      const x = 12 + offers.length * (cw + gap);
      const sg = this.add.graphics();
      sg.fillStyle(0xe53935, 0.9).fillRoundedRect(x - 8, y0 + 26, cw + 12, 292, 26);
      sg.lineStyle(4, 0xfff59d, 1).strokeRoundedRect(x - 8, y0 + 26, cw + 12, 292, 26);
      L.add(sg);
      const days = ShopOffers.daysUntilWeek();
      const ht = head(x - 4, '¡Oferta especial!', '#FFF59D');
      if (ht.width > cw + 8) ht.setScale((cw + 8) / ht.width);
      this.makeCard(x + cw / 2 - 2, y0 + 36 + 135, sItem, { w: cw - 12, h: 250, thumbSize: 124 });
      L.add(this.add.text(x + cw / 2 - 2, y0 + 304, `Queda${days === 1 ? '' : 'n'} ${days} ${days === 1 ? 'día' : 'días'}`, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '17px', color: '#FFFFFF' }).setOrigin(0.5));
    }
    // escaparate de hoy: rotación diaria de productos (un 10 % más baratos)
    const rot = ShopOffers.rotation();
    let y1 = y0 + 36 + 290 + 34;
    if (rot.length) {
      L.add(this.add.text(12, y1, 'Escaparate de hoy', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '28px', color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 7 }).setOrigin(0, 0.5));
      L.add(this.add.text(GRID.w - 12, y1, 'Cambia cada día', { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '20px', color: '#FFE0B2', stroke: '#3B2414', strokeThickness: 4 }).setOrigin(1, 0.5));
      const cols = 3;
      const rw = (GRID.w - 24 - (cols - 1) * gap) / cols;
      rot.forEach((o, i) => {
        const it = getCosmetic(o.id);
        if (!it) return;
        this.makeCard(12 + (i % cols) * (rw + gap) + rw / 2, y1 + 36 + Math.floor(i / cols) * (CARD_H + 22) + CARD_H / 2, it, { w: rw - 4 });
      });
      y1 += 36 + Math.ceil(rot.length / cols) * (CARD_H + 22);
    }
    return y1 + 10;
  }

  /** Cofres: tu inventario de las cinco categorías (tocar una = ir a abrirla) */
  buildChestExtras(y) {
    const L = this.list.content;
    const total = Chests.count();
    L.add(this.add.text(12, y + 22, 'Tus cofres', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '30px', color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 7 }).setOrigin(0, 0.5));
    L.add(this.add.text(GRID.w - 12, y + 22, 'Épico y legendario se ganan jugando', { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '19px', color: '#FFE0B2', stroke: '#3B2414', strokeThickness: 4 }).setOrigin(1, 0.5));
    const tiers = Chests.TIERS;
    const gap = 10;
    const w = (GRID.w - 24 - (tiers.length - 1) * gap) / tiers.length;
    const h = 150;
    this.chestSlots = {};
    tiers.forEach((t, i) => {
      const n = Chests.count(t);
      const info = Chests.TIER_INFO[t];
      const c = this.add.container(12 + i * (w + gap) + w / 2, y + 52 + h / 2);
      const g = this.add.graphics();
      Theme.drawPanel(g, -w / 2, -h / 2, w, h, { radius: 20, fill: n ? 0xfff0c2 : COLORS.panel, border: n ? info.color : COLORS.border, borderWidth: 6, shadow: 6 });
      c.add(g);
      const im = fitTo(this.add.image(0, -22, chestKey(this, t)), 86);
      if (!n) im.setAlpha(0.4);
      c.add(im);
      c.add(this.add.text(0, 34, info.short, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '20px', color: '#2B2D42' }).setOrigin(0.5));
      c.add(this.add.text(0, 58, `×${n}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '22px', color: n ? '#C25E00' : '#B0A090' }).setOrigin(0.5));
      c.setSize(w, h).setInteractive({ useHandCursor: true });
      c.on('pointerup', (p) => {
        if (!this.list.canTap(p)) return;
        AudioManager.play('click');
        this.gotoChests(t);
      });
      c.count = n;
      this.chestSlots[t] = c;
      L.add(c);
    });
    const btn = new Button(this, GRID.w / 2, y + 52 + h + 62, {
      text: total ? `Abrir mis cofres (${total})` : 'Ver cofres y probabilidades',
      icon: 'icon_chest',
      width: 560,
      height: 80,
      color: total ? 'ok' : 'teal',
      fontSize: 30,
      fixed: false,
      onClick: () => {
        if (this.list.dist >= 14) return;
        this.gotoChests();
      },
    });
    L.add(btn);
    this.openChestsBtn = btn;
    return y + 52 + h + 120;
  }

  // ---------------------------------------------------------------------------
  // Panel de vista previa
  // ---------------------------------------------------------------------------
  buildPanel() {
    const g = this.add.graphics();
    Theme.drawPanel(g, PANEL.x, PANEL.y, PANEL.w, PANEL.h, { radius: 30 });
    // escenario
    g.fillStyle(COLORS.border, 1).fillRoundedRect(STAGE.x - 4, STAGE.y - 4, STAGE.w + 8, STAGE.h + 8, 24);
    g.fillGradientStyle(0x7fd3ff, 0x7fd3ff, 0xd8f3ff, 0xd8f3ff, 1);
    g.fillRect(STAGE.x, STAGE.y, STAGE.w, STAGE.h - 50);
    g.fillStyle(0x8fd06a, 1).fillRoundedRect(STAGE.x, STAGE.y + STAGE.h - 56, STAGE.w, 56, { tl: 0, tr: 0, bl: 20, br: 20 });
    g.fillStyle(0x6fb24c, 1).fillRect(STAGE.x, STAGE.y + STAGE.h - 56, STAGE.w, 8);
    this.stageRays = Celebration.rays(this, PCX, STAGE.y + 120, { r: 200, color: 0xffffff, alpha: 0.22, n: 12 });
    // máscara del escenario para los rayos
    const mk = this.make.graphics({ add: false });
    mk.fillStyle(0xffffff).fillRect(STAGE.x, STAGE.y, STAGE.w, STAGE.h - 56);
    this.stageRays.setMask(mk.createGeometryMask());
    this.shadow = this.add.ellipse(PCX, STAGE.y + STAGE.h - 40, 150, 26, 0x000000, 0.22);

    // selector de pájaro
    this.birdLeft = new Button(this, PANEL.x + 54, 176, { width: 74, height: 62, color: 'blue', drawIcon: 'back', onClick: () => this.cycleBird(-1) });
    this.birdRight = new Button(this, PANEL.x + PANEL.w - 54, 176, { width: 74, height: 62, color: 'blue', drawIcon: 'next', onClick: () => this.cycleBird(1) });
    this.birdLabel = this.add.text(PCX + 22, 176, '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '30px', color: '#2B2D42' }).setOrigin(0.5);
    this.birdIcon = this.add.image(PCX - 70, 176, 'bird_red');
    this.panelLayer = this.add.container(0, 0);
    this.previewLayer = this.add.container(0, 0);
  }

  cycleBird(d) {
    const list = this.ownedBirds();
    const i = Math.max(0, list.indexOf(this.birdId));
    this.setBird(list[(i + d + list.length) % list.length]);
  }

  setBird(id) {
    if (!id || !this.ownedBirds().includes(id)) return false;
    this.birdId = id;
    const cat = getShopCategory(this.cat);
    // las tarjetas dependen del pájaro (equipado / aspectos v1 del pájaro)
    if (cat.kind === 'cosmetic' || cat.kind === 'featured') this.buildGrid();
    else this.selectItem(this.selectedId, { silent: true });
    return true;
  }

  drawBirdPicker() {
    const b = getBird(this.birdId);
    PlaceholderFactory.ensure(this, b.texture);
    this.birdIcon.setTexture(b.texture);
    fitTo(this.birdIcon, 54);
    this.birdLabel.setText(b.name);
    // el selector solo tiene sentido con cosméticos
    const it = this.selected;
    const cos = !it || it.type === 'cosmetic' || !!it.slot;
    const many = this.ownedBirds().length > 1 && cos;
    this.birdLeft.setVisible(many);
    this.birdRight.setVisible(many);
    this.birdIcon.setVisible(cos);
    this.birdLabel.setText(cos ? b.name : '');
  }

  /** Lo que lleva el pájaro de la vista previa probando `item` */
  previewOverride(item) {
    const eq = { ...equippedFor(this.birdId) };
    if (item && item.slot && (!item.birdId || item.birdId === this.birdId)) eq[item.slot] = item.id;
    return eq;
  }

  findItem(id) {
    if (typeof id === 'string' && id.startsWith('lm_')) return ShopOffers.marketItem(id);
    return getCosmetic(id) || [...BIRD_ITEMS, ...POWERUP_ITEMS, ...CHEST_ITEMS].find((i) => i.id === id) || null;
  }

  selectItem(id, { silent = false } = {}) {
    this.selectedId = id;
    const item = id ? this.findItem(id) : null;
    this.selected = item;
    for (const c of this.cards || []) c.setSelected(c.itemId === id);
    this.stopDemo();
    this.panelLayer.removeAll(true);
    this.previewLayer.removeAll(true);
    this.preview = null;
    this.drawBirdPicker();
    if (!item) {
      this.panelLayer.add(Theme.text(this, PCX, 560, 'Elige un artículo', { size: 32, color: '#8A5A2B' }));
      return;
    }
    if (!silent) AudioManager.play('pop', { intensity: 0.3 });
    // 4.0: artículo del Mercado legendario → se enseña su cosmético (o su cofre) y se paga con fragmentos
    const market = item.kind && item.price && item.price.fragments ? item : null;
    const mCos = market && market.cosmetic ? getCosmetic(market.cosmetic) : null;
    const view = mCos || item; // lo que se dibuja y se describe
    const isCos = !!mCos || (!market && (item.type === 'cosmetic' || !!item.slot));
    const stageCy = STAGE.y + STAGE.h - 56 - 74;
    // --- vista previa
    if (isCos || item.type === 'bird') {
      const birdId = item.type === 'bird' ? item.birdId : this.birdId;
      const eq = item.type === 'bird' ? null : this.previewOverride(view);
      const pv = makeCosmeticPreview(this, PCX, stageCy + 6, birdId, eq, 150);
      if (item.type === 'bird' && !Progression.isBirdUnlocked(birdId) && pv.bird) pv.bird.setTint(0xffffff);
      this.previewLayer.add(pv);
      this.preview = pv;
      if (!silent) {
        pv.setScale(0.3);
        this.tweens.add({ targets: pv, scale: 1, duration: 360, ease: 'Back.easeOut' });
      }
    } else {
      const th = makeItemThumb(this, item, 160);
      th.setPosition(PCX, stageCy);
      this.previewLayer.add(th);
      this.tweens.add({ targets: th, y: stageCy - 10, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      if (item.type === 'chest' || (market && market.chest)) this.tweens.add({ targets: th, angle: { from: -4, to: 4 }, duration: 80, yoyo: true, repeat: -1, repeatDelay: 1800, onRepeat: () => th.setAngle(0) });
    }
    // 4.0: vista previa ANIMADA — las estelas y los impactos se demuestran solos al elegirlos
    if (isCos && !silent && (view.slot === 'trail' || view.slot === 'impact')) this.demoTimer = this.time.delayedCall(380, () => this.selected === item && this.tryItem(view));
    // --- información
    const P = this.panelLayer;
    let rarity;
    let name = item.name;
    let kindLabel = '';
    let desc = item.description || '';
    if (isCos) {
      rarity = rarityOf(view);
      kindLabel = (SLOT_INFO[view.slot] || {}).single || 'Cosmético';
      desc = view.description || desc;
      if (view.legacy) {
        kindLabel = `Aspecto de ${getBird(view.birdId).name}`;
        desc = view.overlay ? 'Un accesorio especial y una estela de color.' : 'Un color nuevo para tu pájaro y su estela.';
      }
    } else if (market) {
      rarity = market.chest === 'legend' ? RARITIES.legendary : RARITIES.epic;
      kindLabel = `Cofre · tienes ${Chests.count(market.chest)}`;
    } else if (item.type === 'bird') {
      const b = getBird(item.birdId);
      name = b.name;
      rarity = RARITIES[item.rarity || BIRD_RARITY[b.id] || 'rare'];
      kindLabel = `Pájaro · ${b.abilityName}`;
      desc = b.abilityDesc || b.description || '';
    } else if (item.type === 'powerup') {
      rarity = RARITIES.rare;
      kindLabel = `Potenciador · tienes ${Progression.getInventory()[item.id] || 0}`;
    } else {
      rarity = { wood: RARITIES.common, silver: RARITIES.rare, gold: RARITIES.legendary }[item.chest] || RARITIES.common;
      kindLabel = `Cofre · tienes ${Chests.count(item.chest)}`;
    }
    let y = STAGE.y + STAGE.h + 36;
    const nm = this.add.text(PCX, y, name, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '38px', color: '#2B2D42', stroke: '#FFFFFF', strokeThickness: 5 }).setOrigin(0.5);
    if (nm.width > PANEL.w - 40) nm.setScale((PANEL.w - 40) / nm.width);
    P.add(nm);
    y += 44;
    // pastilla de rareza + tipo
    const pill = this.add.graphics();
    const rt = this.add.text(0, 0, rarity.label, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '22px', color: '#FFFFFF' }).setOrigin(0.5);
    const kt = this.add.text(0, 0, kindLabel, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '22px', color: '#8A5A2B' }).setOrigin(0, 0.5);
    const pw = rt.width + 30;
    const total = pw + 12 + kt.width;
    const px0 = PCX - total / 2;
    pill.fillStyle(rarity.dark, 1).fillRoundedRect(px0, y - 17, pw, 34, 17);
    pill.fillStyle(rarity.color, 1).fillRoundedRect(px0 + 2, y - 15, pw - 4, 30, 15);
    rt.setPosition(px0 + pw / 2, y);
    kt.setPosition(px0 + pw + 12, y);
    P.add([pill, rt, kt]);
    y += 30;
    const dt = this.add.text(PCX, y, desc, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '23px', color: '#5D3A1A', align: 'center', wordWrap: { width: PANEL.w - 60, useAdvancedWrap: true } }).setOrigin(0.5, 0);
    if (dt.height > 64) dt.setScale(64 / dt.height);
    P.add(dt);
    y += dt.displayHeight + 8;
    // origen / nota
    let note = '';
    const wLock = !market && isCos ? ShopOffers.worldLockOf(item.id) : null;
    if (market && !ShopOffers.marketOpen()) note = 'Este puesto se abrirá cuando termines tu aventura.';
    else if (market && market.rotating) note = 'Surtido de la semana: ¡también se vende con monedas en su categoría!';
    else if (market && mCos && !mCos.price) note = 'Exclusivo: solo aquí o en los cofres épicos y legendarios.';
    else if (wLock && !isOwned(item.id)) note = isWorldComplete(wLock) ? `Exclusivo del mundo ${wLock}: ¡ya lo puedes comprar!` : `Exclusivo del mundo ${wLock} (${(getWorld(wLock) || {}).name || ''}): complétalo para comprarlo.`;
    else if (isCos && !item.price && !isOwned(item.id)) note = `Se consigue: ${exclusiveLabel(item)}`;
    else if (isCos && !isOwned(item.id)) note = rewardSourceText(item.id);
    else if (item.type === 'bird' && !Progression.isBirdUnlocked(item.birdId)) {
      const b = getBird(item.birdId);
      const u = b.unlock || {};
      note = u.type === 'worldComplete' ? `Gratis al completar el mundo ${u.value}, ¡o ya con gemas!` : u.type === 'world' ? `Gratis al llegar al mundo ${u.value}, ¡o ya en la Tienda!` : '';
    }
    if (note) {
      const nt = this.add.text(PCX, y, note, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '21px', color: '#C25E00', align: 'center', wordWrap: { width: PANEL.w - 60, useAdvancedWrap: true } }).setOrigin(0.5, 0);
      if (nt.height > 50) nt.setScale(50 / nt.height);
      P.add(nt);
    }
    this.buildActions(item, isCos, market, view);
  }

  /** Botones de acción del panel (abajo) */
  buildActions(item, isCos, market = null, view = item) {
    const P = this.panelLayer;
    const yA = PANEL.y + PANEL.h - 128;
    const yB = PANEL.y + PANEL.h - 46;
    const btn = (x, y, o) => {
      const b = new Button(this, x, y, { height: 74, fontSize: 30, ...o });
      P.add(b);
      return b;
    };
    // Probar (estelas e impactos siempre; el resto hace una animación)
    if (isCos) {
      btn(PANEL.x + PANEL.w - 92, STAGE.y + STAGE.h - 34, { text: 'Probar', width: 150, height: 58, fontSize: 26, color: 'teal', onClick: () => this.tryItem(view) });
    }
    if (market) {
      // Mercado legendario: fragmentos de colección
      if (!ShopOffers.marketOpen()) {
        btn(PCX, yA, { text: 'Cerrado', icon: 'icon_lock', width: 400, color: 'grey', onClick: () => Toast.show(this, 'Este puesto se abrirá cuando termines tu aventura', { color: COLORS.primary, icon: 'icon_lock', size: 28 }) }).setAlpha(0.85);
      } else if (market.owned) {
        btn(PCX, yA, { text: '¡Ya es tuyo!', width: 400, color: 'ok', onClick: () => this.selectCategory(view.slot === 'trail' || view.slot === 'impact' || view.slot === 'aura' ? 'effects' : SLOT_INFO[view.slot] && SLOT_INFO[view.slot].group ? 'accessory' : view.slot) });
      } else {
        const afford = ShopOffers.fragments() >= market.price.fragments;
        btn(PCX, yA, { text: `Cambiar  ${market.price.fragments}`, icon: 'icon_fragment4', width: 400, color: afford ? 'gold' : 'grey', onClick: (b) => this.tryBuy(market, market.price, b) });
      }
      if (market.chest && Chests.count(market.chest)) btn(PCX, yB, { text: `Abrir (${Chests.count(market.chest)})`, width: 400, color: 'ok', fontSize: 26, height: 60, onClick: () => this.gotoChests(market.chest) });
      return;
    }
    if (isCos) {
      const st = this.cosmeticState(item);
      if (st.state === 'buy') {
        const afford = Progression.canAfford(st.price);
        btn(PCX, yA, { text: `Comprar  ${st.price.coins || st.price.gems}`, icon: priceIcon(st.price), width: 400, color: afford ? 'gold' : 'grey', onClick: (b) => this.tryBuy(item, st.price, b) });
      } else if (st.state === 'equipped') {
        btn(PCX, yA, { text: 'Quitar', width: 400, color: 'bad', onClick: () => this.equip(item, false) });
      } else if (st.state === 'owned') {
        btn(PCX, yA, { text: `Equipar a ${getBird(this.birdId).name}`, width: 400, color: 'blue', onClick: () => this.equip(item, true) });
      } else {
        const b = btn(PCX, yA, {
          text: 'Bloqueado',
          icon: 'icon_lock',
          width: 400,
          color: 'grey',
          onClick: () => {
            AudioManager.play('shop_deny');
            Toast.show(this, st.world ? `Completa el mundo ${st.world} para comprarlo` : st.lockText, { color: COLORS.primary, icon: 'icon_lock', size: 28 });
          },
        });
        b.setAlpha(0.85);
      }
      if (isOwned(item.id)) btn(PCX, yB, { text: 'Ver en el álbum', width: 400, color: 'purple', fontSize: 26, height: 60, onClick: () => Transitions.go(this, 'Collection', { tab: 'cosmetics', slot: item.slot }) });
      return;
    }
    if (item.type === 'bird') {
      if (Progression.isBirdUnlocked(item.birdId)) {
        btn(PCX, yA, { text: '¡Ya es tuyo!', width: 400, color: 'ok', onClick: () => Transitions.go(this, 'Collection', { tab: 'birds', birdId: item.birdId }) });
        return;
      }
      const prices = [item.price, item.altPrice].filter(Boolean);
      prices.forEach((p, k) => {
        btn(PCX, prices.length === 2 ? yA - 40 + k * 86 : yA, { text: `Comprar  ${p.coins || p.gems}`, icon: priceIcon(p), width: 400, color: p.gems ? 'purple' : Progression.canAfford(p) ? 'gold' : 'grey', onClick: (b) => this.tryBuy(item, p, b) });
      });
      return;
    }
    btn(PCX, yA, { text: `Comprar  ${item.price.coins || item.price.gems}`, icon: priceIcon(item.price), width: 400, color: item.price.gems ? 'purple' : Progression.canAfford(item.price) ? 'gold' : 'grey', onClick: (b) => this.tryBuy(item, item.price, b) });
    if (item.type === 'chest' && Chests.count(item.chest)) btn(PCX, yB, { text: `Abrir (${Chests.count(item.chest)})`, width: 400, color: 'ok', fontSize: 26, height: 60, onClick: () => this.gotoChests(item.chest) });
  }

  // ---------------------------------------------------------------------------
  // Probar
  // ---------------------------------------------------------------------------
  stopDemo() {
    if (this.demo && this.demo.scene) this.demo.destroy();
    this.demo = null;
    if (this.demoTimer) this.demoTimer.remove(false);
    this.demoTimer = null;
  }

  tryItem(item) {
    this.stopDemo();
    const cx = PCX;
    const cy = STAGE.y + 110;
    if (item.slot === 'trail') {
      this.demo = demoTrail(this, cx, cy, item.id, { width: STAGE.w - 60, height: 150, birdId: this.birdId, depth: 50, r: 26 });
      if (this.preview) this.preview.setVisible(false);
      this.demoTimer = this.time.delayedCall(3600, () => {
        this.stopDemo();
        if (this.preview && this.preview.scene) this.preview.setVisible(true);
      });
    } else if (item.slot === 'impact') {
      const fire = (k) => {
        if (!this.sys.isActive()) return;
        demoImpact(this, cx + (k - 1) * 120, cy + 40 + (k % 2) * 30, item.id, { r: 30, depth: 60, sound: k === 0 });
      };
      fire(0);
      this.time.delayedCall(450, () => fire(1));
      this.time.delayedCall(900, () => fire(2));
    } else if (this.preview) {
      // saltito con destellos para lucir el sombrero / accesorio / aspecto
      const pv = this.preview;
      AudioManager.play('whoosh', { intensity: 0.4 });
      this.tweens.add({ targets: pv, y: pv.y - 70, duration: 280, yoyo: true, ease: 'Quad.easeOut', onYoyo: () => Celebration.sparkles(this, pv.x, pv.y - 20, { n: 18, depth: 60 }) });
      this.tweens.add({ targets: pv, angle: 360, duration: 560, onComplete: () => pv.setAngle(0) });
    }
  }

  // ---------------------------------------------------------------------------
  // Comprar / equipar
  // ---------------------------------------------------------------------------
  equip(item, on) {
    const ok = CosmeticsSystem.equip(this.birdId, item.slot, on ? item.id : null);
    if (!ok) return Toast.show(this, 'No se puede equipar en este pájaro', { color: COLORS.bad });
    AudioManager.play(on ? 'star' : 'click', { intensity: 0.5 });
    const b = getBird(this.birdId);
    Toast.show(this, on ? `${b.name} lleva ahora "${item.name}"` : `${b.name} ya no lleva "${item.name}"`, { color: on ? COLORS.ok : COLORS.primary, icon: b.texture, size: 30 });
    this.refreshCards(item.id);
  }

  /** Reconstruye la rejilla manteniendo el desplazamiento */
  refreshCards(selectId) {
    const pos = this.list.pos;
    this.selectedId = selectId;
    this.buildGrid();
    this.list.scrollTo(pos);
  }

  /** ¿Llega para pagar {coins} | {gems} | {fragments}? */
  canPay(price) {
    if (price && price.fragments) return ShopOffers.fragments() >= price.fragments;
    return Progression.canAfford(price);
  }

  tryBuy(item, price, btn) {
    if (!this.canPay(price)) return this.cantAfford(price, btn);
    const isCos = item.type === 'cosmetic' || !!item.slot;
    const name = item.type === 'bird' ? getBird(item.birdId).name : item.name;
    let icon = priceIcon(price);
    if (item.type === 'bird') icon = getBird(item.birdId).texture;
    else if (item.kind && price.fragments) icon = item.chest ? chestKey(this, item.chest) : 'icon_fragment4';
    else if (item.type === 'chest') icon = chestKey(this, item.chest);
    else if (item.type === 'powerup') icon = item.icon;
    else if (isCos && (item.slot === 'hat' || item.slot === 'accessory' || item.group === 'accessory')) icon = PlaceholderFactory.ensure(this, textureKeyFor(item));
    Modal.confirm(this, {
      title: price.fragments ? '¿Cambiar?' : '¿Comprar?',
      text: price.fragments ? `¿Quieres cambiar ${priceWords(price)} por "${name}"?` : `¿Quieres comprar "${name}" por ${priceWords(price)}?`,
      icon,
      yesText: 'Comprar',
      noText: 'Ahora no',
      yesColor: 'ok',
      ribbonColor: COLORS.primary,
      onYes: () => this.doBuy(item, price),
    });
  }

  doBuy(item, price) {
    // 4.0: Mercado legendario (fragmentos)
    if (item.kind && price && price.fragments) {
      const r = ShopOffers.buyMarket(item.id);
      if (!r.ok) return this.buyFailed(r, price);
      AudioManager.play('shop_buy');
      this.refreshCounters();
      if (r.cosmetic) {
        const cos = getCosmetic(r.cosmetic);
        CosmeticsSystem.equip(this.birdId, cos.slot, cos.id);
        RewardModal.show(this, { title: '¡Tesoro del mercado!', subtitle: `${getBird(this.birdId).name} ya lo lleva puesto.`, items: [{ kind: 'cosmetic', id: cos.id, birdId: this.birdId }], ribbon: rarityOf(cos).color, onClose: () => this.refreshCards(this.selectedId) });
      } else {
        // el cofre se abre aquí mismo, con su animación
        const res = Chests.open(r.chest);
        this.refreshCounters();
        ChestOpening.play(this, { tier: r.chest, rewards: res, onDone: () => this.refreshCards(this.selectedId) });
      }
      return r;
    }
    const isCos = (item.type === 'cosmetic' || !!item.slot) && !item.legacy;
    if (isCos) {
      const r = ShopOffers.buyCosmetic(item.id);
      if (!r.ok) return this.buyFailed(r, price);
      AudioManager.play('shop_buy');
      CosmeticsSystem.equip(this.birdId, item.slot, item.id);
      this.refreshCounters();
      const b = getBird(this.birdId);
      RewardModal.show(this, {
        title: '¡Nuevo cosmético!',
        subtitle: `${b.name} ya lo lleva puesto. ¡Pruébalo en tu próxima partida!`,
        items: [{ kind: 'cosmetic', id: item.id, birdId: this.birdId }],
        ribbon: rarityOf(item).color,
        onClose: () => this.refreshCards(this.selectedId),
      });
      return;
    }
    const useAlt = !!(item.altPrice && price === item.altPrice);
    const r = Progression.buy(item.id, useAlt);
    if (!r.ok) return this.buyFailed(r, price);
    AudioManager.play('shop_buy');
    this.refreshCounters();
    if (item.type === 'bird') {
      const b = getBird(item.birdId);
      RewardModal.show(this, { title: '¡Nuevo pájaro!', subtitle: `${b.name} se une a tu equipo`, items: [{ kind: 'bird', birdId: b.id }], ribbon: COLORS.primary, onClose: () => this.refreshCards(this.selectedId) });
    } else if (item.legacy || item.type === 'skin') {
      RewardModal.show(this, { title: '¡Aspecto nuevo!', subtitle: `${getBird(item.birdId).name} ya lleva "${item.name}"`, items: [{ kind: 'cosmetic', id: item.id }], onClose: () => this.refreshCards(this.selectedId) });
    } else if (item.type === 'chest' && r.chest) {
      const res = Chests.open(r.chest.type);
      this.refreshCounters();
      ChestOpening.play(this, { tier: r.chest.type, rewards: res, onDone: () => this.refreshCards(this.selectedId) });
    } else {
      Celebration.sparkles(this, PCX, STAGE.y + 120, { n: 20, depth: 60 });
      Toast.show(this, `¡Has comprado ${item.name}!`, { color: COLORS.ok, icon: item.icon });
      this.refreshCards(item.id);
    }
  }

  buyFailed(r, price) {
    if (r.reason === 'afford') return this.cantAfford(price);
    if (r.reason === 'world') return Toast.show(this, `Completa el mundo ${r.world} para comprarlo`, { color: COLORS.primary, icon: 'icon_lock', size: 28 });
    if (r.reason === 'closed') return Toast.show(this, 'Este puesto se abrirá cuando termines tu aventura', { color: COLORS.primary, icon: 'icon_lock', size: 28 });
    if (r.reason === 'locked') return Toast.show(this, 'Primero consigue a ese pájaro', { color: COLORS.bad, icon: 'icon_lock' });
    if (r.reason === 'exclusive') return Toast.show(this, 'Este objeto no se vende: ¡se gana jugando!', { color: COLORS.primary, icon: 'icon_lock' });
    return Toast.show(this, '¡Ya lo tienes!', { color: COLORS.ok });
  }

  /** Aviso amable de "no te llega": botón que tiembla, contador en rojo y mensaje */
  cantAfford(price, btn) {
    AudioManager.play('shop_deny');
    if (price && price.fragments) {
      const k = price.fragments - ShopOffers.fragments();
      Toast.show(this, `Te faltan ${k} ${k === 1 ? 'fragmento' : 'fragmentos'}. ¡Salen de los cofres!`, { color: COLORS.bad, icon: 'icon_fragment4', size: 30 });
      if (btn) {
        const x0 = btn.x;
        this.tweens.add({ targets: btn, x: x0 + 12, duration: 50, yoyo: true, repeat: 3, onComplete: () => (btn.x = x0) });
      }
      return;
    }
    const miss = Progression.missing(price);
    const gems = miss.gems > 0;
    const n = gems ? miss.gems : miss.coins;
    Toast.show(this, `Te faltan ${n} ${gems ? (n === 1 ? 'gema' : 'gemas') : n === 1 ? 'moneda' : 'monedas'}. ¡Juega para conseguir más!`, {
      color: COLORS.bad,
      icon: gems ? 'icon_gem' : 'icon_coin',
      size: 30,
    });
    if (btn) {
      const x0 = btn.x;
      this.tweens.add({ targets: btn, x: x0 + 12, duration: 50, yoyo: true, repeat: 3, onComplete: () => (btn.x = x0) });
    }
    const counter = gems ? this.gemCounter : this.topBar.coins;
    if (counter) {
      counter.label.setColor('#FF5A5F');
      this.tweens.add({ targets: counter, scale: 1.15, duration: 120, yoyo: true, repeat: 1, onComplete: () => counter.label.setColor('#2B2D42') });
    }
  }

  update() {
    // cuenta atrás de las ofertas (cada ~segundo)
    if (this.countdown && this.countdown.active && (!this._cdT || this.time.now - this._cdT > 1000)) {
      this._cdT = this.time.now;
      this.countdown.setText(`Nuevas ofertas en ${ShopOffers.refreshText()}`);
    }
  }
}
