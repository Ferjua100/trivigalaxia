// Eventos 2.0: piezas de interfaz compartidas (ficha del evento, pastilla «+N copos») y el aviso de fichas ganadas.
//   tokenIcon(tok)                       dibujo de la ficha (si la imagen falla, su emoji)
//   tokenWord(tok, n)                    «copo» / «copos»
//   tokenPill(ctx, eventId, n)           pastilla de premio «N copos» (misma forma que las de oro/gemas)
//   installTokenFeed(ctx)                escucha events:tokens: en combate las suma (takeTokenGains las enseña en los
//                                        resultados); fuera del combate, un aviso agrupado «+N copos».
import { h, imgWithFallback } from './dom.js';

const BATTLE_SCREENS = new Set(['battle', 'onlineBattle', 'touchdownBattle']);

export const tokenWord = (tok, n) => (Number(n) === 1 ? (tok?.name || 'ficha') : (tok?.plural || 'fichas'));
export function tokenIcon(tok, className = '') {
  return imgWithFallback(tok?.icon || null, { emoji: tok?.emoji || '🎉', color: 'transparent', className: `evt-ic ${className}`.trim(), alt: '' });
}
export function tokenPill(ctx, eventId, n, { small = false, plus = false } = {}) {
  let tok = null; try { tok = ctx.events?.tokenDef?.(eventId) || null; } catch { tok = null; }
  return h(`span.reward-pill.rp-evtoken${small ? '.is-small' : ''}`, { title: `Fichas del evento: ${tok?.plural || 'fichas'}`, dataset: { tokens: String(n) } },
    tokenIcon(tok), h('span', {}, `${plus ? '+' : ''}${n} ${tokenWord(tok, n)}`));
}

const feed = { installed: false, battle: {}, loose: {}, timer: null };

/** Fichas ganadas durante el combate que acaba de terminar: [{ eventId, gained, tok }] (y se vacía). */
export function takeTokenGains(ctx) {
  const out = [];
  for (const [eventId, gained] of Object.entries(feed.battle)) {
    if (!(gained > 0)) continue;
    let tok = null; try { tok = ctx.events?.tokenDef?.(eventId) || null; } catch { tok = null; }
    out.push({ eventId, gained, tok });
  }
  feed.battle = {};
  return out;
}

export function installTokenFeed(ctx) {
  if (feed.installed) return;
  feed.installed = true;
  const flush = () => {
    feed.timer = null;
    const list = Object.entries(feed.loose); feed.loose = {};
    for (const [eventId, gained] of list) {
      if (!(gained > 0)) continue;
      let tok = null; let ev = null;
      try { tok = ctx.events?.tokenDef?.(eventId) || null; ev = ctx.events?.get?.(eventId) || null; } catch { /* nada */ }
      try { ctx.ui?.toast?.show?.(`+${gained} ${tokenWord(tok, gained)}${ev?.name ? ` · ${ev.name}` : ''}`, { icon: tok?.emoji || '🎉', type: 'reward', duration: 2600 }); } catch { /* sin UI */ }
    }
  };
  try {
    ctx.bus.on('events:tokens', (p) => {
      const n = Number(p?.gained) || 0;
      if (!p?.eventId || n <= 0) return;
      const cur = ctx.router?.current;
      // Las del desafío online se enseñan en su cuadro de resultados; las del combate, en los premios de la batalla.
      if (p.kind === 'challenge') return;
      if (BATTLE_SCREENS.has(cur)) { feed.battle[p.eventId] = (feed.battle[p.eventId] || 0) + n; return; }
      feed.loose[p.eventId] = (feed.loose[p.eventId] || 0) + n;
      clearTimeout(feed.timer);
      feed.timer = setTimeout(flush, 1400);
    });
    // Un combate nuevo empieza de cero (lo que no se llegó a enseñar ya está sumado en el evento).
    ctx.bus.on('ui:navigate', (p) => { if (BATTLE_SCREENS.has(p?.screen)) feed.battle = {}; });
  } catch { /* sin bus */ }
}
