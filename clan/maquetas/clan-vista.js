// MAQUETA · El clan, para quien juega. Usa la barra, el menú, los botones, los iconos y los guías de verdad; el clan entero es de mentira.
//   ?v=planeta|zona|rincon|chat|misiones|gente|votar|nombre|visto|subida|sinclase   &n=1…15 zonas   &chat=frases|libre|cerrado|parado|puerta|peques
import { h } from '/js/core/dom.js';
import { store } from '/js/core/store.js';
import { chrome } from '/js/ui/chrome.js';
import { Button, IconButton, Segmented, SpeechBubble } from '/js/ui/index.js';
import { avatarEl, icon, chestEl } from '/js/art/index.js';
import { guideEl, loadGuide } from '/js/art/guias/index.js';
import { globoEl } from '/js/art/deberes.js';
import { entero, cerca, rincon } from './planeta/planeta.js';
import { dibuja } from './emotes/arte/index.js';
import { escudoEl, LOTE, NOMBRES, NUESTRO, DE_SALIDA, NOMBRES_FIGURA } from './clan-escudos.js';

const q = new URLSearchParams(location.search), v = q.get('v') ?? 'planeta', nz = Number(q.get('n') ?? 9), nivel = nz >= 15 ? 10 : nz >= 5 ? 5 : 1, modo = q.get('chat') ?? 'frases', ancho = innerWidth >= 1024;
store.set('meta', { notices: { crosswords: { on: true }, classics: { on: true } }, control: { packsOff: [], modesOff: [], difficultiesOff: [], globeOn: true } });
store.set('me', { id: 7, username: 'NoraLuna', grade: 4, level: 12, xpInLevel: 260, xpToNext: 500, coins: 1240, gems: 38, equipped: { avatar: 'michi', frame: 'cielo', theme: 'galaxia', title: 'novato', guide: 'lumi' } });
const EMO = Object.fromEntries(await Promise.all(['baile', 'animo', 'choca', 'despegue', 'hula', 'globo', 'sueno'].map(async (id) => [id, await dibuja(id)])));
await chrome.init({}); await loadGuide('olmo');
const bocadillo = (t = 24) => { const s = icon('sala', { size: t }); s.setAttribute('viewBox', '0 0 24 24'); s.innerHTML = '<path d="M4 3.500H20Q22.500 3.500 22.500 6V14.500Q22.500 17 20 17H12L6.500 21.500V17H4Q1.500 17 1.500 14.500V6Q1.500 3.500 4 3.500Z" fill="#7BE7F7" stroke="#0B4F6E" stroke-width="1.700" stroke-linejoin="round"/><path d="M6 8.500H18M6 12H14" stroke="#0B4F6E" stroke-width="2" stroke-linecap="round"/>'; return s; };
const clan = { nombre: 'Zorro Estelar', clase: '4.º B', profe: 'Marta' };
const sinElegir = ['nombre', 'votar', 'visto'].includes(v);
const escudo = (size, o = {}) => escudoEl({ ...(sinElegir ? DE_SALIDA : NUESTRO), nivel, size, ...o });
const PIEZA = (n) => h('img.clan-pieza', { src: `/maquetas/planeta/piezas/${n}.webp`, alt: '' });
const mano = (t = 26) => { const s = icon('check', { size: t }); s.setAttribute('viewBox', '0 0 24 24'); s.innerHTML = '<path d="M7.200 13V6.200a1.500 1.500 0 0 1 3 0V11 4.300a1.500 1.500 0 0 1 3 0V11 5.200a1.500 1.500 0 0 1 3 0V12 8.300a1.500 1.500 0 0 1 3 0V15.500c0 4-2.700 6.700-6.400 6.700-2.900 0-4.700-1.200-6.100-3.600L3.900 14.300c-.9-1.600 1.200-3 2.300-1.600Z" fill="#FFD9B0" stroke="#7A3B16" stroke-width="1.600" stroke-linejoin="round"/>'; return s; };
/* ───────── el armazón: barra y menú de verdad, y el escudo del clan, que es lo nuevo ───────── */
function armazon() {
  chrome.apply({ chrome: 'hub', nav: 'nada' });
  const pinta = h('a.clan-puerta', { href: '#', aria: { label: 'Mi clan. Hay mensajes nuevos' } }, escudo(null), v === 'chat' ? null : h('i.clan-puerta__punto'));
  if (v === 'sinclase') return;
  if (ancho) document.querySelector('.mainnav__games').before(h('a.clan-menu', { href: '#', class: { 'es-aqui': true } }, escudo(null), h('span', 'Mi clan')));
  else document.querySelector('.topbar__games').after(pinta);
}
const cabeza = () => h('header.clan-cabeza', h('span.clan-cabeza__escudo', escudo(null)), h('div.clan-cabeza__texto', h('h1', clan.nombre), h('p', h('b', clan.clase), ` · con ${clan.profe}`)),
  h('div.clan-cabeza__botones', Button({ label: ancho ? 'La gente del clan' : 'Gente', icon: 'amigos', variant: 'secondary', size: 'sm' }), ancho ? Button({ label: 'Deberes', icon: 'clase', variant: 'secondary', size: 'sm' }) : null, IconButton({ icon: icon('ajustes', { size: null }), label: 'Mi clase: código y salir', size: 'sm', round: true })));
