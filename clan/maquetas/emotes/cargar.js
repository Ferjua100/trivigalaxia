// Dibuja cada emote una vez y lo deja en un <template>; el resto lo hace toque.js, que también va dentro de muestra.html
import { MUESTRA, dibuja } from './arte/index.js';
import { EMOTES, comoSeConsigue, GRUPO } from './catalogo.js';
import { avatarEl } from '/js/art/avatars.js';
const caja = document.getElementById('dibujos');
const mete = (id, nodo) => { const t = document.createElement('template'); t.id = id; t.content.append(nodo); caja.append(t); };
for (const { id } of MUESTRA) mete(`t-${id}`, await dibuja(id));
for (const a of ['michi', 'pingu']) { try { mete(`a-${a}`, avatarEl(a, { size: 64 })); } catch (e) { console.warn('avatar', a, e.message); } }
const JUEGO = { cruci: 'Crucigramas', ajedrez: 'Ajedrez', clasicos: 'La Última Carta', torneo: 'Torneo', misiones: 'Constancia', recompensas: 'Constancia', primer: 'Constancia y amigos' };
const DE = { 'partidas-10': 'Trivial', 'aciertos-100': 'Trivial', 'respuestas-250': 'Trivial', 'aciertos-500': 'Trivial', 'perfecta-1': 'Trivial', 'escalera-peldanos': 'Escalera', 'supervivencia-10': 'Supervivencia', 'contrarreloj-10': 'Contrarreloj', 'repaso-limpio-10': 'Repaso',
  'primer-nivel': 'Campaña', 'primer-jefe': 'Campaña', 'niveles-20': 'Campaña', 'estrellas-30': 'Campaña', 'primera-batalla': 'En línea', 'batallas-10': 'En línea', 'gran-viaje': 'El Gran Viaje' };
const de = ({ obtain: [t, a] }) => (t === 'cuenta' ? 'La Última Carta' : t === 'logro' ? DE[a] ?? JUEGO[a.split('-')[0]] : GRUPO[t]);
const datos = document.createElement('script'); datos.type = 'application/json'; datos.id = 'datos';
datos.textContent = JSON.stringify(EMOTES.map((e) => ({ id: e.id, name: e.name, hace: e.hace, rarity: e.rarity, como: comoSeConsigue(e), de: de(e), muestra: !!e.muestra, precio: e.obtain[0] === 'tienda' ? e.obtain[1] : 0, tono: e.tono })));
caja.append(datos);
const s = document.createElement('script'); s.src = 'toque.js'; s.onload = () => { document.title = 'listo'; }; document.body.append(s);
