// Multiplica Birds en la web · el panel «Premios» de la Victoria: las monedas que ha pagado la cuenta, los candados que se han abierto y el cofre, si ha tocado.
// Sale con lo que conteste el servidor. Sin conexión lo dice, y lo ganado se apunta solo cuando vuelva.
import { COLORS, FONTS } from '../../src/config/constants.js';
import AudioManager from '../../src/core/AudioManager.js';
import Button from '../../src/ui/Button.js';
import ChestOpening from '../../src/ui/ChestOpening.js';
import Theme from '../../src/ui/Theme.js';
import Toast from '../../src/ui/Toast.js';
import { pic } from '../../src/ui/V4Kit.js';
import { COFRES, GRAN } from '../../../shared/cofres-de-juego.js';
import { NOMBRES } from '../../../shared/birds/cofres.js';
import Cuenta, { CAJA } from '../cuenta.js';
import { candados } from './Candados.js';
import { fichas } from './ChestOpenScene.js';

const PARTES = { estrellas: ['icon_star', 'Estrellas nuevas'], operaciones: ['icon_bolt', 'Multiplicaciones'], bote: ['icon_coin', 'Encontradas'], jefe: ['icon_trophy', '¡Jefe vencido!'], repetir: ['icon_medal', 'Por volver a jugar'] };
const ABIERTO = { acabar: 'acabar el nivel', ganar: 'estrellas nuevas', calcular: `${COFRES.operaciones} multiplicaciones` };
const enLista = (l) => l.join(', ').replace(/, ([^,]*)$/, ' y $1');
export const monedas = (n) => `${n} ${n === 1 ? 'moneda' : 'monedas'}`;

/**
 * Llena `lado` (un Panel de 500 × 720). `retos`: [[icono, texto, color]] que ya sabe el juego · `premio`: promesa de Cuenta.acaba · `alCobrar(pago)`: para el contador de monedas.
 */
