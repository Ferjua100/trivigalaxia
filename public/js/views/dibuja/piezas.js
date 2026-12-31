// Clásicos · DIBUJA Y ADIVINA: las piezas de sus pantallas (docs/DIBUJA.md). Solo pintan lo que se les da: ni red, ni reglas, ni relojes.
// Ninguna habla: lo que oye un lector de pantalla lo dice la mesa, de una en una (avisos.js, createVoice).
// Lo que necesitan sale de viewOf() (shared/clasicos/dibuja/reglas.js). El aspecto está en css/views/dibuja.css y dibuja-arte.css; el dibujo, en art/clasicos/dibuja*.js.
//
//   caraEl(persona, { team })                         su cara, con el aro del color de su equipo
//   mesaEl({ papel, cab, turno, hoja, tira, medio, pie })   la mesa. `papel`: 'dibuja' · 'adivina' · 'espera' · 'ensena' (ya se sabe la palabra) · 'camino' · 'todos'. Se coloca sola: ver encajar()
//   encajar(mesa) → quitar()                          mide lo que de verdad se ve (con el teclado abierto, lo que deja) y elige la forma: 'ancha' · 'media' · 'alta'
//   turnoEl({ que, title, line, cara, luego })        A QUIÉN LE TOCA → { el, reloj(quedan, total) }. Dorado y con lo que hay que hacer: actúo yo. Azul y con otra cara: espero
//   tipoEl(id, { all, name, clue })                   el tipo de palabra: su borrón, su nombre y qué cabe dentro
//   tarjetaEl({ card, type, open })                   la palabra, tapada: un clic, o Espacio, y se ve un rato → { el, show(), hide() }
//   botonEl(label, dibujo, { cls, onClick })          los redondos de arriba: salir, avisar, ayuda y gestos
//   dichoEl({ said, people, tipo })                   lo que va diciendo el equipo; arriba, el tipo de palabra. `{ seat, got: true }`: ya la tiene (en «Todos contra todos»)
//   corroEl({ people, drawer, got, points, left })    sin equipos no hay camino: la gente en fila, quién la tiene ya y tus puntos (los de nadie más)
//   duoEl({ hits, left })                             a dúo: las que lleváis entre las dos personas
//   equiposEl({ teams, people, turn, drawer, len })   los equipos: su ficha, por dónde van y quién hay en cada uno. Quien dibuja, con un lápiz
//   respuestaEl(why, dicho, texto)                    lo que se contesta a quien lo intenta. `texto`: en vez de la frase de su porqué
//   decirEl({ secret, onSay })                        el hueco para escribir → { el, input }. Si `onSay` devuelve false, lo escrito se queda
//   cortinaEl({ art, title, text, button })           tapa la lámina, y solo ella: «¡Gracias por avisar!», «Este no vale» y «¡Mirad al profe!»
//   letrasEl({ boxes, tray, first, onSay })           lo mismo con fichas de letras, para 1.º y 2.º
//   latienenEl({ onYes, onUndo }) → { el, dicho(sí) } «En voz alta»: el botón de quien dibuja y, un momento después, el de arrepentirse, en el mismo sitio y con el mismo alto
//   pistaEl({ boxes, first })                         la ayuda de quien escribe: cuántas letras tiene y, más tarde, la primera
//   tapeteEl({ celo }) → { el, host, pon(cartel) }    la lámina en su tapete. Con un cartel, se aparta: el dibujo se ve entero siempre
//   cartelEl({ kind, title, word, cara, line })       lo que sale debajo de la lámina al acertar o al acabarse el tiempo
//   laminasEl([{ team, name, who, won }]) → { el, hosts }   «¡Todos a la vez!», al acabar: la lámina de cada equipo, todas igual de grandes
import { h, listText, mount, on } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { avatarEl, icon } from '/js/art/index.js';
import { EQUIPOS, borronEl, cabezaEl, celoEl, dorsoEl, equipoEl, puntaEl, queEl } from '/js/art/clasicos/dibuja.js';
import { TYPES } from '/shared/clasicos/dibuja/opciones.js';
import { REPLIES } from '/shared/clasicos/dibuja/adivinar.js';

