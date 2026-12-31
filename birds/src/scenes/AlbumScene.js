// ÁLBUM 4.0 ('Album') — coleccionario con tarjetas ilustradas, rarezas, siluetas y porcentajes. Dueño: agente `album`.
// Sustituye a la Colección 3.0 (scenes/CollectionScene.js), que queda como «Diario del explorador» (logros,
// secretos, exploración y demostración de habilidades) y sigue siendo alcanzable desde aquí y desde el mapa.
//
// Seis secciones + Premios:
//   birds      pájaros: ilustración, rareza, descripción, habilidad, estadísticas, mundo, cosméticos, fecha
//   bestiary   enemigos 1.0-4.0 y élites: tipo, rareza, habilidades, resistencia, debilidades, mundo, derrotas
//   bosses     jefes: historia, habilidades, fases, victorias, récord, dificultad, recompensas (ficha especial 4.0)
//   cosmetics  todos los cosméticos con filtros por categoría, rareza y estado
//   worlds     mundos 1-12: portada, niveles, estrellas, jefes, enemigos, %, recompensas
//   math       álbum matemático: tablas 2-12, % de aciertos, rachas, operaciones y gráfica por sesiones
//   rewards    recompensas de colección reclamables (data/album.js → ALBUM_REWARDS + las de la colección clásica)
//
// init: {section, id, filter, back, backData}.
// QA: scene.show(section), scene.select(id), scene.setFilter('category'|'rarity'|'state', valor), scene.claim(id),
//     scene.albumState() → {section, selected, cards, built, filters, overall}.
import { GAME_W, COLORS, DEPTHS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import AssetLoader from '../core/AssetLoader.js';
import Album from '../progression/Album.js';
import AlbumCatalog from '../progression/AlbumCatalog.js';
import Endgame from '../progression/Endgame.js';
import WorldRewards from '../progression/WorldRewards.js';
import { initProgression } from '../progression/index.js';
import { getCosmetic } from '../data/cosmetics.js';
import { ALBUM_SECTIONS, REWARDS_TAB, STAT_LABELS, BIRD_EXTRA, DIFFICULTY_LABELS, COSMETIC_CATEGORIES, RARITY_FILTERS, STATE_FILTERS } from '../data/album.js';
import TopBar from '../ui/TopBar.js';
import Button from '../ui/Button.js';
import Theme from '../ui/Theme.js';
import Toast from '../ui/Toast.js';
import Transitions from '../ui/Transitions.js';
import ScrollList from '../ui/shop/ScrollList.js';
import RewardModal from '../ui/shop/RewardModal.js';
import { makeItemThumb } from '../ui/shop/ItemVisual.js';
import { lazyBg, sceneBg, fmtTime } from '../ui/V4Kit.js';
import { hitRect, makeCard, Flow, FilterButton, drawBar, ringMedal, rarityPill, silhouette, sparkle, art, txt, lockIcon, checkIcon, rar, INK, BROWN, SOFT } from '../ui/album/AlbumKit.js';

const TABS = [...ALBUM_SECTIONS, REWARDS_TAB];
const TAB_Y = 176;
const GRID = { x: 30, y: 232, w: 990, h: 648 };
const LIST = { x: 40, y: 302, w: 956, h: 566 };
const DET = { x: 1036, y: 232, w: 536, h: 648 };
const CARD = { w: 220, h: 250, gx: 16, gy: 18, cols: 4, ox: 14, oy: 12 };
const FULL = { x: 30, y: 232, w: 1540, h: 648 };

export default class AlbumScene extends Phaser.Scene {
  constructor() {
    super('Album');
  }

  init(data = {}) {
    const alias = { enemies: 'bestiary', discoveries: 'birds' };
    const s = alias[data.section] || data.section;
    this.section = TABS.some((t) => t.id === s) ? s : 'birds';
    this.startId = data.id != null ? String(data.id) : null;
    this.backTo = data.back || 'Menu';
    this.backData = data.backData || {};
    this.filters = { category: 'all', rarity: 'all', state: 'all', ...(data.filter || {}) };
    this.rewardFilter = null;
    this.selected = {}; // sección → id elegido
    if (this.startId) this.selected[this.section] = this.startId;
  }

  preload() {
    lazyBg(this, 'bg_album');
  }

  create() {
    initProgression(this.game);
    WorldRewards.attachGame(this.game);
    AlbumCatalog.invalidate();
    sceneBg(this, 'bg_album', { dim: 0.5, color: 0x1a0f08 });
    this.topBar = new TopBar(this, { title: 'Álbum', back: () => Transitions.go(this, this.backTo, this.backData), ribbonColor: 0x8d5a34 });
    this.medal = ringMedal(this, GAME_W - 86, 66, 46);
    this.medal.container.setDepth(DEPTHS.hud);
    this.medal.set(AlbumCatalog.overall().pct);
    // Diario del explorador = la Colección clásica (logros, secretos, exploración)
    this.diaryBtn = new Button(this, 322, 66, { text: 'Diario del explorador', width: 300, height: 68, fontSize: 22, color: 'teal', onClick: () => Transitions.go(this, 'Collection', { classic: true, tab: 'discoveries', section: 'resumen' }) }).setDepth(DEPTHS.hud);

    // capas: paneles (0) < listas con desplazamiento (1) < cabeceras, fichas y botones (2) < pestañas (3).
    // Así una tarjeta que ha salido por arriba de la lista nunca tapa un botón.
    this.back = this.add.container(0, 0).setDepth(0);
    this.content = this.add.container(0, 0).setDepth(2);
    this.tabLayer = this.add.container(0, 0).setDepth(3);
    this.cards = new Map();
    this.entries = [];
    this.lists = [];
    this.live = []; // objetos sueltos de la sección (fuera de `content`)
    this.detailLive = [];
    this.filterBtns = [];
    this.show(this.section, { silent: true });

    this.events.once('shutdown', () => this.cleanup());
    Transitions.enter(this);
    AudioManager.playMusic('menu');
    // premios de mundo/jefe pendientes (guardados antiguos), como hacía la Colección
    WorldRewards.checkAll();
    this.time.delayedCall(700, () => WorldRewards.showPending(this));
  }

  cleanup() {
    this.clearSection();
    this.cards.clear();
  }

  // ---------------------------------------------------------------------------
  // Pestañas
  // ---------------------------------------------------------------------------
  buildTabs() {
    const L = this.tabLayer;
    L.removeAll(true);
    const n = TABS.length;
    const gap = 8;
    const w = Math.floor((GAME_W - 60 - gap * (n - 1)) / n);
    const h = 84;
    this.tabZones = {};
    TABS.forEach((t, i) => {
      const x = 30 + w / 2 + i * (w + gap);
      const sel = t.id === this.section;
      const c = this.add.container(x, TAB_Y + (sel ? -4 : 0));
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.3).fillRoundedRect(-w / 2, -h / 2 + 7, w, h, 18);
      g.fillStyle(sel ? 0x5d3a1a : 0x3b2414, 1).fillRoundedRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, 20);
      g.fillStyle(sel ? 0xfff0c2 : 0xe9d3a6, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 17);
      g.fillStyle(t.color, 1).fillRoundedRect(-w / 2, -h / 2, w, sel ? 12 : 8, { tl: 17, tr: 17, bl: 0, br: 0 });
      c.add(g);
      c.add(art(this, -w / 2 + 40, 4, t.icon, 58));
      const claim = t.id === 'rewards' ? AlbumCatalog.claimable() : AlbumCatalog.claimable(t.id);
      const nm = txt(this, -w / 2 + 76, -30, t.name, { size: 21, color: INK, font: 'title' });
      const room = w - 86 - (claim > 0 ? 26 : 0);
      if (nm.width > room) nm.setScale(room / nm.width);
      c.add(nm);
      if (t.id === 'rewards') {
        const all = AlbumCatalog.rewards();
        c.add(txt(this, -w / 2 + 76, 2, `${all.filter((r) => r.claimed).length} de ${all.length}`, { size: 19, color: SOFT }));
      } else {
        const p = AlbumCatalog.progress(t.id);
        const bg = this.add.graphics();
        drawBar(bg, -w / 2 + 76, 4, w - 150, 14, p.pct / 100, t.color);
        c.add(bg);
        c.add(txt(this, w / 2 - 10, -2, `${p.pct} %`, { size: 19, color: INK, font: 'title', ox: 1 }));
        c.add(txt(this, -w / 2 + 76, 20, `${p.got} de ${p.total}`, { size: 16, color: SOFT }));
      }
      if (claim > 0) {
        const b = this.add.container(w / 2 - 12, -h / 2 + 2);
        const bgc = this.add.graphics();
        bgc.fillStyle(0x9c1c22, 1).fillCircle(0, 2, 17);
        bgc.fillStyle(COLORS.bad, 1).fillCircle(0, 0, 17);
        b.add([bgc, txt(this, 0, 0, String(claim), { size: 20, color: '#FFFFFF', font: 'title', ox: 0.5, oy: 0.5 })]);
        const tw = this.tweens.add({ targets: b, scale: 1.18, duration: 420, yoyo: true, repeat: -1 });
        b.once('destroy', () => tw.remove());
        c.add(b);
      }
      const z = hitRect(this, 0, 0, w, h);
      z.on('pointerup', () => {
        if ((this.__modals || 0) > 0 || t.id === this.section) return;
        this.show(t.id);
      });
      c.add(z);
      this.tabZones[t.id] = { x, y: TAB_Y };
      L.add(c);
    });
  }

  // ---------------------------------------------------------------------------
  // Cambio de sección
  // ---------------------------------------------------------------------------
  clearSection() {
    for (const b of this.filterBtns) b.destroy();
    this.filterBtns = [];
    this.clearDetail();
    for (const l of this.lists) l.destroy();
    this.lists = [];
    this.list = null;
    this.rewardList = null;
    for (const o of this.live) if (o && o.scene) o.destroy();
    this.live = [];
    this.cards.clear();
    this.entries = [];
    this.countText = null;
    this.headInfo = null;
    this.rewardsBtn = null;
    if (this.content) this.content.removeAll(true);
    if (this.back) this.back.removeAll(true);
  }

  clearDetail() {
    if (this.detailList) {
      this.detailList.destroy();
      this.detailList = null;
    }
    for (const o of this.detailLive) {
      if (o && o.remove && !o.scene) o.remove(); // tween
      else if (o && o.scene) o.destroy();
    }
    this.detailLive = [];
  }

  /** Cambia de sección (QA: scene.show('math')) */
  show(id, { silent = false, rewardFilter = null } = {}) {
    if (!TABS.some((t) => t.id === id)) return false;
    this.section = id;
    this.rewardFilter = id === 'rewards' ? rewardFilter : null;
    if (!silent) AudioManager.play('album_page');
    this.clearSection();
    this.buildTabs();
    if (id === 'math') this.buildMath();
    else if (id === 'rewards') this.buildRewards();
    else this.buildGrid();
    this.tweens.killTweensOf(this.content);
    this.content.setAlpha(0);
    this.tweens.add({ targets: this.content, alpha: 1, duration: 180 });
    this.medal.set(AlbumCatalog.overall().pct, false);
    return true;
  }

  panel(r, fill = 0xfff6e5) {
    const g = this.add.graphics();
    Theme.drawPanel(g, r.x, r.y, r.w, r.h, { fill, border: 0x5d3a1a, radius: 24, borderWidth: 6, shadow: 8 });
    this.back.add(g);
    return g;
  }

  // ---------------------------------------------------------------------------
  // Secciones con tarjetas
  // ---------------------------------------------------------------------------
  currentEntries() {
    if (this.section === 'cosmetics') return AlbumCatalog.entries('cosmetics', this.filters);
    return AlbumCatalog.entries(this.section);
  }

  buildGrid() {
    const sec = ALBUM_SECTIONS.find((s) => s.id === this.section);
    this.panel(GRID, 0xf6e6c4);
    this.panel(DET);
    // cabecera
    const p = AlbumCatalog.progress(sec.id);
    const hx = GRID.x + 22;
    const title = txt(this, hx, GRID.y + 16, sec.name, { size: 30, color: INK, font: 'title' });
    this.content.add(title);
    const cosm = sec.id === 'cosmetics';
    const info = sec.id === 'worlds' ? `${p.got} de ${p.total} completados · ${p.pct} %` : `${p.got} de ${p.total} ${sec.word} · ${p.pct} %`;
    this.headInfo = txt(this, hx + title.width + 16, GRID.y + 24, info, { size: 20, color: SOFT });
    this.content.add(this.headInfo);
    if (!cosm) {
      const bg = this.add.graphics();
      const bx = this.headInfo.x + this.headInfo.width + 18;
      drawBar(bg, bx, GRID.y + 28, Math.max(60, GRID.x + GRID.w - 200 - bx), 16, p.pct / 100, sec.color);
      this.content.add(bg);
    } else {
      // cosméticos: título + recuento debajo, y los tres filtros (tipo, rareza, estado)
      this.headInfo.setVisible(false);
      title.setY(GRID.y + 6);
      this.countText = txt(this, hx, GRID.y + 42, '', { size: 17, color: SOFT });
      this.content.add(this.countText);
      const mk = (i, key, label, options, width = 190) => {
        const b = new FilterButton(this, GRID.x + 226 + width / 2 + i * (width + 8), GRID.y + 36, { label, options, width, value: this.filters[key], onChange: (v) => this.setFilter(key, v) });
        this.content.add(b.c);
        this.filterBtns.push(b);
        b.key = key;
      };
      mk(0, 'category', 'Tipo', COSMETIC_CATEGORIES);
      mk(1, 'rarity', 'Rareza', RARITY_FILTERS);
      mk(2, 'state', 'Estado', STATE_FILTERS);
    }
    // botón de premios de la sección
    const nClaim = AlbumCatalog.claimable(sec.id);
    const rb = new Button(this, GRID.x + GRID.w - 96, GRID.y + 36, { text: nClaim ? `Premios (${nClaim})` : 'Premios', width: 164, height: 50, fontSize: 20, color: nClaim ? 'gold' : 'purple', onClick: () => this.show('rewards', { rewardFilter: sec.id }) });
    this.content.add(rb);
    this.rewardsBtn = rb;

    this.list = new ScrollList(this, { ...LIST, barColor: 0x8d5a34, depth: 1 });
    this.lists.push(this.list);
    this.fillGrid();
    if (sec.id === 'worlds') this.loadCovers();
  }

  fillGrid() {
    const list = this.list;
    list.content.removeAll(true);
    this.cards.clear();
    this.entries = this.currentEntries();
    const n = this.entries.length;
    const rows = Math.ceil(n / CARD.cols);
    list.setContentHeight(CARD.oy * 2 + rows * (CARD.h + CARD.gy));
    list.scrollTo(0);
    this._lastPos = -1;
    if (this.countText) {
      const got = this.entries.filter((e) => e.got).length;
      const p = AlbumCatalog.progress('cosmetics');
      this.countText.setText(`${got} de ${n} · total ${p.pct} %`);
    }
    if (!n) {
      const t = txt(this, LIST.w / 2, 200, 'No hay nada con estos filtros.\nPrueba a cambiarlos.', { size: 26, color: SOFT, align: 'center', ox: 0.5 });
      list.content.add(t);
      this.showEmptyDetail();
      return;
    }
    // elegido: el recordado, el primero conseguido o el primero
    const want = this.selected[this.section];
    let idx = this.entries.findIndex((e) => e.id === want);
    if (idx < 0) idx = Math.max(0, this.entries.findIndex((e) => e.got));
    if (want && idx >= 0) {
      const row = Math.floor(idx / CARD.cols);
      list.scrollTo(Math.max(0, CARD.oy + row * (CARD.h + CARD.gy) - 60));
    }
    this.ensureRows();
    this.select(this.entries[idx].id, { silent: true });
  }

  cardPos(i) {
    const col = i % CARD.cols;
    const row = Math.floor(i / CARD.cols);
    return { x: CARD.ox + CARD.w / 2 + col * (CARD.w + CARD.gx), y: CARD.oy + CARD.h / 2 + row * (CARD.h + CARD.gy) };
  }

  /** Carga perezosa: solo se construyen las tarjetas de las filas visibles (y una de margen) */
  ensureRows() {
    const list = this.list;
    if (!list || !this.entries.length) return;
    const rowH = CARD.h + CARD.gy;
    const first = Math.max(0, Math.floor((list.pos - CARD.oy) / rowH) - 1);
    const last = Math.floor((list.pos + LIST.h) / rowH) + 1;
    const from = first * CARD.cols;
    const to = Math.min(this.entries.length, (last + 1) * CARD.cols);
    let made = 0;
    for (let i = from; i < to; i++) {
      const e = this.entries[i];
      if (this.cards.has(e.id)) continue;
      const c = makeCard(this, this.cardEntry(e), { w: CARD.w, h: CARD.h, list, onTap: (en) => this.select(en.id) });
      const pos = this.cardPos(i);
      c.setPosition(pos.x, pos.y);
      c.setSelected(this.selected[this.section] === e.id);
      list.content.add(c);
      this.cards.set(e.id, c);
      c.setAlpha(0);
      this.tweens.add({ targets: c, alpha: 1, duration: 160, delay: (made % 8) * 18 });
      made++;
    }
  }

  cardEntry(e) {
    if (e.kind !== 'worlds') return e;
    // portadas perezosas de los mundos 9-12: mientras no estén cargadas se usa un fondo ya cargado
    const cover = this.textures.exists(e.cover) ? e.cover : 'bg_world8';
    return { ...e, cover };
  }

  loadCovers() {
    if (!Endgame.isUnlocked()) return;
    const keys = this.entries.filter((e) => e.endgame && !this.textures.exists(e.cover)).map((e) => e.cover);
    if (!keys.length) return;
    AssetLoader.ensure(this, keys).then(() => {
      if (!this.sys.isActive() || this.section !== 'worlds') return;
      for (const e of this.entries) {
        const c = this.cards.get(e.id);
        if (c && e.endgame && c.coverKey !== e.cover && this.textures.exists(e.cover)) {
          c.destroy();
          this.cards.delete(e.id);
        }
      }
      this.ensureRows();
      const cur = this.cards.get(this.selected.worlds);
      if (cur) cur.setSelected(true);
      if (this.entries.some((e) => e.id === this.selected.worlds && e.endgame)) this.showDetail(this.entries.find((e) => e.id === this.selected.worlds));
    });
  }

  update() {
    if (this.list && this.list.pos !== this._lastPos) {
      this._lastPos = this.list.pos;
      this.ensureRows();
      this.cull(this.list, CARD.h);
    }
    if (this.rewardList && this.rewardList.pos !== this._lastRewardPos) {
      this._lastRewardPos = this.rewardList.pos;
      this.cull(this.rewardList, 104, true);
    }
  }

  /** Lo que queda fuera de la ventana de una lista no se dibuja (la máscara lo taparía, pero costaría igual) */
  cull(list, h, top = false) {
    const v = list.view;
    for (const ch of list.content.list) {
      const y0 = ch.y - (top ? 0 : h / 2) - list.pos;
      ch.visible = y0 + h > -20 && y0 < v.h + 20;
    }
  }

  /** Filtros de cosméticos (QA: scene.setFilter('rarity', 'epic')) */
  setFilter(key, value) {
    if (!(key in this.filters)) return false;
    this.filters[key] = value;
    const b = this.filterBtns.find((x) => x.key === key);
    if (b && b.value !== value) b.set(value, true);
    if (this.section === 'cosmetics' && this.list) this.fillGrid();
    return true;
  }

  /** Elige una ficha (QA: scene.select('yellow')) */
  select(id, { silent = false } = {}) {
    const e = this.entries.find((x) => x.id === String(id));
    if (!e) return false;
    const prev = this.cards.get(this.selected[this.section]);
    if (prev) prev.setSelected(false);
    this.selected[this.section] = e.id;
    const c = this.cards.get(e.id);
    if (c) {
      c.setSelected(true);
      if (!silent) this.tweens.add({ targets: c, scale: 1.06, duration: 90, yoyo: true });
    }
    if (!silent) AudioManager.play(e.got ? 'album_card' : 'click');
    if (e.got && e.isNew) {
      Album.markSeen(e.kind, e.id);
      e.isNew = false;
      if (c) c.clearNew();
    }
    this.showDetail(e);
    return true;
  }

  // ---------------------------------------------------------------------------
  // Ficha (panel derecho)
  // ---------------------------------------------------------------------------
  dAdd(o) {
    this.content.add(o);
    this.detailLive.push(o);
    return o;
  }

  showEmptyDetail() {
    this.clearDetail();
    this.dAdd(txt(this, DET.x + DET.w / 2, DET.y + 300, 'Elige una tarjeta\npara ver su ficha', { size: 26, color: SOFT, align: 'center', ox: 0.5 }));
  }

  /** Cabecera de la ficha: ilustración grande, nombre y rareza. Devuelve la y donde empieza el cuerpo. */
  detailHead(e, { known = e.got, title = null, pillExtra = '', pillLabel = null, big = 176 } = {}) {
    const r = rar(e.rarity);
    const cx = DET.x + DET.w / 2;
    const top = DET.y + 14;
    const ah = 196;
    const g = this.dAdd(this.add.graphics());
    g.fillStyle(known ? r.dark : 0x111827, 1).fillRoundedRect(DET.x + 14, top, DET.w - 28, ah, 18);
    g.fillStyle(known ? r.color : 0x2a3550, 1).fillRoundedRect(DET.x + 18, top + 4, DET.w - 36, ah - 8, 15);
    g.fillStyle(known ? r.glow : 0x4a5a80, known ? 0.5 : 0.35).fillCircle(cx, top + ah / 2, 92);
    const special = known && (e.special || e.rarity === 'legendary');
    if (special) {
      // rayos giratorios y destellos: fichas legendarias
      const rays = this.dAdd(this.add.graphics());
      rays.setPosition(cx, top + ah / 2);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        rays.fillStyle(0xfff1a8, i % 2 ? 0.28 : 0.16);
        rays.fillTriangle(0, 0, Math.cos(a - 0.11) * 250, Math.sin(a - 0.11) * 250, Math.cos(a + 0.11) * 250, Math.sin(a + 0.11) * 250);
      }
      const mask = this.make.graphics({ add: false });
      mask.fillStyle(0xffffff).fillRoundedRect(DET.x + 18, top + 4, DET.w - 36, ah - 8, 15);
      rays.setMask(mask.createGeometryMask());
      this.detailLive.push(mask);
      this.detailLive.push(this.tweens.add({ targets: rays, angle: 360, duration: 16000, repeat: -1 }));
      if (e.special) {
        const fr = this.dAdd(this.add.graphics());
        fr.lineStyle(5, 0xffd54f, 1).strokeRoundedRect(DET.x + 11, top - 3, DET.w - 22, ah + 6, 20);
        fr.lineStyle(2, 0x7a4a00, 1).strokeRoundedRect(DET.x + 7, top - 7, DET.w - 14, ah + 14, 23);
        const box = this.dAdd(this.add.container(0, 0));
        sparkle(this, box, DET.x + 16, top, 0xffffff, 14, 0);
        sparkle(this, box, DET.x + DET.w - 16, top, 0xfff1a8, 14, 500);
        sparkle(this, box, DET.x + 16, top + ah, 0xfff1a8, 12, 900);
        sparkle(this, box, DET.x + DET.w - 16, top + ah, 0xffffff, 12, 300);
      }
    }
    let pic;
    if (e.kind === 'cosmetics') {
      pic = e.secret ? lockIcon(this, 0, 0, 3) : makeItemThumb(this, e.item, big);
      pic.setPosition(cx, top + ah / 2);
      if (!known) pic.setAlpha(0.55);
    } else if (e.kind === 'worlds') {
      const key = this.textures.exists(e.cover) ? e.cover : 'bg_world8';
      pic = this.add.image(cx, top + ah / 2, key);
      const src = pic.texture.getSourceImage();
      const sc = Math.max((DET.w - 44) / src.width, (ah - 16) / src.height);
      pic.setScale(sc);
      const cw = (DET.w - 44) / sc;
      const ch = (ah - 16) / sc;
      pic.setCrop((src.width - cw) / 2, (src.height - ch) / 2, cw, ch);
      if (!known) pic.setTint(0x10182c);
    } else {
      pic = art(this, cx, top + ah / 2, e.texture, big);
      if (!known) silhouette(pic);
    }
    this.dAdd(pic);
    if (e.kind !== 'worlds') {
      const by = pic.y;
      this.detailLive.push(this.tweens.add({ targets: pic, y: by - 7, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
      pic.setScale(pic.scaleX * 0.7, pic.scaleY * 0.7);
      this.detailLive.push(this.tweens.add({ targets: pic, scaleX: pic.scaleX / 0.7, scaleY: pic.scaleY / 0.7, duration: 260, ease: 'Back.easeOut' }));
    }
    if (!known) this.dAdd(lockIcon(this, DET.x + DET.w - 48, top + 36, 1.3));
    const name = this.dAdd(txt(this, cx, top + ah + 8, title || (known || e.visible ? e.name : '???'), { size: 30, color: INK, font: 'title', ox: 0.5, align: 'center' }));
    if (name.width > DET.w - 40) name.setScale((DET.w - 40) / name.width);
    const pill = this.dAdd(rarityPill(this, cx, top + ah + 62, e.rarity, pillExtra, pillLabel));
    if (pill.pillW > DET.w - 40) pill.setScale((DET.w - 40) / pill.pillW);
    return top + ah + 86;
  }

  /** Cuerpo con desplazamiento + botones de abajo */
  detailBody(y0, build, buttons = []) {
    const bottom = DET.y + DET.h - 14 - (buttons.length ? 66 : 0);
    const view = { x: DET.x + 22, y: y0, w: DET.w - 58, h: bottom - y0 };
    const list = new ScrollList(this, { ...view, barColor: 0x8d5a34, depth: 1 });
    this.detailList = list;
    const flow = new Flow(this, list.content, view.w);
    flow.gap(2);
    build(flow);
    list.setContentHeight(flow.y + 8);
    const n = buttons.length;
    buttons.forEach((b, i) => {
      const bw = (DET.w - 36 - (n - 1) * 12) / n;
      const btn = new Button(this, DET.x + 18 + bw / 2 + i * (bw + 12), DET.y + DET.h - 44, { text: b.text, width: bw, height: 58, fontSize: b.text.length > 16 ? 19 : 22, color: b.color || 'primary', onClick: b.onClick });
      this.dAdd(btn);
    });
    return flow;
  }

  showDetail(e) {
    this.clearDetail();
    if (!e) return this.showEmptyDetail();
    const fn = { birds: this.detailBird, enemies: this.detailEnemy, bosses: this.detailBoss, cosmetics: this.detailCosmetic, worlds: this.detailWorld }[e.kind];
    if (fn) fn.call(this, e);
    return true;
  }

  lockedBody(e, what, extra) {
    const y = this.detailHead(e, { known: false });
    this.detailBody(y, (f) => {
      f.para(what, { color: INK });
      f.heading('Pista');
      f.para(e.hint);
      if (extra) extra(f);
    });
  }

  detailBird(e) {
    const b = e.bird;
    const ex = BIRD_EXTRA[b.id] || {};
    if (!e.got) {
      return this.lockedBody(e, 'Una silueta misteriosa… Todavía no has conseguido este pájaro.', (f) => {
        f.heading('Rareza');
        f.para(rar(e.rarity).label, { color: INK });
      });
    }
    const y = this.detailHead(e, { pillExtra: e.nick });
    this.detailBody(
      y,
      (f) => {
        f.para(b.description, { color: INK });
        f.heading(`Habilidad: ${b.abilityName || 'Especial'}`);
        f.para(b.abilityDesc || ex.ability || b.description);
        if (b.tip) f.para(`Consejo: ${b.tip}`, { color: SOFT });
        f.heading('Estadísticas');
        for (const s of STAT_LABELS) f.bar(s.label, ((b.stats || {})[s.id] || 0) / 5, s.color, `${(b.stats || {})[s.id] || 0} de 5`);
        f.gap(4).heading('Datos');
        f.kv('Mundo', e.world);
        f.kv('Cosméticos', `${e.cosmetics.got} de ${e.cosmetics.total}`);
        f.kv('Conseguido el', e.date ? Album.fmtDate(e.date) : 'Hace mucho');
        if (e.fact) f.gap(4).para(e.fact, { color: SOFT });
      },
      [
        { text: 'Vestidor', color: 'purple', onClick: () => Transitions.go(this, 'Wardrobe', { birdId: b.id, back: 'Album', backData: { section: 'birds', id: b.id } }) },
        { text: 'Ver habilidad', color: 'blue', onClick: () => Transitions.go(this, 'Collection', { classic: true, tab: 'birds', birdId: b.id }) },
      ]
    );
  }

  detailEnemy(e) {
    if (!e.got) return this.lockedBody(e, 'Todavía no te has cruzado con este enemigo. Cuando aparezca en una partida, quedará apuntado aquí.');
    const y = this.detailHead(e, { pillExtra: e.type });
    this.detailBody(y, (f) => {
      f.para(e.description, { color: INK });
      if (e.abilities.length) f.heading('Habilidades').bullets(e.abilities);
      f.heading('Resistencia');
      f.pips(e.resistance.text, e.resistance.level, 5, `${e.resistance.hp} de vida`);
      if (e.weaknesses.length) f.heading('Debilidades').bullets(e.weaknesses, { dot: 0x2ecc71 });
      f.heading('Datos');
      f.kv('Procede de', e.worldText);
      f.kv('Veces derrotado', e.kills);
      for (const v of e.variants) f.kv(`Versión ${v.label.toLowerCase()}`, `${v.kills} ${v.kills === 1 ? 'vez' : 'veces'}`);
      if (e.date) f.kv('Descubierto el', Album.fmtDate(e.date));
    });
  }

  detailBoss(e) {
    if (!e.got) {
      return this.lockedBody(e, 'Un jefe temible te espera… Derrótalo para descubrir su ficha.', (f) => {
        f.heading('Dificultad');
        f.pips(DIFFICULTY_LABELS[e.difficulty] || '', e.difficulty, 5);
      });
    }
    const y = this.detailHead(e, { pillExtra: e.sub, big: 186 });
    this.detailBody(y, (f) => {
      if (e.special) f.para('JEFE LEGENDARIO', { color: '#B36B00', font: 'title' });
      f.heading('Historia').para(e.story, { color: INK });
      if (e.abilities.length) f.heading('Habilidades').bullets(e.abilities);
      if (e.phases.length) {
        f.heading('Fases del combate');
        e.phases.forEach((p, i) => f.kv(`Fase ${i + 1}`, p));
        const extra = e.extraPhases.slice(e.phases.length);
        extra.forEach((p, i) => f.kv(`Fase ${e.phases.length + i + 1} (${e.extraPhasesLabel})`, p, '#8A3D00'));
      }
      if (e.weaknesses.length) f.heading('Debilidades').bullets(e.weaknesses, { dot: 0x2ecc71 });
      f.heading('Tu historial');
      f.kv('Victorias', e.wins);
      f.kv('Récord de tiempo', e.bestTime ? fmtTime(e.bestTime) : 'Sin medir todavía');
      if (e.variants.legendary) f.kv('Victorias legendarias', e.variants.legendary);
      if (e.variants.ascended) f.kv('Victorias ascendidas', e.variants.ascended);
      f.pips('Dificultad', e.difficulty, 5, DIFFICULTY_LABELS[e.difficulty] || '');
      if (e.worldText) f.kv('Dónde', e.worldText);
      if (e.date) f.kv('Primera victoria', Album.fmtDate(e.date));
      if (e.rewards.length) {
        f.gap(4).heading('Recompensas');
        for (const r of e.rewards) f.item(this.rewardThumb(r, 50), r.name, r.got ? 'Conseguida' : 'Todavía no la tienes', r.got);
      }
    });
  }

  rewardThumb(r, size) {
    if (r.item) return makeItemThumb(this, r.item, size);
    if (r.texture) return art(this, 0, 0, r.texture, size);
    return art(this, 0, 0, 'icon_trophy4', size);
  }

  detailCosmetic(e) {
    const it = e.item;
    const y = this.detailHead(e, { known: e.got, pillExtra: e.category.label === 'Todas' ? '' : e.category.label, title: e.name });
    const buttons = [];
    if (e.got) buttons.push({ text: 'Probar en el Vestidor', color: 'purple', onClick: () => Transitions.go(this, 'Wardrobe', { slot: it.slot, back: 'Album', backData: { section: 'cosmetics', id: it.id, filter: this.filters } }) });
    else if (it.price && !e.secret) buttons.push({ text: 'Ir a la Tienda', color: 'gold', onClick: () => Transitions.go(this, 'Shop', { tab: it.legacy ? 'skin' : it.group || it.slot, item: it.id, birdId: it.birdId || undefined, back: 'Album', backData: { section: 'cosmetics', id: it.id } }) });
    this.detailBody(
      y,
      (f) => {
        f.para(e.description || 'Un cosmético para tu pájaro.', { color: INK });
        f.heading('Datos');
        f.kv('Categoría', e.category.label === 'Todas' ? e.sub : e.category.label);
        f.kv('Rareza', rar(e.rarity).label);
        if (it.birdId) f.kv('Solo para', (AlbumCatalog.entry('birds', it.birdId) || {}).name || it.birdId);
        if (e.got) f.kv('Conseguido el', e.date ? Album.fmtDate(e.date) : 'Hace mucho');
        else {
          f.heading('Cómo se consigue');
          f.para(e.how ? e.how.text : 'Sigue jugando para conseguirlo.');
        }
        if (e.exclusive && e.got) f.kv('Origen', e.exclusive);
      },
      buttons
    );
  }

  detailWorld(e) {
    if (!e.got) return this.lockedBody(e, 'Un mundo legendario que aún no has descubierto.');
    const w = e.world;
    const y = this.detailHead(e, { pillLabel: e.endgame ? 'Mundo legendario' : 'Primera campaña', pillExtra: e.complete ? 'Completado' : e.unlocked ? 'En curso' : 'Cerrado', title: `${w.id}. ${w.name}` });
    this.detailBody(y, (f) => {
      if (e.motto) f.para(e.motto, { color: '#B5651D', font: 'title' });
      f.para(e.description, { color: INK });
      f.heading(`Progreso: ${e.percent} %`);
      f.bar('Niveles', e.levels.total ? e.levels.done / e.levels.total : 0, 0x3a8ee6, `${e.levels.done} de ${e.levels.total}`);
      f.bar('Estrellas', e.stars.max ? e.stars.got / e.stars.max : 0, 0xffb300, `${e.stars.got} de ${e.stars.max}`);
      if (e.bosses.total) f.bar('Jefes', e.bosses.got / e.bosses.total, 0xc62828, `${e.bosses.got} de ${e.bosses.total}`);
      if (e.enemies.total) f.bar('Enemigos', e.enemies.got / e.enemies.total, 0x7e57c2, `${e.enemies.got} de ${e.enemies.total}`);
      f.gap(4).heading('Datos');
      if (e.tables.length) f.kv('Tablas', e.tables.length >= 11 ? 'Todas, del 2 al 12' : e.tables.join(', '));
      if (e.date) f.kv('Completado el', Album.fmtDate(e.date));
      if (e.rewards.length) {
        f.gap(4).heading('Recompensas');
        for (const r of e.rewards) f.item(this.rewardThumb(r, 50), r.name || 'Premio', r.got ? 'Conseguida' : r.how || '', !!r.got);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Álbum matemático
  // ---------------------------------------------------------------------------
  buildMath() {
    this.panel(FULL);
    const C = this.content;
    const add = (o) => (C.add(o), o);
    const m = AlbumCatalog.math();
    const p = AlbumCatalog.progress('math');
    const x0 = FULL.x + 26;
    add(txt(this, x0, FULL.y + 16, 'Álbum matemático', { size: 30, color: INK, font: 'title' }));
    add(txt(this, x0 + 290, FULL.y + 24, `${p.got} de 11 tablas dominadas · ${p.pct} %`, { size: 20, color: SOFT }));
    const nClaim = AlbumCatalog.claimable('math');
    add(new Button(this, FULL.x + FULL.w - 104, FULL.y + 38, { text: nClaim ? `Premios (${nClaim})` : 'Premios', width: 164, height: 50, fontSize: 20, color: nClaim ? 'gold' : 'purple', onClick: () => this.show('rewards', { rewardFilter: 'math' }) }));

    // fichas de tabla (2-12)
    const TW = 196;
    const TH = 158;
    const cols = 4;
    m.tables
      .filter((t) => t.table >= 2)
      .forEach((t, i) => {
        const cx = x0 + TW / 2 + (i % cols) * (TW + 12);
        const cy = FULL.y + 76 + TH / 2 + Math.floor(i / cols) * (TH + 12);
        const g = add(this.add.graphics());
        const state = t.mastered ? 'done' : t.total ? 'going' : 'none';
        const col = { done: [0xb36b00, 0xffc93c, 0xfff6d8], going: [0x1f5aa6, 0x3a8ee6, 0xeaf4ff], none: [0x6b7075, 0x9aa0a6, 0xeeeeee] }[state];
        g.fillStyle(0x000000, 0.22).fillRoundedRect(cx - TW / 2, cy - TH / 2 + 6, TW, TH, 16);
        g.fillStyle(col[0], 1).fillRoundedRect(cx - TW / 2, cy - TH / 2, TW, TH, 16);
        g.fillStyle(col[1], 1).fillRoundedRect(cx - TW / 2 + 3, cy - TH / 2 + 3, TW - 6, TH - 6, 14);
        g.fillStyle(col[2], 1).fillRoundedRect(cx - TW / 2 + 8, cy - TH / 2 + 44, TW - 16, TH - 52, 10);
        add(txt(this, cx, cy - TH / 2 + 24, `Tabla del ${t.table}`, { size: 22, color: '#FFFFFF', font: 'title', stroke: `#${col[0].toString(16).padStart(6, '0')}`, strokeThickness: 5, ox: 0.5, oy: 0.5 }));
        add(txt(this, cx, cy + 2, t.total ? `${Math.round(t.pct * 100)} %` : 'Sin jugar', { size: t.total ? 34 : 22, color: INK, font: 'title', ox: 0.5, oy: 0.5 }));
        const bg = add(this.add.graphics());
        drawBar(bg, cx - TW / 2 + 18, cy + 24, TW - 36, 14, t.pct, t.mastered ? 0xffb300 : 0x2ecc71);
        const label = t.mastered ? '¡Dominada!' : t.total ? `${t.c} aciertos de ${t.total}` : 'Pendiente';
        add(txt(this, cx, cy + 56, label, { size: 17, color: t.mastered ? '#B36B00' : SOFT, font: t.mastered ? 'title' : 'body', ox: 0.5, oy: 0.5 }));
        if (t.mastered) {
          add(art(this, cx + TW / 2 - 22, cy - TH / 2 + 22, 'icon_star', 36));
          const box = add(this.add.container(0, 0));
          sparkle(this, box, cx - TW / 2 + 20, cy - TH / 2 + 60, 0xffffff, 9, i * 120);
        }
      });
    // tarjeta 12ª: explicación
    const ex = x0 + TW / 2 + 3 * (TW + 12);
    const ey = FULL.y + 76 + TH / 2 + 2 * (TH + 12);
    const eg = add(this.add.graphics());
    eg.fillStyle(0xf3e7d0, 1).fillRoundedRect(ex - TW / 2, ey - TH / 2, TW, TH, 16);
    add(txt(this, ex, ey, 'Una tabla se domina con 20 respuestas y 9 de cada 10 aciertos.', { size: 17, color: BROWN, wrap: TW - 24, align: 'center', ox: 0.5, oy: 0.5 }));
    add(txt(this, x0, FULL.y + FULL.h - 44, m.pending.length ? `Pendientes: tablas del ${m.pending.join(', ')}.` : '¡Todas las tablas dominadas!', { size: 19, color: SOFT, wrap: 830 }));

    // derecha: datos y gráfica
    const rx = FULL.x + 876;
    const rw = FULL.w - 876 - 26;
    const stats = [
      ['Operaciones', String(m.operations), 0x3a8ee6],
      ['Aciertos', m.operations ? `${Math.round(m.accuracy * 100)} %` : 'Sin datos', 0x2ecc71],
      ['Récord de racha', String(m.bestStreak), 0xff8a00],
      ['Factor oculto', `${m.hidden.c} de ${m.hidden.c + m.hidden.w}`, 0x9c4dff],
    ];
    const sw = (rw - 12) / 2;
    stats.forEach(([label, value, color], i) => {
      const sx = rx + (i % 2) * (sw + 12);
      const sy = FULL.y + 76 + Math.floor(i / 2) * 92;
      const g = add(this.add.graphics());
      g.fillStyle(color, 1).fillRoundedRect(sx, sy, sw, 80, 14);
      g.fillStyle(0xffffff, 0.92).fillRoundedRect(sx + 4, sy + 4, sw - 8, 72, 11);
      add(txt(this, sx + 16, sy + 10, label, { size: 18, color: SOFT }));
      add(txt(this, sx + 16, sy + 32, value, { size: value.length > 7 ? 24 : 32, color: INK, font: 'title' }));
    });
    this.drawChart(rx, FULL.y + 268, rw, FULL.h - 268 - 22, m.sessions);
  }

  /** Evolución del aprendizaje: una barra por sesión (día jugado) con el % de aciertos y una línea de tendencia */
  drawChart(x, y, w, h, sessions) {
    const C = this.content;
    const add = (o) => (C.add(o), o);
    const g = add(this.add.graphics());
    g.fillStyle(0xf3e7d0, 1).fillRoundedRect(x, y, w, h, 16);
    add(txt(this, x + 16, y + 10, 'Tu evolución', { size: 22, color: INK, font: 'title' }));
    const total = sessions.reduce((a, s) => a + s.total, 0);
    add(txt(this, x + w - 16, y + 14, sessions.length ? `aciertos por sesión · ${sessions.length} ${sessions.length === 1 ? 'sesión' : 'sesiones'} · ${total} operaciones` : 'aciertos por sesión', { size: 17, color: SOFT, ox: 1 }));
    const px = x + 62;
    const py = y + 52;
    const pw = w - 84;
    const ph = h - 88;
    // ejes y guías
    for (const v of [0, 50, 100]) {
      const gy = py + ph - (ph * v) / 100;
      g.lineStyle(2, 0x8a5a2b, v === 0 ? 0.7 : 0.22).lineBetween(px, gy, px + pw, gy);
      add(txt(this, px - 8, gy, `${v} %`, { size: 16, color: SOFT, ox: 1, oy: 0.5 }));
    }
    if (!sessions.length) {
      add(txt(this, px + pw / 2, py + ph / 2, 'Juega unas partidas y aquí verás\ncómo vas mejorando día a día.', { size: 21, color: SOFT, align: 'center', ox: 0.5, oy: 0.5 }));
      return;
    }
    const n = sessions.length;
    const step = pw / Math.max(n, 6);
    const bw = Math.min(46, step * 0.62);
    const pts = [];
    sessions.forEach((s, i) => {
      const cx = px + step * (i + 0.5);
      const bh = Math.max(4, ph * s.pct);
      const col = s.pct >= 0.9 ? 0xffb300 : s.pct >= 0.7 ? 0x2ecc71 : 0x3a8ee6;
      g.fillStyle(col, 1).fillRoundedRect(cx - bw / 2, py + ph - bh, bw, bh, { tl: 8, tr: 8, bl: 0, br: 0 });
      g.fillStyle(0xffffff, 0.3).fillRect(cx - bw / 2 + 4, py + ph - bh + 4, 6, Math.max(0, bh - 8));
      pts.push({ x: cx, y: py + ph - bh });
      if (n <= 8 || i % 2 === (n - 1) % 2) add(txt(this, cx, py + ph + 6, s.label, { size: 15, color: SOFT, ox: 0.5 }));
      if (n <= 10) add(txt(this, cx, py + ph - bh - 4, `${Math.round(s.pct * 100)}`, { size: 15, color: INK, ox: 0.5, oy: 1 }));
    });
    if (pts.length > 1) {
      g.lineStyle(4, 0x5d3a1a, 0.85).beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      g.strokePath();
      for (const p of pts) g.fillStyle(0xffffff, 1).fillCircle(p.x, p.y, 6).lineStyle(3, 0x5d3a1a, 1).strokeCircle(p.x, p.y, 6);
    }
  }

  // ---------------------------------------------------------------------------
  // Premios de colección
  // ---------------------------------------------------------------------------
  buildRewards() {
    this.panel(FULL, 0xf6e6c4);
    const C = this.content;
    const add = (o) => (C.add(o), o);
    const all = AlbumCatalog.rewards();
    const filter = this.rewardFilter;
    let list = filter ? all.filter((r) => r.section === filter) : all;
    const rank = (r) => (r.done && !r.claimed ? 0 : r.claimed ? 2 : 1);
    list = [...list].sort((a, b) => rank(a) - rank(b) || b.frac - a.frac);
    const sec = filter && ALBUM_SECTIONS.find((s) => s.id === filter);
    add(txt(this, FULL.x + 26, FULL.y + 16, sec ? `Premios: ${sec.name}` : 'Premios de colección', { size: 30, color: INK, font: 'title' }));
    add(txt(this, FULL.x + 26, FULL.y + 52, `${list.filter((r) => r.claimed).length} de ${list.length} reclamados · completa colecciones y reclama aquí tus recompensas`, { size: 18, color: SOFT }));
    if (filter) add(new Button(this, FULL.x + FULL.w - 240, FULL.y + 38, { text: 'Ver todos', width: 180, height: 50, fontSize: 20, color: 'blue', onClick: () => this.show('rewards') }));
    if (sec) add(new Button(this, FULL.x + FULL.w - 96, FULL.y + 38, { text: 'Volver', width: 150, height: 50, fontSize: 20, color: 'purple', onClick: () => this.show(sec.id) }));

    const view = { x: FULL.x + 16, y: FULL.y + 82, w: FULL.w - 52, h: FULL.h - 98 };
    const sl = new ScrollList(this, { ...view, barColor: 0x8d5a34, depth: 1 });
    this.lists.push(sl);
    this.rewardRows = {};
    const RH = 104;
    list.forEach((r, i) => {
      const y = 6 + i * (RH + 10);
      const row = this.add.container(0, y);
      const g = this.add.graphics();
      const ready = r.done && !r.claimed;
      g.fillStyle(0x000000, 0.18).fillRoundedRect(4, 6, view.w - 8, RH, 16);
      g.fillStyle(ready ? 0xb36b00 : 0x8d5a34, 1).fillRoundedRect(4, 0, view.w - 8, RH, 16);
      g.fillStyle(r.claimed ? 0xe4f3e0 : ready ? 0xfff0b8 : 0xfffaf0, 1).fillRoundedRect(7, 3, view.w - 14, RH - 6, 14);
      row.add(g);
      const s = ALBUM_SECTIONS.find((x) => x.id === r.section);
      row.add(art(this, 56, RH / 2, s ? s.icon : r.section === 'diary' ? 'icon_route' : 'icon_trophy4', 64));
      const nm = txt(this, 104, 14, r.name, { size: 24, color: INK, font: 'title' });
      if (nm.width > 470) nm.setScale(470 / nm.width);
      row.add(nm);
      const ds = txt(this, 104, 46, r.text, { size: 18, color: SOFT });
      if (ds.width > 470) ds.setScale(470 / ds.width);
      row.add(ds);
      const bg = this.add.graphics();
      drawBar(bg, 104, 76, 380, 14, r.frac, r.claimed ? 0x9aa0a6 : ready ? 0xffb300 : 0x2ecc71);
      row.add(bg);
      row.add(txt(this, 494, 82, r.goal && r.goal.pct ? `${r.cur} % de ${r.target} %` : `${r.cur} de ${r.target}`, { size: 17, color: INK, oy: 0.5 }));
      // qué da
      r.items.slice(0, 4).forEach((it, k) => {
        const ix = 660 + k * 150;
        let th;
        if (it.kind === 'cosmetic') th = makeItemThumb(this, getCosmetic(it.id), 58);
        else th = art(this, 0, 0, it.kind === 'gems' ? 'icon_gem' : it.kind === 'coins' ? 'icon_coin' : it.icon, 54);
        th.setPosition(ix, 40);
        row.add(th);
        const label = it.kind === 'cosmetic' ? (getCosmetic(it.id) || {}).name : it.kind === 'gems' ? `${it.n} gemas` : it.kind === 'coins' ? `${it.n} monedas` : it.text;
        const lt = txt(this, ix, 74, label || '', { size: 16, color: BROWN, ox: 0.5 });
        if (lt.width > 144) lt.setScale(144 / lt.width);
        row.add(lt);
      });
      // estado / botón
      const bx = view.w - 118;
      if (r.claimed) {
        row.add(checkIcon(this, bx - 62, RH / 2, 1.1));
        row.add(txt(this, bx - 38, RH / 2, 'Reclamado', { size: 21, color: '#1E9E54', font: 'title', oy: 0.5 }));
      } else if (ready) {
        const btn = new Button(this, bx, RH / 2, { text: 'Reclamar', width: 190, height: 66, fontSize: 25, color: 'ok', onClick: () => sl.canTap(this.input.activePointer) && this.claim(r.id) });
        row.add(btn);
        const tw = this.tweens.add({ targets: btn, scale: 1.05, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        btn.once('destroy', () => tw.remove());
      } else {
        row.add(lockIcon(this, bx - 66, RH / 2 + 2, 1));
        row.add(txt(this, bx - 40, RH / 2, 'En curso', { size: 21, color: SOFT, font: 'title', oy: 0.5 }));
      }
      sl.content.add(row);
      this.rewardRows[r.id] = row;
    });
    sl.setContentHeight(12 + list.length * (RH + 10));
    this.rewardList = sl;
    this._lastRewardPos = -1;
  }

  /** Reclama una recompensa de colección y enseña la ventana de premio (QA: scene.claim('alb_birds_4')) */
  claim(id) {
    AlbumCatalog.invalidate();
    const g = AlbumCatalog.claimReward(id);
    if (!g) {
      Toast.show(this, 'Todavía no puedes reclamar este premio.', { color: COLORS.primary });
      return false;
    }
    AudioManager.play('album_claim');
    const filter = this.rewardFilter;
    const after = () => {
      if (!this.sys.isActive()) return;
      this.medal.set(AlbumCatalog.overall().pct);
      if (this.section === 'rewards') this.show('rewards', { silent: true, rewardFilter: filter });
      else this.show(this.section, { silent: true });
    };
    RewardModal.show(this, { title: g.title, subtitle: g.subtitle, items: g.items, ribbon: 0xd99a10, onClose: after });
    return true;
  }

  /** Estado para QA */
  albumState() {
    return {
      section: this.section,
      selected: this.selected[this.section] || null,
      cards: this.entries.length,
      built: this.cards.size,
      got: this.entries.filter((e) => e.got).length,
      filters: { ...this.filters },
      rewardFilter: this.rewardFilter,
      overall: AlbumCatalog.overall().pct,
      scroll: this.list ? this.list.pos : 0,
      scrollMax: this.list ? this.list.max : 0,
      detailScrollMax: this.detailList ? this.detailList.max : 0,
    };
  }
}
