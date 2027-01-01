// API de efectos cosméticos para el resto de la interfaz (colección, revelaciones, combate, resultados).
//   playPreview(el, id | def, opts?) → { done, skip(), stop() }   Vista previa de un efecto de victoria, celebración o emote.
//   playVictoryEffect / playCelebration / popSticker / renderEmoteSticker / renderTitleRibbon / renderCardFrameLayer
import { registerFxLibrary, prefersReducedMotion } from './fxCore.js';
import { playVictoryEffect, victoryModuleFor, VICTORY_IDS } from './victoryEffects.js';
import { playCelebration, celebrationModuleFor, CELEBRATION_IDS } from './celebrations.js';
import { playEmotePreview, renderEmoteSticker, popSticker, emoteArt } from './emotes.js';
import { renderTitleRibbon, titleText, pickOpponentTitle } from './titles.js';
import { renderCardFrameLayer, cardFrameAnims, cardFrameOverlay } from './cardFrames.js';
import { playScoreEffect, scoreEffectSprites, scoreEffectFrame } from './tdScoreEffects.js';

export { playVictoryEffect, playCelebration, playEmotePreview, renderEmoteSticker, popSticker, emoteArt, renderTitleRibbon, titleText, pickOpponentTitle,
  renderCardFrameLayer, cardFrameAnims, cardFrameOverlay, victoryModuleFor, celebrationModuleFor, VICTORY_IDS, CELEBRATION_IDS, registerFxLibrary,
  playScoreEffect, scoreEffectSprites, scoreEffectFrame };

function contentOf(opts) {
  return opts.content || opts.ctx?.content || (typeof window !== 'undefined' ? window.__MR?.content : null) || null;
}
function avatarOf(ctx, content) {
  try {
    const def = ctx?.cosmetics?.equippedDef?.('avatar') || content?.cosmeticsById?.[ctx?.store?.get?.()?.profile?.avatar];
    return def ? { src: def.image || def.art?.[0]?.path || null, emoji: def.emoji || '🧒', color: def.data?.color || '#3a8dff' } : null;
  } catch { return null; }
}

/**
 * Vista previa de un cosmético animado dentro de `el` (un contenedor con tamaño; p. ej. 300×220).
 * opts: { ctx?, content?, reduced?, avatar?, onEnd? }. Devuelve { done, skip, stop }. Tipos sin animación → controlador vacío.
 * Con «reducir movimiento» el dibujo fijo del efecto se queda a la vista (no se desvanece) hasta que se pare o se repita.
 */
export function playPreview(el, idOrDef, opts = {}) {
  const content = contentOf(opts);
  registerFxLibrary(content);
  const def = typeof idOrDef === 'string' ? content?.cosmeticsById?.[idOrDef] : idOrDef;
  const ctx = opts.ctx || (typeof window !== 'undefined' ? window.__MR : null);
  let reduced = opts.reduced;
  if (reduced == null) { try { reduced = !!ctx?.store?.get?.()?.settings?.reducedMotion; } catch { reduced = false; } reduced = reduced || prefersReducedMotion(); }
  const play = (n) => { try { ctx?.audio?.play?.(n); } catch { /* sin audio */ } };
  const empty = { done: Promise.resolve('stopped'), skip() {}, stop() {} };
  if (!el || !def) return empty;
  if (def.type === 'victoryEffect') {
    const w = el.clientWidth || 300; const hh = el.clientHeight || 220;
    return playVictoryEffect(el, def, { reduced, holdReduced: true, play, anchors: { enemyKing: { x: w / 2, y: hh * 0.22 }, myKing: { x: w / 2, y: hh * 0.8 } }, onEnd: opts.onEnd, className: 'fx-preview' });
  }
  if (def.type === 'celebration') {
    const w = el.clientWidth || 300; const hh = el.clientHeight || 220;
    const size = Math.min(w, hh) * 0.3;
    let kingTower = null;
    try { kingTower = ctx?.cosmetics?.equippedDef?.('towerSkin')?.images?.king || null; } catch { /* nada */ }
    const deck = (() => { try { return (ctx?.decks?.getActive?.() || []).map((id) => content?.cardsById?.[id]).filter(Boolean); } catch { return []; } })();
    return playCelebration(el, def, {
      reduced, holdReduced: true, play, avatar: opts.avatar || avatarOf(ctx, content) || { emoji: '🧒' }, center: { x: w / 2, y: hh * 0.38 }, avatarSize: size,
      // Vista previa con «reducir movimiento»: el dibujo fijo de la celebración, grande y en el centro del recuadro.
      iconAt: reduced ? { x: w / 2, y: hh * 0.5, size: Math.min(w, hh) * 0.78 } : null,
      kingTower, deckSprites: deck.map((d) => ({ src: d.sprite || d.art, emoji: d.emoji, spell: d.type === 'spell' })),
      playerName: ctx?.store?.get?.()?.profile?.name || 'Tú', trophies: 30, frameColor: '#3a8dff', onEnd: opts.onEnd, className: 'fx-preview',
    });
  }
  if (def.type === 'emote') return playEmotePreview(el, def, { reduced, content });
  // 3.0: efecto de touchdown sobre un trozo de campo (colores del estadio actual si los hay).
  if (def.type === 'tdScoreEffect') {
    const st = content?.touchdown?.stadiums?.[0];
    const th = st?.theme || {};
    const w = el.clientWidth || 300; const hh = el.clientHeight || 220;
    return playScoreEffect(el, def, { reduced, holdReduced: true, play, field: true, fieldColors: { turf: th.turf, turfDark: th.turfDark, endZone: th.endZone?.[1], line: th.lines },
      iconAt: reduced ? { x: w / 2, y: hh * 0.5, size: Math.min(w, hh) * 0.7 } : null, onEnd: opts.onEnd, className: 'fx-preview' });
  }
  return empty;
}
