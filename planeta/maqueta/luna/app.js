// La muestra: el planeta que crece, la luna de las casitas, decorar, votar, el álbum y lo del profe. Es una maqueta: los datos son inventados y nada se guarda.
// Por la dirección se puede abrir en cualquier momento (v=, p=, z=, n=, h=, t=…): así se hacen las capturas.
import { ZONAS } from '../planeta/zonas.js';
import { corazonEn } from '../planeta/corazon.js';
import { tierra } from '../planeta/ejemplo.js';
import { ficha, lista as llegado, pendientes } from '../planeta/arte.js';
import { PASOS, COSAS, MASCOTAS, CASAS, MAGIAS, SALUDOS, BOTES, MUEBLES, cosa } from './cosas.js';
import { YO, GUIAS, DICHOS, HOY, YA, claseDe } from './gente.js';
import { enTierra, enJardin } from './tierras.js';
import { materia } from '../planeta/geometria.js';
import { h, ico, foto, cara, guia, trazo, pegatina, bote, muestraDeMagia, conFoco } from './dibujos.js';
import { crearSonido } from './sonido.js';
import { crearEscena, espera, nombre } from './escena.js';
import { decorador } from './decorar.js';
import { miniTierra } from './miniatura.js';
import { ponTiempo, tiempoDe } from '../planeta/cielo.js';
import { ponFoco, ponPaseo, ponVisita, lluviaDeEstrellas, aviva } from '../planeta/paisaje.js';
import { album } from './album.js';
import { crearProfe } from './profe.js';

const q = new URLSearchParams(location.search), quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches, PASO = new Map(PASOS.map((p) => [p.id, p])), MES = [[0, 'el primer día'], [3, 'la primera semana'], [6, 'septiembre'], [10, 'octubre'], [16, 'noviembre'], [22, 'diciembre'], [25, 'enero'], [29, 'febrero'], [33, 'marzo'], [36, 'abril'], [39, 'mayo'], [42, 'junio'], [45, 'el curso siguiente']];
const DE_ESTRENO = () => [['d-farol', -118, 30], ['d-valla-rosas', -166, 84], ['d-valla-rosas', -134, 88], ['d-tulipanes', 92, 82]].map(([id, x, f], i) => ({ n: i + 1, id, x, f, t: 1, v: 0, c: null }));
export const E = {
  hechos: PASOS.slice(0, Number(q.get('p') ?? 24)).map((p) => p.id), nivel: Number(q.get('nivel') ?? .35), hora: q.has('h') ? Number(q.get('h')) : null, alumnos: Number(q.get('n') ?? 19), modo: '', ocupado: false, deprisa: false, cosas: {}, visita: {}, mias: new Set(), recien: [], lumi: Number(q.get('lumi') ?? 3), dejado: new Map(), paseados: new Set([0]),
  yo: { casa: 'casa-tejado', mascota: 'm-gatito', vida: 'polvo', buzon: 'd-buzon', cosas: DE_ESTRENO(), dentro: null, visitas: true }, estrenada: false, saludos: q.has('buzon') ? q.get('buzon').split(' ').filter(Boolean) : ['flor', 'sol'], turnoVisto: false, votado: null, parados: false, saltados: new Set(), conTurno: HOY(Number(q.get('n') ?? 19)),
  // El día: cuál es, si hoy toca decorar, y las partidas de esta semana. El día que se estrena el planeta no hay turnos: se decora entre todos, en la pizarra.
  dia: 0, toca: q.get('hoy') ?? 'toca', estreno: q.get('p') === '0', partidas: Number(q.get('partidas') ?? 1), jugadas: 0, ganadas: [], sinEstrenar: new Set(), silencio: false, tiempo: { que: 'sol', fuerza: .6 }, visitas: true, casas: {}, tocadas: new Map(),
};
if (q.has('mia')) { E.estrenada = true; E.yo = { casa: 'casa-seta', mascota: 'm-zorro', vida: 'semillas', buzon: 'd-buzon', cosas: enJardin('LiaNube'), dentro: null, visitas: true }; }
/** Los botes que ha dado el planeta hasta hoy. */
const botes = () => E.hechos.map((id) => PASO.get(id)).filter((p) => p.que === 'bote').map((p) => p.cada);
// Lo suyo: lo que da el planeta a todos (lo último, primero) y lo que ha ganado jugando. Las demás se ven en gris, con cómo se consiguen.
const deTodos = (que) => E.hechos.map((id) => PASO.get(id)).filter((p) => p.que === que).map((p) => p.cada).reverse(), ids = (letra, l) => l.split(' ').map((c) => letra + c);
/** Las 14 que ya tenía por lo jugado antes de que hubiera planeta. */
const GANADAS = ids('d-', 'copa piano dino caballo-ajedrez girasol robot dado lapiz farola-banco hoguera elefante cesta-fruta cojines globo-terraqueo');
const misCosas = () => [...new Set([...E.ganadas, ...deTodos('decoracion'), ...ids('d-', 'farol tulipanes valla-rosas'), ...GANADAS, 'd-pensamientos'])], misCasas = () => [...deTodos('casa'), ...CASAS.slice(0, 5).map((c) => c.id)], misMascotas = () => [...deTodos('mascota'), ...ids('m-', 'zorro tortuga erizo gatito perrito conejo')], misMagias = () => deTodos('magia');
/** Las tres que tiene más cerca: solo las ve ella, y sin decir cuántas faltan. */
export const CERCA = [['d-caballito', .84], ['d-antorcha', .75], ['d-torre-cartas', .67], ['i-cama-barco', .84], ['i-tetera', .7], ['i-baul', .6]];
/** Lo que ha puesto hoy la gente que tenía turno: dos tierras con dos cosas cada una. El primer día, nada. Cada una: [tierra, número, cosa]. */
export const deHoy = (zonas = estado().zonas) => (E.estreno || E.parados ? [] : [1, 2].map((k) => (E.dia * 2 + k) % zonas.length).filter((i, k, l) => l.indexOf(i) === k && k < Math.max(1, E.conTurno.length)).flatMap((i) => zonas[i].cosas.filter((c) => !E.mias.has(`${zonas[i].id}|${c.n}`)).slice(-2).map((c) => [i, c.n, c])));
const esNoche = () => (E.hora ?? 12) > 19;

// ───────── el planeta, según los pasos dados
export function tierras() {
  const l = [{ id: 'pradera', etapa: 1, desde: 0 }]; E.hechos.forEach((id, k) => { const p = PASO.get(id); if (p.tipo === 'tierra') l.push({ id: p.zona, etapa: 1, desde: k + 1 }); else if (p.tipo === 'edificio') l.find((z) => z.id === p.zona).etapa = p.etapa; }); return l;
}
const nombreDe = (id) => ZONAS.find((z) => z.id === id).nombre, proximaTierra = (hechos = E.hechos) => PASOS.find((p) => p.tipo === 'tierra' && !hechos.includes(p.id))?.zona ?? null;
/** Lo que hay en una tierra, en el formato libre: [{ n, id, x, f, t, v, c, reciente }]. Va llegando poco a poco: la primera cosa, el día que se abre. `E.cosas[id]` manda si alguien ha tocado esa tierra. */
export const cosasDe = (id, pasos = 9) => E.cosas[id] ?? ya18(enTierra(id)).slice(0, Math.max(0, Math.round(pasos * 1.7) + (id === 'pradera' ? 3 : 1)));
const ya18 = (l) => l.map((p) => ({ ...p, c: p.c && (!LLEGA.has(p.c) || E.hechos.includes(LLEGA.get(p.c))) ? p.c : null }));
/** Qué se puede hacer en la tierra i: 'mia' | 'hecha' | 'ajena' | 'espera' | 'dormida' | 'libre'. La casa y su jardín, siempre. */
export function permisoDe(i) { if (E.modo === 'profe' || E.modo === 'pizarra') return 'libre'; if (!tierras()[i]) return 'dormida'; if (E.estreno || E.parados || !['toca', 'hecho'].includes(E.toca)) return 'espera'; return i !== laMia() ? 'ajena' : E.toca === 'hecho' ? 'hecha' : 'mia'; }
export function estado() {
  const n = E.hechos.length, zonas = tierras().map((z) => ({ id: z.id, etapa: z.etapa, cosas: cosasDe(z.id, n - z.desde), mascota: E.visita[z.id] ?? (n - z.desde > 2 ? tierra(ZONAS.findIndex((x) => x.id === z.id), 15, 3).mascota : null) }));
  return { zonas, siguiente: proximaTierra(), lumi: E.lumi % zonas.length, hoy: deHoy(zonas).map(([i, j]) => `${i}|${j}`), energia: E.nivel, cielo: E.hechos.filter((id) => PASO.get(id).tipo === 'cielo'), casas: vecinos().filter(Boolean).slice(0, 11).map((g) => g.casa), hora: E.hora };
}
/** De la clase: lo del principio, lo que ha traído cada paso y lo que alguien ha ganado jugando. */
export const deLaClase = () => [...new Set(['d-tulipanes', 'd-farol', 'd-valla-rosas', 'd-lavanda', 'd-pensamientos', 'd-huerto', ...E.hechos.map((id) => PASO.get(id).clase), 'd-balon', 'd-sombrilla', 'd-castillo-arena', 'd-globo-atado', 'd-molino', 'd-mecedora', 'd-tobogan', 'd-tetera', 'd-piano', 'd-dado', 'd-fuente-ballena', 'd-ancla', 'd-sandia'])];

