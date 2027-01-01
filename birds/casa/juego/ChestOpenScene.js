// Multiplica Birds en la web · LOS COFRES DE ADORNOS ('ChestOpen'), en lugar de src/scenes/ChestOpenScene.js. Entrada: { back?, backData?, id?, auto? }.
// A la izquierda, el cofre que se va a abrir; a la derecha, qué puede salir (con la tabla del sorteo) y los trozos del adorno que se busca; abajo, los demás
// cofres, o cómo se gana uno. Qué hay dentro lo decide el servidor al abrirlo: si no hay conexión, el cofre se queda cerrado y no se pierde.
import { GAME_H, GAME_W, COLORS } from '../../src/config/constants.js';
import AudioManager from '../../src/core/AudioManager.js';
import EventBus from '../../src/core/EventBus.js';
import PlaceholderFactory from '../../src/core/PlaceholderFactory.js';
import { getCosmetic } from '../../src/data/cosmetics.js';
import Button from '../../src/ui/Button.js';
import ChestOpening, { STYLE } from '../../src/ui/ChestOpening.js';
import Theme from '../../src/ui/Theme.js';
import Toast from '../../src/ui/Toast.js';
import TopBar from '../../src/ui/TopBar.js';
import Transitions from '../../src/ui/Transitions.js';
import { card, lazyBg, pic, sceneBg } from '../../src/ui/V4Kit.js';
import { makeItemThumb } from '../../src/ui/shop/ItemVisual.js';
import { NORMAL } from '../../../shared/cofres-de-juego.js';
import { adornoPorId } from '../../../shared/birds/adornos.js';
import { cofrePorMotivo, frase } from '../../../shared/birds/cofres.js';
import { AYUDAS, TROZOS } from '../../../shared/birds/economia.js';
import Cuenta from '../cuenta.js';
import { COMO_SE_ABREN, barra, candados } from './Candados.js';
import Chests, { TIER_INFO } from './Chests.js';

export const armario = (d) => ({ tengo: d.adornos, mundos: d.mundos, busca: d.busca, trozos: d.trozos, ayudas: d.ayudas, pajaros: d.pajaros });
/** «¿Qué puede salir?» de un cofre de la cuenta, o del próximo si aún no hay ninguno. */
export const quePuede = (cofre = null) => { const d = Cuenta.datos; return frase(armario(d), { clase: cofre?.clase ?? (d.faltanParaGran === 1 ? 'gran' : NORMAL), ...(cofre && cofrePorMotivo(cofre.motivo)) }, cofre ? null : d.candados); };
/** Lo que ha salido, como fichas de la apertura. */
export const fichas = ({ adorno, trozos, junto, ayuda }) => [
  ...[adorno, junto].filter(Boolean).map((id) => { const c = getCosmetic(id); return { type: 'cosmetic', id, rarity: c?.rarity ?? adornoPorId(id).rareza, slot: c?.slot, name: c?.name ?? adornoPorId(id).nombre }; }),
  ...(ayuda ? [{ type: 'powerup', id: AYUDAS[ayuda].juego, amount: 1 }] : []), ...(trozos ? [{ type: 'fragments', amount: trozos }] : []),
];

export default class ChestOpenScene extends Phaser.Scene {
  constructor() { super('ChestOpen'); }
  init(d) { this.vuelve = d?.back || 'Menu'; this.vuelveCon = d?.backData || {}; this.elegido = d?.id ?? null; this.sola = !!d?.auto; this.abriendo = false; }
  preload() { lazyBg(this, 'bg_shop'); }
  create() {
    sceneBg(this, 'bg_shop', { dim: 0.62, color: 0x1a0f2e });
    this.bar = new TopBar(this, { title: 'Cofres de adornos', back: this.vuelve, backData: this.vuelveCon, coins: Cuenta.monedas, ribbonColor: COLORS.goldDark });
    ['icon_fragment4', 'fx_chest_glow', 'fx_chest_ray'].forEach((k) => PlaceholderFactory.ensure(this, k));
    this.capa = this.add.container(0, 0);
    const alCambiar = () => { if (this.sys.isActive() && !this.abriendo) this.pinta(); };
    EventBus.on('cuenta', alCambiar); this.events.once('shutdown', () => EventBus.off('cuenta', alCambiar));
    this.pinta();
    Transitions.enter(this);
    AudioManager.playMusic('menu');
    if (this.sola && Chests.count()) this.time.delayedCall(450, () => this.abrir());
  }
  get cofre() { const l = Chests.lista(); return l.find((c) => c.id === this.elegido) ?? l[0] ?? null; }

