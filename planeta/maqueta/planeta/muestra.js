// La muestra: un planeta de mentira para tocarlo todo. Al juego solo va el motor (motor.js y lo que importa); esto, no.
//   ?n=1…15 zonas · v=entero|cerca · z=zona · h=hora · e=etapa (todas) · en=energía · t=segundos (reloj parado, para las capturas) · limpio=1 sin mandos de prueba
import { crearPlaneta, ZONAS } from './motor.js';
import { corazonEn } from './corazon.js';
import { pendientes } from './arte.js';
import { NOMBRES } from './nombres.js';
import { planetaDe, tierra, cieloDe, siguienteDe } from './ejemplo.js';

const q = new URLSearchParams(location.search), num = (k, si) => (q.has(k) ? Number(q.get(k)) : si), $ = (id) => document.getElementById(id);
const h = (que, props = {}, ...hijos) => {
  const [t, ...c] = que.split('.'), e = document.createElement(t || 'div'); if (c.length) e.className = c.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...hijos.flat().filter((x) => x !== null && x !== false)); return e;
};
const svg = (dentro) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = dentro; return s;
};
const ESTRELLA = 'M12 2.400l2.900 6 6.500.900-4.700 4.600 1.100 6.500-5.800-3.100-5.800 3.100 1.100-6.500L2.600 9.300l6.500-.900Z';
const DIBUJO = {
  rayo: '<path d="M13.600 1.800 4.600 13.400h5.800l-1.500 8.800 9.500-12.200h-6Z" fill="#FFC93C" stroke="#7A4A00" stroke-width="1.500" stroke-linejoin="round"/>',
  pincel: '<path d="M20.800 3.200c-1.300-1.300-9.500 5.300-11.600 8.700l2.900 2.900c3.400-2.100 10-10.300 8.700-11.600Z" fill="#8FE3FF" stroke="#143A66" stroke-width="1.500" stroke-linejoin="round"/><path d="M8.700 12.700c-2.600.1-3.700 1.700-3.900 3.900-.1 1.500-1 2.300-2.300 2.700 1.500 1.600 4.600 2 6.700 1 2-1 2.900-2.800 2.300-4.700Z" fill="#FF7BA5" stroke="#6B1536" stroke-width="1.500" stroke-linejoin="round"/>',
  crece: '<path d="M12 2.500 20 10.500h-4.500v4h-7v-4H4Z" fill="#9BE86B" stroke="#1E5A1E" stroke-width="1.500" stroke-linejoin="round"/><path d="M8.500 18h7v3.200h-7Z" fill="#9BE86B" stroke="#1E5A1E" stroke-width="1.500" stroke-linejoin="round"/>',
  otra: '<path d="M19.500 12a7.500 7.500 0 1 1-2.400-5.500" fill="none" stroke="#fff" stroke-width="2.800" stroke-linecap="round"/><path d="M18.300 2.400v5h-5" fill="none" stroke="#fff" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round"/>',
  si: '<path d="M5 12.500l4.700 4.700L19 7.500" fill="none" stroke="#4A2E00" stroke-width="3.400" stroke-linecap="round" stroke-linejoin="round"/>',
  fuera: '<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
};

const HORAS = [['Mañana', 10.5], ['Tarde', 19.3], ['Noche', 22], ['Ahora', null]];
let hora = q.has('h') ? num('h') : null, decorando = false, elegido = null, fiesta = false;
const nombre = (p) => { const [n, c] = p.split(':'); return (NOMBRES[n] ?? n) + (c ? `, ${c}` : ''); };
if (q.has('limpio')) document.querySelector('.mu').classList.add('es-limpio');
const ancha = matchMedia('(min-width: 900px)'), solape = () => (ancha.matches ? { aba: 0, der: 22 } : { aba: 22, der: 0 });   // el panel monta un poco sobre el planeta
const p = crearPlaneta($('planeta'), {
  estado: { ...planetaDe(num('n', 6), num('e', 0)), energia: num('en', .5), hora }, vista: q.get('v') ?? 'entero', zona: num('z', 0), margen: solape(),
  nombrePieza: nombre,
  alTocar(t) {
    if (decorando) { if (t.tipo === 'cosa') { elegido = t.n; p.elige(t.zona, t.n); pintaPanel(); } return; }
    const z = p.estado.zonas[t.zona], zona = ZONAS.find((x) => x.id === z?.id);
    avisa({
      edificio: zona && (zona.juego ? `${zona.ed[z.etapa - 1]}: aquí se entra a jugar a ${zona.juego}` : zona.ed[z.etapa - 1]),
      cosa: t.id && nombre(t.id), mascota: t.pieza && nombre(t.pieza),
      corazon: 'El corazón se llena cada vez que alguien de la clase termina una partida', luna: 'La luna de las casitas: aquí vive toda la clase',
      dormida: 'Esta tierra aún duerme. Se despierta cuando el corazón se llena'
    }[t.tipo]);
  },
  alCambiar: () => pintaPanel(),
});
ancha.addEventListener('change', () => p.margen(solape())); window.p = p; window.quedan = pendientes; if (q.has('t')) p.prueba.reloj(num('t') * 1000);