const pestanas = () => h('nav.clan-pestanas', [['planeta', 'Planeta', 'planeta'], ['chat', 'Chat', null], ['misiones', 'Misiones', 'misiones']].map(([id, t, i]) => h('a', { href: '#', class: { 'es-esta': id === v } }, i ? icon(i, { size: 24 }) : bocadillo(), h('span', t), id === 'chat' && v !== 'chat' ? h('i') : null)));

/* ───────── el planeta ───────── */
const barra = (p, cls) => h('span.clan-barra', { class: cls }, h('i', { style: { width: `${p * 100}%` } }));
const luces = (n = 2) => h('div.clan-luces', h('span.clan-luces__fila', [2, 1.72, 1.46, 1.24, 1.06].map((t, i) => h('i', { class: { 'es-on': i < n }, style: { '--t': `${t}rem` } }, icon('rayo', { size: null })))), h('p', h('b', 'Esta semana ya has dado energía 2 veces.'), h('span', 'Poco o mucho, todo suma.')));
const pinta = async (caja, f) => { const r = caja.getBoundingClientRect(); caja.prepend(await f(Math.round(r.width), Math.round(r.height))); };
const PINTAR = [];
function sede() {
  const cielo = h('div.clan-sede__cielo', h('span.clan-turno', h('span.clan-turno__caras', [['rayo', 'bosque'], ['nube', 'cielo'], ['panda', 'bosque']].map(([a, m]) => avatarEl(a, { size: 34, frame: m }))), h('b', 'Hoy decoran')), h('div.clan-sede__ir', Button({ label: 'Mi rincón', icon: 'casa', size: 'sm', variant: 'primary' })));
  PINTAR.push([cielo, (W, H) => entero(W, H, { n: nz, cy: ancho ? .5 : .47, radio: ancho ? H * .33 : 104 })]);
  return h('section.clan-sede', cielo, h('div.clan-sede__pie', h('span.clan-sede__nivel', h('b', String(nz)), h('small', nz === 1 ? 'zona' : 'zonas')), h('div', h('strong', 'El corazón se está llenando'), barra(.62), h('small', 'Lo siguiente: ', h('b', { 1: 'el bosque encantado', 5: 'el puerto espacial', 10: 'el palacio de cristal', 15: 'una estrella fugaz' }[nz] ?? 'el gran observatorio')))));
}
const cachito = () => h('section.clan-caja.clan-tira', h('span.clan-tira__dibujo', icon('misiones', { size: null })), h('div', h('b', 'Triatlón de juegos'), barra(0.72, 'es-misión'), h('small', 'Faltan crucigramas')), Button({ label: 'Ver', size: 'sm' }));
/* De cerca: una zona común el día que te toca, y tu rincón. Sitios fijos; se toca el sitio y se toca la cosa. */
const BANDEJA = { // id, de qué juego sale (en la casita, qué es), y si aún falta. Como el ejemplo que ya ha visto el dueño (../planeta)
  zona: [['d-torre-cartas', 'La Última Carta'], ['d-caballo-ajedrez', 'Ajedrez'], ['d-lapiz', 'Crucigramas'], ['d-tobogan', 'Triatlón'], ['d-dado', 'El Gran Viaje'], ['d-copa', 'Torneo', 1], ['d-escalera-estrella', 'Escalera', 1], ['d-mochila', 'Deberes', 1]],
  rincon: [['d-columpio', 'Columpio'], ['d-hoguera', 'Hoguera'], ['d-tulipanes', 'Tulipanes'], ['d-telescopio', 'Telescopio'], ['d-osito', 'Osito'], ['m-conejo', 'Conejo'], ['d-reloj-cuco', 'Reloj de cuco', 1], ['d-piano', 'Piano', 1]] };
