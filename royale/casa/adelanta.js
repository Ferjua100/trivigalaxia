// Carga por partes (docs/ROYALE.md §5): cada dibujo se pide cuando se va a ver, y lo de la próxima batalla, mientras se está en el menú.
// El juego ya los pide según salen. Aquí está lo que le falta para un colegio con la wifi justa: que al empezar no salgan cartas en blanco y que la música espere.
import { puente } from './puente.js';

const ESPERA_MAX = 5000, A_LA_VEZ = 4, SIN_PRISA = 1200;
const pedidos = new Map();      // dirección → promesa: está (o no va a estar)
const cola = []; let yendo = 0;
function sigue() {
  while (yendo < A_LA_VEZ && cola.length) { yendo++; cola.shift()(() => { yendo--; sigue(); }); }
}
/** Trae un dibujo a la caché del navegador. `ya`: delante de lo que esperaba. */
function trae(src, ya) {
  if (!src) return null;
  if (!pedidos.has(src)) {
    pedidos.set(src, new Promise((listo) => {
      const va = (hecho) => { const i = new Image(); i.fetchPriority = ya ? 'high' : 'low'; i.onload = i.onerror = () => { hecho(); listo(); }; i.src = src; };
      if (ya) va(() => {}); else cola.push(va);
    }));
    sigue();
  }
  return pedidos.get(src);
}

const arenaDe = (ctx, id) => ctx.content.arenasById?.[id] ?? ctx.arenas?.current?.() ?? null;
const torre = (def, id) => [def?.images?.king ?? (id && `assets/towers/${id}_king.webp`), def?.images?.princess ?? (id && `assets/towers/${id}_princess.webp`)];
/** Lo que hay que tener para empezar: el campo, las torres, quien vive en ellas y el mazo propio, en carta y en muñeco. */
function imprescindible(ctx, params = {}, touchdown = false) {
  const { content } = ctx, arena = arenaDe(ctx, params.arenaId), mazo = params.playerDeck ?? ctx.decks?.getActive?.() ?? [], campo = ctx.cosmetics?.equippedDef?.('battlefield'), tropa = ctx.towerTroops?.def?.(ctx.towerTroops.selected()), mia = ctx.cosmetics?.equippedDef?.('towerSkin');
  return [...(touchdown ? [] : [campo?.image && campo.unlock?.type !== 'default' ? campo.image : arena?.field, ...torre(mia, mia?.id), ...torre(null, arena?.towerSkin), tropa?.front, tropa?.back]),
    ...mazo.flatMap((id) => { const c = content.cardsById?.[id]; return [c?.art, c?.spriteBack ?? c?.sprite]; })].filter(Boolean);
}
/** Y lo que puede sacar el rival, en cuanto lo nuestro está. */
const delRival = (ctx, params = {}) => (params.opponentDeck ?? params.enemyDeck ?? arenaDe(ctx, params.arenaId)?.aiDeckPool ?? []).map((id) => ctx.content.cardsById?.[id]?.sprite).filter(Boolean);

/** Con la red lenta: que se sepa a qué se espera. */
function avisa(esta) {
  setTimeout(() => {
    if (faltando !== esta) return;
    const cartel = Object.assign(document.createElement('div'), { className: 'casa-espera', role: 'status', textContent: 'Preparando el campo…' });
    document.body.append(cartel); esta.then(() => cartel.remove());
  }, 500);
}

let faltando = null;      // la promesa de lo que falta para empezar, o null
/** ¿Hay que esperar? Lo mira el combate en cada paso, como si hubiera una ventana abierta (casa/arranque.js). */
export const esperando = () => faltando !== null;
/** La música es lo que más pesa (1,3 MB): la última, y sin quitarle sitio a nada. Si tarda, el juego ya sabe tocar la suya. */
export const musica = async (url) => { await faltando; return fetch(url, { priority: 'low' }); };

/** Un dibujo que se pide al acercarse a él. El navegador, por su cuenta, pide a varias pantallas de distancia: en Arenas eran 20 MB. */
let vigia = null;
export function alAcercarse(el, poner) {
  vigia ??= new IntersectionObserver((lista) => { for (const { isIntersecting, target } of lista) if (isIntersecting) { vigia.unobserve(target); target.__pon?.(); delete target.__pon; } }, { rootMargin: '300px', scrollMargin: '300px' });
  el.__pon = poner; vigia.observe(el);
}

export function adelanta(ctx) {
  let reloj = 0;
  ctx.bus.on('ui:navigate', ({ screen, params, inPlace }) => {
    if (inPlace) return;
    clearTimeout(reloj); cola.length = 0;
    if (screen === 'battle' || screen === 'touchdownBattle') {
      const todo = Promise.all(imprescindible(ctx, params, screen !== 'battle').map((s) => trae(s, true))), esta = Promise.race([todo, new Promise((r) => { setTimeout(r, ESPERA_MAX); })]).then(() => { if (faltando === esta) faltando = null; });
      faltando = esta; avisa(esta);
      esta.then(() => { for (const s of delRival(ctx, params)) trae(s); });
    } else if (screen === 'home') {
      reloj = setTimeout(() => {
        const practica = ctx.tutorial?.rankedLocked?.() ? ctx.tutorial.battleParams(Math.max(0, ctx.tutorial.practiceIndex())) : {};
        for (const s of imprescindible(ctx, practica ?? {})) trae(s);
      }, SIN_PRISA);
    }
  });
  if (puente.pruebas) window.__adelanta = { pedidos, esperando };
}
