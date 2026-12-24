// Láminas de los guías (solo desarrollo, docs/GUIAS.md).
//   /dev/guias.html?guia=olmo      ese guía: vivo, sus diez estados y los doce gorros, a 200, 96 y 48 px, sobre oscuro y claro
//   /dev/guias.html                la familia entera junta: ¿se distinguen?, ¿parecen de la misma casa?
//   &ver=vivo,estados,gorros,silueta,frases   solo esas láminas · &fondo=oscuro|claro · &px=200,96,48 · &animado=1 · &estado=cheer (el de los gorros)
// Un guía que no se ha podido dibujar sale como Lumi con un borde rojo de rayas. <html data-listo> cuando ya está todo pintado.
import { GUIDES, GUIDE_MOODS, createGuide, guideEl, guideInfo, loadGuide } from '/js/art/guias/index.js';
import { guideMapEl } from '/js/art/guias/gorros.js';
import { loadLines, MOMENTS } from '/js/art/guias/frases/index.js';
import { MAPS } from '/js/art/crucigramas/mapas.js';

const q = new URLSearchParams(location.search), main = document.getElementById('guias');
const lista = (k, def) => (q.get(k) ?? def).split(',');
const h = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const fondos = lista('fondo', 'oscuro,claro'), tallas = lista('px', '200,96,48').map(Number), animated = q.has('animado');
const guia = q.get('guia');
const marcas = [], marca = (id, n) => { if (id !== 'lumi') marcas.push([id, n]); return n; };
const foto = (id, n, pie) => h('figure', '', marca(id, n), h('figcaption', '', pie));

const enlace = (texto, href, ahora) => { const a = h('a', '', texto); a.href = href; if (ahora) a.setAttribute('aria-current', 'page'); return a; };
main.append(h('nav', 'g-barra', h('h1', '', 'Guías'), enlace('La familia', '?', !guia), ...GUIDES.map((x) => enlace(x.name, `?guia=${x.id}`, x.id === guia))));

const lamina = (fondo, titulo, px, piezas) => main.append(h('section', `g-lamina g-lamina--${fondo}${px > 150 ? ' g-lamina--grande' : ''}`, h('h2', '', titulo), ...piezas));
const cada = (titulo, piezas) => { for (const px of tallas) for (const fondo of fondos) lamina(fondo, `${titulo} · ${px} px`, px, piezas(px)); };

const LAMINAS = {
  async vivo(id) {
    const m = createGuide({ guide: id, size: 280 }), botones = h('div', 'g-vivo__botones');
    marca(id, m.svg);
    const dichos = Object.values(await loadLines(id)).flat();
    for (const mood of GUIDE_MOODS) {
      const b = h('button', '', mood); b.type = 'button';
      b.onclick = () => { m.setMood(mood); for (const x of botones.children) x.setAttribute('aria-pressed', x === b); };
      botones.append(b);
    }
    let i = 0; const di = h('button', '', 'say()'); di.type = 'button'; di.onclick = () => m.say(dichos[i++ % dichos.length] ?? `¡Hola! Soy ${guideInfo(id).name}.`); botones.append(di);
    main.append(h('section', 'g-lamina g-lamina--oscuro', h('div', 'g-vivo', h('div', '', m.el), botones)));
  },
  estados: (id) => cada('Estados', (size) => GUIDE_MOODS.map((mood) => foto(id, guideEl({ guide: id, size, mood, animated }), mood))),
  gorros: (id) => cada('Gorros', (size) => MAPS.map((x) => foto(id, guideMapEl(x.id, { guide: id, size, mood: q.get('estado') ?? 'happy', animated }), x.id))),
  silueta: (id) => cada('Silueta', (size) => ['idle', 'wave'].map((mood) => { const n = guideEl({ guide: id, size, mood }); n.classList.add('gu-silueta'); return foto(id, n, mood); })),
  // Todas las frases en un bocadillo de 200 px, el más estrecho en que salen. En rojo, las que pasan de 40 letras y los momentos que faltan.
  async frases(id) {
    const suyas = await loadLines(id);
    main.append(h('section', 'g-lamina g-lamina--claro g-frases', h('h2', '', 'Frases'), ...MOMENTS.map((k) => h('div', suyas[k]?.length ? '' : 'es-mal', h('b', '', k), ...(suyas[k] ?? []).map((t) => h('span', t.length > 40 ? 'es-mal' : '', t))))));
  },
};

if (guia) {
  await loadGuide(guia);
  for (const k of lista('ver', 'vivo,estados,gorros,silueta,frases')) await LAMINAS[k]?.(guia);
} else {
  await Promise.all(GUIDES.map((x) => loadGuide(x.id)));
  for (const mood of lista('estado', 'idle,happy,surprised')) cada(`La familia, ${mood}`, (size) => GUIDES.map((x) => foto(x.id, guideEl({ guide: x.id, size, mood, animated }), x.name)));
}
await document.fonts.ready; await new Promise((ok) => setTimeout(ok, 250));
for (const [id, n] of marcas) n.classList.toggle('es-lumi', !n.classList.contains(`tg-guia--${id}`));
document.documentElement.dataset.listo = '';
