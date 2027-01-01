// DUEÑO: A. Decorar una tierra o un jardín: se coge una cosa, va contigo en transparente y se suelta donde se quiera. Con clic y clic, arrastrando, con el dedo o con el teclado.
//
//   const d = decorador({ escena, mundo: 'planeta' | 'luna', zona, leer, guardar, grupos, permiso, topes, dueno, aviso, alAcabar, … });   panel.append(d.el); … d.fuera();
//     zona: la que se puede decorar. null si hoy no toca ninguna: se ve la bandeja con candado en todo el planeta.
//     leer() → { cosas: [{ n, id, x, f, t, v, c }], casa, mascota, vida, buzon } (también vale `sitios`) · guardar(o): lo mismo, cada vez que cambia algo. Se guarda solo.
//     grupos: los de crearBandeja, y además `campo`: 'casa' | 'mascota' | 'vida' en los que no se colocan, se eligen.
//     permiso(i): qué se puede en la tierra i, que es la que se está mirando. Vale 'mia' | 'ajena' | 'espera' | 'dormida' | 'libre' (y aquí se pone la frase) o { que, titulo, frase, dibujo, boton: { texto, icono, alPulsar } } con lo que se quiera cambiar.
//     topes: { cosas: 40, iguales: 6, nuevas: 15 } (en el jardín, 24 cosas y sin tope de nuevas) · dueno(n) → 'yo' (se puede quitar) | 'antes' (se mueve o se cambia por otra) | 'reciente' (no se toca). Sin él, todo es suyo.
//     Además: botes() los colores que tiene · listo: el texto del botón · primera: el grupo con el que abre · alPoner(id, n) · alMirar(i) al girar a otra tierra · alFalta(id) · leerEnAlto(texto) · hayListo: false para no poner el botón
//   d.el la bandeja · d.toca(t) lo que el motor dice que se ha tocado (de alTocar) · d.deshaz() · d.fuera() · d.zona · d.cambiado · d.nuevas [números de lo que ha puesto] · d.pinta() si cambia lo que hay en los grupos
import { COSAS, MASCOTAS, CASAS, MAGIAS, BOTES } from './cosas.js';
import { h, foto, bote, muestraDeMagia } from './dibujos.js';
import { crearBandeja, crearBarra, llevar, mini } from './bandeja.js';
import { cabe, cerca, cosaEntera, deSitios, hueco, iman, materia, medida, paso } from '../planeta/geometria.js';
import { zona as laZona } from '../planeta/zonas.js';
import { nombre } from './escena.js';

const TODAS = new Map([...COSAS, ...MASCOTAS, ...CASAS].map((c) => [c.id, c])), MAGIA = new Map(MAGIAS.map((m) => [m.id, m]));
export const cosa = (id) => TODAS.get(id.replace(/:.*/, ''));
/** De dónde sale, en corto, para que quepa en una tarjeta. En la ficha del álbum va entero. */
export const enCorto = (de) => (/^Misión: /.test(de) ? 'Misión' : { 'Regalo del corazón': 'Del corazón', 'Desde el primer día': 'Primer día', 'Un poco cada semana': 'Cada semana', 'Contrarreloj y Supervivencia': 'Contrarreloj', 'Primavera y Día del Libro': 'Primavera', 'Nivel 5 o tienda': 'Tienda', 'Nivel 10 o tienda': 'Tienda' }[de] ?? de);
export const FAMILIA = { planeta: ['juegos', 'Trivial'], mundo: ['crucigrama', 'Crucigramas'], juego: ['corona', 'Cada juego'], 'planeta-clase': ['corazon', 'Del corazón'], mision: ['misiones', 'Misiones'], tienda: ['tienda', 'Tienda'], temporada: ['calendario', 'Fiestas'], inicio: ['regalo', 'El primer día'] };
/** El icono de donde sale: el de su juego. Los crucigramas, siempre con el suyo. */
export const iconoDe = (c) => (c.de === 'Crucigramas' ? 'crucigrama' : FAMILIA[c.f]?.[0]);
/** De qué colores se puede pintar cada cosa con los botes que se tienen. En la muestra, los que ya están dibujados. */
const COLORES = { 'd-tulipanes': 'verde azul celeste morado', 'd-dado': 'verde azul celeste morado', 'd-dino': 'azul rojo celeste morado', 'd-robot': 'verde rojo celeste morado', 'd-buzon': 'verde azul celeste morado', 'casa-tejado': 'verde azul celeste morado', 'casa-seta': 'verde celeste morado', 'm-perrito': 'verde azul celeste morado' };
const todos = (id) => (COLORES[id?.replace(/:.*/, '')] ?? '').split(' ').filter(Boolean);
const base = (p) => p.replace(/:.*/, ''), color = (p) => p.split(':')[1] ?? null, conC = (id, c) => (c ? `${id}:${c}` : id);

