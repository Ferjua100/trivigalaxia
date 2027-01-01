// Escena global 'Overlay': avisos (logros, subidas de nivel, misiones, pájaros nuevos…) que se
// muestran POR ENCIMA de cualquier escena, también durante la partida y en las transiciones.
// No tiene objetos interactivos, así que no bloquea los toques de la escena de debajo.
// Solo está activa mientras hay avisos que enseñar; después se duerme (así no aparece como
// escena activa en las herramientas de QA).
//
// Uso desde cualquier módulo:
//   import { Overlay } from '../scenes/OverlayScene.js';
//   Overlay.notify({kind:'achievement'|'levelup'|'mission'|'bird'|'toast', title, text, icon, tier, color});

import { GAME_W, GAME_H, COLORS, FONTS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import { TIERS } from '../data/achievements.js';
import { badgeKey, ensureBadgeTextures } from '../ui/Badges.js';

const KEY = 'Overlay';
const queue = [];
let gameRef = null;

const HEADERS = {
  achievement: '¡Logro desbloqueado!',
  levelup: '¡Subes de nivel!',
  mission: 'Misión diaria',
  bird: '¡Nuevo amigo!',
  chest: '¡Cofre conseguido!',
  toast: '',
};

const KIND_COLORS = {
  achievement: COLORS.gold,
  levelup: COLORS.primary,
  mission: COLORS.ok,
  bird: COLORS.blue,
  chest: 0x9c6ade,
  toast: COLORS.primary,
};

export const Overlay = {
  setGame(game) {
    if (game) gameRef = game;
    if (queue.length) this.ensureRunning();
  },

  /** Añade un aviso a la cola */
  notify(n) {
    if (!n) return;
    if (queue.length > 8) queue.shift(); // nunca acumular demasiados
    queue.push(n);
    this.ensureRunning();
  },

  /** Aviso sencillo de una línea */
  toast(text, o = {}) {
    this.notify({ kind: 'toast', title: text, ...o });
  },

  pending() {
    return queue.length;
  },

  /** ¿Hay un aviso en pantalla ahora mismo? (las pistas de la partida esperan a que se vaya) */
  busy() {
    if (!gameRef) return false;
    const sc = gameRef.scene.getScene(KEY);
    return !!(sc && sc.sys.isActive() && sc.showing);
  },

  ensureRunning() {
    if (!gameRef) return;
    const mgr = gameRef.scene;
    const sc = mgr.getScene(KEY);
    if (!sc) return;
    try {
      if (!sc.sys.isActive()) mgr.run(KEY);
      else sc.pump();
      mgr.bringToTop(KEY);
    } catch (e) {
      // la escena aún no está lista: se mostrará al arrancar
    }
  },
};

export default class OverlayScene extends Phaser.Scene {
  constructor() {
    super({ key: KEY, active: false });
  }

  create() {
    this.showing = null;
    ensureBadgeTextures(this);
    this.events.on('wake', () => this.pump());
    this.pump();
  }

  /** Muestra el siguiente aviso si no hay otro en pantalla; si la cola está vacía, se duerme */
  pump() {
    if (this.showing) return;
    // Durante la partida, las PISTAS de las mecánicas (api.hint) salen en la misma zona y tienen prioridad:
    // el aviso espera a que el niño las haya leído (como mucho 15 s) en vez de taparlas.
    if (queue.length && this.hintInTheWay()) {
      this.waited = (this.waited || 0) + 300;
      if (this.waited < 15000) {
        if (!this.retry) {
          this.retry = this.time.delayedCall(300, () => {
            this.retry = null;
            this.pump();
          });
        }
        return;
      }
    }
    this.waited = 0;
    let n = queue.shift();
    if (!n) {
      this.time.delayedCall(50, () => {
        if (!this.showing && !queue.length && this.sys.isActive()) this.scene.sleep();
      });
      return;
    }
    // varios logros seguidos → UN solo aviso combinado ("¡3 logros nuevos!") en vez de una cola larga
    if (n.kind === 'achievement' && queue.length && queue[0].kind === 'achievement') {
      const list = [n];
      while (queue.length && queue[0].kind === 'achievement') list.push(queue.shift());
      const order = ['bronze', 'silver', 'gold', 'diamond'];
      const best = list.reduce((m, x) => (order.indexOf(x.tier) > order.indexOf(m.tier) ? x : m), list[0]);
      n = {
        kind: 'achievement',
        header: '¡Logros desbloqueados!',
        title: `¡${list.length} logros nuevos!`,
        text: list.map((x) => x.title).join(' · '),
        tier: best.tier,
      };
    }
    this.showBanner(n);
  }

  /** ¿Hay una pista de la partida visible (o a punto de salir) donde iría el aviso? */
  hintInTheWay() {
    const game = this.scene.get('Game');
    if (!game || !game.sys.isActive() || game.paused || !game.api) return false;
    const api = game.api;
    if (api.hintShown && api.hintShown.scene) return true;
    return game.state === 'AIM' && !!(api.hintQueue && api.hintQueue.length);
  }

  /**
   * Aviso compacto. En menús entra por la esquina INFERIOR DERECHA: así nunca tapa la barra
   * superior de las escenas (título, pestañas, monedas) ni el título del panel de pausa.
   */
  showBanner(n) {
    const kind = n.kind || 'toast';
    const color = n.color ?? (n.tier && TIERS[n.tier] ? TIERS[n.tier].color : KIND_COLORS[kind] ?? COLORS.primary);
    const header = n.header ?? HEADERS[kind] ?? '';
    const w = 520;
    const h = header ? 124 : 100;
    // Dónde aparece:
    //  - en los menús, con la partida en pausa o con la pregunta/explicación en pantalla: esquina
    //    inferior derecha (entra desde la derecha; el panel central queda libre);
    //  - apuntando o en vuelo: arriba en el centro, bajo el marcador (zona de cielo), para no tapar
    //    la estructura ni los gremlins, que están abajo a la derecha.
    const game = this.scene.get('Game');
    const modal = game && (game.state === 'QUESTION' || game.state === 'EXPLAIN' || game.state === 'WIN' || game.state === 'LOSE');
    const inGame = !!(game && game.sys.isActive() && !game.paused && !modal);
    const tx0 = inGame ? GAME_W / 2 : GAME_W - w / 2 - 18; // posición final (centro del aviso)
    const ty0 = inGame ? 128 + h / 2 : GAME_H - h / 2 - 12;
    const from = inGame ? { x: tx0, y: -h } : { x: GAME_W + w / 2 + 30, y: ty0 };
    const c = this.add.container(from.x, from.y);
    this.showing = c;

    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3).fillRoundedRect(-w / 2, -h / 2 + 8, w, h, 28);
    g.fillStyle(COLORS.border, 1).fillRoundedRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10, 32);
    g.fillStyle(COLORS.panel, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 27);
    // círculo de color con el icono
    const r = 40;
    const cx = -w / 2 + 54;
    g.fillStyle(color, 1).fillCircle(cx, 0, r);
    g.fillStyle(0xffffff, 0.35).fillCircle(cx - 10, -13, 14);
    g.lineStyle(5, COLORS.border, 1).strokeCircle(cx, 0, r);
    c.add(g);

    // icono: insignia del color del logro o el icono indicado
    let iconKey = n.icon;
    if (kind === 'achievement' && n.tier) iconKey = badgeKey(this, n.tier);
    if (iconKey && this.textures.exists(iconKey)) {
      const ic = this.add.image(cx, 2, iconKey);
      const src = ic.texture.getSourceImage();
      ic.setScale(62 / Math.max(src.width || 1, src.height || 1));
      c.add(ic);
      this.tweens.add({ targets: ic, angle: { from: -10, to: 10 }, duration: 500, yoyo: true, repeat: 3, ease: 'Sine.easeInOut' });
    }

    const tx = -w / 2 + 108;
    const maxW = w - 128;
    const fit = (t) => {
      if (t.width > maxW) t.setScale(maxW / t.width);
      return t;
    };
    // líneas: [cabecera], título, [texto]
    const lines = [];
    if (header) {
      const hc = Phaser.Display.Color.ValueToColor(color).darken(25).rgba;
      lines.push(this.add.text(tx, 0, header.toUpperCase(), { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '22px', color: hc }).setOrigin(0, 0.5));
    }
    lines.push(this.add.text(tx, 0, n.title || '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '34px', color: '#2B2D42' }).setOrigin(0, 0.5));
    if (n.text) lines.push(this.add.text(tx, 0, n.text, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '22px', color: '#8A5A2B' }).setOrigin(0, 0.5));
    const gapY = 36;
    lines.forEach((t, i) => {
      t.y = (i - (lines.length - 1) / 2) * gapY;
      c.add(fit(t));
    });

    // brillo que cruza el aviso
    const shine = this.add.rectangle(-w / 2, 0, 36, h, 0xffffff, 0.35).setAngle(18);
    c.add(shine);
    const maskG = this.make.graphics({}, false);
    maskG.fillRoundedRect(tx0 - w / 2, ty0 - h / 2, w, h, 27);
    shine.setMask(maskG.createGeometryMask());

    AudioManager.play(kind === 'levelup' ? 'victory' : kind === 'achievement' ? 'star' : 'coin', { index: 2 });
    const hold = n.duration ? Math.max(1500, Number(n.duration) || 0) : queue.length > 1 ? 1500 : 2300; // n.duration: avisos que hay que poder leer con calma
    this.tweens.add({
      targets: c,
      x: tx0,
      y: ty0,
      duration: 420,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({ targets: shine, x: w / 2 + 40, duration: 700, ease: 'Sine.easeInOut' });
        this.tweens.add({
          targets: c,
          x: from.x,
          y: from.y - (inGame ? 20 : 0),
          delay: hold,
          duration: 300,
          ease: 'Back.easeIn',
          onComplete: () => {
            c.destroy();
            maskG.destroy();
            this.showing = null;
            this.pump();
          },
        });
      },
    });
  }
}
