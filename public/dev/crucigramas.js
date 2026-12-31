// Muestra del arte de Crucigramas. Sin parámetros, el índice; con ?ver=…, cada pantalla a tamaño real:
//   portal (&n=2|3|4) · atlas (&hechos=130) · mapa (&id=pirata&hechos=7) · tablero (&id=pirata&filas=9&estado=jugando|elegir) · secreta (&id=…) · diario (&mes=1…12) · postal
//   lamina (&id=…): solo la ilustración · estampas · iconos
// Ajustes para mirar: &letra=grande · &contraste=alto · &quieto=1. Datos inventados: aquí no se habla con el servidor.
import { h } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { MAPS, mapInfo, applyMapPalette, mapSceneEl, mapStampEl } from '/js/art/crucigramas/mapas.js';
import { boardArt, clueArt, helpsArt, helpBarArt, keyboardArt, stageEl, secretRevealArt, tileEl } from '/js/art/crucigramas/tablero.js';
import { albumArt, mapArt, mapTitleArt } from '/js/art/crucigramas/atlas.js';
import { calendarArt, dailyChestArt, sendCardArt } from '/js/art/crucigramas/diario.js';
import { portalArt } from '/js/art/crucigramas/portal.js';
import { mapIconEl, helpIconEl, lumiMapEl } from '/js/art/crucigramas/iconos.js';

const q = new URLSearchParams(location.search), main = document.getElementById('cru-dev'), raiz = document.documentElement;
raiz.classList.toggle('large-text', q.get('letra') === 'grande'); raiz.classList.toggle('high-contrast', q.get('contraste') === 'alto');
raiz.classList.toggle('reduce-motion', q.has('quieto') || matchMedia('(prefers-reduced-motion: reduce)').matches);

/* ───────── datos inventados ───────── */
const FILAS = [
  ['BARCO', 0, 'Navega por el mar y lleva a toda la tripulación'], ['BRUJULA', 2, 'Su aguja siempre señala el norte'], ['ANCLA', 2, 'Pesa mucho y baja al fondo para que el barco no se mueva'],
  ['VELAS', 3, 'El viento las hincha y el barco avanza'], ['MARINERO', 4, 'Trabaja en un barco y sabe hacer nudos'], ['BANDERA', 4, 'Ondea en lo más alto del palo'],
  ['PIRATA', 2, 'Busca tesoros y lleva un parche en el ojo'], ['CARTOGRAFO', 4, 'Dibuja los mapas para que nadie se pierda por el camino'], ['ISLAS', 1, 'Trozos de tierra rodeados de agua por todas partes'],
];
const dibujoLoro = '/icons/icon.svg';
function tableroDe(n, { hechas = [], a = {}, secreta = false } = {}) {
  const filas = FILAS.slice(0, n), izq = Math.max(...filas.map(([, i]) => i)), der = Math.max(...filas.map(([w, i]) => w.length - i));
  return { cols: izq + der, col: izq, rows: filas.map(([w, i, clue], r) => ({ i: r, start: izq - i, len: w.length, clue, image: null, done: r in hechas, by: hechas[r] ?? null, tries: 0, removed: [], word: w, fact: null,
    cells: [...w].map((l, c) => (r in hechas || a[r]?.includes(c) || (secreta && c === i) ? l : null)) })), secret: { len: n, letters: [], known: secreta } };
}
const mapas = (hechos) => MAPS.map((m, i) => { const total = hechos.reduce((x, y) => x + y, 0), falta = Math.max(0, (i < 3 ? 0 : (i - 2) * 8) - total); return { id: m.id, open: i < 3 || falta === 0, missing: falta, done: hechos[i] ?? 0, stars: Math.round((hechos[i] ?? 0) * 2.6) }; });
const niveles = (hechos) => Array.from({ length: 20 }, (_, i) => { const n = i + 1, zone = Math.ceil(n / 5); return { n, zone, open: zone === 1 || hechos >= (zone - 1) * 5 - 1, stars: n <= hechos ? 3 - (i * 7 % 5 === 3 ? 1 : 0) - (i % 9 === 4 ? 1 : 0) : 0, started: n === hechos + 2 }; });
const boton = (label) => Button({ label, variant: 'primary' });