let quita = 0;
function avisa(t) {
  if (!t) return; const a = $('aviso'); a.textContent = t; a.classList.add('es-visto'); clearTimeout(quita);
  quita = setTimeout(() => a.classList.remove('es-visto'), 2600);
}

// ───────── lo que se puede hacer
async function celebra(f) { if (fiesta) return; fiesta = true; pintaPanel(); try { await f(); } finally { fiesta = false; pintaPanel(); } }
const partida = () => celebra(async () => {
  const e = p.estado, a = Math.min(1, Math.round((e.energia + .25) * 100) / 100); llena(a); await p.darEnergia(a); if (a < 1) return;
  if (!e.siguiente) { avisa('¡El corazón está lleno! Un regalo para la clase'); await new Promise((r) => setTimeout(r, 900)); p.ponEstado({ ...p.estado, energia: 0 }); return; }
  const n = e.zonas.length; await new Promise((r) => setTimeout(r, 350)); avisa('¡El corazón está lleno! Se despierta una tierra nueva'); llena(0);
  await p.abrirZona({ ...tierra(n, 1), sitios: [], siguiente: siguienteDe(n + 1) }); p.ponEstado({ ...p.estado, cielo: cieloDe(n + 1) }); cuantas(n + 1);
});
const crece = () => celebra(() => p.mejorar(p.zona)), otraVez = () => celebra(() => p.repetir(Math.min(p.zona, p.estado.zonas.length - 1)));
/** Lo que hay puesto, por su número: esta página sigue poniendo las cosas de una en una. */
const sitios = (z) => Array.from({ length: [0, 3, 5, 8][z?.etapa ?? 0] }, (_, j) => { const c = z.cosas.find((q) => q.n === j); return c ? c.id + (c.c ? ':' + c.c : '') : null; });
function decora(si) {
  decorando = si; const z = p.estado.zonas[p.zona]; elegido = si ? Math.max(0, z ? sitios(z).findIndex((x) => !x) : 0) : null;
  p.decorar(si, elegido); pintaPanel(); if (si && !p.esCerca) p.vista('cerca');
}
function pon(pieza) {
  p.poner(p.zona, elegido, pieza); const z = p.estado.zonas[p.zona], n = [0, 3, 5, 8][z.etapa];
  if (pieza) { const libre = Array.from({ length: n }, (_, j) => j).find((j) => !sitios(z)[j]); if (libre !== undefined) elegido = libre; }
  p.decorar(true, elegido); pintaPanel();
}