function deCerca() {
  const z = v === 'zona', cielo = h('div.clan-cerca__cielo');
  PINTAR.push([cielo, (W, H) => z ? cerca(W, H, { zona: 'feria', marca: true, vacios: [1], ancla: .77, zoom: ancho ? 1.25 : .98, cosas: ['d-carro-globos', 'd-caballito', 'd-carrito-helados', 'm-hamster'] }) : rincon(W, H, { marca: true, vacios: [1], ancla: .77, zoom: ancho ? 1.25 : .98, cosas: ['d-cerezo', 'd-estanque', 'd-buzon', 'm-gatito'] })]);
  return h('section.clan-cerca', h('header', IconButton({ icon: icon('flecha-atras', { size: null }), label: 'Volver al planeta', size: 'sm', round: true }), h('div', h('h1', z ? '¡Hoy decoras tú!' : 'Mi rincón'), h('p', z ? 'La feria, para toda la clase' : 'Aquí solo decoras tú')), z ? null : Button({ label: 'Otra casa', icon: 'casa', size: 'sm', variant: 'secondary' })),
    cielo, h('footer', z ? Segmented({ label: 'De quién', value: 'clase', options: [{ value: 'clase', label: 'De la clase' }, { value: 'mias', label: 'Las mías' }] }) : h('p', icon('mochila', { size: 26 }), h('b', 'Lo que has conseguido')), h('ul', BANDEJA[v].map(([n, de, falta], i) => h('li', { class: { 'es-este': !i, 'es-falta': !!falta } }, h('button', { type: 'button', aria: { label: falta ? `${de}: aún no la tenéis` : de } }, PIEZA(n), h('small', de))))), Button({ label: '¡Así se queda!', size: 'lg', variant: 'primary', block: true })));
}

