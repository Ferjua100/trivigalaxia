// PARTE «clanes» (docs/ROYALE-EN-LINEA.md §10): los equipos que hacen los alumnos dentro de su clase. El juego escribe en el árbol como en el de origen y sus reglas siguen
// mandando; aquí va lo que ellas no saben mirar: los nombres, que solo haya frases hechas, las cartas que de verdad tiene cada uno, las batallas del día y su profe.
import { randomInt } from 'node:crypto';
import { en, fuera } from '../../../../shared/royale/arbol.js';
import { BATALLAS_AL_DIA, DE_CLASE, diaDe, semanaDe, sucesor } from '../../../../shared/royale/clanes.js';
import { chatFilterConfig, clanNameProblem, cleanChat, foldName } from '../../../../shared/royale/filtro.js';
import { uidDe, userIdDe } from '../../../../shared/royale/linea.js';
import { errors } from '../../../lib/errors.js';
import { isBadName } from '../../../lib/names.js';
import { GUERRA } from '../../../royale/motor.js';
import { SERVIDOR } from '../almacen.js';

const LIDER = 4, MIEMBRO = 1;
/** Lo que cuelga de un clan, con su clave. Los puntos de las guerras pasadas se quedan: son de la clase. */
const DEL_CLAN = ['clanMeta', 'clanStats', 'clanMembers', 'clanSeq', 'clanChat', 'clanDon', 'clanDonLog', 'clanReq', 'clanReports', 'clanLeague'];
const DONDE_NO_ENTRA_UN_PROFE = new Set([...DEL_CLAN, 'playerClan', 'clanNames', 'clanInv', 'clanInbox', 'clanWar', 'clanWarOf']);

const LETRAS = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
/** Una clave como las que hace el juego: los mensajes se leen por el orden de la suya. */
function clave(hora) {
  let sale = '';
  for (let i = 0, resto = hora; i < 8; i++) { sale = LETRAS[resto % 64] + sale; resto = Math.floor(resto / 64); }
  for (let i = 0; i < 12; i++) sale += LETRAS[randomInt(64)];
  return sale;
}

/** Cambia ese trozo de una regla. Si el juego de origen la cambiara, aquí se sabría: no se puede dejar pasar. */
function cambia(regla, que, trozos) {
  for (const [de, a] of trozos) {
    if (!regla[que].includes(de)) throw new Error(`royale: la regla de los clanes ya no dice «${de}»`);
    regla[que] = regla[que].replaceAll(de, a);
  }
}