export const caraEl = (p, { team = p.team ?? null, cls = '' } = {}) => h('span.dib-cara', { class: cls, style: { '--pc': EQUIPOS[team]?.color ?? '#B58CFF' } }, avatarEl(p.avatar ?? 'lumi', { size: null, frame: p.frame && p.frame !== 'basico' ? p.frame : null }));

/** Del «pez» al «extraterrestre»: `es-larga`, con más letras en total que `max`; `es-muy`, si una sola palabra pasa de once y no se puede partir. */
export const tallaDe = (word, max) => ({ 'es-larga': word.length > max, 'es-muy': word.split(/[ -]/).some((x) => x.length > 11) });

/* ───────── la mesa ───────── */
/** El tapete: la lámina va pegada con celo; con los útiles de dibujar, suelta. `host`: el hueco para mountLienzo o mountLamina. */
export function tapeteEl({ celo = true, cls = '' } = {}) {
  const host = h('div.dib-tapete__hueco'), el = h('div.dib-tapete', { class: cls }, host, celo ? [celoEl(0), celoEl(1)] : null);
  let sign = null;
  return { el, host, pon(node) { sign?.remove(); sign = node; el.classList.toggle('con-cartel', Boolean(node)); if (node) host.after(node); } };
}
export function mesaEl({ papel, cab = null, turno = null, hoja = null, tira = null, medio = null, pie = null, cls = '' }) {
  return h('section.view--full.cla-sala.dib', { class: cls, dataset: { papel } },
    [['cab', cab], ['turno', turno], ['hoja', hoja], ['tira', tira], ['medio', medio], ['pie', pie]].map(([area, node]) => (node ? h(`div.dib__${area}`, node) : null)));
}
/**
 * Mide y coloca. En un móvil o una tableta el teclado tapa media pantalla sin que la página se entere: manda `visualViewport`.
 *   ancha   la lámina a un lado y todo lo demás al otro: ordenador, tableta tumbada con teclado, móvil tumbado
 *   media   lo mismo, con el turno encima de la lámina: tableta tumbada
 *   alta    una cosa debajo de otra: móvil y tableta de pie. `es-corta`: con el teclado abierto se queda en turno, lámina y respuesta
 *   `es-justa`: con la letra muy grande, o con la página muy ampliada, no cabe todo: se queda lo que hace falta para jugar
 */
export function encajar(el, { height = null } = {}) {
  const vv = window.visualViewport;
  const paint = () => {
    const w = window.innerWidth, tall = Math.round(height ?? vv?.height ?? window.innerHeight), rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, forma = w >= 640 && w / tall >= 1.5 ? 'ancha' : w >= 900 ? 'media' : 'alta';
    el.dataset.forma = forma;
    el.classList.toggle('es-corta', forma === 'alta' && el.dataset.papel !== 'dibuja' && tall < w * 0.75 + (w < 600 ? 250 : 330)); el.classList.toggle('es-baja', forma === 'ancha' && tall < 520); el.classList.toggle('es-justa', forma === 'ancha' ? tall / rem < 29 : rem >= 24 && tall / rem < 34); el.classList.toggle('es-movil', w < 600);
    el.style.setProperty('--alto', `${tall}px`); el.style.setProperty('--arriba', `${Math.round(vv?.offsetTop ?? 0)}px`);
  };
  paint();
  const offs = [on(window, 'resize', paint), vv ? on(vv, 'resize', paint) : null, vv ? on(vv, 'scroll', paint) : null];
  return () => offs.forEach((off) => off?.());
}

export const botonEl = (label, inside, { cls = '', onClick = null } = {}) => h('button.dib-b', { type: 'button', class: cls, aria: { label }, 'on:click': onClick }, inside);

