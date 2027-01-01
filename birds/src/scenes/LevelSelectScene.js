// Selección de nivel de un mundo: fondo del mundo desenfocado/oscurecido, 10 nodos en un camino
// en "serpiente" (1-5 de izquierda a derecha, 6-10 de vuelta) con 0-3 estrellas y candado.
// Los niveles de jefe se muestran con el Rey Gremlin. Al tocar un nodo se ve su objetivo en el
// panel inferior; JUGAR → Game {worldId, levelIndex, mode:'campaign'}.
// EXPANSIÓN 2.0: cualquier número de niveles (más de 16 → el camino se desplaza arrastrando en horizontal)
// y estilos de nodo por levelKind: normal, special (insignia de estrella), challenge (medalla), boss
// (retrato del jefe de su bossType). Niveles opcionales con cinta "Extra"; secretos sin descubrir con "?".
// 3.0 (agente secrets): NIVELES SECRETOS e indicadores.
//  - Los secretos DESCUBIERTOS del mundo (progression/SecretLevels) cuelgan de una RAMA LATERAL morada a la
//    derecha del camino: nodo con el icono de su tipo, cinta «Secreto», estrellas y «¡Nuevo!» si no se ha
//    jugado. Los no descubiertos no se dibujan, ni se cuentan, ni se nombran.
//  - Indicadores (botón «Leyenda»): PENDIENTE (naranja que late) · COMPLETADO (verde + marca) · TRES
//    ESTRELLAS (aro dorado + corona) · SECRETO DESCUBIERTO (nodo morado de la rama) · AQUÍ HAY ALGO OCULTO
//    (interrogación morada que parpadea sobre un nivel, o un nodo fantasma en la rama): solo aparece si el
//    jugador tiene una PISTA desbloqueada de algo aún sin encontrar (SecretLevels.mystery), y no dice qué
//    es ni cómo se consigue.
//  - Datos de entrada opcionales: {secretId} selecciona ese secreto al entrar.
// 4.0 (agente endgame-hub): mundos 9-12. El fondo del mundo es perezoso (se pide en preload). Con {ascended: true}
//  la pantalla enseña la VERSIÓN ASCENDIDA del mundo (niveles de data/levels/ascended, progreso y estrellas aparte en
//  save.endgame.ascended, se abren en orden) y JUGAR lanza el modo 'ascended'. Un botón arriba a la izquierda cambia
//  entre la versión normal y la ascendida (cerrada hasta completar el mundo). QA: scene.ascended, scene.modeBtn.
// QA: scene.secretNodes [{id, container}], scene.mysteryMarks [levelId], scene.ghostNodes, scene.selectSecret(id),
//     scene.selKind ('level' | 'secret' | 'ghost'), scene.openLegend().
import { GAME_W, GAME_H, COLORS, FONTS, DEPTHS } from '../config/constants.js';
import SaveManager from '../core/SaveManager.js';
import AudioManager from '../core/AudioManager.js';
import { getWorld } from '../data/worlds.js';
import { getBird } from '../data/birds.js';
import { LEVELS_BY_WORLD, isBossLevel, levelKind, isOptionalLevel } from '../data/levels/index.js';
import DragScroll from '../ui/DragScroll.js';
import { ensureChallengeArt } from './ChallengesScene.js';
import { bossTextureForLevel } from '../entities/bosses/index.js';
import Theme from '../ui/Theme.js';
import Panel from '../ui/Panel.js';
import Button from '../ui/Button.js';
import Toast from '../ui/Toast.js';
import Transitions from '../ui/Transitions.js';
import TopBar, { fitImage } from '../ui/TopBar.js';
import SecretLevels from '../progression/SecretLevels.js'; // 3.0
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { isWorldUnlocked, isLevelUnlocked, levelProgress, worldStars, worldMaxStars, firstOpenLevel, isSecretFound, mapSceneFor } from '../ui/MapProgress.js';
import { getAscendedLevel, ascendedIndices } from '../data/levels/index.js'; // 4.0
import Endgame from '../progression/Endgame.js'; // 4.0
import { lazyBg } from '../ui/V4Kit.js'; // 4.0

const NODE_R = 60;
const MAX_FIT_PER_ROW = 8; // más niveles por fila → camino desplazable
const SCROLL_DX = 175;
const BRANCH_W = 280; //  ancho reservado a la rama de niveles secretos
const SECRET_PURPLE = 0x7e57c2;
const SECRET_DARK = 0x311b92;

/** Colores de la cara del nodo por tipo de nivel (cara, sombra) */
const KIND_COLORS = {
  special: [0x26c6b0, 0x15907e],
  challenge: [0xff7043, 0xc63f17],
};

/** Lista legible de tablas: [2,3] → "2 y 3"; [2,3,4] → "2, 3 y 4" */
function tablesText(t = []) {
  if (!t.length) return '';
  if (t.length === 1) return String(t[0]);
  return `${t.slice(0, -1).join(', ')} y ${t[t.length - 1]}`;
}

export default class LevelSelectScene extends Phaser.Scene {
  constructor() {
    super('LevelSelect');
  }

  init(data) {
    this.worldId = Number((data && data.worldId) || 1);
    this.levels = LEVELS_BY_WORLD[this.worldId] || [];
    this.world = getWorld(this.worldId);
    this.wantSecret = (data && data.secretId) || null; // 3.0
    this.selKind = 'level';
    this.selectedSecret = null;
    this.secretNodes = [];
    this.ghostNodes = [];
    this.mysteryMarks = [];
    this.legend = null;
    // 4.0: versión ascendida de un mundo legendario
    this.isEndgame = !!(this.world && this.world.campaign === 2 && this.world.id === this.worldId);
    this.ascended = false;
    this.asc = null;
    if (this.isEndgame && data && data.ascended && Endgame.isAscendedUnlocked(this.worldId) && Endgame.hasAscended(this.worldId)) {
      this.ascended = true;
      this.asc = Endgame.ascended(this.worldId);
      this.ascIdx = ascendedIndices(this.worldId);
      this.levels = this.ascIdx.map((i) => getAscendedLevel(this.worldId, i));
    }
  }

