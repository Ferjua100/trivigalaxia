// Multiplica Birds · LO QUE TIENE CADA CUENTA: leerlo, guardarlo y repartir lo que se gana jugando (docs/BIRDS.md §6). Las reglas y los números no están
// aquí, sino en shared/birds/. Lo usan partidas.js, cofres.js, adornos.js y ayudas.js, siempre dentro de ctx.tx().
import { SIN_COFRES, faltanParaGran } from '../../../shared/cofres-de-juego.js';
import { ADORNOS } from '../../../shared/birds/adornos.js';
import { cofrePorMotivo, darAdorno, dibujoDe, loTieneTodo } from '../../../shared/birds/cofres.js';
import { AYUDAS, hoyDe } from '../../../shared/birds/economia.js';
import { DESAFIOS, GUARIDAS, LEGENDARIOS, NIVELES, PAJAROS } from '../../../shared/birds/niveles.js';
import { avanceDe, jefesVencidos, mundosCompletos, pajarosGanados, totalEstrellas } from '../../../shared/birds/progreso.js';
import { parseJson } from '../../db/index.js';
import { gameDay } from '../../lib/dates.js';

const NIVEL = new Set(NIVELES.map((l) => l.id)), DESAFIO = new Set(DESAFIOS.map((d) => d.id)), LEGENDARIO = new Set(LEGENDARIOS.map((l) => l.id)), GUARIDA = new Set(GUARIDAS.map((g) => g.id));
const DE_JUGAR = ADORNOS.filter((x) => x.camino);