/* ───────── a quién le toca ───────── */
/** Los últimos diez segundos de un dibujo. En los ratos cortos (mirar la palabra) no se mete prisa. */
const poco = (left, total) => total >= 30 && left <= 10;
/** El lápiz que se gasta. Los segundos se leen siempre: el dibujo solo acompaña. */
export function relojEl() {
  const el = h('span.dib-reloj', { aria: { hidden: 'true' } }, cabezaEl(), h('span.dib-reloj__palo'), h('span.dib-reloj__guia', puntaEl()));
  return { el, set(left, total) { el.style.setProperty('--queda', String(Math.max(0, Math.min(1, left / total)))); el.classList.toggle('es-poco', poco(left, total)); } };
}
/**
 * @param {{ que:'dibuja'|'adivina'|'espera'|'todos', title:string, line?:any, cara?:Element, luego?:string, mio?:boolean }} o
 *   `cara`: de quién es el turno; cuando espero va en grande, en el sitio del dibujo · `luego`: «Si fallan, os toca» · `art`: otro dibujo en ese sitio, para lo que dura un momento («¡Sin letras!»)
 */
export function turnoEl({ que, title, line = '', cara = null, luego = '', mio = que !== 'espera', art = null }) {
  const clock = relojEl(), secs = h('b.dib-turno__s', { role: 'timer', aria: { live: 'off' } }), el = h('section.dib-turno.sin-reloj', { class: mio ? 'es-mio' : 'es-otro', dataset: { que } },
    h('span.dib-turno__que', art ?? (!mio && cara ? cara : queEl(que))), h('span.dib-turno__t', h('b', title), line ? h('small', line) : null, luego ? h('em', luego) : null), secs, clock.el);
  secs.hidden = clock.el.hidden = true;
  return { el, reloj(left, total) { secs.hidden = clock.el.hidden = false; el.classList.remove('sin-reloj'); secs.textContent = String(Math.ceil(left)); secs.setAttribute('aria-label', `Quedan ${Math.ceil(left)} segundos`); el.classList.toggle('es-poco', poco(left, total)); clock.set(left, total); } };
}

/* ───────── la palabra ───────── */
export function tipoEl(id, { all = false, name = null, clue = null } = {}) {
  const type = TYPES.find((x) => x.id === id);
  return h('p.dib-tipo', { class: { 'es-todos': all } }, borronEl(all && !id ? 'todos' : id), h('span', h('b', name ?? type?.name ?? '¡Sorpresa!'), h('small', clue ?? type?.clue ?? 'Puede ser cualquier cosa')));
}
const HIDE_MS = 3500;
/** Tapada, para que no la lea quien pase por detrás: se destapa con un clic o con Espacio, y se vuelve a tapar sola. */
export function tarjetaEl({ card, type, open = false, big = false, name = null, onShow = () => {} }) {
  let timer = 0;
  const t = TYPES.find((x) => x.id === type), face = h('span.dib-tarjeta__cara', { class: tallaDe(card.w, 11) }, borronEl(type), h('small', name ?? t?.name ?? ''), h('b', card.w.toUpperCase()), card.es ? h('em', `(${card.es.join(', ')})`) : null);
  const back = h('span.dib-tarjeta__dorso', dorsoEl(), h('span', h('b', 'Tu palabra'), h('small', 'Toca para verla')));
  const el = h('button.dib-tarjeta', { type: 'button', class: { 'es-grande': big, 'es-vista': open }, aria: { label: open ? `Tu palabra: ${card.w}. Tocar para taparla` : 'Ver tu palabra' }, 'on:click': () => (el.classList.contains('es-vista') ? hide() : show()) }, back, face);
  const paint = (yes) => { el.classList.toggle('es-vista', yes); el.setAttribute('aria-label', yes ? `Tu palabra: ${card.w}. Tocar para taparla` : 'Ver tu palabra'); };
  function hide() { clearTimeout(timer); paint(false); }
  function show() { clearTimeout(timer); paint(true); onShow(); if (!big) timer = setTimeout(hide, HIDE_MS); }
  return { el, show, hide, toggle: () => (el.classList.contains('es-vista') ? hide() : show()), destroy() { clearTimeout(timer); } };
}