/* ───────── misiones ───────── */
const premio = (a) => h('div.clan-premio', h('span', PIEZA(a[0])), h('p', h('small', 'Para el planeta'), h('b', a[1])), h('p.clan-premio__monedas', icon('moneda', { size: 26 }), h('b', '40'), h('small', 'para cada persona')));
const deporte = (i, t, p) => h('li', { class: { 'es-lleno': p >= 1 } }, icon(i, { size: 30 }), h('span', h('small', t), barra(p, 'es-misión')), p >= 1 ? icon('check', { size: 26 }) : null);
const misiones = () => [
  h('article.clan-mision', { class: 'es-1' }, h('header', h('h3', 'Triatlón de juegos'), h('p', ancho ? '28 partidas de cada juego' : 'Entre todo el clan: 28 partidas de cada juego.')), h('ul.clan-tri', deporte('ayuda', 'Trivial', 1), deporte('crucigrama', 'Crucigramas', 0.64), deporte('corona', 'Clásicos', 0.82)), premio(['d-tobogan', 'Un tobogán'])),
  h('article.clan-mision', { class: 'es-2' }, h('header', h('h3', 'La vuelta a la galaxia'), h('p', ancho ? 'Aciertos en 8 planetas' : 'Aciertos en 8 planetas distintos. Vais por el séptimo.')), h('div.clan-planetas', Array.from({ length: 8 }, (_, i) => h('i', { class: { 'es-on': i < 6, 'es-medio': i === 6 } }, icon(i < 6 ? 'estrella' : 'planeta', { size: null })))), premio(['d-telescopio', ancho ? 'Telescopio' : 'Un telescopio'])),
  h('article.clan-mision', { class: 'es-globo' }, h('span.clan-mision__globo', globoEl({ etapa: 2 })), h('header', h('h3', 'El globo de 4.º B'), h('p', ancho ? 'Se hincha con los deberes. Ya va por la mitad.' : 'Se hincha con los deberes de toda la clase. Ya va por la mitad.'), ancho ? null : h('small', 'Cambia cada noche')), Button({ label: 'Mis deberes', size: 'sm', icon: 'clase' })),
];
const hechas = () => h('section.clan-caja.clan-hechas', h('h2', 'Lo que ya habéis conseguido'), h('ul', [['d-robot', 'Robot'], ['d-fuente', 'Fuente'], ['d-cerezo', 'Cerezo'], ['m-unicornio', 'Unicornio']].map(([a, t]) => h('li', h('span', PIEZA(a)), h('small', t)))));

