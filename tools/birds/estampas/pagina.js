// La página que dibuja las estampas, con el pintor del propio juego (tools/birds/estampas.mjs la junta y la abre en un navegador). No se sirve en la web.
import ARTE from '../../../birds/arte.json';
import PlaceholderFactory from '../../../birds/src/core/PlaceholderFactory.js';
import '../../../birds/src/data/album.js';      // da de alta los premios del álbum
import { BIRDS } from '../../../birds/src/data/birds.js';
import { COSMETICS, WEARABLE_SLOTS, textureKeyFor } from '../../../birds/src/data/cosmetics.js';
import { demoImpact, makeCosmeticPreview } from '../../../birds/src/ui/CosmeticRenderer.js';
import { createTrail } from '../../../birds/src/ui/cosmetics/effects.js';
import { drawAccessory, skinTexture } from '../../../birds/src/ui/cosmetics/legacy.js';
import { SKIN_LOOKS, makeSkinTexture } from '../../../birds/src/ui/cosmetics/skins.js';
import { SKIN4 } from '../../../birds/src/ui/cosmetics/skins4.js';

const L = 512, TAM = 176, EFECTO = 288, espera = (ms) => new Promise((r) => { setTimeout(r, ms); });
const juego = new Phaser.Game({ type: Phaser.WEBGL, width: L, height: L, transparent: true, audio: { noAudio: true }, render: { preserveDrawingBuffer: true, antialias: true }, scene: { key: 'Estampas' } });

/** Un lienzo encogido a `lado`, en webp. Recorta a `caja` [x, y, ancho, alto] si se da. */
function webp(fuente, ancho, alto = ancho, [x, y, w, h] = [0, 0, fuente.width, fuente.height], calidad = 0.86) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = ancho; c.height = alto; g.imageSmoothingQuality = 'high'; g.drawImage(fuente, x, y, w, h, 0, 0, ancho, alto);
  return c.toDataURL('image/webp', calidad).split(',')[1];
}
const fuente = (s, clave) => s.textures.get(clave).getSourceImage();

async function empieza() {
  while (!juego.scene.getScene('Estampas')?.sys.isActive()) await espera(50);
  const s = juego.scene.getScene('Estampas');
  const quiere = new Set([...COSMETICS.flatMap((c) => [textureKeyFor(c), c.look, c.icon, c.aura?.tex]), ...BIRDS.map((b) => b.texture)]);
  await new Promise((r) => {
    for (const [clave, [archivo]] of Object.entries(ARTE)) if (quiere.has(clave) || /^fx/.test(clave)) s.load.image(clave, `/arte/${archivo}`);
    s.load.once('complete', r); s.load.start();
  });
  juego.loop.stop(); ahora = juego.loop.time;
  return s;
}
/** Una foto de lo que hay en pantalla: el cuadro de lado `lado` con ese centro. */
function foto(tam, lado = L, cx = L / 2, cy = L / 2) {
  pasa(16); return webp(juego.canvas, tam, tam, [cx - lado / 2, cy - lado / 2, lado, lado]);
}
/** El tiempo, a mano: en un ordenador lento las estelas salen igual. */
let ahora = 0;
const pasa = (ms, cada = () => {}) => { for (let hecho = 0; hecho < ms; hecho += 16) { cada(hecho / ms); juego.step(ahora += 16, 16); } };
const limpia = (s) => { s.children.removeAll(true); s.tweens.killAll(); s.time.removeAllEvents(); };

