// Utilidades de los tests del Camino de niveles (tests/**/niveles-*.test.js; docs/NIVELES.md).
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { xpToNext } from '../shared/constants.js';
import { legacyLevelFromXp, legacyReward, legacyXpToNext, levelCatchUp, levelReward } from '../shared/levels.js';
import { DEFAULT_TEST_PACKS, startTestServer } from './helpers.js';

/** Los planetas de prueba, con el de nivel donde está en el juego de verdad: en el 8 (Planeta Abisal). */
export const TRACK_PACKS = Object.freeze(DEFAULT_TEST_PACKS.map((pack) => (pack.id === 'nivel' ? { id: 'abisal', unlock: { type: 'level', value: 8 } } : pack)));

/** XP total para estar justo en `level` con la curva de ahora. */
export const xpForLevel = (level) => Array.from({ length: level - 1 }, (_, i) => xpToNext(i + 1)).reduce((a, b) => a + b, 0);
/** XP total para estar justo en `level` con la curva de antes del Camino. */
export const legacyXpForLevel = (level) => Array.from({ length: level - 1 }, (_, i) => legacyXpToNext(i + 1)).reduce((a, b) => a + b, 0);

const sameItem = (a, b) => a.kind === b.kind && a.id === b.id;

/** Suma de lotes ({ coins, gems, powerups, chests, items, packs }), sin repetir objetos ni planetas. */
export function sumBundles(bundles) {
  const out = { coins: 0, gems: 0, powerups: {}, chests: [], items: [], packs: [] };
  for (const bundle of bundles) {
    out.coins += bundle.coins ?? 0;
    out.gems += bundle.gems ?? 0;
    for (const [id, qty] of Object.entries(bundle.powerups ?? {})) out.powerups[id] = (out.powerups[id] ?? 0) + qty;
    out.chests.push(...(bundle.chests ?? []));
    for (const item of bundle.items ?? []) if (!out.items.some((other) => sameItem(other, item))) out.items.push(item);
    for (const id of bundle.packs ?? []) if (!out.packs.includes(id)) out.packs.push(id);
  }
  return out;
}

/** Lo mismo, en una forma que no depende del orden (para comparar con deepEqual). */
export function canon(bundle) {
  return {
    coins: bundle.coins, gems: bundle.gems,
    powerups: Object.fromEntries(Object.entries(bundle.powerups).filter(([, qty]) => qty > 0).sort()),
    chests: [...bundle.chests].sort(),
    items: bundle.items.map((item) => `${item.kind}/${item.id}`).sort(),
    packs: [...bundle.packs].sort(),
  };
}

/**
 * Lo que tiene que cobrar al llegar el Camino una cuenta de antes con esa XP: la diferencia por los niveles que ya
 * le pagó la versión anterior y el premio entero de los que le regala la curva nueva. `packs`: control.activePacks().
 */
export function expectedCatchUp(xp, packs, from = 1) {
  const before = legacyLevelFromXp(xp).level;
  const bundles = [];
  let level = 1;
  for (let rest = xp; level < 100 && rest >= xpToNext(level); level++) rest -= xpToNext(level);
  for (let n = from + 1; n <= level; n++) bundles.push(n <= before ? levelCatchUp(n) : levelReward(n, { packs }));
  return { fromLevel: before, toLevel: level, rewards: sumBundles(bundles) };
}

/** Lo que tiene un jugador: saldos, comodines, cofres sin abrir, objetos y planetas (para comparar antes y después). */
export function holdings(srv, userId) {
  const { users, inventory, packs } = srv.services;
  const user = users.getById(userId);
  return {
    coins: user.coins, gems: user.gems, xp: user.xp,
    powerups: inventory.getPowerups(userId),
    chests: inventory.listChests(userId).map((chest) => chest.type).sort(),
    items: inventory.listItems(userId).map((item) => `${item.kind}/${item.id}`).sort(),
    packs: packs.ownedIds(userId).slice().sort(),
  };
}

/** Diferencia entre dos `holdings`, con forma de lote canónico. */
export function gained(before, after) {
  const chests = [...after.chests];
  for (const type of before.chests) { const i = chests.indexOf(type); if (i >= 0) chests.splice(i, 1); }
  return {
    coins: after.coins - before.coins, gems: after.gems - before.gems,
    powerups: Object.fromEntries(Object.keys(after.powerups).map((id) => [id, after.powerups[id] - (before.powerups[id] ?? 0)]).filter(([, qty]) => qty !== 0).sort()),
    chests: chests.sort(),
    items: after.items.filter((item) => !before.items.includes(item)),
    packs: after.packs.filter((id) => !before.packs.includes(id)),
  };
}

export const levelsPaid = (srv, userId) => srv.db.prepare('SELECT levels_paid FROM users WHERE id = ?').pluck().get(userId);
export const storedNews = (srv, userId) => JSON.parse(srv.db.prepare('SELECT level_news FROM users WHERE id = ?').pluck().get(userId));

/**
 * Deja una cuenta recién creada como la tendría la versión ANTERIOR del juego con esa XP: le paga, nivel a nivel, lo
 * que pagaba entonces (50 monedas, 1 gema, cofre de madera cada 5, los objetos de antes y el planeta de nivel) con la
 * curva de entonces, y apunta los logros de nivel que ya tendría. No toca `levels_paid`: eso lo hace `asOldDatabase`
 * (quitando la columna) u `forgetCamino` (poniéndola a 0, que es como la deja la migración).
 */