/* ───────── chat ───────── */
const GENTE = [['Leo_10', 'rayo', 'bosque'], ['AinaMar', 'nube', 'cielo'], ['MaxCohete', 'dino', 'basico'], ['NoraLuna', 'michi', 'cielo'], ['Iker7', 'bolt', 'hielo'], ['SaraSol', 'pompa', 'fuego'], ['Unai_K', 'panda', 'bosque'], ['CloeStar', 'lolo', 'cielo'], ['HugoLince', 'leon', 'basico'], ['VeraVuela', 'unicornio', 'hielo'], ['AdamPi', 'pingu', 'basico'], ['LiaNube', 'polar', 'fuego'], ['OmarZ', 'croac', 'bosque'], ['Greta_', 'lunar', 'cielo'], ['Pau_Cosmo', 'capi', 'basico'], ['MiaRobot', 'gota', 'hielo']];
const TONOS = { Leo_10: '#FFB86B', AinaMar: '#8FD8FF', MaxCohete: '#8BE28F', Iker7: '#C3B4FF', SaraSol: '#FF9ECD' };
const cara = (n, s = 40) => { const p = GENTE.find((x) => x[0] === n); return h('span.clan-cara', avatarEl(p[1], { size: s, frame: p[2] })); };
const dice = (n, t, o = {}) => h('li.clan-msj', { class: { 'es-mio': n === 'NoraLuna', 'es-seguido': o.seguido } }, n === 'NoraLuna' || o.seguido ? null : cara(n), h('div', n === 'NoraLuna' || o.seguido ? null : h('b', { style: { color: TONOS[n] } }, n), h('p', t, o.boton ? h('span.clan-msj__boton', o.boton) : null), o.hora ? h('time', o.hora) : null));
const emote = (n, id, texto, hora) => h('li.clan-msj.es-emote', { class: { 'es-mio': n === 'NoraLuna' } }, n === 'NoraLuna' ? null : cara(n), h('div', n === 'NoraLuna' ? null : h('b', { style: { color: TONOS[n] } }, n), h('span.clan-emote', EMO[id], h('em', texto)), hora ? h('time', hora) : null));
const partida = (n, hora) => h('li.clan-partida', icon('corona', { size: 40 }), h('div', h('b', `${n} busca gente`), h('small', 'La Última Carta · faltan 2')), Button({ label: 'Unirme', size: 'sm' }));
const profe = (t, hora) => h('li.clan-msj.es-profe', h('span.clan-cara', avatarEl('buho', { size: 40, frame: 'basico' })), h('div', h('b', 'Marta', h('i', 'Profe')), h('p', t), h('time', hora)));
const aviso = (ic, t) => h('li.clan-aviso', icon(ic, { size: 26 }), h('span', t));
const FRASES = ['¿Alguien para una partida de cartas?', '¿Alguien para un ajedrez?', '¿Hacemos un crucigrama a dúo?', '¿Jugamos al Trivial?', '¿Montamos un torneo?', '¿Otra partida?'];
const TEMAS = [['juegos', 'Jugar'], ['check', 'Contestar'], ['amigos', 'Hola y adiós'], ['estrella', 'Ánimo'], ['corazon', 'Gracias y perdón'], ['corona', 'Mis partidas'], ['clase', 'Cole'], ['escudo', 'Clan'], ['copo', 'Hoy']];
const PEQUES = [['juegos', '¿Alguien para una partida de cartas?'], ['anadir', '¡Yo me apunto!'], ['rayo', '¡Voy!'], ['corazon', '¡Gracias!'], ['reloj', 'Ahora no puedo'], ['ayuda', '¿Te ayudo?']];
const oir = () => h('button.clan-oir', { type: 'button', aria: { label: 'Escuchar' } }, icon('altavoz-voz', { size: 24 }));
const habla = () => { const b = Button({ label: 'Quiero hablar con mi profe', size: 'sm', variant: 'secondary' }); b.querySelector('.btn__face').prepend(mano(24)); return b; };
function chat() {
  if (modo === 'puerta') return h('section.clan-chat', h('div.clan-chat__puerta', guideEl({ guide: 'olmo', mood: 'happy', size: 150, animated: true }), h('h2', 'Falta un paso'), h('p', 'Marta todavía no ha dicho que eres de esta clase. En cuanto lo haga, entras al chat.'), h('p', h('b', 'El planeta y las misiones ya son tuyos.')), Button({ label: 'Ver las misiones', icon: 'misiones', variant: 'primary' })));
  const abre = { frases: ['es-abierto', 'Abierto hasta las 20:00'], libre: ['es-abierto', 'Abierto hasta las 20:00'], cerrado: ['es-cerrado', 'Cerrado hasta mañana'], parado: ['es-abierto', 'Abierto hasta las 20:00'], peques: ['es-abierto', 'Abierto'] }[modo];
  const p = modo === 'peques';
  const pie = modo === 'cerrado' ? h('footer.clan-pie.es-aviso', icon('reloj', { size: 34 }), h('p', h('b', 'Puedes leer lo que quieras.'), ' Para escribir, vuelve mañana desde las 17:00.'), habla())
    : modo === 'parado' ? h('footer.clan-pie.es-aviso', icon('pausa', { size: 34 }), h('p', h('b', 'Tu profe te ha puesto en pausa.'), ' Puedes leer, jugar y ayudar al clan como siempre.'), habla())
    : p ? h('footer.clan-pie.es-peques', h('div.clan-emotes', ['choca', 'animo', 'hula', 'despegue', 'baile', 'sueno'].map((id) => h('button', { type: 'button' }, EMO[id]))),
        h('ul.clan-dibujadas', PEQUES.map(([ic, t]) => h('li', h('button', { type: 'button' }, icon(ic, { size: 34 }), h('span', t)), oir()))), h('div.clan-pie__tipos', h('button', { type: 'button' }, icon('flecha-derecha', { size: 22 }), 'Más frases'), h('button.clan-ayuda', { type: 'button', aria: { label: 'Quiero hablar con mi profe' } }, mano(30), 'Mi profe')))
    : h('footer.clan-pie', h('div.clan-pie__tipos', h('button', { type: 'button', class: { 'es-esta': true } }, bocadillo(22), 'Frases'), h('button', { type: 'button' }, h('span.clan-mini', EMO.choca), 'Emotes'), h('button.clan-ayuda', { type: 'button', aria: { label: 'Quiero hablar con mi profe' } }, mano(28), 'Mi profe')),
      modo === 'libre' ? h('div.clan-escribir', h('span', 'Escribe a tu clan…'), IconButton({ icon: icon('flecha-derecha', { size: null }), label: 'Enviar', variant: 'primary', round: true, size: 'sm' })) : null,
      h('div.clan-temas', TEMAS.map(([ic, t], i) => h('button', { type: 'button', class: { 'es-esta': !i }, aria: { label: t } }, icon(ic, { size: 24 }), i ? null : t))),
      h('div.clan-frases', [0, 1].map((r) => h('div', FRASES.filter((_, i) => i % 2 === r).map((t) => h('button', { type: 'button' }, t))))));
  return h('section.clan-chat', { class: abre[0] },
    h('div.clan-chat__estado', h('i'), h('b', abre[1]), h('span', icon('ojo', { size: 20 }), 'Tu profe lo lee todo')),
    h('ol.clan-chat__lista', h('li.clan-dia', 'Hoy'),
      p ? null : h('li.clan-saludo', h('span', cara('AinaMar', 34), cara('Iker7', 34), cara('HugoLince', 34)), h('p', '¡Hola, clan!'), h('small', 'de 7 personas')),
      p ? dice('AinaMar', '¡Hola, clan!', { boton: oir() }) : null, dice('Leo_10', '¿Alguien para una partida de cartas?', { hora: p ? null : '17:06', boton: p ? oir() : null }), partida('Leo_10'), dice('NoraLuna', '¡Yo me apunto!', { hora: p ? null : '17:06' }),
      p ? null : h('li.clan-aviso', PIEZA('ed-feria-2'), h('span', h('b', '¡El planeta ha crecido!'), ' Ya tenéis noria.')), emote('SaraSol', 'baile', 'El bip-bop', p ? null : '17:15'),
      p ? null : profe('¡Qué equipazo! Mañana lo celebramos en clase.', '17:20'), p ? null : modo === 'libre' ? dice('MaxCohete', 'solo nos faltan 10 crucigramas para el tobogan!!', { hora: '17:22' }) : dice('MaxCohete', 'Nos queda poco para la misión', { hora: '17:22' }), p ? null : emote('NoraLuna', 'animo', '¡Tú puedes!', '17:23')), pie);
}

