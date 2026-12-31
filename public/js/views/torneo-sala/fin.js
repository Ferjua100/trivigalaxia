// TriviGalaxia · Modo torneo · LA CEREMONIA Y LO QUE TE LLEVAS (docs/TORNEO.md §6.2, §12.2 y §13.7).
//   CeremonyScreen(env)   con amigos, la ceremonia entera, con las escenas de la pizarra; en clase, «Mira la pizarra» y, a su hora, lo tuyo
//   EndScreen(env)        tu estampa con tu estrella, los premios y «Para contar en casa»; quien manda con amigos, «Otro torneo» y «Uno corto»
import { h, mount, animate, reducedMotion } from '/js/core/dom.js';
import { Button, RewardChips, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { emoteNews } from '/js/online/emote-news.js';
import { guideNews } from '/js/online/guide-news.js';
import { openRewards } from '/js/views/sala/comun.js';
import { Cara, Estampa, Guia, colorDeCopa, confeti, copaEl, emblemaEl, encogeNombre, nombreEl, rayos } from '/js/ui/torneo/piezas.js';
import { cielo, copa, momento, telon } from '/js/ui/torneo/escenas.js';
import { CUP_NAMES } from '/shared/torneo/online.js';
import { GALAXY } from '/shared/torneo/galaxia.js';
import { FIGURES } from '/shared/torneo/figuras.js';
import { frase, luz, persona, plural, repinta, yo } from './comun.js';

const TRIO = 3;

export function CeremonyScreen(env) { return env.to.tour.kind === 'friends' ? FriendsCeremony(env) : ClassCeremony(env); }

function FriendsCeremony(env) {
  const { ctx, to } = env, stage = h('div.tor-cere__escena'), title = h('h1.sr-only', { tabindex: -1 }, 'La ceremonia'), el = h('section.tor-cere', title, stage);
  let scene = null, key = null;
  function make({ id, page }) {
    const { ending } = to.tour, { you } = to, size = 'movil';
    if (id === 'cielo') { ctx.sfx.play('star'); env.live(`Habéis dibujado ${FIGURES[ending.shape].un}. ${luz(ending.lights)} entre todos.`); return cielo({ size, shape: ending.shape, stage: ending.stage, colors: ending.colors, stars: ending.stars, people: to.people, mine: you.id, lights: ending.lights }); }
    if (id === 'copa') {
      const last = ending.cups.at(-1), mine = last.who === you.id;
      ctx.sfx.play('win'); if (!reducedMotion()) ctx.fx?.confetti?.();
      env.live(mine ? `¡La ${CUP_NAMES[last.cup]} es tuya!` : `${CUP_NAMES[last.cup]}: ${persona(env, last.who).name}.`);
      return copa({ size, cup: last.cup, who: persona(env, last.who), rivals: last.rivals.map((one) => persona(env, one)) });
    }
    if (id === 'momentos') { const items = ending.mentions.slice(page * TRIO, page * TRIO + TRIO); return items.length ? momento({ size, items: items.map((one) => ({ who: persona(env, one.who), text: frase(env, one) })) }) : null; }
    return telon({ size, fireworks: !!ending?.crowdGoal });
  }
  function update() {
    const now = to.tour.scene, next = now ? `${now.id}|${now.i}|${now.page}` : 'telon';
    if (next === key) return;
    key = next;
    const made = make(now ?? { id: 'telon', page: 0 });
    if (!made) return;
    scene?.stop(); scene = made; mount(stage, scene.el);
  }
  update();
  return { el, update, destroy() { scene?.stop(); } };
}

function ClassCeremony(env) {
  const { to } = env, me = yo(env), el = h('section.tor-pant.tor-mia');
  function update() {
    const { ending } = to.tour, cup = ending?.cups.find(({ who }) => who === me.id), beside = ending?.cups.find(({ rivals }) => rivals.includes(me.id)), mention = ending?.mentions.find(({ who }) => who === me.id), fan = to.you.fan;
    // la Copa Galaxia, desde su escena: quien lleva el equipo, por delante de todo; el resto, detrás de su copa y de su momento (§24.7)
    const galaxy = ending?.galaxy, lead = galaxy?.lead === me.id, crew = !lead && !cup && !mention && galaxy?.who.includes(me.id) ? galaxy : null, top = lead || crew ? GALAXY.id : cup?.cup;
    const key = JSON.stringify([cup, lead, crew && persona(env, crew.lead).name, beside, mention, ending?.shape, fan?.right]);
    repinta(el, key, () => {
      const title = lead ? `¡La ${GALAXY.name} es tuya!` : cup ? `¡La ${CUP_NAMES[cup.cup]} es tuya!` : mention ? frase(env, mention) : crew ? `¡Tu equipo gana la ${GALAXY.name}!` : beside ? '¡Qué final!' : ending?.shape ? `Habéis dibujado ${FIGURES[ending.shape].un}.` : 'Mira la pizarra';
      const text = lead && cup ? `Y la ${CUP_NAMES[cup.cup]} también.` : lead || cup ? '¡Qué torneo has hecho!' : mention ? 'Tu momento del torneo.' : crew ? ['El equipo de ', nombreEl(persona(env, crew.lead).name), '.'] : beside ? 'Has jugado por la copa.' : ending?.shape ? 'Una de esas luces es la tuya.' : '¡Empieza la ceremonia!';
      if (top || mention) env.live(title);
      return [top ? h('div.tor-mia__top', { style: colorDeCopa(top) }, rayos(colorDeCopa(top)['--cc']), copaEl(top, { size: null, animated: true }), Cara(me, { animated: true })) : h('div.tor-mia__top', rayos('#9A7BFF'), Cara(me, { animated: true }), h('span.tor-mia__g', Guia(me, mention || ending?.shape ? 'celebrate' : 'cheer'))),
        h('h1', { tabindex: -1 }, title), h('p', text), fan?.right ? h('p.tor-mia__ojo', h('b', '¡Buen ojo!'), ' Un sello para tu estampa.') : null, ending?.shape || top || mention ? h('p.tor-nota', 'Mira la pizarra.') : null];
    });
  }
  update();
  return { el, update, destroy() {} };
}

const NO_FINISH = {
  'few-answers': 'Los premios de terminar son para quien contesta la mitad o más. ¡En el próximo!', 'day-cap': 'Hoy ya has cobrado tus torneos. ¡Seguid jugando por gusto!',
  guest: 'Con una cuenta, tu estampa se queda guardada.', 'cut-short': 'Hoy ha sido cortito: cobras lo que has acertado.',
};
const NO_CUP = { 'few-people': 'Para guardar una copa hacen falta cuatro personas jugando de verdad.', 'day-cap': 'Esta copa va a tu vitrina. Las monedas de copa de hoy ya las tienes.' };

/** Lo de la Copa Galaxia, si la ha ganado mi equipo (§24.11). Sin cuenta y llevándolo, basta la frase de siempre de los invitados. */
function galaxyNote({ lead, coins, reason }) {
  if (lead && reason === 'guest') return null;
  const head = lead ? `La ${GALAXY.name} va a tu vitrina` : `Tu equipo ha ganado la ${GALAXY.name}`;
  return coins ? `${head}${lead ? `. Y ${coins} monedas para ti.` : `: ${coins} monedas para ti.`}` : `${head}.${{ 'day-cap': ' Sus monedas de hoy ya las tienes.', 'few-answers': ' Sus monedas son para quien contesta la mitad o más.' }[reason] ?? ''}`;
}

export function EndScreen(env) {
  const { ctx, to } = env, { tour } = to, me = yo(env), ending = tour.ending, own = ending?.cups.find(({ who }) => who === me.id)?.cup, won = [own, ending?.galaxy?.lead === me.id ? GALAXY.id : null].filter(Boolean), el = h('section.tor-pant.tor-res'), friends = tour.kind === 'friends';
  const title = won.length > 1 ? `¡La ${CUP_NAMES[own]} y la ${GALAXY.name} son tuyas!` : won.length ? `¡La ${own ? CUP_NAMES[own] : GALAXY.name} es tuya!` : null;
  let rewards = null, paid = false, busy = false;
  const leaving = new AbortController();
  const again = (label, pace, opts) => Button({ label, size: 'lg', dataset: { act: pace === 'corto' ? 'uno-corto' : 'otro' }, onClick: async () => {
    if (busy) return;
    busy = true;
    try { await to.act('again', { pace }); } catch (e) { toast(e?.isNetwork ? 'No hay conexión. Prueba otra vez.' : e?.message ?? 'Ahora no se puede.', { type: 'info', id: 'torneo' }); } finally { busy = false; }
  }, ...opts });
  function update() {
    if (!to.tour) return;
    const { you } = to, { prizes } = you, host = friends && to.tour.hostId === you.id, done = you.done, stamp = prizes?.stamp, home = prizes?.home, more = to.tour.leg.n < to.tour.leg.of;
    const mention = stamp?.mention ? frase(env, stamp.mention) : null, galaxy = prizes?.galaxy && galaxyNote(prizes.galaxy), notes = [prizes?.reason && NO_FINISH[prizes.reason], prizes?.cupReason && NO_CUP[prizes.cupReason], more ? '¡A por el segundo! Otras parejas, otro cielo.' : null].filter(Boolean);
    const data = (n, text) => h('li', h('b.t-num', String(n)), h('span', text)), duels = home?.duels ?? done.length, lights = home?.lights ?? you.sky;
    el.classList.toggle('con-galaxia', !!galaxy);
    const chips = prizes?.coins || prizes?.xp ? h('div.tor-res__prem', RewardChips({ coins: prizes.coins, xp: prizes.xp })) : null;
    if (!repinta(el, JSON.stringify([prizes, host, more, done.length]), () => [
      title && !reducedMotion() ? confeti({ n: 70, width: 390, height: 844, seed: 'final' }) : null,
      h('div.tor-res__top', rayos(title ? '#FFD34D' : '#6C4DF6'), won.map((id) => h('span.tor-res__copa', copaEl(id, { size: null, animated: true }))), Cara(me, { animated: true }), title ? null : h('span.tor-res__guia', Guia(me, 'celebrate'))),
      h('h1', { tabindex: -1 }, title ?? ['¡Qué torneo, ', nombreEl(me.name), '!']),
      stamp ? h('div.tor-res__est', Estampa({ shape: stamp.shape, stage: stamp.stage, colors: stamp.colors, mention, seal: stamp.seal, star: stamp.star }), h('div', h('h2', 'Tu estampa de hoy'), h('p', 'La estrella que brilla es la tuya.'), h('ul.tor-res__datos', data(duels, duels === 1 ? 'duelo' : 'duelos'), lights ? data(lights, lights === 1 ? 'luz' : 'luces') : null))) : h('ul.tor-res__datos', data(duels, duels === 1 ? 'duelo' : 'duelos'), lights ? data(lights, lights === 1 ? 'luz' : 'luces') : null),
      galaxy ? h('div.tor-res__gx', h('p.tor-res__galaxia', emblemaEl(GALAXY.id, { size: null }), h('span', galaxy)), chips) : chips,
      notes.map((text) => h('p.tor-nota', text)),
      home ? h('div.tor-res__casa', icon('casa', { size: null }), h('div', h('h2', 'Para contar en casa'), h('p', `Hoy he jugado ${plural(home.duels, 'duelo', 'duelos')}${home.lights ? ` y he encendido ${luz(home.lights)}` : ''}.${home.shape ? ` Entre todos hemos dibujado ${FIGURES[home.shape].un}.` : ''}${home.learned ? ` He aprendido esto: ${home.learned}` : ''}`), home.ask ? h('p.tor-res__ask', h('b', '¿Lo sabéis vosotros?'), ` ${home.ask}`) : null)) : null,
      h('footer.tor-pie.tor-pie--res', host ? [again('Otro torneo', 'normal', { icon: 'recargar', shine: true, block: true }), again('Uno corto', 'corto', { variant: 'secondary' })] : friends ? h('p.tor-nota', `Si ${persona(env, to.tour.hostId).name} empieza otro, entras sin hacer nada.`) : null,
        Button({ label: 'Salir', variant: host || friends ? 'ghost' : 'primary', size: 'lg', block: !host && !friends, dataset: { act: 'salir-fin' }, onClick: () => env.exit() })),
    ])) return;
    if (el.isConnected) encogeNombre(el);
    if (prizes && !paid) {
      paid = true;
      if (!env.guest) ctx.session.refresh?.();
      const { events } = prizes, news = events && ['levelUps', 'achievements', 'missions', 'items', 'packs', 'chests', 'guides', 'emotes'].some((id) => events[id]?.length);
      // lo de siempre (nivel, logros, misiones), una vez por torneo aunque se recargue
      const seen = `tg:torneo:premios:${to.tour.code}:${to.tour.phaseStartedAt}`;
      if (news && !sessionStorage.getItem(seen)) { sessionStorage.setItem(seen, '1'); setTimeout(() => celebrate(events, prizes.wallet), 2600); }
    }
  }
  /** Niveles, logros, misiones y, si llega, un guía o un emote nuevo: lo mismo que tras cualquier partida. `events` ya trae el total de monedas y experiencia. */
  async function celebrate(events, wallet) {
    if (!el.isConnected) return;
    rewards = openRewards(events, { before: before(events, wallet) });
    await rewards.done;
    rewards = null;
    if (el.isConnected) { await guideNews(events, { signal: leaving.signal }); await emoteNews(events, { signal: leaving.signal }); }
  }
  update();
  if (title) { ctx.sfx.play('win'); ctx.music.play('victoria', { then: 'menu' }); } else ctx.music.play('menu');
  env.live(title ?? '¡Qué torneo! Aquí está lo que te llevas.');
  if (!reducedMotion()) animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 250 });
  return { el, update, onShow: () => encogeNombre(el), destroy() { leaving.abort(); rewards?.close(); } };
}
/** Lo que había antes: sin lo del torneo ni lo que regala cada nivel. */
const before = ({ coins = 0, gems = 0, xp = 0, levelUps = [] }, wallet) => {
  const gift = (key) => levelUps.reduce((sum, level) => sum + (level.rewards?.[key] ?? 0), 0), was = (key, n) => Math.max(0, (wallet?.[key] ?? 0) - n);
  return { coins: was('coins', coins + gift('coins')), gems: was('gems', gems + gift('gems')), xp: was('xp', xp) };
};