/* ───────── los equipos ───────── */
/** `teams`: [{ id, name, at }] · `turn`: a quién le toca · `drawer`: quién dibuja, por su asiento o por su nombre (dos pueden llamarse igual) · `corto`: sin decir por dónde van */
export function equiposEl({ teams, people, turn = null, drawer = null, len, corto = false }) {
  return h('ul.dib-equipos', { dataset: { n: teams.length }, class: { 'es-caras': teams.some((t) => people.filter((p) => p.team === t.id).length > 3), 'es-largos': teams.some((t) => people.filter((p) => p.team === t.id).reduce((n, p) => n + p.name.length, 0) > 18) } }, teams.map((t, i) => h('li', { class: { 'es-turno': i === turn }, style: { '--pc': EQUIPOS[t.id].color } }, h('span.dib-equipos__f', equipoEl(t.id)), h('p', h('b', t.name), corto ? null : h('small', t.at >= len ? '¡En el marco!' : `Casilla ${t.at} de ${len}`)),
    h('span.dib-equipos__g', people.filter((p) => p.team === t.id).map((p) => { const mark = drawer !== null && (p.seat === drawer || p.name === drawer); return h('span', { class: { 'es-dibuja': mark } }, caraEl(p), h('small', p.name), mark ? h('i', { aria: { label: 'Dibuja' }, role: 'img' }, icon('editar', { size: null })) : null); })))));
}

