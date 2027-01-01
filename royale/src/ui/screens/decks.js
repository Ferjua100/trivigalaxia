// Alias de la antigua pantalla «Mis mazos»: ahora es la pestaña Mazos de Cartas (cardsDeck.js).
// `decks` { deckIndex, selectCardId } → `cards` { tab: 'decks', deckIndex, use }.
export default {
  id: 'decks',
  title: 'Mazos',
  showTopBar: true,
  showNav: true,
  redirect: (params = {}) => {
    const { selectCardId, ...rest } = params;
    return { id: 'cards', params: { ...rest, tab: 'decks', ...(selectCardId ? { use: selectCardId } : {}) } };
  },
  mount() { /* nunca se monta: el router sigue `redirect` */ },
};
