// Clásicos · AJEDREZ · TORNEO · #/ajedrez/torneo/:code · QUIEN JUEGA (docs/TORNEO-AJEDREZ.md §6.1 a §6.3 y §6.5).
//
// El armazón: consigue el sitio en el torneo (y vuelve a él tras un corte), decide qué se ve con lo último de `ct_state` y abre SOLA la partida de cada ronda,
// que es una mesa de las de siempre (`you.table.code`, con tables-client.js y la mesa de views/ajedrez/mesa.js): nadie se levanta ni escribe un código.
// Cada pantalla pinta lo suyo (views/torneo-ajedrez/…) y se rehace cuando cambia lo que enseña; aquí solo se cambia de pantalla.
//
//   `pairs` → te-toca.js · la partida → ajedrez/mesa.js · al acabar: acaba.js (quien no gana) o mientras.js (retos, o mirar) · `between`/`dayend` → entre.js
//   `cup` → «¡Mira la pizarra!», «¡Estás en semifinales!» o su partida siguiente con el cuadro al lado (cuadro.js) · `ceremony` → fin.js · `lobby` → espera.js
//
// Salir de la pantalla es salir del torneo por hoy (`ct_leave`): su próxima ronda ya no la cuenta, y puede volver. Con la partida en juego, además, es rendirse.
// Para pruebas, `ctx.dobles = { client, tables }` pone un cliente y unas mesas de mentira (como `env.tables` en ajedrez/final.js).
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, NewVersion, confirmDialog, iconNode, toast } from '/js/ui/index.js';
import { createGuide } from '/js/art/index.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { roomTarget } from '/js/online/room-path.js';
import { tables as tables$ } from '/js/online/tables-client.js';
import { chessTournament } from '/js/online/chess-tournament-client.js';
import { soloHoja } from '/js/ui/torneo/escenas.js';
import { persona, piezasCss } from '/js/ui/torneo-ajedrez/piezas.js';
import { CHESS_TOURNAMENT, LEFT, PLAYING, RESTING } from '/shared/clasicos/ajedrez/torneo-online.js';
import { UPDATING, cleanCode } from './sala/comun.js';
import { NO_WIFI, claCss } from './clasicos/comun.js';
import { volver } from './clasicos/volver.js';
import { Cara, Premio, Puntos, Quedan, ajusta, llevas, miJuego, quedanTxt } from './torneo-ajedrez/sala.js';

const HOME = '/ajedrez', CSS = ['/css/views/torneo-escenas.css', '/css/views/torneo.css', '/css/views/ajedrez.css', '/css/views/ajedrez-tablero.css', '/css/views/ajedrez-mesa.css', '/css/views/torneo-ajedrez.css'];
const END_WAIT = 2000, MEDAL_MS = 5000, SIT_TRIES = 5, LLEGA_MS = 5000;
const PAUSA = { host: 'Un momento: tu profe ha parado los relojes.', amigos: 'Un momento: el torneo está en pausa.', net: 'Se ha ido internet. Los relojes están parados, y nadie pierde nada.', restart: 'El juego se ha actualizado. Vuestra partida está igual.' };
const piezas = { toca: () => import('./torneo-ajedrez/te-toca.js'), mientras: () => import('./torneo-ajedrez/mientras.js'), espera: () => import('./torneo-ajedrez/espera.js'), presenta: () => import('./torneo-ajedrez/presenta.js'), acaba: () => import('./torneo-ajedrez/acaba.js'),
  entre: () => import('./torneo-ajedrez/entre.js'), cuadro: () => import('./torneo-ajedrez/cuadro.js'), fin: () => import('./torneo-ajedrez/fin.js'), mesa: () => import('./ajedrez/mesa.js') };