// ───────── la luna: la casa propia, la primera; luego la clase por orden alfabético, y al otro lado Lumi y las mascotas de los juegos
/** Cada casita, con lo que ya ha podido llegar: el primer día todos tienen una de las cinco casas, y la casa nube no aparece hasta que el planeta tiene nubes. */
const LLEGA = new Map(PASOS.map((p) => [p.cada, p.id])), ya = (id) => !LLEGA.has(id) || E.hechos.includes(LLEGA.get(id)), conColor = (p) => { const [b, c] = p.split(':'); return c && !ya(c) ? b : p; }, alDia = (g, i) => ({
  ...g, de: g, casa: ya(g.casa.split(':')[0]) ? conColor(g.casa) : CASAS[i % 5].id, mascota: ya(g.mascota.split(':')[0]) ? conColor(g.mascota) : MASCOTAS[i % 3].id, vida: ya(g.vida) ? g.vida : 'polvo', k: i, cosas: E.casas[g.apodo]?.jardin ?? enJardin(g.apodo).slice(0, 3 + Math.round(E.hechos.length * .6)) });
const ALA_VISTA = ['d-fuente', 'd-molino', 'd-robot'];
export const vecinos = () => [{ ...YO, ...E.yo, yo: true }, ...claseDe(E.alumnos).map(alDia), null, ...[...GUIAS.slice(1), GUIAS[0]].map((g) => ({ ...g, guia: true }))];
export const lunaEntera = () => { const g = vecinos(); return { zonas: g.map((v, i) => (v ? { id: 'barrio', etapa: 1, casa: v.casa, mascota: v.mascota, vida: v.vida, buzon: v.buzon ?? 'd-buzon', cosas: structuredClone(v.yo ? E.yo.cosas : v.cosas ?? enJardin(v.apodo)) } : { id: i % 2 ? 'luna' : 'luna2', vacia: true, cosas: [] })), tope: g.length, energia: E.nivel, cielo: [], casas: [], hora: E.hora }; };
/** Cuántas habitaciones tienen las casas: la segunda, con 5 tierras; la tercera, con 10. A la vez para toda la clase. */
export const habitaciones = () => { const n = tierras().length; return n >= 10 ? 3 : n >= 5 ? 2 : 1; };

// ───────── la página
const raiz = document.getElementById('app'), lienzo = h('main', 'lu-escena'), panel = h('section', 'lu-panel', { 'aria-label': 'Mandos', tabindex: '-1' }), alto = h('header', 'lu-alto'), regalos = h('div', 'lu-regalo', { hidden: true }), capa = h('div', 'lu-capa', { hidden: true }), voz = h('p', 'lu-aviso', { role: 'status' });
lienzo.append(alto, regalos); lienzo.addEventListener('pointerdown', (e) => { if (E.ocupado && recien()) { e.stopPropagation(); return; } if (!regalos.contains(e.target)) regalos.hidden = true; }, true); raiz.append(lienzo, panel, capa, voz); raiz.classList.toggle('es-foto', new URLSearchParams(location.search).has('t'));      // ?t= congela el reloj, para las capturas
let entra = false;      // al llegar a otra pantalla, el foco va al panel; al repintar la misma, se queda donde estaba
const pinta = (...x) => { const y = panel.scrollTop; conFoco(panel, () => panel.replaceChildren(...x.flat().filter(Boolean))); panel.scrollTop = entra ? 0 : y; if (entra) { entra = false; if (capa.hidden) panel.focus({ preventScroll: true }); } };
export const sonido = crearSonido(); if (q.has('t')) sonido.mudo(true);
export const boton = (texto, i, f, c = '') => h('button', 'lu-boton ' + c, { type: 'button', onclick: f }, i && (typeof i === 'string' ? trazo(i) : i), h('span', '', {}, texto));
let quitaAviso = 0; export function aviso(t, ms = 3200) { voz.textContent = t; voz.classList.add('es-visto'); clearTimeout(quitaAviso); quitaAviso = setTimeout(() => voz.classList.remove('es-visto'), ms); }
export function leeEnAlto(t) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'es-ES'; u.rate = .95; speechSynthesis.speak(u); } catch { aviso(t); } }
export const escena = crearEscena(lienzo, {
  estado: { planeta: estado(), vista: q.get('v') === 'comun' || q.has('cerca') ? 'cerca' : 'entero', zona: Number(q.get('z') ?? 0) }, alVolver: () => aPlaneta(), op: { ...q.has('quieto') && { menosMovimiento: true }, alSonar: (n, o) => sonido.toca(n, o), tapado: () => tapan },
  alTocar(t, n) {
    if (E.ocupado && !E.deprisa) return; if (E.modo === 'profe' || E.modo === 'pizarra') { profe.toca(t); return; }
    if (t.tipo === 'lumi') { halladoLumi(t.zona); return; } if (t.tipo === 'cielo') { if (t.cosa === 'cometa') aviso('¡Un cometa! Pide un deseo.'); if (t.cosa === 'visita') { const c = escena.P.prueba.escena.enCielo.find((x) => x.c === 'visita'); if (c) lluviaDeEstrellas(c.x, c.y); sonido.toca('lluvia'); } return; } if (t.tipo === 'luna') { aLuna(); return; }
    if (n === 'luna' && t.tipo === 'edificio') { if (vecinos()[t.zona]) aDentro(t.zona); return; }      // tocar una casa es entrar
    if (deco && (E.modo === 'casita' || escena.P.prueba.escena.decorando)) { deco.toca(t); return; }
    if (t.tipo === 'cosa' && t.id) sonido.toca('saluda', { de: materia(t.id), cual: t.n }); if (n === 'planeta' && t.tipo === 'corazon') aviso('El corazón se llena un poco con cada partida de la clase.'); else if (n === 'planeta' && t.tipo === 'edificio' && t.juego) aviso(`En el juego, aquí se entra a ${t.juego === 'Online' ? 'jugar en línea' : t.juego}.`);
    else if (n === 'planeta' && t.tipo === 'dormida') aviso('Esta tierra aún duerme. Se despierta cuando el corazón se llena.'); else if (t.tipo === 'buzon') { if (t.zona === 0) aviso(textoBuzon()); else panel.querySelector('.lu-saludo')?.focus(); }
  },
  alCambiar(c, n) { sonido.ambiente(c.vista === 'cerca' ? (n === 'luna' ? 'barrio' : tierras()[c.zona]?.id ?? null) : null); senala(null);
    if (E.modo === 'pizarra' || E.modo === 'profe') { profe.cambia(c); return; } if (E.ocupado) return;
    if (n === 'luna' && E.modo === 'luna') { panelLuna(); cabecera(); } if (n !== 'planeta') return;
    if (E.modo === 'planeta' && c.vista === 'cerca') aComun({ aqui: true }); else if (E.modo === 'comun' && c.vista !== 'cerca') { suelta(); modo('planeta'); panelPlaneta(); } else if (E.modo === 'comun') tono();
  },
});
aviva(escena.cajas.planeta, () => escena.P.cuentas().laminas, () => !pendientes()); aviva(escena.cajas.luna, () => escena.L?.cuentas().laminas ?? 0, () => !pendientes());
/** Lo que cambia cada día de clase y es igual para todos: el tiempo, quién sale de paseo y qué cruza el cielo. */
function elDia() {
  const t = q.get('tiempo') ? { que: q.get('tiempo'), fuerza: .85 } : E.dia ? tiempoDe(E.dia, '3.º B') : { que: 'sol', fuerza: .6 }; E.tiempo = t; sonido.lluvia(t.que === 'lluvia'); ponTiempo(t); ponVisita(Number(q.get('visita') ?? E.dia)); const l = vecinos().filter((g) => g && !g.yo && !g.guia), n = tierras().length;
  ponPaseo(l.length ? [0, 1, 2].map((k) => ({ mascota: l[(E.dia * 5 + k * 7) % l.length].mascota, zona: (E.dia * 3 + 1 + k * 4) % n })) : []); return t;
}
let deco = null; export const suelta = () => { deco?.fuera(); deco = null; }; export const ponDeco = (d) => { suelta(); deco = d; };
export function modo(m) { entra = E.modo !== m; E.modo = m; raiz.dataset.modo = m; for (const x of [...quitar]) x(); quitar.clear(); regalos.hidden = true; escena.cajas.planeta.closest('.lu-escena').classList.toggle('sin-letreros', m === 'casita'); raiz.classList.toggle('es-dentro', m === 'casa'); for (const c of Object.values(escena.cajas)) c.inert = m === 'casa'; sonido.dentro(m === 'casa'); misLuces(); tono(); cabecera(); }
const quitar = new Set(); export const marca = (...a) => { const f = escena.marca(...a); quitar.add(f); return f; };

