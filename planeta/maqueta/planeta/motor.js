// El planeta de la clase. Se gira con el dedo, se ve entero desde el espacio o de cerca, zona a zona, y crece.
//
//   const p = crearPlaneta(caja, { estado, vista: 'entero' | 'cerca', zona: 0, alTocar, alCambiar, alCelebrar });
//   estado = { zonas: [{ id, etapa: 1-3, cosas: [{ n, id: 'd-dado', x: -190…190, f: 4 (atrás) … 100 (delante), t: 0|1|2, v: 0|1, c: 'azul'|null, reciente }], mascota, vida }], siguiente: id | null, energia: 0-1,
//              (lo de antes, sitios: ['d-farol', null, 'd-dado:azul'], también vale: se convierte solo)
//              cielo: ['isla', 'anillo', …], casas: ['casa-seta', …], hora: 0-24 | null (la del reloj), aire: 'confeti' | null (el de la temporada) }
//   Los nombres son los del catálogo. Con { id: 'barrio', casa: 'casa-seta' } una zona es el jardín de una casita: la luna de las casitas es este mismo motor
//   (se le da la misma energía que al planeta: el corazón es de toda la clase, y ninguna casa tiene uno propio que se vea lleno o vacío).
//   p.ir(n) · p.vista('entero' | 'cerca') · p.abrirZona({ id }) · p.mejorar(n) · p.repetir(n) · p.darEnergia(0-1) · p.poner(zona, sitio, pieza)
//   COLOCAR. p.ponCosas(i, cosas) pone una lista nueva (nunca se cambia por dentro la que se dio) · p.decorar(si) modo de decorar: la mascota se aparta, nada respira y el suelo se enciende
//     p.permisos(fn) fn(i) → 'mia' | 'hecha' | 'ajena' | 'espera' | 'dormida' | 'libre': decorando, penumbra y candado en las que no tocan; desde el espacio, un rayo de luz en la 'mia'
//     p.mano(cosa | null, { otras, cabe, de: { x, y }, dedo }) pinta lo que se lleva donde diga cosa.x y cosa.f, y enciende el suelo donde cabe · p.elige(i, n | null) la rodea de oro
//     p.suelo(px, py) → { zona, x, f } a qué punto del suelo corresponde un punto de la caja · p.suelta(i, n, de) la caída: rebote, polvo y sonido (de: el material)
//     p.donde(i, n) → { x, y, w, h } en la página: una cosa por su número, 'casa' (o 'ed'), 'mascota' ('m') o 'buzon' ('bz'). x, y: el centro del pie
//     alTocar da además { tipo: 'cosa', zona, n, id } · { tipo: 'suelo', zona, x, f } · { tipo: 'candado', zona } · { tipo: 'tira', zona, n, id, px, py, p, dedo } (se está tirando de una cosa puesta)
//   Además: lumi: en qué tierra se ha escondido Lumi hoy · hoy: ['tierra|número de la cosa', …], lo que se ha puesto hoy, que brilla · hora null: el planeta lleva su propio día
//   alSonar(nombre): 'energia', 'abrir', 'mejorar', 'poner', 'tocar', 'latido', 'cielo' · tapado(): trozos de la caja con letreros [x, y, w, h], para no poner nada del cielo debajo
//   p.decorar(true) · p.hora(h) · p.ponEstado(e) · p.destruir()
//   Para la luna: en una zona, buzon: 'd-buzon' o vacia: true (un trozo de suelo sin nada); en el estado, tope y huecos; al crearlo, textos, nombreZona y alPintar(S, visibles),
//   que se llama en cada fotograma para poner encima letreros de la página; p.lugar(zona, x, alto) dice dónde cae un punto · p.nuevoEnCielo('isla') lo hace llegar volando
//
// Cómo va ligero: cada zona es una foto ya hecha (capas.js) y girar es mover esas fotos con transform; solo se repinta la zona de delante, y solo si está quieta.
// El vuelo entre vistas y las celebraciones, que duran poco, se pintan enteros en un lienzo (pincel.js).
import { medidas, sectores, visibles, cajaDeZona, angulo, alturaDeFondo, fondoDeAltura, cabe, cosaEntera, deSitios, escalaDe, medida, FONDO_EDIFICIO, BUZON, LADO, SUELO, TOPE, TAU, entre, lerp, mod, suave } from './geometria.js';
import { ZONAS, zona } from './zonas.js';
import { ficha, sprite, mide, alLlegar, llegados, olvidar, memoria, otraFoto, topeDeMemoria, reparte, faltaAlgo, pendientes, usar, dejar, lienzo } from './arte.js';
import { hornear, tira, cajaDeSuelo, olvidaSuelos, pesoSuelos } from './terreno.js';
import { luzDe, horaPropia, TRAMO_MS, espacio, aire } from './cielo.js';
import { crearPincel, claveEdificio, clavePieza, claveCosa, escalon } from './pincel.js';
import { crearCapas, crea, pon } from './capas.js';
import { crearManos } from './manos.js';
import * as fiestas from './fiesta.js';
import { queHace, DURA } from './reacciones.js';

const normal = (e = {}) => ({
  zonas: (e.zonas ?? []).map((z) => ({
    id: z.id, etapa: entre(z.etapa ?? 1, 1, 3), cosas: (z.cosas ?? deSitios(z.sitios, !!z.casa)).map(cosaEntera), casa: z.casa ?? null, mascota: z.mascota ?? null, vida: z.vida ?? null,
    ...z.buzon && { buzon: z.buzon }, ...z.vacia && { vacia: true }
  })),
  siguiente: e.siguiente ?? null, energia: entre(e.energia ?? 0, 0, 1), cielo: (e.cielo ?? []).map((c) => c.replace(/^s-/, '')),
  casas: [...(e.casas ?? [])], aire: e.aire ?? null, hora: e.hora ?? null, lumi: e.lumi ?? null, hoy: [...(e.hoy ?? [])], tope: e.tope ?? TOPE,
});
/** Lo que hay puesto en una tierra, en una línea: si cambia, se repinta. */
const firmas = new WeakMap(), firma = (l) => { let f = firmas.get(l); if (!f) firmas.set(l, f = l.map((c) => [c.n, c.id, c.x, c.f, c.t, c.v, c.c].join()).join(';')); return f; };
const ICONO = {
  atras: '<path d="M15 5l-7 7 7 7"/>', alante: '<path d="M9 5l7 7-7 7"/>',
  entero: '<circle cx="12" cy="12" r="5.2"/><path d="M3.6 15.600c-1.600-1.400 1.600-4.600 7-7.200s9.800-3.500 10.300-1.600-2.700 4.600-7.700 7"/>',
  cerca: '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5.500 5.500M10.500 8v5M8 10.500h5"/>',
};

