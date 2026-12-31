// PERFIL ('Profile') — 4.0, agente `profile-ranks`. Entrada: { tab: 'summary' | 'ranks' | 'titles' | 'frames' }.
// Izquierda: tarjeta del jugador (avatar vestido dentro de su marco, nombre, título equipado, emblema de rango, nivel
// y barra de experiencia, camino al siguiente rango). Derecha, cuatro pestañas:
//   Resumen   niveles, estrellas, enemigos, jefes, cosméticos, pájaros, colecciones y récords (torre, supervivencia,
//             racha, mejor puntuación…) + pájaros favoritos
//   Rangos    los ocho rangos de endgame con el progreso de CADA objetivo (habilidad / constancia / aprendizaje) y
//             sus recompensas
//   Títulos   selector de título (los conseguidos se equipan; los demás dicen cómo se ganan)
//   Marcos    selector de marco y de avatar (y pájaros favoritos)
// Al entrar se celebran, si las hay, la subida de rango y la subida de nivel pendientes (Ranks.pendingCelebration,
// Profile.pendingLevelUp).
// QA: scene.setTab(id), scene.pickTitle(id), scene.pickFrame(id), scene.pickAvatar(id), scene.cycle('title'|'frame'|'avatar').
import { GAME_W, GAME_H, COLORS, DEPTHS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import SaveManager from '../core/SaveManager.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import Profile from '../progression/Profile.js';
import Ranks from '../progression/Ranks.js';
import Endgame from '../progression/Endgame.js';
import { levelUpReward } from '../progression/Progression.js';
import { BIRDS, getBird } from '../data/birds.js';
import { getFrame, getRank, getTitle, RANKS, OBJECTIVE_KINDS, RARITY_HEX } from '../data/profile.js';
import { getEndgameBoss } from '../data/endgameBosses.js';
import TopBar from '../ui/TopBar.js';
import Button from '../ui/Button.js';
import Theme from '../ui/Theme.js';
import Toast from '../ui/Toast.js';
import Modal from '../ui/Modal.js';
import Transitions from '../ui/Transitions.js';
import { makeCosmeticPreview } from '../ui/CosmeticRenderer.js';
import { lazyBg, sceneBg, card, pic, fmtTime } from '../ui/V4Kit.js';

const TABS = [
  { id: 'summary', name: 'Resumen' },
  { id: 'ranks', name: 'Rangos' },
  { id: 'titles', name: 'Títulos' },
  { id: 'frames', name: 'Marcos' },
];
/** Sin spoilers (auditoría 4.0): títulos y marcos del endgame que aún no se tienen se enseñan como «???» */
const MYSTERY = 'Un misterio te espera al final de tu aventura…';
const SECRET_GROUPS = ['endgame', 'challenge', 'rank'];
const veil = (t) => (t.owned || Endgame.isUnlocked() || !(SECRET_GROUPS.includes(t.group) || (t.auto && ['rank', 'boss'].includes(t.auto.type) && String(t.id).startsWith('frame_'))) ? t : { ...t, name: '???', description: MYSTERY, veiled: true });
const PX = 630; // panel derecho
const PW = 930;
const PY = 200;
const PH = 660;
const INK = '#2B2D42';
const BROWN = '#5D3A1A';
const SOFT = '#8A5A2B';

export default class ProfileScene extends Phaser.Scene {
  constructor() {
    super('Profile');
  }

  init(data = {}) {
    this.tab = TABS.some((t) => t.id === data.tab) ? data.tab : 'summary';
    this.rankSel = null;
    this.titleSel = null;
    this.frameSel = null;
  }

  preload() {
    lazyBg(this, 'bg_album');
  }

  create() {
    sceneBg(this, 'bg_album', { dim: 0.5 });
    new TopBar(this, { title: 'Perfil', back: 'Menu', ribbonColor: COLORS.blueDark });
    Ranks.check({ silent: true });
    Profile.check({ silent: true });
    this.layer = this.add.container(0, 0);
    this.draw();
    Transitions.enter(this);
    AudioManager.playMusic('menu');
    this.time.delayedCall(450, () => this.celebrate());
  }

  // ---------------------------------------------------------------------------------------------------------------
  draw() {
    const L = this.layer;
    L.removeAll(true);
    this.add_ = (o) => (L.add(o), o);
    this.drawPlayer();
    this.drawTabs();
    this.add_(card(this, PX + PW / 2, PY + PH / 2, PW, PH));
    if (this.tab === 'ranks') this.drawRanks();
    else if (this.tab === 'titles') this.drawTitles();
    else if (this.tab === 'frames') this.drawFrames();
    else this.drawSummary();
  }

  text(x, y, str, o = {}) {
    const t = Theme.text(this, x, y, str, o);
    if (o.left) t.setOrigin(0, 0.5);
    if (o.right) t.setOrigin(1, 0.5);
    if (o.maxW && t.width > o.maxW) t.setScale(o.maxW / t.width);
    return this.add_(t);
  }

  /** Zona pulsable invisible */
  hit(x, y, w, h, fn) {
    const z = this.add.rectangle(x, y, w, h, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
    z.on('pointerup', () => {
      if (this.__modals) return;
      fn();
    });
    return this.add_(z);
  }

  bar(x, y, w, h, frac, color = 0x2ecc71) {
    const g = this.add_(this.add.graphics());
    g.fillStyle(0x5d3a1a, 1).fillRoundedRect(x, y, w, h, h / 2);
    g.fillStyle(0xe8dcc6, 1).fillRoundedRect(x + 3, y + 3, w - 6, h - 6, (h - 6) / 2);
    const f = Math.max(0, Math.min(1, frac));
    if (f > 0) g.fillStyle(color, 1).fillRoundedRect(x + 3, y + 3, Math.max(h - 6, (w - 6) * f), h - 6, (h - 6) / 2);
    return g;
  }

  // ---- tarjeta del jugador ------------------------------------------------------------------------------------------
  drawPlayer() {
    const s = Profile.summary();
    const cx = 320;
    this.add_(card(this, cx, 495, 560, 730));
    // avatar dentro de su marco
    const g = this.add_(this.add.graphics());
    g.fillStyle(0x5d3a1a, 1).fillCircle(cx, 300, 112);
    g.fillStyle(0x9fd8ff, 1).fillCircle(cx, 300, 105);
    g.fillStyle(0xffffff, 0.35).fillEllipse(cx, 255, 150, 60);
    this.add_(makeCosmeticPreview(this, cx, 308, s.avatar, null, 150));
    if (s.frame && getFrame(s.frame)) this.add_(pic(this, cx, 300, s.frame, 300));
    const rank = getRank(s.rank);
    if (rank) {
      const em = this.add_(pic(this, cx + 190, 205, rank.texture, 118));
      this.tweens.add({ targets: em, y: 199, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    this.text(cx, 468, s.name, { size: 40, style: 'heading', color: INK, maxW: 500 });
    const t = getTitle(s.title);
    this.text(cx, 512, t ? t.name : 'Sin título', { size: 26, style: 'heading', color: t ? RARITY_HEX[t.rarity] || '#7E57C2' : '#9AA0A6', maxW: 500 });
    // nivel y experiencia
    this.text(60, 566, `Nivel ${s.level}`, { size: 30, style: 'heading', color: '#C25E00', left: true });
    this.text(580, 566, `${s.xp} / ${s.xpNeeded} XP`, { size: 22, color: BROWN, right: true });
    this.bar(60, 588, 520, 30, s.xpFrac, 0xffc93c);
    // rango y camino al siguiente
    const next = Ranks.next();
    if (!Ranks.isOpen()) {
      // sin spoilers: nada de «endgame» hasta que se abre
      this.text(cx, 660, 'Rango: ???', { size: 24, style: 'heading', color: SOFT });
      this.text(cx, 696, MYSTERY, { size: 19, color: '#9AA0A6', maxW: 500 });
    } else {
      this.text(60, 652, rank ? `Rango ${rank.name}` : 'Aún sin rango', { size: 26, style: 'heading', color: rank ? INK : SOFT, left: true });
      if (next) {
        this.text(580, 652, `${next.name}: ${next.done} / ${next.total}`, { size: 20, color: BROWN, right: true });
        this.bar(60, 674, 520, 24, next.frac, next.color);
      } else this.text(580, 652, '¡Rango máximo!', { size: 20, color: '#D98A00', right: true });
    }
    this.add_(new Button(this, 185, 780, { text: 'Vestidor', width: 240, height: 76, fontSize: 28, color: 'primary', fixed: false, onClick: () => Transitions.go(this, 'Wardrobe', { birdId: s.avatar, back: 'Profile' }) }));
    this.add_(
      new Button(this, 455, 780, {
        text: Endgame.isUnlocked() ? 'Desafíos' : '???',
        width: 240,
        height: 76,
        fontSize: 28,
        color: 'gold',
        fixed: false,
        onClick: () => (Endgame.isUnlocked() ? Transitions.go(this, 'LegendaryChallenges', { back: 'Profile' }) : Toast.show(this, MYSTERY, { color: COLORS.primary })),
      }),
    );
  }

  drawTabs() {
    const w = 218;
    TABS.forEach((t, i) => {
      const on = t.id === this.tab;
      this.add_(new Button(this, PX + w / 2 + 6 + i * (w + 12), 152, { text: t.name, width: w, height: 64, fontSize: 26, color: on ? 'blue' : 'grey', fixed: false, onClick: () => this.setTab(t.id) }));
    });
  }

  setTab(id) {
    if (!TABS.some((t) => t.id === id)) return false;
    this.tab = id;
    this.draw();
    return true;
  }

  // ---- RESUMEN ------------------------------------------------------------------------------------------------------
  drawSummary() {
    const st = Profile.stats();
    const rc = Profile.records();
    const s = Profile.summary();
    const col = (x, title, rows) => {
      this.text(x + 215, PY + 44, title, { size: 30, style: 'heading', color: INK });
      rows.forEach(([k, v], i) => {
        const y = PY + 98 + i * 52;
        if (i % 2 === 0) this.add_(this.add.graphics()).fillStyle(0x5d3a1a, 0.06).fillRoundedRect(x, y - 23, 430, 46, 12);
        this.text(x + 14, y, k, { size: 22, color: BROWN, left: true, maxW: 260 });
        this.text(x + 416, y, String(v), { size: 24, style: 'heading', color: INK, right: true, maxW: 190 });
      });
    };
    const stars2 = st.campaign2Stars || st.ascendedStars ? `${st.stars} (${st.campaign2Stars} legendarias${st.ascendedStars ? `, ${st.ascendedStars} ascendidas` : ''})` : String(st.stars);
    col(PX + 26, 'Tu aventura', [
      ['Niveles completados', st.levelsDone + st.secretsDone],
      ['Estrellas', stars2],
      ['Enemigos derrotados', st.kills],
      ['Jefes vencidos', st.bosses],
      ['Cosméticos obtenidos', `${st.cosmetics} / ${st.cosmeticsTotal}`],
      ['Pájaros', `${st.birds} / ${st.birdsTotal}`],
      ['Colecciones completadas', `${rc.collectionsDone} / ${rc.collectionsTotal}`],
      ['Títulos y marcos', `${st.titles} y ${st.frames}`],
    ]);
    const lair = rc.lairBest ? `${fmtTime(rc.lairBest.time)} (${((getEndgameBoss(rc.lairBest.id) || {}).name || '').replace(/^(EL|LA) /i, '')})` : 'Sin récord';
    col(PX + 474, 'Tus récords', [
      ['Mejor puntuación', rc.bestScore ? `${rc.bestScore.toLocaleString('es-ES')}` : '0'],
      ['Mejor racha de aciertos', rc.bestStreak],
      ['Aciertos', `${st.correct} (${Math.round(st.accuracy * 100)} %)`],
      // sin spoilers: los récords del endgame aparecen cuando se abre
      ...(Endgame.isUnlocked()
        ? [
            ['Torre del Caos', rc.towerBest ? `Piso ${rc.towerBest}` : 'Sin récord'],
            ['Supervivencia', rc.survivalBest ? `Oleada ${rc.survivalBest}` : 'Sin récord'],
            ['Desafíos legendarios', `${rc.legendaryDone} / ${rc.legendaryTotal}`],
            ['Guarida más rápida', lair],
          ]
        : [['Récords secretos', '???']]),
      ['Días de juego', rc.daysPlayed],
    ]);
    // pájaros favoritos
    const y = PY + PH - 78;
    this.text(PX + 40, y, 'Pájaros favoritos', { size: 24, style: 'heading', color: INK, left: true });
    if (!s.favorites.length) this.text(PX + 280, y, 'Elígelos en la pestaña Marcos o en el Vestidor', { size: 20, color: '#9AA0A6', left: true });
    s.favorites.forEach((id, i) => {
      const b = getBird(id);
      const x = PX + 320 + i * 200;
      this.add_(pic(this, x, y, b.texture, 64));
      this.text(x + 42, y, b.name, { size: 22, color: BROWN, left: true, maxW: 120 });
    });
  }

  // ---- RANGOS -------------------------------------------------------------------------------------------------------
  drawRanks() {
    if (!Endgame.isUnlocked()) {
      // sin spoilers: los objetivos de los rangos nombran la Torre, las guaridas y los jefes del endgame
      this.add_(pic(this, PX + PW / 2, PY + 190, 'icon_lock4', 120));
      this.text(PX + PW / 2, PY + 300, '???', { size: 54, style: 'heading', color: INK });
      this.text(PX + PW / 2, PY + 360, MYSTERY, { size: 26, color: BROWN, maxW: 700 });
      return;
    }
    const list = Ranks.list();
    const open = Ranks.isOpen();
    if (!this.rankSel || !list.some((r) => r.id === this.rankSel)) this.rankSel = (list.find((r) => r.next) || list[list.length - 1]).id;
    const sel = list.find((r) => r.id === this.rankSel);
    const g = this.add_(this.add.graphics());
    list.forEach((r, i) => {
      const x = PX + 70 + i * 113;
      const y = PY + 62;
      if (r.id === sel.id) {
        g.fillStyle(0x3a8ee6, 0.18).fillRoundedRect(x - 54, y - 54, 108, 132, 16);
        g.lineStyle(4, 0x3a8ee6, 1).strokeRoundedRect(x - 54, y - 54, 108, 132, 16);
      }
      const em = this.add_(pic(this, x, y - 4, r.texture, 84));
      if (!r.reached) em.setAlpha(r.next ? 0.75 : 0.4);
      if (r.current) this.tweens.add({ targets: em, scale: em.scale * 1.08, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.text(x, y + 58, r.name.replace('Leyenda Suprema', 'Suprema'), { size: 18, style: 'heading', color: r.reached ? INK : '#9AA0A6', maxW: 104 });
      this.hit(x, y + 12, 108, 132, () => {
        AudioManager.play('pf_select');
        this.rankSel = r.id;
        this.draw();
      });
    });
    // detalle del rango elegido
    const y0 = PY + 168;
    const state = !open ? 'Los rangos se abren al completar la aventura principal' : sel.reached ? '¡Conseguido!' : sel.next ? 'Tu próximo rango: completa todos los objetivos' : 'Antes tienes que conseguir los rangos anteriores';
    this.text(PX + 36, y0, `Rango ${sel.name}`, { size: 30, style: 'heading', color: INK, left: true });
    this.text(PX + PW - 36, y0, state, { size: 20, color: sel.reached ? '#1E9E54' : SOFT, right: true, maxW: 560 });
    sel.objectives.forEach((o, i) => {
      const y = y0 + 52 + i * 43;
      const k = OBJECTIVE_KINDS[o.kind] || OBJECTIVE_KINDS.skill;
      const gg = this.add_(this.add.graphics());
      gg.fillStyle(k.color, 1).fillRoundedRect(PX + 34, y - 15, 132, 30, 15);
      this.text(PX + 100, y - 1, k.name, { size: 17, style: 'heading', color: '#FFFFFF' });
      this.text(PX + 180, y, o.text, { size: 20, color: o.done ? '#1E9E54' : BROWN, left: true, maxW: 440 });
      this.bar(PX + 636, y - 11, 170, 22, o.frac, o.done ? 0x2ecc71 : k.color);
      this.text(PX + PW - 30, y, o.done && sel.reached ? 'Hecho' : `${o.value} / ${o.target}${o.metric === 'accuracy' ? ' %' : ''}`, { size: 19, style: 'heading', color: o.done ? '#1E9E54' : INK, right: true, maxW: 96 });
    });
    // recompensas
    const ry = PY + PH - 70;
    const gl = this.add_(this.add.graphics());
    gl.fillStyle(0x5d3a1a, 0.08).fillRoundedRect(PX + 24, ry - 46, PW - 48, 96, 18);
    this.text(PX + 40, ry - 24, sel.reached ? 'Recompensas conseguidas' : 'Recompensas', { size: 19, style: 'heading', color: SOFT, left: true });
    const rewards = Ranks.rewardList(sel);
    const step = Math.min(150, (PW - 80) / Math.max(1, rewards.length));
    rewards.forEach((r, i) => {
      const x = PX + 62 + i * step;
      this.add_(pic(this, x, ry + 14, r.icon, 46));
      const label = r.title ? (getTitle(r.title) || {}).name || r.text : r.text;
      this.text(x + 28, ry + 14, label, { size: 15, color: BROWN, left: true, maxW: step - 60, wrap: Math.max(60, step - 60) });
    });
  }

  // ---- TÍTULOS ------------------------------------------------------------------------------------------------------
  drawTitles() {
    const list = Profile.titles().map(veil);
    const s = Profile.summary();
    if (!this.titleSel || !list.some((t) => t.id === this.titleSel)) this.titleSel = s.title || (list.find((t) => t.owned) || list[0]).id;
    const sel = list.find((t) => t.id === this.titleSel);
    const cw = 292;
    const ch = 50;
    const g = this.add_(this.add.graphics());
    list.slice(0, 27).forEach((t, i) => {
      const x = PX + 18 + (i % 3) * (cw + 9) + cw / 2;
      const y = PY + 46 + Math.floor(i / 3) * (ch + 7);
      const isSel = t.id === sel.id;
      g.fillStyle(isSel ? 0x3a8ee6 : 0x5d3a1a, isSel ? 1 : 0.35).fillRoundedRect(x - cw / 2 - 3, y - ch / 2 - 3, cw + 6, ch + 6, 16);
      g.fillStyle(t.equipped ? 0xfff0b8 : t.owned ? 0xffffff : 0xe9e2d4, 1).fillRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 13);
      this.text(x + (t.equipped ? 12 : 0), y - 1, t.name, { size: 21, style: 'heading', color: t.owned ? RARITY_HEX[t.rarity] || INK : '#9AA0A6', maxW: cw - (t.equipped ? 60 : 24) });
      if (t.equipped) this.add_(pic(this, x - cw / 2 + 26, y, 'icon_laurel', 36));
      this.hit(x, y, cw, ch, () => {
        AudioManager.play('pf_select');
        this.titleSel = t.id;
        this.draw();
      });
    });
    // detalle
    const y = PY + PH - 62;
    const gl = this.add_(this.add.graphics());
    gl.fillStyle(0x5d3a1a, 0.08).fillRoundedRect(PX + 24, y - 46, PW - 48, 92, 18);
    this.add_(pic(this, PX + 70, y, 'icon_title_scroll', 64));
    this.text(PX + 116, y - 20, sel.name, { size: 26, style: 'heading', color: sel.owned ? RARITY_HEX[sel.rarity] || INK : '#6B7075', left: true, maxW: 520 });
    this.text(PX + 116, y + 16, sel.owned ? `Conseguido: ${sel.description}` : `Cómo se consigue: ${sel.description}`, { size: 18, color: BROWN, left: true, maxW: 520 });
    if (sel.owned) {
      this.add_(new Button(this, PX + PW - 150, y, { text: sel.equipped ? 'Quitar' : 'Equipar', width: 220, height: 66, fontSize: 26, color: sel.equipped ? 'grey' : 'ok', fixed: false, onClick: () => this.pickTitle(sel.equipped ? '' : sel.id) }));
    } else this.text(PX + PW - 150, y, 'Bloqueado', { size: 24, style: 'heading', color: '#9AA0A6' });
  }

  pickTitle(id) {
    if (!Profile.equipTitle(id)) return false;
    AudioManager.play(id ? 'v4_title' : 'pf_select');
    if (id) this.titleSel = id;
    this.draw();
    return true;
  }

  // ---- MARCOS, AVATAR Y FAVORITOS -----------------------------------------------------------------------------------
  drawFrames() {
    const list = Profile.frames().map(veil);
    const s = Profile.summary();
    if (!this.frameSel || !list.some((f) => f.id === this.frameSel)) this.frameSel = s.frame || (list.find((f) => f.owned) || list[0]).id;
    const sel = list.find((f) => f.id === this.frameSel);
    const g = this.add_(this.add.graphics());
    this.text(PX + 36, PY + 34, 'Marco del avatar', { size: 26, style: 'heading', color: INK, left: true });
    list.slice(0, 12).forEach((f, i) => {
      const x = PX + 90 + (i % 6) * 150;
      const y = PY + 108 + Math.floor(i / 6) * 120;
      if (f.id === sel.id) {
        g.fillStyle(0x3a8ee6, 0.18).fillRoundedRect(x - 60, y - 57, 120, 114, 16);
        g.lineStyle(4, 0x3a8ee6, 1).strokeRoundedRect(x - 60, y - 57, 120, 114, 16);
      }
      const im = this.add_(pic(this, x, y, f.id, 100));
      if (!f.owned) {
        im.setTint(0x777777).setAlpha(0.55);
        this.add_(pic(this, x, y, 'icon_lock4', 38));
      } else if (f.equipped) this.add_(pic(this, x + 40, y - 40, 'icon_laurel', 34));
      this.hit(x, y, 120, 114, () => {
        AudioManager.play('pf_select');
        this.frameSel = f.id;
        this.draw();
      });
    });
    const y = PY + 340;
    const gl = this.add_(this.add.graphics());
    gl.fillStyle(0x5d3a1a, 0.08).fillRoundedRect(PX + 24, y - 40, PW - 48, 80, 18);
    this.text(PX + 44, y - 16, sel.name, { size: 24, style: 'heading', color: sel.owned ? RARITY_HEX[sel.rarity] || INK : '#6B7075', left: true, maxW: 560 });
    this.text(PX + 44, y + 16, sel.owned ? sel.description : `Cómo se consigue: ${sel.description}`, { size: 18, color: BROWN, left: true, maxW: 600 });
    if (sel.owned) this.add_(new Button(this, PX + PW - 150, y, { text: sel.equipped ? 'Quitar' : 'Equipar', width: 220, height: 60, fontSize: 25, color: sel.equipped ? 'grey' : 'ok', fixed: false, onClick: () => this.pickFrame(sel.equipped ? '' : sel.id) }));
    else this.text(PX + PW - 150, y, 'Bloqueado', { size: 24, style: 'heading', color: '#9AA0A6' });
    // avatar
    const ay = PY + 420;
    this.text(PX + 36, ay, 'Tu avatar', { size: 26, style: 'heading', color: INK, left: true });
    this.text(PX + PW - 36, ay, 'Toca un pájaro para ponerlo de avatar', { size: 18, color: '#9AA0A6', right: true });
    const unlocked = SaveManager.get().birds.unlocked || ['red'];
    const birds = BIRDS.filter((b) => unlocked.includes(b.id)).slice(0, 12);
    const g2 = this.add_(this.add.graphics());
    birds.forEach((b, i) => {
      const x = PX + 62 + i * 73;
      const by = ay + 68;
      const on = b.id === s.avatar;
      g2.fillStyle(on ? 0x3a8ee6 : 0x5d3a1a, on ? 1 : 0.25).fillCircle(x, by, 35);
      g2.fillStyle(on ? 0xd6ecff : 0xffffff, 1).fillCircle(x, by, 31);
      this.add_(pic(this, x, by, b.texture, 50));
      if (s.favorites.includes(b.id)) this.add_(pic(this, x + 24, by - 24, 'icon_star', 26));
      this.hit(x, by, 70, 70, () => this.pickAvatar(b.id));
    });
    // favoritos
    const fy = ay + 158;
    const av = getBird(s.avatar);
    const isFav = s.favorites.includes(s.avatar);
    this.text(PX + 36, fy, `Favoritos: ${s.favorites.length} de ${Profile.MAX_FAVORITES}  ·  Avatar: ${av.name}`, { size: 22, style: 'heading', color: INK, left: true });
    this.text(PX + 36, fy + 32, s.favorites.length ? s.favorites.map((id) => getBird(id).name).join(', ') : 'Marca hasta tres pájaros favoritos', { size: 19, color: BROWN, left: true, maxW: 520 });
    this.add_(
      new Button(this, PX + PW - 190, fy + 14, {
        text: isFav ? 'Quitar favorito' : 'Marcar favorito',
        width: 320,
        height: 62,
        fontSize: 23,
        color: isFav ? 'grey' : 'gold',
        fixed: false,
        onClick: () => {
          Profile.toggleFavorite(s.avatar);
          AudioManager.play('pf_select');
          this.draw();
        },
      }),
    );
  }

  pickFrame(id) {
    if (!Profile.equipFrame(id)) return false;
    AudioManager.play('pf_select');
    if (id) this.frameSel = id;
    this.draw();
    return true;
  }

  pickAvatar(id) {
    if (!Profile.setAvatar(id)) return false;
    AudioManager.play('pf_select');
    this.draw();
    return true;
  }

  /** Compatibilidad con la escena provisional (QA): pasa al siguiente título / marco / avatar disponible */
  cycle(what) {
    if (what === 'avatar') {
      const birds = SaveManager.get().birds.unlocked || ['red'];
      const cur = Profile.summary().avatar;
      Profile.setAvatar(birds[(birds.indexOf(cur) + 1) % birds.length]);
    } else {
      const list = (what === 'title' ? Profile.titles() : Profile.frames()).filter((x) => x.owned);
      if (!list.length) return Toast.show(this, what === 'title' ? 'Aún no tienes títulos. ¡Se ganan jugando!' : 'Aún no tienes marcos. ¡Se ganan con los rangos y los jefes!', { color: COLORS.primary });
      const ids = ['', ...list.map((x) => x.id)];
      const cur = what === 'title' ? Profile.summary().title : Profile.summary().frame;
      const next = ids[(ids.indexOf(cur) + 1) % ids.length];
      if (what === 'title') Profile.equipTitle(next);
      else Profile.equipFrame(next);
    }
    this.draw();
    return true;
  }

  // ---- CELEBRACIONES ------------------------------------------------------------------------------------------------
  celebrate() {
    if (!this.sys.isActive() || this.__modals) return;
    const rank = Ranks.pendingCelebration();
    if (rank) return this.rankParty(rank);
    const up = Profile.pendingLevelUp();
    if (up) return this.levelParty(up);
    return null;
  }

  confetti(n = 46) {
    const colors = [0xff8a00, 0xffc93c, 0x2ecc71, 0x3a8ee6, 0x9c6ade, 0xff6fa8];
    for (let i = 0; i < n; i++) {
      const r = this.add
        .rectangle(Phaser.Math.Between(120, GAME_W - 120), -30 - Math.random() * 200, 14, 22, colors[i % colors.length])
        .setDepth(DEPTHS.modal + 5)
        .setAngle(Math.random() * 360);
      this.tweens.add({ targets: r, y: GAME_H + 60, x: r.x + Phaser.Math.Between(-140, 140), angle: r.angle + Phaser.Math.Between(-540, 540), duration: 1900 + Math.random() * 1500, delay: Math.random() * 500, ease: 'Sine.easeIn', onComplete: () => r.destroy() });
    }
  }

  rankParty(rank) {
    const full = Ranks.list().find((r) => r.id === rank.id) || rank;
    const m = Modal.open(this, { w: 900, h: 600, title: '¡Nuevo rango!', ribbonColor: COLORS.goldDark });
    const p = m.panel;
    PlaceholderFactory.ensure(this, rank.texture);
    const glow = this.add.graphics();
    glow.fillStyle(rank.color || 0xffc93c, 0.25).fillCircle(0, -120, 120);
    glow.fillStyle(0xffffff, 0.35).fillCircle(0, -120, 84);
    p.add(glow);
    const em = pic(this, 0, -120, rank.texture, 190);
    p.add(em);
    const base = em.scale;
    em.setScale(0.1);
    this.tweens.add({ targets: em, scale: base, duration: 600, ease: 'Back.easeOut' });
    this.tweens.add({ targets: glow, alpha: 0.5, duration: 800, yoyo: true, repeat: -1 });
    p.add(Theme.text(this, 0, 6, `Rango ${rank.name}`, { size: 46, style: 'heading', color: INK }));
    p.add(Theme.text(this, 0, 52, 'Has cumplido todos sus objetivos. ¡Estos son tus premios!', { size: 22, color: BROWN }));
    const rewards = Ranks.rewardList(full);
    const step = Math.min(160, 800 / Math.max(1, rewards.length));
    rewards.forEach((r, i) => {
      const x = (i - (rewards.length - 1) / 2) * step;
      const ic = pic(this, x, 122, r.icon, 68);
      p.add(ic);
      const label = r.title ? (getTitle(r.title) || {}).name || r.text : r.text;
      p.add(Theme.text(this, x, 176, label, { size: 16, color: BROWN, wrap: step - 12 }));
      ic.setAlpha(0);
      this.tweens.add({ targets: ic, alpha: 1, y: { from: 150, to: 122 }, duration: 300, delay: 500 + i * 130 });
    });
    p.add(
      new Button(this, 0, 250, {
        text: '¡Genial!',
        width: 300,
        height: 80,
        fontSize: 34,
        color: 'ok',
        fixed: false,
        onClick: () => {
          Ranks.markCelebrated();
          m.close(() => {
            this.draw();
            this.celebrate();
          });
        },
      }),
    );
    AudioManager.play('pf_rankup');
    this.confetti(60);
    this.partyModal = m;
    return m;
  }

  levelParty(up) {
    let coins = 0;
    let gems = 0;
    const chests = [];
    for (let l = up.from + 1; l <= up.to; l++) {
      const r = levelUpReward(l);
      coins += r.coins;
      gems += r.gems;
      if (r.chest) chests.push(r.chest);
      if (l % 10 === 0) chests.push('epic');
    }
    const m = Modal.open(this, { w: 820, h: 520, title: '¡Subes de nivel!', ribbonColor: COLORS.primary });
    const p = m.panel;
    const medal = pic(this, 0, -110, 'icon_medal', 150);
    p.add(medal);
    const num = Theme.text(this, 0, -8, `Nivel ${up.to}`, { size: 62, style: 'heading', color: '#C25E00' });
    p.add(num);
    num.setScale(0.2);
    this.tweens.add({ targets: num, scale: 1, duration: 500, ease: 'Back.easeOut' });
    this.tweens.add({ targets: medal, angle: { from: -8, to: 8 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    p.add(Theme.text(this, 0, 50, up.to - up.from > 1 ? `¡Has subido ${up.to - up.from} niveles! Ya recibiste:` : 'Ya recibiste tu premio:', { size: 22, color: BROWN }));
    const items = [
      ['icon_coin', `${coins} monedas`],
      ['icon_gem', `${gems} ${gems === 1 ? 'gema' : 'gemas'}`],
    ];
    if (chests.length) {
      const best = ['legend', 'epic', 'gold', 'silver', 'wood'].find((t) => chests.includes(t));
      items.push([`chest_${best}_closed`, chests.length === 1 ? '1 cofre' : `${chests.length} cofres`]);
    }
    items.forEach(([icon, label], i) => {
      const x = (i - (items.length - 1) / 2) * 220;
      p.add(pic(this, x - 60, 112, icon, 56));
      p.add(Theme.text(this, x - 22, 112, label, { size: 22, style: 'heading', color: INK, align: 'left' }).setOrigin(0, 0.5));
    });
    p.add(
      new Button(this, 0, 205, {
        text: '¡A por más!',
        width: 300,
        height: 80,
        fontSize: 32,
        color: 'ok',
        fixed: false,
        onClick: () => {
          Profile.markLevelSeen();
          m.close(() => this.draw());
        },
      }),
    );
    AudioManager.play('pf_levelup');
    this.confetti(40);
    this.partyModal = m;
    return m;
  }
}
