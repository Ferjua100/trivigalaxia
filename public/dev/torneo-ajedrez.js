// Torneo de ajedrez · MUESTRA de todas sus pantallas, sin servidor. Con las piezas de verdad del juego y 19 personas de nombre inventado.
//   /dev/torneo-ajedrez.html                 el índice
//   ?ver=<pantalla>                          una pantalla (las de la pizarra, a 1920×1080; las demás, a 1366×657)
//   &letra=grande|facil · &contraste=alto · &quieto=1 (menos movimiento) · &n=6…40 (cuánta gente, en las de la pizarra)
import { h, mount, useCss } from '/js/core/dom.js';
import { starfield } from '/js/fx/starfield.js';

const q = new URLSearchParams(location.search), main = document.getElementById('view'), root = document.documentElement, ver = q.get('ver');
root.classList.toggle('large-text', q.get('letra') === 'grande'); root.classList.toggle('dyslexia', q.get('letra') === 'facil'); root.classList.toggle('high-contrast', q.get('contraste') === 'alto');
root.classList.toggle('reduce-motion', q.has('quieto') || matchMedia('(prefers-reduced-motion: reduce)').matches);

const AJEDREZ = ['/css/views/clasicos.css', '/css/views/clasicos-sala.css', '/js/art/clasicos/ajedrez.css', '/css/views/ajedrez.css', '/css/views/ajedrez-tablero.css', '/css/views/ajedrez-mesa.css'];
const TORNEO = ['/css/views/torneo-piezas.css', '/css/views/torneo-escenas.css'];
/** dónde está cada una: [módulo, función, estilos, nombre] */
const P = (fn, name) => ['pizarra', fn, [...AJEDREZ, ...TORNEO, '/css/views/torneo-pizarra.css'], name], A = (fn, name) => ['alumno', fn, [...AJEDREZ, ...TORNEO, '/css/views/torneo.css'], name];
const D = (fn, name) => ['docente', fn, [...AJEDREZ, ...TORNEO, '/css/views/torneo-pizarra.css'], name], F = (fn, name, more = []) => ['fuera', fn, [...AJEDREZ, ...TORNEO, ...more], name];
const CLASES = ['/css/views/mis-clases.css', '/css/views/mis-clases-profe.css', '/css/views/mandar.css'];
const VER = {
  'a-crear-jornadas': D('CrearJornadas', 'Crear: por jornadas (docente)'), 'a-crear-hoy': D('CrearHoy', 'Crear: hoy (docente)'), 'a-crear-amigos': D('CrearAmigos', 'Crear: con amigos'),
  'b-te-toca-blancas': A('TeTocaBlancas', '¡Te toca con…! con blancas'), 'b-te-toca-negras': A('TeTocaNegras', '¡Te toca con…! con negras'), 'b-te-toca-final': A('TeTocaFinal', '¡Estás en la Gran Final!'),
  'c-espera': P('Espera', 'Pizarra: la sala de espera'), 'c-barra': P('ConBarra', 'Pizarra con los mandos, si hay una sola pantalla'), 'c-parejas': P('Parejas', 'Pizarra: con quién toca'), 'c-directo': P('Directo', 'Pizarra: todas las partidas'), 'c-mate': P('Mate', 'Pizarra: ¡jaque mate!'), 'c-finalistas': P('Finalistas', 'Pizarra: quiénes juegan la final'), 'c-final': P('Final', 'Pizarra: la Gran Final'),
  'c-empate': P('Empate', 'Pizarra: empate en la final'),
  'd-espera': D('EsperaProfe', 'Docente: quién ha llegado'), 'd-acabar': D('Acabar', 'Docente: acabar por hoy'), 'd-seguro': D('Seguro', 'Docente: poner un resultado'), 'd-mandos': D('Mandos', 'Docente: los mandos'), 'd-resultado': D('Resultado', 'Docente: una partida'), 'd-falta': D('Falta', 'Docente: falta quien iba a jugar la final'),
  'e-descansa': A('Descansa', 'Descansa: un reto'), 'e-mira': A('Mira', 'Ha acabado: mira una partida'), 'e-pierde': A('Pierde', 'Ha acabado y no ha ganado'),
  'i-espera': A('Espera', 'La sala de espera: el portátil'), 'i-vuelve': A('Vuelve', 'Vuelve quien faltó'), 'i-guardada': A('Guardada', 'Se acaba la clase a mitad de partida'),
  'f-entre-sin': A('EntreSin', 'Entre rondas: quien no lleva puntos'), 'f-entre': A('Entre', 'Entre rondas: el portátil'), 'f-pizarra': P('Entre', 'Entre rondas: la pizarra'),
  'g-menu': F('Menu', 'El menú del Ajedrez'), 'g-clase-alumno': F('ClaseAlumno', 'Mis clases: el alumno', CLASES), 'g-clase-docente': F('ClaseDocente', 'Mis clases: el docente', CLASES),
  'h-repite': P('Repite', 'Las últimas jugadas de la final, otra vez'), 'h-plata': A('Plata', 'Medalla de plata'), 'h-juega-sin': A('JuegaSin', 'Quien ha jugado y no ha ganado ninguna'), 'h-copa': P('Ceremonia', 'La ceremonia'), 'h-foto': P('Foto', 'La foto de la clase'), 'h-gana': A('Gana', 'Quien gana'), 'h-juega': A('Juega', 'Quien ha jugado'),
};
starfield.start(document.getElementById('bg-canvas'));
if (!VER[ver]) mount(main, h('section.view', h('h1', 'El torneo de ajedrez, pantalla a pantalla'), h('ul', Object.entries(VER).map(([id, [, , , name]]) => h('li', h('a', { href: `?ver=${id}` }, name))))));
else {
  const [mod, fn, css] = VER[ver];
  root.classList.toggle('es-pizarra-torneo', mod === 'pizarra');
  for (const one of [...css, '/dev/torneo-ajedrez.css']) await useCss(one);
  const all = await import(`./torneo-ajedrez.${mod}.js`);
  await document.fonts.ready;
  await all[fn](main, q);
  await document.fonts.ready;
  window.listo = true;
}
