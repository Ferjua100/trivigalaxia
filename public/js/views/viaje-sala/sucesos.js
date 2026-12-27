// TriviGalaxia · «El Gran Viaje» · LO QUE SE ANIMA: reproduce game.events, en orden y en el tiempo que ya ha contado el servidor (eventMs()).
//
//   const player = createPlayer(v)
//   await player.play(events, { late, now })     late: ms que ya han pasado desde que salió el mensaje · now: sin animar, solo el resultado
//   player.stop()                                corta y se cumple enseguida (llega algo más nuevo, o la pestaña se ha escondido)
//   player.torn                                  ¿se cortó con una ficha en el aire? Entonces hay que rehacer el tablero antes de seguir
//
// `v`, lo que comparte la partida, está descrito en juego.js. Aquí se cambian las fichas (v.pawns) según pasan las cosas; al acabar, la partida
// las pone donde dice el servidor. Un suceso cuyo tiempo ya ha pasado no se enseña: se aplica.
import { wait } from '/js/core/dom.js';
import { diceEl, emblemCeremony, flyStar, questionIntro, shortName, WORM_COLORS } from '/js/art/tablero.js';
import { itemUsed } from '/js/views/viaje-minis/objetos.js';
import { ANIM, MINIS, eventMs } from '/shared/tablero/online.js';
import { ITEMS, RULES } from '/shared/tablero/mecanicas.js';
import { itemEl } from '/js/art/viaje/objetos.js';
import { guideEl } from '/js/art/guias/index.js';
import { line } from '/js/art/guias/frases/index.js';
import { orbitPic, trainPic, whalePic } from './dibujos.js';

export const MECHANIC = { ballena: 'la ballena', orbita: 'el giro de la órbita', tren: 'el tren' };
const WHY = { casilla: 'Casilla de planeta', lumi: 'Casilla de Lumi', emblema: 'Estación: ¡se juega el emblema!', final: 'Gran Estrella', ballena: 'La ballena' };