/** Trozos del escenario con letreros encima, para que ninguna cosa del cielo caiga debajo. */
let tapan = []; const midetapan = () => { const r = lienzo.getBoundingClientRect(), n = [...alto.children].map((e) => { const b = e.getBoundingClientRect(); return [b.left - r.left, b.top - r.top, b.width, b.height].map(Math.round); }).filter((b) => b[2]); if (String(n) !== String(tapan)) { tapan = n; if (escena.P) escena.P.prueba.escena.sucio = true; } };
const puedeDecorar = () => !E.estreno && !E.parados && E.toca === 'toca';
function cabecera() {
  const n = E.hechos.length, mes = E.estreno ? 'el primer día' : MES.findLast(([k]) => n >= k)[1], atras = (t, f, c = '') => h('button', 'lu-atras ' + c, { type: 'button', 'aria-label': t, onclick: f }, trazo('atras'), h('span', '', {}, t));
  const redondo = (i, t, f, c = '') => h('button', 'lu-redondo es-cielo ' + c, { type: 'button', 'aria-label': t, title: t, onclick: f }, trazo(i)), hora = redondo(esNoche() ? 'sol' : 'noche', esNoche() ? 'Ver de día' : 'Ver de noche', cambiaHora);
  const suena = redondo(E.silencio ? 'mudo' : 'sonido', E.silencio ? 'Poner el sonido' : 'Quitar el sonido', () => { E.silencio = !E.silencio; sonido.mudo(E.silencio); if (!E.silencio) sonido.toca('tocar'); cabecera(); });
  const tuyo = puedeDecorar(), turno = E.turnoVisto && !E.parados && !E.estreno && E.modo === 'planeta' ? h('button', 'lu-hoy', { type: 'button', onclick: hoyDecoran, 'aria-label': `Hoy decoran: ${E.conTurno.join(', ')}${tuyo ? ' y tú' : ''}` }, h('span', '', {}, 'Hoy decoran'), h('span', 'lu-montón', {}, tuyo && cara(YO.cara), E.conTurno.slice(0, 6).map((a) => cara(vecinos().find((v) => v?.apodo === a)?.cara ?? 'rayo')))) : null;
  const cercaP = escena?.P?.esCerca, dc = (...x) => h('span', 'lu-derecha', {}, x);
  conFoco(alto, () => alto.replaceChildren(...{
    planeta: () => [h('div', 'lu-clan', {}, h('span', 'lu-escudo', {}, cara('rayo')), h('div', '', {}, h('b', '', {}, 'Zorro Estelar'), h('small', '', {}, `3.º B · ${mes}`))),
      dc(redondo(cercaP ? 'entero' : 'cerca', cercaP ? 'Ver el planeta entero' : 'Ver de cerca', () => !E.ocupado && escena.P.vista(escena.P.esCerca ? 'entero' : 'cerca')), hora, suena, redondo('chat', 'El chat del clan. Hay mensajes nuevos', chat, 'es-chat')), turno].filter(Boolean),
    luna: () => { const cerca = escena.L?.esCerca ?? true, ver = redondo(cerca ? 'entero' : 'cerca', cerca ? 'Ver toda la luna' : 'Acercarse', () => !E.ocupado && escena.L.vista(escena.L.esCerca ? 'entero' : 'cerca')); return [atras('El planeta', () => aPlaneta(), cerca ? '' : 'es-breve'), dc(ver, hora, suena)]; }, casita: () => [atras('La luna', () => aLuna()), dc(hora, suena)], comun: () => [atras('El planeta', () => !E.ocupado && escena.P.vista('entero')), dc(hora, suena)], casa: () => [dc(hora, suena)], profe: () => [atras('Volver', () => profe.fuera())],
  }[E.modo]?.() ?? []));
  requestAnimationFrame(midetapan);
}
addEventListener('resize', () => requestAnimationFrame(midetapan));

// ───────── «La tuya»: el rayo dorado y la cara, desde el espacio. Y, al pasar el cursor, cada tierra se enciende y dice su nombre
let quitaMia = null; function misLuces() {
  quitaMia?.(); quitaMia = null; if (!escena?.P || !laMia) return; escena.permisos?.(permisoDe); if (['planeta', 'comun'].includes(E.modo) && puedeDecorar()) quitaMia = escena.laMia?.(laMia(), { cara: YO.cara, texto: '¡La tuya!', alPulsar: () => { if (!E.ocupado) aComun(); } }) ?? null;
}
const letrero = h('span', 'lu-senala', { hidden: true, 'aria-hidden': 'true' }); lienzo.append(letrero); let senalada = -1;
function senala(i, x = 0, y = 0) {
  if (i === null || i < 0) { if (senalada >= 0) { senalada = -1; letrero.hidden = true; ponFoco(-1); lienzo.classList.remove('es-senalado'); } return; } const t = tierras()[i];
  if (i !== senalada) { senalada = i; const duerme = !t; letrero.replaceChildren(...[duerme ? trazo('noche') : puedeDecorar() && i === laMia() ? cara(YO.cara) : null, h('b', '', {}, duerme ? 'Aún duerme' : nombreDe(t.id))].filter(Boolean)); letrero.classList.toggle('es-dormida', duerme); letrero.hidden = false; ponFoco(duerme ? -1 : i); lienzo.classList.add('es-senalado'); }
  const w = letrero.offsetWidth; letrero.style.transform = `translate(${Math.max(6, Math.min(lienzo.clientWidth - w - 28, x - w / 2)).toFixed(0)}px,${Math.max(6, y - 58).toFixed(0)}px)`;
}
lienzo.addEventListener('pointermove', (e) => {
  const S = escena.P?.prueba.escena; if (e.pointerType !== 'mouse' || e.buttons || E.modo !== 'planeta' || E.ocupado || !S?.m || S.v > .05 || S.fiesta || e.target.closest?.('button')) { senala(null); return; } const r = escena.cajas.planeta.getBoundingClientRect(), m = S.m, x = e.clientX - r.left - m.cx, y = e.clientY - r.top - m.cy, d = Math.hypot(x, y);
  if (d < m.R * .55 || d > m.R + 480 * m.b) { senala(null); return; } const pos = ((Math.round(S.giro + Math.atan2(x, -y) / m.alfa) % S.M) + S.M) % S.M; senala(S.secs.findIndex((s) => s.pos === pos), e.clientX - r.left, e.clientY - r.top);
}); lienzo.addEventListener('pointerleave', () => senala(null));

