// Ventana de PREMIO de la 2.0 (premios de mundo, de jefe, de colección, secretos y compras).
// Igual que ui/RewardPopup.js (mismo Modal/Panel/Botón) pero entiende cosméticos de verdad:
//   items: [{kind:'cosmetic', id} | {kind:'gems', n} | {kind:'coins', n} | {kind:'secret', id} |
//           {kind:'bird', birdId} | {icon, text}]
// RewardModal.show(scene, {title, subtitle, items, ribbon, buttonText, onClose}) → {close}
// Con confeti, rayos giratorios detrás de cada premio y el marco de su rareza.

import { COLORS, FONTS } from '../../config/constants.js';
import AudioManager from '../../core/AudioManager.js';
import Modal from '../Modal.js';
import Button from '../Button.js';
import Theme from '../Theme.js';
import { getCosmetic, rarityOf, SLOT_INFO } from '../../data/cosmetics.js';
import { getBird } from '../../data/birds.js';
import { getSecret } from '../../data/secrets.js';
import { makeItemThumb, fitTo } from './ItemVisual.js';
import { ensureArt } from './art.js';
import Celebration from './Celebration.js';

function describe(it) {
  if (it.kind === 'cosmetic') {
    const c = getCosmetic(it.id);
    if (!c) return null;
    const r = rarityOf(c);
    return { thumb: (s, size) => makeItemThumb(s, c, size, { birdId: it.birdId }), text: c.name, sub: `${(SLOT_INFO[c.slot] || {}).single || ''} · ${r.label}`, color: r.color, glow: r.glow };
  }
  if (it.kind === 'gems') return { icon: 'icon_gem', text: `+${it.n} ${it.n === 1 ? 'gema' : 'gemas'}`, color: 0x9c6ade, glow: 0xd6b8ff };
  if (it.kind === 'coins') return { icon: 'icon_coin', text: `+${it.n} monedas`, color: 0xffb300, glow: 0xfff1a8 };
  if (it.kind === 'secret') {
    const s = getSecret(it.id);
    return s ? { icon: s.texture, text: s.name, sub: 'Objeto secreto', color: 0x00897b, glow: 0xa7ffeb } : null;
  }
  if (it.kind === 'bird') {
    const b = getBird(it.birdId);
    return { icon: b.texture, text: b.name, sub: 'Pájaro', color: 0xff8a00, glow: 0xffe0b2 };
  }
  return { icon: it.icon, text: it.text || '', color: it.color || 0x3a8ee6, glow: 0xffffff };
}

const RewardModal = {
  show(scene, { title = '¡Premio!', subtitle = '', items = [], ribbon = COLORS.ok, buttonText = '¡Genial!', onClose } = {}) {
    const list = items.map(describe).filter(Boolean);
    const gap = 250;
    const w = Math.max(760, Math.min(1400, list.length * gap + 180));
    const h = 560;
    const m = Modal.open(scene, { w, h, title, ribbonColor: ribbon });
    // la instancia de escena se reutiliza: si se cierra con la ventana abierta, el contador vuelve a 0
    scene.events.once('shutdown', () => (scene.__modals = 0));
    const { panel } = m;
    if (subtitle) panel.add(Theme.text(scene, 0, -h / 2 + 86, subtitle, { size: 28, color: '#5D3A1A', wrap: w - 120 }));
    list.forEach((d, i) => {
      const x = (i - (list.length - 1) / 2) * gap;
      const c = scene.add.container(x, -38);
      const rays = Celebration.rays(scene, 0, 0, { r: 120, color: d.glow, alpha: 0.55 });
      c.add(rays);
      const g = scene.add.graphics();
      g.fillStyle(d.color, 1).fillCircle(0, 0, 84);
      g.fillStyle(0xffffff, 0.92).fillCircle(0, 0, 74);
      g.lineStyle(5, COLORS.border, 0.8).strokeCircle(0, 0, 86);
      c.add(g);
      if (d.thumb) c.add(d.thumb(scene, 120));
      else if (d.icon) {
        ensureArt(scene, d.icon);
        c.add(fitTo(scene.add.image(0, 0, d.icon), 112));
      }
      const nt = scene.add
        .text(0, 96, d.text, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '28px', color: '#2B2D42', stroke: '#FFFFFF', strokeThickness: 5, align: 'center', wordWrap: { width: 236 } })
        .setOrigin(0.5, 0);
      if (nt.height > 72) nt.setScale(72 / nt.height);
      c.add(nt);
      if (d.sub) c.add(scene.add.text(0, 96 + nt.displayHeight + 4, d.sub, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '21px', color: '#8A5A2B', align: 'center' }).setOrigin(0.5, 0));
      c.setScale(0);
      panel.add(c);
      scene.tweens.add({
        targets: c,
        scale: 1,
        delay: 250 + i * 180,
        duration: 420,
        ease: 'Back.easeOut',
        onStart: () => AudioManager.play(i === 0 ? 'star' : 'coin', { intensity: 0.6 }),
      });
    });
    const btn = new Button(scene, 0, h / 2 - 66, { text: buttonText, width: 320, height: 92, color: 'ok', fontSize: 38, onClick: () => m.close(onClose) });
    panel.add(btn);
    btn.setScrollFactor(0);
    scene.time.delayedCall(300, () => {
      if (panel.active) Celebration.confetti(scene, panel.x, panel.y - h / 2, { n: 70, depth: (panel.depth || 0) + 5 });
    });
    AudioManager.play('victory', { intensity: 0.5 });
    return m;
  },
};

export default RewardModal;
export { RewardModal };
