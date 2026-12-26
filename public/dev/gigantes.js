// Muestra del arte de los GIGANTES y del NIVEL EXPERTO (docs/CRUCIGRAMAS.md §13). Datos inventados: aquí no se habla con el servidor.
//   ?ver=marcos (&anim=1 · &todos=1&id=pirata: ese marco con todos los avatares) · hitos (&estado= · &lado=) · mapa (&id= &estado=cerrado|nuevo|a-medias|hecho)
//   experto (&id= &coronas=0…20) · coronas · corona (&id= &n=1…20: el momento de ganarla)
// Ajustes: &letra=grande · &contraste=alto · &quieto=1
import { h } from '/js/core/dom.js';
import { AVATARS, FRAMES } from '/shared/catalog.js';
import { avatarEl, frameEl } from '/js/art/avatars.js';
import { MAPS, mapInfo } from '/js/art/crucigramas/mapas.js';
import { mapArt, mapTitleArt } from '/js/art/crucigramas/atlas.js';
import { giantEl, putGiant } from '/js/art/crucigramas/gigantes.js';
import { crownEl, crownWonArt, grandCrownEl, putNight } from '/js/art/crucigramas/experto.js';

const q = new URLSearchParams(location.search), main = document.getElementById('gig-dev'), raiz = document.documentElement;
raiz.classList.toggle('large-text', q.get('letra') === 'grande'); raiz.classList.toggle('high-contrast', q.get('contraste') === 'alto');
raiz.classList.toggle('reduce-motion', q.has('quieto') || matchMedia('(prefers-reduced-motion: reduce)').matches);
const id = q.get('id') ?? 'barrio', marco = (m) => FRAMES.find((x) => x.id === `gigante-${m}`);
const CON = { barrio: 'michi', campamento: 'zorro', atracciones: 'panda', pirata: 'loro', abuela: 'coneja', hotel: 'pingu', teatro: 'dragon', detectives: 'buho', puerto: 'pulpo', jardin: 'rana', jugueteria: 'oso', robots: 'robot', castillo: 'unicornio', pasteleria: 'coneja', nieve: 'pingu', oeste: 'michi', tren: 'buho', aeropuerto: 'loro', magia: 'dragon', granja: 'oso' };
const avatarDe = (m, i) => (AVATARS.some((a) => a.id === CON[m]) ? CON[m] : AVATARS[(i * 5 + 3) % AVATARS.length].id);

const VER = {
  marcos: () => {
    if (q.has('todos')) { main.className = 'gig-rejilla'; const fr = marco(id); for (const a of AVATARS) main.append(avatarEl(a, { size: 120, frame: fr })); return; }
    main.className = 'gig-marcos';
    MAPS.forEach((m, i) => { const fr = marco(m.id), a = avatarDe(m.id, i); main.append(h('figure', h('div', avatarEl(a, { size: 160, frame: fr, animated: q.has('anim') }), h('span', avatarEl(a, { size: 48, frame: fr }), frameEl(fr, { size: 48 }))), h('figcaption', h('b', fr.name), m.name))); });
  },
  hitos: async () => { main.className = 'gig-hitos'; if (q.get('estado')) main.style.setProperty('--n', 4); for (const m of MAPS) { const fila = h('div'); for (const state of q.get('estado') ? [q.get('estado')] : ['cerrado', 'nuevo', 'a-medias', 'hecho']) { const s = giantEl(m.id, state, { size: Number(q.get('lado') ?? 150) }); await s.listo; fila.append(s); } main.append(fila); } },
  mapa: () => {
    main.className = 'dev-pantalla dev-mapa'; const estado = q.get('estado') ?? 'nuevo', hechos = estado === 'cerrado' ? Number(q.get('hechos') ?? 17) : 20, ls = niveles(hechos), m = mapArt({ map: id, levels: ls, onOpen: (n) => m.pop(n), animated: !q.has('quieto') });
    const gigante = putGiant(m.el, { map: id, open: hechos === 20, missing: 20 - hechos, started: estado === 'a-medias', stars: estado === 'hecho' ? 2 : 0, animated: !q.has('quieto'), onOpen: () => gigante.pop() });
    main.append(h('header.dev-barra', { style: { background: mapInfo(id).c.fondo } }, mapTitleArt({ map: id, done: hechos, stars: ls.reduce((a, l) => a + l.stars, 0) })), m.el); gigante.center(); window.muestra = { gigante, m };
  },
  experto: () => {
    main.className = 'dev-pantalla dev-mapa'; const n = Number(q.get('coronas') ?? 7), ls = niveles(20).map((l) => ({ ...l, expert: { play: `x-${id}-${l.n}`, crown: l.n <= n, started: l.n === n + 2 } })), m = mapArt({ map: id, levels: ls, onOpen: (k) => m.pop(k), crown: (si) => crownEl(si) });
    putNight(m.el, id); if (n === 20) { const g = putGiant(m.el, { map: id, open: true, stars: 3 }); void g; }
    main.append(h('header.dev-barra', { style: { background: '#1B1240' } }, mapTitleArt({ map: id, crowns: n })), m.el); m.center();
  },
  coronas: () => { main.className = 'gig-coronas'; main.append(h('div', [true, false].map((si) => [160, 64, 28].map((size) => crownEl(si, { size })))), h('div', MAPS.map((x) => grandCrownEl(x.id, { size: 190 })))); },
  corona: async () => { main.className = 'gig-corona'; for (const count of q.get('n') ? [Number(q.get('n'))] : [1, 7, 20]) { const p = crownWonArt({ map: id, count }); main.append(p.el); if (!q.has('quieto')) p.play(); } },
};
const niveles = (hechos) => Array.from({ length: 20 }, (_, i) => { const n = i + 1, zone = Math.ceil(n / 5); return { n, zone, open: zone === 1 || hechos >= (zone - 1) * 5 - 1, stars: n <= hechos ? 3 - (i * 7 % 5 === 3 ? 1 : 0) : 0, started: false }; });
const ver = q.get('ver');
if (VER[ver]) await VER[ver]();
else { main.className = 'dev-indice'; main.append(h('h1', 'Gigantes y nivel experto'), h('nav', [['Los marcos', 'marcos'], ['Los hitos y sus estados', 'hitos'], ...MAPS.map((m, i) => [`Gigante: ${m.name}`, `mapa&id=${m.id}&estado=${['nuevo', 'a-medias', 'hecho', 'cerrado'][i % 4]}`]), ...MAPS.map((m) => [`Experto: ${m.name}`, `experto&id=${m.id}`]), ['Las coronas', 'coronas'], ['Ganar una corona', 'corona&id=pirata']].map(([t, v]) => h('a', { href: `?ver=${v}` }, t)))); }
document.body.dataset.listo = '1';