/* ───────── gente ───────── */
const VIVE = ['caracol', 'barco', 'iglu', 'torre', 'magdalena', 'libro', 'arbol', 'capsula', 'calabaza', 'caravana', 'tejado', 'seta', 'nube', 'playa', 'invernadero', 'colina'].map((n) => 'casa-' + n);
const gente = () => h('section.clan-caja.clan-gente', h('h2', 'La gente del clan'), h('p', 'Por orden alfabético. Toca una casa para ir de visita.'),
  h('ul', [...GENTE].sort((a, b) => a[0].localeCompare(b[0], 'es')).map(([n, a, m], i) => h('li', { class: { 'es-tu': n === 'NoraLuna' } }, h('span.clan-vive', PIEZA(VIVE[i % VIVE.length]), avatarEl(a, { size: 44, frame: m })), h('b', n), n === 'NoraLuna' ? h('small', 'Tú') : null))));

/* ───────── escudo y nombre ───────── */
const bandera = (e, nombre, alto) => h('div.clan-bandera', { class: { 'es-alta': alto } }, h('span.clan-bandera__tela', escudoEl({ ...e, size: null })), h('strong', nombre ?? '…'), h('small', clan.clase));
const pasos = (n) => h('ol.clan-pasos', ['Votad', 'Visto bueno de Marta'].map((t, i) => h('li', { class: { 'es-hecho': i < n, 'es-ahora': i === n } }, h('i', i < n ? icon('check', { size: 20 }) : String(i + 1)), t)));
function elegir() {
  const nom = v === 'nombre', mias = nom ? [0, 5, 11] : [1, 6, 11], marca = (i) => h('i.clan-marca', icon('check', { size: 22 }));
  return h('section.clan-elegir', pasos(0),
    h('div.clan-elegir__lado', h('span.clan-elegir__cuenta', h('b', '3'), h('small', 'de 3')), h('div', h('h2', nom ? 'Los 3 nombres que más te gusten' : 'Los 3 escudos que más te gusten'), h('p', 'Nadie ve lo que marcas. Gana lo que más guste a toda la clase.'))),
    nom ? h('ul.clan-nombres', NOMBRES.map((n, i) => h('li', h('button', { type: 'button', class: { 'es-este': mias.includes(i) } }, n, mias.includes(i) ? marca() : null)))) : h('ul.clan-lote', LOTE.map((e, i) => h('li', h('button', { type: 'button', class: { 'es-este': mias.includes(i) }, aria: { label: NOMBRES_FIGURA[e.figura] } }, escudoEl({ ...e, size: null }), mias.includes(i) ? marca() : null)))),
    h('div.clan-elegir__pie', h('small', 'Puedes cambiarlo mientras esté abierta la votación'), Button({ label: nom ? 'Votar' : 'Siguiente: el nombre', size: 'lg', variant: 'primary' })));
}
const visto = () => h('section.clan-elegir.es-fiesta', pasos(1), bandera(NUESTRO, 'Zorro Estelar', true), h('h2', '¡Ya lo tenemos!'), h('p', 'Ha salido de lo que ha votado toda la clase. Cuando Marta le dé el visto bueno, izaremos la bandera en el planeta.'),
  h('div.clan-elegir__lumi', guideEl({ mood: 'celebrate', size: 150, animated: true }), SpeechBubble({ text: '¡Gracias por votar! Esta bandera es de todo el clan.', tail: 'left' })));

