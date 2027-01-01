// Victoria: estrellas que entran una a una con sonido, puntuación que sube, monedas ganadas
// y botones Siguiente / Repetir / Mapa.
// Panel lateral "Recompensas" (sistema de progresión): barra de experiencia animada con subida de
// nivel, cofres ganados (se pueden abrir aquí mismo), bonus de potenciadores y progreso de las
// misiones diarias. Lee el informe que prepara progression/index.js al recibir 'level:complete'.
//
// EXPANSIÓN 2.0 (el diseño v1 de campaña no cambia):
//  - Desafíos (mode 'challenge'): el panel principal enseña MEDALLAS (bronce/plata/oro) en lugar de
//    estrellas, el resultado del desafío (tiempo, fallos, oleadas…) y su récord; botones Desafíos / Repetir /
//    Siguiente desafío. Lee data.extra.challenge (lo rellena ChallengeSystem en onWin).
//  - Panel de premios: pestañas "Hoy" / "Semana" con el progreso de las misiones diarias y semanales.
//  - Ventana "¡Novedades!" (ui/shop/RewardModal): cosméticos ganados (data.rewards), objetos secretos y
//    enemigos descubiertos (data.extra.discovered). Los premios de mundo/jefe (data.extra.worldRewards) ya
//    los enseña WorldRewards con su propia ventana: aquí se espera a que termine para no taparla.

import { mapSceneFor } from '../ui/MapProgress.js';
import AssetLoader from '../core/AssetLoader.js';
import { getLevelById, getFinalLevelIndex } from '../data/levels/index.js';
import Endgame from '../progression/Endgame.js'; // 4.0 (endgame-hub)
import { levelBackgrounds } from '../data/scenery.js';
import { GAME_W, GAME_H, COLORS, HEX } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import { getWorld, WORLDS } from '../data/worlds.js';
import { getBird } from '../data/birds.js';
import Theme from '../ui/Theme.js';
import Panel from '../ui/Panel.js';
import Button from '../ui/Button.js';
import Toast from '../ui/Toast.js';
import Transitions from '../ui/Transitions.js';
import { premios } from '../../casa/juego/Premios.js';
import { CAJA } from '../../casa/cuenta.js';
import { NOMBRES } from '../../../shared/birds/cofres.js';
import { getChallenge, challengesOfType, CHALLENGE_TYPES, MEDAL_INFO, MEDALS, formatMetric } from '../data/challenges.js';
import { getEnemy } from '../data/enemies.js';
import RewardModal from '../ui/shop/RewardModal.js';
import { ensureChallengeArt, isChallengeUnlocked } from './ChallengesScene.js';
// 3.0 (agente scenery): fondo del escenario jugado y animaciones de victoria especiales
import VictoryFx from '../ui/fx/VictoryFx.js';
import { PICKUP_TYPES } from '../data/pickups.js';
import { ENCOUNTERS } from '../data/encounters.js';

// centro del panel principal (desplazado a la izquierda para dejar sitio al panel de recompensas)
const PX = 600;
const SIDE_X = 1320;

export default class VictoryScene extends Phaser.Scene {
  constructor() {
    super('Victory');
  }

  init(data) {
    this.d = {
      worldId: 1,
      levelIndex: 0,
      mode: 'campaign',
      stars: 1,
      score: 0,
      coins: 0,
      levelId: '1-1',
      levelName: '',
      unlockedBirds: [],
      ...data,
    };
  }

  /** INTEGRACIÓN 3.0 (carga perezosa): el fondo del escenario jugado, que la celebración usa de telón */
  preload() {
    try {
      const d = this.d;
      const lv = d.levelId ? getLevelById(d.levelId) : null;
      const w = getWorld(d.worldId);
      AssetLoader.queue(this, levelBackgrounds(lv, w && w.bg).slice(0, 1));
    } catch (e) {
      /* sin fondo propio: la Victoria usa el del mundo */
    }
  }