// ───────── el panel del planeta: lo que hace quien entra (decorar o su casita, jugar) y, aparte, los mandos de la muestra
/** El color del panel: el de la tierra que se mira. */
export const tono = () => { const P = escena?.P, i = P?.esCerca ? P.zona : laMia(), id = tierras()[i]?.id; raiz.style.setProperty('--tono', E.modo === 'luna' || E.modo === 'casita' || E.modo === 'casa' ? '#7A6BD8' : { nieve: '#6FA8E8', nubes: '#8E9BEA', playa: '#3FA9C9', desierto: '#D98A5C', volcan: '#B0483A', otono: '#D08A2E', feria: '#C9588E', dulces: '#E0679A' }[id] ?? ZONAS.find((z) => z.id === id)?.col.fondo ?? '#4B5BD6'); };
/** La habitación de verdad, en pequeño. Si aún no se puede pintar, la casa por fuera. */
function fotoDeCasa(g = { ...YO, ...E.yo }, w = 440, a = 300, piso = 0) { const c = h('span', 'lu-cuarto'); try { const d = datosDe(g), hb = d?.habitaciones?.[piso], f = hb && casa?.foto?.(hb, w, a, g.casa); if (f && (f.width !== 300 || f.height !== 150)) { f.classList?.add('lu-foto-cuarto'); c.append(f); return c; } } catch (e) { console.warn('casa.foto', e); } c.classList.add('es-cielo'); c.append(foto(g.casa, 'foto es-fuera')); return c; }
let corazon = null; const nombreDePaso = (p) => (p.tipo === 'tierra' ? nombreDe(p.zona) : p.nombre), dibujoDePaso = (p) => foto(p.tipo === 'cielo' ? (p.id === 'anillo' ? 's-planeta-anillo' : 's-' + p.id) : `ed/${p.zona}-${p.etapa}`);
export function panelPlaneta() {
  if (E.modo !== 'planeta') return; const todo = E.hechos.length >= PASOS.length, c = h('canvas', 'lu-corazon', { width: 112, height: 112, 'aria-hidden': 'true' }), T = tarjetas(), votado = T.find((p) => p.id === E.votado), una = T.length === 1 ? T[0] : votado, toca = puedeDecorar();
  const cora = h('button', 'lu-cora', { type: 'button', disabled: E.ocupado, 'aria-label': todo ? 'El corazón del planeta' : una ? `El corazón del planeta. Lo siguiente: ${nombreDePaso(una)}` : 'El corazón del planeta. Votar qué sale', onclick: () => (T.length > 1 ? votar(T, () => { panelPlaneta(); aviso('¡Votado! Sale lo que más vote la clase.'); }, { elegida: E.votado, soloVoto: true }) : aviso('El corazón se llena un poco con cada partida de la clase.')) }, c,
    h('span', 'lu-cora-texto', {}, h('b', '', {}, todo ? 'Un regalo cada vez que se llena' : una ? (T.length === 1 ? 'Lo siguiente es…' : 'Has votado') : '¿Qué sale ahora?'), h('i', 'lu-barrita', {}, h('i', '', { style: `width:${E.nivel * 100}%` })), h('small', '', {}, todo ? 'El planeta está entero' : una ? nombreDePaso(una) : 'Se llena jugando')), todo ? null : una ? h('span', 'lu-cora-que', {}, dibujoDePaso(una)) : h('span', 'lu-boton es-corto', {}, 'Votar'));
  const llegan = Math.max(0, 5 - E.partidas), rayos = h('span', 'lu-rayos', { 'aria-hidden': 'true' }, Array.from({ length: 5 }, (_, k) => ico('rayo', 'ico' + (k < E.partidas ? ' es-dado' : ''))));
  const demo = h('div', 'lu-muestra', { role: 'group', 'aria-label': 'Mandos de la muestra' },
    todo ? h('button', 'lu-chico es-oro', { type: 'button', onclick: empezar }, trazo('repetir'), 'Primer día') : h('button', 'lu-chico es-oro', { type: 'button', onclick: () => (E.deprisa ? aprisa() : crecer()) }, trazo(E.deprisa ? 'pausa' : E.ocupado ? 'aprisa' : 'crece'), E.deprisa ? 'Parar' : E.ocupado ? 'Saltar' : '¡Que crezca!'),
    [['aprisa', 'Todo el curso', aprisa], ['dia', 'Otro día', otroDia], !todo && ['repetir', 'Primer día', empezar], ['clase', 'Ser el profe', () => aProfe()], ['entero', 'La pizarra', () => pizarra(true)]].filter(Boolean).map(([i, t, f]) => h('button', 'lu-chico', { type: 'button', disabled: E.ocupado, onclick: f }, i === 'clase' ? ico(i) : trazo(i), t)));
  // Una sola cosa grande: la tierra propia si hoy toca decorar; si no, la casa. Las dos se ven de verdad, en pequeño.
  const m = laMia(), z = estado().zonas[m], hecho = E.toca === 'hecho' && !E.estreno && !E.parados, tierraHoy = toca || hecho;
  const grande = (dibujo, titulo, sub, texto, i, f) => h('button', 'lu-grande', { type: 'button', disabled: E.ocupado, onclick: f, 'aria-label': `${titulo} ${sub ?? ''}. ${texto}` }, dibujo, h('span', 'lu-grande-pie', {}, h('span', '', {}, h('b', '', {}, titulo), sub && h('small', '', {}, sub)), h('span', 'lu-boton es-oro', {}, trazo(i), h('span', '', {}, texto))));
  const carta = (c2, dibujo, titulo, sub, f, propio) => h('button', 'lu-carta ' + c2, { type: 'button', disabled: E.ocupado, onclick: f }, propio ?? h('span', 'lu-dentro', {}, dibujo), h('span', 'lu-carta-pie', {}, h('b', '', {}, titulo), typeof sub === 'string' ? h('small', '', {}, sub) : sub));
  const casa = E.estrenada ? ['Mi casa', 'Decórala por dentro', 'Entrar'] : ['¡Tu casa!', 'Elige cómo es por dentro', '¡Estrénala!'];
  const turno = tierraHoy || E.estreno ? null : h('p', 'lu-turno', { style: 'margin:0' }, trazo('pintar'), h('span', '', {}, h('b', '', {}, 'Hoy no te toca decorar.'), h('small', '', {}, E.toca === 'pronto' ? 'El próximo día, sí. ¡Ve pensando qué poner!' : 'Tu casa está siempre abierta.')));
  pinta(turno, tierraHoy ? grande([miniTierra(z, { noche: esNoche() }), cara(YO.cara)], toca ? '¡Hoy decoras tú!' : '¡Qué bien te ha quedado!', nombreDe(z.id), toca ? 'Decorar' : 'Volver', 'pintar', () => aComun()) : grande([fotoDeCasa(), cara(YO.cara)], casa[0], E.estreno ? 'El planeta, hoy, entre todos en la pizarra' : casa[1], casa[2], 'casa', () => aCasa()),
    h('div', 'lu-par', {}, tierraHoy ? carta('es-casa', fotoDeCasa(), 'Mi casa', E.estrenada ? null : '¡Estrénala!', () => aCasa()) : carta('es-lumi', [h('span', 'lu-cuarto es-cielo', {}), guia('lumi', 'guia es-fuera')], '¿Y Lumi?', 'Búscala', () => { aviso('Lumi se ha escondido en una tierra. Gira el planeta y tócala.'); if (!escena.P.esCerca) escena.P.vista('cerca'); }),
      carta('es-juego', null, 'Jugar', rayos, acabaPartida, h('span', 'lu-dentro lu-mando', {}, trazo('juega')))),
    cora, h('div', 'lu-atajos', {}, [[foto('s-luna'), 'La luna', () => aLuna()], [foto('d-baul'), 'Mi colección', () => abreAlbum()], [foto('d-tobogan'), 'Triatlón', () => aviso('Entre todos: una partida de Trivial, una de Crucigramas y una de cartas o ajedrez. Al acabarla llega el tobogán.', 5200)]].map(([d, t, f]) => h('button', 'lu-atajo', { type: 'button', onclick: f }, d, t))),
    h('details', 'lu-pestana', { open: E.pestana || undefined, ontoggle: (e) => { E.pestana = e.currentTarget.open; } }, h('summary', '', {}, 'Para probar la muestra', trazo('abajo')), demo));
  corazon?.parar(); corazon = corazonEn(c, { nivel: E.nivel, quieto: q.has('t') || quieto() });
}
/** Lumi: cada día en una tierra. Quien la encuentra ve un destello y ya: ni cuentas ni quién llegó antes. */
function halladoLumi() { sonido.toca('premio'); aviso('¡Has encontrado a Lumi! El próximo día se esconde en otra tierra.', 4200); }
/** La muestra pasa al día siguiente de clase: otras personas decoran, Lumi cambia de sitio y las partidas de la semana empiezan de cero. */
function otroDia() {
  const l = claseDe(E.alumnos).map((g) => g.apodo), k = E.conTurno.length || 1; E.toca = E.estreno ? 'no' : { toca: 'no', hecho: 'no', no: 'pronto', pronto: 'toca' }[E.toca]; E.estreno = false; E.dia++; elDia(); E.conTurno = Array.from({ length: Math.min(k, l.length) }, (_, i) => l[(E.dia * k + i * 3) % l.length]).filter((a, i, t) => t.indexOf(a) === i);
  E.saltados.clear(); E.tocadas.clear(); E.turnoVisto = true; E.partidas = 0; E.lumi += 4; E.dejado.clear(); E.saludos = [['hoja'], [], ['choca', 'estrella']][E.dia % 3]; E.recien = []; escena.P.ponEstado(estado()); panelPlaneta(); cabecera();
  aviso({ toca: 'Otro día de clase. ¡Hoy te toca decorar!', no: 'Otro día de clase. Lo que brilla es lo nuevo de hoy.', pronto: 'Otro día de clase. El próximo, decoras tú.' }[E.toca], 4200);
}
// ───────── jugar: así acaba una partida en los tres juegos, con su rayo volando al corazón
const JUEGOS = [['crucigrama', 'Crucigramas', 'd-caballito'], ['juegos', 'Trivial', null], ['corona', 'La Última Carta', 'd-torre-cartas'], ['corona', 'Ajedrez', null]];
export function acabaPartida() {
  const [i, n, premio] = JUEGOS[E.jugadas++ % JUEGOS.length], da = [5, 4, 3, 2, 1][E.partidas] ?? 0, gana = premio && !misCosas().includes(premio) ? premio : null, antes = E.nivel; E.partidas++; if (da) E.nivel = Math.min(.96, E.nivel + .012 * da + .02); if (gana) { E.ganadas.unshift(gana); E.sinEstrenar.add(gana); }
  const c = h('canvas', 'lu-corazon', { width: 144, height: 144, 'aria-hidden': 'true' }), rayos = h('span', 'lu-vuelan', { 'aria-hidden': 'true' }, Array.from({ length: da }, (_, k) => ico('rayo', 'ico')).map((e, k) => { e.style.setProperty('--k', k); return e; }));
  const sigue = () => { fuera(); if (E.modo === 'planeta') { panelPlaneta(); if (da) { E.ocupado = true; escena.P.darEnergia(E.nivel).then(() => { E.ocupado = false; panelPlaneta(); }); } } };
  const fuera = ventana('¡Partida terminada!', [h('div', 'lu-fin-juego', {}, ico(i), h('span', '', {}, n)), h('h2', '', {}, '¡Partida terminada!'),
    h('div', 'lu-franja', {}, rayos, h('div', '', {}, h('b', '', {}, da ? '¡Has dado energía al planeta!' : 'Ya has dado toda tu energía de esta semana'), h('small', '', {}, da ? 'El corazón de tu clase late más fuerte.' : 'Las decoraciones se siguen ganando igual.')), c),
    gana && h('div', 'lu-ganada', {}, h('span', 'lu-ganada-foto', {}, foto(gana)), h('div', '', {}, h('small', '', {}, '¡Has conseguido una decoración!'), h('b', '', {}, cosa(gana).n))),
    gana ? h('div', 'lu-dos', {}, boton('Ponerla en mi casa', 'casa', () => { fuera(); aCasa({ coge: gana }); }, 'es-oro'), boton('Seguir', 'alante', sigue)) : boton('Ver el planeta', 'entero', sigue, 'es-oro es-grande')], { clase: 'es-fiesta es-fin', cierra: sigue });
  const co = corazonEn(c, { nivel: antes, quieto: q.has('t') || quieto() }); if (da) setTimeout(() => { co.nivel(E.nivel); sonido.toca('energia'); if (gana) setTimeout(() => sonido.toca('premio'), 900); }, quieto() ? 0 : 750); setTimeout(() => co.parar(), 12000);
}
// ───────── el chat del clan, plegado en su botón: aquí solo se enseña dónde va
const MENSAJES = [['lunar', 'Greta_', '¡Qué chulo está el planeta!'], ['pingu', 'AdamPi', '¿Alguien para una partida de cartas?'], ['rayo', 'Leo_10', '¡Voy!']], FRASES = ['¡Hola, clan!', '¡Yo me apunto!', '¡Enhorabuena!', '¡Somos un equipazo!'];
export function chat() {
  const lista = h('div', 'lu-chat', {}); const pon = () => lista.replaceChildren(...MENSAJES.map(([ca, a, t]) => h('div', 'lu-msj' + (a === YO.apodo ? ' es-mio' : ''), {}, cara(ca), h('div', '', {}, h('b', '', {}, a === YO.apodo ? 'Tú' : a), h('span', '', {}, t))))); pon(); raiz.classList.add('chat-visto');
  ventana('El chat del clan', [h('h2', '', {}, 'El chat del clan'), lista, h('div', 'lu-frases', {}, FRASES.map((f) => h('button', 'lu-chico', { type: 'button', onclick: () => { MENSAJES.push([YO.cara, YO.apodo, f]); while (MENSAJES.length > 5) MENSAJES.shift(); pon(); sonido.toca('tocar'); } }, f))), h('p', 'lu-letra', {}, 'El chat se está haciendo aparte. Aquí se ve dónde se abre: el planeta ocupa siempre toda la pantalla.')], { cierra: () => {}, clase: 'es-chat' });
}
export async function cambiaHora() { const noche = !esNoche(), l = noche ? [17, 18.8, 19.5, 20.2, 21, 22] : [6.7, 7.4, 8.2, 9.2, null]; E.hora = l.at(-1); cabecera(); for (const x of quieto() ? l.slice(-1) : l) { escena.M.hora(x); await espera(120); } escena.P.hora(E.hora); escena.L?.hora(E.hora); if (escena.mundo === 'luna') escena.fotografia(); }