  preload() {
    if (this.isEndgame && this.world.bg) lazyBg(this, this.world.bg);
  }

  // 4.0: progreso de un nodo (campaña o versión ascendida)
  lvUnlocked(i) {
    if (this.ascended) return !!(this.asc.levels[i] && this.asc.levels[i].unlocked);
    return isLevelUnlocked(this.worldId, i);
  }
  lvProg(i) {
    if (this.ascended) {
      const r = this.asc.levels[i];
      return r ? { stars: r.stars, best: r.best, done: r.done } : null;
    }
    return levelProgress(this.worldId, i);
  }
  firstOpen() {
    if (!this.ascended) return firstOpenLevel(this.worldId);
    const at = this.asc.levels.findIndex((l) => l.unlocked && !l.done);
    return at >= 0 ? at : Math.max(0, this.asc.levels.length - 1);
  }

  create() {
    const save = SaveManager.get();
    // si el mundo está bloqueado (acceso directo), volver al mapa
    if (!isWorldUnlocked(this.worldId)) {
      this.time.delayedCall(10, () => this.scene.start(mapSceneFor(this.worldId).scene, { worldId: this.worldId }));
      return;
    }
    this.drawBackground();
    new TopBar(this, {
      title: this.world.name,
      back: mapSceneFor(this.worldId).scene, // 4.0: los mundos 9-12 vuelven al mapa del endgame
      backData: { worldId: this.worldId },
      stars: this.ascended ? `${this.asc.stars}/${this.asc.maxStars}` : `${worldStars(this.worldId)}/${worldMaxStars(this.worldId)}`,
      coins: save.player.coins,
      ribbonColor: this.ascended ? 0x0e8f86 : Phaser.Display.Color.ValueToColor(this.world.color).darken(15).color,
    });
    const allTables = (this.world.tables || []).length >= 10; // 4.0: «Tablas del 2, 3, 4… y 12» no cabe
    const subText = this.ascended
      ? `Mundo ${this.worldId}  ·  Versión ascendida`
      : `Mundo ${this.worldId}  ·  ${allTables ? 'Todas las tablas mezcladas' : `Tablas del ${tablesText(this.world.tables)}`}`;
    const sub = Theme.text(this, GAME_W / 2, 134, subText, {
      size: 30,
      style: 'heading',
      color: '#FFFFFF',
      stroke: '#1b2a49',
      strokeThickness: 7,
    });
    sub.setDepth(DEPTHS.hud).setScrollFactor(0);
    ensureChallengeArt(this);
    // 3.0 (secrets): secretos DESCUBIERTOS de este mundo y marcas «aquí hay algo oculto» (solo con pista)
    for (const k of ['icon_sec_mystery', 'icon_sec_check', 'icon_sec_crown', 'icon_sec_pending', 'fx_sec_glow', 'icon_secret_level']) PlaceholderFactory.ensure(this, k);
    this.secrets = this.ascended ? [] : SecretLevels.list(this.worldId).filter((x) => SecretLevels.isPlayable(x.id));
    this.mystery = this.ascended ? { levels: {}, loose: 0 } : SecretLevels.mystery(this.worldId);
    this.ghostCount = Math.min(2, this.mystery.loose);
    this.hasBranch = this.secrets.length + this.ghostCount > 0;
    const lb = new Button(this, GAME_W - 138, 146, { text: 'Leyenda', width: 220, height: 62, color: [SECRET_PURPLE, 0x4a2f8f], icon: 'icon_hint', iconSize: 40, fontSize: 26, onClick: () => this.openLegend() });
    lb.setDepth(DEPTHS.hud).setScrollFactor(0);
    this.legendBtn = lb;
    if (this.isEndgame) this.makeModeButton();

    this.positions = this.computePositions();
    // EXPANSIÓN 2.0: camino más ancho que la pantalla → desplazamiento horizontal arrastrando
    this.scroller = null;
    if (this.contentW > GAME_W) {
      this.scroller = new DragScroll(this, { axis: 'x', min: 0, max: this.contentW - GAME_W });
      this.makeScrollHint();
    }
    this.drawPath();
    this.nodes = this.levels.map((lv, i) => this.makeNode(lv, i));
    this.makeBranch(); // 3.0: rama lateral de niveles secretos
    this.makeInfoPanel();
    this.select(this.firstOpen(), false);
    if (this.scroller) this.scroller.scrollTo(this.positions[this.selected].x - GAME_W / 2, true);
    if (this.wantSecret && this.secretNodes.some((n) => n.id === this.wantSecret)) this.selectSecret(this.wantSecret, false);

    if (this.input.keyboard) {
      this.input.keyboard.on('keydown-RIGHT', () => this.select(Math.min(this.levels.length - 1, this.selected + 1)));
      this.input.keyboard.on('keydown-LEFT', () => this.select(Math.max(0, this.selected - 1)));
      this.input.keyboard.on('keydown-ENTER', () => this.play());
    }
    Transitions.enter(this);
    AudioManager.playMusic(this.world.music || 'menu');
  }