export function premios(escena, lado, { premio, retos = [], alCobrar = () => {} }) {
  const capa = escena.add.container(0, 0); lado.add(capa);
  const pon = (o) => (capa.add(o), o), texto = (y, t, o = {}) => pon(Theme.text(escena, 0, y, t, { size: 25, color: '#5D3A1A', wrap: 430, ...o }));
  const fila = (y, icono, t, color, dcha = '') => {
    pon(pic(escena, -196, y, icono, 36));
    const a = pon(escena.add.text(-166, y, t, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '26px', color }).setOrigin(0, 0.5)), hay = dcha ? 290 : 385;
    if (a.width > hay) a.setScale(hay / a.width);
    if (dcha) pon(escena.add.text(212, y, dcha, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '30px', color: '#D99A10', stroke: '#FFFFFF', strokeThickness: 5 }).setOrigin(1, 0.5));
  };
  retos = retos.slice(0, 2);
  retos.forEach(([icono, t, color], i) => fila(-262 + i * 42, icono, t, color));
  const arriba = -262 + retos.length * 42 + (retos.length ? 12 : 0);
  const espera = texto(-20, 'Contando tus premios…', { size: 28, style: 'heading', color: '#8A5A2B' });
  escena.tweens.add({ targets: espera, alpha: 0.45, duration: 600, yoyo: true, repeat: -1 });

  Promise.resolve(premio).catch(() => null).then((r) => {
    if (!escena.sys.isActive() || !capa.active) return;
    espera.destroy();
    const pago = r?.pago;
    alCobrar(pago ?? null);
    if (!pago) {
      if (!r?.pendiente) return void texto(-20, Cuenta.datos.profe ? 'Con tu cuenta de profe puedes jugar a todo, pero no se ganan premios.' : 'Esta partida no da premios.', { size: 28, style: 'heading' });
      pon(pic(escena, 0, -110, 'icon_star', 90));
      return void texto(40, 'Ahora no hay conexión.\n\nNo pierdes nada: tus premios se apuntarán solos cuando vuelva.', { size: 28, style: 'heading' });
    }
    if (!pago.vale) { texto(-60, pago.frase ?? 'Esta partida no da premios.', { size: 28, style: 'heading' }); return void fila(120, 'icon_bolt', `${pago.bien} multiplicaciones bien`, '#2E7D32'); }
    let y = arriba;
    const partes = pago.partes.filter((p) => p.monedas > 0 && PARTES[p.que]);
    for (const p of partes) { fila(y, ...PARTES[p.que], '#5D3A1A', `+${p.monedas}`); y += 42; }
    if (!partes.length && !pago.frase) { fila(y, 'icon_coin', 'Aquí ya tienes las monedas', '#8A5A2B'); y += 42; }
    if (pago.frase) { const t = texto(y - 14, pago.frase, { size: 22, color: '#8A5A2B' }).setOrigin(0.5, 0); y += t.height + 12; }
    abajo(pago, Math.max(y + 16, -96));
  });

  /** Los candados y los cofres, debajo de las monedas. */
  function abajo({ candados: k, cofres }, y) {
    const { datos } = Cuenta, porCandados = cofres.some((c) => c.motivo.startsWith('partida:')), nuevos = k.abiertos.length, g = pon(escena.add.graphics());
    g.fillStyle(0xe8d3ab, 1).fillRoundedRect(-210, y - 14, 420, 4, 2);
    if (k.parado === 'todo') texto(y + 60, '¡Tienes todos los adornos!', { size: 30, style: 'heading', color: '#C25E00' });
    else if (k.parado === 'hoy') texto(y + 60, 'Hoy ya has ganado los cofres de repetir. Prueba un nivel nuevo.', { size: 25, style: 'heading' });
    else {
      pon(candados(escena, 0, y + 52, porCandados ? COFRES.candados : datos.candados.candados, { alto: 74, nuevos, alSaltar: () => AudioManager.play('pop') }));
      const quedan = COFRES.candados - datos.candados.candados;
      texto(y + 118, nuevos ? `Abierto${nuevos > 1 ? 's' : ''} por ${enLista(k.abiertos.map((x) => ABIERTO[x]))}` : 'Cada tres candados, un cofre', { size: 22, color: '#8A5A2B' });
      if (!cofres.length) texto(y + 176, `Te ${quedan === 1 ? 'falta un candado' : `faltan ${quedan} candados`} para ${datos.faltanParaGran === 1 ? 'un Gran cofre' : 'el cofre'}`, { size: 27, style: 'heading' });
    }
    if (cofres.length) caja(cofres, Math.min(y + 178, 150));
  }

  function caja(cofres, y) {
    const abre = cofres.slice(0, 3), paso = 140, chico = y > 110;
    texto(y, abre.length > 1 ? `¡Has ganado ${cofres.length} cofres!` : `¡${NOMBRES[abre[0].clase]}!`, { size: 28, style: 'heading', color: abre[0].clase === GRAN ? '#7E3FC2' : '#C25E00' });
    abre.forEach((c, i) => {
      const x = (i - (abre.length - 1) / 2) * paso, tier = CAJA[c.dibujo] ?? 'wood', im = pon(pic(escena, x, y + 72, `chest_${tier}_closed`, chico ? 84 : 104)), { scale } = im;
      im.setScale(0);
      escena.tweens.add({ targets: im, scale, delay: 1100 + i * 250, duration: 400, ease: 'Back.easeOut', onStart: () => AudioManager.play('pop') });
      escena.tweens.add({ targets: im, angle: { from: -6, to: 6 }, delay: 1800, duration: 300, yoyo: true, repeat: -1, repeatDelay: 900 });
      const b = pon(new Button(escena, x, y + 156, {
        text: 'Abrir', width: abre.length > 1 ? 128 : 220, height: 64, color: 'ok', fontSize: 28,
        onClick: async () => {
          b.setEnabled(false).setText('…');
          const sale = await Cuenta.abre(c.id);
          if (!escena.sys.isActive()) return;
          if (!sale) { b.setEnabled(true).setText('Abrir'); Toast.show(escena, 'No hay conexión: tu cofre te espera en el menú', { color: COLORS.primary }); return; }
          b.setText('¡Hecho!'); im.setTexture(`chest_${tier}_open`);
          ChestOpening.play(escena, { tier, rewards: { rewards: fichas(sale) }, doneText: '¡Genial!' });
        },
      }));
      b.setScrollFactor(0);
    });
  }
}
/** Solo lo ganado: «+12 monedas» cuando conteste la cuenta. Para la Torre, la Supervivencia y la Derrota, que tienen su propia pantalla. */
export async function enSuSitio(escena, letrero, premio, { nada = '' } = {}) {
  const r = await Promise.resolve(premio).catch(() => null);
  if (!escena.sys.isActive() || !letrero.active) return;
  letrero.setText(r?.pago?.monedas ? `+${monedas(r.pago.monedas)}` : r?.pendiente ? 'Se apuntará al volver la conexión' : nada);
}
