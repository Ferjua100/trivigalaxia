// LAS ÓRDENES EN EL ORDENADOR (docs/ROYALE.md §6): se hacen aquí al momento, para que el juego vaya como en origen, y viajan con la partida hasta que el servidor las repite.
// Si una no ha llegado (sin red, pestaña cerrada), sigue apuntada con la partida y va con la siguiente. El servidor las cuenta por su número: dos veces la misma es una.
import { crearCaja } from './caja.js';
import { crearCobros } from './cobros.js';
import { DEL_SERVIDOR, corre, ponOrdenes, ponSuyo, suyo } from './ordenes.js';
import { entrar } from './entrar.js';
import { momento } from './hora-y-azar.js';
import { puente } from './puente.js';

const SUELTA = { ahora: null, semilla: 'suelta', hechas: 0, mates: 0, estado: { saldo: 0, profe: false, dia: null, hoy: 0, web: 1500, debe: 0, ultima: 0, bien: 0, pagos: {} } };
const cuenta = puente.cuenta ?? SUELTA, MATES_MAX = 300, VIAJAN = { ordenes: 200, letras: 900_000 }, NO_VIAJAN = new Set([...DEL_SERVIDOR, 'wallet']);
if (cuenta.ahora) momento.desfase += cuenta.ahora - Date.now();

let ordenes = [], mates = [], dentro = false, numero = cuenta.hechas, cuentas = cuenta.mates, ctx = null, reloj = 0;
const estado = structuredClone(cuenta.estado);
export const saldo = () => estado.saldo;

/** La partida, sección a sección, en texto: para saber qué ha cambiado y mandar solo eso. */
const foto = (save) => new Map(Object.entries(save).filter(([k]) => !NO_VIAJAN.has(k)).map(([k, v]) => [k, JSON.stringify(v)]));
const suyoEnTexto = (save) => JSON.stringify(suyo(save));

/**
 * Lo que viaja: la partida, las órdenes que faltan (cada una, con lo que era distinto antes de hacerla) y las cuentas contestadas.
 * Tras un rato largo sin red pueden no caber todas: van las primeras, y el resto con el envío siguiente (contestado()).
 */
export function sobre(texto) {
  const ahora = ordenes.length ? foto(JSON.parse(texto)) : null;
  const trozos = [];
  let letras = texto.length;
  for (const { antes, ...o } of ordenes) {
    const distinto = [...antes].filter(([k, v]) => ahora.get(k) !== v).map(([k, v]) => `${JSON.stringify(k)}:${v}`);
    const sobran = [...ahora.keys()].filter((k) => !antes.has(k));
    const trozo = `${JSON.stringify({ ...o, sobran }).slice(0, -1)},"antes":{${distinto.join(',')}}}`;
    letras += trozo.length;
    if (trozos.length && (trozos.length >= VIAJAN.ordenes || letras > VIAJAN.letras)) break;
    trozos.push(trozo);
  }
  return `{"save":${texto},"ordenes":[${trozos.join(',')}],"mates":${JSON.stringify(mates)}}`;
}

function pronto() { clearTimeout(reloj); reloj = setTimeout(() => { ctx.store.saveNow().then(() => puente.enviar()); }, 1200); }

function aparte(nombre, args, hace) {
  if (dentro) return hace();                       // una dentro de otra: va con la de fuera
  if (estado.profe) { ctx.caja.abre(); return hace(); }      // la de un profe no se guarda: no hay nada que mandar, y sus monedas son de muestra
  const save = ctx.store.get(), t = Date.now(), n = numero + 1, antes = foto(save), mio = suyoEnTexto(save), pagos = JSON.stringify(estado);
  dentro = true;
  let r;
  try { ctx.caja.abre(); r = corre({ t, dado: `${cuenta.semilla}:${n}` }, hace); } finally { dentro = false; }
  const esEncargo = nombre === 'encargo';          // siempre viaja, aunque no dé nada: si no, el servidor seguiría esperándolo
  if (!esEncargo && !ctx.caja.movimientos.length && suyoEnTexto(ctx.store.get()) === mio && JSON.stringify(estado) === pagos) return r;      // no ha movido nada: no hay nada que contar
  numero = n;
  ordenes.push({ n, nombre, args: JSON.parse(JSON.stringify((esEncargo ? [{ id: args[0].id }, args[1]] : args).map((x) => x ?? null))), t, antes });
  pronto();
  return r;
}