const TX = { yaNo: 'Aquí ya no cabe más.', reciente: 'Esto es de hace poco. Se queda aquí unos días.', llena: 'Está llena. Cambia una por otra.', iguales: 'Ya hay seis iguales. Prueba con otra.', nuevas: 'Hoy ya has puesto muchas. Puedes moverlas o cambiarlas.', quitada: 'Quitada. Está con tus cosas.', vuelve: 'Vuelve lo que había.' };
/** «La selva» → «La selva es tuya hoy»; «El mar» → «El mar es tuyo hoy». */
const esTuya = (n) => `${n} ${/^(Los|Las) /.test(n) ? 'son' : 'es'} ${{ 'El': 'tuyo', 'Los': 'tuyos', 'Las': 'tuyas' }[n.split(' ')[0]] ?? 'tuya'} hoy.`;

export function decorador({ escena, mundo, zona, leer, guardar, grupos, pestanas, permiso, topes = {}, dueno, ajenos, aviso, alAcabar = () => {}, alMirar, alPoner = () => {}, alFalta, leerEnAlto, botes = () => [], listo = '¡Listo!', hayListo = true, primera, titulo, pista, dejarlo = true }) {
  const G = grupos ?? pestanas, T = { cosas: mundo === 'luna' ? 24 : 40, iguales: 6, nuevas: mundo === 'luna' ? Infinity : 15, ...topes }, M = () => (mundo === 'luna' ? escena.L : escena.P), caja = escena.cajas[mundo], casa = mundo === 'luna';
  const estado0 = () => { const o = structuredClone(leer() ?? {}); o.cosas = (o.cosas ?? M().cosasDe(zona) ?? deSitios(o.sitios, casa)).map(cosaEntera); return o; };
  let o = estado0(), sel = null, fase = null, mano = null, info = null, pregunta = false, viva = true, mirada = M().zona; const inicio = structuredClone(o), pila = [], mias = new Set(), puestas = new Set(), eran = new Map(); let verPuesto = false, ultimo = null;
  const quien = (n) => (mias.has(n) ? 'yo' : dueno ? dueno(n) : ajenos?.has(n) ? 'reciente' : 'yo'), dame = (n) => o.cosas.find((c) => c.n === n), sin = (n) => o.cosas.filter((c) => c.n !== n).map((c) => (quien(c.n) === 'reciente' ? { ...c, reciente: 1 } : c)), op = { casa };
  // Lo que se cambia sigue siendo de quien lo puso: `eran` guarda qué había, y al quitar lo nuevo vuelve eso. Así nadie puede vaciar lo de los demás. El servidor hace la misma cuenta.
  const colores = (id) => { const b = botes(); return todos(id).filter((c) => b.includes(c)); }, grupo = () => G.find((g) => g.id === bandeja.grupo);

  // ───────── de quién es lo que se mira
  const que = (i) => { const p = permiso?.(i); return (typeof p === 'string' ? p : p?.que) ?? (i === zona ? 'mia' : M().estado.zonas[i] ? 'ajena' : 'dormida'); };
  const abierta = () => { const p = que(mirada); return mirada === zona && (p === 'mia' || p === 'hecha' || p === 'libre'); };
  /** «Ponlo», «Ponla», «Ponlos» o «Ponlas», según se llame la cosa. */
  const lo = (id) => ({ El: 'lo', Los: 'los', Las: 'las' })[/^\p{L}+/u.exec(cosa(id)?.n ?? '')?.[0]] ?? 'la';
  function arriba() {
    if (info) return { titulo: cosa(info)?.n, frase: cosa(info)?.t ?? '', dibujo: () => foto(info), boton: { texto: 'Vale', icono: 'vale', alPulsar: () => { info = null; pinta(); } } };
    const p = permiso?.(mirada), suyo = typeof p === 'object' && p ? p : {}, q = que(mirada), si = abierta(), n = zona === null || casa ? '' : laZona(M().estado.zonas[zona]?.id)?.nombre ?? '', baja = n && n[0].toLowerCase() + n.slice(1), ed = (i) => { const z = M().estado.zonas[i]; return z && `ed/${z.id}-${z.etapa}`; };
    if (mano && si) return { titulo: mano.como === 'tecla' ? `Lléva${lo(mano.id)} con las flechas.` : `Pon${lo(mano.id)} donde hay luces.`, frase: mano.como === 'raton' ? `Haz clic en el suelo y ahí se queda${lo(mano.id).endsWith('s') ? 'n' : ''}.` : mano.como === 'dedo' ? `Toca el suelo y ahí se queda${lo(mano.id).endsWith('s') ? 'n' : ''}.` : 'Pulsa Intro para soltar.', dibujo: () => mini(conC(mano.id, mano.c)), boton: { texto: `Devolver${lo(mano.id)}`, icono: 'equis', suave: true, alPulsar: () => deja() } };
    if (fase === 'cambiar' && si) return { titulo: '¿Por cuál la cambias?', frase: 'Elige otra cosa de aquí abajo.', dibujo: () => mini(conC(dame(sel)?.id ?? 'd-farol', dame(sel)?.c)), boton: { texto: 'No cambiarla', icono: 'equis', suave: true, alPulsar: () => { fase = null; pinta(); ponBarra(); } } };
    if (verPuesto && si) return { titulo: 'Lo que hay puesto.', frase: 'Pulsa una y la verás brillar.', boton: { texto: 'Ver las cosas', icono: 'vale', suave: true, alPulsar: () => { verPuesto = false; pinta(); } } };
    const fin = hayListo && { texto: listo, icono: 'vale', alPulsar: () => alAcabar() }, T1 = titulo && { titulo, frase: typeof pista === 'function' ? pista(bandeja?.grupo) : pista };
    const base = si ? { titulo: casa ? 'Tu jardín.' : q === 'libre' ? n + '.' : esTuya(n), frase: o.cosas.length >= T.cosas ? TX.llena : 'Coge algo y ponlo donde más te guste.', boton: fin, ...grupo()?.campo && T1, ...grupo()?.frase && { frase: grupo().frase } }
      : q === 'espera' ? { titulo: 'Hoy decoran otros.', frase: 'Tu casa está abierta.' } : zona === null ? { titulo: 'Esta tierra aún duerme.' }
        : { titulo: q === 'dormida' ? 'Esta tierra aún duerme.' : casa ? 'Este jardín es de otra casa.' : `Hoy te toca ${baja}.`, frase: q === 'dormida' && !casa ? `Hoy te toca ${baja}.` : casa ? 'El tuyo te espera.' : 'Aquí puedes mirar.', dibujo: () => foto(casa ? o.casa ?? 'casa-seta' : ed(zona)), boton: { texto: casa ? 'Llévame al mío' : 'Llévame a la mía', icono: 'llevame', alPulsar: () => vuelve() } };
    return { ...base, ...suyo, boton: suyo.boton ?? base.boton };
  }
  const vuelve = () => { if (casa) { if (M().esCerca) M().ir(zona); else M().vista('cerca', zona); } else escena.lleva(zona); };
  const bandeja = crearBandeja({
    grupos: G.map((g) => ({ ...g, cosas: () => tarjetas(g) })), permiso: () => ({ ...arriba(), abierta: abierta() }), leerEnAlto,
    mas: () => (grupo()?.sinMas || info ? [] : pregunta ? [{ id: 'si', texto: 'Sí, como estaba', icono: 'repetir', puesto: true, alPulsar: () => { pregunta = false; cambia(structuredClone(inicio)); mias.clear(); eran.clear(); elige(null); } }, { id: 'no', texto: 'No', icono: 'equis', alPulsar: () => { pregunta = false; pinta(); } }]
      : [{ id: 'deshacer', texto: 'Deshacer', icono: 'deshacer', apagado: !pila.length, alPulsar: () => deshaz() }, { id: 'puesto', texto: 'Lo puesto', icono: 'puesto', puesto: verPuesto, apagado: !o.cosas.length, alPulsar: () => { verPuesto = !verPuesto; fase = null; info = null; if (grupo()?.campo) bandeja.va(G.find((x) => !x.campo).id); pinta(); } }, dejarlo && { id: 'antes', texto: 'Como estaba', icono: 'repetir', apagado: !pila.length, alPulsar: () => { pregunta = true; pinta(); } }].filter(Boolean)),
    alCoger: coge, alDejar: () => deja(), alGrupo: () => { info = null; if (grupo()?.campo) verPuesto = false; if (fase !== 'cambiar') fase = null; if (grupo()?.campo) elige(null, true); pinta(); ponBarra(); }, alFalta: (id) => { if (alFalta) { alFalta(id); return; } info = info === id ? null : id; pinta(); if (leerEnAlto) voz.textContent = `${cosa(id)?.n}. ${cosa(id)?.t ?? ''}`; },
  }); if (primera) bandeja.va(primera);
  const voz = h('p', 'pl-voz', { 'aria-live': 'polite' }), el = bandeja.el, barra = crearBarra({ acciones }), dice = (t) => { voz.textContent = t; aviso?.(t); }; el.append(voz); barra.el.dataset.tapa = ''; caja.parentElement.append(barra.el);
  const veces = (id) => o.cosas.filter((c) => c.id === id).length;
  function tarjetas(g) {
    if (verPuesto && !g.campo) return [...o.cosas].sort((a, b) => a.x - b.x).map((c) => ({ id: 'n:' + c.n, nombre: nombre(c.id), foto: conC(c.id, c.c), elegida: c.n === sel }));
    return g.cosas().map((c) => { const de = cosa(c.id) ?? c, puesta = g.campo && o[g.campo] && base(o[g.campo]) === c.id; return { ...c, nombre: c.nombre ?? c.n ?? de.n, foto: c.foto ?? (g.campo === 'vida' ? () => muestraDeMagia(c.id) : g.campo && puesta ? o[g.campo] : c.id), elegida: puesta, tope: !g.campo && !c.falta && veces(c.id) >= T.iguales }; });
  }
  const pinta = () => { if (viva) bandeja.pinta(); };

  // ───────── guardar y deshacer
  function cambia(n, { callada = false } = {}) { pila.push(structuredClone(o)); aplica(n); if (!callada) { pinta(); ponBarra(); } }
  function aplica(n) { const antes = o; o = n; guardar(structuredClone(o)); M().ponCosas(zona, o.cosas); const otras = {}; for (const k of ['casa', 'mascota', 'vida', 'buzon']) if (o[k] !== undefined && o[k] !== antes[k]) otras[k] = o[k]; if (Object.keys(otras).length) M().ponZona(zona, otras); }
  function deshaz() { if (mano) { deja(); return; } const n = pila.pop(); if (!n) return; fase = null; pregunta = false; aplica(n); if (!dame(sel)) sel = null; M().elige(zona, sel); pinta(); ponBarra(); voz.textContent = 'Deshecho.'; }
  const con = (c) => ({ ...o, cosas: [...o.cosas.filter((x) => x.n !== c.n), c] }), siguiente = () => Math.max(0, ...o.cosas.map((c) => c.n), ...puestas) + 1;

  // ───────── lo que se lleva en la mano
  function coge(id, { raton, dedo, tecla, arrastra, x, y }) {
    info = null; pregunta = false; if (id.startsWith('n:')) { elige(+id.slice(2)); if (tecla) foco(); return; } const g = grupo(); if (g?.campo) { if (o[g.campo] !== id && base(o[g.campo] ?? '') !== id) cambia({ ...structuredClone(o), [g.campo]: id }); else pinta(); ponBarra(); return; }
    if (fase === 'cambiar' && dame(sel)) { const c = dame(sel); fase = null; if (veces(id) >= T.iguales && c.id !== id) { dice(TX.iguales); pinta(); return; } const p = { ...c, id, c: null }, q = cabe(p, sin(c.n), op) ? cerca(p, sin(c.n), op) : p; if (!q) { dice(TX.yaNo); return; } if (quien(c.n) !== 'yo' && !eran.has(c.n)) eran.set(c.n, { id: c.id, c: c.c }); if (eran.get(c.n)?.id === id) { q.c = eran.get(c.n).c; eran.delete(c.n); puestas.delete(c.n); } else puestas.add(c.n); cambia(con(q)); M().suelta(zona, c.n, materia(id)); if (quien(c.n) === 'yo') alPoner(id, c.n); return; }
    const no = o.cosas.length >= T.cosas ? TX.llena : veces(id) >= T.iguales ? TX.iguales : [...puestas].filter((n) => dame(n)).length >= T.nuevas ? TX.nuevas : null; if (no) { dice(no); return; }
    empieza({ id, c: null, t: 1, v: 0, n: null }, { como: raton ? 'raton' : dedo ? 'dedo' : 'tecla', arrastra, raton: raton && { x, y }, tarjeta: id });
  }
  /** Empieza a llevar algo: nuevo (n: null) o ya puesto. */
  function empieza(c, { como, arrastra = false, raton = null, punta = null, desde = null, desvio = null, repite = false, tarjeta = null }) {
    if (mano) deja(true); elige(null, true); const otras = sin(c.n); mano = { ...c, otras, como, repite, desvio, pos: null, tarjeta, cursor: null, desde: c.n === null ? null : desde };
    if (mundo === 'planeta' ? !M().esCerca || M().zona !== zona : !M().esCerca) vuelve();
    mano.pos = desde ?? hueco({ ...c, x: 0, f: 60 }, otras, op); mano.fin = llevar({ caja, fantasma: h('div', '', {}, mini(conC(c.id, c.c))), raton, arrastra, punta, alMover: mueve, alPaso: (dx, dy) => pasa(dx, dy), alSoltar: suelta, alDejar: (q) => (q?.bandeja && mano?.n !== null && (quien(mano.n) === 'yo' || eran.has(mano.n)) ? quita() : deja()) });
    bandeja.enMano(c.n === null ? c.id : null); pinta(); if (!raton || como !== 'raton') { ponMano(); if (como === 'tecla') caja.focus({ preventScroll: true }); } ponBarra(); voz.textContent = mano.pos ? `${nombre(c.id)}, en la mano.` : TX.yaNo;
  }
  const ponMano = (de = null) => { if (!mano) return; const p = mano.pos ?? { ...mano, x: 0, f: 50 }; M().mano({ id: mano.id, c: mano.c, t: p.t ?? mano.t, v: mano.v, n: mano.n, x: p.x, f: p.f }, { otras: mano.otras, cabe: !!mano.pos, de, dedo: mano.como !== 'raton' }); };
  function mueve(px, py, { dentro, dedo }) {
    if (!mano) return; mano.como = dedo ? 'dedo' : 'raton'; if (!dentro) { mano.cursor = null; M().mano(null); return; } mano.cursor = { x: px, y: py }; const dx = mano.desvio?.x ?? 0, dy = mano.desvio?.y ?? 0, s = M().suelo(px - dx, py - dy); if (s.zona !== zona) return;
    const p = { id: mano.id, c: mano.c, t: mano.t, v: mano.v, n: mano.n, x: Math.max(-190, Math.min(190, s.x)), f: Math.max(4, Math.min(100, s.f)) }, i = iman(p, mano.otras).p; p.x = Math.round(p.x); p.f = Math.round(p.f);
    mano.pos = !cabe(i, mano.otras, op) ? i : cerca(p, mano.otras, op); const d0 = mano.desde, lejos = (q) => Math.hypot(q.x - p.x, (q.f - p.f) * .55); if (d0 && mano.pos && lejos(d0) < lejos(mano.pos) && !cabe({ ...p, ...d0 }, mano.otras, op)) mano.pos = { ...d0 };      // donde estaba, si le queda más a mano
    // Lo grande que no cabe ahí se encoge un punto antes que irse lejos
    if (mano.pos && mano.n === null && mano.t > 0 && lejos(mano.pos) > 16) { const q = { ...p, t: mano.t - 1 }, r = cabe(q, mano.otras, op) ? cerca(q, mano.otras, op) : q; if (r && lejos(r) < lejos(mano.pos) - 12) mano.pos = r; }
    ponMano(mano.pos ? { x: px - dx, y: py - dy } : null);
  }
  function pasa(dx, dy) { if (!mano) return; mano.como = 'tecla'; if (!mano.pos) { mano.pos = hueco({ ...mano, x: 0, f: 60 }, mano.otras, op); ponMano(); return; } const p = paso(limpia(mano), dx, dy ? Math.sign(dy) * (Math.abs(dy) > 12 ? 40 : 12) : 0, mano.otras, op); mano.pos = { x: p.x, f: p.f }; ponMano(); }
  const limpia = (m) => ({ id: m.id, c: m.c, t: m.pos.t ?? m.t, v: m.v, n: m.n, x: m.pos.x, f: m.pos.f });
  function suelta() {
    if (!mano) return; if (!mano.pos) { dice(TX.yaNo); return; } const m = mano, nueva = m.n === null, n = nueva ? siguiente() : m.n, c = cosaEntera({ ...limpia(m), n }); if (nueva) { mias.add(n); puestas.add(n); }
    const otra = m.repite && nueva && o.cosas.length + 1 < T.cosas && veces(m.id) + 1 < T.iguales && [...puestas].filter((k) => dame(k) || k === n).length < T.nuevas;
    if (!otra) { acaba(); sel = n; } cambia(con(c), { callada: true }); if (!otra) M().elige(zona, n); M().suelta(zona, n, materia(m.id)); if (nueva) alPoner(m.id, n); voz.textContent = `${nombre(m.id)}: puesta.`;
    if (otra) { m.otras = sin(null); const w = medida(c).w * .94, al = { ...c, n: null, x: c.x + (c.x + w < 172 ? w : -w) }; m.pos = m.cursor ? cerca({ ...c, n: null }, m.otras, op) : cerca({ ...al, x: Math.round(al.x) }, m.otras, op); if (m.cursor) { const k = m.cursor; mueve(k.x, k.y, { dentro: true, dedo: m.como === 'dedo' }); if (m.como === 'dedo') m.cursor = null; } else ponMano(); }
    pinta(); ponBarra(); if (!otra && m.como === 'tecla') { if (nueva && m.tarjeta) bandeja.foco(m.tarjeta); else foco(); }
  }
  /** Se queda sin nada en la mano. */
  function acaba() { const m = mano; mano = null; m.fin(); M().mano(null); bandeja.enMano(null); return m; }
  function deja(callada = false) { if (!mano) return; const m = acaba(); if (m.n !== null) { sel = m.n; M().elige(zona, sel); } if (callada) return; pinta(); ponBarra(); if (m.como === 'tecla') { if (m.tarjeta) bandeja.foco(m.tarjeta); else foco(); } }

  // ───────── lo elegido y su barra
  function elige(n, callada = false) { sel = n; if (n === null || fase !== 'cambiar') fase = null; M().elige(zona, n); if (!callada) { pinta(); ponBarra(); } }
  const foco = () => barra.el.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  const ponBarra = () => { if (!viva) return; barra.pinta(); const aba = M().prueba.escena.margen.aba; barra.el.style.bottom = aba > 30 ? aba + 10 + 'px' : ''; };
  const retoca = (d) => { const c = dame(sel), p = { ...c, ...d }, q = cabe(p, sin(c.n), op) ? cerca(p, sin(c.n), op) : p; if (q) { cambia(con(q)); if (d.id || d.c !== undefined || d.t !== undefined || d.v !== undefined) M().saltito(zona, c.n); } else dice(TX.yaNo); };
  /** Hacia atrás o hacia delante: justo detrás (o delante) de la siguiente cosa que tapa o que la tapa. Si no hay ninguna, un paso. */
  function alFondo(c, d) {
    const otras = sin(c.n), { w } = medida(c), pares = otras.filter((q) => (q.f - c.f) * d >= 0 && Math.abs(q.x - c.x) < (w + medida(q).w) * .5).sort((a, b) => (a.f - b.f) * d), tope = pares.length ? pares[0].f : null; let suelto = null;
    for (let k = 1; k <= 96; k++) { const p = { ...c, f: c.f + d * k }; if (p.f < 4 || p.f > 100) break; if (cabe(p, otras, op)) continue; if (tope !== null ? (p.f - tope) * d > 0 : k >= 12) return p; if (k >= 6) suelto = p; }
    if (tope !== null) for (let k = 4; k <= 96; k += 4) { const f = c.f + d * k; if (f < 4 || f > 100) break; if ((f - tope) * d <= 0) continue; for (let l = 8; l <= 48; l += 8) for (const x of [c.x - l, c.x + l]) { const p = { ...c, x, f }; if (!cabe(p, otras, op)) return p; } }      // si justo ahí no cabe, un poco a un lado
    return tope === null ? suelto : null;
  }
  function quita() {
    const n = mano?.n ?? sel; if (mano) acaba(); const c = dame(n), era = eran.get(n); if (!c) return;
    if (era) { const p = { ...c, ...era }, q = cabe(p, sin(n), op) ? cerca(p, sin(n), op) : p; if (!q) { dice(TX.yaNo); return; } eran.delete(n); puestas.delete(n); cambia(con(q)); M().elige(zona, n); M().saltito(zona, n); dice(TX.vuelve); return; }
    if (quien(n) !== 'yo') { M().elige(zona, n); dice(TX.reciente); return; } sel = null; fase = null; M().elige(zona, null); cambia({ ...o, cosas: o.cosas.filter((x) => x.n !== n) }); M().prueba.escena.sucio = true; dice(TX.quitada);
  }
  const tintes = (pieza, pon2, ya) => [null, ...colores(pieza)].map((c) => ({ el: h('button', 'de-tinte', { type: 'button', 'data-que': 'c-' + c, 'aria-pressed': String((color(pieza) ?? null) === c), 'aria-label': c ? BOTES.find((b) => b.id === c)?.n ?? c : 'Su color de siempre', onclick: () => pon2(c) }, mini(conC(base(pieza), c))) })).concat(ya ? [{ id: 'ya', texto: 'Ya', icono: 'vale', oro: true, alPulsar: ya }] : []);
  function acciones() {
    if (!viva || !abierta()) return []; if (mano) return mano.como === 'raton' && !mano.repite ? [] : [mano.como !== 'raton' && { id: 'aqui', texto: 'Aquí', icono: 'vale', oro: true, alPulsar: () => suelta() }, mano.como !== 'raton' && { id: 'girar', texto: 'Girar', icono: 'voltear', alPulsar: () => { mano.v = mano.v ? 0 : 1; ponMano(); } }, { id: 'ya', texto: mano.repite ? '¡Listo!' : `Devolver${lo(mano.id)}`, corto: mano.repite ? '¡Listo!' : 'Devolver', icono: mano.repite ? 'vale' : 'equis', oro: mano.como === 'raton', alPulsar: () => deja() }];
    const g = grupo(); if (g?.campo) { const p = o[g.campo]; return p && g.campo !== 'vida' && colores(p).length ? tintes(p, (c) => cambia({ ...structuredClone(o), [g.campo]: conC(base(p), c) })) : []; }
    const c = dame(sel); if (!c) return []; const d = quien(c.n); if (d === 'reciente') return [{ el: h('p', 'de-dice', {}, TX.reciente) }]; if (fase === 'color') return tintes(conC(c.id, c.c), (x) => retoca({ c: x }), () => { fase = null; ponBarra(); foco(); });
    const atras = d === 'yo' && alFondo(c, -1), alante = d === 'yo' && alFondo(c, 1), lleno = o.cosas.length >= T.cosas || veces(c.id) >= T.iguales || [...puestas].filter((n) => dame(n)).length >= T.nuevas;
    return [{ id: 'mover', texto: 'Mover', icono: 'mover', alPulsar: (e) => { const t = !e.detail; empieza(c, { como: t ? 'tecla' : dedoAhora() ? 'dedo' : 'raton', desde: { x: c.x, f: c.f } }); } }, { id: 'girar', texto: 'Girar', icono: 'voltear', alPulsar: () => retoca({ v: c.v ? 0 : 1 }) }, d === 'yo' && { id: 'tamano', texto: 'Tamaño', icono: 'tamano', alPulsar: () => retoca({ t: (c.t + 1) % 3 }) },
      d === 'yo' && colores(c.id).length > 0 && { id: 'color', texto: 'Color', icono: 'color', alPulsar: () => { fase = 'color'; ponBarra(); foco(); } }, d === 'yo' && { id: 'atras', texto: 'Atrás', icono: 'detras', apagado: !atras, alPulsar: () => cambia(con(atras)) }, d === 'yo' && { id: 'delante', texto: 'Delante', icono: 'delante', apagado: !alante, alPulsar: () => cambia(con(alante)) },
      { id: 'otra', texto: 'Otra igual', corto: 'Otra', icono: 'otra', apagado: lleno, alPulsar: (e) => { const t = !e.detail, w = medida(c).w * .94, p = cerca({ ...c, n: null, x: Math.round(c.x + (c.x + w < 172 ? w : -w)) }, sin(null), op); empieza({ id: c.id, c: c.c, t: c.t, v: c.v, n: null }, { como: t ? 'tecla' : dedoAhora() ? 'dedo' : 'raton', raton: !t && !dedoAhora() ? { x: e.clientX, y: e.clientY } : null, desde: p, repite: true }); } },
      d === 'yo' || eran.has(c.n) ? { id: 'quitar', texto: 'Quitar', icono: 'quitar', aparte: true, alPulsar: quita } : { id: 'cambiar', texto: 'Cambiar', icono: 'cambiar', alPulsar: () => { fase = 'cambiar'; if (grupo()?.campo) bandeja.va(G.find((x) => !x.campo).id); pinta(); bandeja.salta(); } }].filter(Boolean);
  }
  let deTeclas = false; const mira = (e) => { deTeclas = e.type === 'keydown'; };
  let ultimoToque = 'mouse'; const dedoAhora = () => ultimoToque === 'touch', apunta = (e) => { ultimoToque = e.pointerType; };

  // ───────── lo que dice el motor
  function toca(q) {
    if (q.tipo === 'candado' || !abierta()) { if (['candado', 'dormida', 'suelo'].includes(q.tipo)) { M().menea(q.zona ?? mirada); bandeja.llama(); } return; } if (q.zona !== undefined && q.zona !== zona) return; const deTecla = document.activeElement?.classList?.contains('pl-boton');
    if (q.tipo === 'tira') { const c = dame(q.n); if (!c) return; if (quien(q.n) === 'reciente') { elige(q.n); return; } const p = M().pie(zona, c.x, c.f); empieza(c, { como: q.dedo ? 'dedo' : 'raton', arrastra: true, punta: q.p, desde: { x: c.x, f: c.f }, desvio: { x: q.px - p.x, y: q.py - p.y }, raton: { x: q.x, y: q.y } }); return; }
    if (q.tipo === 'edificio' || q.tipo === 'mascota') { const g = G.find((x) => x.campo === (q.tipo === 'edificio' ? 'casa' : 'mascota')); if (g) { elige(null, true); bandeja.va(g.id); return; } if (sel !== null) elige(null); return; }
    if (q.tipo === 'cosa' || q.tipo === 'sitio') { let n = q.n ?? q.sitio; const ya = performance.now(); if (ultimo && q.px !== undefined && Math.hypot(q.px - ultimo.px, q.py - ultimo.py) < 14 && sel !== null && q.todas?.includes(sel)) { if (ya - ultimo.t < 380) return; n = q.todas[(q.todas.indexOf(sel) + 1) % q.todas.length]; } ultimo = { px: q.px, py: q.py, t: ya }; if (grupo()?.campo) bandeja.va(G.find((x) => !x.campo)?.id ?? bandeja.grupo); elige(n); if (deTecla) foco(); return; }
    if (q.tipo === 'suelo') { if (sel !== null) elige(null); else bandeja.salta(); }
  }
  const oye = escena.oye((c, n) => { if (n !== mundo) return; const era = abierta(), i = c.vista === 'cerca' ? c.zona : zona ?? c.zona, otra = i !== mirada; mirada = i; if (mano && (c.vista !== 'cerca' || c.zona !== zona)) deja(true), sel = null, M().elige(zona, null); if (otra) { info = null; if (!abierta() && sel !== null) elige(null, true); if (!era && abierta()) M().menea(i); alMirar?.(i); } pinta(); ponBarra(); if (otra && deTeclas && (document.activeElement === document.body || caja.contains(document.activeElement))) el.querySelector('.de-boton')?.focus({ preventScroll: true }); });
  const teclas = (e) => { if (mano || !viva || e.defaultPrevented || document.querySelector('[role=dialog]')) return; if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); deshaz(); return; } if (sel === null || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (quien(sel) === 'yo' || eran.has(sel)) quita(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const c = dame(sel); elige(null); bandeja.foco(c?.id); } };
  document.addEventListener('keydown', teclas, true); document.addEventListener('pointerdown', apunta, true); for (const t of ['keydown', 'pointerdown']) document.addEventListener(t, mira, true);

  M().permisos(que); M().decorar(true); escena.acerca(true, false, mundo).then(ponBarra); pinta(); ponBarra();
  return {
    el, zona, toca, deshaz, pinta() { pinta(); ponBarra(); }, elige: (id) => bandeja.va(id), marca: (n) => elige(n), empieza(n = null) { if (typeof n === 'number') elige(n); }, info(id) { info = id; pinta(); }, fase(f) { fase = { pintar: 'color' }[f] ?? f; pinta(); ponBarra(); },
    get cambiado() { return pila.length > 0; }, get sel() { return sel; }, get nuevas() { return [...puestas].filter((n) => dame(n)); }, get cosas() { return structuredClone(o.cosas); }, get llevando() { return mano && { ...mano }; }, vuelve,
    fuera() { if (!viva) return; if (mano) deja(true); viva = false; oye(); document.removeEventListener('keydown', teclas, true); document.removeEventListener('pointerdown', apunta, true); for (const t of ['keydown', 'pointerdown']) document.removeEventListener(t, mira, true); barra.fuera(); bandeja.fuera(); const m = M(); if (!m) return; m.elige(zona, null); m.decorar(false); escena.permisosDeSiempre?.(); setTimeout(() => { if (!m.prueba.escena.decorando) escena.acerca(false, false, mundo); }, 0); },
  };
}
export { bote };
