// Tienda: catálogo con el estado de cada cosa para el jugador, oferta del día y compras.
// Todo se paga con monedas o gemas del juego; cada compra es una transacción con su fila en
// `purchases` y su evento 'purchase'.
import { CHESTS, LEAGUES, POWERUPS, levelFromXp } from '../../shared/constants.js';
import { CATALOG, findItem } from '../../shared/catalog.js';
import { BIRDS_NAME } from '../../shared/birds/contrato.js';
import { CROSSWORD_MAPS } from '../../shared/crosswords.js';
import { errors } from '../lib/errors.js';
import { gameDay, msUntilNextGameDay } from '../lib/dates.js';
import { createRng } from '../lib/rng.js';
import { ACHIEVEMENTS_BY_ID } from '../data/achievements.js';
import { emptyRewards, mergeRewards } from './rewards.js';

export const ITEM_KINDS = Object.freeze(Object.keys(CATALOG)); // avatar, frame, theme, title
export const SHOP_KINDS = Object.freeze(['pack', ...ITEM_KINDS, 'powerup', 'chest', 'guide', 'emote']);
export const OFFER_DISCOUNT_PERCENT = 30;
export const MAX_POWERUP_QTY = 10;   // por compra
export const MAX_CHEST_QTY = 5;      // por compra
export const MAX_POWERUP_STOCK = 99; // de cada comodín en el inventario

const CURRENCIES = ['coins', 'gems'];
const isBuyable = (obtain) => CURRENCIES.includes(obtain?.type);
const discounted = (price) => Math.round(price * (100 - OFFER_DISCOUNT_PERCENT) / 100);

/** Frase para el niño: cómo se consigue algo según su `obtain` (cosméticos) o `unlock` (planetas). */
export function howToGet(obtain) {
  switch (obtain?.type) {
    case 'free': return 'Es gratis: lo tienes desde el principio.';
    case 'coins': return `Se compra en la tienda por ${obtain.price} monedas.`;
    case 'gems': return `Se compra en la tienda por ${obtain.price} gemas.`;
    case 'level': return `Se consigue al llegar al nivel ${obtain.value}.`;
    case 'stars': return `Se consigue al reunir ${obtain.value} estrellas en la Campaña.`;
    case 'streak': return `Se abre cuando hayas venido ${obtain.value} días.`;
    case 'achievement': return `Se consigue con el logro «${ACHIEVEMENTS_BY_ID.get(obtain.value)?.name ?? obtain.value}».`;
    case 'league': return `Se consigue al llegar a la liga ${LEAGUES.find((l) => l.id === obtain.value)?.name ?? obtain.value}.`;
    case 'chest': return 'Solo sale en los cofres. ¡Suerte!';
    case 'giant': return `Completa el gigante de ${CROSSWORD_MAPS.find((map) => map.id === obtain.value)?.name ?? obtain.value}.`.replace(' de El ', ' del ').replace(' de La ', ' de la ');
    case 'birds': return obtain.como ? `En ${BIRDS_NAME}: ${obtain.como[0].toLowerCase()}${obtain.como.slice(1)}.` : `Se consigue jugando a ${BIRDS_NAME}.`;
    case 'season': return 'Se gana jugando en su temporada.';
    default: return 'Todavía no se puede conseguir.';
  }
}

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any }} ctx
 */
