// Multiplica Birds · COFRES Y LO ENCONTRADO: abrir los que se han ganado, y apuntar lo que solo sabe el navegador (docs/BIRDS.md §6).
import { ALBUM_CON_COFRE, LLAVES_COFRE, OLEADAS_CON_COFRE, PISOS_CON_COFRE, SELLO_CON_COFRE, abrirCofre, cofrePorMotivo } from '../../../shared/birds/cofres.js';
import { PREMIOS_ALBUM } from '../../../shared/birds/niveles.js';
import { DE_ENDGAME, TOPES_DICHO, endgameAbierto, pajarosGanados } from '../../../shared/birds/progreso.js';
import { parseJson } from '../../db/index.js';
import { errors } from '../../lib/errors.js';
import { createRng } from '../../lib/rng.js';
import { emptyRewards } from '../rewards.js';

/** @param {any} ctx  @param {ReturnType<import('./cuenta.js').crearCuenta>} cuenta */
export function crearCofres(ctx, cuenta) {
  const sql = {
    get: ctx.db.prepare('SELECT motivo, clase, sale FROM birds_chests WHERE user_id = ? AND id = ?'),
    open: ctx.db.prepare('UPDATE birds_chests SET opened_at = ?, sale = ? WHERE user_id = ? AND id = ?'),
  };

  /** Abre uno. Si ya estaba abierto, lo que salió. `sale` null: ya tiene todos los adornos y no le cabe nada más. */
  function abrir(userId, id) {
    const cofre = sql.get.get(userId, id);
    if (!cofre) throw errors.notFound('Ese cofre no está.');
    if (cofre.sale) return { sale: parseJson(cofre.sale), rewards: emptyRewards() };
    const c = cuenta.lee(userId), r = abrirCofre({ ...c.armario, pajaros: pajarosGanados(c.estrellas, c.dichos) }, { ...cofrePorMotivo(cofre.motivo), clase: cofre.clase }, createRng());
    if (!r) return { sale: null, rewards: emptyRewards() };
    const { sale } = r, adornos = [sale.adorno, sale.junto].filter(Boolean);
    c.armario = r.armario;
    if (sale.adorno) cuenta.apuntaAdorno(c, sale.adorno, 'cofre');
    if (sale.junto) cuenta.apuntaAdorno(c, sale.junto, 'trozos');
    sql.open.run(ctx.now(), JSON.stringify(sale), userId, id);
    cuenta.guarda(c);
    return { sale, rewards: adornos.length ? ctx.services.events.emit('birds_progress', userId, { adornos }) : emptyRewards() };
  }

  /**
   * Lo que solo sabe el navegador: cuánto ha encontrado en total. No da monedas: da adornos y cofres, una vez cada uno, y nada antes de superar un nivel.
   * Cada número solo sube, con el tope de lo que hay de verdad en el juego. Por eso da igual el orden en que llegue, y repetirlo.
   */
  function contar(userId, dicho) {
    const c = cuenta.lee(userId), nada = { cofres: [], adornos: [], rewards: emptyRewards() };
    if (!Object.keys(c.estrellas).length) return nada;
    const endgame = endgameAbierto(c.estrellas), antes = JSON.stringify(c.dichos);
    for (const [k, tope] of Object.entries(TOPES_DICHO)) {
      if (dicho[k] === undefined || (DE_ENDGAME.includes(k) && !endgame)) continue;
      c.dichos[k] = Math.max(c.dichos[k] ?? 0, Math.min(tope, dicho[k]));
    }
    c.dichos.album = PREMIOS_ALBUM.filter((x) => c.dichos.album.includes(x) || dicho.album?.includes(x));
    if (JSON.stringify(c.dichos) === antes) return nada;
    const { llaves = 0, sello = 0, torre = 0, oleada = 0, album } = c.dichos;
    const motivos = [
      ...Array.from({ length: Math.floor(llaves / LLAVES_COFRE) }, (_, i) => `llaves:${i + 1}`), ...(sello >= SELLO_CON_COFRE ? [`sello:${SELLO_CON_COFRE}`] : []),
      ...PISOS_CON_COFRE.filter((n) => torre >= n).map((n) => `torre:${n}`), ...OLEADAS_CON_COFRE.filter((n) => oleada >= n).map((n) => `oleada:${n}`),
      ...ALBUM_CON_COFRE.filter((x) => album.includes(x)).map((x) => `album:${x}`),
    ];
    const cofres = motivos.map((m) => cuenta.daCofre(c, m)).filter(Boolean), adornos = cuenta.daAdornos(c);
    cuenta.guarda(c);
    return { cofres, adornos, rewards: ctx.services.events.emit('birds_progress', userId, { adornos }) };
  }

  return { abrir, contar };
}
