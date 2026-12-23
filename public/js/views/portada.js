// TriviGalaxia — PORTADA (sin sesión) · #/
//
// La primera impresión del juego: logotipo, Lumi saludando en su planeta, planetas flotando y tres caminos:
// «Crear jugador» (→ /registro), «Ya tengo cuenta» (→ /entrar) y «Tengo un código de sala» (→ /unirse).
// Respeta `?volver=` (la guarda de sesión lo añade al redirigir aquí): lo pasa a /entrar y /registro.
//
//   .portada                      rejilla: escena | acciones (1 columna en móvil y tablet vertical)
//     .portada__sky               decorado fijo: planetas, cohete y platillo flotando (no intercepta clics)
//     .portada__scene             Lumi sobre su planeta + bocadillo
//     .portada__main              logotipo · lema · chips · botones · enlaces

import '/js/core/stale.js?e=2';   // siempre la primera: recarga las pestañas que se quedaron con una versión anterior
import { h, useCss, fx } from '../core/dom.js';
import { Button, PlayButton, IconButton, LinkButton, SpeechBubble, Chip, tooltip } from '../ui/index.js';
import { createMascot, planetEl, rocketEl, ufoEl, logoEl } from '../art/index.js';
import { safeReturnPath } from './registro/escena.js';

// Planetas reales del juego (colores y estilo de content/packs.manifest.json) para el decorado.
const PLANETAS = {
  mates: { id: 'mates', colors: ['#4CC9F0', '#4361EE', '#B5E48C'], style: 'rings' },
  lengua: { id: 'lengua', colors: ['#FF9ECD', '#F0569A', '#FFE66D'], style: 'stripes' },
  naturaleza: { id: 'naturaleza', colors: ['#80ED99', '#38A169', '#56CFE1'], style: 'continents' },
  cultura: { id: 'cultura', colors: ['#FFD166', '#FF9F1C', '#EF476F'], style: 'spots' },
  espacio: { id: 'espacio', colors: ['#B79CFF', '#5E60CE', '#FFD166'], style: 'rings' },
  historia: { id: 'historia', colors: ['#E9C46A', '#B5651D', '#2A9D8F'], style: 'craters' },
};

const FRASES = [
  ['¡Hola! Soy Lumi. ¿Vienes a explorar la galaxia conmigo?', 'wave'],
  ['Cada planeta está lleno de preguntas. ¡A ver cuántas aciertas!', 'happy'],
  ['Gana monedas, abre cofres y consigue planetas nuevos.', 'cheer'],
  ['¿Te han dado un código de sala? ¡Entra a jugar con tu clase!', 'point'],
];