const MOVES = ['mueve', 'remolino', 'tren', 'giro', 'ballena'];
export function createPlayer(v) {
  let halt = null, torn = false, epoch = 0;      // epoch: lo que se quedó a medias ya no toca nada
  const { ctx } = v, sound = (name, o) => ctx.sfx.play(name, o), who = (i) => v.pawns[i]?.name ?? '';

  /** Lo que queda después de un suceso, sin enseñarlo. */
  const settle = {
    ronda: (e) => v.setRound(e.n, e.agenda),
    turno: (e) => v.setTurn(e.player, { quiet: true }),
    objeto: (e) => { v.pawns[e.player].item = null; },
    mueve: (e) => { v.pawns[e.player].cell = e.path.at(-1) ?? v.pawns[e.player].cell; },
    remolino: (e) => { v.pawns[e.player].cell = e.to; },
    emblema: (e) => { const p = v.pawns[e.player]; if (!p.emblems.includes(e.packId)) p.emblems = [...p.emblems, e.packId]; v.passes[e.player]?.refresh(); },
    baja: (e) => v.leave(e.player),
    estrellita: (e) => { v.pawns[e.player].hits = e.hits; v.passes[e.player]?.refresh(); },
    regalo: (e) => { Object.assign(v.pawns[e.player], { item: e.item, hits: 0 }); v.passes[e.player]?.refresh(); },
    premio: (e) => { for (const [id, item] of Object.entries(e.items)) { const p = v.pawns.find((x) => x.id === id); if (p) p.item = item; } },
  };
  const carried = (e) => { for (const m of e.moves) v.pawns[m.player].cell = m.to; };
  settle.tren = settle.giro = settle.ballena = carried;

  /**
   * Lo que mueve el mapa entre turno y turno. Se cuenta con una frase y un dibujo, en la tarjeta y encima del mapa, y no empieza hasta que se ha ido
   * lo que lo tapaba (la pregunta); la primera vez de la partida, además, espera a que dé tiempo a leerlo. En el móvil la cámara va con el tren.
   */
  const surprise = async (e, ms, title, text, icon, { along = null, usual = ms } = {}) => {
    const mine = epoch, lead = Math.min(ms * 0.45, Math.max(v.askLeft(), e.first ? Math.min(1100, ms - usual) : 0)), left = ms - lead - 150;
    v.turnCard.between(title, text, icon()); v.say(text);
    v.banner({ text, icon: icon(), ms: Math.max(700, Math.min(2600, ms - 300)), top: true });
    if (along && v.cam.on) v.follow(along[0]); else v.whole(true);
    if (lead) await wait(lead);
    if (mine !== epoch) return;
    if (along && v.cam.on) ride(along, left, e.moves.length, () => mine === epoch);
    const run = v.surprise.play(e, { ms: left });
    carried(e);                       // el tablero vuelve a mirar dónde está cada ficha cuando acaba
    await run;
    v.whole(false);
  };
  /** La cámara, de casilla en casilla con el tren. */
  async function ride(path, ms, stops, on) {
    const T = ANIM.tren, all = T.sale + path.length * T.paso + (stops ? T.sube + T.baja : 0), step = ms * T.paso / all;
    await wait(ms * T.sale / all);
    for (const id of path) { if (!on()) return; v.follow(id); await wait(step); }
  }
  const riders = (e) => e.moves.filter((m) => m.moved !== false && m.from !== m.to), jumps = (n) => (n === 1 ? '1 casilla' : `${n} casillas`);

  /** Quien presenta los minijuegos: el guía de quien mira. */
  const host = () => guideEl({ size: null, mood: 'happy' });

  /** Cómo se ve cada uno. */
  const show = {
    async ronda(e) {
      const soon = e.agenda === 'ballena' ? 'Al acabar, ¡viene la ballena!' : e.agenda === 'mini' ? 'Al acabar, ¡minijuego!' : '';
      settle.ronda(e); sound('reveal'); v.turnCard.between(`Ronda ${e.n}`, soon || '¡Seguimos el viaje!', e.agenda === 'ballena' ? whalePic() : soon ? host() : v.icon('star', { size: null }));
      v.say(`Ronda ${e.n}. ${soon}`);
      await v.banner({ text: soon ? `Ronda ${e.n} · ${soon}` : `Ronda ${e.n}`, ms: 1350 });
    },
    async anuncio() { v.turnCard.between('¡Viene la ballena!', 'Si aciertas, te lleva a una estación', whalePic()); sound('hyperspace'); v.say('¡Viene la ballena!'); v.tip('ballena'); await v.banner({ text: '¡Viene la ballena!', color: '#7BE7F7', ms: 1150 }); },
    async turno(e) { v.setTurn(e.player); await wait(ANIM.turno - 60); },
    async salta(e) { v.say(`${who(e.player)} está descansando.`); await v.banner({ text: `${who(e.player)} está descansando`, ms: 950 }); },
    async objeto(e) {
      settle.objeto(e); sound('powerup');
      const name = ITEMS[e.item]?.name ?? 'un truco del dado';
      v.say(`${who(e.player)} usa ${name}.`);
      await itemUsed(v.stage, { id: e.item, player: v.pawns[e.player], me: e.player === v.index, ms: ANIM.objeto - 60 });
    },
    async dado(e) {
      sound('whoosh'); v.turnCard.rolling(e.player);
      const away = v.dieInView(e.player);
      await v.board.roll(e.n);
      if (away) v.bigNumber(e.n, e.player);
      const hit = v.board.hitWish(...[e.n, e.second].filter(Boolean));
      sound(hit.length ? 'correct' : 'pop');
      if (e.second) {
        v.say(`${who(e.player)} saca un ${e.n} y un ${e.second}.`);
        v.turnCard.die([e.n, e.second]);
        v.banner({ text: `Un ${e.n} y un ${e.second}`, icon: diceEl({ size: null, value: e.second }), ms: 900 });
      } else { v.say(`${who(e.player)} saca un ${e.n}.`); v.turnCard.die([e.n]); }
      if (e.guessed?.includes(v.index)) { sound('correct'); v.say(`Un ${e.n}. ¡Lo has adivinado!`); v.turnCard.guessed(); v.board.burst(v.pawns[v.index].cell, ['#5CE1FF', '#FFFFFF', '#FFD23F']); }
    },
    /** Ha clavado el número: un momento de fiesta antes de elegir. */
    async justo(e) {
      const c = v.spec().cells[e.cells[0]], me = e.player === v.index, names = v.names(e.cells.map((id) => shortName(v.spec().cells[id].pack)));
      sound('powerup'); v.say(`¡Justo! ${me ? 'Llegas' : `${who(e.player)} llega`} a ${names}.`);
      e.cells.forEach((id) => v.board.burst(id, ['#FFD23F', '#FFFFFF', '#FFE066'])); if (v.cam.on) v.cam.fit([v.pawns[e.player].cell, ...e.cells]);
      await v.banner({ text: `¡Justo! ¡${names}!`, icon: v.icon('station', { pack: c.pack, size: null }), color: '#FFD23F', ms: ANIM.justo - 200, top: true });
    },
    async mueve(e) {
      v.wish();
      const { board } = v, mine = epoch;
      v.turnCard.travelling(e.player, e.path);
      for (const id of e.path) {
        v.follow(id); sound('key');
        await board.move(e.player, [id], { ms: Math.max(200, ANIM.paso - 30) });
        if (mine !== epoch) return;
        v.pawns[e.player].cell = id;
      }
    },
    async remolino(e) {
      sound('hyperspace'); v.say('¡Remolino! Sale por el otro lado.'); v.tip('remolino');
      const { pair } = v.spec().cells[e.from];
      v.banner({ text: '¡Atajo por el remolino!', icon: v.icon('worm', { pair, size: null }), color: WORM_COLORS[pair]?.[0], ms: 1200, top: true });
      setTimeout(() => v.follow(e.to), 700);
      await v.board.warp(e.player);
      settle.remolino(e);
    },
    async cometa(e) {
      sound('powerup'); v.say('¡Cometa! Tira otra vez.'); v.tip('cometa');
      v.banner({ text: '¡Cometa! Otra tirada', icon: v.icon('comet', { size: null }), color: '#7BE7F7', ms: 900, top: true });
      v.wish(e.player);
      await v.board.comet(e.player);
    },
    async estrella(e) {
      sound('levelUp'); v.say(`¡${who(e.player)} llega a la Gran Estrella!`); v.tip('estrella');
      v.banner({ text: '¡La Gran Estrella!', icon: v.icon('star', { size: null }), color: '#FFD23F', ms: 1250, top: true });
      await v.board.starArrive(e.player);
    },
    async palanca(e, ms) { sound('toggleOn'); v.say(`${who(e.player)} mueve la palanca. ${v.surprise.tell(e)}`); await v.surprise.play(e, { ms: ms - 80 }); },
    async pregunta(e) {
      const pack = v.packOf(e.packId), final = e.why === 'final', whale = e.why === 'ballena', mine = e.player === v.index;
      if (!pack) return;
      sound('select'); v.say(`${final ? 'La pregunta final' : `Pregunta de ${shortName(pack)}`}${mine || whale ? '' : ` para ${who(e.player)}`}.`);
      if (e.why === 'emblema' && mine) v.tip('estacion'); else if (e.why === 'lumi' && !mine) v.tip('lumi');
      await questionIntro(v.stage, { pack, from: whale ? null : v.board.pointOf(v.pawns[e.player].cell), kick: WHY[e.why] ?? WHY.casilla, title: final ? 'La pregunta final' : null, sub: whale ? 'Contestáis todos a la vez, cada cual la suya' : mine ? '¡Contestas tú!' : `Le toca a ${who(e.player)}`, ms: 1150 });
    },
    async emblema(e) {
      const p = v.pawns[e.player], pack = v.packOf(e.packId);
      sound('achievement'); v.say(`¡${p.name} gana el emblema de ${shortName(pack)}!`);
      v.board.burst(p.cell, [pack.colors[0], '#FFE066', '#FFFFFF']);
      await emblemCeremony(v.app, { pack, player: p, packs: v.packs, target: v.passes[e.player]?.slotOf(pack.id), auto: 1500, say: e.player === v.index ? line('win', '¡Bravo! ¡Uno más para tu pasaporte!') : `¡Bravo, ${p.name}!` });
      settle.emblema(e); v.passes[e.player]?.stamp(pack.id); sound('star', { index: 2 });
      if (v.hasAll(p)) { v.board.setGates(true); if (e.player === v.index) v.tip('puerta'); }
    },
    async tren(e, ms) {
      const up = riders(e);
      v.tip('tren', e.path); sound('whoosh');
      await surprise(e, ms, 'Pasa el tren', up.length ? v.takes(up) : `Avanza ${jumps(e.path.length)}. ¡Nadie a bordo!`, trainPic, { along: e.path, usual: eventMs({ ...e, first: false }) });
    },
    async giro(e, ms) {
      const up = riders(e);
      v.tip('orbita'); sound('hyperspace');
      await surprise(e, ms, 'La órbita gira', up.length ? v.takes(up.map((m) => ({ ...m, to: m.station ? m.to : null }))) : `Gira ${e.spin === 1 ? '1 puesto' : `${e.spin} puestos`}. ¡Nadie viaja!`, orbitPic, { usual: eventMs({ ...e, first: false }) });
    },
    async ballena(e, ms) { sound('hyperspace'); const up = riders(e); await surprise(e, ms, 'La ballena', up.length ? v.takes(up) : 'La ballena pasa y saluda.', whalePic); },
    async mini(e) { v.turnCard.between('¡Minijuego!', MINIS[e.id]?.name ?? '', host()); sound('countdown', { n: 0 }); v.say(`¡Minijuego! ${MINIS[e.id]?.name ?? ''}`); await v.banner({ text: `¡Minijuego! ${MINIS[e.id]?.name ?? ''}`, color: '#FF7AD9', ms: 720 }); },
    /** Un acierto en una casilla corriente: la estrellita vuela de la ficha al pasaporte. */
    async estrellita(e) {
      const pass = v.passes[e.player], me = e.player === v.index;
      if (me) v.tip('estrellita');
      v.say(`${me ? 'Enciendes' : `${who(e.player)} enciende`} una estrellita: ${e.hits} de ${RULES.hits}.`);
      await flyStar(v.app, v.board.pointOf(v.pawns[e.player].cell), pass?.hitAt(e.hits - 1), ANIM.estrellita - 240);
      settle.estrellita(e); pass?.star(e.hits - 1); sound('star', { index: e.hits - 1 });
      await wait(180);
    },
    async regalo(e) {
      const pass = v.passes[e.player], name = ITEMS[e.item].name, me = e.player === v.index;
      sound('unlock'); pass?.party(); if (me) v.tip('objeto');
      v.say(`¡Tres estrellitas! ${me ? 'Te llevas' : `${who(e.player)} se lleva`} ${name}.`);
      const shown = v.banner({ text: me ? `¡Tres estrellitas! Te llevas ${name}` : `¡Tres estrellitas! ${name} para ${who(e.player)}`, icon: itemEl(e.item, { title: null }), color: '#FFD23F', ms: ANIM.regalo - 260 });
      await wait(700); settle.regalo(e);
      await shown;
    },
    async premio(e) {
      settle.premio(e);
      const mine = ITEMS[e.items[v.pawns[v.index]?.id]];
      if (!mine) return;
      sound('unlock'); v.tip('objeto'); v.say(`Te llevas ${mine.name}.`);
      await v.banner({ text: `¡Te llevas ${mine.name}!`, color: '#5CE1FF', ms: 720 });
    },
    async baja(e) { sound('leave'); settle.baja(e); v.say(`${who(e.player)} se ha ido.`); await v.banner({ text: `${who(e.player)} se ha ido`, ms: 720 }); },
    async fin() { sound('win'); v.say('¡Fin del viaje!'); await v.banner({ text: '¡Fin del viaje!', icon: v.icon('star', { size: null }), color: '#FFD23F', ms: 1000 }); },
  };

  return {
    get torn() { return torn; },
    mend() { torn = false; },
    async play(events, { late = 0, now = false } = {}) {
      if (now || !events.length) { events.forEach((e) => settle[e.t]?.(e)); return; }
      const stopped = new Promise((res) => { halt = res; }), t0 = performance.now() - late;
      let due = 0, cut = false;
      stopped.then(() => { cut = true; });
      for (const e of events) {
        const ms = eventMs(e);
        due += ms;
        // lo que ya tendría que haber acabado no se enseña: así nadie se queda atrás, ni con un ordenador lento
        if (cut || performance.now() - t0 > due - 120) {
          // la ficha también tiene que estar ya donde la dejó esto, o lo siguiente (un remolino) saldría de otra casilla
          try { settle[e.t]?.(e); if (!cut && MOVES.includes(e.t)) v.board.place({ instant: true }); } catch (err) { console.error('[El Gran Viaje]', err); }
          continue;
        }
        let ended = false;
        const run = Promise.resolve().then(() => show[e.t]?.(e, ms)).catch((err) => { console.error('[El Gran Viaje]', e.t, err); settle[e.t]?.(e); }).then(() => { ended = true; });
        await Promise.race([run, stopped, wait(ms + 700)]);
        if (!ended) { epoch++; cut = true; if (['tren', 'giro', 'ballena', 'palanca'].includes(e.t)) v.surprise.finish(); else if (['mueve', 'remolino', 'dado'].includes(e.t)) torn = true; settle[e.t]?.(e); }
      }
      halt = null;
    },
    stop() { halt?.(); halt = null; },
  };
}