// ───────── crecer: cuando el corazón se llena, sale lo que la clase ha votado
/** Qué puede venir ahora. Lo del cielo llega por sorpresa, cuando toca; lo demás se vota entre tres, siempre de tierras distintas. */
export function tarjetas(soloVotables = false) {
  const n = E.hechos.length, faltan = PASOS.filter((p) => !E.hechos.includes(p.id)), T = tierras(), plan = PASOS[n]; if (!faltan.length) return []; if (n < 2) return [plan];
  if (!soloVotables && plan?.tipo === 'cielo' && faltan.includes(plan)) return [plan]; const vale = (p) => (p.tipo === 'tierra' ? true : p.tipo === 'edificio' && T.find((z) => z.id === p.zona)?.etapa === p.etapa - 1 && (p.etapa < 3 || T.length >= 5)), l = faltan.filter(vale), out = [], coge = (f) => { const p = l.find((x) => f(x) && !out.some((o) => o.zona === x.zona)); if (p) out.push(p); };
  coge((p) => p.tipo === 'tierra'); coge((p) => p.tipo === 'edificio'); coge((p) => p.tipo === 'edificio' && p.etapa === 3); while (out.length < 3 && l.some((x) => !out.some((o) => o.zona === x.zona))) coge(() => true); return out.length ? out.slice(0, 3) : [faltan[0]];
}
let empezo = -1e9; const recien = () => performance.now() - empezo < 900;      // el segundo toque de un doble toque no se salta la fiesta
export async function crecer() { if (E.ocupado) { if (!recien()) escena.P.saltar(); return; } const t = tarjetas(), ya = t.find((p) => p.id === E.votado); if (!t.length) return; if (t.length === 1 || ya) { crece(ya ?? t[0]); return; } votar(t, (p) => crece(p)); }
export async function crece(p, { callado = false } = {}) {
  const P = escena.P; empezo = performance.now(); E.ocupado = true; regalos.hidden = true; panelPlaneta(); if (p.tipo === 'tierra') P.prueba.escena.est.siguiente = p.zona; const faltan = !['tierra', 'edificio'].includes(p.tipo) ? ['s/' + p.id] : [`ed/${p.zona}-${p.tipo === 'tierra' ? 1 : tierras().find((z) => z.id === p.zona).etapa + 1}`, ...(p.tipo === 'tierra' ? ['t/' + p.zona] : [])]; faltan.forEach((c) => ficha(c, 9)); await P.darEnergia(1);
  for (const t = performance.now(); performance.now() - t < 3500 && !faltan.every(llegado);) await espera(60);   // con la red del colegio floja, la fiesta espera un poco a su dibujo
  if (p.tipo === 'tierra') await P.abrirZona({ id: p.zona, etapa: 1, cosas: [], siguiente: proximaTierra([...E.hechos, p.id]) }); else if (p.tipo === 'edificio') await P.mejorar(tierras().findIndex((z) => z.id === p.zona)); else { await P.vista('entero'); P.nuevoEnCielo(p.id); await espera(quieto() ? 0 : 1900); }
  E.hechos.push(p.id); E.nivel = .12; E.votado = null; P.ponEstado(estado()); E.ocupado = false; panelPlaneta(); cabecera(); if (!callado) regalo(p);
}
function dibujoDe(que, id) { return que === 'magia' ? muestraDeMagia(id) : que === 'bote' ? bote(BOTES.find((b) => b.id === id).c) : foto(id); }
const nombreRegalo = (que, id) => (que === 'magia' ? MAGIAS.find((m) => m.id === id).n : que === 'bote' ? BOTES.find((b) => b.id === id).n : cosa(id).n);
/** Se queda hasta que se toque el planeta o se vaya a otra cosa: nadie tiene que darse prisa en leerlo. */
export function regalo(p) {
  const mueble = MUEBLES.find((m) => m.paso === p.id);   const una = (t, d, n, ir) => h(ir ? 'button' : 'div', 'lu-premio', ir ? { type: 'button', 'aria-label': `${n}. Ir a ponerlo`, onclick: ir } : {}, d, h('div', '', {}, h('small', '', {}, t), h('b', '', {}, n)), ir && trazo('alante')), aMiCasa = () => { regalos.hidden = true; aCasita({ pestana: { casa: 'casa', mascota: 'mascota', magia: 'vida' }[p.que] }); };
  regalos.replaceChildren(h('h2', '', {}, p.fiesta), h('div', 'lu-premios' + (p.cada === p.clase ? ' es-uno' : ''), {}, [...(p.cada === p.clase ? [una('Uno para ti y otro para el planeta', dibujoDe(p.que, p.cada), nombreRegalo(p.que, p.cada), aMiCasa)] : [una('Para ti', dibujoDe(p.que, p.cada), nombreRegalo(p.que, p.cada), aMiCasa), una('Para el planeta', foto(p.clase), cosa(p.clase).n)]), mueble && una('Para tu casa por dentro', foto(mueble.id), mueble.n, () => { regalos.hidden = true; aCasa({ coge: mueble.id }); })].filter(Boolean)), h('button', 'lu-cierra', { type: 'button', 'aria-label': 'Cerrar', onclick: () => { regalos.hidden = true; } }, trazo('equis')));
  regalos.hidden = false;
}
async function aprisa() {
  if (E.deprisa) { E.deprisa = false; return; } const P = escena.P; E.deprisa = E.ocupado = true; regalos.hidden = true; panelPlaneta(); await P.vista('entero');
  if (E.hechos.length) { empezar(); await espera(900); }      // siempre desde el primer día
  const letra = h('div', 'lu-mes', { 'aria-hidden': 'true' }); lienzo.append(letra); let mes = '';
  while (E.deprisa && E.hechos.length < PASOS.length && E.modo === 'planeta') {
    const p = PASOS.find((x) => !E.hechos.includes(x.id) && (x.tipo !== 'edificio' || tierras().find((z) => z.id === x.zona)?.etapa === x.etapa - 1)); if (p.tipo === 'edificio') P.deprisa({ mejora: tierras().findIndex((z) => z.id === p.zona) });
    E.estreno = false; E.hechos.push(p.id); const m = MES.findLast(([k]) => E.hechos.length >= k)[1]; if (m !== mes) { mes = m; letra.textContent = m[0].toUpperCase() + m.slice(1); letra.style.animation = 'none'; void letra.offsetWidth; letra.style.animation = ''; } cabecera();
    if (p.tipo === 'tierra') { P.deprisa({ id: p.zona, etapa: 1, cosas: [], siguiente: proximaTierra() }, 430); await espera(520); } else if (p.tipo === 'cielo') { P.nuevoEnCielo(p.id); await espera(620); } else await espera(270);
  }
  letra.remove(); const fin = E.hechos.length >= PASOS.length; E.deprisa = E.ocupado = false; E.nivel = .5; await espera(500); P.ponEstado(estado()); panelPlaneta(); cabecera(); if (fin) aviso('El planeta entero: quince tierras, y siempre queda algo que decorar.', 5200);
}
export function empezar() { E.estreno = true; E.toca = 'no'; E.mias.clear(); E.recien = []; E.partidas = 0; E.votado = null; E.saludos = ['estrella']; E.turnoVisto = false; E.hechos = []; E.cosas = {}; E.visita = {}; E.nivel = .35; escena.P.ponEstado(estado()); escena.P.vista('entero', 0); panelPlaneta(); cabecera(); }

// ───────── ventanas
export function ventana(titulo, dentro, { cierra, clase = '' } = {}) {
  const antes = document.activeElement, v = h('div', 'lu-ventana ' + clase, { role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo, tabindex: '-1' }, dentro, cierra && h('button', 'lu-cierra', { type: 'button', 'aria-label': 'Cerrar', onclick: () => { fuera(); cierra(); } }, trazo('equis')));
  const fuera = () => { capa.hidden = true; capa.replaceChildren(); document.removeEventListener('keydown', tecla); (antes?.isConnected ? antes : panel).focus?.({ preventScroll: true }); }, tecla = (e) => {
    if (e.key === 'Escape' && cierra) { fuera(); cierra(); } if (e.key !== 'Tab') return; const l = [...v.querySelectorAll('button:not(:disabled)')], i = l.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === l.length - 1) { e.preventDefault(); l.at(e.shiftKey ? -1 : 0)?.focus(); }
  };
  capa.replaceChildren(v); capa.hidden = false; capa.classList.add('es-nueva'); setTimeout(() => capa.classList.remove('es-nueva'), 360);      // un doble toque no elige sin querer
  document.addEventListener('keydown', tecla); v.focus({ preventScroll: true }); return fuera;
}
/** Papelitos de fiesta: caen por los lados, sin pasar por encima de lo que se lee. */
const papel = (n = 26, a = innerWidth < 600 ? 6 : 8) => h('div', 'lu-papel', { 'aria-hidden': 'true' }, Array.from({ length: n }, (_, k) => h('i', '', { style: `--x:${k % 2 ? 97 - (k * 37) % a : (k * 37) % a}%;--c:${['#FF6B81', '#FFC93C', '#56C1F0', '#8BD450', '#B28DFF'][k % 5]};--r:${(k * 73) % 360}deg;--d:-${(((k * 29) % 100) / 100) * 3.6}s` })));
/** Las tres tarjetas. En la muestra sale lo que se toca; en el juego se cuentan los votos de toda la clase. */
export function votar(t, elige, { elegida = null, juntos = false, soloVoto = false } = {}) {
  let sale = elegida; const lista = h('div', 'lu-votos'), pie = h('div', 'lu-ventana-pie'); const nom = (p) => (p.tipo === 'tierra' ? nombreDe(p.zona) : p.nombre), dib = (p) => foto(p.tipo === 'cielo' ? 's-' + p.id : `ed/${p.zona}-${p.etapa}`);
  const pon = () => {
    lista.replaceChildren(...t.map((p) => h('button', 'lu-voto z-' + p.zona, { type: 'button', 'aria-pressed': String(sale === p.id), 'aria-label': `${p.tipo === 'tierra' ? 'Tierra nueva' : 'Hacer crecer'}: ${nom(p)}`, onclick: () => { sale = p.id; pon(); lista.querySelector('[aria-pressed=true]').focus(); } }, h('span', 'lu-voto-dibujo', {}, dib(p)), h('small', '', {}, p.tipo === 'tierra' ? 'Tierra nueva' : 'Que crezca'), h('b', '', {}, nom(p)), sale === p.id && ico('check', 'lu-voto-si'))));
    pie.replaceChildren(sale ? boton(soloVoto ? 'Votar' : '¡Que salga!', soloVoto ? 'vale' : 'crece', () => { E.votado = sale; fuera(); elige(t.find((p) => p.id === sale)); }, 'es-oro es-grande') : h('p', '', {}, juntos ? 'Decididlo entre todos y tocad una.' : 'Toca la que más te guste. Nadie ve lo que votas.'));
  }; pon();
  const fuera = ventana('¿Qué hacemos ahora?', [h('div', 'lu-titulo', {}, h('button', 'lu-voz', { type: 'button', 'aria-label': 'Escuchar', onclick: () => leeEnAlto('¿Qué hacemos ahora? ' + t.map(nom).join(', o ') + '.') }, trazo('voz')), h('h2', '', {}, '¿Qué hacemos ahora?')), lista, pie, h('p', 'lu-letra', {}, juntos ? 'Las otras saldrán más adelante. Al final, todo llega.' : 'Votar decide qué va antes. Al final, todo llega.')], { cierra: () => {}, clase: 'es-votar' }); return fuera;
}
function hoyDecoran() { const v = vecinos(); ventana('Hoy decoran', [h('h2', '', {}, 'Hoy decoran'), h('div', 'lu-caras', {}, [puedeDecorar() && YO, ...E.conTurno.map((a) => v.find((x) => x?.apodo === a))].filter(Boolean).map((g) => h('span', 'lu-cara-n', {}, cara(g.cara), h('b', '', {}, g.apodo === YO.apodo ? 'Tú' : g.apodo)))), h('p', '', {}, 'El próximo día, otros. Todos decoran.')], { cierra: () => {} }); }

