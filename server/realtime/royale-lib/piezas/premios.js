// PARTE «árbitro/premios» (docs/ROYALE-EN-LINEA.md §10). Con qué se juega sale de la partida guardada en la cuenta, no de lo que diga la pantalla; y lo que se gana
// o se pierde lo apunta el servidor, una vez por batalla, cuando el árbitro dice quién ha ganado (server/services/royale/encargos.js). La guerra de clanes, en el árbol.
import { en, esNodo, fuera } from '../../../../shared/royale/arbol.js';
import { uidDe, userIdDe } from '../../../../shared/royale/linea.js';
import { GUERRA } from '../../../royale/motor.js';
import { SERVIDOR } from '../almacen.js';

const SALAS = new Set(['rooms', 'duoRooms']);
const MIRADAS = 400;            // partidas de las que se recuerda lo que hace falta
const SIN_PREMIO_MS = 10 * 60_000;
const PERDIDA_MS = 9 * 60_000;
/** Lo que no da nada, y por qué: la pantalla lo cuenta con sus palabras. */
export const SIN_PREMIO = Object.freeze({ llenas: 'llenas', noVale: 'noVale', sinAcabar: 'sinAcabar' });

export default function piezaPremios(ctx, linea) {
  const sql = {
    rev: ctx.db.prepare('SELECT rev FROM royale_saves WHERE user_id = ?').pluck(),
    save: ctx.db.prepare('SELECT save FROM royale_saves WHERE user_id = ?').pluck(),
    alumnos: ctx.db.prepare('SELECT user_id FROM class_group_members WHERE group_id = ?').pluck(),
  };
  const motor = () => ctx.services.royale.motor();
  const losEncargos = () => ctx.services.royale.encargos;
  const esProfe = (uid) => ctx.services.access.opensAll(userIdDe(uid));

  // ───────── lo que tiene cada uno, de su partida guardada ─────────

  const fichas = new Map();
  /** Solo lo que se mira aquí, y se vuelve a leer cuando su partida cambia. null: un profe, que lo tiene todo. */
  function ficha(uid) {
    if (esProfe(uid)) return null;
    const userId = userIdDe(uid), rev = sql.rev.get(userId) ?? 0, hay = fichas.get(uid);
    if (hay?.rev === rev) return hay;
    const save = rev ? JSON.parse(sql.save.get(userId)) : motor().nueva(ctx.now()), { cards, towerTroops, profile, online, duo, onlineLeague, clanWar, events, cosmetics, trophies } = save;
    const suya = { rev, cards: Object.fromEntries(Object.entries(cards ?? {}).map(([id, c]) => [id, { level: c?.level }])), towerTroops, profile: { level: profile?.level }, adornos: new Set(cosmetics?.owned), onlineLeague, conLiga: motor().ligaAbierta(save), trofeos: Math.max(0, Math.floor(Number(trophies) || 0)),
      copas: { classic: online?.roads?.classic?.trophies ?? 0, touchdown: online?.roads?.touchdown?.trophies ?? 0, duo: duo?.trophies ?? 0 }, mazosDeGuerra: clanWar?.decks ?? [], superados: events?.challengesDone ?? {} };
    if (fichas.size >= MIRADAS) fichas.delete(fichas.keys().next().value);
    fichas.delete(uid); fichas.set(uid, suya);
    return suya;
  }

  // ───────── con qué entra en una sala ─────────

  /** Qué carta de ese mazo no puede llevar, o null. Con Elección el mazo sale de la sala, y el que se manda no cuenta. */
  function cartaDeMas(uid, sala, mazo) {
    const suya = ficha(uid);
    if (!suya || sala.meta?.draft === true) return null;
    const ids = Object.values(mazo ?? {});
    return ids.find((id, i) => !Object.hasOwn(suya.cards, id) || !motor().contenido.cardsById[id] || motor().contenido.cardsById[id].token || ids.indexOf(id) !== i) ?? null;
  }
  /** Con qué mazo de guerra va: el que tiene guardado con esas mismas ocho cartas. -1, ninguno. */
  const mazoDeGuerra = (suya, mazo) => { const ids = [...Object.values(mazo ?? {})].sort().join(); return suya.mazosDeGuerra.findIndex((m) => GUERRA.isCompleteDeck(m) && [...m].sort().join() === ids); };

  /** Se le niega, y se guarda por qué para que su pantalla se lo diga. */
  function noEntra(uid, sala, mazo) { suelto(uid, sala, { mazo }); return `premios: no puede entrar (${mazo.carta ?? (mazo.liga ? 'aún no tiene la Liga' : 'no es un mazo de guerra')})`; }
  function porQueNoEntra(uid, camino, ahora) {
    const sala = en(ahora, camino.slice(0, 3));
    if (camino.length === 3) return null;      // que empiece vacía lo mira el árbitro
    if (sala.meta?.status === 'playing') return 'premios: la batalla ya ha empezado';
    const mazo = sala.players?.[uid]?.deck, mala = cartaDeMas(uid, sala, mazo);
    if (mala !== null) return noEntra(uid, camino[2], { carta: mala });
    const suya = ficha(uid);
    if (sala.meta?.lg === 1 && suya && !suya.conLiga) return noEntra(uid, camino[2], { liga: true });      // la amistosa con reglas de Liga (lg 2), sí
    if (sala.meta?.war !== true || !suya) return null;
    if (mazoDeGuerra(suya, mazo) < 0) return noEntra(uid, camino[2], { guerra: true });      // cuántas al día, piezas/clanes.js
    return null;
  }

  /** Lo que enseña de sí mismo, como lo tiene guardado: niveles, copas, tropa de la torre y adornos. Se arregla sin decir nada: no es cosa de quien juega limpio. */
  function arreglaFicha({ almacen }, uid, camino) {
    const suya = ficha(uid), base = camino.slice(0, 5), sala = en(almacen.datos, camino.slice(0, 3)), pone = en(almacen.datos, base);
    if (!suya || !pone) return;
    const { contenido } = motor(), cambios = [], pon = (campo, valor) => { if (JSON.stringify(fuera(pone[campo] ?? null)) !== JSON.stringify(valor)) cambios.push([[...base, campo].join('/'), valor]); };
    const nivel = GUERRA.warBattleLevels(suya, contenido, Object.values(pone.deck ?? {})), copas = suya.copas[camino[0] === 'duoRooms' ? 'duo' : sala.meta?.mode === 'touchdown' ? 'touchdown' : 'classic'];
    if (sala.meta?.war === true) { pon('lv', nivel.lv); pon('tl', nivel.tl); } else { pon('lv', null); pon('tl', null); }
    if (pone.towerTroopId !== undefined && !(Number(suya.towerTroops?.levels?.[pone.towerTroopId]) > 0)) pon('towerTroopId', nivel.towerTroopId);
    if (pone.trophies > copas) pon('trophies', copas);
    const sinTener = (id) => { const d = contenido.cosmeticsById[id]; return id !== undefined && !(suya.adornos.has(id) || d?.unlock?.type === 'default'); };
    if (sinTener(pone.avatar)) pon('avatar', null);
    if (sinTener(pone.cosmetics?.towerSkin)) pon('cosmetics', null);
    if (cambios.length) almacen.escribe(SERVIDOR, cambios);
  }
  function arreglaPresencia({ almacen }, uid, camino) {
    const base = camino.slice(0, 3), pone = en(almacen.datos, base), suya = pone && ficha(uid);
    if (!suya) return;
    const cambios = [], pon = (campo, valor) => cambios.push([[...base, campo].join('/'), valor]);
    const copas = suya.copas[pone.mode === 'touchdown' ? 'touchdown' : 'classic'], mas = Math.max(suya.copas.classic, suya.copas.touchdown);
    if (pone.tr > (pone.mode ? copas : mas)) pon('tr', pone.mode ? copas : mas);
    if (pone.td > suya.copas.duo) pon('td', suya.copas.duo);
    if (pone.ti !== undefined && !suya.adornos.has(pone.ti)) pon('ti', null);
    if (pone.lg > 0 && !suya.conLiga) pon('lg', 0);
    if (cambios.length) almacen.escribe(SERVIDOR, cambios);
  }

  /** Los trofeos que enseña en su ficha y en su clan: como mucho, los que tiene. */
  const trofeosDe = (uid) => ficha(uid)?.trofeos ?? Infinity;
  function arreglaCopas({ almacen }, uid, camino) {
    const base = [...camino.slice(0, camino[0] === 'players' ? 2 : 3), 'tr'], pone = en(almacen.datos, base), tiene = pone && trofeosDe(uid);
    if (pone > tiene) almacen.escribe(SERVIDOR, [[base.join('/'), tiene]]);
  }

  // ───────── la guerra de clanes, en el árbol ─────────

  /** Su registro de esta semana: { camino, cid, valor }, o null si no está apuntado. */
  function suRegistro({ almacen, codigo }, uid) {
    const semana = GUERRA.weekKey(GUERRA.weekOf(ctx.now())), cid = en(almacen.datos, ['clanWarOf', semana, uid, 'cid']), camino = ['clanWar', codigo, semana, cid, uid], valor = cid && en(almacen.datos, camino);
    return valor ? { camino, cid, semana, valor: fuera(valor) } : null;
  }
  /** La batalla de guerra empieza: una de las suyas de hoy. */
  function empiezaGuerra(aula, sala, uid) {
    const suya = ficha(uid), registro = suRegistro(aula, uid);
    if (!suya || !registro || registro.valor.lr === sala.id) return;
    const deck = mazoDeGuerra(suya, sala.players?.[uid]?.deck);
    if (deck >= 0) aula.almacen.escribe(SERVIDOR, [[registro.camino.join('/'), GUERRA.startRecord(registro.valor, { room: sala.id, deck, day: GUERRA.dayOf(ctx.now()), ts: ctx.now() })]]);
  }
  /** Y acaba: los puntos, una vez, en su registro y en la liga del clan. @returns {number} los que se han apuntado */
  function puntua(aula, sala, uid, puntos) {
    const registro = suRegistro(aula, uid);
    if (registro?.valor.pend !== true || registro.valor.lr !== sala) return 0;
    const nuevo = GUERRA.scoreRecord(registro.valor, puntos, ctx.now());
    aula.almacen.escribe(SERVIDOR, [[registro.camino.join('/'), nuevo], [GUERRA.leagueMirrorPath(registro.cid, uid, aula.codigo, nuevo.w), nuevo.p]]);
    return puntos;
  }
  /** Una batalla de guerra que se perdió con el servidor parado de golpe: su mazo de hoy, como estaba. Las salas acabadas duran más que `PERDIDA_MS`: si la suya no está, es que nunca acabó. */
  function devuelveGuerra(aula) {
    const { almacen, codigo } = aula, now = ctx.now(), semana = GUERRA.weekKey(GUERRA.weekOf(now)), cambios = [];
    for (const [cid, gente] of Object.entries(en(almacen.datos, ['clanWar', codigo, semana]) ?? {})) for (const [uid, apuntado] of Object.entries(gente)) {
      if (apuntado.pend !== true || now - apuntado.at > PERDIDA_MS || en(almacen.datos, ['rooms', codigo, apuntado.lr])) continue;
      const { pend: _, ld, lr: __, dk, ...queda } = fuera(apuntado), mazos = Object.fromEntries(Object.entries(GUERRA.deckMarksOf(dk)).filter(([n]) => Number(n) !== ld));
      cambios.push([['clanWar', codigo, semana, cid, uid].join('/'), { ...queda, b: queda.b - 1, db: queda.db - 1, ...(Object.keys(mazos).length && { dk: mazos }) }]);
    }
    if (cambios.length) almacen.escribe(SERVIDOR, cambios);
  }
  /** Los cofres de las guerras que ya han acabado: uno por cada uno que jugó. Con jugar una batalla en la semana basta: así lo dice el juego. */
  function cofres(aula) {
    const { almacen, codigo } = aula, guerras = en(almacen.datos, ['clanWar', codigo]);
    if (!guerras) return;
    const now = ctx.now(), cfg = motor().guerra, hechas = (aula.cofresDeGuerra ??= new Set());
    for (const semana of Object.keys(guerras)) {
      const wk = Number(semana.slice(1));
      if (hechas.has(semana) || now < GUERRA.claimOpensAt(wk) || wk < GUERRA.weekOf(now) - cfg.claimLookbackWeeks) continue;
      hechas.add(semana);
      const clanes = fuera(guerras[semana]), datos = Object.fromEntries(Object.keys(clanes).map((cid) => [cid, fuera(en(almacen.datos, ['clanMeta', cid])) ?? false]));
      for (const clan of GUERRA.clanStandings(clanes, datos, now)) {
        const liga = motor().ligaDeClan(GUERRA.leagueTotal({ cid: clan.cid, mirror: fuera(en(almacen.datos, ['clanLeague', clan.cid])) }));
        const que = { tipo: 'cofre', semana: wk, puesto: clan.rank, extra: liga.chestBonusPct, liga: liga.name, premio: GUERRA.leagueChestReward(GUERRA.warReward(clan.rank, cfg), liga.chestBonusPct, liga.name) };
        for (const { uid, battles } of clan.members) if (battles >= cfg.minBattlesForChest && !esProfe(uid)) encarga(userIdDe(uid), `guerra:${wk}`, que);
      }
    }
  }

  // ───────── apuntar lo que ha pasado ─────────

  /** Lo que ve un profe de sus batallas, y las que no dan nada: no se guarda, solo es para contarlo. `${uid} ${sala}` → { t, que? , nada? } */
  const sueltos = new Map();
  const suelto = (uid, sala, dato) => { for (const [k, { t }] of sueltos) if (ctx.now() - t > SIN_PREMIO_MS) sueltos.delete(k); sueltos.set(`${uid} ${sala}`, { t: ctx.now(), ...dato }); };

  /** @returns {boolean} false si ya estaba, o esa cuenta ya no existe */
  function encarga(userId, clave, que, t) {
    try { return losEncargos().pon(userId, clave, { ...que, clave }, t); } catch (error) {
      if (!String(error.code).startsWith('SQLITE_CONSTRAINT')) throw error;      // se ha borrado mientras jugaba
      return false;
    }
  }

  function encargosDe(aula, { sala: ruta, duo, meta, uids, r: motivo, suyos }) {
    const t = ctx.now(), sala = ruta.split('/')[2], players = fuera(en(aula.almacen.datos, ruta.split('/')))?.players ?? {}, nick = (uid) => players[uid]?.nick ?? 'Compañero';
    return uids.map((uid, i) => {
      const { resultado, meFui, mateFue, resumen } = suyos[i], rival = uids[1 - i];
      const comun = { tipo: 'batalla', sala, clase: aula.groupId, t, modo: meta.mode === 'touchdown' ? 'touchdown' : 'classic', resultado, motivo, meFui, segundos: resumen.durationSec, resumen, liga: 0 };
      if (duo) return { ...comun, duo: { mate: nick(uids[i ^ 1]), mateFue, rivales: uids.filter((_, j) => j >> 1 !== i >> 1).map(nick) } };
      const guerra = meta.war === true, desafio = typeof meta.ev === 'string' ? meta.ev : null;
      return {
        ...comun, rival: { uid: rival, nick: nick(rival), trophies: players[rival]?.trophies ?? null }, estadio: meta.stadiumId ?? null,
        amistosa: meta.friendly === true, eleccion: meta.draft === true, liga: !guerra && !desafio && (meta.lg === 1 || meta.lg === 2) ? meta.lg : 0, desafio,
        guerra: guerra ? { puntos: GUERRA.warPoints(resultado, meFui, motor().guerra) } : null,
      };
    });
  }

  linea.premios = {
    encarga,
    cursoNuevo(aula) {
      const curso = en(aula.almacen.datos, ['classes', aula.codigo, 'meta', 'season']);
      if (curso) for (const userId of sql.alumnos.all(aula.groupId)) encarga(userId, `curso:${curso}`, { tipo: 'curso', curso });
    },
    /** Se ha cobrado: lo que ve toda la clase, al día (services/royale/ordenes.js). */
    cobrado(userId, { tipo, liga, desafio, clase }, partida) {
      const uid = uidDe(userId);
      if (tipo !== 'batalla' || (liga !== 1 && !desafio) || !ctx.services.groups.ofStudent(userId).some(({ id }) => id === clase)) return;
      linea.conAula(clase, ({ almacen, codigo, apodos }) => {
        const fila = liga === 1 ? motor().filaDeLiga(partida, { nick: apodos().get(uid), avatar: en(almacen.datos, ['leagueRank', codigo, `s${partida.onlineLeague?.season?.index}`, uid, 'a']) ?? partida.cosmetics?.equipped?.avatar }) : null;
        if (fila) almacen.escribe(SERVIDOR, [[`leagueRank/${codigo}/s${fila.s}/${uid}`, { ...fila, at: ctx.now() }]]);
        if (desafio && partida.events?.challengesDone?.[desafio]) almacen.escribe(SERVIDOR, [[`eventDone/${codigo}/${desafio}/${uid}`, true]]);
      });
    },
    /** Qué ha pasado con esa batalla, para su pantalla: { encargos } con lo que falta por cobrar, o { nada: por qué } si no da nada. */
    deSala(userId, sala) {
      const dato = sueltos.get(`${uidDe(userId)} ${sala}`);
      return { encargos: [...losEncargos().faltan(userId), ...(dato?.que ? [dato.que] : [])], ...(dato?.nada && { nada: dato.nada }), ...(dato?.mazo && { mazo: dato.mazo }) };
    },
  };

  return {
    abre(aula) { cofres(aula); devuelveGuerra(aula); },
    limpia: cofres,

    antes(aula, auth, sets, _antes, ahora) {
      for (const [camino, valor] of sets) {
        if (valor === null) continue;
        const [coleccion, , , cuarto] = camino;
        if (SALAS.has(coleccion) && (camino.length === 3 || cuarto === 'players')) { const no = porQueNoEntra(auth.uid, camino, ahora); if (no) return no; }
        if (coleccion === 'clanWar') {
          const suyo = camino.slice(0, 5), habia = en(aula.almacen.datos, suyo), queda = en(ahora, suyo), igual = (c) => (habia?.[c] ?? 0) === (queda?.[c] ?? 0);
          if (!['p', 'b', 'db', 'lr', 'pend'].every(igual)) return 'premios: la guerra la apunta el servidor';
        }
        if (coleccion === 'leagueRank') {
          const pone = en(ahora, camino.slice(0, 4)), liga = ficha(auth.uid)?.onlineLeague;
          if (pone.p !== liga?.points || pone.g !== liga?.season?.battles || pone.s !== liga?.season?.index) return 'premios: esos puntos no son los suyos';
        }
        if (coleccion === 'playerClan' && camino[1] === auth.uid && !en(aula.almacen.datos, ['clanInv', auth.uid, valor])) {
          const clan = en(aula.almacen.datos, ['clanMeta', valor]);      // sin clan de antes, lo está haciendo él
          if (clan?.type === 'open' && clan.minTr > trofeosDe(auth.uid)) return 'premios: ese clan pide más trofeos';
        }
        if (coleccion === 'eventDone' && !ficha(auth.uid)?.superados?.[camino[2]]) return 'premios: ese desafío no está superado';
      }
      return null;
    },

    despues(aula, auth, sets) {
      for (const [camino, valor] of sets) {
        if (valor === null) continue;
        const [coleccion, , id, cuarto] = camino;
        if (auth !== SERVIDOR) {
          if (coleccion === 'presence' && camino.length >= 3) arreglaPresencia(aula, auth.uid, camino);
          if ((coleccion === 'players' && camino[1] === auth.uid) || (coleccion === 'clanMembers' && camino[2] === auth.uid)) arreglaCopas(aula, auth.uid, camino);
          if (SALAS.has(coleccion) && cuarto === 'players') arreglaFicha(aula, auth.uid, camino);
        }
        if (!SALAS.has(coleccion) || cuarto !== 'meta' || (valor !== 'playing' && !(esNodo(valor) && valor.status === 'playing'))) continue;
        const ruta = camino.slice(0, 3), sala = fuera(en(aula.almacen.datos, ruta));
        if (sala.meta?.status !== 'playing') continue;
        if (!aula.arbitro.batalla(ruta.join('/'))) {      // el árbitro, que va delante, no la ha cogido
          const nada = linea.batallas() >= linea.opciones.batallas ? SIN_PREMIO.llenas : SIN_PREMIO.noVale;
          for (const uid of Object.keys(sala.players ?? {})) suelto(uid, id, { nada });
        } else if (sala.meta.war === true) for (const uid of [sala.meta.host, sala.meta.guest]) empiezaGuerra(aula, { ...sala, id }, uid);
      }
    },

    /** Una batalla ha acabado. Se llama una sola vez por batalla, también si el servidor se ha reiniciado en medio; y si se llamara dos, `clave` es la misma. */
    acaba(aula, final) {
      const sala = final.sala.split('/')[2];
      if (!final.suyos) {
        for (const uid of final.uids) { suelto(uid, sala, { nada: SIN_PREMIO.sinAcabar }); if (final.meta.war === true) puntua(aula, sala, uid, 0); }
        return;
      }
      const suyos = encargosDe(aula, final);
      ctx.tx(() => final.uids.forEach((uid, i) => {
        const que = suyos[i];
        if (esProfe(uid)) { suelto(uid, sala, { que: { ...que, id: `muestra:${sala}` } }); return; }      // lo ve como cualquiera, y no se apunta en ningún sitio
        if (que.guerra) que.guerra.puntos = puntua(aula, sala, uid, que.guerra.puntos);
        encarga(userIdDe(uid), final.sala, que, que.t);
      }));
    },
    /** Ha salido de la clase o se ha borrado. */
    borra(_aula, uid) { fichas.delete(uid); },
  };
}
