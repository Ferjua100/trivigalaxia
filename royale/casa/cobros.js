// COBRAR EN EL ORDENADOR lo que el servidor ha apuntado de las batallas en línea (docs/ROYALE-EN-LINEA.md §10). Se hace al momento, como una orden más (pedidos.js),
// y el servidor la repite con su propio encargo. Lo usan las pantallas de batalla (ctx.enLinea.final) y, para lo que se quedó sin ver, el arranque y cada guardado.
const ESPERAS = [0, 400, 700, 700, 1000, 1500, 2000, 2500];      // el árbitro acaba un poco después que la pantalla
const MAS_TARDE = 25_000;                                        // quien se va a medias: hasta que se le da por ido
const EN_BATALLA = new Set(['onlineBattle', 'duoBattle']);
const pausa = (ms) => new Promise((sigue) => { setTimeout(sigue, ms); });

export const SIN_PREMIO_TEXTO = Object.freeze({
  llenas: 'Hay muchas batallas a la vez y esta no se ha podido comprobar: no da premios ni quita copas.',
  noVale: 'Esta batalla no se ha podido comprobar: no da premios ni quita copas.',
  sinAcabar: 'La batalla se quedó sin terminar: no cuenta para nadie.',
  tarde: 'El resultado aún no ha llegado. Tus premios saldrán en cuanto llegue.',
});

const signo = (n, que) => (n ? ` ${n > 0 ? '+' : '−'}${Math.abs(n)} ${que}.` : '');
/** Una batalla que se cobra sin su pantalla delante: se dice en una línea. */
export function enUnaLinea(que, sale) {
  const con = que.duo ? `2 contra 2 con ${que.duo.mate}` : `Batalla contra ${que.rival.nick}`, como = { win: 'victoria', lose: 'derrota', draw: 'empate' }[que.resultado];
  return `${con}: ${que.meFui ? 'saliste antes de terminar y cuenta como derrota' : como}.${signo(sale?.copas?.delta, 'copas')}${signo(sale?.duo?.delta, 'copas de 2 contra 2')}${signo(sale?.liga?.delta, 'puntos de liga')}`;
}

/** @param {{ ctx: object, primeros?: object[] }} o `primeros`: los que venían con la partida */
export function crearCobros({ ctx, primeros = [] }) {
  const cobrados = new Set(), salas = new Set();      // salas: las que espera su pantalla
  let faltan = primeros, listo = false;

  function cobra(que, pantalla = null) {
    if (cobrados.has(que.id)) return null;
    cobrados.add(que.id);
    return ctx.ordenes.encargo(que, pantalla);
  }
  /** Lo que ha quedado de otras veces, en orden. Los cofres de guerra los abre cada uno cuando quiere. */
  function ponAlDia() {
    if (!listo || EN_BATALLA.has(ctx.router?.current)) return;
    for (const que of faltan) {
      if (que.tipo === 'cofre' || cobrados.has(que.id) || salas.has(que.sala)) continue;
      const sale = cobra(que);
      if (que.tipo === 'batalla') ctx.ui.toast?.show(enUnaLinea(que, sale), { icon: que.resultado === 'win' ? '🏆' : '⚔️', type: 'info', duration: 5500 });
    }
  }
  async function pregunta(sala = '') {
    try {
      const r = await fetch(`/api/royale/encargos?sala=${encodeURIComponent(sala)}`, { credentials: 'same-origin' });
      if (!r.ok) return null;
      const dato = await r.json();
      faltan = dato.encargos;
      return dato;
    } catch { return null; }      // sin red: a la siguiente
  }

  return {
    /** Ya se puede cobrar lo que había: el juego ha arrancado. */
    arranca() { listo = true; ponAlDia(); },
    /** Lo que falta, según la última respuesta del servidor a la partida. */
    llegan(encargos = []) { faltan = encargos; ponAlDia(); },
    /**
     * Cómo ha acabado una batalla, para su pantalla.
     * @returns {Promise<{ que?: object, granted?: object, aviso?: string }>} `que`: el encargo (resultado, motivo, guerra…), ya cobrado. Sin él, `aviso` dice por qué
     */
    async final(sala, pantalla) {
      salas.add(sala);
      try {
        for (const ms of ESPERAS) {
          await pausa(ms);
          const r = await pregunta(sala);
          if (r?.nada) return { aviso: SIN_PREMIO_TEXTO[r.nada] ?? SIN_PREMIO_TEXTO.noVale };
          const que = r?.encargos.find((e) => e.sala === sala);
          if (que) return { que, ...cobra(que, pantalla) };
        }
      } finally { salas.delete(sala); }
      this.luego();
      return { aviso: SIN_PREMIO_TEXTO.tarde };
    },
    /** El servidor no le ha dejado entrar en esa sala. */
    async porQueNoEntra(sala) {
      const no = (await pregunta(sala))?.mazo, carta = ctx.content.cardsById[no?.carta]?.name;
      if (no?.guerra) return 'Ese mazo no es uno de tus mazos de guerra. Guárdalo y vuelve a probar.';
      if (no?.liga) return 'Todavía no tienes el Competitivo Online. Te faltan copas Online: gana en Clásico o en Touchdown.';
      return no ? `No puedes jugar con ese mazo: ${carta ? `«${carta}»` : 'una de sus cartas'} está repetida o no la tienes. Cámbiala en tu mazo y vuelve a buscar rival.` : 'No se ha podido entrar en la batalla. Prueba otra vez.';
    },
    /** Ha salido a medias, o el final no llega: se mira dentro de un rato, sin pantalla. */
    luego() { for (const ms of [1500, MAS_TARDE, 3 * MAS_TARDE]) setTimeout(() => { pregunta().then(ponAlDia); }, ms); },

    /** ¿Está ya el cofre de la guerra de esa semana? */
    async hayCofre(semana) { return Boolean(this.cofre(semana) ?? (await pregunta(), this.cofre(semana))); },
    cofre: (semana) => faltan.find((q) => q.tipo === 'cofre' && q.semana === semana && !cobrados.has(q.id)) ?? null,
    abreCofre(semana) {
      const que = this.cofre(semana);
      if (!que) return { ok: false, reward: null, granted: null };
      const { nuevo, granted } = cobra(que);
      return { ok: nuevo, reward: que.premio, granted };
    },
  };
}