// ───────── ir y venir
export async function aPlaneta(deGolpe = false) { suelta(); modo('planeta'); panelPlaneta(); const v = escena.mundo === 'luna'; if (v) { E.ocupado = true; escena.P.ponEstado(estado()); await escena.alPlaneta(deGolpe); E.ocupado = false; } panelPlaneta(); }
export async function aLuna(zona = 0, deGolpe = false) {
  suelta(); modo('luna'); escena.acerca(false, deGolpe); if (escena.mundo !== 'luna') { E.ocupado = true; panelLuna(zona); await escena.aLaLuna(lunaEntera(), vecinos(), zona, deGolpe); E.ocupado = false; } if (E.modo === 'luna') { panelLuna(); cabecera(); }
}
async function viaja(i) { const L = escena.L, n = vecinos().length, d = Math.abs(i - L.zona), c = Math.min(d, n - d); if (L.esCerca && c > 2) await L.vista('entero'); if (L.esCerca) L.ir(i); else await L.vista('cerca', i); }

// ───────── la luna: de paseo por las casitas
const textoBuzon = () => !E.saludos.length ? 'Hoy no hay nada. ¿Vas de visita?' : E.estreno ? 'Lumi te ha dejado una estrella.' : 'Te han dejado ' + E.saludos.map((s) => (s === 'choca' ? 'un «choca esos cinco»' : SALUDOS.find((x) => x.id === s).nombre.toLowerCase())).join(' y ') + '.'; let pegadas = null;
export function panelLuna(donde) {
  if (E.modo !== 'luna') return; const L = escena.L, i = donde ?? L?.zona ?? 0, cerca = L ? L.esCerca : true, G = vecinos(), g = G[i]; E.paseados.add(i); pegadas?.(); pegadas = null;
  const caras = filaDeCaras(G, i, cerca);
  const otra = () => { const l = G.map((v, k) => (v && !v.yo && !E.paseados.has(k) ? k : -1)).filter((k) => k > 0), k = l.length ? l[(l.length * 7 + 5) % l.length] : 1; if (!E.ocupado) viaja(k); };
  const grande = (dibujo, ca, titulo, sub, texto, f) => h('button', 'lu-grande es-visita', { type: 'button', disabled: E.ocupado, onclick: f, 'aria-label': `${titulo}. ${texto}` }, dibujo, ca, h('span', 'lu-grande-pie', {}, h('span', '', {}, h('b', '', {}, titulo), sub && h('small', '', {}, sub)), h('span', 'lu-boton es-oro', {}, trazo('casa'), h('span', '', {}, texto))));
  if (!cerca || !g) pinta(grande([fotoDeCasa()], cara(YO.cara), cerca ? 'Aquí no vive nadie' : 'La luna', cerca ? 'Solo hay luna' : 'Aquí vivís toda la clase', 'Mi casa', () => viaja(0)), boton('Ir de visita', 'pata', otra, 'es-ancho'), caras);
  else if (g.yo) {
    pinta(grande([fotoDeCasa()], cara(YO.cara), 'Tu casa', E.estrenada ? textoBuzon() : 'Elige casa, mascota y cama', E.estrenada ? 'Entrar' : '¡Estrénala!', () => aCasa()), h('div', 'lu-dos', {}, boton('Mi jardín', 'pintar', () => aCasita()), boton('Ir de visita', 'pata', otra)), caras);
    if (L && !E.ocupado && E.saludos.length) { pegadas = marca('luna', 0, h('div', 'lu-en-buzon', {}, E.saludos.map((s) => pegatina(s))), { sitio: 'buzon' }); }
  } else {
    const ya = E.dejado.get(i), abierta = abiertaDe(g); pinta(grande([abierta ? fotoDeCasa(g) : h('span', 'lu-cuarto es-cielo', {}, foto(g.casa, 'foto es-fuera'))], cara(g.cara), g.apodo, g.guia ? DICHOS[g.apodo] : abierta ? '¡Pasa a verla!' : 'Está de obras. ¡Vuelve otro día!', abierta ? 'Entrar' : 'Llamar', () => aDentro(i)), detalles(i), h('div', 'lu-dos', {}, boton('Otra casa', 'pata', otra), boton('Mi casa', 'casa', () => viaja(0))), caras);
    if (ya && L) pegadas = marca('luna', i, h('div', 'lu-en-buzon', {}, pegatina(ya)), { sitio: 'buzon' });
  }
}
/** Los seis detalles: se elige uno y vuela hasta su casa. Uno por casa y día; sin nombre y sin número. */
const detalles = (i) => { const ya = E.dejado.get(i); return h('div', 'lu-detalles', {}, h('p', '', {}, ya ? '¡Hecho! El próximo día, otro.' : '¿Le dejas un detalle?'), h('div', 'lu-saludos' + (ya ? ' ya' : ''), { role: 'group', 'aria-label': 'Dejar un detalle' }, SALUDOS.map((s) => h('button', 'lu-saludo' + (ya === s.id ? ' es-mio' : ''), { type: 'button', disabled: !!ya, 'aria-label': s.nombre, onclick: (e) => deja(i, s.id, e.currentTarget) }, pegatina(s.id))))); };
/** Todas las caras de la clase: tocar una es ir a su casa. La de ahora se ve siempre. */
function filaDeCaras(G = vecinos(), i = escena.L?.zona ?? 0, cerca = escena.L?.esCerca ?? true, profe = false) {
  const caras = h('div', 'lu-fila-caras', { role: 'group', 'aria-label': 'Ir a una casa' }, G.map((v, k) => v && h('button', 'lu-cara-b' + (v.yo && !profe ? ' es-mia' : ''), { type: 'button', 'aria-current': String(cerca && k === i), 'aria-label': v.yo && !profe ? 'Tu casa' : 'La casa de ' + v.apodo, onclick: () => { if (E.ocupado) return; if (E.modo === 'casa') { aDentro(k); return; } viaja(k); } }, cara(v.cara), h('span', '', {}, v.yo && !profe ? 'Tú' : v.apodo))));
  requestAnimationFrame(() => { const yo = caras.querySelector('[aria-current=true]'); if (yo && caras.scrollHeight > caras.clientHeight + 8) caras.scrollTop = yo.offsetTop - caras.offsetTop - 60; }); return caras;
}
async function deja(i, s, b) {
  const L = escena.L, r = b.getBoundingClientRect(), a = escena.donde(i, 'buzon'), v = pegatina(s, 'lu-vuela'); E.dejado.set(i, s); document.body.append(v); v.style.left = r.left + r.width / 2 + 'px'; v.style.top = r.top + r.height / 2 + 'px';
  if (!quieto() && v.animate) await v.animate([{ transform: 'translate(-50%,-50%) scale(1)' }, { transform: `translate(-50%,-50%) translate(${(a.x - r.left - r.width / 2) * .5}px,${a.y - r.top - 120}px) scale(1.7) rotate(-18deg)`, offset: .55 }, { transform: `translate(-50%,-50%) translate(${a.x - r.left - r.width / 2}px,${a.y - r.top - r.height / 2}px) scale(.6) rotate(8deg)` }], { duration: 900, easing: 'cubic-bezier(.3,.6,.4,1)' }).finished.catch(() => {});
  v.remove(); sonido.toca('buzon'); L.saltito(i, 'bz'); L.saltito(i, 'm'); panelLuna();
}

