// CINEMÁTICAS Y CELEBRACIONES DEL ENDGAME ('EndgameCinema') — agente `endgame-hub`.
// init: {kind, worldId?}
//   kind 'unlock'      el portal legendario se abre y aparecen las cuatro islas (al completar la campaña principal, o la
//                      primera vez que entra en el Endgame un guardado que ya la tenía completa). Se puede saltar.
//   kind 'world'       «¡Mundo completado!» tras vencer al jefe final de un mundo 9-12: qué se ha abierto (siguiente
//                      mundo, versión ascendida, guaridas). Tras el mundo 12 sigue con 'credits'.
//   kind 'credits'     celebración final tras Astrion: «Leyenda del Multiverso», resumen de la aventura y créditos.
//   kind 'collection'  entrega del premio de la Colección del Multiverso (Endgame.claimCollection()).
// Todas terminan en el mapa del endgame. QA: scene.kind, scene.step ('intro' | 'done'), scene.skip(), scene.finish().
import { GAME_W, GAME_H, COLORS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import Endgame, { LAIR_REQUIRES } from '../progression/Endgame.js';
import Profile from '../progression/Profile.js';
import { ENDGAME_WORLDS, getWorld } from '../data/worlds.js';
import { getEndgameBoss, ENDGAME_BOSSES } from '../data/endgameBosses.js';
import Button from '../ui/Button.js';
import Theme from '../ui/Theme.js';
import Panel from '../ui/Panel.js';
import Transitions from '../ui/Transitions.js';
import { lazyBg, sceneBg, fit } from '../ui/V4Kit.js';
import { HUB_ISLANDS } from './EndgameHubScene.js';

const KINDS = ['unlock', 'world', 'credits', 'collection'];

export default class EndgameCinemaScene extends Phaser.Scene {
  constructor() {
    super('EndgameCinema');
  }

  init(data = {}) {
    this.kind = KINDS.includes(data.kind) ? data.kind : 'unlock';
    this.worldId = Number(data.worldId || 0);
    this.step = 'intro';
    this.skipped = false;
    this.leaving = false;
  }

  preload() {
    lazyBg(this, this.kind === 'credits' ? ['bg_endgame_hub', 'bg_w12_throne'] : 'bg_endgame_hub');
  }

  create() {
    for (const k of ['particle_star', 'obj_portal_magenta', 'fx4_star', 'fx4_cosmic', 'icon_laurel', 'icon_trophy4', 'fx_sec_glow', 'mode_ascended', 'icon_lock4']) PlaceholderFactory.ensure(this, k);
    if (!Endgame.isUnlocked()) {
      // acceso directo sin endgame: nada que enseñar
      this.time.delayedCall(10, () => this.scene.start('Menu'));
      return;
    }
    if (this.kind === 'world' && !(getWorld(this.worldId).campaign === 2 && Endgame.isWorldComplete(this.worldId))) this.kind = 'unlock';
    if (this.kind === 'collection' && !(Endgame.collection().complete && !Endgame.collection().claimed)) {
      this.time.delayedCall(10, () => this.scene.start('EndgameHub', { open: 'collection' }));
      return;
    }
    if (this.kind === 'unlock') this.playUnlock();
    else if (this.kind === 'world') this.playWorld();
    else if (this.kind === 'credits') this.playCredits();
    else this.playCollection();
    Transitions.enter(this);
  }

  // ---------------------------------------------------------------------------
  // utilidades
  // ---------------------------------------------------------------------------
  later(ms, fn) {
    return this.time.delayedCall(ms, () => !this.skipped && this.sys.isActive() && fn());
  }

  go(scene, data = {}) {
    if (this.leaving) return;
    this.leaving = true;
    Transitions.go(this, scene, data);
  }

  stars(n = 70, top = 0) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const s = this.add.image(Phaser.Math.Between(10, GAME_W - 10), Phaser.Math.Between(top, GAME_H - 10), 'particle_star').setAlpha(Phaser.Math.FloatBetween(0.2, 0.9));
      s.setScale(Phaser.Math.FloatBetween(0.1, 0.34));
      this.tweens.add({ targets: s, alpha: 0.08, duration: Phaser.Math.Between(700, 2200), yoyo: true, repeat: -1, delay: Phaser.Math.Between(0, 1800) });
      out.push(s);
    }
    return out;
  }

  confetti(depth = 20) {
    const conf = this.add.particles(GAME_W / 2, -20, 'particle_star', {
      x: { min: -GAME_W / 2, max: GAME_W / 2 },
      speedY: { min: 150, max: 300 },
      speedX: { min: -70, max: 70 },
      lifespan: 5200,
      scale: { min: 0.3, max: 0.8 },
      rotate: { start: 0, end: 360 },
      frequency: 70,
      tint: [0xffc93c, 0xff8a00, 0x2ecc71, 0x4fc3f7, 0xff7ad9, 0xb388ff],
    });
    conf.setDepth(depth);
    return conf;
  }

  burst(x, y, tint = 0xffffff, n = 16, depth = 30) {
    const e = this.add.particles(x, y, 'particle_star', { speed: { min: 140, max: 420 }, lifespan: 800, scale: { start: 0.6, end: 0 }, emitting: false, tint });
    e.setDepth(depth);
    e.explode(n);
    this.time.delayedCall(1000, () => e.destroy());
  }

  rays(x, y, color, size, depth) {
    const g = this.add.graphics({ x, y }).setDepth(depth).setBlendMode('ADD');
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillStyle(color, i % 2 ? 0.16 : 0.28);
      g.fillTriangle(0, 0, Math.cos(a - 0.1) * size, Math.sin(a - 0.1) * size, Math.cos(a + 0.1) * size, Math.sin(a + 0.1) * size);
    }
    this.tweens.add({ targets: g, angle: 360, duration: 14000, repeat: -1 });
    return g;
  }

  // ---------------------------------------------------------------------------
  // 'unlock': el portal legendario y las cuatro islas
  // ---------------------------------------------------------------------------
  playUnlock() {
    Endgame.markIntroSeen();
    AudioManager.stopMusic();
    const cx = GAME_W / 2;
    const cy = GAME_H / 2 - 10;
    const dark = this.add.graphics();
    dark.fillGradientStyle(0x070a1f, 0x070a1f, 0x1c1244, 0x1c1244, 1).fillRect(0, 0, GAME_W, GAME_H);
    const sky = this.stars(70);
    const hub = sceneBg(this, 'bg_endgame_hub', { dim: 0 }).setAlpha(0).setDepth(2);
    const base = hub.scale;
    hub.setScale(base * 1.3);
    this.hubBg = hub;
    this.hubBase = base;
    this.introObjs = [dark, ...sky];

    const line = Theme.text(this, cx, 150, '¡Has salvado los ocho mundos!', { size: 54, style: 'heading', color: '#FFFFFF', stroke: '#1b1440', strokeThickness: 9 }).setAlpha(0).setDepth(10);
    const line2 = Theme.text(this, cx, 226, 'Pero, muy lejos, algo acaba de despertar…', { size: 34, color: '#D9D2FF', stroke: '#1b1440', strokeThickness: 7 }).setAlpha(0).setDepth(10);
    this.tweens.add({ targets: line, alpha: 1, y: 140, duration: 600, delay: 300 });
    this.tweens.add({ targets: line2, alpha: 1, duration: 600, delay: 1300 });
    this.introObjs.push(line, line2);

    const ray = this.rays(cx, cy, 0xff7ad9, 760, 4).setAlpha(0);
    const portal = fit(this.add.image(cx, cy, 'obj_portal_magenta'), 420).setDepth(5);
    const ps = portal.scale;
    portal.setScale(0).setAlpha(0);
    this.introObjs.push(ray, portal);
    this.later(2000, () => {
      AudioManager.play('eh_portal');
      this.tweens.add({ targets: portal, scale: ps, alpha: 1, duration: 1500, ease: 'Back.easeOut' });
      this.tweens.add({ targets: portal, angle: -360, duration: 5000, repeat: -1 });
      this.tweens.add({ targets: ray, alpha: 1, duration: 1400 });
      this.cameras.main.shake(1500, 0.004);
    });
    this.later(3900, () => {
      AudioManager.play('eh_burst');
      this.cameras.main.flash(700, 255, 255, 255);
      this.burst(cx, cy, 0xff9ae6, 40);
      this.tweens.add({ targets: portal, scale: ps * 7, alpha: 0, duration: 900, ease: 'Quad.easeIn' });
      this.tweens.add({ targets: [ray, line, line2], alpha: 0, duration: 500 });
      this.tweens.add({ targets: hub, alpha: 1, duration: 700 });
      this.tweens.add({ targets: hub, scale: base, duration: 3200, ease: 'Sine.easeOut' });
    });
    ENDGAME_WORLDS.forEach((w, i) => this.later(5200 + i * 800, () => this.revealIsland(w, i)));
    this.later(5200 + ENDGAME_WORLDS.length * 800 + 500, () => this.finishUnlock());

    this.skipBtn = new Button(this, GAME_W - 150, 70, { text: 'Saltar', width: 220, height: 76, color: 'blue', drawIcon: 'next', fontSize: 30, onClick: () => this.skip() });
    this.skipBtn.setDepth(60);
  }

  revealIsland(w, i, quick = false) {
    const cfg = HUB_ISLANDS[w.id];
    if (!cfg) return;
    if (!quick) {
      AudioManager.play('eh_reveal', { index: i });
      const ring = this.add.circle(cfg.x, cfg.y, 40).setStrokeStyle(8, cfg.glow, 1).setDepth(6);
      this.tweens.add({ targets: ring, radius: cfg.r * 1.25, alpha: 0, duration: 800, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
      this.burst(cfg.x, cfg.y, cfg.glow, 14, 7);
    }
    const c = this.add.container(cfg.x, cfg.y + cfg.r * 0.9).setDepth(12);
    const name = Theme.text(this, 0, 14, w.name, { size: 24, style: 'heading', color: '#FFFFFF', stroke: '#1b1440', strokeThickness: 6 });
    const tw = Math.max(250, name.width + 40);
    const g = this.add.graphics();
    g.fillStyle(0x0b1030, 0.78).fillRoundedRect(-tw / 2, -32, tw, 72, 20);
    g.lineStyle(4, cfg.glow, 1).strokeRoundedRect(-tw / 2, -32, tw, 72, 20);
    c.add([g, Theme.text(this, 0, -14, `Mundo ${w.id}`, { size: 20, style: 'heading', color: '#FFE082' }), name]);
    if (quick) return;
    c.setScale(0.3).setAlpha(0);
    this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 380, ease: 'Back.easeOut' });
  }

  finishUnlock() {
    if (this.step === 'done') return;
    this.step = 'done';
    if (this.skipBtn) this.skipBtn.setVisible(false);
    AudioManager.play('v4_endgame');
    AudioManager.playMusic('endgame_hub');
    const g = this.add.graphics().setDepth(14);
    g.fillGradientStyle(0x0b1030, 0x0b1030, 0x0b1030, 0x0b1030, 0.85, 0.85, 0, 0).fillRect(0, 0, GAME_W, 250);
    g.fillGradientStyle(0x0b1030, 0x0b1030, 0x0b1030, 0x0b1030, 0, 0, 0.85, 0.85).fillRect(0, GAME_H - 220, GAME_W, 220);
    const t = Theme.title(this, GAME_W / 2, 92, '¡Endgame desbloqueado!', 76).setDepth(15);
    t.setScale(0.4).setAlpha(0);
    this.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 500, ease: 'Back.easeOut' });
    const s = Theme.text(this, GAME_W / 2, 176, 'Una segunda aventura: cuatro mundos legendarios, jefes nuevos y muchos retos.', { size: 30, color: '#FFFFFF', stroke: '#1b1440', strokeThickness: 7, wrap: 1300 }).setDepth(15).setAlpha(0);
    this.tweens.add({ targets: s, alpha: 1, duration: 500, delay: 350 });
    const b = new Button(this, GAME_W / 2, GAME_H - 96, { text: '¡Vamos allá!', width: 420, height: 104, color: 'ok', drawIcon: 'play', fontSize: 44, onClick: () => this.go('EndgameHub', { worldId: 9 }) });
    b.setDepth(16);
    this.tweens.add({ targets: b, scale: 1.06, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 600 });
    this.doneBtn = b;
    this.finish = () => this.go('EndgameHub', { worldId: 9 });
  }

  /** Salta la presentación: deja el mapa con las cuatro islas rotuladas y el botón final */
  skip() {
    if (this.kind !== 'unlock' || this.step === 'done') return;
    this.skipped = true;
    this.tweens.killAll();
    this.cameras.main.resetFX();
    for (const o of this.introObjs || []) o.destroy();
    this.introObjs = [];
    this.hubBg.setAlpha(1).setScale(this.hubBase);
    ENDGAME_WORLDS.forEach((w, i) => this.revealIsland(w, i, true));
    this.finishUnlock();
  }

  // ---------------------------------------------------------------------------
  // 'world': mundo completado
  // ---------------------------------------------------------------------------
  playWorld() {
    const w = getWorld(this.worldId);
    const boss = getEndgameBoss(w.finalBoss);
    Endgame.markCelebrated(w.id);
    sceneBg(this, 'bg_endgame_hub', { dim: 0.55 });
    this.confetti(1);
    AudioManager.play('eh_fanfare');
    AudioManager.playMusic('endgame_hub');
    const panel = new Panel(this, GAME_W / 2, GAME_H / 2 + 30, 1180, 700, { title: '¡Mundo completado!', ribbonColor: Phaser.Display.Color.ValueToColor(w.color).darken(10).color });
    panel.setDepth(5);
    panel.popIn();
    // jefe vencido (versión herida) con laurel
    const hurt = boss ? `${boss.texture}_hurt` : null;
    const tex = hurt && this.textures.exists(hurt) ? hurt : boss ? PlaceholderFactory.ensure(this, boss.texture) || boss.texture : null;
    const disc = this.add.graphics();
    disc.fillStyle(COLORS.border, 1).fillCircle(-390, -90, 158);
    disc.fillStyle(Phaser.Display.Color.ValueToColor(w.color).darken(30).color, 1).fillCircle(-390, -90, 150);
    panel.add(disc);
    if (tex && this.textures.exists(tex)) panel.add(fit(this.add.image(-390, -94, tex), 270));
    const lau = fit(this.add.image(-390, 60, 'icon_laurel'), 150);
    panel.add(lau);
    this.tweens.add({ targets: lau, scale: lau.scale * 1.08, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    panel.add(Theme.text(this, -390, 150, boss ? `¡${boss.short} ha caído!` : '¡Jefe vencido!', { size: 28, style: 'heading', color: '#1E8E4E' }));

    panel.add(Theme.text(this, 170, -230, w.name, { size: 40, style: 'heading', color: '#2B2D42', wrap: 700 }));
    const ws = Endgame.worlds().find((x) => x.id === w.id);
    panel.add(Theme.text(this, 170, -176, `Estrellas: ${ws.stars} de ${ws.maxStars}   ·   ${Endgame.worldPercent(w.id)} % completado`, { size: 25, color: '#8A5A2B' }));
    panel.add(Theme.text(this, 170, -118, 'Se ha abierto:', { size: 30, style: 'heading', color: '#6A3FD1' }));
    // lo que se abre DE VERDAD con este mundo
    const news = [];
    const next = ENDGAME_WORLDS.find((x) => x.requiresWorld === w.id);
    if (next) news.push(['fx4_cosmic', `Nuevo mundo: ${next.name}`]);
    if (Endgame.hasAscended(w.id)) news.push(['mode_ascended', 'Versión ascendida de este mundo']);
    const lairs = ENDGAME_BOSSES.filter((b) => b.kind === 'lair' && LAIR_REQUIRES[b.id] === w.id).map((b) => b.short);
    if (lairs.length) news.push(['icon_trophy4', `Guaridas: ${lairs.join(' y ')}`]);
    if (!next) news.push(['fx4_star', 'Título: Leyenda del Multiverso']);
    news.forEach(([icon, text], i) => {
      const y = -56 + i * 70;
      const row = this.add.container(170, y);
      const g = this.add.graphics();
      g.fillStyle(COLORS.border, 1).fillRoundedRect(-333, -31, 666, 62, 18);
      g.fillStyle(0xfffaf0, 1).fillRoundedRect(-330, -28, 660, 56, 16);
      row.add(g);
      row.add(fit(this.add.image(-290, 0, PlaceholderFactory.ensure(this, icon) || icon), 50));
      const t = Theme.text(this, -250, 0, text, { size: 25, style: 'heading', color: '#2B2D42' }).setOrigin(0, 0.5);
      if (t.width > 560) t.setScale(560 / t.width);
      row.add(t);
      panel.add(row);
      row.setAlpha(0);
      row.x += 60;
      this.tweens.add({ targets: row, alpha: 1, x: 170, duration: 320, delay: 700 + i * 260, ease: 'Quad.easeOut', onStart: () => AudioManager.play('v4_reward') });
    });
    const last = !next;
    this.finish = () => (last ? this.go('EndgameCinema', { kind: 'credits' }) : this.go('EndgameHub', { worldId: next.id }));
    const b = new Button(this, 170, 268, { text: last ? '¡Gran final!' : 'Continuar', width: 400, height: 96, color: last ? 'gold' : 'ok', drawIcon: 'next', fontSize: 40, onClick: () => this.finish() });
    panel.add(b);
    this.doneBtn = b;
    this.tweens.add({ targets: b, scale: 1.06, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 1800 });
    this.step = 'done';
  }

  // ---------------------------------------------------------------------------
  // 'credits': celebración final tras Astrion
  // ---------------------------------------------------------------------------
  playCredits() {
    Endgame.markCreditsSeen();
    sceneBg(this, this.textures.exists('bg_w12_throne') ? 'bg_w12_throne' : 'bg_endgame_hub', { dim: 0.5 });
    this.rays(GAME_W / 2, 250, 0xffe082, 900, 1);
    this.confetti(2);
    AudioManager.play('eh_fanfare');
    AudioManager.playMusic('endgame_hub');
    const t = Theme.title(this, GAME_W / 2, 96, '¡Leyenda del Multiverso!', 80).setDepth(10);
    t.setScale(0.3).setAlpha(0);
    this.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 600, ease: 'Back.easeOut' });
    let name = '';
    let st = {};
    try {
      name = (Profile.summary().name || '').trim();
      st = Profile.stats();
    } catch (e) {
      console.warn('[EndgameCinema] perfil', e);
    }
    const lines = [
      [name ? `${name}, has vencido a Astrion, el Dios de las Estrellas.` : 'Has vencido a Astrion, el Dios de las Estrellas.', 34, '#FFFFFF'],
      ['Los doce mundos están a salvo gracias a tus multiplicaciones.', 30, '#D9D2FF'],
      ['', 16, '#FFFFFF'],
      [`Estrellas conseguidas: ${st.stars ?? 0}`, 30, '#FFE082'],
      [`Multiplicaciones acertadas: ${st.correct ?? 0}`, 30, '#FFE082'],
      [`Jefes vencidos: ${st.bosses ?? 0}`, 30, '#FFE082'],
      ['', 16, '#FFFFFF'],
      ['MULTIPLICA BIRDS', 44, '#FFFFFF'],
      ['Una aventura para aprender las tablas jugando', 26, '#D9D2FF'],
      ['¡Gracias por jugar!', 36, '#FFFFFF'],
      ['', 16, '#FFFFFF'],
      ['Y todavía te esperan los mundos ascendidos, las guaridas,', 26, '#D9D2FF'],
      ['la Torre del Caos, la Supervivencia y los desafíos legendarios.', 26, '#D9D2FF'],
    ];
    let y = 184;
    lines.forEach(([text, size, color], i) => {
      if (text) {
        const tx = Theme.text(this, GAME_W / 2, y + 30, text, { size, style: size >= 34 ? 'heading' : 'body', color, stroke: '#1b1440', strokeThickness: 7 }).setDepth(10).setAlpha(0);
        if (tx.width > GAME_W - 120) tx.setScale((GAME_W - 120) / tx.width);
        this.tweens.add({ targets: tx, alpha: 1, y, duration: 500, delay: 500 + i * 330 });
      }
      y += size + 12;
    });
    // la bandada celebra
    ['bird_red', 'bird_yellow', 'bird_blue', 'bird_black', 'bird_green', 'bird_gold'].filter((k) => this.textures.exists(k)).forEach((k, i, arr) => {
      const x = GAME_W / 2 + (i - (arr.length - 1) / 2) * 110;
      const b = fit(this.add.image(x, 748, k), 72).setDepth(10);
      this.tweens.add({ targets: b, y: 722, duration: 380, yoyo: true, repeat: -1, delay: i * 120, ease: 'Quad.easeOut' });
    });
    const col = Endgame.collection();
    const toCollection = col.complete && !col.claimed;
    this.finish = () => (toCollection ? this.go('EndgameCinema', { kind: 'collection' }) : this.go('EndgameHub', { worldId: 12 }));
    const b = new Button(this, GAME_W / 2, 842, { text: toCollection ? '¡Mi premio!' : 'Continuar', width: 400, height: 92, color: 'gold', drawIcon: 'next', fontSize: 40, onClick: () => this.finish() });
    b.setDepth(12).setAlpha(0);
    this.tweens.add({ targets: b, alpha: 1, duration: 400, delay: 2600 });
    this.doneBtn = b;
    this.step = 'done';
  }

  // ---------------------------------------------------------------------------
  // 'collection': premio de la Colección del Multiverso
  // ---------------------------------------------------------------------------
  playCollection() {
    const before = Endgame.collection();
    const got = Endgame.claimCollection(); // entrega real (una sola vez)
    this.claimed = !!got;
    sceneBg(this, 'bg_endgame_hub', { dim: 0.6 });
    this.rays(GAME_W / 2, 420, 0xb388ff, 820, 1);
    this.confetti(2);
    AudioManager.play('eh_fanfare');
    AudioManager.playMusic('endgame_hub');
    Theme.title(this, GAME_W / 2, 90, '¡Colección completada!', 72).setDepth(10);
    Theme.text(this, GAME_W / 2, 168, before.name, { size: 34, style: 'heading', color: '#FFFFFF', stroke: '#1b1440', strokeThickness: 7 }).setDepth(10);
    // las cuatro reliquias vuelan a su sitio
    before.pieces.forEach((pc, i) => {
      const x = GAME_W / 2 + (i - 1.5) * 250;
      const y = 300;
      const g = this.add.graphics().setDepth(9);
      g.fillStyle(COLORS.border, 1).fillCircle(x, y, 84);
      g.fillStyle(0xfff3c4, 1).fillCircle(x, y, 78);
      g.lineStyle(6, COLORS.gold, 1).strokeCircle(x, y, 72);
      const tex = PlaceholderFactory.ensure(this, pc.texture) || pc.texture;
      const im = fit(this.add.image(x, y, tex), 116).setDepth(10);
      const s = im.scale;
      im.setScale(s * 3).setAlpha(0);
      this.tweens.add({ targets: im, scale: s, alpha: 1, duration: 420, delay: 400 + i * 300, ease: 'Back.easeOut', onComplete: () => this.burst(x, y, 0xffe082, 10) });
      Theme.text(this, x, y + 108, pc.name, { size: 22, style: 'heading', color: '#FFFFFF', stroke: '#1b1440', strokeThickness: 6 }).setDepth(10);
    });
    // premio
    const rw = before.reward;
    const panel = new Panel(this, GAME_W / 2, 610, 1100, 250);
    panel.setDepth(8).setAlpha(0);
    this.tweens.add({ targets: panel, alpha: 1, duration: 400, delay: 1900, onStart: () => AudioManager.play('eh_claim') });
    panel.add(Theme.text(this, 0, -92, 'Tu premio', { size: 32, style: 'heading', color: '#3949AB' }));
    const wtex = PlaceholderFactory.ensure(this, rw.cosmeticTexture) || rw.cosmeticTexture;
    const wings = fit(this.add.image(-380, 10, wtex), 150);
    panel.add(wings);
    this.tweens.add({ targets: wings, y: 0, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    panel.add(Theme.text(this, -180, 10, `${rw.cosmeticName}\n(en tu vestidor)`, { size: 25, style: 'heading', color: '#2B2D42', wrap: 240 }));
    panel.add(fit(this.add.image(50, 6, PlaceholderFactory.ensure(this, 'chest_legend_closed') || 'chest_legend_closed'), 140));
    panel.add(Theme.text(this, 210, 10, 'Cofre\nlegendario', { size: 25, style: 'heading', color: '#2B2D42' }));
    if (this.textures.exists('icon_coin')) panel.add(fit(this.add.image(350, 10, 'icon_coin'), 64));
    panel.add(Theme.text(this, 450, 10, `${rw.coins} monedas\n${rw.gems} gemas`, { size: 25, style: 'heading', color: '#2B2D42' }));
    this.finish = () => this.go('EndgameHub', { open: 'collection' });
    const b = new Button(this, GAME_W / 2, 812, { text: '¡Genial!', width: 380, height: 92, color: 'ok', fontSize: 42, onClick: () => this.finish() });
    b.setDepth(12);
    this.doneBtn = b;
    this.step = 'done';
  }
}