export function makeLegacyAccount(srv, userId, xp) {
  const { rewards, control } = srv.services;
  const level = legacyLevelFromXp(xp).level;
  const packs = control.activePacks();
  for (let n = 2; n <= level; n++) rewards.grant(userId, legacyReward(n, { packs }), { reason: `level_${n}` });
  srv.db.prepare('UPDATE users SET xp = ? WHERE id = ?').run(xp, userId);
  const now = Date.now();
  const achieved = srv.db.prepare('INSERT INTO achievements_state (user_id, achievement_id, progress, tier, claimed_tier, unlocked_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const tier5 = [5, 15, 30].filter((target) => level >= target).length;
  if (tier5) achieved.run(userId, 'nivel-5', level, tier5, tier5, now, now);
  if (level >= 50) achieved.run(userId, 'nivel-50', level, 1, 1, now, now);
  return { level };
}

/** La cuenta, como la deja la migración 500 en una base con datos: sin ajustar y sin novedad. */
export function forgetCamino(srv, userId) {
  srv.db.prepare('UPDATE users SET levels_paid = 0, level_news = NULL WHERE id = ?').run(userId);
}

/** La base, como estaba antes de la migración 500: sin sus columnas y sin su fila en el registro de migraciones. */
export function asOldDatabase(db) {
  db.exec('ALTER TABLE users DROP COLUMN levels_paid; ALTER TABLE users DROP COLUMN level_news;');
  assert.equal(db.prepare("DELETE FROM schema_migrations WHERE name LIKE '500%'").run().changes, 1);
}

/**
 * Un servidor con su carpeta de datos aparte, para apagarlo y volver a encenderlo sobre la misma base.
 * `boot()` arranca (o rearranca) y devuelve el servidor de pruebas; al acabar el test se cierra y se borra todo.
 */
export function persistentServer(t, opts = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), 'tg-niveles-'));
  let current = null;
  t.after(async () => { await current?.close(); rmSync(dataDir, { recursive: true, force: true }); });
  return {
    dataDir,
    async boot(extra = {}) {
      await current?.close();
      current = await startTestServer({ packs: TRACK_PACKS, ...opts, ...extra, config: { ...opts.config, ...extra.config, DATA_DIR: dataDir } });
      assert.deepEqual(current.ctx.loader.errors, [], 'todos los módulos deben cargar');
      return current;
    },
  };
}

/** Un cliente nuevo con la sesión que ya tenía abierta otro (la cookie sigue valiendo tras reiniciar el servidor). */
export function sameSession(srv, client) {
  const copy = srv.client();
  for (const [name, value] of client.cookies) copy.cookies.set(name, value);
  return copy;
}

/**
 * Lo que haría la versión ANTERIOR del juego si el jugador ganase `xpGain` de experiencia con ella (una temporada de
 * vuelta atrás): suma la XP sin tocar `levels_paid` (no conoce esa columna) y paga, con SU curva y SU regla, los
 * niveles que para ella son nuevos. Va por debajo de los servicios para que nada de esta versión se entere.
 * @returns {{ from: number, to: number }} niveles de antes y de después según la curva antigua
 */
export function legacyVersionPlays(srv, userId, xpGain) {
  const { wallet, inventory, packs, control, users } = srv.services;
  const xp = users.getById(userId).xp;
  const from = legacyLevelFromXp(xp).level;
  const to = legacyLevelFromXp(xp + xpGain).level;
  srv.db.prepare('UPDATE users SET xp = xp + ? WHERE id = ?').run(xpGain, userId);
  for (let n = from + 1; n <= to; n++) {
    const bundle = legacyReward(n, { packs: control.activePacks() });
    wallet.addCoins(userId, bundle.coins, `level_${n}`);
    wallet.addGems(userId, bundle.gems, `level_${n}`);
    for (const type of bundle.chests) inventory.addChest(userId, type, `level_${n}`);
    for (const item of bundle.items) inventory.grantItem(userId, item.kind, item.id, `level_${n}`);
    for (const id of bundle.packs) packs.addOwned(userId, id, `level_${n}`);
  }
  return { from, to };
}

/** Monedas y gemas apuntadas en el monedero como premio de nivel (sin las de logros, misiones o partidas). */
export function levelMoney(srv, userId) {
  const sum = srv.db.prepare("SELECT COALESCE(SUM(delta), 0) FROM wallet_log WHERE user_id = ? AND currency = ? AND reason LIKE 'level\\_%' ESCAPE '\\'").pluck();
  return { coins: sum.get(userId, 'coins'), gems: sum.get(userId, 'gems') };
}
/** Lo ganado entre dos `holdings`, sin monedas ni gemas (esas se miran con levelMoney: por medio pueden saltar logros). */
export const gainedThings = (before, after) => { const { powerups, chests, items, packs } = gained(before, after); return { powerups, chests, items, packs }; };
export const things = (bundle) => { const { powerups, chests, items, packs } = canon(bundle); return { powerups, chests, items, packs }; };