  pinta() {
    const L = this.capa, pon = (o) => (L.add(o), o), { datos } = Cuenta, cofre = this.cofre, x = 480;
    this.tweens.killTweensOf(L.list); L.removeAll(true); this.bar.coins.setValue(Cuenta.monedas);
    const claro = { style: 'heading', color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 7 };
    // ---- el cofre
    const tier = cofre?.tier ?? (datos.faltanParaGran === 1 ? 'epic' : 'wood'), st = STYLE[tier];
    const luz = pon(pic(this, x, 372, 'fx_chest_glow', 560)).setTint(st.color).setAlpha(cofre ? 0.5 : 0.18).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: luz, alpha: cofre ? 0.72 : 0.24, scale: luz.scale * 1.08, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    pon(this.add.ellipse(x, 515, 300, 44, 0x000000, 0.35));
    const dibujo = pon(pic(this, x, 372, `${TIER_INFO[tier].texture}_closed`, 290)).setAlpha(cofre ? 1 : 0.5);
    this.tweens.add({ targets: dibujo, y: 358, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    if (datos.todo) {
      pon(Theme.text(this, x, 168, '¡Tienes todos los adornos!', { ...claro, size: 46, style: 'title', color: '#FFE082' }));
      pon(Theme.text(this, x, 610, 'Ya no quedan cofres por ganar.\n¡Póntelos en Vestir!', { ...claro, size: 28 }));
    } else {
      pon(Theme.text(this, x, 168, TIER_INFO[tier].name, { ...claro, size: 48, style: 'title', color: st.title, strokeThickness: 10 }));
      if (cofre) this.boton = pon(new Button(this, x, 612, { text: 'Abrir', width: 360, height: 92, fontSize: 40, color: 'ok', onClick: () => this.abrir() }));
      else pon(Theme.text(this, x, 606, datos.profe ? 'Con tu cuenta de profe ya lo tienes todo:\nno hay cofres que ganar.' : 'Ahora no tienes ninguno por abrir.\n¡Juega y gana el próximo!', { ...claro, size: 28 }));
    }
    // ---- qué puede salir, y lo que se busca
    const X = 1180, W = 700, busca = datos.busca && adornoPorId(datos.busca);
    pon(card(this, X, 398, W, 500));
    pon(Theme.text(this, X, 190, '¿Qué puede salir?', { size: 36, style: 'heading', color: '#2B2D42' }));
    pon(Theme.text(this, X, 222, datos.todo ? 'Nada más: ya lo tienes todo.' : quePuede(cofre).replace(/^[^.]*\. /, ''), { size: 27, color: '#5D3A1A', wrap: W - 80 })).setOrigin(0.5, 0);
    const g = pon(this.add.graphics()); g.fillStyle(0xf3e3c3, 1).fillRoundedRect(X - W / 2 + 30, 396, W - 60, 220, 22);
    if (busca) {
      const pieza = getCosmetic(busca.id);
      if (pieza) pon(makeItemThumb(this, pieza, 150, {})).setPosition(X - W / 2 + 130, 506);
      pon(Theme.text(this, X + 90, 434, 'Estás buscando', { size: 23, color: '#8A5A2B' })); pon(Theme.text(this, X + 90, 474, busca.nombre, { size: 30, style: 'heading', color: '#2B2D42', wrap: 440 }));
      pon(barra(this, X + 90, 528, 380, datos.trozos, TROZOS[busca.rareza])); pon(Theme.text(this, X + 90, 578, 'Con todos sus trozos, es tuyo.', { size: 22, color: '#8A5A2B' }));
    } else if (datos.todo || datos.profe) pon(Theme.text(this, X, 506, 'Los adornos se ponen en Vestir.', { size: 27, style: 'heading', color: '#8A5A2B' }));
    else {
      pon(pic(this, X - W / 2 + 130, 506, 'icon_fragment4', 110));
      pon(Theme.text(this, X + 90, 506, `Tienes ${datos.trozos} ${datos.trozos === 1 ? 'trozo' : 'trozos'}.\nEn la Tienda puedes elegir\nqué adorno buscas.`, { size: 26, style: 'heading', color: '#5D3A1A' }));
    }
    this.abajo(pon, claro);
  }

  /** Los demás cofres, para elegir cuál; sin más de uno, cómo va el próximo. */
  abajo(pon, claro) {
    const { datos } = Cuenta, lista = Chests.lista(), y = 776;
    if (lista.length > 1) {
      const caben = lista.slice(0, 9), paso = Math.min(170, 1480 / caben.length), elegido = this.cofre.id;
      caben.forEach((c, i) => {
        const caja = pon(this.add.container(GAME_W / 2 + (i - (caben.length - 1) / 2) * paso, y)), g = this.add.graphics(), es = c.id === elegido;
        Theme.drawPanel(g, -74, -74, 148, 148, { radius: 22, fill: es ? 0xfff0c2 : COLORS.panel, border: es ? TIER_INFO[c.tier].color : COLORS.border, borderWidth: es ? 10 : 6, shadow: 8 });
        caja.add([g, pic(this, 0, -4, `${TIER_INFO[c.tier].texture}_closed`, 112)]);
        caja.setSize(148, 148).setInteractive({ useHandCursor: true }).on('pointerup', () => { if (this.abriendo) return; AudioManager.play('shop_tab'); this.elegido = c.id; this.pinta(); });
      });
      pon(Theme.text(this, GAME_W / 2, GAME_H - 26, lista.length > caben.length ? `Tienes ${lista.length} cofres` : `Tienes ${lista.length} cofres: toca el que quieras abrir`, { ...claro, size: 22 }));
      return;
    }
    if (datos.todo || datos.profe) return;
    pon(card(this, GAME_W / 2, y, 1340, 190));
    pon(candados(this, 330, y, datos.candados.candados, { alto: 96 }));
    pon(Theme.text(this, 905, y - 44, datos.faltanParaGran === 1 ? '¡El próximo es un Gran cofre!' : 'Abre los tres candados y el cofre es tuyo', { size: 31, style: 'heading', color: datos.faltanParaGran === 1 ? '#C25E00' : '#2B2D42' }));
    pon(Theme.text(this, 905, y + 24, COMO_SE_ABREN, { size: 25, color: '#5D3A1A', wrap: 800 }));
  }

  async abrir() {
    const { cofre } = this;
    if (!cofre || this.abriendo) return;
    this.abriendo = true; this.boton?.setText?.('Abriendo…');
    const sale = await Cuenta.abre(cofre.id);
    if (!this.sys.isActive()) return;
    if (!sale) { this.abriendo = false; this.pinta(); Toast.show(this, 'No hay conexión: tu cofre te espera aquí', { color: COLORS.primary }); return; }
    const quedan = Chests.count(), puede = [sale.adorno, sale.junto].find((id) => { const p = id && adornoPorId(id).pajaro; return id && (!p || Cuenta.datos.pajaros.includes(p)); });
    this.abierta = ChestOpening.play(this, {
      tier: cofre.tier, rewards: { rewards: fichas(sale) }, doneText: '¡Genial!', onDone: () => this.cierra(),
      actions: [...(puede ? [{ text: 'Ponérmelo', color: 'purple', width: 300, onClick: () => Transitions.go(this, 'Wardrobe', { item: puede, back: this.vuelve, backData: this.vuelveCon }) }] : []),
        ...(quedan ? [{ text: `Abrir otro (${quedan})`, color: 'gold', width: 320, onClick: () => { this.cierra(); this.abrir(); } }] : [])],
    });
  }
  cierra() { this.abierta = null; this.abriendo = false; this.pinta(); }
}
export { ChestOpenScene };