/* ───────── el planeta crece ───────── */
const subida = () => { const cielo = h('div.clan-subida__cielo'); PINTAR.push([cielo, (W, H) => cerca(W, H, { zona: 'feria', ancla: ancho ? .7 : .78, zoom: ancho ? 1.5 : 1.02 })]);
  return h('section.clan-subida', cielo, h('div.clan-subida__papel', h('span.clan-subida__escudo', escudo(null)), h('small', '¡El planeta ha crecido!'), h('h1', 'Ya tenéis gran noria'), h('p', 'La habéis construido entre todo el clan.'),
    h('ul', h('li', PIEZA('d-carro-globos'), h('b', 'Para la zona común')), h('li', PIEZA('d-molinillo'), h('b', 'Para tu rincón'))), h('small', 'Lo mismo para cada persona del clan, haya jugado mucho o poco.'), Button({ label: '¡Ir a verla!', size: 'lg', variant: 'primary', block: true }))); };
const sinclase = () => { const cielo = h('div.clan-sinclase'); PINTAR.push([cielo, (W, H) => entero(W, H, { n: 3, radio: 118 })]);
  return h('section.clan-elegir.es-fiesta', cielo, h('h2', 'Los clanes son de clase'), h('p', 'Cada clase que usa TriviGalaxia tiene su clan y su planeta. Si tu profe te ha dado un código, ponlo aquí y entras en el tuyo.'), Button({ label: 'Tengo un código de clase', icon: 'clase', size: 'lg', variant: 'primary' }), h('small', 'Mientras tanto, todo lo demás del juego está abierto.')); };

const vista = document.getElementById('view');
document.body.dataset.v = v;
if (v === 'subida') vista.append(subida());
else {
  armazon();
  const solo = { votar: elegir, nombre: elegir, visto, gente, sinclase, zona: deCerca, rincon: deCerca }[v];
  vista.append(h('div.view.view--wide.clan', solo ? (v === 'gente' ? [cabeza(), solo()] : solo()) : ancho ? [cabeza(), h('div.clan-ancho', h('div.clan-ancho__izq', sede(), h('div.clan-ancho__mis', misiones())), chat())]
    : [cabeza(), pestanas(), ...(v === 'planeta' ? [sede(), h('section.clan-caja', luces()), cachito()] : v === 'chat' ? [chat()] : [...misiones(), hechas()])]));
}
await document.fonts.ready; for (const [caja, f] of PINTAR) await pinta(caja, f);
const lista = document.querySelector('.clan-chat__lista'); if (lista) lista.scrollTop = q.has('arriba') ? 0 : 1e6;
document.documentElement.dataset.listo = '1';