// ───────── mi casita
const LLEVA = new Map(CERCA), nueva = (c) => ({ ...c, nueva: E.sinEstrenar.has(c.id) || PASO.get(E.hechos.at(-1))?.cada === c.id }), falta = (c) => ({ ...c, falta: true, barra: LLEVA.get(c.id), texto: c.de }), lista = (l, ids) => { const s = new Set(ids); return [...ids.map((id) => l.find((c) => c.id === id)).filter(Boolean).map(nueva), ...l.filter((c) => !s.has(c.id)).map(falta)]; };
const deCosas = (ids, para) => { const s = new Set(ids), l = COSAS.filter((c) => c.s !== (para === 'propia' ? 'comun' : 'propia')); return [...ids.map((id) => cosa(id)).filter((c) => c && l.includes(c)).map(nueva), ...l.filter((c) => !s.has(c.id)).map(falta)]; };
const GRUPO = { cosas: () => ({ id: 'cosas', texto: 'Cosas', icono: 'flor', cosas: () => deCosas(misCosas(), 'propia') }), casa: () => ({ id: 'casa', texto: 'Casa', icono: 'casa', campo: 'casa', frase: '¿En cuál quieres vivir?', cosas: () => lista(CASAS, misCasas()) }), mascota: () => ({ id: 'mascota', texto: 'Mascota', icono: 'pata', campo: 'mascota', frase: '¿Quién vive contigo?', cosas: () => lista(MASCOTAS, misMascotas()) }), vida: () => ({ id: 'vida', texto: 'Magia', icono: 'varita', campo: 'vida', frase: '¿Qué flota en tu jardín?', cosas: () => lista(MAGIAS, misMagias()) }) };
const guardaMia = (o) => Object.assign(E.yo, structuredClone(o)), leeMia = () => ({ cosas: E.yo.cosas, casa: E.yo.casa, mascota: E.yo.mascota, vida: E.yo.vida, buzon: E.yo.buzon }), alFalta = (id) => abreAlbum(id);
/** Coger algo nada más llegar: lo que se trae del álbum o del regalo sale ya en la mano. */
const traer = (id) => { if (!id || !deco) return; requestAnimationFrame(() => { const b = panel.querySelector(`.de-cosa[data-id="${CSS.escape(id)}"]`); b?.scrollIntoView({ block: 'center' }); b?.click(); }); };
export async function aCasita({ deGolpe = false, pestana, sel, coge } = {}) {
  if (!E.estrenada) { aCasa({ deGolpe }); return; } if (E.modo === 'casa') await casa?.sale?.(); suelta(); if (escena.mundo !== 'luna' || escena.L.zona !== 0 || !escena.L.esCerca) { if (escena.mundo !== 'luna') await aLuna(0, deGolpe); else await viaja(0); } modo('casita');
  const d = decorador({ escena, mundo: 'luna', zona: 0, leer: leeMia, guardar: guardaMia, botes, alPoner: (id) => E.sinEstrenar.delete(id), grupos: [GRUPO.cosas(), GRUPO.casa(), GRUPO.mascota(), GRUPO.vida()], primera: pestana, aviso, leerEnAlto: leeEnAlto, alFalta, alAcabar: () => { papelitos(); sonido.toca('premio'); aLuna(); } });
  ponDeco(d); pinta(d.el); if (sel !== undefined) d.marca(sel); traer(coge); return d;
}
/** Papelitos por la escena un momento, sin tapar nada ni parar a nadie. */
function papelitos() { if (quieto()) return; const p = papel(22, 30); p.classList.add('es-breve'); lienzo.append(p); setTimeout(() => p.remove(), 3400); }
export function yaTienes() {
  suelta(); modo('casita'); for (const c of GANADAS) E.sinEstrenar.add(c); const n = GANADAS.length, muchas = n >= 8;
  const fuera = ventana(muchas ? `¡Ya tienes ${n} cosas!` : '¡Tu jardín te espera!', [papel(), h('h2', '', {}, muchas ? ['Por lo que ya has jugado, ', h('br'), `¡tienes ${n} cosas!`] : '¡Tu jardín te espera!'), h('p', '', {}, muchas ? 'Son tuyas para siempre. ¿Dónde las pones primero?' : 'Cada partida puede traerte algo más.'), h('div', 'lu-lluvia', {}, GANADAS.map((c, k) => h('span', '', { style: `--k:${k}` }, foto(c)))), h('div', 'lu-dos', {}, boton('En mi casa', 'casa', () => { fuera(); aCasa({ decora: true }); }, 'es-oro'), boton('En el jardín', 'pintar', () => { fuera(); aCasita(); }))], { clase: 'es-fiesta' }); sonido.toca('premio');
}

// ───────── hoy decoras tú
/** La tierra con menos cosas: ahí hace falta alguien. Todo el día la misma. */
let miaDe = '', miaEs = 0; const laMia = () => { const k = `${E.dia}|${E.alumnos}`; if (miaDe !== k || !tierras()[miaEs]) { miaDe = k; miaEs = buscaMia(); } return miaEs; };
const buscaMia = () => { const z = estado().zonas, otras = new Set(deHoy(z).map(([i]) => i)); let m = z.findIndex((_, i) => !otras.has(i)); if (m < 0) m = 0; z.forEach((x, i) => { if (!otras.has(i) && x.cosas.length <= z[m].cosas.length) m = i; }); return m; };
/** En la bandeja de las tierras, primero lo que aún no está en ninguna. */
const noPuestas = (ids) => { const hay = new Set(estado().zonas.flatMap((z) => z.cosas).map((c) => c.id)); return [...ids.filter((x) => !hay.has(x)), ...ids.filter((x) => hay.has(x))]; };
/** El planeta de cerca: la bandeja, siempre. Encendida en la tierra propia; con candado en las demás, y nadie vuelve a la fuerza.
 *  aqui: ya se está de cerca, y se queda donde está. Sin él, vuela a la tierra propia (o a `zona`). */
export async function aComun({ aqui = false, zona, pestana, sel, coge } = {}) {
  if (E.ocupado && !aqui) return; suelta(); const turno = ['toca', 'hecho'].includes(E.toca) && !E.estreno && !E.parados, i = laMia(), id = tierras()[i].id; E.turnoVisto = true; modo('comun'); if (!aqui) await escena.lleva(zona ?? i); if (E.modo !== 'comun') return;
  const leer = () => { const z = estado().zonas[i]; return { cosas: z?.cosas ?? [], mascota: z?.mascota ?? null }; }, recientes = new Set(deHoy().filter(([z]) => z === i).map(([, n]) => n));
  let hechas = E.toca === 'hecho' ? 0 : -1, d = null; const mas = () => hechas >= 0 && d && d.nuevas.length > hechas;
  d = decorador({ escena, mundo: 'planeta', zona: turno ? i : null, leer, guardar: (o) => { if (!turno) return; E.cosas[id] = o.cosas; E.visita[id] = o.mascota; }, botes, dueno: (n) => (E.mias.has(`${id}|${n}`) ? 'yo' : recientes.has(n) ? 'reciente' : 'antes'), aviso, leerEnAlto: leeEnAlto, alFalta, primera: pestana, alPoner: (_, n) => E.mias.add(`${id}|${n}`), alMirar: () => tono(),
    permiso: (z) => { const que = permisoDe(z); return que === 'hecha' && !mas() ? { que, titulo: '¡Te ha quedado genial!', frase: 'Ya lo ve toda la clase.', dibujo: () => cara(YO.cara), boton: { texto: 'Ver el planeta', icono: 'entero', alPulsar: () => escena.P.vista('entero') } } : que === 'espera' ? { que, titulo: E.estreno ? 'Hoy, todos juntos.' : 'Hoy no te toca decorar.', frase: E.estreno ? 'El planeta se decora en la pizarra.' : E.toca === 'pronto' ? 'El próximo día, sí.' : 'Tu casa está siempre abierta.', dibujo: () => foto(E.yo.casa), boton: { texto: 'Ir a mi casa', icono: 'casa', alPulsar: () => aCasa() } } : que; },
    grupos: [{ id: 'clase', texto: 'De la clase', icono: () => ico('clase'), cosas: () => deCosas(ordenDe('clase', deLaClase), 'comun').filter((c) => !c.falta) }, { id: 'mias', texto: 'Las mías', icono: () => ico('mochila'), cosas: () => deCosas(ordenDe('mias', misCosas), 'comun') }, { id: 'visita', texto: 'Mascota', icono: 'pata', campo: 'mascota', frase: 'Deja a tu mascota de visita.', cosas: () => lista(MASCOTAS, misMascotas()).filter((c) => !c.falta) }],
    alAcabar: () => { E.toca = 'hecho'; hechas = d.nuevas.length; for (const n of d.nuevas) escena.P.saltito(i, n); escena.P.saltito(i, 'ed'); papelitos(); sonido.toca('premio'); misLuces(); d.pinta(); } });
  ponDeco(d); pinta(d.el); d.pinta(); if (!turno) escena.P.decorar(false); if (sel !== undefined) d.marca(sel); traer(coge); return d;
}
/** El orden de la bandeja se queda quieto mientras se decora: si no, las cosas saltarían de sitio al ponerlas. */
const orden = {}; const ordenDe = (que, f) => { const k = `${E.dia}|${E.hechos.length}|${E.ganadas.length}`; if (orden[que]?.k !== k) orden[que] = { k, l: noPuestas(f()) }; return orden[que].l; };

