// Multiplica Birds en la web · LOS TRES CANDADOS de un cofre, dibujados con el estilo del juego. Los usan el menú, la Victoria y la pantalla de los cofres.
import { COFRES } from '../../../shared/cofres-de-juego.js';
import { COLORS } from '../../src/config/constants.js';
import Theme from '../../src/ui/Theme.js';

export const COMO_SE_ABREN = `Un candado al acabar un nivel, otro al ganar estrellas nuevas y otro con ${COFRES.operaciones} multiplicaciones bien.`;
/** Un candado de `t` de alto, centrado en (0,0). Abierto, el arco está levantado y es verde con su visto. */
export function candado(g, t, abierto) {
  const u = t / 100, color = abierto ? COLORS.ok : 0xb9ab95;
  const arco = (ancho, c) => {
    g.lineStyle(ancho * u, c, 1).beginPath();
    if (abierto) g.arc(-22 * u, -26 * u, 22 * u, Math.PI, 0).lineTo(0, -20 * u); else g.arc(0, -16 * u, 22 * u, Math.PI, 0).lineTo(22 * u, 4 * u);
    g.strokePath().lineBetween((abierto ? -44 : -22) * u, (abierto ? -27 : -17) * u, (abierto ? -44 : -22) * u, (abierto ? -14 : 4) * u);
  };
  arco(25, COLORS.border); arco(12, abierto ? 0xffffff : 0xe7dfd0);
  g.fillStyle(COLORS.border, 1).fillRoundedRect(-40 * u, -12 * u, 80 * u, 62 * u, 15 * u);
  g.fillStyle(color, 1).fillRoundedRect(-33 * u, -5 * u, 66 * u, 48 * u, 10 * u);
  g.fillStyle(0xffffff, 0.3).fillRoundedRect(-27 * u, -1 * u, 54 * u, 9 * u, 4 * u);
  if (abierto) g.lineStyle(9 * u, 0xffffff, 1).beginPath().moveTo(-15 * u, 20 * u).lineTo(-4 * u, 31 * u).lineTo(17 * u, 9 * u).strokePath();
  else g.fillStyle(COLORS.border, 1).fillCircle(0, 15 * u, 8 * u).fillRect(-3.5 * u, 17 * u, 7 * u, 15 * u);
  return g;
}
/** Los tres en fila, `abiertos` de ellos abiertos. Con `nuevos`, los últimos saltan uno detrás de otro. */
export function candados(escena, x, y, abiertos, { alto = 70, hueco = 1.25, nuevos = 0, alSaltar = () => {} } = {}) {
  const fila = escena.add.container(x, y);
  for (let i = 0; i < COFRES.candados; i++) {
    const uno = escena.add.graphics({ x: (i - 1) * alto * hueco }), salta = i < abiertos && i >= abiertos - nuevos;
    candado(uno, alto, i < abiertos && !salta); fila.add(uno);
    if (salta) escena.time.delayedCall(250 + 330 * (i - abiertos + nuevos), () => {
      candado(uno.clear(), alto, true); alSaltar(i);
      escena.tweens.add({ targets: uno, scale: { from: 1.5, to: 1 }, duration: 380, ease: 'Back.easeOut' });
    });
  }
  return fila;
}
/** Una barra con su número: los trozos del adorno que se busca. */
export function barra(escena, x, y, ancho, llevo, de, { color = 0xff7a3d, alto = 30 } = {}) {
  const g = escena.add.graphics(), lleno = Math.max(llevo ? alto : 0, ancho * Math.min(1, llevo / de));
  g.fillStyle(COLORS.border, 1).fillRoundedRect(-ancho / 2 - 4, -alto / 2 - 4, ancho + 8, alto + 8, alto / 2 + 4).fillStyle(0xf3e3c3, 1).fillRoundedRect(-ancho / 2, -alto / 2, ancho, alto, alto / 2);
  if (lleno) g.fillStyle(color, 1).fillRoundedRect(-ancho / 2, -alto / 2, lleno, alto, alto / 2);
  return escena.add.container(x, y, [g, Theme.text(escena, 0, 0, `${Math.min(llevo, de)} de ${de}`, { size: Math.round(alto * 0.72), style: 'heading', color: '#2B2D42' })]);
}