  create() {
    const d = this.d;
    // 3.0: clase de victoria (secreto / jefe / 3 estrellas) y fondo del ESCENARIO jugado, oscurecido,
    // con su ambiente como confeti temático (ui/fx/VictoryFx.js)
    const vfx = (this.vfx = VictoryFx.describe(d));
    VictoryFx.backdrop(this, vfx);

    // rayos de luz giratorios detrás del panel
    const rays = this.add.graphics({ x: PX, y: 330 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      rays.fillStyle(vfx.rays, 0.12);
      rays.slice(0, 0, 900, a, a + 0.18, false);
      rays.fillPath();
    }
    this.tweens.add({ targets: rays, angle: 360, duration: 30000, repeat: -1 });

    // confeti
    const conf = this.add.particles(GAME_W / 2, -20, 'particle_star', {
      x: { min: -GAME_W / 2, max: GAME_W / 2 },
      speedY: { min: 120, max: 260 },
      speedX: { min: -60, max: 60 },
      lifespan: 6000,
      scale: { min: 0.3, max: 0.7 },
      rotate: { start: 0, end: 360 },
      frequency: vfx.confetti ? 260 : 120, // 3.0: con confeti temático, menos estrellas genéricas
      tint: [0xffc93c, 0xff8a00, 0x2ecc71, 0x4fc3f7, 0xff5a5f],
    });
    conf.setDepth(1);

    // EXPANSIÓN 2.0: resultado de desafío (medallas en lugar de estrellas)
    this.ch = d.mode === 'challenge' && d.extra && d.extra.challenge ? d.extra.challenge : null;
    const chType = this.ch ? CHALLENGE_TYPES[this.ch.type] : null;
    const panel = new Panel(this, PX, GAME_H / 2 + 40, 860, 720, { title: this.ch ? '¡Desafío superado!' : vfx.title, ribbonColor: chType ? chType.color : vfx.ribbon ?? COLORS.ok });
    panel.setDepth(5);
    panel.popIn();
    this.panel = panel;
    // 4.0 (profile-ranks): los ids internos de los modos inyectables ('LG-ESP-1', 'T-10'…) no se enseñan, igual que en el HUD
    panel.add(Theme.text(this, 0, -270, this.ch ? this.ch.name : d.nav && d.modeLabel && !d.ascended ? `${d.levelName}` : `${d.levelId}  ${d.levelName}`, { size: 34, style: 'heading', color: '#8A5A2B' }));

    if (this.ch) this.buildChallengeResult(panel);
    else this.buildStars(panel);

    this.buildScoreAndButtons(panel);
    // 3.0: celebración especial (portal de secreto, jefe y trofeo, «¡Perfecto!» con arcoíris y fuegos)
    if (!this.ch) VictoryFx.play(this, vfx, { x: PX, y: GAME_H / 2 + 40, panel, bossType: d.bossType, starsDoneAt: 700 + Math.max(0, d.stars - 1) * 480 + 520 });
  }

  /** Estrellas del nivel (diseño v1) */
  buildStars(panel) {
    const d = this.d;
    // estrellas
    const starY = -160;
    const positions = [-190, 0, 190];
    const sizes = [120, 150, 120];
    positions.forEach((x, i) => {
      const yy = starY + (i === 1 ? -20 : 0);
      const empty = this.add.image(x, yy, 'icon_star_empty');
      empty.setScale(sizes[i] / Math.max(empty.width, empty.height));
      panel.add(empty);
      if (i < d.stars) {
        const st = this.add.image(x, yy, 'icon_star');
        const target = sizes[i] / Math.max(st.width, st.height);
        st.setScale(target * 3).setAlpha(0).setAngle(-120);
        panel.add(st);
        this.time.delayedCall(700 + i * 480, () => {
          this.tweens.add({
            targets: st,
            scale: target,
            alpha: 1,
            angle: 0,
            duration: 420,
            ease: 'Back.easeOut',
            onComplete: () => {
              this.cameras.main.shake(120, 0.004);
              const e = this.add.particles(PX + x, GAME_H / 2 + 40 + yy, 'particle_star', {
                speed: { min: 150, max: 380 },
                lifespan: 700,
                scale: { start: 0.6, end: 0 },
                gravityY: 400,
                emitting: false,
              });
              e.setDepth(10);
              e.explode(14);
            },
          });
          AudioManager.play('star', { index: i });
        });
      }
    });

  }

  /** Puntuación, monedas, estadísticas, botones y avisos (comunes a campaña y desafíos) */
  buildScoreAndButtons(panel) {
    const d = this.d;
    // puntuación con conteo
    panel.add(Theme.text(this, 0, -30, 'PUNTOS', { size: 30, color: '#8A5A2B' }));
    const scoreText = Theme.text(this, 0, 25, '0', { size: 78, style: 'heading', color: HEX.text, stroke: '#FFFFFF', strokeThickness: 8 });
    panel.add(scoreText);
    const counter = { v: 0 };
    this.tweens.add({
      targets: counter,
      v: d.score,
      duration: 1400,
      delay: 600,
      ease: 'Cubic.easeOut',
      onUpdate: () => scoreText.setText(Math.round(counter.v).toLocaleString('es-ES')),
    });
    if (d.isNewBest && !this.ch) {
      const nb = Theme.text(this, 270, 20, '¡Nuevo récord!', { size: 28, style: 'heading', color: '#FFFFFF', stroke: '#FF5A5F', strokeThickness: 8 });
      nb.setAngle(12).setAlpha(0);
      panel.add(nb);
      this.tweens.add({ targets: nb, alpha: 1, scale: { from: 2, to: 1 }, delay: 2100, duration: 300, ease: 'Back.easeOut' });
    }

    // monedas ganadas
    const coinIcon = this.add.image(-60, 115, 'icon_coin');
    coinIcon.setScale(60 / Math.max(coinIcon.width, coinIcon.height));
    panel.add(coinIcon);
    const coinText = Theme.text(this, 30, 113, '+0', { size: 48, style: 'heading', color: '#D99A10', stroke: '#FFFFFF', strokeThickness: 6 });
    panel.add(coinText);
    Object.assign(this, { coinIcon, coinText, abierta: this.time.now, lastCoin: 0 });
    // 3.0: «¡Sin fallos!» (result.extra.noErrors, de ExplorationSystem)
    const stats = `Aciertos: ${d.correct ?? 0}   Racha máxima: ${d.bestStreak ?? 0}${this.vfx && this.vfx.noErrors && !this.vfx.perfect ? '   ¡Sin fallos!' : ''}`;
    panel.add(Theme.text(this, 0, 175, stats, { size: 26, color: '#8A5A2B' }));

    // botones
    const by = 270;
    const mk = (x, text, color, icon, fn) => {
      const b = new Button(this, x, by, { text, width: 250, height: 96, color, drawIcon: icon, fontSize: 36, onClick: fn });
      panel.add(b);
      b.setScrollFactor(0);
      return b;
    };
    // 4.0: modos inyectables (core/Modes.js): los botones los decide el modo → d.nav = {exit, retry, next}
    if (d.nav && d.nav.exit) {
      const go = (t) => Transitions.go(this, t.scene, t.data || {});
      const list = [{ t: d.nav.exit, text: d.nav.exit.label || 'Salir', color: 'blue', icon: 'back' }];
      if (d.nav.retry) list.push({ t: d.nav.retry, text: d.nav.retry.label || 'Repetir', color: 'primary', icon: 'restart' });
      if (d.nav.next) list.push({ t: d.nav.next, text: d.nav.next.label && d.nav.next.label.length <= 9 ? d.nav.next.label : 'Siguiente', color: 'ok', icon: 'next' });
      const step = 270;
      let last = null;
      list.forEach((b, i) => {
        last = mk((i - (list.length - 1) / 2) * step, b.text.length > 9 ? b.text.slice(0, 9) : b.text, b.color, b.icon, () => go(b.t));
      });
      if (last && list.length > 1) this.tweens.add({ targets: last, scale: 1.07, duration: 600, yoyo: true, repeat: -1, delay: 2600, ease: 'Sine.easeInOut' });
      this.afterMain();
      return;
    }
    if (this.ch) {
      // EXPANSIÓN 2.0: botones de desafío
      mk(-270, 'Desafíos', 'blue', 'back', () => Transitions.go(this, 'Challenges', { challengeId: d.challengeId }));
      mk(0, 'Repetir', 'primary', 'restart', () => Transitions.go(this, 'Game', { worldId: d.worldId, levelIndex: d.levelIndex, mode: 'challenge', challengeId: d.challengeId }));
      const nextCh = this.nextChallenge();
      const nb2 = mk(270, nextCh ? 'Siguiente' : 'Más retos', 'ok', 'next', () => {
        if (nextCh) Transitions.go(this, 'Game', { mode: 'challenge', challengeId: nextCh.id, worldId: nextCh.worldId || 1, levelIndex: 0 });
        else Transitions.go(this, 'Challenges', { challengeId: d.challengeId });
      });
      this.tweens.add({ targets: nb2, scale: 1.07, duration: 600, yoyo: true, repeat: -1, delay: 2600, ease: 'Sine.easeInOut' });
      this.afterMain();
      return;
    }
    const mapTo = mapSceneFor(d.worldId); // 4.0: los mundos 9-12 vuelven al mapa del endgame
    mk(-270, 'Mapa', 'blue', 'map', () => Transitions.go(this, mapTo.scene, mapTo.data));
    mk(0, 'Repetir', 'primary', 'restart', () =>
      Transitions.go(this, 'Game', { worldId: d.worldId, levelIndex: d.levelIndex, mode: d.mode, table: d.table, challengeId: d.challengeId, bossOverride: d.bossOverride, secretId: d.secretId /* 3.0 */ }),
    );
    // último nivel de la campaña (no hay siguiente): botón "¡Final!" que abre la celebración
    const isFinal = !d.next && (d.mode || 'campaign') === 'campaign' && Number(d.worldId) <= 8; // 4.0: el final de la campaña 2 vuelve al mapa del endgame
    // 4.0 (endgame-hub): tras el jefe final de un mundo 9-12, «¡Celebrar!» abre la pantalla de mundo completado
    // (qué se ha abierto; tras Astrion, la celebración final con los créditos y la colección)
    const egFinal = (d.mode || 'campaign') === 'campaign' && Number(d.worldId) >= 9 && Endgame.isWorldComplete(Number(d.worldId)) && d.levelIndex === getFinalLevelIndex(Number(d.worldId));
    const next = mk(270, egFinal ? '¡Celebrar!' : isFinal ? '¡Final!' : 'Siguiente', isFinal || egFinal ? 'gold' : 'ok', isFinal ? 'play' : 'next', () => {
      if (egFinal) Transitions.go(this, 'EndgameCinema', { kind: 'world', worldId: Number(d.worldId) });
      else if (d.next) Transitions.go(this, 'Game', { worldId: d.next.worldId, levelIndex: d.next.levelIndex, mode: 'campaign' });
      else if (isFinal) this.showCampaignComplete();
      else if (d.mode === 'challenge') Transitions.go(this, 'Challenges', { challengeId: d.challengeId });
      else Transitions.go(this, mapTo.scene, mapTo.data);
    });
    this.tweens.add({ targets: next, scale: 1.07, duration: 600, yoyo: true, repeat: -1, delay: 2600, ease: 'Sine.easeInOut' });
    this.afterMain();
  }

  /** Avisos de pájaros, panel de premios, novedades y música */
  afterMain() {
    const d = this.d;
    // pájaros desbloqueados
    (d.unlockedBirds || []).forEach((id, i) => {
      this.time.delayedCall(3200 + i * 1800, () => Toast.show(this, `¡Nuevo pájaro: ${getBird(id).name}!`, { color: COLORS.primary, icon: getBird(id).texture, duration: 1800 }));
    });

    this.buildRewardsPanel();
    this.scheduleNews();

    Transitions.enter(this);
    AudioManager.playMusic('menu');
  }

  // ---------------------------------------------------------------------------
  // EXPANSIÓN 2.0: resultado de un desafío
  // ---------------------------------------------------------------------------
  buildChallengeResult(panel) {
    ensureChallengeArt(this);
    const ch = this.ch;
    const medalY = -165;
    const positions = [-190, 0, 190];
    // bronce → plata → oro, de menor a mayor (el oro es la medalla "protagonista")
    const sizes = [112, 128, 150];
    const lift = [0, -6, -16];
    ['bronze', 'silver', 'gold'].forEach((m, i) => {
      const yy = medalY + lift[i];
      const base = this.add.image(positions[i], yy, MEDAL_INFO[m].icon).setTint(0x3b3550).setAlpha(0.35);
      base.setScale(sizes[i] / Math.max(base.width, base.height));
      panel.add(base);
      if (i < ch.medal) {
        const md = this.add.image(positions[i], yy, MEDAL_INFO[m].icon);
        const target = sizes[i] / Math.max(md.width, md.height);
        md.setScale(target * 3).setAlpha(0).setAngle(-90);
        panel.add(md);
        this.time.delayedCall(700 + i * 480, () => {
          this.tweens.add({
            targets: md,
            scale: target,
            alpha: 1,
            angle: 0,
            duration: 420,
            ease: 'Back.easeOut',
            onComplete: () => {
              this.cameras.main.shake(120, 0.004);
              const e = this.add.particles(PX + positions[i], GAME_H / 2 + 40 + yy, 'particle_star', { speed: { min: 150, max: 380 }, lifespan: 700, scale: { start: 0.6, end: 0 }, gravityY: 400, emitting: false, tint: MEDAL_INFO[m].color });
              e.setDepth(10);
              e.explode(14);
            },
          });
          AudioManager.play('star', { index: i });
        });
      }
    });
    // texto de la medalla y resultado ("Tiempo: 0:45  ·  ¡Medalla de oro!")
    const medalTxt = ch.medal ? `¡Medalla de ${MEDAL_INFO[MEDALS[ch.medal]].name.toLowerCase()}!` : 'Esta vez sin medalla. ¡Otra vez!';
    const LABEL = { time: 'Tiempo', birdsLeft: 'Pájaros de sobra', wrong: 'Fallos', waves: 'Oleadas' };
    const line = LABEL[ch.metric] ? `${LABEL[ch.metric]}: ${ch.metric === 'time' ? formatMetric('time', ch.value) : ch.value}   ·   ${medalTxt}` : medalTxt;
    const mt = Theme.text(this, 0, -86, line, { size: 30, style: 'heading', color: ch.medal ? MEDAL_INFO[MEDALS[ch.medal]].hex : '#8A5A2B', stroke: '#FFFFFF', strokeThickness: 6 });
    if (mt.width > 800) mt.setScale(800 / mt.width);
    mt.setAlpha(0);
    panel.add(mt);
    this.tweens.add({ targets: mt, alpha: 1, delay: 700 + Math.max(1, ch.medal) * 480, duration: 300 });
    if (ch.newBest && ch.prevMedal != null) {
      const nb = Theme.text(this, 270, 20, '¡Nuevo récord!', { size: 28, style: 'heading', color: '#FFFFFF', stroke: '#FF5A5F', strokeThickness: 8 });
      nb.setAngle(12).setAlpha(0);
      panel.add(nb);
      this.tweens.add({ targets: nb, alpha: 1, scale: { from: 2, to: 1 }, delay: 2100, duration: 300, ease: 'Back.easeOut' });
    }
  }

  /** Siguiente desafío del mismo tipo (si ya está desbloqueado) */
  nextChallenge() {
    const cur = getChallenge(this.d.challengeId);
    if (!cur) return null;
    const list = challengesOfType(cur.type);
    const i = list.findIndex((c) => c.id === cur.id);
    const nx = list[i + 1];
    return nx && isChallengeUnlocked(nx.id) ? nx : null;
  }

  // ---------------------------------------------------------------------------
  // EXPANSIÓN 2.0: ventana "¡Novedades!" (cosméticos, secretos, enemigos descubiertos)
  // ---------------------------------------------------------------------------
  /** Cosméticos y objetos secretos ganados en la partida (no los de mundo/jefe: esos son de WorldRewards) */
  newsItems() {
    const d = this.d;
    const items = [];
    const seen = new Set();
    for (const r of d.rewards || []) {
      if (!r || r.source === 'world' || r.source === 'boss') continue;
      const key = `${r.type}:${r.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (r.type === 'chest') items.push({ kind: 'chest', icon: r.texture, text: r.name || 'Cofre', color: 0xffb300 }); // 4.0: cofres de los modos
      else if (r.type === 'cosmetic') items.push({ kind: 'cosmetic', id: r.id });
      else if (r.type === 'secret') items.push({ kind: 'secret', id: r.id });
    }
    return items.slice(0, 4);
  }

  scheduleNews() {
    const d = this.d;
    // enemigos descubiertos: avisos que no bloquean (después de los de pájaros nuevos)
    const disc = ((d.extra && d.extra.discovered) || []).slice(0, 3);
    const birdToasts = (d.unlockedBirds || []).length;
    disc.forEach((t, i) => {
      const e = getEnemy(t);
      if (!e || !e.texture || !this.textures.exists(e.texture)) return;
      this.time.delayedCall(3300 + (birdToasts + i) * 1900, () => Toast.show(this, `¡Enemigo nuevo: ${e.name || t}! Ya está en tu álbum`, { color: 0x7e57c2, icon: e.texture, duration: 1800 }));
    });
    // 3.0: objetos ocultos recogidos y encuentros especiales vencidos
    this.explorationToasts(3300 + (birdToasts + disc.length) * 1900);
    // cosméticos y secretos: ventana de premio (espera a que terminen las de WorldRewards)
    const items = this.newsItems();
    this.newsShown = false;
    let tries = 0;
    const tryShow = () => {
      if (!this.sys.isActive() || this.newsShown) return;
      tries++;
      const busy = (this.__modals || 0) > 0 || this.finalRoot;
      if (busy && tries < 40) {
        this.time.delayedCall(500, tryShow);
        return;
      }
      this.newsShown = true;
      const onlySecrets = items.every((it) => it.kind === 'secret');
      RewardModal.show(this, { title: '¡Novedades!', subtitle: onlySecrets ? '¡Has encontrado un objeto secreto!' : this.ch ? '¡Premio del desafío!' : 'Premios especiales de esta partida', items, ribbon: 0x7e57c2 });
    };
    // [web] los adornos ganados, con el resultado o con lo encontrado, los dice la cuenta
    const desde = this.time.now;
    Promise.all([d.premio, d.hallado]).then(([p, h]) => {
      if (!this.sys.isActive()) return;
      for (const id of new Set([...((p && p.pago && p.pago.adornos) || []), ...((h && h.adornos) || [])])) items.unshift({ kind: 'cosmetic', id });
      for (const c of (h && h.cofres) || []) items.push({ kind: 'chest', icon: `chest_${CAJA[c.dibujo] || 'wood'}_closed`, text: NOMBRES[c.clase], color: 0xffb300 });
      items.splice(4);
      if (items.length) this.time.delayedCall(Math.max(0, 3600 - this.time.now + desde), tryShow);
    }, () => {});
  }

  /** 3.0: avisos (no bloquean) de lo encontrado explorando en esta partida */
  explorationToasts(t0) {
    const d = this.d;
    const ex = d.extra || {};
    const list = [];
    const seen = new Set();
    for (const p of ex.pickups || []) {
      if (!p || seen.has(p.id)) continue;
      seen.add(p.id);
      const info = PICKUP_TYPES[p.type] || {};
      list.push({ text: `¡Has encontrado ${info.article || p.name || 'un objeto oculto'}!`, icon: p.texture || info.texture, color: 0xd99a10 });
    }
    for (const r of d.rewards || []) {
      if (!r || r.type !== 'encounter' || seen.has(`enc:${r.id}`)) continue;
      seen.add(`enc:${r.id}`);
      const e = ENCOUNTERS[r.id];
      list.push({ text: `¡Encuentro especial superado${e && e.name ? `: ${e.name}` : ''}!`, icon: e && e.enemy ? `enemy_${e.enemy}` : 'icon_event', color: 0x7e57c2 });
    }
    // (los premios de la 1.ª vez de un secreto los enseña la franja de SecretLevels.decorateVictory)
    list.slice(0, 4).forEach((it, i) => {
      this.time.delayedCall(t0 + i * 1900, () => {
        if (!this.sys.isActive()) return;
        Toast.show(this, it.text, { color: it.color, icon: it.icon && this.textures.exists(it.icon) ? it.icon : undefined, duration: 1800 });
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Celebración final: se ha superado el último nivel de la campaña (6-10)
  // ---------------------------------------------------------------------------
  showCampaignComplete() {
    if (this.finalRoot) return;
    AudioManager.play('victory');
    const root = this.add.container(0, 0).setDepth(500);
    this.finalRoot = root;
    // fondo oscuro que bloquea los botones de debajo
    const dim = this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0b1630, 0.7).setInteractive();
    root.add(dim);
    const conf = this.add.particles(GAME_W / 2, -20, 'particle_star', {
      x: { min: -GAME_W / 2, max: GAME_W / 2 },
      speedY: { min: 160, max: 320 },
      speedX: { min: -80, max: 80 },
      lifespan: 5000,
      scale: { min: 0.4, max: 0.9 },
      rotate: { start: 0, end: 360 },
      frequency: 50,
      tint: [0xffc93c, 0xff8a00, 0x2ecc71, 0x4fc3f7, 0xff5a5f],
    });
    root.add(conf);
    const panel = new Panel(this, GAME_W / 2, GAME_H / 2 + 30, 1000, 720, { title: '¡Campaña completada!', ribbonColor: COLORS.gold });
    root.add(panel);
    panel.popIn();
    if (this.textures.exists('icon_trophy')) {
      const tr = this.add.image(0, -195, 'icon_trophy');
      tr.setScale(190 / Math.max(tr.width, tr.height));
      panel.add(tr);
      this.tweens.add({ targets: tr, y: -210, angle: { from: -4, to: 4 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    // EXPANSIÓN 2.0: el jefe final ya no es siempre el del 6-10 (texto genérico si hay bossType)
    panel.add(Theme.text(this, 0, -55, this.d.bossType ? '¡Has vencido al jefe final!' : '¡Has vencido al Emperador Gremlin!', { size: 44, style: 'heading', color: '#2B2D42', wrap: 900 }));
    panel.add(
      Theme.text(this, 0, 30, `Los ${WORLDS.length} mundos vuelven a estar a salvo gracias a tus multiplicaciones. ¡Eres un auténtico Maestro de las Tablas!`, {
        size: 30,
        color: '#5D3A1A',
        wrap: 860,
      }),
    );
    // 4.0 (endgame-hub): con el portal recién abierto, esta línea anuncia la segunda aventura
    const portalNews = Endgame.isUnlocked() && Endgame.introPending();
    panel.add(
      portalNews
        ? Theme.text(this, 0, 110, 'Un momento… ¡algo brilla muy lejos, más allá de la galaxia!', { size: 28, style: 'heading', color: '#6A3FD1', wrap: 860 })
        : Theme.text(this, 0, 110, 'Puedes repetir niveles para conseguir 3 estrellas o seguir practicando en Entrenamiento.', { size: 25, color: '#8A5A2B', wrap: 860 }),
    );
    // los pájaros de la bandada saltando de alegría
    ['bird_red', 'bird_yellow', 'bird_blue', 'bird_black', 'bird_green', 'bird_gold'].filter((k) => this.textures.exists(k)).forEach((k, i, arr) => {
      const x = (i - (arr.length - 1) / 2) * 92;
      const b = this.add.image(x, 195, k);
      b.setScale(64 / Math.max(b.width, b.height));
      panel.add(b);
      this.tweens.add({ targets: b, y: 172, duration: 380, yoyo: true, repeat: -1, delay: i * 120, ease: 'Quad.easeOut' });
    });
    // 4.0 (endgame-hub): con el endgame recién abierto, el botón principal lleva a la cinemática del portal legendario
    const portal = Endgame.isUnlocked() && Endgame.introPending();
    const btn = new Button(this, portal ? -200 : 0, 285, { text: 'Ver mapa', width: 320, height: 96, color: portal ? 'blue' : 'ok', drawIcon: 'map', fontSize: 36, onClick: () => Transitions.go(this, 'WorldMap', { worldId: this.d.worldId }) });
    panel.add(btn);
    if (portal) {
      const pb = new Button(this, 210, 285, { text: '¿Qué es eso?', width: 420, height: 96, color: 'purple', drawIcon: 'play', fontSize: 36, onClick: () => Transitions.go(this, 'EndgameCinema', { kind: 'unlock' }) });
      panel.add(pb);
      this.tweens.add({ targets: pb, scale: 1.07, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 900 });
    }
  }

  // ---------------------------------------------------------------------------
  // [web] Panel «Premios»: lo que ha pagado la cuenta (casa/juego/Premios.js)
  // ---------------------------------------------------------------------------
  buildRewardsPanel() {
    const { extra = {}, premio } = this.d;
    const side = new Panel(this, SIDE_X, GAME_H / 2 + 40, 500, 720, { title: 'Premios', ribbonColor: COLORS.gold });
    side.setDepth(5);
    side.popIn(250);
    this.side = side;
    const { fewBirds: fb, scoreGoal: sg } = extra;
    const retos = [];
    if (fb) retos.push(['icon_medal', fb.ok ? '¡Reto superado!' : `Reto: gana con ${fb.goal} pájaros`, fb.ok ? '#2E7D32' : '#8A5A2B']);
    if (sg) {
      const goal = Number(sg.goal).toLocaleString('es-ES');
      retos.push(['icon_medal', sg.ok ? `¡Meta de ${goal} puntos conseguida!` : `Meta: ${goal} puntos. ¡Casi!`, sg.ok ? '#2E7D32' : '#8A5A2B']);
    }
    premios(this, side, { premio, retos, alCobrar: (pago) => this.countCoins(pago) });
  }

  /** Las monedas del panel principal: no se cuentan hasta que la cuenta dice cuántas son */
  countCoins(pago) {
    const { coinIcon, coinText } = this;
    if (!pago || !pago.monedas) return [coinIcon, coinText].forEach((o) => o.setVisible(false));
    const cc = { v: 0 };
    return this.tweens.add({
      targets: cc,
      v: pago.monedas,
      duration: 900,
      delay: Math.max(0, 2200 - this.time.now + this.abierta),
      onUpdate: () => {
        const v = Math.round(cc.v);
        if (v !== this.lastCoin) {
          this.lastCoin = v;
          coinText.setText(`+${v}`);
          if (v % 3 === 0) AudioManager.play('coin', { intensity: 0.5, minGap: 0.05 });
        }
      },
    });
  }
}