/** Ha contestado el servidor. `cuenta`: por qué orden va y cómo queda el monedero · `corrige`: lo suyo, si no era lo mismo que lo nuestro. */
function contestado({ cuenta: c, corrige }) {
  if (!c) return;
  ajusta(c, corrige);
  ctx.enLinea.llegan(c.encargos);
}
function ajusta(c, corrige) {
  ordenes = ordenes.filter((o) => o.n > c.hechas); mates = mates.filter((m) => m.m > c.mates);
  if (ordenes.length) pronto();                    // las que no han cabido, o lo hecho mientras contestaba
  if (ordenes.length || dentro) return;            // ya hay algo más nuestro en marcha: se ajusta con la siguiente
  for (const k of Object.keys(estado)) delete estado[k];
  Object.assign(estado, c.estado, { bien: c.estado.bien + mates.filter((m) => m.ok).length });
  const s = ctx.store.get(), otro = s.wallet?.gold !== estado.saldo;
  if (corrige) { console.warn('[royale] manda lo del servidor'); ctx.store.corregido = (ctx.store.corregido || 0) + 1; }
  if (!corrige && !otro) return;
  ctx.store.update((x) => { if (corrige) ponSuyo(x, corrige); x.wallet = { gold: estado.saldo, gems: 0 }; });
  if (otro) ctx.bus.emit('wallet:changed', { gold: estado.saldo, gems: 0, delta: { gold: 0, gems: 0 }, source: 'cuenta' });
}

/** La partida, mandada y repetida por el servidor, con 4 segundos como mucho: si hay algo sin llegar, el servidor dirá lo que sabe. */
async function alDia() {
  if (estado.profe) return;
  await ctx.store.saveNow();
  const manda = async () => { await puente.enviar(); await puente.enviar(); };      // dos: si ya había un envío en marcha, el primero es ese
  await Promise.race([manda(), new Promise((sigue) => { setTimeout(sigue, 4000); })]);
}

/** Antes de crear las piezas del juego: la caja, que usa el monedero. */
export function ponCaja(c) {
  ctx = c; ctx.caja = crearCaja(ctx, estado);
  ctx.store.get().wallet = { gold: estado.saldo, gems: 0 };
}
/** Con todas puestas: cada orden, por aquí. */
export function ponPedidos() {
  ponOrdenes(ctx, aparte);
  ctx.bus.on('math:answered', ({ question, answer, correct, ms }) => {
    mates.push({ m: ++cuentas, k: String(question?.factKey ?? '').slice(0, 60), d: answer == null ? null : String(answer).slice(0, 20), ok: correct === true, ms: Math.min(600_000, Math.round(ms) || 0) });
    if (mates.length > MATES_MAX) mates.shift();
    if (correct) estado.bien += 1;
  });
  // En línea, empezar una batalla, dejarla a medias y el curso nuevo los apunta el servidor: aquí solo llegan con su encargo
  const { applySeason } = ctx.onlineRoad;
  ctx.onlineRoad.applySeason = (curso) => (dentro ? applySeason(curso) : { reset: false });
  ctx.eventChallenge.battleStarted = () => {};
  entrar.antes = alDia;
  entrar.porQue = (sala) => ctx.enLinea.porQueNoEntra(sala);
  entrar.avisa = (texto) => ctx.ui.toast?.show(texto, { icon: '🃏', type: 'warn', duration: 7000 });
  ctx.enLinea = crearCobros({ ctx, primeros: cuenta.encargos });
  // lo de otras veces, con la primera pantalla ya puesta
  const alEmpezar = () => setTimeout(() => ctx.enLinea.arranca(), 1500);
  if (document.readyState === 'complete') alEmpezar(); else addEventListener('load', alEmpezar, { once: true });
  return { contestado, faltan: () => ordenes.length };
}
