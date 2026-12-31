// Etiqueta del PERFIL para otras pantallas (4.0, agente profile-ranks): el TÍTULO equipado y el emblema del rango.
//   makeProfileTag(scene, x, y, { maxWidth = 380, onClick }) → Container | null   (x, y = centro)
// Devuelve null si el jugador no tiene título equipado ni rango (no hay nada que enseñar).
// La usa el menú principal bajo la insignia del jugador; al tocarla abre el Perfil.
import { FONTS } from '../config/constants.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import Profile from '../progression/Profile.js';
import { getRank, getTitle, RARITY_HEX } from '../data/profile.js';

export function makeProfileTag(scene, x, y, { maxWidth = 380, onClick = null } = {}) {
  const s = Profile.summary();
  const title = getTitle(s.title);
  const rank = getRank(s.rank);
  if (!title && !rank) return null;
  const c = scene.add.container(x, y);
  const label = title ? title.name : `Rango ${rank.name}`;
  const t = scene.add.text(0, -1, label, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '22px', color: title ? RARITY_HEX[title.rarity] || '#7E57C2' : '#5D3A1A' }).setOrigin(0.5);
  const icon = rank ? 34 : 0;
  const room = maxWidth - 36 - icon;
  if (t.width > room) t.setScale(room / t.width);
  const w = Math.min(maxWidth, t.displayWidth + 36 + icon);
  const h = 38;
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.22).fillRoundedRect(-w / 2, -h / 2 + 4, w, h, h / 2);
  g.fillStyle(0x5d3a1a, 1).fillRoundedRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, h / 2 + 3);
  g.fillStyle(0xfff6e5, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  c.add(g);
  if (rank) {
    PlaceholderFactory.ensure(scene, rank.texture);
    const em = scene.add.image(-w / 2 + 22, 0, rank.texture);
    const src = em.texture.getSourceImage();
    em.setScale(34 / Math.max(src.width || 1, src.height || 1));
    c.add(em);
    t.x = icon / 2;
  }
  c.add(t);
  c.profileTag = { title: title ? title.id : '', rank: rank ? rank.id : '', text: label };
  if (onClick) {
    c.setSize(w, h + 8);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerup', onClick);
  }
  return c;
}

export default makeProfileTag;
