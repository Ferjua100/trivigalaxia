// DUEÑO: C. Lo del profe: lo nuevo de hoy en las tierras y en las casas, quién decora, mover o quitar cualquier cosa, volver a como estaba y parar. Y la pizarra: el planeta a pantalla completa, sin nombres ni caras.
import { h, ico, foto, cara, trazo } from './dibujos.js';
import { espera } from './escena.js';
import { decorador } from './decorar.js';

const PISOS = ['Planta baja', 'Primer piso', 'Desván'];
export function crearProfe(X) {
  const { E, escena, raiz, boton } = X; let d = null, previa = null, reloj = 0, enPizarra = false, donde = 'planeta', poniendo = false; const barra = h('div', 'lu-pizarra', { hidden: true }); raiz.append(barra);
  // Cada tierra guarda una copia de cada día en que cambia: qué se puso, no quién. Volver atrás es siempre de una tierra, para no llevarse lo de los demás. En la muestra, lo de otros días son las cosas que ya había.
  const quitadas = new Map(), nuevo = () => { const por = new Map(); for (const [i, n, c] of X.deHoy(X.estado().zonas)) por.set(i, [...por.get(i) ?? [], c]); return [...por].map(([i, l]) => ({ i, l })); };
  const diasDe = (i) => { const hoy = new Set(X.deHoy().filter(([z]) => z === i).map(([, n]) => n)), l = X.estado().zonas[i].cosas.filter((c) => !hoy.has(c.n)); return [['El último día de clase', l.slice(-2)], ['Hace dos semanas', l.slice(-5)]].filter(([, x]) => x.length); };
  const claveDe = (c) => c.id + (c.c ? ':' + c.c : ''), suelta = () => { d?.fuera(); d = null; };

  /** Tocar una cosa de una tierra o de un jardín: la rodea, y la barra trae «Mover», «Girar», «Quitar»… */
  function toca(t) {
    if (previa) return; if (donde === 'luna') { if (t.tipo === 'edificio' && X.vecinos()[t.zona] && !X.vecinos()[t.zona].guia) { suelta(); X.aDentro(t.zona, { deProfe: true }); return; } if (t.tipo === 'cosa' && (!d || d.zona !== t.zona)) enJardin(t.zona); d?.toca(t); return; }
    if (t.zona !== undefined && (!d || d.zona !== t.zona) && X.tierras()[t.zona]) pon(t.zona); d?.toca(t);
  }
  /** En los jardines solo se mueve o se quita lo que está puesto. Lo demás es de cada cual. */
  function enJardin(i) {
    suelta(); const g = X.vecinos()[i]; if (!g || g.guia) return; const guarda = (o) => { if (g.yo) E.yo.cosas = o.cosas; else (E.casas[g.apodo] ??= {}).jardin = o.cosas; };
    d = decorador({ escena, mundo: 'luna', zona: i, leer: () => ({ cosas: structuredClone(X.vecinos()[i].cosas) }), guardar: guarda, permiso: () => 'libre', hayListo: false, aviso: X.aviso, grupos: [{ id: 'cosas', texto: 'Cosas', icono: 'flor', cosas: () => [] }] });
  }
  async function ve(a) {
    if (a === donde || E.ocupado) return; suelta(); donde = a; poniendo = false; E.ocupado = true; panel(); if (a === 'luna') { escena.P.decorar(false); await escena.aLaLuna(X.lunaEntera(), X.vecinos(), 0); } else { escena.L.decorar(false); await escena.alPlaneta(); await escena.lleva(0); pon(0); } E.ocupado = false; if (E.modo === 'profe') panel();
  }
  function pon(i) {
    suelta(); if (!X.tierras()[i]) return; const id = X.tierras()[i].id; d = decorador({ escena, mundo: 'planeta', zona: i, leer: () => { const z = X.estado().zonas[i]; return { cosas: z.cosas, mascota: z.mascota }; }, guardar: (o) => { E.cosas[id] = o.cosas; E.visita[id] = o.mascota; if (E.modo === 'profe' && !poniendo) panel(); }, permiso: (z) => (X.tierras()[z] ? 'libre' : 'dormida'), topes: { nuevas: Infinity }, aviso: X.aviso, leerEnAlto: X.leeEnAlto, listo: '¡Listo!',
      grupos: [{ id: 'clase', texto: 'De la clase', icono: () => ico('clase'), cosas: () => X.deCosas(X.deLaClase(), 'comun').filter((c) => !c.falta) }], alAcabar: () => { if (enPizarra) pizarra(true); else { poniendo = false; panel(); } } }); if (enPizarra) barra.replaceChildren(d.el); else if (poniendo) X.pinta(d.el);
  }
  // ───────── el panel, en la pestaña «Clan»: todo a la vista
  function panel() {
    const v = X.vecinos(), de = (a) => v.find((x) => x?.apodo === a), hoy = E.estreno ? [] : [...X.toca() ? ['NoraLuna'] : [], ...E.conTurno];
    const fila = (a) => { const s = E.saltados.has(a); return h('li', s ? 'es-saltado' : '', {}, cara(de(a)?.cara ?? 'michi'), h('b', '', {}, a), h('button', 'lu-redondo es-peque', { type: 'button', title: s ? 'Devolverle el turno' : 'Saltarlo: lo guarda para otro día', 'aria-label': `${s ? 'Devolver el turno a' : 'Saltar a'} ${a}`, onclick: () => { s ? E.saltados.delete(a) : E.saltados.add(a); panel(); } }, trazo(s ? 'deshacer' : 'otro'))); };
    const alto = h('div', 'lu-profe-alto', {}, cara('buho'), h('div', '', {}, h('h2', '', {}, 'El planeta'), h('p', '', {}, 'Zorro Estelar · 3.º B')), boton('En la pizarra', 'entero', () => pizarra(true), 'es-oro es-corto')), tab = (id, i, t) => h('button', 'lu-tab', { type: 'button', role: 'tab', 'aria-selected': String(donde === id), onclick: () => ve(id) }, i, h('span', '', {}, t)),
      tabs = h('div', 'lu-tabs', { role: 'tablist' }, tab('planeta', trazo('entero'), 'Las tierras'), tab('luna', trazo('casa'), 'Las casas')), llave = (t, si, f) => h('button', 'lu-parar' + (si ? ' es-parado' : ''), { type: 'button', role: 'switch', 'aria-checked': String(si), onclick: f }, h('span', '', {}, t), h('i', '', { 'aria-hidden': 'true' }));
    if (donde === 'luna') {
      const hoyC = casasDeHoy(), una = ({ g, k, piso }) => { const c = !!X.datosDe(g)?.cerrada; return h('button', 'lu-casa-foto' + (c ? ' es-cerrada' : ''), { type: 'button', 'aria-label': `${g.apodo}, ${PISOS[piso].toLowerCase()}. Ver en grande`, onclick: () => repasa(hoyC, hoyC.findIndex((x) => x.k === k && x.piso === piso)) }, X.fotoDeCasa(g, 260, 162, piso), h('span', '', {}, cara(g.cara), h('b', '', {}, g.apodo), h('small', '', {}, c ? 'Cerrada' : PISOS[piso]))); };
      X.pinta(h('div', 'lu-profe', {}, alto, tabs, h('section', 'lu-tarjeta', {}, h('div', 'lu-tarjeta-alto', {}, h('h3', '', {}, 'Visitas a las casas'), llave(E.visitas ? 'Abiertas' : 'Cerradas', E.visitas, () => { E.visitas = !E.visitas; panel(); X.aviso(E.visitas ? 'Se puede visitar la casa de cualquiera de la clase.' : 'Hoy cada cual solo entra en la suya.', 4200); }))),
        h('section', 'lu-tarjeta', {}, h('h3', '', {}, 'Lo que ha cambiado hoy'), hoyC.length ? h('div', 'lu-casas-hoy', {}, hoyC.map(una)) : h('p', '', {}, 'Hoy no ha cambiado ninguna casa.'), h('p', 'lu-letra', {}, 'Toca una foto y la ves en grande.'), boton('Repasar todas las casas', 'entero', () => { const l = todas(); repasa(l, 0); }, 'es-corto')), h('p', 'lu-profe-pista', {}, trazo('mover'), 'Toca cualquier cosa de un jardín para moverla o quitarla.')), X.caras()); return;
    }
    const l = nuevo(), sin = X.claseDe().map((g) => g.apodo).filter((a) => !E.conTurno.includes(a) && !(E.dia === 0 && X.YA.includes(a)) && !(E.dia % 4 === 3)), P = escena.P, aqui = P.esCerca && X.tierras()[P.zona] ? P.zona : 0, nz = X.nombreDe(X.tierras()[aqui].id);
    X.pinta(h('div', 'lu-profe', {}, alto, tabs,
      h('section', 'lu-tarjeta', {}, h('h3', '', {}, 'Lo nuevo de hoy'), l.length ? h('div', 'lu-nuevos', {}, l.map(({ i, l: x }) => h('button', 'lu-dia', { type: 'button', 'aria-label': `Lo nuevo de hoy en ${X.nombreDe(X.tierras()[i].id)}`, onclick: () => mira(i, x, 'hoy') }, h('b', '', {}, X.nombreDe(X.tierras()[i].id)), h('span', '', {}, x.map((c) => foto(claveDe(c))))))) : h('p', '', {}, 'Hoy no ha cambiado nada.')),
      h('section', 'lu-tarjeta', {}, h('h3', '', {}, nz), h('div', 'lu-dos', {}, boton('Poner algo', 'pintar', () => { if (d?.zona !== aqui) pon(aqui); if (!d) return; poniendo = true; X.pinta(d.el); d.pinta(); }, 'es-corto'), boton('Otros días', 'deshacer', () => otrosDias(aqui), 'es-corto'))),
      h('section', 'lu-tarjeta', {}, h('div', 'lu-tarjeta-alto', {}, h('h3', '', {}, 'Hoy decoran'), !E.estreno && llave('Parar los turnos', E.parados, () => { E.parados = !E.parados; panel(); X.aviso(E.parados ? 'Turnos parados: ahora solo decoras tú. Nadie pierde el suyo.' : 'Los turnos vuelven a funcionar.', 4200); })), E.parados ? h('p', '', {}, 'Los turnos están parados. Nadie pierde el suyo.') : E.estreno ? h('p', '', {}, 'Hoy es el estreno: decorad el planeta entre todos, en la pizarra. Los turnos empiezan el próximo día.') : h('ul', 'lu-turnos', {}, hoy.map(fila))),
      !E.parados && !E.estreno && h('section', 'lu-tarjeta', {}, h('h3', '', {}, 'En esta vuelta aún no han decorado'), sin.length ? [h('div', 'lu-faltan', {}, sin.map((a) => h('button', 'lu-cara-b', { type: 'button', 'aria-label': `Dar un turno hoy a ${a}`, title: a, onclick: () => { E.conTurno.push(a); panel(); X.aviso(`Hoy también decora ${a}.`); } }, cara(de(a)?.cara ?? 'michi'), h('span', '', {}, a)))), h('p', 'lu-letra', {}, 'Les tocará solo. Toca una cara y decora hoy.')] : h('p', '', {}, 'Ya han pasado todos. Empieza otra vuelta.'))));
  }
  /** Las habitaciones que han cambiado hoy, una a una: primero las de verdad (también la propia) y, para la muestra, unas cuantas de la clase que cambian con el día. */
  const casasDeHoy = () => {
    const G = X.vecinos(), con = G.map((g, k) => ({ g, k })).filter(({ g }) => g && !g.guia), out = []; for (const x of con) for (const piso of [...E.tocadas.get(x.g.apodo) ?? []].sort()) out.push({ ...x, piso });
    const l = con.filter(({ g }) => !g.yo && !E.tocadas.has(g.apodo)); for (let k = 0; k < Math.min(5, l.length); k++) { const x = l[(E.dia * 5 + k * (l.length > 6 ? 3 : 1)) % l.length], n = X.datosDe(x.g)?.habitaciones?.length ?? 1; if (!out.some((o) => o.k === x.k)) out.push({ ...x, piso: (k + E.dia) % n }); } return out;
  };
  const todas = () => X.vecinos().flatMap((g, k) => (g && !g.guia ? (X.datosDe(g)?.habitaciones ?? []).map((_, piso) => ({ g, k, piso })) : []));
  /** Una habitación en grande, y pasar a la siguiente. Desde aquí se entra, se deja como otro día o se cierra a las visitas hasta que se arregle. */
  function repasa(l, i) {
    if (!l.length) return; const { g, k, piso } = l[i], d = X.datosDe(g), va = (j) => { c(); repasa(l, (j + l.length) % l.length); }, foto2 = h('div', 'lu-repaso-foto' + (d.cerrada ? ' es-cerrada' : ''), {}, X.fotoDeCasa(g, 760, 471, piso)), flecha = (t, trz, j) => h('button', 'lu-redondo', { type: 'button', 'aria-label': t, title: t, onclick: () => va(j) }, trazo(trz));
    const c = X.ventana('Las casas', [h('div', 'lu-repaso-alto', {}, cara(g.cara), h('div', '', {}, h('h2', '', {}, g.apodo), h('p', '', {}, `${PISOS[piso]}${d.cerrada ? '. Cerrada a las visitas.' : d.obras ? '. De obras: la ha cerrado quien vive ahí.' : ''}`))), h('div', 'lu-repaso', {}, flecha('La anterior', 'atras', i - 1), foto2, flecha('La siguiente', 'alante', i + 1)),
      h('div', 'lu-repaso-pie', {}, boton('Entrar', 'casa', () => { c(); X.aDentro(k, { deProfe: true }); }, 'es-oro es-corto'), boton('Otros días', 'deshacer', () => { c(); otrosDiasCasa(g, piso); }, 'es-corto'), boton(d.cerrada ? 'Volver a abrirla' : 'Cerrarla a las visitas', d.cerrada ? 'vale' : 'equis', () => { const n = structuredClone(d); n.cerrada = d.cerrada ? 0 : 1; X.ponDentro(g, n); va(i); panel(); }, 'es-corto'))], { cierra: () => {}, clase: 'es-repaso' });
  }
  /** Las 5 últimas copias de una habitación: se ve cada una en pequeño y se deja como estaba. En la muestra se hacen quitando lo último. */
  function otrosDiasCasa(g, piso = 0) {
    const ahora = X.datosDe(g); if (!ahora) return; const E0 = E.casas[g.apodo] ??= {}, era = E0.hoy ??= structuredClone(ahora), copia = (n) => { const o = structuredClone(era), H = o.habitaciones[piso], fuera = new Set(H.cosas.slice(H.cosas.length - n).map((c) => c.n)); H.cosas = H.cosas.filter((c) => !fuera.has(c.n) && !fuera.has(c.en)); return o; };
    const l = [['Hoy', era], ['El último día', copia(2)], ['Hace una semana', copia(4)], ['Hace dos semanas', copia(6)], ['Hace un mes', copia(8)]], c = X.ventana('Otros días', [h('h2', '', {}, `La casa de ${g.apodo}`), h('p', '', {}, `${PISOS[piso]}. ¿Cómo la dejamos? Lo que se quite vuelve a sus cosas.`), h('div', 'lu-copias', {}, l.map(([t, o]) => h('button', 'lu-copia', { type: 'button', onclick: () => { const n = structuredClone(ahora); n.habitaciones[piso] = structuredClone(o.habitaciones[piso]); X.ponDentro(g, n); c(); panel(); X.aviso(`Hecho. La casa de ${g.apodo} está como «${t}».`); } }, fotoDe(o.habitaciones[piso], g), h('b', '', {}, t))))], { cierra: () => {}, clase: 'es-copias' });
  }
  const fotoDe = (o, g) => { const c = h('span', 'lu-cuarto'), f = X.leeCasa()?.foto?.(o, 260, 162, g.casa); if (f) c.append(f); return c; };
  /** Los días de la tierra que se está viendo. Solo de esa: las demás no se tocan. */
  function otrosDias(i) {
    const id = X.tierras()[i].id, l = diasDe(i), c = X.ventana('Otros días', [h('h2', '', {}, X.nombreDe(id)), h('p', '', {}, 'Lo que se puso cada día en esta tierra. Las demás no cambian.'), h('div', 'lu-dias', {}, quitadas.has(id) && h('button', 'lu-dia es-hoy', { type: 'button', onclick: () => { c(); comoEstaba(i); } }, h('b', '', {}, 'Ponerla como estaba hoy'), trazo('repetir')), l.map(([t, x]) => h('button', 'lu-dia', { type: 'button', onclick: () => { c(); mira(i, x, t); } }, h('b', '', {}, t), h('span', '', {}, x.map((k) => foto(claveDe(k)))))), !l.length && !quitadas.has(id) && h('p', '', {}, 'Aquí solo hay lo de hoy.'))], { cierra: () => {} });
  }
  /** Ir a la tierra y verla sin lo de ese día, sin cambiar nada hasta que se diga que sí. También eso se puede deshacer. */
  async function mira(i, l, cuando) {
    if (previa || E.ocupado) return; suelta(); const P = escena.P, id = X.tierras()[i].id, antes = structuredClone(X.estado().zonas[i].cosas), hoy = cuando === 'hoy', fuera = new Set(l.map((c) => c.n)), sin = antes.filter((c) => !fuera.has(c.n)); previa = { i, id }; P.decorar(false);
    const marcas = []; const acaba = (queda) => { marcas.forEach((f) => f()); cinta.remove(); previa = null; if (queda) { quitadas.has(id) || quitadas.set(id, antes); E.cosas[id] = sin; } P.ponCosas(i, queda ? sin : antes); pon(i); panel(); if (queda) X.aviso('Hecho. Si no era eso, está en «Otros días».'); };
    const cinta = h('div', 'lu-cinta', { role: 'alertdialog', 'aria-label': X.nombreDe(id) }, h('b', '', {}, hoy ? `${X.nombreDe(id)}: lo nuevo de hoy` : `${X.nombreDe(id)}, sin eso`), boton(hoy ? 'Quitar lo de hoy' : 'Dejarla así', hoy ? 'equis' : 'vale', () => acaba(true), hoy ? 'es-corto' : 'es-oro es-corto'), boton(hoy ? 'Está bien' : 'No, volver', hoy ? 'vale' : 'deshacer', () => acaba(false), hoy ? 'es-oro es-corto' : 'es-corto')); raiz.querySelector('.lu-escena').append(cinta); cinta.querySelector('.es-oro').focus();
    await escena.lleva(i); if (hoy) { if (previa?.i !== i) return; for (const [j, c] of l.entries()) { P.saltito(i, c.n); marcas.push(X.marca('planeta', i, h('span', 'lu-nuevo' + (j % 2 ? ' es-alto' : ''), { 'aria-hidden': 'true' }, 'Nuevo', h('i')), { sitio: c.n })); } } else { await espera(500); if (previa?.i === i) P.ponCosas(i, sin); }
  }
  function comoEstaba(i) { const id = X.tierras()[i].id; suelta(); E.cosas[id] = quitadas.get(id); quitadas.delete(id); escena.P.ponCosas(i, E.cosas[id]); pon(i); panel(); X.aviso('Vuelve a estar como hoy.'); }
  async function abre({ dia, sel, zona, casitas } = {}) {
    X.suelta(); suelta(); X.modo('profe'); poniendo = false; X.cargaCasa().then(() => E.modo === 'profe' && donde === 'luna' && panel()); if (casitas) { donde = 'luna'; if (escena.mundo !== 'luna') await escena.aLaLuna(X.lunaEntera(), X.vecinos(), zona ?? 0, true); panel(); return; }
    donde = 'planeta'; if (escena.mundo === 'luna') await escena.alPlaneta(true); const P = escena.P, i = zona ?? nuevo()[0]?.i ?? 0; panel(); await escena.lleva(i); pon(i); panel(); if (sel !== null && sel !== undefined) d.marca(Number(sel)); if (dia === 'hoy') { const n = nuevo()[0]; mira(n.i, n.l, 'hoy'); } else if (dia === 'otros') otrosDias(i);
  }
  function fuera() { suelta(); previa = null; poniendo = false; donde = 'planeta'; raiz.querySelector('.lu-cinta')?.remove(); escena.P.decorar(false); escena.L?.decorar(false); X.aPlaneta(); }

  // ───────── la pizarra
  async function pizarra(si, { que } = {}) {
    clearInterval(reloj); suelta(); donde = 'planeta'; poniendo = false; raiz.querySelector('.lu-cinta')?.remove(); if (previa) { escena.P.ponEstado(X.estado()); previa = null; } if (escena.mundo === 'luna') { escena.L.decorar(false); await escena.alPlaneta(true); } enPizarra = si; raiz.classList.toggle('es-pizarra', si); raiz.classList.remove('con-bandeja'); barra.hidden = !si; escena.margenes(); const P = escena.P; if (!si) { P.decorar(false); X.aPlaneta(); return; }
    X.suelta(); X.modo('pizarra'); P.decorar(false);
    barra.replaceChildren(h('div', 'lu-pizarra-botones', {}, boton('Elegir con la clase', 'vale', elige, 'es-oro es-grande'), boton('Decorar con la clase', 'pintar', deco, 'es-grande'), boton('Salir', 'equis', () => pizarra(false), 'es-corto'))); if (P.esCerca && !que) await P.vista('entero');
    if (que === 'elegir') elige(); else if (que === 'decorar') deco(); else if (!new URLSearchParams(location.search).has('t')) reloj = setInterval(async () => {
      if (document.hidden || E.ocupado || !enPizarra || d || !raiz.querySelector('.lu-capa').hidden) return; E.nivel = Math.min(1, E.nivel + .05); if (E.nivel >= 1) { const t = X.tarjetas(), p = t.find((x) => x.id === E.votado) ?? t[0]; if (p) { await X.crece(p, { callado: true }); X.modo('pizarra'); } } else P.darEnergia(E.nivel);
    }, 2600);
  }
  const elige = () => X.votar(X.tarjetas(true), (p) => { E.votado = p.id; X.aviso('Sale eso cuando el corazón se llene.'); }, { juntos: true });
  async function deco() { const P = escena.P, i = Math.min(P.esCerca ? P.zona : X.tierras().length - 1, X.tierras().length - 1); raiz.classList.add('con-bandeja'); escena.margenes(); await escena.lleva(i); if (enPizarra) pon(i); }
  /** Al girar a otra tierra, lo que se decora es esa. */
  function cambia(c) {
    if (donde === 'luna') { if (d && c.zona !== d.zona) suelta(); if (!E.ocupado && enPizarra === false) panel(); return; } if (previa || E.ocupado) return; if (c.vista !== 'cerca') { if (enPizarra && d) pizarra(true); else suelta(); return; }
    if (enPizarra && !d || d?.zona === c.zona || d?.llevando) return; if (X.tierras()[c.zona]) { const p = poniendo; pon(c.zona); if (!enPizarra && !p) panel(); }
  }
  return { abre, pizarra, toca, cambia, fuera, panel: () => E.modo === 'profe' && panel() };
}