/* ───────── adivinar ───────── */
/** `w` null: no ha dicho una palabra de las nuestras, o es de las que no se repiten. `empty`: lo que se lee mientras nadie ha dicho nada; para quien dibuja, otra frase. */
export function dichoEl({ said, people, tipo = null, title = 'Lo que va diciendo tu equipo', empty = 'Escribe lo que es: el juego te dice si aciertas.' }) {
  // la última, abajo. Va la primera en la lista porque la lista crece hacia arriba: así, lo que no cabe se quita entero, sin medias filas
  const rows = [...said].reverse().map((x) => { const p = people[x.seat]; return h('li', { class: { 'es-nada': !x.w && !x.got } }, caraEl(p), h('b', p.name), x.got ? h('em', icon('check', { size: null }), '¡La tiene!') : x.w ? h('span', { class: { 'es-larga': x.w.split(/[ -]/).some((one) => one.length > 10) } }, x.w) : h('i', 'lo está intentando')); });
  return h('section.dib-dicho', { aria: { label: title } }, tipo ?? h('h2', title), rows.length ? h('ol', rows) : h('p', empty));
}
/** `drawer`: el sitio de quien dibuja · `got`: los sitios de quienes ya la tienen · `left`: los dibujos que quedan */
export function corroEl({ people, drawer = null, got = [], points = null, left = null }) {
  return h('section.dib-corro', { aria: { label: 'Quién juega' } }, h('ul', people.map((p, i) => { const mark = i === drawer ? ['editar', 'dibuja'] : got.includes(i) ? ['check', 'ya la tiene'] : null; return h('li', { class: { 'es-ya': mark?.[0] === 'check' }, role: 'img', aria: { label: mark ? `${p.name}, ${mark[1]}` : p.name } }, caraEl(p, { team: null }), mark ? h('i', icon(mark[0], { size: null })) : null); })),
    points === null ? null : h('p', h('b', String(points)), h('small', points === 1 ? 'punto' : 'puntos')), left === null ? null : h('small.dib-corro__q', left ? `${left === 1 ? 'Queda 1 dibujo' : `Quedan ${left} dibujos`}` : 'El último dibujo'));
}
export const duoEl = ({ hits, left = '' }) => h('section.dib-corro.es-duo', h('p', h('b', String(hits)), h('small', hits === 1 ? 'palabra' : 'palabras')), h('span', h('b', 'Entre las dos personas'), left ? h('small', left) : null));
const TONES = { right: 'bien', close: 'caliente', spelling: 'casi', extra: 'casi', part: 'casi', lang: 'casi', no: 'no' };
export function respuestaEl(why, dicho = '', text = REPLIES[why] ?? '') {
  const tone = TONES[why] ?? 'no';
  return h(`p.dib-respuesta.es-${tone}`, icon({ bien: 'check', caliente: 'fuego', casi: 'ojo', no: 'recargar' }[tone], { size: 30 }), h('span', dicho ? h('small', `Has dicho: ${dicho}`) : null, h('b', text || 'No es. ¡Prueba otra!')));
}
export function decirEl({ secret = false, value = '', placeholder = '¿Qué es?', onSay = () => {} } = {}) {
  const input = h('input.dib-decir__i', { type: 'text', value, placeholder, maxlength: 60, autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'send', aria: { label: secret ? '¿Qué crees que es? En secreto: solo lo ves tú y no mueve la ficha' : '¿Qué está dibujando?' } });
  const el = h('form.dib-decir', { class: { 'es-secreto': secret }, 'on:submit': (e) => { e.preventDefault(); const text = input.value.trim(); if (!text) return; if (onSay(text) !== false) input.value = ''; input.focus({ preventScroll: true }); } }, secret ? h('span.dib-decir__c', { aria: { hidden: 'true' } }, icon('candado', { size: null })) : null, input, Button({ label: 'Decir', type: 'submit', size: 'lg', variant: secret ? 'info' : undefined, sound: null }));
  return { el, input };
}
/** Las fichas: se tocan, y van cayendo en su hueco. `first(letra)`: la pista de la primera, que llega más tarde. Al llenar el último, se comprueba solo. También vale el teclado. La mesa lleva entonces `cls: 'es-fichas'`. */
export function letrasEl({ boxes, tray, first = null, put = [], onSay = () => {} }) {
  const total = boxes.reduce((n, x) => n + x, 0), used = [...put], long = Math.max(...boxes), holes = h('div.dib-huecos', { role: 'group' }), tiles = h('div.dib-fichas');
  const erase = botonEl('Borrar la última letra', icon('flecha-atras', { size: null }), { cls: 'es-borrar', onClick: () => { used.pop(); paint(); } }), top = h('div.dib-letras__h', holes, erase), el = h('div.dib-letras', top, tiles);
  const word = () => used.map((i) => tray[i]).join('');
  function paint() {
    let n = 0;
    mount(holes, boxes.map((len) => h('span.dib-huecos__p', Array.from({ length: len }, () => { const i = n++, ch = used[i] !== undefined ? tray[used[i]] : null; return h('i', { class: { 'es-puesta': ch !== null, 'es-ahora': i === used.length } }, ch ?? (i === 0 && first ? h('small', first) : '')); }))));
    erase.disabled = !used.length; holes.setAttribute('aria-label', `${total} letras. Puestas: ${word() || 'ninguna'}`);
    const at = [...tiles.children].indexOf(document.activeElement);
    mount(tiles, tray.map((ch, i) => h('button.dib-letra', { type: 'button', disabled: used.includes(i), aria: { label: `Letra ${ch}` }, 'on:click': () => add(i) }, ch)));
    if (at >= 0) (tiles.children[at].disabled ? [...tiles.children].find((b, i) => i > at && !b.disabled) ?? tiles.querySelector('button:not(:disabled)') : tiles.children[at])?.focus({ preventScroll: true });      // con el teclado: a la ficha siguiente
  }
  /** De «pez» a «supermercado», y de un móvil a la columna de un portátil: cuántas fichas por fila (ninguna de menos de 46 px) y cómo de anchos los huecos. */
  function fit() {
    const w = el.clientWidth, room = holes.clientWidth, rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, n = tray.length; if (!w) return;
    const rows = Math.ceil(n / Math.max(1, Math.floor((w + 8) / 54)));
    el.style.setProperty('--cols', String(Math.ceil(n / rows))); el.style.setProperty('--caja', `${Math.floor(Math.min(rem * 2.85, (room - (long - 1) * 4) / long))}px`); el.classList.toggle('es-llena', rows > 2);
  }
  const sizes = new ResizeObserver(fit); sizes.observe(el);
  function add(i) { if (used.length >= total) return; used.push(i); paint(); if (used.length === total) { const text = word(); used.length = 0; onSay(text); } }
  paint();
  return {
    el, add, erase: () => { used.pop(); paint(); }, first(letter) { if (letter === first) return; first = letter; paint(); }, destroy() { sizes.disconnect(); },
    /** Escrita con el teclado: la primera ficha libre con esa letra. ¿La había? */
    type(letter) { const ch = letter.toUpperCase().replace(/[ÁÀÄ]/, 'A').replace(/[ÉÈË]/, 'E').replace(/[ÍÌÏ]/, 'I').replace(/[ÓÒÖ]/, 'O').replace(/[ÚÙÜ]/, 'U'), i = tray.findIndex((x, k) => x.toUpperCase() === ch && !used.includes(k)); if (i < 0) return false; add(i); return true; },
  };
}
export const pistaEl = ({ boxes, first = null }) => { const n = boxes.reduce((a, b) => a + b, 0); return h('p.dib-pista', { aria: { label: `Pista: tiene ${n} letras${first ? ` y empieza por ${first}` : ''}` }, role: 'img' }, boxes.map((len, k) => h('span', Array.from({ length: len }, (_, i) => h('i', k === 0 && i === 0 && first ? first : ''))))); };
/** En voz alta: su equipo está al lado y lo dice. Quien dibuja lo marca, y tiene un momento para arrepentirse. */
export function latienenEl({ onYes = () => {}, onUndo = () => {} } = {}) {
  const line = h('p', 'Tu equipo lo dice en voz alta'), yes = Button({ label: '¡La tienen!', icon: 'check', size: 'xl', shine: true, block: true, sound: null, dataset: { act: 'tienen' }, onClick: onYes }), undo = Button({ label: 'Deshacer', icon: 'recargar', size: 'xl', variant: 'secondary', block: true, sound: null, dataset: { act: 'deshacer-tienen' }, onClick: onUndo });
  undo.hidden = true;
  return { el: h('div.dib-latienen', line, yes, undo), dicho(on) { const had = [yes, undo].includes(document.activeElement); yes.hidden = on; undo.hidden = !on; line.textContent = on ? '¡Apuntado! ¿Ha sido sin querer?' : 'Tu equipo lo dice en voz alta'; if (had) (on ? undo : yes).focus({ preventScroll: true }); } };
}