export default async function view(ctx) {
  await claCss(); await piezasCss();
  for (const href of CSS) await useCss(href);
  soloHoja('/css/views/torneo.css');
  const ct = ctx.dobles?.client ?? chessTournament, tables = ctx.dobles?.tables ?? tables$;
  const code = cleanCode(ctx.params.code), banner = h('div.sala-banner', { role: 'status', hidden: true }), aviso = h('p.ta-pausa', { role: 'status', hidden: true }), host = h('div.cla-sala__sitio'), capa = h('div.ta-capa'), lleva = h('div.ta-lleva', { hidden: true });
  const root = h('section.view--full.cla-sala.tor-sala.cla.ta-juega', { dataset: { ver: 'aviso', juego: 'chess' } }, banner, aviso, host, lleva, capa);
  let screen = null, key = null, turn = 0, timers = [], guide = null;
  let leaving = false, acquiring = false, retry = false, lost = null, shown = false;
  let modo = { que: 'auto' }, antes = null, modoDe = '';        // lo que hace mientras espera, y de qué momento es
  let ultima = null, acabada = null, sentando = null, ending = false;      // su última partida · el código de la mesa ya acabada · la que se está abriendo
  const vistos = new Set();                                     // lo que ya se ha enseñado una vez: la medalla, las caras que vuelan
  let pregunta = null;                                          // «¿Salir de la partida?», mientras está abierta: { que, cierra }
  let estado = null, llega = null;                              // cómo estaba hace un momento · { code, until }: descansaba (o esperaba) y le ha llegado rival con la ronda empezada (§6.3)
  const go = (path, opts) => { leaving = true; return ctx.navigate(path, opts); };
  const quien = (id) => persona(ct.person(id)) ?? { id, name: 'Alguien', equipped: {} };

  const env = {
    ctx, ct, quien, capa,
    get modo() { return modo; }, get antes() { return antes; }, get ultima() { return ultima; }, get sinPizarra() { return ct.tour?.kind === 'friends'; },
    cada(ms, fn) { timers.push(setInterval(fn, ms)); },
    ir(next) { antes = modo.que === 'cuadro' ? antes : modo; modo = next.que === 'auto' ? { que: 'auto' } : next; if (next.que === 'auto') vistos.add('medalla'); paint(true); },
    visto(what) { const was = vistos.has(what); vistos.add(what); return was; },
    salir: (to = HOME) => { if (to === HOME) volver(ctx, HOME); else ctx.navigate(to); },
    repasa: (game = null) => repasa(game), repasaFinal: () => repasaFinal(),
    amigos: null,
  };

  /* ---------- pantallas ---------- */
  function drop() { turn++; ending = false; for (const t of timers.splice(0)) clearInterval(t); screen?.destroy?.(); screen = null; guide?.destroy(); guide = null; capa.replaceChildren(); }
  function notice({ mood = 'sad-soft', title, text, actions = [home()] }) {
    drop(); key = 'aviso'; retry = false; root.dataset.ver = 'aviso'; aviso.hidden = true; lleva.hidden = true;
    guide = createGuide({ size: 150, mood });
    mount(host, h('div.cla-aviso', { role: 'alert' }, guide.el, h('h1', title), text ? h('p', text) : null, h('div.cla-aviso__b', actions)));
    host.querySelector('.btn')?.focus();
    ctx.setTitle(title);
  }
  const loading = (text = 'Entrando en el torneo…') => { drop(); key = 'cargando'; root.dataset.ver = 'aviso'; mount(host, h('p.cla-cargando', { role: 'status' }, text)); };
  const home = (label = 'Volver') => Button({ label, variant: 'ghost', size: 'lg', sound: 'back', dataset: { act: 'inicio' }, onClick: () => { leaving = true; volver(ctx, HOME); } });
  const again = (label = 'Volver a entrar') => Button({ label, icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: () => { acquire(); } });

  /** Su mesa de esta ronda, si ya está abierta aquí y se está jugando. */
  const mesaDe = (you) => (you?.table && tables.room?.code === you.table.code ? tables.room : null);
  /** Cómo le ha ido en esta ronda: de su lista y, si aún no ha llegado, de lo que se ha visto aquí. */
  function resultado({ tour, you }) {
    const x = you.log.find((l) => l.round === tour.round && l.rival !== null);
    if (x) return x.got;
    return ultima && ultima.round === tour.round ? (ultima.won === 'draw' ? 1 : ultima.won === ultima.colour ? 2 : 0) : null;
  }
  /** La cabeza de la sala mientras otros juegan, según cómo le haya ido. */
  function cabeza(s, que) {
    const { tour, you } = s, got = resultado(s), label = tour.phase === 'resume' ? 'Partidas a medias' : tour.stage === 'semis' ? 'Semifinales' : tour.stage === 'final' ? 'La Gran Final' : `Ronda ${tour.round}${tour.rounds ? ` de ${tour.rounds}` : ''}`, quedan = Quedan(env, s, label);
    const mira = tour.finale?.over ? 'La Gran Final ha terminado. ¡Enseguida la vemos!' : tour.stage === 'semis' ? 'Y ahora, a mirar las semifinales.' : tour.stage === 'final' ? 'Y ahora, a mirar la Gran Final.' : '';
    const premio = ultima?.round === tour.round ? Premio(ultima.rewards) : null, conPuntos = you.half !== undefined;
    if (que === 'descansa') return { titulo: 'Esta ronda descansas', sub: `Sois ${tour.here % 2 ? tour.here : tour.here + 1}: en cada ronda descansa una persona distinta.${you.left?.[1] > 0 ? ' La próxima la juegas.' : ''}`, extra: [conPuntos ? Puntos(you, { mas: '+1' }) : Puntos(you), quedan] };
    if (que === 'tarde') return { titulo: '¡Ya estás!', sub: you.left?.[1] > 0 ? 'Juegas en la próxima ronda.' : 'Mientras, retos o a mirar.', extra: quedan };
    if (que === 'medias') return { titulo: 'Primero, las partidas a medias', sub: 'Enseguida seguimos. Mientras, retos o a mirar.', extra: [Puntos(you), quedan] };
    if (got === 2) return { titulo: '¡Has ganado!', sub: mira || llevas(you), extra: [premio, conPuntos ? Puntos(you, { mas: '+1' }) : Puntos(you), quedan] };
    if (got === 1) return { titulo: 'Tablas: empate', sub: mira || llevas(you), extra: [premio, conPuntos ? Puntos(you, { mas: '+½' }) : Puntos(you), quedan] };
    if (got === 0) return { titulo: '¡Bien jugado!', sub: `Ha ganado ${quien(you.rival).name}. ${mira || quedanTxt(you.left)}`.trim(), extra: [premio, quedan] };
    return { titulo: '¡Ya estás!', sub: mira || 'Mientras, retos o a mirar.', extra: [Puntos(you), quedan] };
  }
  /** Qué pantalla toca: [clave, de qué archivo, cómo se hace]. La clave lleva todo lo que, al cambiar, obliga a rehacerla. */
  function decide(s) {
    const { tour, you } = s, { phase, stage } = tour, base = `${phase}|${stage}|${tour.round}|${you.state}|${you.cup ?? ''}`, cuadro = Boolean(tour.cup) || tour.round >= 2;
    const mientras = (que, m = modo) => [`mientras|${base}|${que}|${m.que}|${m.que === 'mira' ? `${m.n}|${tour.tables.map((x) => x.state[0]).join('')}` : ''}`, 'mientras', (M) => M.Mientras({ ...env, modo: m }, s, { cabeza: cabeza(s, que), cuadro: cuadro && Boolean(tour.cup) })];
    if (modo.que === 'cuadro' && !['pairs', 'ceremony', 'lobby'].includes(phase) && !tour.reveal) return [`cuadro|${base}|${tour.cup ? JSON.stringify(tour.cup) : ''}`, 'cuadro', (M) => M.VerCuadro(env, s)];
    if (phase === 'lobby') return [`espera|${tour.round}|${Boolean(s.host)}`, 'espera', (M) => { env.amigos = tour.kind === 'friends' ? (now) => M.Amigos(env, now) : null; return M.Espera(env, s); }];
    if (phase === 'ceremony' && tour.reveal) return ['pizarra|copa', 'toca', (M) => M.MiraPizarra(env, s)];
    if (phase === 'ceremony') return [`fin|${tour.champion}|${you.cup ?? ''}|${Boolean(you.prize)}`, 'fin', (M) => M.Final(env, s)];
    if (phase === 'pairs') {
      if (you.state === 'resting') return stage !== 'rounds' && tour.cup ? [`presenta|${base}`, 'presenta', (M) => M.Presenta(env, s)] : [`descansas|${base}`, 'presenta', (M) => M.Descansas(env, s)];
      return you.rival ? [`toca|${base}|${you.rival}|${you.colour}`, 'toca', (M) => M.TeToca(env, s)] : mientras('tarde', { que: 'reto' });
    }
    if (phase === 'cup') {
      if (tour.reveal) return [`pizarra|${stage}`, 'toca', (M) => M.MiraPizarra(env, s)];
      const juego = you.cup === 'final' ? tour.cup?.final : you.cup === 'semis' ? tour.cup?.semis?.find((g) => g.ids.includes(you.id)) : null;
      if (juego && juego.ids.every((id) => id !== null)) return [`entras|${base}|${juego.ids}`, 'toca', (M) => M.Entras(env, s)];
      return [`siguiente|${base}|${you.rival}|${Boolean(you.tied)}`, 'cuadro', (M) => M.Siguiente(env, s)];
    }
    if (phase === 'between') return [`entre|${base}|${Boolean(you.can)}`, 'entre', (M) => M.Entre(env, s)];
    if (phase === 'dayend') {
      const mia = tour.tables.find((x) => x.state === 'saved' && (x.white === you.id || x.black === you.id));
      return mia ? [`guardada|${mia.n}`, 'entre', (M) => M.Guardada(env, s, mia)] : [`entre|${base}`, 'entre', (M) => M.Entre(env, s)];
    }
    // se está jugando: `resume`, `round`, `semis` o `final`
    const viva = you.state === 'playing' && you.table && acabada !== you.table.code;
    if (viva && llega?.code === you.table.code && Date.now() < llega.until) return [`llega|${you.table.code}`, 'toca', (M) => M.TeToca(env, s, { llega: true })];
    if (viva) return mesaDe(you) && ['playing', 'paused'].includes(tables.room.phase) ? [`mesa|${you.table.code}`, 'mesa', null] : [`abriendo|${you.table.code}`, null, null];
    const juego = miJuego(tour, you.id);
    if (juego?.state === 'tie') return [`cortita|${juego.n}|${juego.first}`, null, () => Cortita(s, juego)];
    const hecha = you.state === 'done' || (you.state === 'playing' && acabada === you.table?.code);
    if (hecha) {
      const got = resultado(s);
      if (stage === 'final' && tour.finale?.over && you.cup === 'final' && modo.que === 'auto') return [`final-acabada|${base}`, 'fin', (M) => M.FinalAcabada(env, s, got)];
      if (stage === 'semis' && you.cup === 'bronze' && you.log.at(-1)?.round === tour.round && !vistos.has('medalla')) return [`bronce|${base}`, 'fin', (M) => { ctx.timeout(() => { if (key?.startsWith('bronce|')) env.ir({ que: 'auto' }); }, MEDAL_MS); return M.BronceYa(env, s); }];
      if (stage === 'semis' && you.cup === 'final' && modo.que === 'auto') return [`gana-semi|${base}|${JSON.stringify(tour.cup.semis.map((g) => g.won))}`, 'cuadro', (M) => M.GanaSemi(env, s)];
      if (modo.que === 'auto' && got === 0 && ultima?.round === tour.round && ultima.moves) return [`no-gana|${base}`, 'acaba', (M) => M.NoGana(env, s)];
      return mientras('hecha', modo.que === 'auto' ? { que: 'mira' } : modo);
    }
    if (you.state === 'resting') return modo.que === 'auto' && stage !== 'rounds' && tour.cup ? [`presenta|${base}`, 'presenta', (M) => M.Presenta(env, s)] : mientras('descansa', modo.que === 'auto' ? { que: 'reto' } : modo);
    return mientras(you.state === 'late' ? 'tarde' : phase === 'resume' ? 'medias' : 'espera', modo.que === 'auto' ? { que: 'reto' } : modo);
  }
  /** «¡Empate! Otra partida cortita, con los colores cambiados»: 12 s, y se abre sola (§4.7). */
  function Cortita(s, juego) {
    const { tour, you } = s, final = juego === tour.cup.final, first = juego.first, pasa = first === null ? '' : first === you.id ? (final ? 'Si volvéis a empatar, la Copa es para ti: llegaste por delante.' : 'Si volvéis a empatar, pasas tú: llegaste por delante.') : final ? `Si volvéis a empatar, la Copa es para ${quien(first).name}, que llegó por delante.` : `Si volvéis a empatar, pasa ${quien(first).name}, que llegó por delante.`;
    return { el: h('section.ta-sala.ta-atento.es-cortita', h('span.ta-atento__cara', Cara(quien(you.id), { animated: true })), h('h1', { tabindex: '-1' }, '¡Empate!'), h('p', 'Otra partida cortita, con los colores cambiados.'), h('p.ta-atento__s', '3 minutos por persona. ', pasa)) };
  }

  /** Pinta lo que toque. `force`: aunque la clave no cambie (ha cambiado lo que hace mientras espera). */
  async function paint(force = false) {
    const s = ct.state;
    if (leaving || !s || s.tour.code !== code) return;
    if (!s.you) { notice({ mood: 'think', title: 'Esta pantalla es de quien juega', text: 'Tú llevas el torneo: abre los mandos o la pizarra.', actions: [home('Salir'), Button({ label: 'Los mandos', icon: 'jugar', size: 'lg', onClick: () => go('/ajedrez/torneo/:code/mandos', { params: { code }, replace: true }) })] }); return; }
    // lo que se hace mientras se espera es de cada momento: al cambiar de ronda o de momento, vuelve a lo que toque
    const momento = `${s.tour.phase}|${s.tour.round}`;
    if (momento !== modoDe) { modoDe = momento; modo = { que: 'auto' }; antes = null; vistos.delete('medalla'); }
    // descansaba, o había llegado tarde, y con la ronda ya empezada le toca: primero se le dice con quién (5 s), y luego su partida
    const ahora = `${s.tour.round}|${s.you.state}`;
    if (PLAYING.includes(s.tour.phase) && s.tour.phase !== 'resume' && s.you.state === 'playing' && s.you.table && estado && estado !== ahora && [`${s.tour.round}|resting`, `${s.tour.round}|late`].includes(estado) && llega?.code !== s.you.table.code) {
      llega = { code: s.you.table.code, until: Date.now() + LLEGA_MS };
      ctx.timeout(() => { if (!leaving) paint(); }, LLEGA_MS + 50);
    }
    estado = ahora;
    if (PLAYING.includes(s.tour.phase) && s.you.table && s.you.state === 'playing' && acabada !== s.you.table.code) sit(s.you.table.code);
    chrome(s);
    if (ending) return;                                  // se está viendo la última jugada
    const [next, file, make] = decide(s);
    if (next === key && !force) { screen?.update?.(s); return; }
    if (next.startsWith('mesa|')) { if (key !== next) showTable(next); return; }
    if (next.startsWith('abriendo|')) { if (key !== next) { loading('Colocando las piezas…'); key = next; } return; }
    drop(); key = next; root.dataset.ver = 'torneo';
    const mine = turn;
    let made;
    try { made = make(file ? await piezas[file]() : null); } catch (e) { console.error('[Torneo de ajedrez]', e); if (mine === turn) { key = null; notice({ mood: 'think', title: 'No se ha podido cargar', text: NO_WIFI, actions: [home('Salir'), again()] }); } return; }
    if (mine !== turn || leaving) { made?.destroy?.(); return; }
    screen = made; mount(host, made.el); ajusta(host);
    if (shown) made.onShow?.();
    if (made.confeti && !vistos.has('confeti')) { vistos.add('confeti'); ctx.timeout(() => ctx.fx?.confetti?.(), 250); }
    ctx.setTitle(CHESS_TOURNAMENT.name);
    // el foco, en el título o en el botón que toca: así lo primero que se oye es dónde se está, y con el teclado basta un Intro
    (host.querySelector('[data-autofocus]:not([disabled])') ?? host.querySelector('h1'))?.focus({ preventScroll: true });
  }
  /** Lo que va por encima de todas: la pausa, la cortita y, con amigos, lo de quien lo lleva. */
  function chrome(s) {
    const { tour, you, host: mine } = s, juego = miJuego(tour, you.id), by = tour.paused?.by;
    const text = by ? (by === 'host' && tour.kind === 'friends' ? PAUSA.amigos : PAUSA[by] ?? PAUSA.host) : juego?.leg === 2 && juego.state === 'playing' ? `Partida cortita: 3 minutos. ${juego.first === null ? '' : juego === tour.cup?.final ? (juego.first === you.id ? 'Si volvéis a empatar, la Copa es para ti: llegaste por delante.' : `Si volvéis a empatar, la Copa es para ${quien(juego.first).name}, que llegó por delante.`) : juego.first === you.id ? 'Si volvéis a empatar, pasas tú.' : `Si volvéis a empatar, pasa ${quien(juego.first).name}.`}` : '';
    aviso.hidden = !text; aviso.classList.toggle('es-cortita', !by && Boolean(text)); if (aviso.textContent !== text) aviso.textContent = text;
    // con amigos lo lleva quien lo creó, que también juega: pausar, solo entre rondas, y «Acabar por hoy», que siempre guarda (§6.4)
    const puede = Boolean(mine) && tour.kind === 'friends' && ['between', 'cup', 'dayend'].includes(tour.phase), k = puede ? `${Boolean(by)}|${tour.phase}` : '';
    lleva.hidden = !puede;
    if (lleva.dataset.k !== k) {
      lleva.dataset.k = k;
      const pide = (what, o) => ct.do(what, o).catch((e) => toast(e?.message ?? 'Ahora no se puede.', { type: 'info', id: 'ct-lleva' }));
      mount(lleva, puede ? [Button({ label: by ? 'Seguir' : 'Pausar', icon: by ? 'jugar' : 'pausa', size: 'sm', variant: 'secondary', dataset: { act: 'pausa' }, onClick: () => pide(by ? 'resume' : 'pause') }),
        tour.phase === 'dayend' ? null : Button({ label: 'Acabar por hoy', icon: 'calendario', size: 'sm', variant: 'ghost', dataset: { act: 'acabar' }, onClick: async () => { if (await confirmDialog({ title: '¿Acabar por hoy?', message: 'El torneo se guarda como está y seguís otro día.', confirmLabel: 'Acabar por hoy', cancelLabel: 'Seguir jugando' })) pide('later', { tables: 'save' }); } })] : []);
    }
  }

  /* ---------- la partida: una mesa de las de siempre ---------- */
  /** Se sienta en su mesa de esta ronda: ya tiene el sitio (lo ha puesto el torneo), solo hay que pedirla. Si tarda en estar, se insiste un poco; si no hay manera, se dice. */
  const intentos = new Map();
  async function sit(table) {
    if (sentando === table || tables.room?.code === table || (intentos.get(table) ?? 0) >= SIT_TRIES) return;
    sentando = table;
    while (!leaving && sentando === table && tables.room?.code !== table && ct.you?.table?.code === table) {
      const n = (intentos.get(table) ?? 0) + 1; intentos.set(table, n);
      try { await tables.connect(); await tables.resume(table); } catch (e) { if (!['timeout', 'offline', 'server_restarting', 'room_not_found', 'not_in_room', 'rate_limited'].includes(e?.code)) console.error('[Torneo de ajedrez] mesa', e); }
      if (tables.room?.code === table || n >= SIT_TRIES) break;
      await new Promise((ok) => { setTimeout(ok, 500 * n); });
    }
    if (sentando === table) sentando = null;
    if (leaving) return;
    if (tables.room?.code === table) paint();
    else if (ct.you?.table?.code === table && key === `abriendo|${table}`) notice({ mood: 'think', title: 'Tu partida no se abre', text: 'Tu sitio está guardado, y tu reloj no ha empezado sin ti.', actions: [home('Salir'), Button({ label: 'Probar otra vez', icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: () => { intentos.delete(table); key = null; paint(); } })] });
  }
  async function showTable(next) {
    drop(); key = next; root.dataset.ver = 'table';
    const mine = turn;
    mount(host, h('p.cla-cargando', { role: 'status' }, 'Colocando las piezas…'));
    let mod;
    try { mod = await piezas.mesa(); } catch (e) { console.error('[Torneo de ajedrez]', e); if (mine === turn) { key = null; notice({ mood: 'think', title: 'No se ha podido cargar la partida', text: NO_WIFI, actions: [home('Salir'), again()] }); } return; }
    if (mine !== turn || leaving || !tables.room) { if (mine === turn) { key = null; paint(); } return; }
    const el = h('div.aj-sala', { tabindex: '-1' });
    const table = mod.mountChess(el, { act: (move) => tables.act(move), emote: (kind, id) => tables.emote(kind, id), sfx: ctx.sfx, settings: ctx.session.me?.settings ?? null, leave: () => env.salir(), here: () => tables.here(), finish: () => tables.finish(), mute: (id, on) => tables.mute(id, on) });
    table.update(tables.room);
    screen = { el, update() {}, room: (room) => table.update(room), end: (room) => table.end(room), onEmote: (m) => table.emote(m), destroy: () => table.destroy() };
    mount(host, el); ctx.music?.play?.('juego');
    if (document.activeElement === document.body || !host.contains(document.activeElement)) el.focus({ preventScroll: true });
  }
  /** Lo que ha pasado en la partida, para las pantallas de después: se guarda aquí porque la mesa se cierra a los 15 s. */
  async function keep(room) {
    const s = ct.state, color = room.you.seat === null ? null : (room.you.seat === room.state.white ? 'w' : 'b'), win = room.final?.winners?.[0] ?? null;
    let sub = '';
    try { const { ending, follow } = await import('./ajedrez/voz.js'); sub = ending(room, follow(String(room.state.moves ?? ''))).sub ?? ''; } catch { /* sin la frase */ }
    ultima = { code: room.code, round: s?.tour.round ?? 0, moves: String(room.state.moves ?? ''), colour: color, won: win === null ? 'draw' : (win === room.state.white ? 'w' : 'b'), reason: room.final?.reason ?? null, rewards: room.final?.you?.rewards ?? null, sub,
      white: room.people.find((p) => p.seat === room.state.white), black: room.people.find((p) => p.seat === 1 - room.state.white) };
    if (ultima.rewards) ctx.session.refresh().catch(() => {});
  }
  function onRoom(room) {
    if (leaving || !room) return;
    const mine = ct.you?.table?.code === room.code || key === `mesa|${room.code}`;
    if (!mine) return;
    if (room.phase === 'finished') {
      if (acabada === room.code || ending) return;
      if (key === `mesa|${room.code}` && screen?.end) {
        ending = true;                                   // la última jugada se ve en la mesa, antes de lo demás
        const at = turn, done = async () => { await keep(room); acabada = room.code; if (at === turn) { ending = false; ctx.music?.play?.('menu'); paint(); } };
        Promise.resolve(screen.end(room)).then(done, done);
      } else keep(room).then(() => { acabada = room.code; paint(); });
      return;
    }
    if (key === `mesa|${room.code}`) screen?.room?.(room); else paint();
  }

  /* ---------- repasar ---------- */
  async function repasa(game = null) {
    const { openReplay } = await import('./ajedrez/repasar.js'), you = ct.you, g = game ?? (ultima && { moves: ultima.moves, colour: ultima.colour, rival: you?.rival, got: ultima.won === 'draw' ? 1 : ultima.won === ultima.colour ? 2 : 0 });
    if (!g?.moves || leaving) return;
    const yo = quien(you.id), otro = quien(g.rival), white = g.colour === 'w' ? yo : otro, black = g.colour === 'w' ? otro : yo;
    openReplay({ moves: g.moves, white, black, flip: g.colour === 'b', result: g.got === 1 ? '1/2-1/2' : (g.got === 2) === (g.colour === 'w') ? '1-0' : '0-1', date: new Date().toISOString(), host: capa, under: [host], sub: g.got === 2 ? 'Ganaste' : g.got === 1 ? 'Tablas: un empate' : `Ganó ${otro.name}` });
  }
  async function repasaFinal() {
    const { openReplay } = await import('./ajedrez/repasar.js'), { tour } = ct.state ?? {}, f = tour?.cup?.final;
    if (!tour?.finale || leaving) return;
    const t = tour.tables.find((x) => x.n === f?.n), [a, b] = f?.ids ?? [];
    openReplay({ moves: `${tour.finale.from ?? ''}${tour.finale.moves ?? ''}`, white: quien(t?.white ?? a), black: quien(t?.black ?? b), date: new Date().toISOString(), host: capa, under: [host], sub: `La Gran Final · Ganó ${quien(tour.champion).name}` });
  }

  /* ---------- conseguir el sitio ---------- */
  async function acquire() {
    if (acquiring || leaving) return;
    acquiring = true; loading();
    try {
      await ct.connect();
      if (leaving) return;
      if (ct.tour?.code === code && ct.role !== 'board') await ct.resume(code).catch((e) => { if (e?.code === 'not_in_room') return ct.join({ code }); throw e; });
      else await ct.join({ code });
      key = null;
      if (!leaving) await paint();
    } catch (e) { if (!leaving) joinFailed(e); } finally { acquiring = false; }
  }
  function joinFailed(e) {
    const say = {
      room_not_found: ['Este torneo no está abierto', 'Puede que haya acabado por hoy, o que el código no esté bien escrito.', [home(), Button({ label: 'Probar otro código', size: 'lg', onClick: () => go('/unirse') })]],
      ct_closed: ['El torneo sigue otro día', 'Cuando lo abran, te avisamos para entrar.'],
      ct_class_only: ['Este torneo es de una clase', 'Pide a tu profe el código de la clase.'],
      ct_full: ['Ahora mismo no cabe nadie más', 'Prueba en un ratito.', [home(), again('Probar otra vez')]],
      room_full: ['El torneo está lleno', 'Ya no cabe nadie más.', [home(), again('Probar otra vez')]],
      mode_off: [RESTING, '¡Hay más juegos!'],
      online_off: ['Ahora no puedes jugar en línea', 'Pide a un adulto que lo active en la Zona de adultos.'], online_private_only: ['Ahora no puedes jugar en línea', 'Pide a un adulto que lo active en la Zona de adultos.'],
      rate_limited: ['¡Vas muy deprisa!', 'Espera unos segundos y prueba otra vez.', [home(), again()]],
      already_in_room: ['Ya estás en otra partida', e.details?.code ? 'Termínala o sal de ella antes de entrar en el torneo.' : e.message, [home(), e.details?.code && e.details.code !== code ? Button({ label: 'Volver a mi partida', icon: 'jugar', size: 'lg', dataset: { act: 'mi-partida' }, onClick: () => go(...roomTarget(e.details)) }) : again()]],
    }[e.code];
    if (e.code === 'client_outdated') { drop(); key = 'aviso'; root.dataset.ver = 'aviso'; mount(host, NewVersion({ text: 'Recarga la página para entrar en el torneo. Tu sitio está guardado.' })); } else if (say) notice({ mood: e.code === 'mode_off' ? 'sleep' : 'think', title: say[0], text: say[1], actions: say[2] });
    else if (e.code === 'server_restarting') { notice({ mood: 'sleep', title: UPDATING.title, text: 'En un momento volvemos, y entrarás sin hacer nada.', actions: [home('Salir')] }); retry = true; } else {
      notice({ mood: 'think', title: e.isNetwork ? 'No hay conexión con el juego' : 'No se ha podido entrar', text: e.isNetwork ? 'Comprueba el wifi. Tu sitio en el torneo te espera.' : e.message, actions: [home('Salir'), again()] });
      retry = Boolean(e.isNetwork);
    }
  }
  function onLeft(msg) {
    if (leaving || (msg.code && msg.code !== code)) return;
    lost = msg.reason;
    const text = LEFT[lost];
    if (lost === 'left') { ctx.timeout(() => { if (!leaving && !ct.state) go(HOME, { replace: true }); }, 700); return; }      // he salido desde otra pestaña
    if (lost === 'finished' && key?.startsWith('fin|')) return;                 // el torneo se ha cerrado: su premio se queda a la vista
    if (lost === 'dayend') { notice({ mood: 'happy', title: '¡Hasta el próximo día!', text: 'El torneo se queda guardado. Cuando lo abran otra vez, te avisamos para entrar.', actions: [home('Salir')] }); return; }
    if (lost === 'elsewhere') { notice({ mood: 'surprised', title: 'Sigues en otro sitio', text, actions: [home('Salir'), again('Jugar aquí')] }); return; }
    notice({ mood: lost === 'mode_off' ? 'sleep' : 'sad-soft', title: lost === 'mode_off' ? RESTING : lost === 'finished' ? 'El torneo ha terminado' : text ?? 'Has salido del torneo', text: lost === 'mode_off' ? 'El torneo se queda guardado.' : lost === 'finished' ? '¡Qué bien habéis jugado!' : '' });
  }

  /* ---------- cortes ---------- */
  let cut = false, bannerHide = 0;
  const say = (cls, ...text) => { clearTimeout(bannerHide); banner.hidden = false; banner.className = `sala-banner ${cls}`; mount(banner, cls === 'is-ok' ? iconNode('check') : h('span.sala-banner__spin', { aria: { hidden: 'true' } }), h('span', text)); };
  const quiet = () => { clearTimeout(bannerHide); cut = false; banner.hidden = true; };
  const ok = (text) => { quiet(); say('is-ok', h('b', text)); bannerHide = setTimeout(quiet, 1800); };
  function onStatus(status, prev, info) {
    if (leaving) return;
    if (status === 'open' && (retry || key === 'aviso') && retry) { quiet(); acquire(); return; }
    if (status === 'reconnecting') { cut = true; say('is-warn', h('b', info?.code === 1001 ? `${UPDATING.title}. ` : 'Volviendo a conectar… '), 'Tu sitio en el torneo está guardado.'); } else if (status === 'open') { if (cut) ok('¡Conectado otra vez!'); } else if (status === 'closed') {
      quiet();
      if (key?.startsWith('fin|') || info?.code === 1000 || info?.code === 4002) return;
      notice({ mood: 'think', title: 'Se ha cortado la conexión', text: 'Prueba otra vez: tu sitio en el torneo te espera.', actions: [home('Salir'), Button({ label: 'Reintentar', icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: async () => { await rc.reconnect().catch(() => {}); await acquire(); } })] });
    }
  }
  const offs = [
    ct.on('state', (s) => { revisaPregunta(); if (s) paint(); }), ct.on('left', (m) => { pregunta?.cierra.abort(); onLeft(m); }), ct.on('status', onStatus),
    tables.onRoom((room) => { revisaPregunta(); onRoom(room); }), tables.on('emote', (m) => screen?.onEmote?.(m)),
  ];
  ctx.onCleanup(() => { offs.forEach((off) => off()); clearTimeout(bannerHide); drop(); });

  /* ---------- salir ---------- */
  /** Lo que se deja al salir ahora mismo: su partida, la sala de espera o el torneo. */
  function alSalir() {
    const s = ct.state, room = mesaDe(s?.you);
    if (room && ['playing', 'paused'].includes(room.phase) && acabada !== room.code) return `partida|${room.code}`;
    return s?.tour.phase === 'lobby' ? 'espera' : s && ['dayend', 'ceremony'].includes(s.tour.phase) ? 'fin' : 'torneo';
  }
  /** Con «¿Salir…?» abierto ha cambiado lo que se deja (el docente ha puesto el resultado, empieza su partida): la pregunta ya no dice la verdad y se quita. */
  function revisaPregunta() { if (pregunta && pregunta.que !== alSalir()) { pregunta.cierra.abort(); pregunta = null; } }
  ctx.setLeaveGuard(async () => {
    const s = ct.state;
    if (leaving || !s || s.tour.code !== code || !s.you || ['dayend', 'ceremony'].includes(s.tour.phase)) { if (s?.tour.code === code && s.you && !leaving) { leaving = true; ct.leave().catch(() => {}); } return true; }
    const que = alSalir(), playing = que.startsWith('partida|'), rival = playing ? quien(s.you.rival).name : '';
    const q = playing ? { title: '¿Salir de la partida?', message: `Si sales ahora, gana ${rival}. Y sales del torneo por hoy.` } : que === 'espera' ? { title: '¿Salir del torneo?', message: 'Podrás volver a entrar antes de que empiece.' } : { title: '¿Salir del torneo?', message: 'Tu próxima ronda ya no la juegas. Puedes volver cuando quieras.' };
    pregunta?.cierra.abort();
    pregunta = { que, cierra: new AbortController() };
    if (!await confirmDialog({ ...q, confirmLabel: 'Salir', cancelLabel: playing ? 'Seguir jugando' : 'Quedarme', danger: true, signal: pregunta.cierra.signal })) return false;
    leaving = true;
    if (playing) await Promise.race([tables.act({ type: 'resign' }).catch(() => {}), new Promise((done) => { setTimeout(done, END_WAIT); })]);
    await Promise.race([ct.leave().catch(() => {}), new Promise((done) => { setTimeout(done, END_WAIT); })]);
    return true;
  });
  // en la mesa, Escape es de sus paneles: para salir está su botón. En lo demás, Escape cierra el cuadro o no hace nada: salir pide un botón
  ctx.keys({ Escape: () => { if (modo.que === 'cuadro') { env.ir(antes ?? { que: 'auto' }); return undefined; } return false; } });

  if (ct.tour?.code === code && ct.you && rc.connected) { await paint(); if (!key) acquire(); } else acquire();
  return { el: root, onShow() { shown = true; screen?.onShow?.(); } };
}