/** @param {{ db: import('better-sqlite3').Database, now: () => number, services: any }} ctx */
export function crearCuenta(ctx) {
  const { db } = ctx;
  const sql = {
    player: db.prepare('SELECT * FROM birds_players WHERE user_id = ?'),
    savePlayer: db.prepare(`INSERT INTO birds_players (user_id, candados, calculo, cuenta, busca, trozos, pista, pajaro, escudo, hoy, compras, dichos)
      VALUES (@userId, @candados, @calculo, @cuenta, @busca, @trozos, @pista, @pajaro, @escudo, @hoy, @compras, @dichos)
      ON CONFLICT (user_id) DO UPDATE SET candados = excluded.candados, calculo = excluded.calculo, cuenta = excluded.cuenta, busca = excluded.busca, trozos = excluded.trozos,
      pista = excluded.pista, pajaro = excluded.pajaro, escudo = excluded.escudo, hoy = excluded.hoy, compras = excluded.compras, dichos = excluded.dichos`),
    levels: db.prepare('SELECT id, superado, estrellas, perfecto FROM birds_levels WHERE user_id = ?'),
    saveLevel: db.prepare(`INSERT INTO birds_levels (user_id, id, superado, estrellas, perfecto) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (user_id, id) DO UPDATE SET superado = excluded.superado, estrellas = excluded.estrellas, perfecto = MAX(perfecto, excluded.perfecto)`),
    items: db.prepare('SELECT adorno FROM birds_items WHERE user_id = ? ORDER BY got_at, adorno').pluck(),
    addItem: db.prepare('INSERT OR IGNORE INTO birds_items (user_id, adorno, de, got_at) VALUES (?, ?, ?, ?)'),
    closed: db.prepare('SELECT id, motivo, clase, mundo FROM birds_chests WHERE user_id = ? AND opened_at IS NULL ORDER BY id'),
    addChest: db.prepare('INSERT OR IGNORE INTO birds_chests (user_id, motivo, clase, mundo, earned_at) VALUES (?, ?, ?, ?, ?)'),
    addPurchase: db.prepare('INSERT INTO purchases (user_id, kind, item_id, qty, currency, price, meta, created_at) VALUES (?, ?, ?, 1, \'coins\', ?, NULL, ?)'),
  };

  /** Todo lo de una persona, ya leído. Se cambia y se guarda con `guarda`. */
  function lee(userId) {
    const p = sql.player.get(userId) ?? {}, dia = gameDay(ctx.now()), estrellas = {}, retos = {}, guaridas = [], legendarios = [];
    let perfectos = 0;
    for (const l of sql.levels.all(userId)) {
      if (!l.superado) continue;
      if (NIVEL.has(l.id)) { estrellas[l.id] = l.estrellas; perfectos += l.perfecto; } else if (DESAFIO.has(l.id)) retos[l.id] = l.estrellas; else if (GUARIDA.has(l.id)) guaridas.push(l.id); else if (LEGENDARIO.has(l.id)) legendarios.push(l.id);
    }
    const compras = parseJson(p.compras, null);
    return {
      userId, estrellas, retos, guaridas, legendarios, perfectos,
      candados: { candados: p.candados ?? SIN_COFRES.candados, calculo: p.calculo ?? 0, cuenta: p.cuenta ?? 0 },
      hoy: hoyDe(parseJson(p.hoy, null), dia), compras: compras?.dia === dia ? compras : { dia }, dichos: { album: [], ...parseJson(p.dichos, {}) },
      armario: { tengo: sql.items.all(userId), mundos: mundosCompletos(estrellas), busca: p.busca ?? null, trozos: p.trozos ?? 0, ayudas: Object.fromEntries(Object.keys(AYUDAS).map((a) => [a, p[a] ?? 0])) },
    };
  }
  /** Lo de birds_players. Los niveles, los adornos y los cofres se guardan al cambiar. */
  function guarda(c) {
    sql.savePlayer.run({ userId: c.userId, ...c.candados, busca: c.armario.busca, trozos: c.armario.trozos, ...c.armario.ayudas, hoy: JSON.stringify(c.hoy), compras: JSON.stringify(c.compras), dichos: JSON.stringify(c.dichos) });
  }
  function guardaNivel(c, id, { superado, estrellas }, perfecto) {
    sql.saveLevel.run(c.userId, id, Number(superado), estrellas, Number(perfecto));
  }
  const apuntaAdorno = (c, id, de) => { sql.addItem.run(c.userId, id, de, ctx.now()); };
  const apuntaCompra = (userId, kind, id, price) => { sql.addPurchase.run(userId, kind, id, price, ctx.now()); };

  /** Da un cofre si ese motivo no lo había dado ya. Quien lo tiene todo no recibe cofres vacíos. @returns {null | object} como sale en `vista().cofres` */
  function daCofre(c, motivo, { clase, mundo = 1 } = cofrePorMotivo(motivo) ?? {}) {
    if (!clase || loTieneTodo(c.armario)) return null;
    const r = sql.addChest.run(c.userId, motivo, clase, mundo, ctx.now());
    return r.changes ? verCofre({ id: Number(r.lastInsertRowid), motivo, clase, mundo }) : null;
  }
  const verCofre = ({ id, motivo, clase, mundo }) => ({ id, motivo, clase, dibujo: dibujoDe({ clase, mundo: cofrePorMotivo(motivo)?.mundo }, mundo) });

  /** Los adornos de jugar cuyo camino ya está hecho y aún no tenía. */
  function daAdornos(c) {
    const ya = new Set(c.armario.tengo), nuevos = DE_JUGAR.filter((x) => !ya.has(x.id) && (({ llevo, de }) => llevo >= de)(avanceDe(x.camino, c))).map((x) => x.id);
    for (const id of nuevos) { c.armario = darAdorno(c.armario, id); apuntaAdorno(c, id, 'jugando'); }
    return nuevos;
  }

  /** Lo que ven las pantallas. Una cuenta de profe lo tiene todo abierto y no gana ni gasta (services/access.js): con `profe`, los adornos y los pájaros son todos. */
  function vista(c, { profe }) {
    const suya = {
      profe, monedas: ctx.services.users.getWallet(c.userId).coins,
      candados: c.candados, faltanParaGran: faltanParaGran(c.candados), todo: loTieneTodo(c.armario), hoy: c.hoy, cofres: sql.closed.all(c.userId).map(verCofre),
      adornos: c.armario.tengo, busca: c.armario.busca, trozos: c.armario.trozos, ayudas: c.armario.ayudas, compradas: Object.fromEntries(Object.keys(AYUDAS).map((a) => [a, c.compras[a] ?? 0])),
      estrellas: c.estrellas, mundos: c.armario.mundos, retos: c.retos, legendarios: c.legendarios, guaridas: c.guaridas, pajaros: pajarosGanados(c.estrellas, c.dichos), dichos: c.dichos,
    };
    return profe ? { ...suya, cofres: [], adornos: ADORNOS.map((x) => x.id), pajaros: PAJAROS.map((p) => p.id) } : suya;
  }
  /** Los números de lo hecho en Birds, para logros, misiones, títulos y perfil. */
  const hechos = ({ estrellas, retos, guaridas, legendarios, perfectos, armario, dichos }) => ({
    niveles: Object.keys(estrellas).length, estrellas: totalEstrellas(estrellas), mundos: armario.mundos, jefes: jefesVencidos(estrellas, guaridas), perfectos,
    medallas: Object.values(retos).reduce((n, m) => n + m, 0), retos, legendarios, guaridas, adornos: armario.tengo.length, pajaros: pajarosGanados(estrellas, dichos), dichos, porNivel: estrellas,
  });

  return { lee, guarda, guardaNivel, apuntaAdorno, apuntaCompra, daCofre, daAdornos, vista, hechos };
}