  drawBackground() {
    const key = this.textures.exists(this.world.bg) ? this.world.bg : 'title_art';
    this.bgKey = key;
    const bg = this.add.image(GAME_W / 2, GAME_H / 2, key).setScrollFactor(0);
    bg.setScale(Math.max(GAME_W / bg.width, GAME_H / bg.height) * 1.06);
    // desenfoque (solo WebGL); en Canvas se queda solo oscurecido
    try {
      if (bg.preFX) bg.preFX.addBlur(1, 2, 2, 1.2);
    } catch (e) {
      /* sin efectos */
    }
    this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, this.ascended ? 0x06313a : 0x0b1630, this.ascended ? 0.5 : 0.42).setScrollFactor(0);
    // viñeta superior para que se lea la barra
    const g = this.add.graphics().setScrollFactor(0);
    g.fillGradientStyle(0x0b1630, 0x0b1630, 0x0b1630, 0x0b1630, 0.55, 0.55, 0, 0);
    g.fillRect(0, 0, GAME_W, 200);
  }

  /** Camino en serpiente: 1-5 →, 6-10 ← (se adapta si hay menos niveles; con más de 16, se desplaza) */
  computePositions() {
    const n = this.levels.length;
    const perRow = Math.ceil(n / 2) || 1;
    // 3.0: con rama de secretos el camino deja sitio a la derecha
    const x0 = this.hasBranch ? 200 : 230;
    let x1 = GAME_W - 230 - (this.hasBranch ? BRANCH_W : 0);
    let dx = perRow > 1 ? (x1 - x0) / (perRow - 1) : 0;
    if (perRow > MAX_FIT_PER_ROW) {
      dx = SCROLL_DX;
      x1 = x0 + dx * (perRow - 1);
    }
    this.contentW = Math.max(GAME_W, x1 + 230 + (this.hasBranch ? BRANCH_W : 0));
    this.rowEndX = x1;
    this.branchX = x1 + 300;
    // con muchos niveles (p.ej. 14-16) el radio se adapta a la separación (v1: 10 niveles → 60)
    this.nodeR = Math.min(NODE_R, Math.floor(dx * 0.36) || NODE_R);
    return this.levels.map((lv, i) => {
      const row = i < perRow ? 0 : 1;
      const k = row === 0 ? i : i - perRow;
      const x = row === 0 ? x0 + k * dx : x1 - k * dx;
      const y = (row === 0 ? 268 : 512) + (k % 2 === 0 ? 0 : 48);
      return new Phaser.Math.Vector2(x, y);
    });
  }

  /** Flechas animadas a los lados que indican que se puede arrastrar el camino */
  makeScrollHint() {
    const mk = (x, dir) => {
      const b = new Button(this, x, 390, { width: 76, height: 96, color: 'primary', drawIcon: dir > 0 ? 'next' : 'back', onClick: () => this.scroller.scrollTo(this.scroller.pos + dir * SCROLL_DX * 4) });
      b.setDepth(DEPTHS.hud);
      return b;
    };
    this.arrowL = mk(48, -1);
    this.arrowR = mk(GAME_W - 48, 1);
    const upd = () => {
      if (!this.arrowL || !this.arrowL.active) return;
      const pos = this.cameras.main.scrollX;
      this.arrowL.setVisible(pos > 10);
      this.arrowR.setVisible(pos < this.scroller.max - 10);
    };
    this.events.on('update', upd);
    this.events.once('shutdown', () => this.events.off('update', upd));
  }

  drawPath() {
    if (this.positions.length < 2) return;
    const pts = [...this.positions];
    // curva de vuelta a la derecha entre filas
    const perRow = Math.ceil(pts.length / 2);
    if (pts.length > perRow) pts.splice(perRow, 0, new Phaser.Math.Vector2((this.rowEndX || GAME_W - 230) + 120, (pts[perRow - 1].y + pts[perRow].y) / 2));
    const curve = new Phaser.Curves.Spline(pts);
    const n = Math.floor(curve.getLength() / 28);
    const g = this.add.graphics();
    for (let i = 0; i <= n; i++) {
      const p = curve.getPoint(i / n);
      g.fillStyle(0x000000, 0.25).fillCircle(p.x, p.y + 4, 8);
      g.fillStyle(COLORS.border, 1).fillCircle(p.x, p.y, 9);
      g.fillStyle(0xfff6e5, 1).fillCircle(p.x, p.y, 6);
    }
  }

  makeNode(lv, i) {
    const p = this.positions[i];
    const unlocked = this.lvUnlocked(i);
    const prog = this.lvProg(i);
    const stars = Math.min(3, (prog && prog.stars) || 0);
    const done = !!(prog && prog.done);
    const boss = isBossLevel(lv);
    const kind = levelKind(lv);
    const kc = KIND_COLORS[kind] || null;
    const secretHidden = !!lv.secret && !isSecretFound(this.worldId, i);
    // EXPANSIÓN 2.0: mundos con más de 10 niveles → nodos algo más pequeños si no caben
    const baseR = this.nodeR || NODE_R;
    const r = boss ? baseR + 16 : baseR;
    const bossTex = bossTextureForLevel(lv);
    const c = this.add.container(p.x, p.y);
    c.idx = i;
    c.unlocked = unlocked;

    // anillo de selección (oculto)
    const sel = this.add.graphics();
    sel.lineStyle(10, 0xffffff, 0.95).strokeCircle(0, 0, r + 18);
    sel.lineStyle(4, COLORS.gold, 1).strokeCircle(0, 0, r + 26);
    sel.setVisible(false);
    c.add(sel);
    c.selRing = sel;

    const g = this.add.graphics();
    const face = !unlocked ? COLORS.grey : boss ? COLORS.enemy : kc ? kc[0] : done ? COLORS.ok : COLORS.primary;
    const dark = !unlocked ? COLORS.greyDark : boss ? 0x5a3a9a : kc ? kc[1] : done ? COLORS.okDark : COLORS.primaryDark;
    g.fillStyle(0x000000, 0.3).fillCircle(0, 10, r + 6);
    g.fillStyle(COLORS.border, 1).fillCircle(0, 0, r + 6);
    g.fillStyle(dark, 1).fillCircle(0, 4, r);
    g.fillStyle(face, 1).fillCircle(0, 0, r - 6);
    g.fillStyle(0xffffff, 0.3).fillEllipse(0, -r * 0.45, r * 1.2, r * 0.45);
    if (stars === 3) g.lineStyle(6, COLORS.gold, 1).strokeCircle(0, 0, r - 2);
    c.add(g);

    if (boss && unlocked && this.textures.exists(bossTex)) {
      const k = fitImage(this.add.image(0, -6, bossTex), r * 1.9);
      c.add(k);
      this.tweens.add({ targets: k, angle: { from: -4, to: 4 }, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      // número en una chapita
      const bg2 = this.add.graphics();
      bg2.fillStyle(COLORS.border, 1).fillCircle(-r + 8, -r + 10, 28);
      bg2.fillStyle(COLORS.gold, 1).fillCircle(-r + 8, -r + 10, 23);
      c.add(bg2);
      c.add(this.add.text(-r + 8, -r + 8, String(i + 1), { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '30px', color: '#5D3A1A' }).setOrigin(0.5));
      const tag = this.add
        .text(0, r - 4, 'JEFE', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '24px', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 6 })
        .setOrigin(0.5);
      c.add(tag);
    } else if (secretHidden && !unlocked) {
      // nivel secreto aún sin descubrir
      c.add(this.add.text(0, -4, '?', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: `${Math.round(r)}px`, color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 8 }).setOrigin(0.5));
    } else if (!unlocked) {
      if (this.textures.exists('icon_lock')) c.add(fitImage(this.add.image(0, -2, 'icon_lock'), r * 1.05));
      if (boss && this.textures.exists(bossTex)) {
        const k = fitImage(this.add.image(r * 0.62, -r * 0.62, bossTex), 56).setTint(0x333344);
        c.add(k);
      }
    } else {
      c.add(
        this.add
          .text(0, -4, String(i + 1), { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '60px', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 9 })
          .setOrigin(0.5),
      );
    }

    // EXPANSIÓN 2.0: insignias de tipo (especial = estrella, desafío = medalla) y cinta "Extra"
    if (!boss && (kind === 'special' || kind === 'challenge')) {
      const bxr = r * 0.74;
      const byr = -r * 0.74;
      const bg3 = this.add.graphics();
      bg3.fillStyle(COLORS.border, 1).fillCircle(bxr, byr, 26);
      bg3.fillStyle(0xffffff, 1).fillCircle(bxr, byr, 22);
      c.add(bg3);
      const icon = kind === 'special' ? 'icon_star' : 'icon_medal_gold';
      if (this.textures.exists(icon)) {
        const im = fitImage(this.add.image(bxr, byr, icon), 36);
        if (!unlocked) im.setTint(0x666677);
        c.add(im);
      }
    }
    if (isOptionalLevel(lv) && !boss) {
      const rg = this.add.graphics();
      rg.fillStyle(COLORS.border, 1).fillRoundedRect(-40, -r - 26, 80, 30, 14);
      rg.fillStyle(0x7e57c2, 1).fillRoundedRect(-37, -r - 23, 74, 24, 12);
      c.add(rg);
      c.add(this.add.text(0, -r - 12, 'Extra', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '18px', color: '#FFFFFF' }).setOrigin(0.5));
    }

    // 3.0 (secrets): indicadores claros de COMPLETADO (marca verde) y TRES ESTRELLAS (corona + aro dorado)
    if (unlocked && stars === 3) {
      const ring = this.add.graphics();
      ring.lineStyle(5, 0xfff3a0, 0.9).strokeCircle(0, 0, r + 9);
      c.add(ring);
      this.tweens.add({ targets: ring, alpha: 0.35, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      if (!isOptionalLevel(lv) || boss) {
        const crown = fitImage(this.add.image(boss ? r * 0.72 : 0, boss ? -r * 0.8 : -r - 10, 'icon_sec_crown'), boss ? 46 : 52);
        c.add(crown);
        c.crown = crown;
      }
    } else if (unlocked && done) {
      const ck = fitImage(this.add.image(boss ? r * 0.8 : -r * 0.74, boss ? -r * 0.62 : -r * 0.74, 'icon_sec_check'), 40);
      c.add(ck);
      c.check = ck;
    }
    // «aquí hay algo oculto»: solo con pista desbloqueada; no dice qué es
    if (this.mystery.levels[lv.id]) {
      const mk = fitImage(this.add.image(r * 0.78, r * 0.5, 'icon_sec_mystery'), 50);
      c.add(mk);
      c.mystery = mk;
      this.mysteryMarks.push(lv.id);
      this.tweens.add({ targets: mk, alpha: { from: 0.5, to: 1 }, angle: { from: -8, to: 8 }, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    // estrellas en arco bajo el nodo
    if (unlocked) {
      for (let s = 0; s < 3; s++) {
        const a = Phaser.Math.DegToRad(90 + (s - 1) * 32);
        const sx = Math.cos(a) * (r + 22);
        const sy = Math.sin(a) * (r + 22) - 2;
        const key = s < stars ? 'icon_star' : 'icon_star_empty';
        if (this.textures.exists(key)) {
          const st = fitImage(this.add.image(sx, sy, key), s === 1 ? 46 : 40);
          st.setAngle((s - 1) * -18);
          c.add(st);
        }
      }
    }

    c.setSize(r * 2 + 30, r * 2 + 40);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => {
      this.tweens.add({ targets: c, scale: 0.92, duration: 70 });
    });
    c.on('pointerout', () => this.tweens.add({ targets: c, scale: c.idx === this.selected ? 1.08 : 1, duration: 120 }));
    c.on('pointerup', () => {
      // EXPANSIÓN 2.0: en el camino desplazable, un arrastre no selecciona
      if (this.scroller && !this.scroller.wasTap()) {
        this.tweens.add({ targets: c, scale: c.idx === this.selected ? 1.08 : 1, duration: 120 });
        return;
      }
      if (!unlocked) {
        AudioManager.play('wrong');
        this.tweens.add({ targets: c, x: p.x + 10, duration: 50, yoyo: true, repeat: 3, onComplete: () => (c.x = p.x) });
      } else AudioManager.play('click');
      // tocar dos veces el mismo nivel desbloqueado = jugar
      if (this.selected === i && unlocked) this.play();
      else this.select(i);
    });

    // entrada
    c.setScale(0).setAlpha(0);
    this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 380, delay: 150 + i * 55, ease: 'Back.easeOut' });
    if (unlocked && !done) {
      // el siguiente nivel por jugar "late" para llamar la atención
      this.time.delayedCall(800, () => this.tweens.add({ targets: g, scale: 1.06, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    }
    return c;
  }

  /** Panel inferior: nombre, objetivo, tablas, pájaros, récord y botón JUGAR */
  makeInfoPanel() {
    const panel = new Panel(this, GAME_W / 2, 768, 1480, 196);
    panel.setDepth(DEPTHS.hud);
    this.info = panel;
    const L = -700;
    this.infoTitle = this.add.text(L + 40, -74, '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '36px', color: '#FF8A00', stroke: '#5D3A1A', strokeThickness: 5 });
    panel.add(this.infoTitle);
    if (this.textures.exists('icon_trophy')) panel.add(fitImage(this.add.image(L + 62, 6, 'icon_trophy'), 46));
    this.infoObj = this.add.text(L + 100, -12, '', {
      fontFamily: FONTS.body,
      fontStyle: 'bold',
      fontSize: '28px',
      color: '#2B2D42',
      wordWrap: { width: 760, useAdvancedWrap: true },
      lineSpacing: -6,
    });
    panel.add(this.infoObj);
    this.infoMeta = this.add.text(L + 40, 52, '', { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '24px', color: '#7a5a3a' });
    panel.add(this.infoMeta);
    // pájaros del nivel
    this.birdIcons = this.add.container(L + 975, -30);
    panel.add(this.birdIcons);
    this.bestText = this.add.text(L + 975, 40, '', { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '24px', color: '#7a5a3a' }).setOrigin(0.5);
    panel.add(this.bestText);
    this.playBtn = new Button(this, 560, -4, { text: 'JUGAR', width: 300, height: 120, color: 'ok', fontSize: 56, drawIcon: 'play', onClick: () => this.play() });
    panel.add(this.playBtn);
    panel.list.forEach((ch) => ch.setScrollFactor && ch.setScrollFactor(0));
    panel.setScrollFactor(0);
    panel.setAlpha(0);
    panel.y += 60;
    this.tweens.add({ targets: panel, alpha: 1, y: 768, duration: 420, delay: 300, ease: 'Back.easeOut' });
  }

  select(i, sound = true) {
    if (i == null || !this.levels[i]) return;
    this.selected = i;
    this.selKind = 'level';
    this.selectedSecret = null;
    for (const sn of [...this.secretNodes, ...this.ghostNodes]) sn.container.selRing.setVisible(false);
    this.nodes.forEach((n) => {
      n.selRing.setVisible(n.idx === i);
      this.tweens.add({ targets: n, scale: n.idx === i ? 1.08 : 1, duration: 160, ease: 'Back.easeOut' });
    });
    const lv = this.levels[i];
    const unlocked = this.lvUnlocked(i);
    const prog = this.lvProg(i);
    this.infoTitle.setText(`Nivel ${lv.ascendedOf || lv.id}${lv.name ? `  ·  ${lv.name}` : ''}`);
    if (this.infoTitle.width > 900) this.infoTitle.setScale(900 / this.infoTitle.width);
    else this.infoTitle.setScale(1);
    const hiddenSecret = !!lv.secret && !isSecretFound(this.worldId, i) && !unlocked;
    this.infoObj.setText(
      unlocked
        ? (lv.objective && lv.objective.text) || 'Derriba a todos los gremlins'
        : hiddenSecret
          ? 'Nivel secreto: encuentra su objeto escondido para abrirlo.'
          : 'Supera el nivel anterior para desbloquear este nivel.',
    );
    // 4.0: objetivos largos (mundos 9-12 y versiones ascendidas) → letra algo menor para que quepan en dos líneas
    this.infoObj.setFontSize(28);
    if (this.infoObj.height > 66) this.infoObj.setFontSize(23);
    if (this.infoObj.height > 66) this.infoObj.setFontSize(20);
    const tables = lv.tables && lv.tables.length ? lv.tables : this.world.tables;
    const kind = levelKind(lv);
    const KIND_TXT = { special: '   ·   ¡Nivel especial!', challenge: '   ·   ¡Nivel desafío!' };
    const tag = (isBossLevel(lv) ? '   ·   ¡Nivel de jefe!' : KIND_TXT[kind] || '') + (this.ascended ? '   ·   Ascendido' : '');
    this.infoMeta.setText(`${tables.length >= 10 ? 'Todas las tablas' : `Tablas del ${tablesText(tables)}`}${tag}${isOptionalLevel(lv) ? '   ·   Extra' : ''}${this.mystery.levels[lv.id] ? '   ·   Aquí hay algo oculto…' : ''}`);
    if (this.infoMeta.width > 900) this.infoMeta.setScale(900 / this.infoMeta.width);
    else this.infoMeta.setScale(1);
    if (sound && this.scroller) this.scroller.scrollTo(this.positions[i].x - GAME_W / 2);
    // iconos de pájaros
    this.birdIcons.removeAll(true);
    const birds = lv.birds || [];
    const step = Math.min(62, 230 / Math.max(1, birds.length - 1));
    birds.forEach((id, k) => {
      const b = getBird(id);
      if (!this.textures.exists(b.texture)) return;
      const im = fitImage(this.add.image((k - (birds.length - 1) / 2) * step, 0, b.texture), 54).setScrollFactor(0);
      this.birdIcons.add(im);
    });
    this.bestText.setText(prog && prog.best ? `Récord: ${prog.best.toLocaleString('es-ES')}` : 'Pájaros del nivel');
    this.playBtn.setEnabled(unlocked);
    if (sound && this.info) this.tweens.add({ targets: this.info, scaleY: { from: 0.96, to: 1 }, duration: 160 });
  }

  // ---------------------------------------------------------------------------
  // 3.0 (secrets): rama lateral de niveles secretos, marcas misteriosas y leyenda
  // ---------------------------------------------------------------------------
  /** Rama morada desde la curva del camino hasta los nodos secretos descubiertos (y los fantasma con pista) */
  makeBranch() {
    if (!this.hasBranch) return;
    const items = [...this.secrets.map((x) => ({ kind: 'secret', s: x })), ...Array.from({ length: this.ghostCount }, () => ({ kind: 'ghost' }))].slice(0, 5);
    const n = items.length;
    const top = n === 2 ? 292 : 272;
    const bottom = n === 2 ? 520 : 544;
    const r = [56, 56, 54, 46, 40, 36][n] || 36;
    const bx = this.branchX;
    const from = new Phaser.Math.Vector2((this.rowEndX || GAME_W - 230) + 120, 414);
    const g = this.add.graphics();
    items.forEach((it, i) => {
      const y = n === 1 ? (top + bottom) / 2 : top + ((bottom - top) * i) / (n - 1);
      const x = n >= 3 ? bx + (i % 2 ? 62 : -50) : bx + (n > 1 && i % 2 ? 30 : 0); // en zigzag para que no se pisen
      // sendero punteado morado
      const curve = new Phaser.Curves.Spline([from, new Phaser.Math.Vector2((from.x + x) / 2, (from.y + y) / 2 + (y < from.y ? -26 : 26)), new Phaser.Math.Vector2(x, y)]);
      const steps = Math.max(3, Math.floor(curve.getLength() / 26));
      for (let k = 1; k < steps; k++) {
        const p = curve.getPoint(k / steps);
        g.fillStyle(0x000000, 0.25).fillCircle(p.x, p.y + 3, 6);
        g.fillStyle(SECRET_DARK, 1).fillCircle(p.x, p.y, 7);
        g.fillStyle(it.kind === 'ghost' ? 0x9c8fd0 : 0xd1b3ff, it.kind === 'ghost' ? 0.6 : 1).fillCircle(p.x, p.y, 4.5);
      }
      if (it.kind === 'secret') this.secretNodes.push({ id: it.s.id, container: this.makeSecretNode(it.s, x, y, r, i) });
      else this.ghostNodes.push({ container: this.makeGhostNode(x, y, Math.min(r, 44), i) });
    });
    // poste indicador en el arranque de la rama
    if (this.textures.exists('icon_route')) {
      const sign = fitImage(this.add.image(from.x + 4, from.y, 'icon_route'), 58);
      this.tweens.add({ targets: sign, angle: { from: -5, to: 5 }, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  makeSecretNode(sv, x, y, r, i) {
    const lv = sv.level;
    const info = SecretLevels.typeInfo(lv);
    const c = this.add.container(x, y);
    c.secretId = sv.id;
    const glow = this.add.image(0, 0, 'fx_sec_glow').setTint(info.color).setBlendMode('ADD');
    glow.setScale((r * 4.2) / glow.width).setAlpha(0.55);
    c.add(glow);
    this.tweens.add({ targets: glow, alpha: 0.25, scale: glow.scale * 1.15, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const sel = this.add.graphics();
    sel.lineStyle(10, 0xffffff, 0.95).strokeCircle(0, 0, r + 18);
    sel.lineStyle(4, COLORS.gold, 1).strokeCircle(0, 0, r + 26);
    sel.setVisible(false);
    c.add(sel);
    c.selRing = sel;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3).fillCircle(0, 10, r + 6);
    g.fillStyle(SECRET_DARK, 1).fillCircle(0, 0, r + 6);
    g.fillStyle(info.dark, 1).fillCircle(0, 4, r);
    g.fillStyle(info.color, 1).fillCircle(0, 0, r - 6);
    g.fillStyle(0xffffff, 0.3).fillEllipse(0, -r * 0.45, r * 1.2, r * 0.45);
    if (sv.stars === 3) g.lineStyle(6, COLORS.gold, 1).strokeCircle(0, 0, r - 2);
    c.add(g);
    c.add(fitImage(this.add.image(0, -2, PlaceholderFactory.ensure(this, info.icon)), r * 1.5));
    // cinta «Secreto» (o «¡Nuevo!» mientras no se haya jugado)
    const isNew = !sv.completed;
    const label = isNew ? '¡Nuevo!' : 'Secreto';
    const rw = isNew ? 104 : 96;
    const rg = this.add.graphics();
    rg.fillStyle(SECRET_DARK, 1).fillRoundedRect(-rw / 2 - 3, -r - 31, rw + 6, 32, 15);
    rg.fillStyle(isNew ? 0xff5a5f : SECRET_PURPLE, 1).fillRoundedRect(-rw / 2, -r - 28, rw, 26, 13);
    c.add(rg);
    c.add(this.add.text(0, -r - 16, label, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '19px', color: '#FFFFFF' }).setOrigin(0.5));
    if (sv.stars === 3) c.add(fitImage(this.add.image(r * 0.74, -r * 0.62, 'icon_sec_crown'), 44));
    else if (sv.completed) c.add(fitImage(this.add.image(-r * 0.78, -r * 0.5, 'icon_sec_check'), 38));
    for (let k = 0; k < 3; k++) {
      const a = Phaser.Math.DegToRad(90 + (k - 1) * 32);
      const st = fitImage(this.add.image(Math.cos(a) * (r + 22), Math.sin(a) * (r + 22) - 2, k < sv.stars ? 'icon_star' : 'icon_star_empty'), k === 1 ? 42 : 36);
      st.setAngle((k - 1) * -18);
      c.add(st);
    }
    c.setSize(r * 2 + 30, r * 2 + 40);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => this.tweens.add({ targets: c, scale: 0.92, duration: 70 }));
    c.on('pointerout', () => this.tweens.add({ targets: c, scale: this.selectedSecret === sv.id ? 1.08 : 1, duration: 120 }));
    c.on('pointerup', () => {
      if (this.scroller && !this.scroller.wasTap()) return;
      AudioManager.play('click');
      if (this.selectedSecret === sv.id) this.play();
      else this.selectSecret(sv.id);
    });
    c.setScale(0).setAlpha(0);
    this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 420, delay: 500 + i * 140, ease: 'Back.easeOut', onStart: () => isNew && AudioManager.play('sec_node') });
    if (isNew) {
      // chispas: «todavía no lo has jugado»
      const sp = this.add.particles(x, y, 'particle_star', { speed: { min: 20, max: 70 }, lifespan: 900, scale: { start: 0.36, end: 0 }, tint: [0xfff59d, 0xd1b3ff], frequency: 260, emitZone: { type: 'edge', source: new Phaser.Geom.Circle(0, 0, r + 8), quantity: 12 } });
      sp.setDepth(1);
    }
    return c;
  }

  /** Nodo fantasma: «aquí hay algo oculto» (con pista, sin revelar nombre, tipo ni condición) */
  makeGhostNode(x, y, r, i) {
    const c = this.add.container(x, y);
    const sel = this.add.graphics();
    sel.lineStyle(8, 0xffffff, 0.8).strokeCircle(0, 0, r + 14);
    sel.setVisible(false);
    c.add(sel);
    c.selRing = sel;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.25).fillCircle(0, 8, r + 4);
    g.fillStyle(SECRET_DARK, 0.85).fillCircle(0, 0, r + 4);
    g.fillStyle(0x4a3a7a, 0.85).fillCircle(0, 0, r - 4);
    c.add(g);
    const mk = fitImage(this.add.image(0, 0, 'icon_sec_mystery'), r * 1.7);
    c.add(mk);
    c.mystery = mk;
    this.tweens.add({ targets: mk, alpha: { from: 0.5, to: 1 }, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: c, y: y - 8, duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 900 });
    c.setSize(r * 2 + 24, r * 2 + 24);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerup', () => {
      if (this.scroller && !this.scroller.wasTap()) return;
      AudioManager.play('sec_mystery');
      this.selectGhost(c);
    });
    c.setScale(0).setAlpha(0);
    this.tweens.add({ targets: c, scale: 1, alpha: 0.9, duration: 420, delay: 700 + i * 140, ease: 'Back.easeOut' });
    return c;
  }

  clearSelection() {
    this.nodes.forEach((n) => {
      n.selRing.setVisible(false);
      this.tweens.add({ targets: n, scale: 1, duration: 160 });
    });
    for (const sn of [...this.secretNodes, ...this.ghostNodes]) {
      sn.container.selRing.setVisible(false);
      this.tweens.add({ targets: sn.container, scale: 1, duration: 160 });
    }
  }

  /** Selecciona un nivel secreto descubierto: su ficha ocupa el panel inferior */
  selectSecret(id, sound = true) {
    const node = this.secretNodes.find((n) => n.id === id);
    const sv = this.secrets.find((x) => x.id === id);
    if (!node || !sv) return false;
    this.clearSelection();
    this.selKind = 'secret';
    this.selectedSecret = id;
    node.container.selRing.setVisible(true);
    this.tweens.add({ targets: node.container, scale: 1.08, duration: 160, ease: 'Back.easeOut' });
    const lv = sv.level;
    const info = SecretLevels.typeInfo(lv);
    this.infoTitle.setText(`Nivel secreto  ·  ${lv.name}`);
    this.infoTitle.setScale(this.infoTitle.width > 900 ? 900 / this.infoTitle.width : 1);
    this.infoObj.setText((lv.objective && lv.objective.text) || lv.description || 'Derriba a todos los gremlins');
    const tables = lv.tables && lv.tables.length ? lv.tables : this.world.tables;
    this.infoMeta.setText(`${info.name}   ·   Tablas del ${tablesText(tables)}${sv.completed ? '' : '   ·   ¡Sin estrenar!'}`);
    this.infoMeta.setScale(this.infoMeta.width > 900 ? 900 / this.infoMeta.width : 1);
    this.birdIcons.removeAll(true);
    const birds = lv.birds || [];
    const step = Math.min(62, 230 / Math.max(1, birds.length - 1));
    birds.forEach((bid, k) => {
      const b = getBird(bid);
      if (!b || !this.textures.exists(b.texture)) return;
      this.birdIcons.add(fitImage(this.add.image((k - (birds.length - 1) / 2) * step, 0, b.texture), 54).setScrollFactor(0));
    });
    this.bestText.setText(sv.best ? `Récord: ${sv.best.toLocaleString('es-ES')}` : 'Pájaros del nivel');
    this.playBtn.setEnabled(true);
    if (sound && this.scroller) this.scroller.scrollTo(node.container.x - GAME_W / 2);
    if (sound && this.info) this.tweens.add({ targets: this.info, scaleY: { from: 0.96, to: 1 }, duration: 160 });
    return true;
  }

  selectGhost(c) {
    this.clearSelection();
    this.selKind = 'ghost';
    this.selectedSecret = null;
    c.selRing.setVisible(true);
    this.infoTitle.setText('Aquí hay algo oculto…').setScale(1);
    this.infoObj.setText('Tus pistas dicen que este mundo esconde un nivel secreto. ¡Sigue explorando para descubrirlo!');
    this.infoMeta.setText('Mira tus pistas en el Álbum, en el Diario del explorador').setScale(1);
    this.birdIcons.removeAll(true);
    this.bestText.setText('');
    this.playBtn.setEnabled(false);
  }

  /** 4.0: botón para cambiar entre la versión normal y la ascendida de un mundo legendario */
  makeModeButton() {
    if (!Endgame.hasAscended(this.worldId)) return;
    const open = Endgame.isAscendedUnlocked(this.worldId);
    PlaceholderFactory.ensure(this, 'mode_ascended');
    const b = new Button(this, 190, 146, {
      text: this.ascended ? 'Normal' : 'Ascendido',
      width: 290,
      height: 62,
      color: this.ascended ? 'primary' : open ? 'teal' : 'grey',
      icon: this.ascended ? null : 'mode_ascended',
      iconSize: 44,
      fontSize: 26,
      onClick: () => {
        if (this.ascended) Transitions.go(this, 'LevelSelect', { worldId: this.worldId });
        else if (open) Transitions.go(this, 'LevelSelect', { worldId: this.worldId, ascended: true });
        else Toast.show(this, 'Vence al jefe de este mundo para abrir su versión ascendida', { icon: 'icon_lock', color: COLORS.enemy });
      },
    });
    b.setDepth(DEPTHS.hud).setScrollFactor(0);
    this.modeBtn = b;
    if (open && !this.ascended && this.asc === null && !Endgame.ascended(this.worldId).done) this.tweens.add({ targets: b, scale: 1.06, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 1200 });
  }

  /** Leyenda de indicadores (ventana) */
  openLegend() {
    if (this.legend) return;
    const root = this.add.container(0, 0).setDepth(DEPTHS.modal).setScrollFactor(0);
    const dim = this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0b1630, 0.6).setScrollFactor(0).setInteractive();
    root.add(dim);
    const panel = new Panel(this, GAME_W / 2, GAME_H / 2 + 20, 1000, 640, { title: 'Leyenda', ribbonColor: SECRET_PURPLE });
    root.add(panel);
    const mini = (y, face, dark, draw) => {
      const g = this.add.graphics();
      g.fillStyle(COLORS.border, 1).fillCircle(-390, y, 40);
      g.fillStyle(dark, 1).fillCircle(-390, y + 3, 35);
      g.fillStyle(face, 1).fillCircle(-390, y, 31);
      g.fillStyle(0xffffff, 0.3).fillEllipse(-390, y - 16, 40, 14);
      panel.add(g);
      if (draw) draw(g);
    };
    const row = (y, title, text) => {
      panel.add(this.add.text(-320, y - 18, title, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '30px', color: '#5D3A1A' }).setOrigin(0, 0.5));
      panel.add(this.add.text(-320, y + 18, text, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '22px', color: '#8A5A2B' }).setOrigin(0, 0.5));
    };
    const ys = [-215, -115, -15, 85, 185];
    mini(ys[0], COLORS.primary, COLORS.primaryDark);
    panel.add(fitImage(this.add.image(-362, ys[0] - 28, 'icon_sec_pending'), 36));
    row(ys[0], 'Pendiente', 'Nivel abierto que todavía no has superado. ¡Late para llamarte!');
    mini(ys[1], COLORS.ok, COLORS.okDark);
    panel.add(fitImage(this.add.image(-418, ys[1] - 28, 'icon_sec_check'), 36));
    row(ys[1], 'Completado', 'Ya lo has superado. Puedes repetirlo para conseguir más estrellas.');
    mini(ys[2], COLORS.ok, COLORS.okDark, (g) => g.lineStyle(5, COLORS.gold, 1).strokeCircle(-390, ys[2], 30));
    panel.add(fitImage(this.add.image(-390, ys[2] - 44, 'icon_sec_crown'), 44));
    row(ys[2], 'Tres estrellas', 'Aro dorado y corona: ¡nivel perfecto!');
    mini(ys[3], SECRET_PURPLE, 0x4a2f8f);
    panel.add(fitImage(this.add.image(-390, ys[3], 'icon_secret_level'), 48));
    row(ys[3], 'Secreto descubierto', 'Un nivel secreto que has encontrado. Cuelga de la rama morada.');
    panel.add(fitImage(this.add.image(-390, ys[4], 'icon_sec_mystery'), 84));
    row(ys[4], 'Aquí hay algo oculto', 'Solo aparece si tienes una pista. ¿Qué será? Explora ese nivel…');
    const close = new Button(this, 0, 272, { text: '¡Entendido!', width: 320, height: 82, color: 'ok', fontSize: 34, onClick: () => this.closeLegend() });
    panel.add(close);
    panel.popIn();
    this.legend = root;
  }

  closeLegend() {
    if (!this.legend) return;
    this.legend.destroy();
    this.legend = null;
  }

  play() {
    if (this.selKind === 'ghost') return;
    if (this.selKind === 'secret' && this.selectedSecret) {
      if (!SecretLevels.isPlayable(this.selectedSecret)) return;
      Transitions.go(this, 'Game', { secretId: this.selectedSecret });
      return;
    }
    const i = this.selected;
    if (!this.lvUnlocked(i)) {
      Toast.show(this, 'Este nivel aún está cerrado', { icon: 'icon_lock', color: COLORS.enemy });
      return;
    }
    if (this.ascended) {
      // 4.0: versión ascendida (modo 'ascended'; progreso aparte)
      Transitions.go(this, 'Game', { worldId: this.worldId, levelIndex: this.ascIdx[i], ascended: true });
      return;
    }
    Transitions.go(this, 'Game', { worldId: this.worldId, levelIndex: i, mode: 'campaign' });
  }
}