export default function createShopService(ctx) {
  const { db } = ctx;
  const insertPurchase = db.prepare('INSERT INTO purchases (user_id, kind, item_id, qty, currency, price, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const purchaseRows = db.prepare('SELECT id, kind, item_id AS itemId, qty, currency, price, meta, created_at AS createdAt FROM purchases WHERE user_id = ? ORDER BY id DESC LIMIT ?');

  /** Todo lo que se vende por monedas una sola vez (planetas y cosméticos): candidatos a oferta del día. */
  function offerCandidates() {
    const candidates = [];
    for (const pack of ctx.services.packs.list()) {
      if (pack.unlock.type === 'coins') candidates.push({ kind: 'pack', id: pack.id, name: pack.name, basePrice: pack.unlock.price });
    }
    for (const kind of ITEM_KINDS) {
      for (const item of CATALOG[kind]) {
        if (item.obtain.type === 'coins') candidates.push({ kind, id: item.id, name: item.name, basePrice: item.obtain.price });
      }
    }
    return candidates;
  }

  /**
   * Oferta del día: un artículo de monedas al −30 %, el mismo para todos, elegido con la fecha como semilla. Si toca
   * un planeta apagado por el profe se elige otra cosa; apagar cualquier otro planeta no cambia la oferta.
   * @param {string} [day] día de juego (por defecto, hoy)
   * @returns {{ kind: string, id: string, name: string, currency: 'coins', basePrice: number, price: number, discountPercent: number }|null}
   */
  function dailyOffer(day = gameDay(ctx.now())) {
    const rng = createRng(`shop-offer:${day}`);
    const isSold = (candidate) => candidate.kind !== 'pack' || ctx.services.control.isPackOn(candidate.id);
    const candidates = offerCandidates();
    let pick = rng.pick(candidates);
    if (pick && !isSold(pick)) pick = rng.pick(candidates.filter(isSold));
    if (!pick) return null;
    return { ...pick, currency: 'coins', price: discounted(pick.basePrice), discountPercent: OFFER_DISCOUNT_PERCENT };
  }

  const isOffer = (offer, kind, id) => Boolean(offer) && offer.kind === kind && offer.id === id;

  /** Precio de algo comprable con su `obtain`/`unlock`, aplicando la oferta si le toca. */
  function priceFor(kind, id, obtain, offer) {
    if (!isBuyable(obtain)) return null;
    const onOffer = isOffer(offer, kind, id);
    return { currency: obtain.type, amount: onOffer ? offer.price : obtain.price, base: obtain.price, onOffer };
  }

  const stateOf = (owned, obtain) => (owned ? 'owned' : isBuyable(obtain) ? 'buyable' : 'locked');
  const canAfford = (wallet, price) => Boolean(price) && wallet[price.currency] >= price.amount;

  /**
   * Cosméticos del catálogo con el estado del jugador, agrupados por tipo (para tienda y colección).
   * @returns {Record<'avatar'|'frame'|'theme'|'title', object[]>}
   */
  function itemsFor(user, offer = dailyOffer()) {
    const owned = ctx.services.inventory.itemsByKind(user.id);
    const level = levelFromXp(user.xp).level;
    const { access } = ctx.services, all = access.opensAll(user);
    let birds = null;
    /** «3 de 5» de lo que se gana en Multiplica Birds; lo de una sola vez no lleva barra. */
    const birdsSteps = (obtain) => {
      if (obtain.type !== 'birds') return null;
      birds ??= ctx.services.achievements.birdsAwards?.(user.id) ?? (() => null);
      const progress = birds(obtain);
      return progress?.target > 1 ? { progress } : null;
    };
    const result = {};
    for (const kind of ITEM_KINDS) {
      const mine = new Set(owned[kind]);
      // el marco de un gigante que aún no está escrito no se puede ganar: no se enseña (docs/CRUCIGRAMAS.md §13)
      const shown = CATALOG[kind].filter(({ id, obtain }) => obtain.type !== 'giant' || mine.has(id) || ctx.services.crosswordContent.hasGiant(obtain.value));
      result[kind] = shown.map((item) => {
        const own = mine.has(item.id), has = own || all;
        const price = priceFor(kind, item.id, item.obtain, offer);
        return {
          kind,
          id: item.id,
          name: item.name,
          rarity: item.rarity,
          obtain: item.obtain,
          ...access.field('owned', own, all),
          equipped: user.equipped[kind] === item.id,
          state: stateOf(has, item.obtain),
          price,
          canAfford: !has && canAfford(user, price),
          howTo: howToGet(item.obtain),
          ...(item.obtain.type === 'level' ? { progress: { current: Math.min(level, item.obtain.value), target: item.obtain.value } } : {}),
          ...(!has && birdsSteps(item.obtain)),
        };
      });
    }
    return result;
  }

  /** Los planetas apagados no se venden: solo salen los que el jugador ya tiene de verdad, con `off`. */
  function packsFor(user, offer) {
    return ctx.services.packs.listForUser(user).filter((pack) => ctx.services.access.isOwn(pack) || !pack.off).map((pack) => {
      const price = priceFor('pack', pack.id, pack.unlock, offer);
      const { id, order, name, subject, description, emoji, colors, style, unlock, questionCounts, owned, byTeacher, off, unlockProgress } = pack;
      return {
        id, order, name, subject, description, emoji, colors, style, unlock, questionCounts, owned, ...(byTeacher && { byTeacher }), off, unlockProgress,
        state: stateOf(owned, unlock),
        price,
        canAfford: !owned && canAfford(user, price),
        howTo: howToGet(unlock),
      };
    });
  }

  /** Paquetes de profe: los encendidos y los que ya tiene. Cuestan monedas (0 = gratis) y no entran en la oferta del día. */
  const teacherPacksFor = (user) => (ctx.services.customPacks?.teacherPacks(user) ?? []).map((pack) => ({
    ...pack, state: pack.owned ? 'owned' : 'buyable', canAfford: !pack.owned && user.coins >= pack.price,
  }));

  function powerupsFor(user) {
    const stock = ctx.services.inventory.getPowerups(user.id);
    return Object.values(POWERUPS).map((p) => ({
      id: p.id, name: p.name, icon: p.icon, desc: p.desc,
      price: { currency: 'coins', amount: p.price },
      owned: stock[p.id],
      maxQty: Math.max(0, Math.min(MAX_POWERUP_QTY, MAX_POWERUP_STOCK - stock[p.id])),
      canAfford: user.coins >= p.price,
    }));
  }

  function chestsFor(user) {
    return Object.values(CHESTS).map((chest) => {
      const [currency, amount] = Object.entries(chest.price ?? {})[0] ?? [];
      const price = currency ? { currency, amount } : null;
      return {
        ...ctx.services.chests.typeView(chest.id),
        state: price ? 'buyable' : 'locked',
        price,
        maxQty: price ? MAX_CHEST_QTY : 0,
        canAfford: canAfford(user, price),
        howTo: price ? `Se compra por ${amount} ${currency === 'coins' ? 'monedas' : 'gemas'}.` : 'Se gana con las misiones diarias, al subir de nivel y en la ruleta.',
      };
    });
  }

  /**
   * Catálogo completo de la tienda para el jugador (GET /api/shop).
   * @param {object} user User interno
   */
  function catalog(user) {
    const now = ctx.now();
    const offer = dailyOffer(gameDay(now));
    const packs = packsFor(user, offer);
    const items = itemsFor(user, offer);
    const offered = offer && (offer.kind === 'pack' ? packs.find((p) => p.id === offer.id) : items[offer.kind].find((i) => i.id === offer.id));
    return {
      day: gameDay(now),
      offer: offer ? { ...offer, owned: Boolean(offered?.owned), ...(offered?.byTeacher && { byTeacher: true }), canAfford: !offered?.owned && user.coins >= offer.price, endsInMs: msUntilNextGameDay(now) } : null,
      packs,
      teacherPacks: teacherPacksFor(user),
      items,
      powerups: powerupsFor(user),
      chests: chestsFor(user),
      guides: ctx.services.guides?.forSale(user) ?? [],     // los que se venden (docs/GUIAS.md); nunca en la oferta del día
      emotes: ctx.services.emotes?.forSale(user) ?? [],     // y los emotes (docs/EMOTES.md §6), igual
      wallet: ctx.services.users.getWallet(user.id),
    };
  }

  /** ¿Es un paquete de profe ('custom:12')? No es un planeta: se entrega aparte y no cuenta en la colección. */
  const isTeacherPack = (kind, id) => kind === 'pack' && ctx.services.questions.isProviderPack(id) && Boolean(ctx.services.customPacks);

  /** Resuelve qué se compra: precio total, moneda y lote a entregar. Lanza los errores de negocio. */
  function resolveOrder(userId, kind, id, qty, offer) {
    const { access, packs, inventory, control } = ctx.services;
    const single = () => { if (qty !== 1) throw errors.validation('Eso solo se puede comprar de uno en uno.', { field: 'qty' }); };
    if (isTeacherPack(kind, id)) {
      single();
      const { price } = ctx.services.customPacks.requireBuyable(userId, id);
      return { price: { currency: 'coins', amount: price, base: price, onOffer: false }, deliver: () => ctx.services.customPacks.addOwner(userId, id, price) };
    }
    if (kind === 'pack') {
      single();
      const pack = packs.get(id);
      if (!pack) throw errors.notFound('Ese planeta no existe.');
      if (packs.owns(userId, id)) throw errors.alreadyOwned('¡Ese planeta ya es tuyo!');
      access.assertWorthBuying(userId);
      control.assertPackOn(id);
      if (!isBuyable(pack.unlock)) throw errors.locked(`Ese planeta no se vende. ${howToGet(pack.unlock)}`);
      return { price: priceFor(kind, id, pack.unlock, offer), bundle: { packs: [id] } };
    }
    if (ITEM_KINDS.includes(kind)) {
      single();
      const item = findItem(kind, id);
      if (!item) throw errors.notFound('Ese objeto no existe.');
      if (inventory.ownsItem(userId, kind, id)) throw errors.alreadyOwned('¡Eso ya lo tienes en tu colección!');
      access.assertWorthBuying(userId);
      if (!isBuyable(item.obtain)) throw errors.locked(`Eso no se vende. ${howToGet(item.obtain)}`);
      return { price: priceFor(kind, id, item.obtain, offer), bundle: { items: [{ kind, id }] } };
    }
    if (kind === 'powerup') {
      if (!Object.hasOwn(POWERUPS, id)) throw errors.notFound('Ese comodín no existe.');
      if (qty > MAX_POWERUP_QTY) throw errors.validation(`Puedes comprar como mucho ${MAX_POWERUP_QTY} comodines de una vez.`, { field: 'qty' });
      if (inventory.getPowerups(userId)[id] + qty > MAX_POWERUP_STOCK) throw errors.conflict(`No puedes guardar más de ${MAX_POWERUP_STOCK} comodines de cada tipo.`);
      return { price: { currency: 'coins', amount: POWERUPS[id].price * qty, base: POWERUPS[id].price * qty, onOffer: false }, bundle: { powerups: { [id]: qty } } };
    }
    if (kind === 'chest') {
      if (!Object.hasOwn(CHESTS, id)) throw errors.notFound('Ese cofre no existe.');
      const [currency, unit] = Object.entries(CHESTS[id].price ?? {})[0] ?? [];
      if (!currency) throw errors.locked('Ese cofre no se vende: se gana jugando.');
      if (qty > MAX_CHEST_QTY) throw errors.validation(`Puedes comprar como mucho ${MAX_CHEST_QTY} cofres de una vez.`, { field: 'qty' });
      return { price: { currency, amount: unit * qty, base: unit * qty, onOffer: false }, bundle: { chests: Array(qty).fill(id) } };
    }
    if (kind === 'guide') {
      single();
      const { guides } = ctx.services;
      const amount = guides.requireBuyable(userId, id);
      access.assertWorthBuying(userId);
      return { price: { currency: 'coins', amount, base: amount, onOffer: false }, deliver: () => guides.grant(userId, id, 'shop'), extra: { guides: [id] } };
    }
    if (kind === 'emote') {
      single();
      const { emotes } = ctx.services;
      const amount = emotes.requireBuyable(userId, id);
      access.assertWorthBuying(userId);
      return { price: { currency: 'coins', amount, base: amount, onOffer: false }, deliver: () => emotes.grant(userId, id, 'tienda'), extra: { emotes: [id] } };
    }
    throw errors.validation('No sabemos qué quieres comprar.', { field: 'kind' });
  }

  /**
   * Compra algo de la tienda. Cobra, entrega, deja rastro en `purchases` y emite 'purchase'
   * (y 'pack_owned' si es un planeta, vía rewards.grant; un paquete de profe no lo es), todo en una transacción.
   * @param {number} userId
   * @param {{ kind: string, id: string, qty?: number }} order  qty solo para comodines (1-10) y cofres (1-5)
   * @returns {{ purchase: object, rewards: object, wallet: object }}
   *   Lanza not_found, already_owned, locked, not_enough_coins/gems, validation o conflict.
   */
  function buy(userId, { kind, id, qty = 1 }) {
    if (!SHOP_KINDS.includes(kind) || typeof id !== 'string' || !Number.isInteger(qty) || qty < 1) throw new TypeError('shop.buy: pedido mal formado');
    const { wallet, rewards, events, users } = ctx.services;
    return ctx.tx(() => {
      users.requireById(userId);
      const now = ctx.now();
      const offer = dailyOffer(gameDay(now));
      const { price, bundle, deliver, extra } = resolveOrder(userId, kind, id, qty, offer);
      wallet.spend(userId, price.currency, price.amount, `shop:${kind}:${id}`);
      deliver?.();
      const granted = bundle ? rewards.grant(userId, bundle, { reason: 'purchase' }) : emptyRewards();
      const meta = price.onOffer ? JSON.stringify({ offer: true, basePrice: price.base, discountPercent: OFFER_DISCOUNT_PERCENT }) : null;
      const purchaseId = Number(insertPurchase.run(userId, kind, id, qty, price.currency, price.amount, meta, now).lastInsertRowid);
      const fromEvent = events.emit('purchase', userId, { kind, id, currency: price.currency, price: price.amount, qty });
      return {
        purchase: { id: purchaseId, kind, itemId: id, qty, currency: price.currency, price: price.amount, basePrice: price.base, offer: price.onOffer },
        rewards: mergeRewards(granted, extra, fromEvent),
        wallet: users.getWallet(userId),
      };
    });
  }

  /** Últimas compras del jugador (auditoría): [{ id, kind, itemId, qty, currency, price, meta, createdAt }]. */
  const history = (userId, limit = 50) => purchaseRows.all(userId, limit).map((row) => ({ ...row, meta: row.meta ? JSON.parse(row.meta) : null }));

  return { catalog, itemsFor, dailyOffer, buy, history };
}