/* ───────── la solución ───────── */
/** `kind`: 'bien' · 'tiempo'. Lo comprueba el juego y lo ven a la vez todas las pantallas. */
export function cartelEl({ kind = 'bien', title, word, cara = null, line = '', extra = null }) {
  return h(`section.dib-cartel.es-${kind}`, h('p.dib-cartel__t', { class: tallaDe(word, 12) }, h('span', title), ' ', h('b', word.toUpperCase())), line || cara ? h('p.dib-cartel__q', cara, h('span', line)) : null, extra);
}
/** `hosts[i]`: el hueco de cada lámina, para mountLamina. Quien ha ganado se ve por el borde y por la marca de su nombre. */
export function laminasEl(list) {
  const hosts = list.map(() => h('div.dib-par__h'));
  return { hosts, el: h('div.dib-par', { dataset: { n: list.length } }, list.map((x, i) => h('figure.dib-par__f', { class: { 'es-ganan': x.won } }, h('figcaption', equipoEl(x.team), h('b', x.name), h('span', caraEl(x.who), h('small', h('i', 'Dibuja '), x.who.name)), x.won ? h('em', { role: 'img', aria: { label: 'Lo han dicho antes' } }, icon('check', { size: null })) : null), hosts[i]))) };
}
/** Una cortina sobre la lámina: cubre el dibujo y nada más. Lo de al lado sigue como estaba. */
export const cortinaEl = ({ art, title, text = '', button = null }) => h('div.dib-tapada', art, h('b', title), text ? h('small', text) : null, button);
export const nombres = (list) => listText(list.map((p) => p.name ?? p));