/* ───────── pantallas ───────── */
const VER = {
  lamina: async () => main.append(await mapSceneEl(q.get('id') ?? 'barrio')),
  estampas: async () => { main.className = 'dev-estampas'; for (const m of MAPS) main.append(await mapStampEl(m.id, { title: m.name })); },
  iconos: () => { main.className = 'dev-iconos'; main.append(h('div', MAPS.map((m) => h('figure', mapIconEl(m.id, { size: '4rem' }), h('figcaption', m.name)))), h('div', ['letter', 'column', 'sweep', 'word', 'secret', 'send', 'clue'].map((k) => h('figure', helpIconEl(k, { size: '4rem' }), h('figcaption', k)))),
    h('div', MAPS.map((m) => h('figure', lumiMapEl(m.id, { size: 130, mood: 'happy' }), h('figcaption', m.name)))), h('div', { style: { '--celda': '4rem' } }, [['A', 'puesta', 'tecleada'], ['B', 'pista', 'destapada'], ['C', 'bien', 'acertada'], ['Ñ', 'lumi', 'la dijo Lumi'], ['D', 'mal', 'mal'], ['E', 'secreta', 'secreta']].map(([l, e, t]) => h('figure', tileEl(l, e), h('figcaption', t)))), h('div', h('div.dev-barra', helpBarArt({ at: 2, every: 3, next: 'column' })))); },
  portal: () => { main.className = 'dev-pantalla'; main.append(portalArt([
    { id: 'trivia', name: 'Trivial', line: 'Preguntas de todas las asignaturas', pending: [{ icon: 'regalo', text: 'Recompensa del día' }, { icon: 'calendario', text: 'Reto diario' }] },
    { id: 'crosswords', name: 'Crucigramas', line: 'Veinte mapas y una palabra secreta', last: true, pending: [{ icon: 'calendario', text: 'El de hoy' }, { icon: 'cofre-plata', text: '¡Hoy toca cofre!' }, { icon: 'amigos', text: 'Nora te ha enviado uno' }] },
    ...Array.from({ length: Number(q.get('n') ?? 2) - 2 }, (_, i) => ({ id: `pronto${i}`, name: 'Otro juego', line: 'Lumi lo está preparando', soon: true })),
  ], { hello: '¡Hola, Leo!' })); },
  atlas: () => { main.className = 'dev-album'; main.append(h('header.dev-barra', h('h1', 'Mapas'), h('span.cru-chapa', '40 de 400 hechos')), albumArt(mapas(q.has('hechos') ? MAPS.map((_, i) => Math.max(0, Math.min(20, Number(q.get('hechos')) - i * 20))) : [20, 12, 7, 1]), { current: q.has('hechos') ? MAPS[Math.min(19, Math.floor(Number(q.get('hechos')) / 20))].id : 'campamento' })); },
  mapa: () => { main.className = 'dev-pantalla dev-mapa'; const id = q.get('id') ?? 'barrio', hechos = Number(q.get('hechos') ?? 7), ls = niveles(hechos), m = mapArt({ map: id, levels: ls, onOpen: (n) => m.pop(n), animated: !q.has('quieto') });
    main.append(h('header.dev-barra', { style: { background: mapInfo(id).c.fondo } }, mapTitleArt({ map: id, done: hechos, stars: ls.reduce((a, l) => a + l.stars, 0) })), m.el); m.center(); },
  tablero: () => {
    main.className = 'dev-pantalla'; const id = q.get('id') ?? 'pirata', n = Number(q.get('filas') ?? 9);
    const b = tableroDe(n, { hechas: { 0: 'me', 1: 'me', 3: 'lumi', 6: 'me' }, a: { 4: [1, 4], 2: [2] } }), info = mapInfo(id);
    const fila = Number(q.get('fila') ?? Math.min(7, n - 1)), borradores = { [fila]: [...b.rows[fila].word].map((l, i) => (i < 4 ? l : null)) };
    const pista = clueArt({ row: fila, len: b.rows[fila].len, clue: b.rows[fila].clue, map: id, image: q.has('dibujo') ? { src: dibujoLoro, alt: 'Dibujo de la pista' } : null });
    const t = boardArt(b, { row: fila, cell: 4, drafts: borradores, onPick: (r, c) => { t.update(null, { row: r, cell: c }); pista.update({ row: r, len: b.rows[r].len, clue: b.rows[r].clue, done: b.rows[r].done, word: b.rows[r].word }); } });
    let ayudas; const teclado = keyboardArt({ removed: ['H', 'K', 'W', 'X', 'Ñ', 'Q', 'Z', 'V'], onKey: (l) => teclado.press(l) });
    main.append(h('div.cru-partida', stageEl(id, { zone: 2 }), h('header.cru-cabecera', h('button.cru-mes__flecha', { type: 'button', aria: { label: 'Salir' } }, icon('atras', { size: '1.4rem' })), h('div.cru-cabecera__titulo', mapIconEl(id, { size: null }), h('span', info.name, h('small', `Nivel 7 · ${info.zones[1]}`))), h('span.cru-chapa', icon('estrella', { size: '1.3em' }), '3'), h('span.cru-chapa', icon('moneda', { size: '1.3em' }), '340')),
      t.el, pista.el, (ayudas = helpsArt({ counts: { letter: 2, column: 1, sweep: 3, word: 0 }, onHelp() {} })).el, teclado.el));
    applyMapPalette(main.firstElementChild, id);
    window.muestra = { t, fila, b, bien() { const c = structuredClone(b); c.rows[fila].done = true; c.rows[fila].by = 'me'; c.rows[fila].cells = [...c.rows[fila].word]; t.update(c); return t.rightRow(fila); }, mal() { return t.wrongRow(fila, [1, 3]); }, ayuda() { return ayudas.earn('word', 1, t.el.getBoundingClientRect()); },
      secreta() { const c = tableroDe(n, { secreta: true, hechas: { 0: 'me', 1: 'me', 2: 'me', 3: 'lumi', 4: 'me', 5: 'me', 6: 'me', 7: 'me', 8: 'me' } }); t.update(c); const s = secretRevealArt({ word: 'BUCANEROS'.slice(0, n), phrase: '¡Así llamaban a los piratas de las islas!', map: id, stars: 3, from: t.secretRects(), actions: [boton('Siguiente')] }); main.append(s.el); return s.play(); } };
  },
  secreta: async () => { main.className = 'dev-pantalla'; const id = q.get('id') ?? 'pirata', s = secretRevealArt({ word: q.get('palabra') ?? 'BUCANEROS', phrase: q.get('frase') ?? '¡Así llamaban a los piratas de las islas!', map: id, stars: 3, actions: [boton('Siguiente'), Button({ label: 'Enviar a un amigo', variant: 'ghost', icon: helpIconEl('send', { size: '1.4em' }) })] }); main.append(stageEl(id, { zone: 2 }), s.el); if (!q.has('quieto')) await s.play(); },
  diario: () => {
    main.className = 'dev-diario'; const mes = Number(q.get('mes') ?? 1), month = `2027-${String(mes).padStart(2, '0')}`, hoy = 15;
    const days = Array.from({ length: hoy }, (_, i) => ({ day: `${month}-${String(i + 1).padStart(2, '0')}`, map: MAPS[(i * 7 + 3) % MAPS.length].id, stars: [0, 3, 2, 3, 0, 1, 0, 3, 3, 2, 0, 3, 3, 3, 0][i], onTime: i !== 5, started: i === 4 }));
    main.append(h('header.dev-barra', h('h1', 'El de cada día')), h('div.dev-diario__lados', calendarArt({ today: `${month}-15`, month, days, prev: '2026-12', next: null }), h('aside', dailyChestArt({ total: 10, left: 4, text: 'Te faltan 4 para el cofre' }), postalPara())));
  },
  postal: () => { main.className = 'dev-postales'; main.append(postalPara(), sendCardArt({ map: 'jardin', title: 'El jardín secreto · Nivel 4', friend: { name: 'Nora', avatar: 'buho' }, side: 'from', state: 'started', note: 'Lo tienes a medias. Caduca en 3 días', actions: [boton('Seguir')] }),
    sendCardArt({ map: 'robots', title: 'El de hoy, 15 de enero', friend: { name: 'Hugo', avatar: 'robot' }, side: 'to', state: 'done', mine: { stars: 3, helps: 0 }, theirs: { stars: 2, helps: 4 }, gesture: '¡Qué difícil!' }), sendCardArt({ map: 'hotel', title: 'El Gran Hotel · Nivel 12', friend: { name: 'Maximiliano', avatar: 'dragon' }, side: 'to', state: 'pending', note: 'Aún no lo ha abierto' })); },
};
const postalPara = () => sendCardArt({ map: 'pirata', title: 'La isla pirata · Nivel 7', friend: { name: 'Nora', avatar: 'buho' }, side: 'from', state: 'new', note: 'Caduca en 7 días', rows: [5, 7, 5, 5, 8, 7, 6], at: [1, 3, 0, 4, 5, 2, 3], actions: [boton('¡A jugar!')] });

const ver = q.get('ver');
if (VER[ver]) await VER[ver]();
else {
  const casos = [['El portal', 'portal'], ['El portal con cuatro juegos', 'portal&n=4'], ['El atlas', 'atlas'], ...MAPS.map((m, i) => [`Mapa: ${m.name}`, `mapa&id=${m.id}&hechos=${[7, 12, 4, 9, 16, 6, 11, 3, 14, 8, 19, 20][i % 12]}`]), ['Tablero', 'tablero'], ['La palabra secreta', 'secreta'], ['El diario', 'diario'], ['Postales', 'postal'], ['Estampas', 'estampas'], ['Emblemas, ayudas, gorros y fichas', 'iconos']];
  main.className = 'dev-indice';
  main.append(h('h1', 'Arte de los crucigramas'), h('p', 'Muestra con datos inventados. En el tablero, desde la consola: muestra.bien(), muestra.mal() y muestra.secreta().'), h('nav', casos.map(([t, v]) => h('a', { href: `?ver=${v}` }, t))));
}
document.body.dataset.listo = '1';
