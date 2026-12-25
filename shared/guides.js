// Guías: los personajes que pueden salir en lugar de Lumi (docs/GUIAS.md). Aquí, lo que saben servidor y cliente: quiénes son y cómo se
// consiguen. El dibujo y las frases están en public/js/art/guias/. Ninguno da ventaja.
// No van en CATALOG (shared/catalog.js): entrarían en los cofres y en la oferta del día.

export const DEFAULT_GUIDE = 'lumi';
/** Temporada de Suspiro: días de juego ('MM-DD', hora de Madrid), los dos incluidos. Vuelve cada año. */
export const HALLOWEEN = Object.freeze({ from: '10-24', to: '11-08' });

/**
 * En el orden de la pantalla de guías: de lo que antes se consigue a lo que más tarda.
 * `obtain.type`: free · level · coins (price) · dailyStreak (value seguidos, o total) · maps · bosses · season. `hint` es la pista de la silueta;
 * `won`, por qué se tiene, al celebrarlo.
 */
export const GUIDES = Object.freeze([
  { id: 'lumi', name: 'Lumi', obtain: { type: 'free' }, hint: 'Te acompaña desde el principio' },
  { id: 'cometa', name: 'Cometa', obtain: { type: 'level', value: 10 }, hint: 'Se despierta cuando llegas al nivel 10', won: 'Por llegar al nivel 10' },
  { id: 'tuerca', name: 'Tuerca', obtain: { type: 'coins', price: 900 }, hint: 'Espera en la tienda: 900 monedas', won: 'De la tienda, con tus monedas' },
  { id: 'tinta', name: 'Tinta', obtain: { type: 'dailyStreak', value: 7, total: 20 }, hint: 'Haz el crucigrama del día 7 días seguidos, o 20 días en total', won: 'Por tus crucigramas del día' },
  { id: 'olmo', name: 'Olmo', obtain: { type: 'maps', value: 2 }, hint: 'Completa 2 mapas de crucigramas', won: 'Por completar 2 mapas de crucigramas' },
  { id: 'brasa', name: 'Brasa', obtain: { type: 'bosses', value: 3 }, hint: 'Vence a 3 jefes de la Campaña', won: 'Por vencer a 3 jefes de la Campaña' },
  { id: 'suspiro', name: 'Suspiro', obtain: { type: 'season' }, hint: 'Llega en Halloween', openHint: '¡Ya está aquí! Termina una partida y se viene contigo', won: 'Por jugar en Halloween' },
].map((guide) => Object.freeze({ ...guide, obtain: Object.freeze(guide.obtain) })));

export const findGuide = (id) => GUIDES.find((guide) => guide.id === id) ?? null;
/** El id, o el de Lumi si no se conoce (de una versión posterior, o sin valor). */
export const guideOrDefault = (id) => (findGuide(id) ? id : DEFAULT_GUIDE);
/** ¿Está abierta la temporada ese día de juego ('YYYY-MM-DD')? */
export const isHalloween = (day) => day.slice(5) >= HALLOWEEN.from && day.slice(5) <= HALLOWEEN.to;
