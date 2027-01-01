// Multiplica Birds en la web · las 8 ALAS del Multiverso: lo que el juego llamaba «rangos», con sus mismos objetivos y sus mismos dibujos. «Liga» y «rango» ya son otra
// cosa en la web. Se abre desde el ENDGAME. Cada ala da un marco para la foto de perfil, y alguna también un título o un adorno: los da la cuenta.
import { COLORS } from '../../src/config/constants.js';
import AudioManager from '../../src/core/AudioManager.js';
import { OBJECTIVE_KINDS } from '../../src/data/profile.js';
import Ranks from '../../src/progression/Ranks.js';
import { drawBar } from '../../src/ui/album/AlbumKit.js';
import Button from '../../src/ui/Button.js';
import Modal from '../../src/ui/Modal.js';
import Theme from '../../src/ui/Theme.js';
import { pic } from '../../src/ui/V4Kit.js';

const TINTA = '#2B2D42', MARRON = '#5D3A1A', ANCHO = 1380;

/** Cuántas se tienen, para la barra del ENDGAME. */
export const cuantasAlas = () => Ranks.list().filter((r) => r.reached).length;

/** @param {number} [cual] el ala que se enseña; si no, la que toca */
export function abreAlas(escena, { cual = null, alCerrar } = {}) {
  const todas = Ranks.list(), tengo = todas.filter((r) => r.reached).length;
  const m = Modal.open(escena, { w: ANCHO, h: 790, title: 'Las 8 alas del Multiverso', ribbonColor: 0x1ea59a, onClose: alCerrar }), { panel: P } = m;
  P.add(Theme.text(escena, 0, -322, tengo === todas.length ? '¡Tienes las ocho alas!' : `Tienes ${tengo} de ${todas.length}. Cada ala es un marco para tu foto de perfil.`, { size: 26, color: MARRON }));
  const ficha = escena.add.container(0, 0); P.add(ficha);
  let vista = cual ?? Math.min(tengo, todas.length - 1);
  const cabeza = escena.add.container(0, 0); P.add(cabeza);

  function pinta() {
    cabeza.removeAll(true); ficha.removeAll(true);
    todas.forEach((r, i) => {
      const x = (i - (todas.length - 1) / 2) * 160, g = escena.add.graphics();
      g.fillStyle(i === vista ? COLORS.primary : COLORS.border, 1).fillCircle(x, -222, 66).fillStyle(r.reached ? 0xfff3c4 : 0xe3dccf, 1).fillCircle(x, -222, 58);
      const dibujo = pic(escena, x, -222, r.texture, 92); if (!r.reached) dibujo.setTint(0x55607a).setAlpha(0.7);
      const toca = escena.add.zone(x, -222, 136, 136).setInteractive({ useHandCursor: true });
      toca.on('pointerup', () => { if (i !== vista) { AudioManager.play('click'); vista = i; pinta(); } });
      cabeza.add([g, dibujo, toca, Theme.text(escena, x, -138, r.reached ? '¡Tuya!' : `Ala ${i + 1}`, { size: 22, style: 'heading', color: r.reached ? '#1E9E54' : MARRON })]);
    });
    const r = todas[vista], da = Ranks.rewardList(r), g = escena.add.graphics();
    g.fillStyle(0xf3e6cb, 1).fillRoundedRect(-ANCHO / 2 + 40, -108, ANCHO - 80, 372, 22);
    ficha.add([g, Theme.text(escena, -ANCHO / 2 + 70, -76, r.reached ? `Ala ${vista + 1}: conseguida` : `Ala ${vista + 1}: ${r.done} de ${r.total} objetivos`, { size: 28, style: 'heading', color: TINTA, align: 'left' }).setOrigin(0, 0.5)]);
    const paso = Math.min(64, 290 / r.objectives.length);
    r.objectives.forEach((o, i) => {
      const y = -26 + i * paso, tipo = OBJECTIVE_KINDS[o.kind], barra = escena.add.graphics();
      const t = Theme.text(escena, -ANCHO / 2 + 70, y, o.text, { size: 22, color: o.done ? '#1E9E54' : TINTA, align: 'left' }).setOrigin(0, 0.5);
      if (t.width > 600) t.setScale(600 / t.width);
      drawBar(barra, 0, y - 9, 190, 18, o.frac, o.done ? 0x2ecc71 : tipo?.color);
      ficha.add([t, barra, Theme.text(escena, 204, y, o.done ? '¡Hecho!' : `${o.value} de ${o.target}`, { size: 20, style: 'heading', color: o.done ? '#1E9E54' : MARRON, align: 'left' }).setOrigin(0, 0.5)]);
    });
    ficha.add(Theme.text(escena, 490, -76, 'Te da', { size: 24, style: 'heading', color: MARRON }));
    da.slice(0, 3).forEach((d, i) => {
      const y = da.length > 2 ? -14 + i * 100 : 10 + i * 130;
      ficha.add([pic(escena, 490, y, d.icon, da.length > 2 ? 68 : 88), Theme.text(escena, 490, y + (da.length > 2 ? 46 : 60), d.text, { size: 20, color: MARRON, wrap: 270 })]);
    });
  }
  pinta();
  P.add(new Button(escena, 0, 326, { text: 'Cerrar', width: 260, height: 78, color: 'blue', fontSize: 30, onClick: () => m.close() }));
  m.kind = 'alas';
  return m;
}