export function crearPlaneta(caja, op = {}) {
  const pocoMovimiento = matchMedia('(prefers-reduced-motion: reduce)'),
    menos = () => op.menosMovimiento ?? (document.documentElement.classList.contains('reduce-motion') || pocoMovimiento.matches);
  let vivo = true, enPausa = false, visto = true, id = 0, antes = 0, congelado = null, lentos = 0, preparaba = false, ultimaHora = 0, version = 0,
    cieloDe = '', cuadros = [], nivelA = null, turno = 0, luego = 0, tocado = performance.now(), reposo = 31, flojo = 0;
  let primera = true, amanecio = performance.now(); const horaDe = () => horaPropia(performance.now() - amanecio), ahora = () => congelado ?? performance.now(), cuentas = { fotos: 0, ms: 0, peor: 0, laminas: 0 };
  /** La escena: lo que comparten el motor, el pincel y las manos. giro se mide en zonas: 2 = la tercera arriba del todo. */
  const S = {
    est: normal(op.estado), secs: [], M: 4, v: op.vista === 'cerca' ? 1 : 0, giro: op.zona ?? 0, vel: 0, meta: null, W: 0, H: 0, D: 1, m: null,
    asoman: op.vista === 'cerca' ? new Map() : null, margen: { arr: 0, aba: 0, izq: 0, der: 0, pie: 0, ...op.margen }, conMandos: op.mandos !== false,
    huecos: op.huecos ?? [3, 5, 8],
    luz: null, nivel: 0, t: 0, quieto: menos(), decorando: false, fiesta: null, energia: null, llega: null, mano: null, puesta: null, permisos: null, mirada: -1, caidas: [], crece: null, vuelo: null, dedo: null,
    toques: new Map(), foco: -1, reposo: 0, sucio: true, naciendo: 0, finura: 1, finuraVuelo: 1, dt: 0, posa: 0, pedidos: 0, hay: false, centro: 0, hacia: 1, alcance: 2, ligero: !!op.ligero, ahora, enCielo: [], tapado: op.tapado, get esLuna() { return !!S.est.zonas[0]?.casa; },
  };
  const suena = (n) => op.alSonar?.(n);
  S.luz = luzDe(S.est.hora ?? horaDe()); S.nivel = S.est.energia; const cambia = () => { version++; S.sucio = true; };
  caja.classList.add('planeta'); delete caja.dataset.vista; usar();
  const C = crearCapas(caja), P = crearPincel(S), cx = { fondo: C.fondo.getContext('2d'), frente: C.frente.getContext('2d') }; let rocaDe = '';

  // ───────── mandos
  if (op.mandos === false) C.mandos.hidden = true;
  const mando = (c, t, i, f) => {
    const b = crea('button', 'pl-mando ' + c, { type: 'button', 'aria-label': t }); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${i}</svg>`;
    b.addEventListener('click', f); C.mandos.append(b); return b;
  };
  const TX = { atras: 'Girar a la tierra anterior', alante: 'Girar a la tierra siguiente', entero: 'Ver el planeta entero', cerca: 'Acercarse a una tierra', ...op.textos };
  mando('pl-atras', TX.atras, ICONO.atras, () => paso(-1)); mando('pl-alante', TX.alante, ICONO.alante, () => paso(1));
  const bVista = mando('pl-vista', '', '', () => vista(S.v > .5 ? 'entero' : 'cerca'));
  function ponMando() {
    const c = S.v > .5; if (caja.dataset.vista === (c ? 'cerca' : 'entero')) return; caja.dataset.vista = c ? 'cerca' : 'entero';
    bVista.firstChild.innerHTML = c ? ICONO.entero : ICONO.cerca; bVista.setAttribute('aria-label', c ? TX.entero : TX.cerca);
  }

  // ───────── sectores: las zonas abiertas y, detrás, la tierra que aún duerme
  const dormido = (i, w = 1) => ({ id: i % 2 ? 'luna2' : 'luna', i, abierta: false, etapa: 0, cosas: [], w });
  function pesos() { let s = 0; for (const q of S.secs) { q.pos = s + q.w / 2 - .5; s += q.w; } S.M = s; }
  function rehacer() {
    S.pedidos = 0; const n = S.est.zonas.length, M = sectores(n, S.est.tope); S.secs = S.est.zonas.map((z, i) => ({ ...z, i, abierta: !z.vacia, w: 1 }));
    for (let i = n; i < M; i++) S.secs.push(dormido(i)); pesos();
  }
  const enFrente = () => Math.round(mod(S.giro, S.M) - .001) % S.secs.length, cercana = (i) => {
    const p = S.secs[i].pos; return p + S.M * Math.round((S.giro - p) / S.M);
  };
  const ven = () => visibles(S.secs, S.M, S.giro, S.m, S.v, S.W), medir1 = () => medidas(1, S.M, S.W, S.H, S.margen);
  function texto(s) {
    if (!s) return ''; const suyo = op.nombreZona?.(s.i, s); if (suyo) return suyo; if (!s.abierta) return 'Tierra dormida. Se despertará cuando el corazón se llene.'; const z = zona(s.id);
    return `${z.nombre}. ${z.ed[s.etapa - 1]}, etapa ${s.etapa} de 3.`;
  }
  const nombrePieza = op.nombrePieza ?? ((p) => p.replace(/^\w+\//, '').replace(/-/g, ' '));

  // ───────── tamaño y cielo
  function medir() {
    let r = caja.getBoundingClientRect(); if (Math.abs(r.width - caja.offsetWidth) > 1) r = { width: caja.offsetWidth, height: caja.offsetHeight };   // si la página está ampliando o encogiendo la caja, su tamaño es el de siempre
    if (r.width < 40 || r.height < 40) return;
    const d = Math.min(op.densidad ?? 2, devicePixelRatio || 1), tope = Math.sqrt((navigator.deviceMemory <= 2 ? 1.1e6 : 1.95e6) / (r.width * r.height)),   // con 2 GB o menos, lienzos más pequeños
      D = Math.max(.75, Math.min(d, Math.max(1, tope)) * S.finura);
    if (Math.abs(r.width - S.W) < .5 && Math.abs(r.height - S.H) < .5 && Math.abs(D - S.D) < .01) return; S.W = r.width; S.H = r.height; S.D = D;
    fondoA(D); C.frente.width = Math.round(S.W * D); C.frente.height = Math.round(S.H * D); cieloDe = '';
    topeDeMemoria(entre(S.W * S.H * D * D * 14, 9e6, 24e6)); S.m = medidas(S.v, S.M, S.W, S.H, S.margen); olvidaSuelos(); ponFlechas(); cambia();
  }
  function ponCielo() {                                                       // solo se repinta cuando cambian la luz o el tamaño
    const y = medir1().suelo, k = `${S.W}|${S.H}|${S.D}|${S.luz.hora * 4 | 0}|${y | 0}`;
    if (k !== cieloDe) { cieloDe = k; const d = Math.min(S.D, 1.5); espacio(C.espacio, S.W, S.H, d, S.luz); aire(C.aire, S.W, S.H, d, S.luz, y); }
    const o = S.esLuna ? 0 : suave((S.v - .22) / .6); pon(C.aire, 'opacity', o.toFixed(3)); pon(C.aire, 'visibility', o > 0 ? 'visible' : 'hidden');
    pon(C.espacio, 'visibility', S.v > .995 && !S.esLuna ? 'hidden' : 'visible');
  }

  // ───────── un fotograma
  const enCurso = () => !!(S.vuelo || S.fiesta || S.crece || (S.v > 0 && S.v < 1)), girando = () => !!(S.dedo?.mueve || S.meta !== null || Math.abs(S.vel) > .4);
  const ocupado = () => enCurso() || girando() || !!(S.caidas.length || S.posa || S.energia || S.llega || nivelA || S.dedo || S.toques.size),
    claveLuz = () => `${S.luz.tinte}|${S.luz.fuerza.toFixed(2)}|${S.luz.luces.toFixed(2)}`;
  /** El lienzo del fondo, a `d` px por px de pantalla: en el vuelo basta con menos, que todo se mueve. */
  const fondoA = (d) => {
    const w = Math.round(S.W * d), h = Math.round(S.H * d); if (C.fondo.width !== w || C.fondo.height !== h) { C.fondo.width = w; C.fondo.height = h; }
    return d;
  };
  function pinta(ms) {
    S.t = ms / 1000; otraFoto(); S.m = medidas(S.v, S.M, S.W, S.H, S.margen); S.m1 = medir1(); S.centro = enFrente(); ponCielo(); const vis = ven();
    turno++;
    reparte(congelado !== null ? Infinity : turno < 4 ? 40 : ocupado() ? 3 : 8);
    const cerca = S.v >= 1;
    if (enCurso()) {
      S.hay = true; if (S.fiesta && !S.quieto) { const g = S.fiesta.guion.tiembla(S.fiesta.t); S.m.cx += g * .8; S.m.cy += g; }
      P.en(cx.fondo, fondoA(S.D * S.finuraVuelo), S.m); P.todo(vis); C.muestra('todo'); if (S.vuelo?.v1 === 1 && S.dt < 30) cocina(S.vuelo.n, S.m1); op.alPintar?.(S, vis); return;
    }
    if (S.posa) { const espera = ahora() < S.posa && !S.dedo && !S.mano && !S.toques.size && !girando(); if (espera && !posada(vis, cerca)) { S.sucio = true; return; } S.posa = 0; }
    if (cerca) { zonas(vis); if (S.asoman) primeraVista(); else cocina(S.centro, S.m, girando()); } else entero();
    if (primera || girando() || turno % (S.est.cielo.length ? 2 : 3) === 0) { P.en(cx.fondo, fondoA(S.D), S.m); P.fondo(); } P.en(cx.frente, S.D, S.m);
    P.frente(vis, (z) => C.huecos.get(z.i)?.vivo); C.muestra(cerca ? 'cerca' : 'entero'); if (faltaAlgo()) S.sucio = true; op.alPintar?.(S, vis);
  }
  /** Al aterrizar sigue puesto el último dibujo del vuelo mientras se prepara lo que se ve, en ratos cortos: así no hay tirón. ¿Está ya? */
  function posada(vis, cerca) {
    reparte(14); if (cerca) for (const q of vis) lamina(q.s, S.m, { oculta: true }); else { P.en(cx.fondo, S.D, S.m); P.preparaLejos(); } return !faltaAlgo();
  }
  /** Pone al día las dos láminas de una zona. `oculta`: se prepara antes de que asome. Lo que se mueve (saltitos, lo que se lleva en la mano) no está en ellas: lo pinta frente(). */
  function lamina(s, m, { oculta = false } = {}) {
    const { D } = S, h = C.hueco(s.i), t = tira(s.id, m.s * D, 6), sitio = `${m.R.toFixed(1)}|${m.alfa.toFixed(3)}|${D}|${claveLuz()}`,
      suelo = `${P.apagada(s.i) ? `no${P.lado(s.i)}|` : ''}${s.id}|${t?.clave ?? P.tarda()}|${sitio}`, nueva = h.nueva && !oculta && !S.quieto && turno > 3;
    if (h.claveSuelo !== suelo) {
      const c = hornear(s.id, m, D, !oculta);
      if (c || (!oculta && h.medio !== suelo)) {
        const G = cajaDeSuelo(m); P.en(C.prepara(h.suelo, G.w, G.h, G.ox, G.oy, D), D, { ...m, cx: G.ox, cy: G.oy }); P.sueloSolo(s, c);
        if (nueva && !h.medio && t) C.aparece(h.suelo); h.medio = suelo;
      }
      if (c || !t) h.claveSuelo = suelo;
    }
    // Lo de encima se pinta una vez, cuando está todo. Si algo tarda, se enseña lo que haya y se completa después
    const sin = sueltas.get(s.i), base = `${version}|${sitio}|${S.asoman?.has(s.i) ? 'asoma' : ''}|${s.abierta ? `${claveEdificio(s)}|${firma(s.cosas)}|${s.mascota}|${s.buzon}` : S.est.siguiente}${S.est.lumi === s.i && !S.decorando ? '|lumi' : ''}${P.apagada(s.i) ? '|no' : ''}|${sin ? [...sin].sort() : ''}`,
      falta = P.faltan(s, m, D), clave = `${base}|${falta}`; if (h.claveCosas === clave) return;
    if (falta && (oculta || performance.now() - h.pintada < (h.base === base ? 600 : 250))) return;
    const Z = cajaDeZona(m); P.en(C.prepara(h.cosas, 2 * Z.lado, Z.aba - Z.arr, Z.lado, -Z.arr, D), D, { ...m, cx: Z.lado, cy: -Z.arr });
    h.vivo = P.cosasSolas(s, sin); h.vivo.en = { ox: Z.lado, oy: -Z.arr }; if (nueva) C.aparece(h.cosas); h.nueva = false; h.claveCosas = clave; h.base = base;
    h.pintada = performance.now(); cuentas.laminas++;
  }
  let sueltas = new Map();
  /** De cerca: cada zona, dos láminas que solo se mueven. Se repintan solo si cambia lo que hay. */
  function zonas(vis) {
    const m = S.m, vivos = new Set(); sueltas = new Map(); const saca = (i, que) => { if (!sueltas.has(i)) sueltas.set(i, new Set()); sueltas.get(i).add(que); };
    for (const k of S.toques.keys()) { const [i, q] = k.split('|'); if (!isNaN(i) && q !== 'm' && q !== 'cd') saca(+i, isNaN(q) ? q : +q); } if (S.mano?.n !== undefined && S.mano.n !== null) saca(S.mano.zona, S.mano.n);
    vis.forEach((q, orden) => {
      const s = q.s; vivos.add(s.i); if (s.i !== S.centro) S.asoman?.set(s.i, q.a);
      lamina(s, m);
      const h = C.hueco(s.i); C.coloca(h.suelo, m.cx, m.cy, q.a, orden); C.coloca(h.cosas, m.cx, m.cy, q.a, orden, s.abierta && !S.decorando ? P.respira(s, q.a) : 0, m.R);
    });
    ponLuces(vis, m); S.alcance = vis.length + 1 >> 1; if (S.alcance < 2) S.alcance = 2; C.recoge(vivos, (i) => aDistancia(i) > S.alcance); mundoDe = '';
    pon(C.sombra, 'top', P.sombraDeAbajo().y.toFixed(0) + 'px'); const b = P.brilloDeAbajo(); pon(C.brillo, 'left', b.x.toFixed(0) + 'px');
    pon(C.brillo, 'top', b.y.toFixed(0) + 'px'); pon(C.brillo, 'width', b.w.toFixed(0) + 'px'); pon(C.brillo, 'height', b.h.toFixed(0) + 'px');
    pon(C.brillo, 'opacity', b.alfa.toFixed(2));
    const y0 = Math.floor(m.cy - P.radioNucleo(m) - 4 * m.k), alto = S.H - y0,
      clave = `${S.giro.toFixed(4)}|${S.W}|${y0}|${S.D}|${claveLuz()}|${P.rocaLista()}`;   // la roca de abajo: una franja que solo cambia al girar
    if (alto > 0 && clave !== rocaDe) {
      rocaDe = clave; P.en(C.prepara(C.roca, S.W, alto, 0, 0, S.D), S.D, { ...m, cy: m.cy - y0 }); P.roca(); pon(C.roca, 'top', y0 + 'px');
    }
  }
  /** Al abrir de cerca se baja y se prepara solo lo que se ve. Con todo ya en pantalla (o en cuanto se toca), se adelantan las zonas de los lados. */
  function primeraVista() {
    if (S.dedo || S.decorando) S.asoman = null; else if (!luego && !pendientes() && !faltaAlgo() && !navigator.connection?.saveData) luego = setTimeout(() => { S.asoman = null; S.sucio = true; }, 2500);
  }
  /** Adelanta trabajo: con lo que sobre del fotograma prepara la zona `n`, las que asoman y una más por cada lado. Al girar, solo las de delante. */
  function cocina(n, m, gira = false) {
    const N = S.secs.length; for (let k = 0; k <= S.alcance; k++) for (const d of !k ? [0] : gira ? [k * S.hacia] : [k * S.hacia, -k * S.hacia]) {
      if (faltaAlgo()) return; if (2 * k <= N) lamina(S.secs[mod(n + d, N)], { ...m, v: 1 }, { oculta: true });
    }
    if (S.pedidos > 1 || gira || S.vuelo || pendientes() || navigator.connection?.saveData) return;
    const lejos = medidas(0, S.M, S.W, S.H, S.margen); if (S.pedidos++) P.calienta(lejos); else P.listoDeLejos(lejos, S.D, 2);   // y con todo hecho, lo que hará falta para subir a verlo entero
  }
  const aDistancia = (i) => { const d = mod(i - S.centro, S.secs.length); return Math.min(d, S.secs.length - d); };
  /** Entero: una sola lámina con todo el planeta, que gira de una pieza. Mientras llegan los dibujos se rehace de vez en cuando, no con cada uno. */
  let mundoDe = '', mundoA = 0; const nacio = performance.now();
  function entero() {
    const { m, D } = S, n = Math.ceil(m.R + (S.est.siguiente ? 760 : 640) * m.b + 8),
      k = `${version}|${m.R.toFixed(1)}|${D}|${claveLuz()}|${S.est.siguiente}|${S.secs.map((s) => (s.abierta ? claveEdificio(s) + firma(s.cosas) : s.id))}|${llegados()}|${P.tarda()}`,
      ms = performance.now();
    if (mundoDe !== k) {
      const listo = P.listoDeLejos(m, D), espera = !S.hay ? !listo && ms - nacio < 900 : ms - mundoA < (mundoDe[0] === '~' ? 30 : 260);
      if (espera) S.sucio = true; else {
        P.en(C.prepara(C.planeta, 2 * n, 2 * n, n, n, D), D, { ...m, cx: n, cy: n }); P.planeta(); mundoDe = (faltaAlgo() ? '~' : '') + k;
        if (mundoDe !== k) S.sucio = true; mundoA = ms; cuentas.laminas++;
        if (!S.hay && !S.quieto && turno > 3) { C.aparece(C.mundo); C.aparece(C.frente); } S.hay = true;
      }
    }
    C.coloca(C.planeta, m.cx, m.cy, -S.giro * m.alfa); const r = m.R * 1.045; pon(C.volumen, 'width', (2 * r).toFixed(1) + 'px');
    pon(C.volumen, 'height', (2 * r).toFixed(1) + 'px'); pon(C.volumen, 'transform', `translate(${(m.cx - r).toFixed(1)}px,${(m.cy - r).toFixed(1)}px)`);
  }

  // ───────── colocar: la luz del suelo, lo que se lleva y lo elegido. Son lienzos sueltos que solo se mueven: llevar algo no repinta nada
  let lucesDe = '', manoDe = '', oroDe = '';
  /** Dónde cae en la caja el pie de algo que está en x y f de la tierra i. */
  function pie(i, x, f) { const m = S.m, a = m.alfa * (cercana(i) - S.giro) + angulo(m, x), R = m.R + alturaDeFondo(f) * m.s; return { x: m.cx + Math.sin(a) * R, y: m.cy - Math.cos(a) * R, a }; }
  /** Un dibujo rodeado de un halo de color; solo: el halo sin el dibujo. Se guarda en su lienzo hasta que cambia. */
  function conHalo(c, clave, w, h, color, { solo = false, gris = false, v = 0, alfa = 1, ancho = 3 } = {}) {
    const D = Math.max(S.D, 1), i = sprite(clave, escalon(w * D), 9) ?? sprite(clave + '-m', w * D, 9); if (!i) return false; const p = 14, W = w + 2 * p, H = h + 2 * p; c.width = Math.ceil(W * D); c.height = Math.ceil(H * D); pon(c, 'width', W + 'px'); pon(c, 'height', H + 'px'); c._o = [W / 2, h + p];
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; const dib = (dx, dy) => { x.setTransform(D * (v ? -1 : 1), 0, 0, D, (v ? W - p + dx : p + dx) * D, (p + dy) * D); x.drawImage(i, 0, 0, w, h); };
    for (const [g, o] of [[ancho * 2.4, .16], [ancho, 1]]) { x.globalAlpha = o; for (let k = 0; k < 16; k++) dib(Math.cos(k * TAU / 16) * g, Math.sin(k * TAU / 16) * g); } x.globalAlpha = 1; x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'destination-out'; dib(0, 0); x.globalCompositeOperation = 'source-over'; if (!solo) { x.globalAlpha = alfa; if (gris) x.filter = 'grayscale(1)'; dib(0, 0); x.filter = 'none'; x.globalAlpha = 1; } return true;
  }
  const ponEn = (e, L, k = 1) => pon(e, 'transform', `translate(${L.x.toFixed(1)}px,${L.y.toFixed(1)}px) rotate(${L.a.toFixed(4)}rad) scale(${k.toFixed(4)}) translate(${-e._o[0]}px,${-e._o[1]}px)`);
  /** La luz del suelo: el borde de la tierra que se puede decorar, los puntos donde cabe lo que se lleva y el redondel de lo elegido. */
  function ponLuces(vis, m) {
    const i = S.mirada, q = S.decorando ? vis.find((z) => z.s.i === i && z.s.abierta && !['ajena', 'espera', 'dormida'].includes(S.permisos?.(i))) : null; if (!q) { if (lucesDe) { lucesDe = ''; pon(C.luces, 'visibility', 'hidden'); } ponOro(); return; }
    const M1 = S.mano, e = S.puesta?.zona === i && !M1 ? q.s.cosas.find((c) => c.n === S.puesta.n) : null, k = `${i}|${m.R.toFixed(1)}|${S.D}|${M1 ? [M1.id, M1.t, M1.vez] : ''}|${e ? [e.x, e.f, e.t, e.id] : ''}`;
    if (k !== lucesDe) { lucesDe = k; const Z = cajaDeZona(m); P.en(C.prepara(C.luces, 2 * Z.lado, Z.aba - Z.arr, Z.lado, -Z.arr, S.D), S.D, { ...m, cx: Z.lado, cy: -Z.arr }); P.luces({ mano: M1, otras: M1?.otras ?? q.s.cosas, casa: !!q.s.casa, elegida: e }); }
    C.coloca(C.luces, m.cx, m.cy, q.a, 0); ponOro(e, i);
  }
  function ponOro(c, i) {
    if (!c) { if (oroDe) { oroDe = ''; pon(C.oro, 'visibility', 'hidden'); if (!S.mano && tapaDe) { tapaDe = ''; pon(C.tapa, 'visibility', 'hidden'); } } return; } const { w, h } = medida(c), k = `${i}|${claveCosa(c)}|${c.n}|${w}|${c.v}|${S.m.d.toFixed(2)}|${S.D}`, salta = S.toques.has(`${i}|${c.n}`);
    if (k !== oroDe) { if (!conHalo(C.oro, claveCosa(c), w * S.m.d, h * S.m.d, '#FFC93C', { solo: true, v: c.v })) { S.sucio = true; return; } oroDe = k; } const L = pie(i, c.x, c.f); ponEn(C.oro, L); pon(C.oro, 'visibility', salta ? 'hidden' : 'visible'); if (salta) { if (tapaDe) { tapaDe = ''; pon(C.tapa, 'visibility', 'hidden'); } } else ponTapa(i, c, L, 1, { w: w * 1.1, h: h * 1.05 });
  }
  /** Lo que quedará por delante de lo que se lleva se pinta otra vez encima de ello, casi entero: lo tapado se adivina como un velo, y al soltar no hay sorpresa. */
  let tapaDe = '';
  function ponTapa(i, c, L, e, g) {
    const m = S.m, w = g.w * m.d * e, h = g.h * m.d * e, l = S.secs[i].cosas.filter((q) => { if (q.n === c.n || q.f <= c.f) return false; const z = medida(q), P2 = pie(i, q.x, q.f); return Math.abs(P2.x - L.x) < (w + z.w * m.d) * .5 && P2.y - z.h * m.d < L.y && P2.y > L.y - h; }).sort((a, b) => a.f - b.f);
    if (!l.length) { if (tapaDe) { tapaDe = ''; pon(C.tapa, 'visibility', 'hidden'); } return; } const D = Math.max(1, Math.min(S.D, 1.5)), W = Math.ceil((w + 60) / 40) * 40, H = Math.ceil((h + 50) / 40) * 40, X = L.x - W / 2, Y = L.y + 25 - H, k = `${l.map((q) => q.n)}|${X | 0}|${Y | 0}|${W}|${H}|${D}`; if (k === tapaDe) return; tapaDe = k;
    if (C.tapa.width !== Math.round(W * D) || C.tapa.height !== Math.round(H * D)) { C.tapa.width = Math.round(W * D); C.tapa.height = Math.round(H * D); pon(C.tapa, 'width', W + 'px'); pon(C.tapa, 'height', H + 'px'); } const x = C.tapa.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, C.tapa.width, C.tapa.height);
    for (const q of l) { const z = medida(q), dw = z.w * m.d, dh = z.h * m.d, P2 = pie(i, q.x, q.f), im = sprite(claveCosa(q), escalon(dw * S.D), 4) ?? sprite(claveCosa(q) + '-m', escalon(dw * S.D), 4); if (!im) { tapaDe = ''; continue; } const co = Math.cos(P2.a), si = Math.sin(P2.a); x.setTransform(co * D * (q.v ? -1 : 1), si * D * (q.v ? -1 : 1), -si * D, co * D, (P2.x - X) * D, (P2.y - Y) * D); x.drawImage(im, -dw / 2, -dh, dw, dh); }
    if (S.luz.fuerza > .02) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = `rgba(${S.luz.tinte},${S.luz.fuerza.toFixed(3)})`; x.fillRect(0, 0, C.tapa.width, C.tapa.height); }
    pon(C.tapa, 'transform', `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`); pon(C.tapa, 'visibility', 'visible');
  }
  let ultimaMano = null, manoPide = ''; const manoAl = () => `${S.m.cx.toFixed(1)}|${S.m.cy.toFixed(1)}|${S.m.R.toFixed(1)}|${S.giro.toFixed(4)}|${S.D}`; let manoEn = '';
  /** En cada fotograma: si el dibujo ha llegado después, o la pantalla ha cambiado, lo que se lleva se vuelve a colocar solo. */
  const cuidaMano = () => { if (ultimaMano && (manoDe !== manoPide || manoEn !== manoAl())) mano(...ultimaMano); };
  function mano(c, { otras, cabe: si = true, de = null, dedo = false } = {}) {
    if (!c) { if (S.mano) { S.mano = null; S.sucio = true; } manoDe = ''; ultimaMano = null; for (const e of [C.mano, C.tapa, C.hilo, C.sombraMano]) pon(e, 'visibility', 'hidden'); tapaDe = ''; caja.classList.remove('lleva-algo'); return; }
    const i = S.mirada < 0 ? enFrente() : S.mirada, igual = S.mano && S.mano.id === c.id && S.mano.t === c.t && S.mano.otras === otras && S.mano.n === c.n; if (!igual) { S.mano = { zona: i, id: c.id, t: c.t ?? 1, n: c.n, otras: otras ?? S.secs[i].cosas, vez: (S.mano?.vez ?? 0) + 1 }; S.sucio = true; S.puesta = null; caja.classList.add('lleva-algo'); }
    const g = medida({ ...c, f: 60 }), m = S.m, k = `${claveCosa(c)}|${g.w}|${c.v}|${si}|${m.d.toFixed(2)}|${S.D}`; ultimaMano = [c, { otras, cabe: si, de, dedo }]; manoPide = k; manoEn = manoAl();
    const L = pie(i, c.x, c.f), e = escalaDe(c.f) / escalaDe(60);
    const ws = Math.max(20, g.w * m.d * e * .95); pon(C.sombraMano, 'width', ws.toFixed(0) + 'px'); pon(C.sombraMano, 'height', (ws * .36).toFixed(0) + 'px'); pon(C.sombraMano, 'transform', `translate(${(L.x - ws / 2).toFixed(1)}px,${(L.y - ws * .18).toFixed(1)}px) rotate(${L.a.toFixed(4)}rad)`); pon(C.sombraMano, 'visibility', 'visible');
    if (k !== manoDe) { if (!conHalo(C.mano, claveCosa(c), g.w * m.d, g.h * m.d, si ? '#5BE08A' : '#C9CDE8', { v: c.v, gris: !si, alfa: si ? .9 : .55 })) { S.sucio = true; return; } manoDe = k; }      // la sombra sale ya, aunque el dibujo tarde en llegar
    C.mano.classList.toggle('es-respira', dedo); ponEn(C.mano, L, e); pon(C.mano, 'visibility', 'visible'); C.mano.classList.toggle('es-gris', !si); ponTapa(i, c, L, e, g);
    const dx = de ? de.x - L.x : 0, dy = de ? de.y - L.y : 0, l = Math.hypot(dx, dy); pon(C.hilo, 'visibility', l > 26 ? 'visible' : 'hidden'); if (l > 26) { pon(C.hilo, 'width', l.toFixed(0) + 'px'); pon(C.hilo, 'transform', `translate(${L.x.toFixed(1)}px,${L.y.toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(4)}rad)`); }
  }
  /** Qué punto del suelo hay bajo (px, py): la tierra, y x y f en ella, sin recortar. */
  function suelo(px, py) { const m = S.m, dx = px - m.cx, dy = py - m.cy, i = S.mirada < 0 ? enFrente() : S.mirada, a = Math.atan2(dx, -dy) - m.alfa * (cercana(i) - S.giro); return { zona: i, x: a / m.alfa * 400, f: fondoDeAltura((Math.hypot(dx, dy) - m.R) / m.s) }; }
  function elige(i, n = null) { S.puesta = n === null ? null : { zona: i, n }; S.sucio = true; }
  function sueltaAhi(i, n, de = 'madera') {
    const c = S.secs[i]?.cosas.find((q) => q.n === n); if (!c) return; if (!S.quieto) { S.toques.set(`${i}|${n}`, ahora()); S.caidas.push({ zona: i, x: c.x, f: c.f, w: medida(c).w, de, t0: ahora() }); if (S.caidas.length > 4) S.caidas.shift(); } S.sucio = true; op.alSonar?.('poner', { de });
  }
  function ponCosas(i, l) { const s = S.secs[i]; if (!s?.abierta) return; const cs = l.map(cosaEntera); S.est.zonas[i].cosas = cs; s.cosas = [...cs]; for (const c of cs) ficha(claveCosa(c), 6); S.sucio = true; manos.botones(); }
  /** Dónde está algo en la página, con su tamaño: el centro del pie. */
  function donde(i, que) {
    const s = S.secs[i], m = S.m; if (!s || !m) return null; const b = caja.getBoundingClientRect(), e = b.width / S.W || 1; let x = 0, f = FONDO_EDIFICIO, w = 44, h = 44; const c = s.cosas.find((q) => q.n === que);
    if (c) { const g = medida(c); ({ x, f } = c); w = g.w * m.d; h = g.h * m.d; } else if (que === 'casa' || que === 'ed') { const g = mide(claveEdificio(s)); w = g[0] * m.b * (s.casa ? 1 : 1); h = g[1] * m.b; } else if (que === 'buzon' || que === 'bz') { ({ x, f } = BUZON); w = BUZON.w * m.d; h = BUZON.h * m.d; } else if (que === 'mascota' || que === 'm') { x = s.pasea ?? 0; f = 100; } else return null;
    const L = pie(i, x, f); return { x: b.left + L.x * e, y: b.top + L.y * e, w: w * e, h: h * e, a: L.a };
  }

  // ───────── el tiempo
  function avanza(dt) {
    if (S.llega && ahora() - S.llega.t0 > 2600) S.llega = null;
    for (const [k, t] of S.toques) if (ahora() - t > (S.hacen?.has(k) ? DURA * 1000 : 950)) { S.toques.delete(k); S.hacen?.delete(k); if (k.startsWith('cielo')) S.sucio = true; }   // también los de algo que ya no está (se quitó a medio saltito)
    if (S.caidas.length) S.caidas = S.caidas.filter((c) => ahora() - c.t0 < 1100);
    if (S.vuelo) {
      const f = S.vuelo, p = entre((ahora() - f.t0) / f.ms, 0, 1); S.v = lerp(f.v0, f.v1, p * p * p * (p * (p * 6 - 15) + 10));
      S.giro = lerp(f.g0, f.g1, suave(p * 1.15)); if (p >= 1) { S.v = f.v1; S.giro = f.g1; S.vuelo = null; S.posa = ahora() + 2500; llegar(); f.fin(); }
    } else if (S.dedo?.mueve) { /* manda el dedo */ } else if (S.meta !== null) {   // un muelle que se para justo en la zona
      const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n;
      for (let i = 0; i < n; i++) { S.vel += (-(S.giro - S.meta) * 150 - S.vel * 21) * h; S.giro += S.vel * h; }
      if (Math.abs(S.giro - S.meta) < .0012 && Math.abs(S.vel) < .01) { S.giro = S.meta; S.vel = 0; S.meta = null; llegar(); }
    } else if (S.v < .5 && !S.fiesta) {
      const solo = S.quieto || S.foco >= 0 || S.decorando || ahora() - S.reposo < 2600 ? 0 : .1 * (S.M / 15) ** .6;
      S.vel += (solo - S.vel) * Math.min(1, dt * 1.5); S.giro += S.vel * dt;
    } else S.vel = 0;
    if (S.crece) {
      const c = S.crece, p = entre((ahora() - c.t0) / c.ms, 0, 1); c.s.w = p >= 1 ? 1 : Math.max(.001, fiestas.elastico(p)); pesos();
      if (p >= 1) { S.crece = null; c.fin(); }
    }
    if (S.fiesta) { const f = S.fiesta; f.t = (ahora() - f.t0) / 1000; if (f.t >= f.guion.dura) { S.fiesta = null; S.posa = ahora() + 2500; if (S.est.hora === null) { amanecio = performance.now(); S.luz = luzDe(horaDe()); } cambia(); f.fin(); } }
    if (S.energia) {
      const e = S.energia; e.t = entre((ahora() - e.t0) / 2200, 0, 1); S.nivel = lerp(e.de, e.a, suave((e.t - .42) / .5));
      if (e.t >= 1) { S.nivel = S.est.energia = e.a; S.energia = null; e.fin(); }
    }
    if (nivelA) { const p = entre((ahora() - nivelA.t0) / nivelA.ms, 0, 1); S.nivel = lerp(nivelA.de, nivelA.a, suave(p)); if (p >= 1) nivelA = null; }
  }
  function tic(ms) {
    if (!vivo) return; id = requestAnimationFrame(tic); if (enPausa || !visto || document.hidden || !S.W) { antes = ms; return; } S.quieto = menos();
    const oc = ocupado(), dt = Math.min(.05, (ms - antes) / 1000), quieta = congelado !== null || (S.quieto && !oc);
    if (quieta && !S.sucio && performance.now() > S.naciendo) { antes = ms; return; }
    if (oc || S.sucio && !faltaAlgo()) tocado = ms; if (!oc && !S.sucio && ms - antes < (ms - tocado > 300000 ? 400 : ms - tocado > 20000 ? Math.max(62, reposo) : reposo)) return;                        // en calma bastan 30 fotogramas por segundo, y gastan la mitad de batería
    if (!oc && congelado === null && !preparaba && reposo < 60 && turno > 30) {
      flojo = ms - antes > 56 ? flojo + 1 : Math.max(0, flojo - .4); if (flojo > 30) reposo = 62;
    }   // y si ni a eso llega, 16
    // Los dos primeros segundos de calma dicen cómo es el equipo: si no llega a unos 25 fotogramas por segundo, fuera nubes, bichos, motas y estrellas de adorno. Una vez y para toda la visita
    if (cuadros && !oc && congelado === null && turno > 20 && !preparaba) { if (ms - antes < 400) cuadros.push(ms - antes); if (cuadros.length >= 50) { const l = cuadros.sort((a, b) => a - b); S.ligero ||= l[l.length >> 1] > 40; cuadros = null; caja.classList.toggle('es-ligero', S.ligero); } }
    S.dt = ms - antes; antes = ms; const c0 = performance.now(); if (congelado === null) avanza(dt);
    if (S.est.hora === null && ms - ultimaHora > 2000 && !oc) { ultimaHora = ms; const l = luzDe(horaDe()); if (l.hora !== S.luz.hora) { S.luz = l; S.sucio = true; } }
    primera = S.sucio; S.sucio = false; const l0 = cuentas.laminas; pinta(ahora()); cuidaMano(); if (S.foco >= 0 || !(turno % 12)) manos.sincroniza();
    const c = performance.now() - c0; cuentas.fotos++; cuentas.ms += c; cuentas.peor = Math.max(cuentas.peor, c);
    // Si el aparato no llega, se pinta con menos puntos. No cuentan los fotogramas en que se prepara una zona, que son sueltos
    if (oc && dt > .034 && congelado === null && !preparaba) {
      lentos += enCurso() && S.dt > 60 ? 4 : 1;                               // un vuelo dura poco: si va mal de verdad, se decide enseguida
      if (lentos > (enCurso() ? 7 : 24)) {
        lentos = 0;
        if (enCurso()) S.finuraVuelo = Math.max(.5, S.finuraVuelo - .25); else if (S.finura > .6) { S.finura = S.finura > .9 ? .8 : .6; medir(); }
      }
    } else lentos = Math.max(0, lentos - .4);
    preparaba = cuentas.laminas !== l0 || faltaAlgo();
  }

  // ───────── moverse
  const promesa = (f) => new Promise((fin) => f(fin));
  /** Pide antes de tiempo lo que se va a ver: la zona de llegada y luego sus vecinas. */
  function precarga(v, i) {
    if (v < .5) return; const n = i ?? enFrente(), s1 = medir1().s * S.D;
    for (const [d, p] of S.asoman ? [[0, 5]] : [[0, 5], [1, 3], [-1, 3]]) {
      const s = S.secs[mod(n + d, S.secs.length)]; tira(s.id, s1, p); if (!s.abierta) continue; if (!s.casa) ficha(claveEdificio(s) + '-m', p + 3); ficha(claveEdificio(s), p + 1);
      for (const c of s.cosas) ficha(claveCosa(c), p - 1);
    }
  }
  function volar(v, i, ms = 1250) {
    S.asoman = null; S.posa = 0; const g1 = i === null ? S.giro : cercana(i); S.meta = null; S.vel = 0;
    if (S.quieto) { S.v = v; S.giro = g1; cambia(); llegar(); return Promise.resolve(); }
    if (Math.abs(S.v - v) < .001 && Math.abs(S.giro - g1) < .001) return Promise.resolve();
    S.vuelo?.fin(); precarga(v, i); return promesa((fin) => { S.vuelo = { v0: S.v, v1: v, g0: S.giro, g1, n: i ?? enFrente(), t0: ahora(), ms, fin }; });
  }
  function vista(cual, i = null) { if (cual === 'cerca') return volar(1, i ?? enFrente()); return volar(0, i).then(() => { S.reposo = ahora(); }); }
  /** Girar hasta pararse en la posición `a`; u = velocidad con la que ya va. */
  function parate(a, u = S.vel) {
    S.asoman = null; if (S.quieto) { S.giro = a; cambia(); llegar(); return; } if (a !== S.giro) S.hacia = a > S.giro ? 1 : -1; S.vel = u; S.meta = a; if (S.v > .5) precarga(1, mod(a, S.secs.length));
  }
  function ir(i) { i = entre(i, 0, S.secs.length - 1); if (S.v < .5) return volar(1, i); parate(cercana(i)); return Promise.resolve(); }
  function paso(d) { if (S.fiesta || S.vuelo) return; S.reposo = ahora(); parate(Math.round(S.meta ?? S.giro) + d); }
  function llegar() {
    if (!vivo) return; precarga(S.v, null); ponMando(); ponFlechas(); S.m = medidas(S.v, S.M, S.W, S.H, S.margen);
    const i = enFrente(), n = S.est.zonas.length, cerca = S.v > .5; if (S.mirada !== i) S.mirada = cerca ? i : -1; const
      t = cerca ? texto(S.secs[i]) : op.nombreZona?.(-1) ?? `El planeta entero. ${n} ${n === 1 ? 'tierra despierta' : 'tierras despiertas'}.`;
    if (C.voz.textContent !== t) C.voz.textContent = t;
    if (cerca) olvidaSuelos(true, false); else { C.olvida(); olvidaSuelos(false, true); } S.sucio = true; manos.botones();
    if (creado) op.alCambiar?.({ vista: cerca ? 'cerca' : 'entero', zona: i, sector: { ...S.secs[i] } });
  }
  /** Apunta el toque; si esa cosa hace algo suyo, dura más que el saltito. */
  function toca(donde, clave) { S.toques.set(donde, ahora()); S.hacen ??= new Set(); if (clave && (clave === 'g/lumi' || queHace(clave.replace(/--\w+$/, '')))) S.hacen.add(donde); }
  function tocar(q) {
    if (!q) return; if (q.tipo === 'zona') { op.alTocar?.(q); if (S.v < .5) volar(1, q.zona); else ir(q.zona); return; }
    const k = { edificio: '|ed', cosa: '|' + q.n, mascota: '|m', buzon: '|bz', lumi: '|lumi', candado: '|cd' }[q.tipo]; if (S.decorando && !manos.cerrada(q.zona) && ['cosa', 'suelo', 'tira', 'edificio'].includes(q.tipo)) { op.alTocar?.(q); return; } if (k && !S.quieto) toca(q.zona + k, q.tipo === 'cosa' ? claveCosa(S.secs[q.zona].cosas.find((c) => c.n === q.n)) : q.tipo === 'mascota' ? clavePieza(q.pieza, 'm') : q.tipo === 'lumi' ? 'g/lumi' : q.tipo === 'edificio' ? claveEdificio(S.secs[q.zona]) : '');
    if (q.tipo === 'cielo' && !S.quieto) toca('cielo|s/' + q.cosa, 's/' + q.cosa); suena(q.tipo === 'corazon' ? 'latido' : q.tipo === 'cielo' || q.tipo === 'lumi' ? 'cielo' : 'tocar'); op.alTocar?.(q);
    S.sucio = true;
  }

  // ───────── crecer. Cada celebración se puede saltar tocando o con Esc, y siempre acaba igual.
  // En el juego los cambios llegan por la red cuando quieren: las celebraciones van en fila y un estado nuevo espera a que acaben.
  let fila = Promise.resolve(), enFila = 0, porPoner = null;
  function aLaFila(f) {
    enFila++; const p = fila.then(() => (vivo ? f() : null)); fila = p.catch(() => {}).then(() => { if (!--enFila && porPoner && vivo) { const e = porPoner; porPoner = null; ponEstado(e); } }); return p;
  }
  function saltar() { if (S.fiesta) S.fiesta.t0 = -1e9; if (S.energia) S.energia.t0 = -1e9; }
  const celebra = (i, guion, mas = {}) => promesa((fin) => { S.fiesta = { i, guion, t0: ahora(), t: 0, fin, ...mas }; });
  const abrirZona = (z, o) => aLaFila(() => abrir(z, o)), mejorar = (i) => aLaFila(() => crecer(i)), repetir = (i) => (enFila ? Promise.resolve() : aLaFila(() => otraVez(i)));
  async function abrir(z, { alejar = true } = {}) {
    const i = S.est.zonas.length; if (i >= S.est.tope) return;
    const nueva = normal({ zonas: [z] }).zonas[0], duerme = S.secs[i]?.id ?? 'luna', brillo = zona(nueva.id).col.brillo;
    ficha('t/' + nueva.id, 6); ficha(claveEdificio(nueva), 6); await volar(1, i, S.v < .5 ? 1500 : 900); if (!vivo) return; S.est.zonas.push(nueva);
    S.est.siguiente = z.siguiente ?? null; S.est.energia = 0; S.secs[i] = { ...nueva, i, abierta: true, w: 1 }; pesos(); cambia();
    if (S.quieto) { S.nivel = 0; rehacer(); llegar(); return; }
    suena('abrir'); op.alCelebrar?.({ tipo: 'abrir', zona: i, id: nueva.id }); nivelA = { de: S.nivel, a: 0, t0: ahora(), ms: 1500 };
    await celebra(i, fiestas.abrir(brillo), { duerme }); llegar(); if (!vivo || sectores(S.est.zonas.length, S.est.tope) <= S.secs.length) return;
    const s = dormido(S.secs.length, alejar ? .001 : 1); S.secs.push(s); pesos(); cambia(); if (!alejar) { llegar(); return; }   // y sale un trozo nuevo de tierra dormida: el planeta es más grande
    const ida = volar(0, i, 1500); await new Promise((r) => setTimeout(r, 900));
    await Promise.all([ida, promesa((fin) => { S.crece = { s, t0: ahora(), ms: 1300, fin }; })]); S.reposo = ahora(); cambia(); llegar();
  }
  /** Sin celebración, para ver el curso entero en unos segundos: abre una tierra o hace crecer un edificio, y el planeta se estira. Solo con el planeta entero a la vista. */
  function deprisa(p, ms = 420) {
    if (p.mejora !== undefined) { const s = S.secs[p.mejora]; if (s?.abierta && s.etapa < 3) { S.est.zonas[p.mejora].etapa = ++s.etapa; cambia(); } return Promise.resolve(); }
    const i = S.est.zonas.length; if (i >= S.est.tope) return Promise.resolve(); const nueva = normal({ zonas: [p] }).zonas[0]; S.est.zonas.push(nueva); S.est.siguiente = p.siguiente ?? null; S.crece?.fin(); S.crece = null;
    if (S.quieto || S.v > 0 || sectores(i + 1, S.est.tope) <= S.secs.length) { rehacer(); cambia(); return Promise.resolve(); }
    S.secs[i] = { ...nueva, i, abierta: true, w: 1 }; const s = dormido(S.secs.length, .001); S.secs.push(s); pesos(); cambia(); return promesa((fin) => { S.crece = { s, t0: ahora(), ms, fin }; });
  }
  async function crecer(i) {
    const s = S.secs[i]; if (!s?.abierta || s.etapa >= 3) return; const de = s.etapa; ficha(`ed/${s.id}-${de + 1}`, 6);
    await volar(1, i, S.v < .5 ? 1300 : 800); if (!vivo) return; S.est.zonas[i].etapa = s.etapa = de + 1; cambia(); if (S.quieto) { llegar(); return; }
    suena('mejorar'); op.alCelebrar?.({ tipo: 'mejorar', zona: i, id: s.id, etapa: de + 1 });
    await celebra(i, fiestas.mejorar(zona(s.id).col.brillo, de, de + 1, 99)); llegar();
  }
  /** Volver a ver la última celebración de una zona, sin cambiar nada. */
  async function otraVez(i) {
    const s = S.secs[i]; if (!s?.abierta || S.quieto) return; const c = zona(s.id).col.brillo;
    if (s.etapa > 1) ficha(`ed/${s.id}-${s.etapa - 1}`, 6); await volar(1, i, S.v < .5 ? 1300 : 800); if (!vivo) return;
    await celebra(i, s.etapa > 1 ? fiestas.mejorar(c, s.etapa - 1, s.etapa, 99) : fiestas.abrir(c), s.etapa > 1 ? {} : { duerme: 'luna' });
    llegar();
  }
  function darEnergia(a) {
    a = entre(a, 0, 1); if (S.quieto) { S.nivel = S.est.energia = a; S.sucio = true; return Promise.resolve(); } S.energia?.fin(); suena('energia');
    return promesa((fin) => { S.energia = { de: S.nivel, a, t0: ahora(), t: 0, fin }; });
  }
  /** Pone (o quita, con null) la cosa número j de una tierra, donde estaba la de ese número o en el sitio que tenía antes. */
  function poner(z, j, pieza) {
    const s = S.secs[z]; if (!s?.abierta) return; const l = s.cosas.filter((c) => c.n !== j), era = s.cosas.find((c) => c.n === j), [c] = pieza ? deSitios([...Array(j).fill(null), pieza], !!s.casa) : []; ponCosas(z, c ? [...l, era ? { ...era, id: c.id, c: c.c } : c] : l); if (pieza) sueltaAhi(z, j); else suena('quitar');
  }
  /** Algo nuevo en el cielo: llega volando y se queda dando vueltas. */
  function nuevoEnCielo(c) {
    c = c.replace(/^s-/, ''); if (S.est.cielo.includes(c)) return; S.est.cielo.push(c); ficha(c === 'anillo' ? 'nucleo' : 's/' + c, 6); if (!S.quieto) S.llega = { c, t0: ahora() }; cambia();
  }
  /** Dónde cae, en la caja, el punto que está a `x` (px con k = 1) del centro de la zona y a `alto` px de pantalla del suelo. `a`: lo girado que está. */
  function lugar(i, x = 0, alto = 0) {
    const m = S.m; if (!m || !S.secs[i]) return null; const a = m.alfa * (cercana(i) - S.giro) + x * m.k / m.R, r = m.R + alto; return { x: m.cx + Math.sin(a) * r, y: m.cy - Math.cos(a) * r, a };
  }
  /** Cambia algo de una zona sin celebrarlo: la casa, la mascota, lo que flota en su aire o sus cosas. Lo que cambia da un saltito. */
  function ponZona(i, d) {
    const s = S.secs[i]; if (!s?.abierta) return; d = structuredClone(d); if (!d.cosas && d.sitios) d.cosas = deSitios(d.sitios, !!(d.casa ?? s.casa)); delete d.sitios;
    const salta = [d.casa && d.casa !== s.casa && 'ed', d.mascota && d.mascota !== s.mascota && 'm', d.buzon && d.buzon !== s.buzon && 'bz', ...(d.cosas ?? []).filter((c) => { const a = s.cosas.find((q) => q.n === c.n); return !a || a.id !== c.id || a.c !== (c.c ?? null); }).map((c) => c.n)].filter((x) => x !== false && x !== null && x !== undefined);
    if (d.cosas) ponCosas(i, d.cosas); delete d.cosas; Object.assign(S.est.zonas[i], d); Object.assign(s, d); if (d.casa) ficha(claveEdificio(s), 6); if (d.mascota) ficha(clavePieza(d.mascota, 'm'), 6);
    if (!S.quieto) for (const k of salta) S.toques.set(`${i}|${k}`, ahora()); S.sucio = true; manos.botones();
  }
  function ponEstado(e) {
    if (enFila) { porPoner = e; return; } if (e.huecos) S.huecos = e.huecos; const h = S.est.hora; S.est = normal(e); if (e.hora === undefined) S.est.hora = h; S.nivel = S.est.energia; S.luz = luzDe(S.est.hora ?? horaDe());
    if (S.asoman) S.asoman = new Map(); rehacer(); cambia(); if (S.W) llegar();
  }

  /** Los mandos también respetan lo que tape la página por cada lado. */
  function ponMargen() { for (const k of ['arr', 'aba', 'izq', 'der', 'pie']) caja.style.setProperty(`--pl-${k}`, `${S.margen[k]}px`); }
  /** Las flechas, lo más abajo que se pueda sin tapar ningún sitio de la zona de delante (en una caja baja, o con las esquinas ocupadas, suben al cielo). */
  function ponFlechas() {
    const g = S.margen, m = medir1(), x0 = g.izq + 8, abajo = S.H - g.aba - g.pie - 60, techo = g.arr + 64;
    const cajas = [[-168, 12], [-150, 45], [-165, 85], [-120, 70]].map(([lx, lf]) => {                   // las cosas de la izquierda: a la derecha es igual, del revés
      const a = angulo(m, lx), r = m.R + alturaDeFondo(lf) * m.s, h = 52 * m.d, w = 20 * m.d, sen = Math.sin(a), cos = Math.cos(a);
      const px = [-w, w].flatMap((u) => [r, r + h].map((q) => [m.cx + sen * q + cos * u, m.cy - cos * q + sen * u]));
      return [0, 1].map((e) => [Math.min(...px.map((p) => p[e])), Math.max(...px.map((p) => p[e]))]);
    });
    const tapa = (y) => cajas.reduce((n, [[a, b], [c, d]]) => n + Math.max(0, Math.min(b, x0 + 48) - Math.max(a, x0)) * Math.max(0, Math.min(d, y + 48) - Math.max(c, y)), 0);
    let y = abajo, menos = Infinity; for (let q = abajo; q >= techo; q -= 6) { const n = tapa(q); if (n < menos - 1) { menos = n; y = q; } if (n < 130) break; }
    caja.style.setProperty('--pl-flecha', `${Math.round(y)}px`);
  }

  // ───────── arranque y final (mientras se crea no se avisa de nada: quien lo crea aún no tiene el planeta en la mano)
  let creado = false; queueMicrotask(() => { creado = true; });
  ponMargen(); rehacer(); S.giro = S.secs[entre(op.zona ?? 0, 0, S.secs.length - 1)].pos;
  const manos = crearManos(S, caja, C, {
    visibles: ven, dondeCandado: (q) => P.dondeCandado(q), dondeLuna: () => P.dondeLuna(S.m), enFrente, cercana, texto, nombrePieza, paso, vista, tocar, saltar, parate
  });
  const dejaDeOir = alLlegar((clave, arreglado) => { if (arreglado) cambia(); S.sucio = true; }), ob = new ResizeObserver(() => { medir(); }),
    ojo = new IntersectionObserver((e) => {
    visto = e.at(-1).isIntersecting; S.sucio = true;
  });
  ob.observe(caja); ojo.observe(caja); setTimeout(() => { S.sucio = true; }, 950); medir(); if (S.W) llegar(); id = requestAnimationFrame(tic);
  return {
    ir, paso, vista, abrirZona, mejorar, repetir, darEnergia, poner, ponEstado, saltar,
    hora(h) { S.est.hora = h; S.luz = luzDe(h ?? horaDe()); S.sucio = true; },
/** Modo de decorar. Sin `permisos`, la tierra de delante se enciende igual (el jardín propio, la pizarra). */
    decorar(si) { if (S.decorando === !!si) return; S.decorando = !!si; if (!si) { mano(null); S.puesta = null; } S.mirada = S.v > .5 ? enFrente() : -1; caja.classList.toggle('es-decorando', !!si); cambia(); manos.botones(); },
    permisos(fn) { S.permisos = fn ?? null; cambia(); manos.botones(); }, mano, elige, suelo, suelta: sueltaAhi, ponCosas, donde, pie,
    /** El candado de una tierra se menea. */
    menea(i) { if (!S.quieto) S.toques.set(`${i}|cd`, ahora()); S.sucio = true; },
    nuevoEnCielo, lugar, deprisa, ponZona, dondeLuna: () => S.m && P.dondeLuna(S.m),
    /** Una foto del planeta entero, de `lado` px: el planeta visto desde la luna o en la tarjeta de un día. */
    foto(lado, d = 2) { const c = lienzo(lado * d, lado * d); reparte(Infinity); S.m1 ??= medir1(); P.en(c.getContext('2d'), d, medidas(0, S.M, lado, lado, { arr: 0, aba: 0, izq: 0, der: 0 }), 'high'); P.foto(); return c; },
    /** Un saltito: 'ed' (el edificio), 'm' (la mascota), 'bz' (el buzón) o el número de una cosa. */
    saltito(i, que) { if (!S.quieto) S.toques.set(`${i}|${que}`, ahora()); S.sucio = true; },
    margen(g) { Object.assign(S.margen, g); ponMargen(); cieloDe = ''; cambia(); if (S.W) llegar(); },
    pausa() { enPausa = true; }, sigue() { enPausa = false; S.sucio = true; }, calidad(c) { S.finura = c; medir(); },
    get estado() { return structuredClone(S.est); }, get zona() { return enFrente(); }, cosasDe: (i) => S.secs[i]?.cosas ?? [], get esCerca() { return S.v > .5; }, get ocupado() { return ocupado(); },
    destruir() {
      if (!vivo) return; vivo = false; cancelAnimationFrame(id); clearTimeout(luego); ob.disconnect(); ojo.disconnect(); dejaDeOir(); manos.fuera(); C.olvida();
      S.vuelo?.fin(); S.fiesta?.fin(); S.energia?.fin(); olvidaSuelos(); olvidar(); dejar(); caja.replaceChildren(); caja.classList.remove('planeta'); delete caja.dataset.vista;
    },
    memoria: () => ({
      guardado: { ...memoria(), suelos: pesoSuelos() }, aLaVista: C.pesa(), nodos: caja.querySelectorAll('*').length, densidad: S.D, finura: S.finura
    }),
    cuentas: () => ({ ...cuentas }), ceroCuentas() { Object.assign(cuentas, { fotos: 0, ms: 0, peor: 0, laminas: 0 }); },
    /** Solo para capturas y pruebas: parar el reloj y colocar la vista o una celebración en un instante. */
    prueba: {
      reloj(ms) { congelado = ms; S.sucio = true; },
      vista(v, g = S.giro) { S.v = v; S.giro = g; S.vuelo = S.meta = null; S.vel = 0; if (v <= 0 || v >= 1) llegar(); else ponMando(); S.sucio = true; },
      fiesta(tipo, i, t, datos = {}) {
        const s = S.secs[i], abre = tipo === 'abrir',
          guion = abre ? fiestas.abrir(zona(datos.id).col.brillo) : fiestas.mejorar(zona(s.id).col.brillo, s.etapa, s.etapa + 1, 99);
        if (abre) S.secs[i] = { ...normal({ zonas: [datos] }).zonas[0], i, abierta: true, w: 1 }; else s.etapa++; pesos();
        S.fiesta = { i, guion, t0: ahora() - t * 1000, t, fin() {}, duerme: abre ? s.id : null }; cambia();
      },
      nivel(n) { S.nivel = S.est.energia = n; S.sucio = true; },
      energia(t, de, a) { S.energia = { de, a, t0: ahora() - t * 2200, t, fin() {} }; S.nivel = lerp(de, a, suave((t - .42) / .5)); S.sucio = true; },
      brota(w) { const s = dormido(S.secs.length, w); S.secs.push(s); S.crece = { s, t0: 1e15, ms: 1, fin() {} }; pesos(); cambia(); }, escena: S,
      que: manos.que, pinta: () => pinta(ahora()),
    },
  };
}
export { ZONAS };