export default function piezaClanes(ctx, linea) {
  const sql = {
    lee: ctx.db.prepare('SELECT save FROM royale_saves WHERE user_id = ?').pluck(),
    pon: ctx.db.prepare('UPDATE royale_saves SET save = ? WHERE user_id = ?'),
  };
  const partida = (uid) => { const texto = sql.lee.get(userIdDe(uid)); return texto ? JSON.parse(texto) : null; };
  const contenido = () => ctx.services.royale.motor().contenido;
  const esProfe = (aula, uid) => linea.cuenta?.esProfe(aula, uid) === true;
  let filtro = null;
  /** Los dos filtros: el del juego y el de la web. → el nombre arreglado, o null si no vale */
  function nombreBueno(texto) {
    const nombre = cleanChat(texto);
    filtro ??= chatFilterConfig(contenido());
    return clanNameProblem(nombre, filtro) || isBadName(nombre) ? null : nombre;
  }

  // ───────── lo que el servidor escribe ─────────

  const clanDe = ({ almacen }, uid) => en(almacen.datos, ['playerClan', uid]);
  const miembrosDe = ({ almacen }, cid) => fuera(en(almacen.datos, ['clanMembers', cid])) ?? {};
  const llaveDeSemana = () => `w${semanaDe(ctx.now())}`;

  /** Una línea de «esto ha pasado» en el clan, firmada por su profe. */
  function apuntaEnElClan(aula, cid, sc, extra) {
    const mid = clave(ctx.now()), s = (en(aula.almacen.datos, ['clanSeq', cid, 's']) ?? 0) + 1, profe = uidDe(linea.identidad.profeDe(aula.groupId));
    return [[`clanChat/${cid}/${mid}`, { u: profe, n: 'Profe', k: 'sys', sc, s, at: ctx.now(), ...extra }], [`clanSeq/${cid}`, { s, m: mid }]];
  }
  /** El clan entero, fuera. */
  function disuelve(aula, cid) {
    const { almacen } = aula, { datos } = almacen, nombre = en(datos, ['clanMeta', cid, 'name']), pares = DEL_CLAN.map((de) => [`${de}/${cid}`, null]);
    if (nombre) pares.push([`clanNames/${foldName(nombre)}`, null]);
    for (const uid of Object.keys(miembrosDe(aula, cid))) pares.push([`playerClan/${uid}`, null]);
    for (const uid in en(datos, ['clanInv']) ?? {}) if (en(datos, ['clanInv', uid, cid])) pares.push([`clanInv/${uid}/${cid}`, null]);
    almacen.escribe(SERVIDOR, pares);
  }
  /** Uno deja su clan. Si era el líder, manda otro; si era el último, el clan se acaba. `diciendolo`: queda escrito que lo ha sacado su profe. */
  function saca(aula, uid, { diciendolo }) {
    const { almacen } = aula, cid = clanDe(aula, uid), miembros = cid ? miembrosDe(aula, cid) : {};
    if (!miembros[uid]) return;
    if (Object.keys(miembros).length === 1) { disuelve(aula, cid); return; }
    const pares = [[`clanMembers/${cid}/${uid}`, null], [`playerClan/${uid}`, null], [`clanStats/${cid}`, { n: Object.keys(miembros).length - 1, chg: uid }]];
    const pedidos = fuera(en(almacen.datos, ['clanDon', cid])) ?? {};
    for (const [rid, { uid: de, st }] of Object.entries(pedidos)) if (de === uid && st === 'open') pares.push([`clanDon/${cid}/${rid}/st`, 'closed']);
    if (miembros[uid].r === LIDER) { const otro = sucesor(miembros, uid); pares.push([`clanMeta/${cid}/leader`, otro], [`clanMembers/${cid}/${otro}/r`, LIDER]); }
    if (diciendolo) pares.push(...apuntaEnElClan(aula, cid, 'teacher_kick', { a: 'Profe', b: miembros[uid].nick, w: uid }));
    almacen.escribe(SERVIDOR, pares);
  }
  function mete(aula, uid, cid) {
    const { almacen } = aula, { datos } = almacen, now = ctx.now(), ficha = fuera(en(datos, ['players', uid])) ?? {}, nick = aula.apodos().get(uid);
    const miembro = { nick, r: MIEMBRO, tr: ficha.tr ?? 0, jt: now, at: ficha.at ?? now, dw: 0, wk: semanaDe(now), dn: 0, dd: diaDe(now), ...(ficha.av && { av: ficha.av }) };
    const pares = [[`clanMembers/${cid}/${uid}`, miembro], [`playerClan/${uid}`, cid], [`clanStats/${cid}`, { n: Object.keys(miembrosDe(aula, cid)).length + 1, chg: uid }], [`clanInv/${uid}`, null]];
    for (const otro in en(datos, ['clanReq']) ?? {}) if (en(datos, ['clanReq', otro, uid])) pares.push([`clanReq/${otro}/${uid}`, null]);
    almacen.escribe(SERVIDOR, [...pares, ...apuntaEnElClan(aula, cid, 'join', { a: nick, b: nick, w: uid })]);
  }

  // ───────── donar una carta ─────────

  /** La copia sale de una partida y entra en la otra a la vez, o no pasa nada. Las monedas de quien dona van por los encargos, con su tope. → por qué no, o null */
  function dona({ f, to, c, y }, did, t) {
    const pedido = contenido().clans.requests.byRarity[y];
    return ctx.tx(() => {
      const da = partida(f), recibe = partida(to);
      if (!((da?.cards?.[c]?.shards ?? 0) >= 1)) return 'clanes: no le sobra esa carta';
      if (!recibe?.cards?.[c]) return 'clanes: quien la pidió no tiene esa carta';
      da.cards[c].shards -= 1;
      da.clan = { ...da.clan, donated: { ...da.clan?.donated, [did]: t }, pendingDonation: null };
      recibe.cards[c].shards = (recibe.cards[c].shards ?? 0) + 1;
      // con esto, al abrir el juego se reconoce como ya metida y solo se le cuenta
      recibe.clan = { ...recibe.clan, claimed: { ...recibe.clan?.claimed, [did]: t }, unseenReceived: (recibe.clan?.unseenReceived ?? 0) + 1, donations: { ...recibe.clan?.donations, received: (recibe.clan?.donations?.received ?? 0) + 1 } };
      sql.pon.run(JSON.stringify(da), userIdDe(f));
      sql.pon.run(JSON.stringify(recibe), userIdDe(to));
      linea.premios?.encarga(userIdDe(f), `donar:${did}`, { tipo: 'da', premio: { gold: pedido.gold, xp: pedido.xp }, motivo: 'donar' });
      return null;
    });
  }

  // ───────── lo que no puede hacer alguien ─────────

  function porQueNo(aula, { uid }, sets, antes, ahora) {
    const donaciones = new Map(), profe = esProfe(aula, uid);
    for (const [camino, valor] of sets) {
      const [coleccion, cid, id, campo] = camino;
      if (profe && DONDE_NO_ENTRA_UN_PROFE.has(coleccion)) return 'clanes: un profe no está en los clanes de sus alumnos';
      if (valor === null) continue;
      if (coleccion === 'clanMeta') {
        const nombre = en(ahora, ['clanMeta', cid, 'name']);
        if (en(ahora, ['clanMeta', cid, 'desc']) !== null) return 'clanes: no hay descripciones escritas';
        if (nombre !== en(antes, ['clanMeta', cid, 'name']) && nombreBueno(nombre) !== nombre) return 'clanes: ese nombre no vale';
      }
      if (coleccion === 'clanNames' && foldName(en(ahora, ['clanMeta', valor, 'name'])) !== cid) return 'clanes: ese no es el nombre del clan';
      if (coleccion === 'clanChat' && en(ahora, ['clanChat', cid, id, 'k']) === 'txt') return 'clanes: solo hay frases hechas';
      if (coleccion === 'clanInv' && esProfe(aula, cid)) return 'clanes: a un profe no se le invita';
      const nuevo = camino.length >= 3 && !en(antes, camino.slice(0, 3)) && en(ahora, camino.slice(0, 3));
      if (coleccion === 'clanDon' && nuevo) {
        const carta = contenido().cardsById[nuevo.c];
        if (carta?.rarity !== nuevo.y || !partida(uid)?.cards?.[nuevo.c]) return 'clanes: no tiene esa carta';
      }
      if (coleccion === 'clanDonLog' && nuevo) donaciones.set(id, nuevo);
      if (coleccion === 'rooms' && campo === 'players' && en(ahora, ['rooms', cid, id, 'meta', 'war']) === true && !en(antes, ['rooms', cid, id, 'players', uid]) && batallasDeHoy(aula, uid) >= BATALLAS_AL_DIA) return 'clanes: ya ha jugado las de hoy';
    }
    if (donaciones.size > 1) return 'clanes: las cartas, de una en una';
    for (const [did, donada] of donaciones) return dona(donada, did, ctx.now());      // lo último: después de esto, la escritura se hace
    return null;
  }
  function batallasDeHoy({ almacen, codigo }, uid) {
    const semana = llaveDeSemana(), cid = en(almacen.datos, ['clanWarOf', semana, uid, 'cid']), suyo = cid && en(almacen.datos, ['clanWar', codigo, semana, cid, uid]);
    return suyo?.d === diaDe(ctx.now()) ? suyo.db : 0;
  }

  // ───────── lo que hace su profe (server/routes/royale-clanes.js) ─────────

  function elClan(aula, cid) {
    const meta = en(aula.almacen.datos, ['clanMeta', cid]);
    if (!meta) throw errors.notFound('Ese clan ya no existe.');
    return meta;
  }
  function vista(aula) {
    const { almacen, codigo } = aula, { datos } = almacen, apodos = aula.apodos(), metas = fuera(en(datos, ['clanMeta'])) ?? {}, puestos = new Map(), con = new Set();
    for (const fila of linea.clanes.clasificacion(aula)) puestos.set(fila.cid, fila);
    const clanes = Object.entries(metas).map(([cid, { name, badge, type }]) => ({
      id: cid, nombre: name, escudo: badge, entrar: type,
      guerra: puestos.has(cid) ? { puesto: puestos.get(cid).rank, puntos: puestos.get(cid).points, batallas: puestos.get(cid).battles } : null,
      miembros: Object.entries(miembrosDe(aula, cid)).sort(([, a], [, b]) => b.r - a.r || a.jt - b.jt).map(([uid, { nick, r }]) => { con.add(uid); return { id: userIdDe(uid), apodo: apodos.get(uid) ?? nick, rango: r }; }),
    })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    const sueltos = [...apodos].filter(([uid]) => !con.has(uid) && !esProfe(aula, uid)).map(([uid, apodo]) => ({ id: userIdDe(uid), apodo })).sort((a, b) => a.apodo.localeCompare(b.apodo, 'es'));
    return { max: DE_CLASE.maxMembers, clanes, sueltos };
  }
  const enClase = (groupId, hace) => linea.conAula(groupId, (aula) => { hace(aula); return vista(aula); });

  linea.clanes = {
    /** La guerra de esta semana, tal como la ve la clase. */
    clasificacion({ almacen, codigo }) {
      const semana = fuera(en(almacen.datos, ['clanWar', codigo, llaveDeSemana()])) ?? {};
      return GUERRA.clanStandings(semana, fuera(en(almacen.datos, ['clanMeta'])) ?? {}, ctx.now());
    },
    lista: (groupId) => enClase(groupId, () => {}),
    renombra: (groupId, cid, texto) => enClase(groupId, (aula) => {
      const { name } = elClan(aula, cid), nombre = nombreBueno(texto);
      if (!nombre) throw errors.validation('Ese nombre no vale. De 3 a 16 letras o números, sin palabras feas.', { field: 'nombre' });
      const de = en(aula.almacen.datos, ['clanNames', foldName(nombre)]);
      if (de && de !== cid) throw errors.conflict('Ya hay un clan con ese nombre.');
      aula.almacen.escribe(SERVIDOR, [[`clanNames/${foldName(name)}`, null], [`clanNames/${foldName(nombre)}`, cid], [`clanMeta/${cid}/name`, nombre], ...apuntaEnElClan(aula, cid, 'settings', { a: 'Profe' })]);
    }),
    borra: (groupId, cid) => enClase(groupId, (aula) => { elClan(aula, cid); disuelve(aula, cid); }),
    /** @param {string|null} cid null: se queda sin clan */
    mueve: (groupId, userId, cid) => enClase(groupId, (aula) => {
      const uid = uidDe(userId);
      if (!aula.apodos().has(uid) || esProfe(aula, uid)) throw errors.notFound('Ese alumno no está en la clase.');
      if (clanDe(aula, uid) === cid) return;
      if (cid) { elClan(aula, cid); if (Object.keys(miembrosDe(aula, cid)).length >= DE_CLASE.maxMembers) throw errors.conflict('Ese clan ya está completo.'); }
      saca(aula, uid, { diciendolo: true });
      if (cid) mete(aula, uid, cid);
    }),
  };

  return {
    reglas({ rules }) {
      cambia(rules.clanStats.$cid, '.validate', [["newData.child('n').val() <= 50", `newData.child('n').val() <= ${DE_CLASE.maxMembers}`]]);
      cambia(rules.clanDon.$cid.$rid, '.write', [['now - 86400000', `now - ${DE_CLASE.openHours * 3_600_000}`], ['now - 604800000', `now - ${DE_CLASE.requestKeepDays * 86_400_000}`]]);
      cambia(rules.clanMembers.$cid.$uid.r, '.validate', [['now - 604800000', `now - ${DE_CLASE.leaderTakeoverDays * 86_400_000}`]]);
    },
    antes: porQueNo,
    /** Un clan que se acaba, lo borre quien lo borre: sus puntos de liga se van, y los que eran suyos pueden jugar ya la guerra de esta semana con otro. */
    despues({ almacen, codigo }, _auth, sets) {
      for (const [[coleccion, cid], valor] of sets) {
        if (coleccion !== 'clanMeta' || valor !== null || !cid || en(almacen.datos, ['clanMeta', cid])) continue;
        const semana = llaveDeSemana(), pares = [[`clanLeague/${cid}`, null], [`clanWar/${codigo}/${semana}/${cid}`, null]];
        for (const uid in en(almacen.datos, ['clanWarOf', semana]) ?? {}) if (en(almacen.datos, ['clanWarOf', semana, uid, 'cid']) === cid) pares.push([`clanWarOf/${semana}/${uid}`, null]);
        almacen.escribe(SERVIDOR, pares);
      }
    },
    /** Ha salido de la clase o se ha borrado. Lo que cuelga de su uid lo quita quien llama (limpieza.js); aquí, lo que lleva su nombre en otro sitio. */
    borra(aula, uid) {
      saca(aula, uid, { diciendolo: false });
      const { almacen } = aula, { datos } = almacen, apodos = new Set([aula.apodos().get(uid), en(datos, ['players', uid, 'nick'])].filter(Boolean)), pares = [];
      const mira = (coleccion, suyo) => { for (const a in en(datos, [coleccion]) ?? {}) for (const b in en(datos, [coleccion, a])) if (suyo(en(datos, [coleccion, a, b]))) pares.push([`${coleccion}/${a}/${b}`, null]); };
      mira('clanInv', ({ by }) => by === uid);
      mira('clanDonLog', ({ f, to }) => f === uid || to === uid);
      mira('clanInbox', ({ f }) => f === uid);
      mira('clanChat', ({ u, w, a, b }) => u === uid || w === uid || apodos.has(a) || apodos.has(b));
      for (const cid in en(datos, ['clanMeta']) ?? {}) {
        const manda = en(datos, ['clanMeta', cid, 'leader']);
        for (const sitio of [['clanMeta', cid, 'by'], ['clanStats', cid, 'chg']]) if (en(datos, sitio) === uid) pares.push([sitio.join('/'), manda]);
      }
      for (const cid in en(datos, ['clanDon']) ?? {}) for (const rid in en(datos, ['clanDon', cid])) if (en(datos, ['clanDon', cid, rid, 'd', uid]) !== null) pares.push([`clanDon/${cid}/${rid}/d/${uid}`, null]);
      if (pares.length) almacen.escribe(SERVIDOR, pares);
    },
  };
}