// ───────── el panel
let corazon = null, barra = null, cuantos = null; const llena = (a) => { corazon?.nivel(a); if (barra) barra.style.width = `${a * 100}%`; };
function cuantas(n) { if (cuantos) { cuantos.value = n; cuantos.dispatchEvent(new Event('pinta')); } }
const boton = (icono, texto, onclick, clase = '', mas = {}) => h('button.mu-boton' + clase, { type: 'button', onclick, ...mas }, svg(DIBUJO[icono]), h('span', {}, texto));
const estrellas = (e) => h('span.mu-etapas', {
  role: 'img', 'aria-label': `Etapa ${e} de 3`
}, [1, 2, 3].map((i) => svg(`<path d="${ESTRELLA}" fill="${i <= e ? '#FFD166' : 'rgba(255,255,255,.16)'}" stroke="${i <= e ? '#8A5A00' : 'rgba(255,255,255,.35)'}" stroke-width="1.400" stroke-linejoin="round"/>`)));
const BANDEJA = [
  'd-tobogan:verde', 'd-cerezo', 'd-dino', 'd-fuente', 'd-robot:morado', 'd-carro-globos', 'd-telescopio', 'd-columpio', 'd-hoguera', 'd-piano', 'd-dado',
  'd-abeto', 'd-osito', 'd-copa', 'd-mochila:rosa', 'd-girasol', 'd-pozo', 'd-cometa', 'm-gatito', 'm-perrito:azul', 'm-rana'
];
const foto = (id) => { const [, t, n] = /^(d|m)-(.+)$/.exec(id); return new URL(`./img/${t}/${n.replace(':', '--')}.webp`, import.meta.url).href; };
function deDecorar() {
  const z = p.estado.zonas[p.zona], zona = ZONAS.find((x) => x.id === z?.id), puesta = z && sitios(z)[elegido];
  if (!z) return [h('h2', {}, 'Esta tierra aún duerme'), boton('si', 'Volver', () => decora(false), '.es-oro')];
  return [h('div.mu-zona', {}, h('div', {}, h('h2', {}, '¡Hoy decoras tú!'), h('p', {}, `${zona.nombre}. Toca un sitio y elige qué poner`))),
    h('ul.mu-bandeja', { 'aria-label': 'Decoraciones' }, BANDEJA.map((id) => h('li', {}, h('button.mu-pieza', {
      type: 'button', 'aria-pressed': String(id === puesta), onclick: () => pon(id)
    }, h('img', { src: foto(id), alt: '', loading: 'lazy' }), nombre(id))))),
    h('div.mu-botones', {}, boton('fuera', 'Quitar', () => pon(null), '', { disabled: !puesta }), boton('si', '¡Así se queda!', () => decora(false), '.es-oro'))];
}
function deSiempre() {
  const e = p.estado, i = p.zona, z = p.esCerca ? e.zonas[i] : null, zona = ZONAS.find((x) => x.id === z?.id),
    sig = ZONAS.find((x) => x.id === e.siguiente), c = h('canvas', { 'aria-hidden': 'true' });
  barra = h('i'); barra.style.width = `${e.energia * 100}%`;
  const arriba = h('div.mu-corazon', {}, c, h('h2', {}, sig ? 'El corazón se está llenando' : '¡El planeta está entero!'), h('div.mu-barra', {
    role: 'progressbar', 'aria-label': 'Energía del corazón', 'aria-valuemin': '0', 'aria-valuemax': '100',
    'aria-valuenow': String(Math.round(e.energia * 100))
  }, barra), h('p', {}, ...(sig ? ['Lo siguiente: ', h('b', {}, sig.nombre.toLowerCase())] : ['Y sigue: cada corazón lleno trae un regalo'])));
  const medio = zona ? h('div.mu-zona', {}, h('div', {}, h('h2', {}, zona.nombre), h('p', {}, zona.ed[z.etapa - 1])), estrellas(z.etapa)) : p.esCerca ? h('div.mu-zona', {}, h('div', {}, h('h2', {}, 'Tierra dormida'), h('p', {}, sig ? `Aquí saldrá ${sig.nombre.toLowerCase()}` : 'Aún queda sitio'))) : null;
  const abajo = h('div.mu-botones', {}, boton('rayo', 'Terminar una partida', partida, '.es-oro', { disabled: fiesta }), boton('pincel', 'Decorar', () => decora(true), '', { disabled: fiesta || (p.esCerca && !z) }),
    boton('crece', 'Que crezca', crece, '', { disabled: fiesta || !z || z.etapa > 2 }), boton('otra', 'Volver a verlo', otraVez, '', { disabled: fiesta }));
  cuantos = h('input', { type: 'range', min: '1', max: '15', id: 'cuantas', value: String(e.zonas.length) });
  const sale = h('output', { for: 'cuantas' }), di = () => { sale.textContent = `${cuantos.value} ${cuantos.value === '1' ? 'tierra' : 'tierras'}`; };
  di();
  cuantos.addEventListener('pinta', di);
  cuantos.addEventListener('input', () => { di(); p.ponEstado({ ...planetaDe(Number(cuantos.value)), energia: p.estado.energia, hora }); });
  const probar = q.has('limpio') ? null : h('div.mu-probar', {}, h('h3', {}, 'Para probar'), h('div.mu-ops', { role: 'group', 'aria-label': 'La hora' }, HORAS.map(([t, v]) => h('button.mu-op', {
    type: 'button', 'aria-pressed': String(v === hora), onclick: () => { hora = v; p.hora(v); pintaPanel(); }
  }, t))), h('div.mu-cuanto', {}, h('label', { for: 'cuantas' }, 'Cuánto ha crecido'), sale, cuantos));
  queueMicrotask(() => {
    corazon?.parar(); corazon = corazonEn(c, { nivel: e.energia, quieto: q.has('t') || matchMedia('(prefers-reduced-motion: reduce)').matches });
  });
  return [arriba, medio, abajo, probar];
}
/** Se rehace entero. El foco vuelve al mismo botón y el mando de «cuánto ha crecido» no se suelta mientras se arrastra. */
function pintaPanel() {
  const a = document.activeElement, panel = $('panel'); if (a?.id === 'cuantas' && a.matches(':active')) return;
  const lugar = panel.contains(a) ? [...panel.querySelectorAll('button, input')].indexOf(a) : -1, corre = panel.querySelector('.mu-bandeja')?.scrollLeft ?? 0;
  panel.replaceChildren(...(decorando ? deDecorar() : deSiempre()).filter(Boolean)); const b = panel.querySelector('.mu-bandeja');
  if (b) b.scrollLeft = corre; if (lugar >= 0) panel.querySelectorAll('button, input')[lugar]?.focus({ preventScroll: true });
}
pintaPanel();