window.estampas = async function estampas() {
  const s = await empieza(), sale = {}, medidas = {};
  const mide = (clave) => { const f = fuente(s, clave); return [f.width, f.height]; };

  // 1. cada adorno, puesto: lo que se ve en la tienda y en la colección
  for (const c of COSMETICS) {
    const pajaro = c.birdId || 'red';
    limpia(s);
    if (c.slot === 'trail') {
      const caja = s.add.container(0, 0), r = 58, b = s.add.image(0, 0, 'bird_red'); b.setScale((r * 2.36) / b.width);
      const va = (t) => { b.setPosition(-60 + 450 * t, 372 - 300 * t + 190 * t * t); b.setRotation(-0.35 + 0.35 * t); };
      va(0);
      const t = createTrail(s, b, c.fx, { r, legendary: c.rarity === 'legendary', autoUpdate: true, parent: caja }); caja.add(b);
      pasa(620, va); sale[`adorno/${c.id}`] = webp(juego.canvas, EFECTO, 192, [0, 140, L, L * 2 / 3]); t.destroy();
    } else if (c.slot === 'impact') {
      // de noche, que es como se ve la luz; y de todos los momentos, el que más tiene dibujado
      s.add.rectangle(L / 2, L / 2, L, L, 0x1d2857);
      demoImpact(s, L / 2, L / 2, c.id, { r: 58, sound: false });
      let mejor = '';
      for (let i = 0; i < 14; i++) { pasa(64); const f = webp(juego.canvas, EFECTO); if (f.length > mejor.length) mejor = f; }
      sale[`adorno/${c.id}`] = mejor; pasa(1400);
    } else {
      const grande = ['hat', 'back', 'aura'].includes(c.slot) || SKIN4[c.look];
      makeCosmeticPreview(s, L / 2, L / 2 + (c.slot === 'hat' ? 60 : 14), pajaro, { [c.slot]: c.id }, grande ? 250 : 320);
      pasa(320); sale[`adorno/${c.id}`] = foto(TAM, 470);
    }
  }
  limpia(s);

  // 2. los cuerpos que pinta el juego al vuelo, para probárselos: cada pájaro con cada aspecto, y los de un solo pájaro
  for (const b of BIRDS) {
    medidas[b.texture] = mide(b.texture);
    for (const look of SKIN_LOOKS) {
      const clave = makeSkinTexture(s, b.texture, look, b.id), [w, h] = mide(clave), ancho = Math.min(240, w);
      sale[`cuerpo/${b.id}-${look}`] = webp(fuente(s, clave), ancho, Math.round(ancho * h / w));
    }
  }
  const capas = {};
  for (const c of COSMETICS.filter((x) => x.legacy)) {
    const b = BIRDS.find((x) => x.id === c.birdId), clave = skinTexture(s, b.texture, c);
    if (clave) { const [w, h] = mide(clave); sale[`cuerpo/${c.id}`] = webp(fuente(s, clave), 240, Math.round(240 * h / w)); }
    if (c.overlay) {
      limpia(s); drawAccessory(s.add.graphics({ x: L / 2, y: L / 2 }), c.overlay, 128, c.overlayColor);      // 512 px = 4 radios
      sale[`pieza/${c.id}`] = foto(240);
    }
    capas[c.id] = { pajaro: c.birdId, cuerpo: !!clave, capa: c.overlay ?? null };
  }
  limpia(s);

  // 3. las piezas sueltas: el dibujo de las que pinta el código, y cómo va cada una
  const piezas = {};
  for (const c of COSMETICS.filter((x) => WEARABLE_SLOTS.includes(x.slot))) {
    const clave = PlaceholderFactory.ensure(s, textureKeyFor(c)), [w, h] = mide(clave), propia = !ARTE[clave];
    if (propia) { const a = Math.min(256, w); sale[`pieza/${c.id}`] = webp(fuente(s, clave), a, Math.round(a * h / w)); }
    piezas[c.id] = { dibujo: propia ? null : ARTE[clave][0], medida: [w, h], ...(c.placement && { placement: c.placement }), ...(c.covers && { covers: c.covers }) };
  }
  const auras = {};
  for (const c of COSMETICS.filter((x) => x.slot === 'aura')) {
    const clave = PlaceholderFactory.ensure(s, c.aura.tex), [w, h] = mide(clave), propia = !ARTE[clave];
    if (propia) { const a = Math.min(128, w); sale[`pieza/${clave}`] = webp(fuente(s, clave), a, Math.round(a * h / w)); }
    const { n, radius, tilt, speed, size, spin } = c.aura;
    auras[c.id] = { dibujo: propia ? null : ARTE[clave][0], tex: clave, alto: h / w, n: n || 3, radius: radius || 1.4, tilt: tilt || 0.35, speed: speed || 1.5, size: size || 0.5, spin: spin || 0 };
  }
  const aspectos = Object.fromEntries(COSMETICS.filter((c) => c.slot === 'skin' && !c.legacy).map((c) => [c.id, SKIN4[c.look] ? { entero: c.look, dibujo: ARTE[c.look][0], medida: mide(c.look) } : { look: c.look }]));
  const disfraces = Object.fromEntries(Object.entries(SKIN4).filter(([id]) => !id.startsWith('skin4_')));
  const dichos = Object.fromEntries(COSMETICS.map((c) => [c.id, c.description ?? '']));
  return { sale, datos: { pajaros: Object.fromEntries(BIRDS.map((b) => [b.id, { dibujo: ARTE[b.texture][0], medida: medidas[b.texture] }])), capas, piezas, auras, aspectos, disfraces, dichos } };
};