export default async function portada(ctx) {
  await useCss('/css/views/portada.css');
  const volver = safeReturnPath(ctx.query.volver);
  const conVolver = (ruta) => ctx.navigate(ruta, volver ? { query: { volver } } : undefined);

  /* ---------- decorado ---------- */
  const flota = (cls, nodo) => h('span', { class: ['portada__float', cls] }, h('span.portada__bob', nodo));
  const cielo = h('div.portada__sky', { aria: { hidden: 'true' } },
    flota('portada__float--a', planetEl(PLANETAS.lengua, { size: null, animated: true, face: true })),
    flota('portada__float--b', planetEl(PLANETAS.naturaleza, { size: null, animated: true })),
    flota('portada__float--c', planetEl(PLANETAS.cultura, { size: null, animated: true, face: true })),
    flota('portada__float--d', planetEl(PLANETAS.espacio, { size: null, animated: true })),
    flota('portada__float--e', planetEl(PLANETAS.historia, { size: null, animated: false })),
    flota('portada__float--ufo', ufoEl({ size: null, animated: true, beam: false })),
    h('span.portada__float.portada__float--rocket', h('span.portada__bob', h('span.portada__tilt', rocketEl({ size: null, animated: true })))));

  /* ---------- escena: Lumi sobre su planeta ---------- */
  const lumi = createMascot({ size: 220, mood: 'wave' });
  ctx.onCleanup(() => lumi.destroy());
  const bocadillo = SpeechBubble({ text: FRASES[0][0], tail: 'bottom', class: 'portada__bubble' });
  let frase = 0;
  const aClase = volver?.startsWith('/mis-clases/unirse');      // viene del enlace que ha compartido su profe
  ctx.interval(() => {
    if (aClase) return;
    frase = (frase + 1) % FRASES.length;
    bocadillo.setText(FRASES[frase][0]);
    lumi.setMood(FRASES[frase][1], 2600);
  }, 6500);
  const escena = h('div.portada__scene', { aria: { hidden: 'false' } },
    bocadillo,
    h('div.portada__lumi', lumi.el),
    h('span.portada__home', { aria: { hidden: 'true' } }, planetEl(PLANETAS.mates, { size: null, animated: true })));

  /* ---------- acciones ---------- */
  const crear = PlayButton({
    label: 'Crear jugador', sub: 'Gratis · Sin correo · En 1 minuto', icon: rocketEl({ size: null, animated: true }),
    class: 'portada__play', attrs: { 'data-autofocus': '' },
    onClick: () => conVolver('/registro'),
  });
  ctx.on(crear, 'pointerenter', () => lumi.setMood('cheer', 1400));
  const entrar = Button({ label: 'Ya tengo cuenta', icon: 'perfil', variant: 'secondary', size: 'lg', block: true, onClick: () => conVolver('/entrar') });
  const sala = Button({ label: 'Tengo un código de sala', icon: 'sala', variant: 'info', size: 'lg', block: true, onClick: () => ctx.navigate('/unirse') });
  ctx.on(sala, 'pointerenter', () => lumi.setMood('point', 1400));

  const logo = h('h1.portada__logo', logoEl({ size: null, variant: 'stacked', animated: true, title: 'TriviGalaxia' }));
  const lema = h('p.portada__tagline', 'El trivial para ', h('span.t-accent', 'aprender jugando'), ' por toda la galaxia');
  const chips = h('ul.portada__chips', { aria: { label: 'Qué vas a encontrar' } },
    h('li', Chip({ icon: 'planeta', label: '23 planetas' })),
    h('li', Chip({ icon: 'amigos', label: 'Juega con tu clase' })),
    h('li', Chip({ icon: 'escudo', label: 'Seguro y sin anuncios' })));
  const botones = h('div.portada__actions', crear, h('div.portada__row', entrar, sala));
  const pie = h('nav.portada__links', { aria: { label: 'Más información' } },
    LinkButton({ label: 'Ayuda', href: '#/ayuda' }),
    LinkButton({ label: 'Privacidad', href: '#/privacidad' }),
    LinkButton({ label: 'Para familias y profes', href: '#/ayuda?seccion=familias' }));

  const ajustes = IconButton({ icon: 'ajustes', label: 'Ajustes de sonido y accesibilidad', round: true, class: 'portada__settings', onClick: () => ctx.navigate('/ajustes') });
  tooltip(ajustes, 'Ajustes');

  const principal = h('div.portada__main', logo, lema, chips, botones, pie);
  const el = h('section.view--full.portada', cielo, ajustes, escena, principal);

  // la sesión caducó y veníamos de otra pantalla: una pista amable
  if (aClase) bocadillo.setText('¡Tu clase te espera! Crea tu jugador o entra con el tuyo.');
  else if (volver) bocadillo.setText('¡Hola otra vez! Entra con tu cuenta y seguimos donde lo dejaste.');

  fx.enter(cielo, 'fadeIn', { duration: 700 });
  fx.stagger([lema, chips, crear, entrar, sala, pie], { step: 70 });
  fx.enter(bocadillo, 'popIn', { duration: 420, delay: 350 });
  return { el };
}