// ───────── la casa por dentro (la hace casa/casa.js). Si aún no está, se queda en el jardín
let casa = null, casaClase = null, llega = null, enCasa = -1; const cargaCasa = () => llega ??= Promise.all([import('../casa/casa.js').then((m) => { casa = m.crearCasa({ escena, sonido, aviso, leerEnAlto: leeEnAlto, hora: () => E.hora ?? 12, tiempo: () => E.tiempo }); casa.el.hidden = true; lienzo.append(casa.el); }).catch((e) => console.warn('casa', e)), import('../casa/clase.js').then((m) => { casaClase = m; }).catch((e) => console.warn('casa/clase', e))]);
/** Lo de dentro de cada casa: { obras, habitaciones }. La propia se guarda aquí; las de los demás, en el juego, las dice el servidor. */
const datosDe = (g) => { const n = habitaciones(); if (g.apodo === YO.apodo) { if (!E.yo.dentro && E.estrenada && casaClase) E.yo.dentro = casaClase.laMia?.(n) ?? null; return E.yo.dentro; } return E.casas[g.apodo]?.dentro ?? casaClase?.casaDentro?.(g, g.k ?? 0, n) ?? null; };
const abiertaDe = (g) => E.visitas && !casaClase?.OBRAS?.has(g.apodo) && !E.casas[g.apodo]?.dentro?.obras && !E.casas[g.apodo]?.dentro?.cerrada;
/** Al estrenar la casa, el jardín sale ya puesto: farol, valla, tulipanes y una pieza vistosa. */
function estrenada() {
  E.estrenada = true; E.recienEstrenada = true; E.yo.cosas = [...DE_ESTRENO(), { n: 9, id: ALA_VISTA[Math.max(0, CASAS.findIndex((c) => c.id === E.yo.casa)) % 3], x: 116, f: 46, t: 1, v: 0, c: null }]; if (escena.L) { escena.L.ponCosas(0, E.yo.cosas); escena.L.ponZona(0, { casa: E.yo.casa, mascota: E.yo.mascota }); }
}
/** Entrar en la casa i de la luna: la 0 es la propia. La primera vez, la casa pregunta casa, mascota, cama y habitación. */
export async function aDentro(i, { deProfe = false, coge, decora = false, deGolpe = false } = {}) {
  if (E.ocupado) return; await cargaCasa(); if (!casa) { aCasita({ coge }); return; } const G = vecinos(), g = G[i]; if (!g) return; if (!g.yo && !deProfe && !E.visitas) { sonido.toca('no'); aviso('Hoy no hay visitas a las casas.'); return; }
  if (enCasa >= 0 && escena.mundo === 'luna') escena.L.prueba.vista(1, i); else if (escena.mundo !== 'luna') await aLuna(i, deGolpe || !!coge); else if (escena.L.zona !== i || !escena.L.esCerca) await viaja(i); suelta(); modo('casa'); E.ocupado = true; enCasa = i; E.paseados.add(i);
  const clase = G.map((v, k) => ({ v, k })).filter(({ v }) => v && !v.guia), otra = (apodo) => { if (apodo) { aDentro(G.findIndex((v) => v?.apodo === apodo), { deProfe }); return; } const l = clase.filter(({ v, k }) => !v.yo && k !== i && !casaClase?.OBRAS?.has(v.apodo)).map(({ k }) => k), sin = l.filter((k) => !E.paseados.has(k)); if (!sin.length) E.paseados = new Set([0]); const m = sin.length ? sin : l; if (m.length) aDentro(m[(i * 7 + 5) % m.length]); };
  pinta(casa.panel); if (casa.el.parentElement !== lienzo) lienzo.append(casa.el); const entrando = casa.entra({ apodo: g.apodo, cara: g.cara, casa: g.casa, mascota: g.mascota, vida: g.vida }, {
    mia: !!g.yo, profe: deProfe, habitaciones: habitaciones(), copas: casaClase?.COPAS?.[g.apodo] ?? [], deEstaClase: true, desde: escena.donde(i, 'casa'), yo: { apodo: YO.apodo, cara: YO.cara }, clase: clase.filter(({ v }) => !v.yo).map(({ v }) => ({ apodo: v.apodo, cara: v.cara })),
    leer: () => structuredClone(datosDe(g)), guardar: (o, l) => { const T = E.tocadas.get(g.apodo) ?? E.tocadas.set(g.apodo, new Set()).get(g.apodo); for (const c of l ?? []) if (c.piso !== undefined) T.add(c.piso); if (g.yo) { const primera = !E.estrenada; E.yo.dentro = structuredClone(o); if (primera) estrenada(); } else if (deProfe) (E.casas[g.apodo] ??= {}).dentro = structuredClone(o); }, detalles: g.yo && E.estrenada ? E.saludos : [], dejado: E.dejado.get(i) ?? null, alDetalle: (s) => { E.dejado.set(i, s); sonido.toca('buzon'); }, alOtra: otra, alMia: () => aDentro(0), alSalir: () => deCasa(i, deProfe), alCerrar: (si) => { const o = structuredClone(datosDe(g)); o.cerrada = si ? 1 : 0; if (g.yo) E.yo.dentro = o; else (E.casas[g.apodo] ??= {}).dentro = o; },
    ...g.yo && { tengo: new Set([...casaClase?.loMio?.(E.hechos) ?? [], ...misMuebles()].filter((x) => x[0] !== 'i' || misMuebles().includes(x))), lleva: (id) => LLEVA.get(id) ?? 0, alJugar: (id) => abreAlbum(id, 'dentro'), casas: E.estrenada ? misCasas() : CASAS.slice(0, 5).map((c) => c.id), mascotas: E.estrenada ? misMascotas() : MASCOTAS.slice(0, 3).map((c) => c.id), magias: misMagias(), pasos: E.estrenada ? [] : ['casa', 'mascota', 'cama', 'habitacion'], alPersona: (o) => { Object.assign(E.yo, o); escena.L?.ponZona(0, o); } },
  });
  E.ocupado = false; cabecera(); if (await entrando === false || enCasa !== i) return casa; if (decora && !coge && g.yo && E.estrenada) casa.decora(true); if (coge && g.yo && E.estrenada) { casa.decora(true); setTimeout(() => { const b = casa.panel.querySelector(`.de-cosa[data-id="${CSS.escape(coge)}"]`); b?.scrollIntoView({ block: 'center' }); b?.click(); }, 260); } return casa;
}
/** Al salir por la puerta: al jardín de esa casa, o a lo del profe. */
function deCasa(i, deProfe) { if (enCasa < 0) return; enCasa = -1; E.ocupado = false; if (deProfe) { aProfe({ casitas: true, zona: i }); return; } modo('luna'); panelLuna(i); if (E.recienEstrenada) { E.recienEstrenada = false; yaTienes(); } }
export const aCasa = (o) => aDentro(0, o);

// ───────── lo demás
/** Los muebles que tiene: los del primer día, los que ha traído el planeta y lo ganado. */
export const misMuebles = () => MUEBLES.filter((c) => c.f === 'inicio' || c.paso && E.hechos.includes(c.paso) || MUEBLES_GANADOS.includes(c.id) || E.ganadas.includes(c.id)).map((c) => c.id);
const MUEBLES_GANADOS = ids('i-', 'telescopio acuario guitarra radio tarta balda-libros libros puf farolillos');
export const abreAlbum = (id, sala) => album({ ventana, mias: [...misCosas(), 'd-buzon', ...misCasas(), ...misMascotas(), ...misMuebles()], CERCA: CERCA.filter(([x]) => !misCosas().includes(x) && !misMuebles().includes(x)), aviso, id, sala, leeEnAlto, alSonar: (si) => sonido.toca(si ? 'poner' : 'tocar'),
  alLlevar: (x, s, c) => (c.casita ? aCasita({ pestana: c.casita }) : s === 'dentro' ? aCasa({ coge: x }) : puedeDecorar() ? aComun({ coge: x }) : aCasita({ coge: x })) });
const profe = crearProfe({ E, escena, raiz, pinta, modo, boton, marca, aviso, ventana, votar, tarjetas, crece, estado, tierras, vecinos, lunaEntera, datosDe, ponDentro: (g, o) => { if (g.apodo === YO.apodo) E.yo.dentro = o; else (E.casas[g.apodo] ??= {}).dentro = o; }, fotoDeCasa, aDentro, cargaCasa, habitaciones, GRUPO, leeCasa: () => casa, caras: () => filaDeCaras(undefined, undefined, undefined, true), aPlaneta, suelta, ponDeco, deLaClase, noPuestas, deCosas, deHoy, toca: puedeDecorar, leeEnAlto, claseDe: () => claseDe(E.alumnos), YA, nombreDe, panelPlaneta });
export const aProfe = (o) => profe.abre(o), pizarra = (si, o) => profe.pizarra(si, o);

// ───────── abrir en un momento concreto (capturas)
window.quedan = pendientes; window.lu = { E, escena, aLuna, aCasita, aComun, aProfe, aPlaneta, pizarra, votar, crece, crecer, tarjetas, regalo, aDentro, aCasa, casa: () => casa, cargaCasa, vecinos, permisoDe, laMia, tierras, cosasDe, estado, papelitos, yaTienes, acabaPartida, otroDia, empezar, aprisa, sonido, abreAlbum, viaja, deco: () => deco, cambiaHora };
elDia(); modo('planeta'); panelPlaneta(); (q.has('t') ? cargaCasa() : new Promise((f) => setTimeout(f, 1200)).then(cargaCasa)).then(() => { if (E.modo === 'planeta') panelPlaneta(); else if (E.modo === 'luna' && !E.ocupado) panelLuna(); }); const V = q.get('v'), Z = Number(q.get('z') ?? 0);
({
  luna: async () => { await aLuna(Z, true); if (q.has('entera')) { escena.L.prueba.vista(0, 0); panelLuna(); } }, visita: async () => { if (q.get('deja')) E.dejado.set(Z, q.get('deja')); await aLuna(Z, true); }, estreno: () => aCasa({ deGolpe: true }), tienes: async () => { await aLuna(0, true); yaTienes(); },
  casita: async () => { E.estrenada = true; const d = await aCasita({ deGolpe: true, pestana: q.get('en') ?? undefined, sel: q.has('s') ? Number(q.get('s')) : undefined }); if (q.has('fase')) d.fase(q.get('fase')); if (q.has('info')) d.info(q.get('info')); }, dentro: async () => { if (!Z) E.estrenada = true; const c = await aDentro(Z, { deGolpe: true }); if (q.has('decora')) c?.decora?.(true); },
  comun: async () => { const d = await aComun({ zona: q.has('z') ? Z : undefined, pestana: q.get('en') ?? undefined, sel: q.has('s') ? Number(q.get('s')) : undefined }); if (q.has('fase')) d.fase(q.get('fase')); if (q.has('info')) d.info(q.get('info')); },
  fin: () => { E.jugadas = Number(q.get('juego') ?? 0); acabaPartida(); }, chat: () => chat(), votar: () => votar(tarjetas(), () => {}, { elegida: q.get('elegida') }), album: () => abreAlbum(q.get('c') ?? undefined, q.get('sala') ?? undefined), profe: () => aProfe({ dia: q.get('dia'), sel: q.get('s'), zona: Z, casitas: q.has('casitas') }), pizarra: () => pizarra(true, { que: q.get('que') }), regalo: () => regalo(PASO.get(q.get('de')), 0),
})[V]?.();
