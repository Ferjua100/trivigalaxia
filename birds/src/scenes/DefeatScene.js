// Derrota: mensaje de ánimo (nunca castigador), consejo y botones Reintentar / Mapa.
import { mapSceneFor } from '../ui/MapProgress.js';
import { GAME_W, GAME_H, COLORS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import { getWorld } from '../data/worlds.js';
import Theme from '../ui/Theme.js';
import Panel from '../ui/Panel.js';
import Button from '../ui/Button.js';
import Transitions from '../ui/Transitions.js';
import { enSuSitio } from '../../casa/juego/Premios.js';

// El mensaje depende de cuántos gremlins quedaron en pie: "por muy poco" solo si quedaba 1.
const MESSAGES_CLOSE = [
  '¡Uf, por muy poco! Solo quedaba un gremlin. ¡A la próxima lo consigues!',
  '¡Casi, casi! Te faltó un gremlin. ¡Tú puedes!',
];
const MESSAGES = [
  '¡Los gremlins han resistido esta vez, pero tú eres más fuerte!',
  '¡Buen intento! Cada tiro te hace mejor.',
  '¡No pasa nada! Practicar es la mejor forma de aprender.',
];
const TIPS = [
  'Consejo: apunta a la base de las torres para que se derrumben.',
  'Consejo: el cristal se rompe con facilidad, ¡y la piedra aguanta mucho!',
  'Consejo: acierta 3 seguidas para conseguir un disparo potenciado.',
  'Consejo: un tiro alto y bombeado cae con más fuerza desde arriba.',
];

export default class DefeatScene extends Phaser.Scene {
  constructor() {
    super('Defeat');
  }

  init(data) {
    this.d = { worldId: 1, levelIndex: 0, mode: 'campaign', levelId: '1-1', levelName: '', ...data };
  }

  create() {
    const d = this.d;
    const world = getWorld(d.worldId);
    const key = this.textures.exists(world.bg) ? world.bg : 'title_art';
    const bg = this.add.image(GAME_W / 2, GAME_H / 2, key);
    bg.setScale(Math.max(GAME_W / bg.width, GAME_H / bg.height));
    this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0b1630, 0.55);

    const close = d.enemiesLeft === 1;
    const title = close ? '¡Casi lo logras!' : '¡Otra vez será!';
    const panel = new Panel(this, GAME_W / 2, GAME_H / 2 + 40, 860, 660, { title, ribbonColor: COLORS.bad });
    panel.popIn();
    // INTEGRACIÓN 2.0: en un desafío se muestra su nombre y el motivo (tiempo, vidas, pájaros)
    const ch = d.mode === 'challenge' && d.extra && d.extra.challenge ? d.extra.challenge : null;
    // 3.0 (secrets): en un nivel secreto, su nombre y el motivo amable que deja ChallengeSystem (tiempo, vidas, cofres…)
    const sx = d.mode === 'secret' ? (d.extra && d.extra.secret) || { name: d.levelName } : null;
    const header = d.nav && d.modeLabel ? `${d.modeLabel}: ${d.levelName}` : ch ? `Desafío: ${ch.name}` : sx ? `Nivel secreto: ${sx.name || d.levelName}` : `${d.levelId}  ${d.levelName}`;
    panel.add(Theme.text(this, 0, -230, header, { size: 32, style: 'heading', color: '#8A5A2B' }));

    // gremlin burlón saltando
    const g = this.add.image(0, -100, 'enemy_basic');
    g.setScale(170 / Math.max(g.width, g.height));
    panel.add(g);
    this.tweens.add({ targets: g, y: -125, scaleY: g.scaleY * 0.92, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    panel.add(Theme.text(this, 0, 30, Phaser.Utils.Array.GetRandom(close ? MESSAGES_CLOSE : MESSAGES), { size: 34, style: 'heading', color: '#2B2D42', wrap: 740 }));
    panel.add(Theme.text(this, 0, 115, ch && ch.text ? ch.text : sx && sx.text ? sx.text : Phaser.Utils.Array.GetRandom(TIPS), { size: 28, color: '#5D3A1A', wrap: 720 }));

    // [web] las multiplicaciones bien hechas también pagan aquí
    const pago = Theme.text(this, 0, 160, '', { size: 26, style: 'heading', color: '#D99A10', stroke: '#FFFFFF', strokeThickness: 5 });
    panel.add(pago);
    enSuSitio(this, pago, d.premio);

    const retry = new Button(this, 150, 230, {
      text: 'Reintentar',
      width: 320,
      height: 100,
      color: 'ok',
      drawIcon: 'restart',
      // 4.0: en un modo inyectable (d.nav) se repite lo que diga el modo
      onClick: () => (d.nav && d.nav.retry ? Transitions.go(this, d.nav.retry.scene, d.nav.retry.data || {}) : Transitions.go(this, 'Game', { worldId: d.worldId, levelIndex: d.levelIndex, mode: d.mode, table: d.table, challengeId: d.challengeId, bossOverride: d.bossOverride, secretId: d.secretId /* 3.0 */ })),
    });
    panel.add(retry);
    retry.setScrollFactor(0);
    this.tweens.add({ targets: retry, scale: 1.06, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const mapTo = mapSceneFor(d.worldId); // 4.0
    const map = new Button(this, -190, 230, { text: d.nav && d.nav.exit ? 'Salir' : d.mode === 'challenge' ? 'Desafíos' : sx ? 'Niveles' : 'Mapa', width: 260, height: 100, color: 'blue', drawIcon: 'map', onClick: () => (d.nav && d.nav.exit ? Transitions.go(this, d.nav.exit.scene, d.nav.exit.data || {}) : d.mode === 'challenge' ? Transitions.go(this, 'Challenges', {}) : sx ? Transitions.go(this, 'LevelSelect', { worldId: d.worldId, secretId: d.secretId }) : Transitions.go(this, mapTo.scene, mapTo.data)) });
    panel.add(map);
    map.setScrollFactor(0);

    Transitions.enter(this);
    AudioManager.playMusic('menu');
  }
}
