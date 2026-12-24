// TriviGalaxia — INICIO (centro del juego) · #/inicio
//
// La pantalla a la que se vuelve cada día. Composición (css/views/inicio.css):
//
//   .inicio                         rejilla de 2 columnas (≥ 1100 px) → 1 columna
//     [banda «Continuar partida»]   solo si hay partida individual a medias (notices.soloGame)
//     .inicio__main
//       .inicio-hw                  deberes de clase, si está en alguna (inicio/deberes.js)
//       .inicio-profe               «Mis clases» y «Panel del profe», si es una cuenta de profe (inicio/clases-profe.js)
//       Stage (héroe)               Lumi + frase útil | ¡JUGAR! | siguiente premio del Camino de niveles y próximo
//                                   destino de la Campaña (planeta de fondo)
//       .inicio-modes               Campaña · Reto diario · Online · Con amigos
//       .inicio-stats               «Tu progreso» (solo en pantallas altas y en móvil)
//     .inicio__side
//       Panel «Recompensa diaria»   DailyStrip (se recoge aquí mismo)
//       .inicio-dock                Ruleta · Cofres · Logros · Clasificaciones, con sus avisos
//       Panel «Misiones de hoy»     3 MissionRow (se reclaman aquí mismo)
//
// Datos: GET /api/me (avisos), /api/daily, /api/missions, /api/adventure, /api/packs y /api/games/overview, en paralelo.
// La pantalla se pinta al momento con `store.me` y cada bloque se rellena cuando llega lo suyo.
// Lo que el profe apaga (core/control.js) no sale: ni tarjeta, ni acceso, ni frase de Lumi.
// Camino de niveles (docs/NIVELES.md): la tarjeta «Siguiente premio» y, para quien ya jugaba, la ventana «¡Novedad! El
// Camino de niveles» (una sola vez, después de la celebración del día nuevo).

import { h, useCss, fx, wait, fmtNumber, plural, animate } from '/js/core/dom.js';
import {
  Stage, ModeCard, MissionRow, DailyStrip, Panel, Card, PlayButton, Button, LinkButton, SpeechBubble, Currency, Chip, IconButton, Badge,
  StatTile, Skeleton, SkeletonRows, toast, tooltip, showRewards, anyModalOpen, rewardsEmpty,
} from '/js/ui/index.js';
import { glyph } from '/js/ui/glyphs.js';
import { createMascot, planetEl, rocketEl, trophyEl, ufoEl, icon } from '/js/art/index.js';
import { SOLO_MODES, LEAGUES, leagueFor } from '/shared/constants.js';
import { startGame, resumeGame } from '/js/core/launch.js';
import { control, onControl } from '/js/core/control.js';
import {
  missionIcon, pl, Countdown, snapshot, applyWallet, isBigReward, dayRewardText, installNavBadges, loadErrorSmall, actionError, CHEST_ICON, chestName,
} from './inicio/comun.js';
import { trackPlay, breakDue, showBreak } from './inicio/descanso.js';
import { showNewDay } from './inicio/nuevo-dia.js';
import { HomeworkStrip } from './inicio/deberes.js';
import { TeacherStrip } from './inicio/clases-profe.js';

// Las piezas del Camino de niveles se cargan aparte y con red de seguridad: una pestaña que se quedó abierta con la versión
// anterior del juego no las puede usar (su catálogo no casa con la tabla de niveles) y sigue funcionando sin ellas.
const caminoReady = import('/js/views/niveles/comun.js').catch(() => null);

const DAY_KEY = 'tg:inicio:dia';          // último día de juego celebrado en este dispositivo, por jugador
const PENDING_KEY = 'tg:inicio:dia-pendiente';   // aviso de día nuevo que llegó del servidor pero aún no se ha enseñado
const withArticle = (name) => (/^planeta\b/i.test(name ?? '') ? `el ${name}` : (name ?? 'ese planeta'));
/** «Tienes ___ a medias»: con su artículo, para que concuerde con cada modo. */
const HALF_DONE = { classic: 'una partida rápida', timeattack: 'un contrarreloj', survival: 'una partida de supervivencia', ladder: 'una Escalera estelar', adventure: 'un nivel de la Campaña', daily: 'el reto diario', review: 'un repaso', homework: 'unos deberes' };
const QUICK_SUB = 'Partida rápida\u00a0· 10\u00a0preguntas';

const readJson = (key) => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
const writeJson = (key, v) => { try { if (v == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch { /* modo privado */ } };

/**
 * Aviso de día nuevo que toca enseñar: el de GET /api/me (o el que dejó el login) o, si se perdió, uno mínimo
 * reconstruido una vez al día. NO lo da por visto: el aviso del servidor se guarda como pendiente (localStorage) hasta
 * que la celebración se enseña de verdad (markNewDay), así no se pierde si el niño sale de inicio antes de verla.
 * @returns {{ nd: object, day: string, celebrated?: boolean } | null}
 */
function peekNewDay(ctx, me) {
  const meta = ctx.store.get('meta') ?? {};
  const day = meta.day ?? me.streak?.lastDay ?? null;
  const fresh = meta.newDay ?? ctx.store.get('newDay') ?? null;
  if (meta.newDay) ctx.store.set('meta', { ...meta, newDay: null });
  if (ctx.store.get('newDay')) ctx.store.set('newDay', null);
  if (fresh && day) writeJson(PENDING_KEY, { uid: me.id, day, nd: fresh });
  const pending = readJson(PENDING_KEY);
  if (pending && pending.uid === me.id && pending.day === day && pending.nd) return pending;
  if (pending && (pending.uid !== me.id || pending.day !== day)) { if (pending.uid === me.id) writeJson(PENDING_KEY, null); }
  const seen = readJson(DAY_KEY) ?? {};
  // el aviso se consumió en otra petición (p. ej. al entrar): se celebra la racha igualmente, una vez al día
  if (day && seen[me.id] !== day && me.streak?.lastDay === day) {
    return { day, nd: { streak: me.streak.current ?? 1, previousStreak: undefined, shieldUsed: false, streakLost: false, rewards: null, rebuilt: true } };
  }
  return null;
}
/** La celebración ya se ha visto: `rewardsLeft` = premios de la racha que aún faltan por enseñar (o null). */
function markNewDay(me, entry, rewardsLeft = null) {
  const seen = readJson(DAY_KEY) ?? {};
  writeJson(DAY_KEY, { ...seen, [me.id]: entry.day });
  writeJson(PENDING_KEY, rewardsLeft ? { uid: me.id, day: entry.day, nd: { ...entry.nd, rewards: rewardsLeft }, celebrated: true } : null);
}

export default async function inicio(ctx) {
  await useCss('/css/views/inicio.css');
  const Camino = await caminoReady;
  const { api, session, sfx } = ctx;
  const me0 = session.me;
  const newDay = peekNewDay(ctx, me0);
  // mientras quede por celebrar el día nuevo (o por contar la novedad del Camino), los premios del profe esperan su turno (online/gifts.js)
  ctx.store.set('greeting', !!newDay || !!(Camino && session.levelNews));
  ctx.onCleanup(() => ctx.store.set('greeting', false));
  installNavBadges();
  trackPlay(me0.id);

  /** Estado de la pantalla: lo que ha ido llegando del servidor. */
  const S = { daily: null, missions: null, adventure: null, packs: null, overview: null };
  const notices = () => ctx.store.get('meta')?.notices ?? {};
  const me = () => session.me ?? me0;

  /* ================================================================ */
  /* Barra superior: racha y misiones                                   */
  /* ================================================================ */
  const racha = Currency({ kind: 'streak', value: me0.streak?.current ?? 1, size: 'sm', label: 'Días seguidos' });
  tooltip(racha, 'Días seguidos jugando');
  const avisoBadge = Badge({ count: 0 });
  const avisoMisiones = IconButton({ icon: 'misiones', label: 'Misiones', size: 'sm', round: true, badge: avisoBadge, class: 'hide-narrow', onClick: () => ctx.navigate('/misiones') });
  ctx.chrome.setExtra([racha, avisoMisiones]);
  ctx.onCleanup(() => ctx.chrome.setExtra([]));

  /* ================================================================ */
  /* Héroe                                                              */
  /* ================================================================ */
  const lumi = createMascot({ size: 176, mood: 'wave' });
  ctx.onCleanup(() => lumi.destroy());

  const bubble = SpeechBubble({ text: `¡Qué bien verte, ${me0.username}!`, tail: 'left' });
  const bubbleBox = h('div.inicio-hero__bubble', bubble);
  let messages = [], msgIndex = 0, bubblePaused = false;
  ctx.on(bubbleBox, 'pointerenter', () => { bubblePaused = true; });
  ctx.on(bubbleBox, 'pointerleave', () => { bubblePaused = false; });
  ctx.on(bubbleBox, 'focusin', () => { bubblePaused = true; });
  ctx.on(bubbleBox, 'focusout', () => { bubblePaused = false; });

  function sayMessage(i, pop = true) {
    const m = messages[i];
    if (!m) return;
    msgIndex = i;
    const go = m.to || m.act
      ? h('a.inicio-say__go', {
        href: m.to ? `#${m.to}` : '#/inicio',
        'on:click': (ev) => { sfx.play('click'); if (m.act) { ev.preventDefault(); m.act(); } },
      }, m.go ?? '¡Vamos!', glyph('next'))
      : null;
    bubble.setText(h('span.inicio-say', h('span', m.text), go));
    if (!pop) bubble.classList.remove('anim-pop-in');
    if (m.mood) lumi.setMood(m.mood, 2400);
  }
  ctx.interval(() => {
    if (messages.length < 2 || bubblePaused || anyModalOpen() || document.hidden) return;
    sayMessage((msgIndex + 1) % messages.length);
  }, 7000);

  /** Frases útiles de Lumi, de la más urgente a la menos (máx. 5; rotan cada 7 s). */
  function buildMessages() {
    const n = notices(), u = me(), out = [];
    const push = (text, mood, to, extra) => out.push({ text, mood, to, ...extra });
    if (n.soloGame) push(`Tienes ${HALF_DONE[n.soloGame.mode] ?? 'una partida'} a medias. ¿Seguimos?`, 'point', null, { act: continuar, go: 'Continuar' });
    // quien cerró el juego a mitad del tutorial (o se lo saltó sin querer) puede verlo cuando quiera
    if (!u.flags?.tutorialDone) push('¿Te enseño cómo se juega? Son solo unos pasos.', 'wave', '/tutorial', { go: 'Ver tutorial' });
    if (n.dailyReward) push('¡Tu premio de hoy te espera! Toca el día dorado del calendario.', 'point', null, { act: () => focusToday(), go: 'Recoger' });
    if (n.missions > 0) push(n.missions === 1 ? '¡Has completado una misión! Recoge tu premio.' : `¡Tienes ${n.missions} misiones completadas! Recoge tus premios.`, 'cheer', '/misiones', { go: 'Ver misiones' });
    if (n.chests > 0) push(n.chests === 1 ? 'Tienes un cofre sin abrir. ¿Qué habrá dentro?' : `Tienes ${n.chests} cofres sin abrir. ¿Qué habrá dentro?`, 'surprised', '/cofres', { go: 'Abrir' });
    if (n.wheel && control.modeOn('wheel')) push('Hoy tienes una tirada gratis en la ruleta. ¡Suerte!', 'happy', '/ruleta', { go: 'Girar' });
    if (n.achievements > 0) push(n.achievements === 1 ? '¡Has conseguido un logro nuevo!' : `¡Has conseguido ${n.achievements} logros nuevos!`, 'celebrate', '/logros', { go: 'Verlo' });
    // misión a punto de caer
    const near = (S.missions?.daily?.missions ?? []).filter((m) => !m.completed && m.target > 0 && m.progress / m.target >= 0.5).sort((a, b) => b.progress / b.target - a.progress / a.target)[0];
    if (near) { const left = near.target - near.progress; push(`¡Ya casi! Te ${left === 1 ? 'falta 1' : `faltan ${fmtNumber(left)}`} para la misión «${near.name}».`, 'cheer'); }
    // el desbloqueo más cercano
    const unlock = nextUnlock();
    if (unlock) push(unlock.text, 'think', unlock.to, { go: unlock.go });
    if (n.dailyChallenge && control.modeOn('daily')) push('Hoy hay reto diario nuevo: las mismas 10 preguntas para todos. ¿Te atreves?', 'happy', '/reto-diario', { go: 'Al reto' });
    if (n.review >= 5 && control.modeOn('review')) push(`Tienes ${n.review} preguntas para repasar. ¡Seguro que ahora te salen!`, 'think', '/repaso', { go: 'Repasar' });
    const streak = u.streak?.current ?? 1;
    if (streak >= 2) push(`¡Llevas ${streak} días seguidos! Vuelve mañana para seguir la racha.`, 'happy', '/recompensa-diaria', { go: 'Calendario' });
    const coming = Camino?.nextPrizeInfo(u, levelPacks());
    // «¡Una partida más!» solo cuando de verdad queda cerca (una partida típica da unas 140 de experiencia)
    if (coming && coming.left <= 250) push(`Te faltan ${fmtNumber(coming.left)} de experiencia para tu siguiente premio: ${coming.prize.text}. ¡Una partida más!`, 'cheer', '/niveles', { go: 'Ver el Camino' });
    else if (coming) push(`Tu siguiente premio es ${coming.prize.text}, en el nivel ${coming.level}. ¡Cada partida te acerca!`, 'cheer', '/niveles', { go: 'Ver el Camino' });
    else if (u.xpToNext > 0) push(`Te faltan ${fmtNumber(u.xpToNext - u.xpInLevel)} de experiencia para el nivel ${u.level + 1}. ¡Una partida más!`, 'cheer');
    if (!out.length) push(`¡Qué bien verte, ${u.username}! ¿Jugamos una partida?`, 'wave');
    return out.slice(0, 5);
  }
  function nextUnlock() {
    const u = me();
    const cand = (S.packs?.packs ?? []).filter((p) => !p.owned && !p.off && p.unlockProgress && p.unlockProgress.target > 0)
      .map((p) => ({ p, up: p.unlockProgress, ratio: Math.min(1, p.unlockProgress.current / p.unlockProgress.target) }))
      .filter((c) => c.up.type !== 'achievement' && c.up.type !== 'free' && (c.up.type !== 'stars' || control.modeOn('adventure')))
      .sort((a, b) => b.ratio - a.ratio || a.p.order - b.p.order)[0];
    if (!cand) return null;
    const { p, up } = cand, name = withArticle(p.name), left = Math.max(0, up.target - up.current);
    if (up.type === 'coins' || up.type === 'gems') {
      const unit = up.type === 'coins' ? pl(left, 'moneda', 'monedas') : pl(left, 'gema', 'gemas');
      return up.done
        ? { text: `¡Ya te llega para comprar ${name}! Está en la tienda.`, to: '/tienda', go: 'A la tienda' }
        : { text: `Te ${left === 1 ? 'falta' : 'faltan'} ${fmtNumber(left)} ${unit} para comprar ${name}.`, to: '/tienda', go: 'Ver tienda' };
    }
    if (up.type === 'stars') return { text: `Te ${left === 1 ? 'falta 1 estrella' : `faltan ${fmtNumber(left)} estrellas`} de Campaña para abrir ${name}.`, to: '/aventura', go: 'A la Campaña' };
    if (up.type === 'level') return { text: `Cuando llegues al nivel ${up.target} se abrirá ${name}. ¡Vas por el ${u.level}!` };
    if (up.type === 'streak') return { text: `Con una racha de ${up.target} días se abrirá ${name}. ¡Llevas ${u.streak?.current ?? 1}!`, to: '/recompensa-diaria', go: 'Mi racha' };
    return null;
  }
  function refreshMessages() {
    const prev = messages[msgIndex]?.text;
    messages = buildMessages();
    const keep = messages.findIndex((m) => m.text === prev);
    if (keep >= 0) { msgIndex = keep; return; }
    sayMessage(0, shown);
  }

  /* ---------- ¡JUGAR! ---------- */
  function quickConfig() {
    const u = me(), owned = new Set(u.ownedPacks ?? []);
    const packIds = (u.settings?.lastPacks ?? []).filter((id) => owned.has(id) && control.packOn(id));
    return packIds.length ? { mode: 'classic', packIds, difficulty: control.effective(u.settings?.difficulty ?? 'auto') } : null;
  }
  let launching = false;
  async function jugarYa() {
    if (launching) return;
    launching = true;
    try {
      const cfg = quickConfig();
      if (!cfg) { await ctx.navigate('/jugar'); return; }
      await startGame(ctx, cfg, { from: '/inicio' });
    } finally { launching = false; }
  }
  async function continuar() {
    if (launching) return;
    launching = true;
    try { await resumeGame(ctx, { from: '/inicio' }); } finally { launching = false; }
  }
  const jugar = PlayButton({
    label: '¡JUGAR!', sub: quickConfig() ? QUICK_SUB : 'Elige modo y planetas', icon: rocketEl({ size: null, animated: true }),
    attrs: { 'data-autofocus': '', 'data-focus-key': 'inicio-jugar' }, onClick: jugarYa,
  });
  ctx.on(jugar, 'pointerenter', () => lumi.setMood('cheer', 1400));
  // «¡JUGAR!» empieza ya con los planetas de la última vez: debajo se dice cuáles son y se pueden cambiar
  const pickNow = h('span.inicio-pick__now'), pickGo = h('span.inicio-pick__go', 'Elegir planetas');
  const pick = h('a.inicio-pick', { href: '#/jugar', hidden: true, 'data-focus-key': 'inicio-elegir', 'on:click': () => sfx.play('click') },
    h('span.inicio-pick__icon', { aria: { hidden: 'true' } }, icon('planeta', { size: null })), pickNow, pickGo);
  function paintPlay() {
    const cfg = quickConfig();
    jugar.setLabel('¡JUGAR!', cfg ? QUICK_SUB : 'Elige modo y planetas');
    pick.hidden = !cfg;
    pick.closest('.inicio-hero__cta')?.classList.toggle('has-pick', !!cfg);   // con el enlace, la fila se reparte en dos renglones (inicio.css)
    if (!cfg) return;
    const known = new Map((S.packs?.packs ?? S.adventure?.planets ?? []).map((p) => [p.id ?? p.packId, p.name]));
    const names = cfg.packIds.map((id) => known.get(id)).filter(Boolean).map((name) => name.replace(/^Planeta /, '')); // cortos: caben en el móvil
    const rest = cfg.packIds.length - Math.min(names.length, 2);
    const now = !names.length ? plural(cfg.packIds.length, 'planeta', 'planetas')
      : cfg.packIds.length === 1 ? names[0]
        : cfg.packIds.length === 2 && names.length === 2 ? `${names[0]} y ${names[1]}`
          : `${names.slice(0, 2).join(', ')} y ${rest} más`;
    pickNow.textContent = `${now} ·`;
    pick.href = control.modeOn('classic') ? '#/jugar/classic' : '#/jugar';
    pick.setAttribute('aria-label', `Elegir planetas. Ahora juegas con: ${now}`);
  }

  /* ---------- siguiente premio del Camino de niveles ---------- */
  const levelPacks = () => (S.packs ? Camino?.activePacks(S.packs.packs) : undefined);
  const nextPrize = Camino?.NextPrizeCard(ctx, { back: '/inicio', class: 'niv-next--hero' }) ?? null;

  /* ---------- próximo destino (Campaña) ---------- */
  const destino = h('a.inicio-dest', { href: '#/aventura', hidden: true, 'data-focus-key': 'inicio-destino', 'on:click': () => sfx.play('click') });
  const planetSlot = h('span.inicio-hero__planet');

  function nextDestination() {
    if (!control.modeOn('adventure')) return null;
    const planets = S.adventure?.planets ?? [];
    const open = planets.filter((p) => p.owned && p.nextLevel != null && control.packOn(p.packId));
    if (!open.length) return null;
    const started = open.filter((p) => p.levelsCleared > 0).sort((a, b) => b.levelsCleared - a.levelsCleared);
    return started[0] ?? open[0];
  }
  function paintDestino() {
    const p = nextDestination();
    if (!p) {
      const done = control.modeOn('adventure') && (S.adventure?.totals?.planetsCompleted ?? 0) > 0;
      destino.hidden = !done;
      if (done) { destino.href = '#/aventura'; destino.replaceChildren(h('span.inicio-dest__label', 'Campaña'), h('span.inicio-dest__name', '¡Todo conquistado!'), h('span.inicio-dest__info', 'Consigue más planetas en la tienda')); }
      else if (planetSlot.dataset.pack) { delete planetSlot.dataset.pack; planetSlot.replaceChildren(); }
      return;
    }
    const boss = p.nextLevel === 10;
    destino.href = `#/planeta/${encodeURIComponent(p.packId)}`;
    destino.setAttribute('aria-label', `Próximo destino de la Campaña: ${p.name}, nivel ${p.nextLevel}${boss ? ', el jefe final' : ''}. ${p.stars} de ${p.maxStars} estrellas`);
    destino.replaceChildren(
      h('span.inicio-dest__label', 'Próximo destino'), h('span.inicio-dest__name', p.name),
      h('span.inicio-dest__info', icon(boss ? 'corona' : 'bandera', { size: 16 }), boss ? ' Nivel 10 · ¡el jefe!' : ` Nivel ${p.nextLevel} de ${p.levelCount}`,
        h('span.inicio-dest__stars', icon('estrella', { size: 15 }), ` ${p.stars}/${p.maxStars}`)));
    if (destino.hidden) { destino.hidden = false; if (shown) fx.popIn(destino, { duration: 380 }); }
    if (planetSlot.dataset.pack !== p.packId) {
      planetSlot.dataset.pack = p.packId;
      planetSlot.replaceChildren(planetEl({ id: p.packId, colors: p.colors, style: p.style }, { size: null, animated: true, face: true }));
      animate(planetSlot, [{ opacity: 0, transform: 'translate(18%, -14%) scale(.7)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'out' });
    }
  }

  const nameLen = [...(me0.username ?? '')].length;
  const hero = Stage({ class: 'inicio-hero', aria: { label: 'Bienvenida' }, backdrop: [planetSlot] },
    h('div.inicio-hero__lumi', lumi.el),
    h('h1.inicio-hero__title', { class: { 'inicio-hero__title--long': nameLen > 8 && nameLen <= 12, 'inicio-hero__title--xlong': nameLen > 12 } }, '¡Hola, ', h('span.t-accent', `${me0.username}!`)),
    bubbleBox,
    h('div.inicio-hero__cta', { class: { 'niv-home-host': !!nextPrize } }, h('div.inicio-hero__play', jugar, pick), nextPrize ? h('div.niv-home', nextPrize, destino) : destino));

  /* ---------- banda «Continuar partida» ---------- */
  const bandText = h('span.inicio-band__text');
  const band = h('div.inicio-band', { hidden: true, role: 'region', aria: { label: 'Partida a medias' } },
    h('span.inicio-band__icon', { aria: { hidden: 'true' } }, icon('jugar', { size: null })),
    bandText,
    Button({ label: 'Continuar', iconRight: 'next', variant: 'success', size: 'md', shine: true, sound: 'clickBig', onClick: continuar, attrs: { 'data-focus-key': 'inicio-continuar' } }));
  function paintBand() {
    const g = notices().soloGame;
    const was = band.hidden;
    band.hidden = !g;
    el?.classList.toggle('inicio--band', !!g);
    if (!g) return;
    bandText.replaceChildren(h('strong', g.mode === 'homework' ? 'Tienes unos deberes a medias' : 'Tienes una partida a medias'), h('span', g.mode === 'homework' ? 'Tus respuestas están guardadas' : `${SOLO_MODES[g.mode]?.name ?? 'Partida'} · continúa donde lo dejaste`));
    if (was && shown) fx.slideUp(band);
  }

  /* ---------- deberes de clase (solo alumnos que están en alguna) ---------- */
  const deberes = HomeworkStrip(ctx, { onChange: (on) => el?.classList.toggle('inicio--hw', on) });
  /* ---------- «Mis clases» y «Panel del profe» (solo cuentas de profe) ---------- */
  const profe = TeacherStrip(ctx);

  /* ================================================================ */
  /* Modos                                                              */
  /* ================================================================ */
  const league = () => LEAGUES.find((l) => l.id === me().league) ?? leagueFor(me().trophies ?? 0);
  const modes = h('div.inicio-modes', { role: 'group', aria: { label: 'Modos de juego' } });
  let modesSig = '';
  function buildModes() {
    const u = me(), n = notices(), L = league();
    const sig = JSON.stringify([n.dailyChallenge, n.friendRequests, u.trophies, u.league, u.permissions?.online, u.stars, S.adventure?.totals, nextDestination()?.packId, S.overview?.daily?.status, S.overview?.daily?.myScore?.rank, control.signature()]);
    if (sig === modesSig) return;
    modesSig = sig;
    const t = S.adventure?.totals, dest = nextDestination();
    const ownedLevels = (t?.ownedPlanets ?? u.ownedPacks?.length ?? 4) * 10;
    const campana = ModeCard({
      title: 'Campaña', tone: 'violet', href: '#/aventura',
      sub: t ? `${fmtNumber(t.levelsCleared)} de ${fmtNumber(ownedLevels)} niveles` : plural(u.stars ?? 0, 'estrella', 'estrellas'),
      art: dest ? planetEl({ id: dest.packId, colors: dest.colors, style: dest.style }, { size: null, animated: false }) : icon('aventura', { size: null }),
      progress: t ? Math.min(1, t.levelsCleared / Math.max(1, ownedLevels)) : 0,
    });
    const d = S.overview?.daily;
    const retoSub = !d ? (n.dailyChallenge ? '10 preguntas, una vez al día' : '¡Hecho! Mañana, otro')
      : d.status === 'available' ? (d.reward?.coins ? `Premio: +${fmtNumber(d.reward.coins)} monedas` : '10 preguntas, una vez al día')
        : d.status === 'playing' ? '¡Lo tienes a medias!'
          : d.status === 'done' ? (d.myScore?.rank ? `¡Hecho! Vas ${d.myScore.rank}.º de ${d.myScore.players}` : '¡Hecho! Mañana, otro')
            : 'Mañana hay uno nuevo';
    const reto = ModeCard({
      title: 'Reto diario', tone: 'gold', href: '#/reto-diario', art: icon('calendario', { size: null }), sub: retoSub,
      badge: (d ? d.status === 'available' : n.dailyChallenge) ? 'Nuevo' : null,
    });
    const perm = u.permissions?.online ?? 'all';
    const quick = control.modeOn('quick'), rooms = control.modeOn('private');
    const online = ModeCard({
      title: 'Online', tone: 'blue', href: '#/online', art: trophyEl(L.id, { size: null }),
      sub: perm === 'private-only' || !quick ? (rooms ? 'Salas con código' : u.isTeacher ? 'Modo clase' : 'Con el código de tu profe') : `Liga ${L.name} · ${fmtNumber(u.trophies ?? 0)}`,
      locked: perm === 'off', lockText: 'Pide permiso',
      onLocked: () => toast('El juego online está apagado. Un adulto puede encenderlo en la zona de adultos.', { type: 'info', icon: 'candado', id: 'online-off' }),
    });
    const fr = Number(n.friendRequests) || 0;
    const amigos = ModeCard({
      title: 'Con amigos', tone: 'pink', href: '#/amigos', art: ufoEl({ size: null, animated: true, beam: false }),
      sub: fr > 0 ? plural(fr, 'solicitud nueva', 'solicitudes nuevas') : rooms ? 'Invítalos a tu sala' : 'Mira cómo les va',
      badge: fr > 0 ? String(fr) : null,
    });
    const cards = [control.modeOn('adventure') ? campana : null, control.modeOn('daily') ? reto : null, online, amigos].filter(Boolean);
    cards.forEach((c, i) => c.setAttribute('data-focus-key', `inicio-modo-${i}`));
    modes.dataset.n = cards.length;
    modes.replaceChildren(...cards);
  }

  /* ---------- tu progreso (pantallas altas y móvil) ---------- */
  const stats = h('div.inicio-stats', { role: 'group', aria: { label: 'Tu progreso' } });
  function buildStats() {
    const u = me(), L = league();
    stats.replaceChildren(
      StatTile({ icon: 'estrella', value: `Nivel ${u.level}`, label: u.xpToNext > 0 ? `${fmtNumber(u.xpInLevel)} / ${fmtNumber(u.xpToNext)} XP` : 'Nivel máximo', tone: 'xp' }),
      StatTile({ icon: 'planeta', value: u.ownedPacks?.length ?? 0, label: pl(u.ownedPacks?.length ?? 0, 'planeta', 'planetas'), tone: 'info' }),
      StatTile({ icon: trophyEl(L.id, { size: null }), value: u.trophies ?? 0, label: `${pl(u.trophies ?? 0, 'trofeo', 'trofeos')} · ${L.name}`, tone: 'accent' }),
      StatTile({ icon: 'fuego', value: u.streak?.best ?? 1, label: 'Mejor racha', tone: 'bad' }));
  }

  /* ================================================================ */
  /* Recompensa diaria                                                  */
  /* ================================================================ */
  const dailyChip = Chip({ icon: 'fuego', label: `Día ${(((me0.streak?.current ?? 1) - 1) % 7) + 1}`, variant: 'accent' });
  const dailyMore = h('a.inicio-daily__more', { href: '#/recompensa-diaria', aria: { label: 'Ver el calendario de premios' }, 'data-focus-key': 'inicio-calendario', 'on:click': () => sfx.play('click') }, dailyChip, glyph('next'));
  tooltip(dailyMore, 'Ver el calendario de premios');
  const dailyBody = h('div.inicio-daily__body', Skeleton({ variant: 'block', height: '5.2rem' }));
  const dailyNote = h('p.inicio-note', { role: 'status' }, ' ');
  const panelDaily = Panel({
    title: 'Recompensa diaria', icon: 'calendario', pad: 'sm', class: 'inicio-daily',
    actions: dailyMore,
  }, dailyBody, dailyNote);
  let strip = null;
  const focusToday = () => { if (strip?.todayEl && !strip.claimed) { strip.todayEl.scrollIntoView({ block: 'center', behavior: 'smooth' }); strip.todayEl.focus({ preventScroll: true }); fx.bump(strip.todayEl); } else ctx.navigate('/recompensa-diaria'); };

  /** Icono de la casilla: la moneda (o el cofre) y, si hay extra (gemas, comodín), una chapita encima. */
  function dayArt(d) {
    const main = d.chest ? icon(CHEST_ICON[d.chest] ?? 'cofre-madera', { size: null }) : glyph('coin');
    const extra = d.chest ? null : d.gems > 0 ? glyph('gem') : d.powerup ? icon(d.powerup, { size: null }) : null;
    return h('span.inicio-dayart', main, extra ? h('span.inicio-dayart__extra', extra) : null);
  }
  function paintDaily() {
    const r = S.daily?.loginReward;
    if (!r) return;
    const cal = r.calendar ?? [];
    dailyChip.replaceChildren(icon('fuego', { size: null }), `Día ${r.cycleDay}`);
    dailyMore.setAttribute('aria-label', `Ver el calendario de premios. Hoy es el día ${r.cycleDay} de 7`);
    strip = DailyStrip({
      days: cal.map((d) => ({ coins: d.coins, gems: d.gems, chest: d.chest, art: dayArt(d), label: d.chest ? 'Cofre' : `+${fmtNumber(d.coins)}` })),
      today: r.cycleDay - 1, claimed: r.claimedToday, onClaim: claimDaily,
    });
    cal.forEach((d, i) => { const c = strip.children[i]; if (c && i !== r.cycleDay - 1) c.setAttribute('aria-label', `Día ${d.day}: ${dayRewardText(d)}${i < r.cycleDay - 1 ? ' (recogido)' : ''}`); });
    if (strip.todayEl) strip.todayEl.setAttribute('data-focus-key', 'inicio-hoy');
    dailyBody.replaceChildren(strip);
    paintDailyNote();
  }
  function paintDailyNote() {
    const r = S.daily?.loginReward;
    if (!r) return;
    const cal = r.calendar ?? [];
    if (!r.claimedToday) { dailyNote.replaceChildren(icon('regalo', { size: 16 }), ' Toca el día dorado para recoger tu premio'); return; }
    const next = cal[r.cycleDay % cal.length];
    dailyNote.replaceChildren(icon('check', { size: 16 }), h('span', `¡Recogida! Mañana: ${next.chest ? `¡${chestName(next.chest).toLowerCase()}!` : dayRewardText(next)}`));
  }
  async function claimDaily(_i, cell) {
    const before = snapshot(me());
    let res;
    try { res = await api.post('/daily/claim'); }
    catch (e) { actionError(ctx, e); ctx.timeout(loadDaily, 0); return; }
    sfx.play('achievement');
    lumi.setMood('celebrate', 2200);
    ctx.particles.starBurst(cell, { count: 14 });
    if (S.daily?.loginReward) { S.daily.loginReward.claimedToday = true; S.daily.loginReward.available = false; }
    if (isBigReward(res.rewards)) await showRewards(res.rewards, { before, title: 'Recompensa diaria' });
    else await ctx.chrome.topbar.coins.collect(cell, res.rewards?.coins ?? 0);
    applyWallet(ctx, res.wallet);
    paintDailyNote();
    await session.refresh();
  }
  async function loadDaily() {
    try { S.daily = await api.get('/daily', { signal: ctx.signal }); paintDaily(); }
    catch (e) { if (e.name === 'AbortError') return; strip = null; dailyBody.replaceChildren(loadErrorSmall(ctx, e, loadDaily)); dailyNote.replaceChildren(' '); }
  }

  /* ================================================================ */
  /* Accesos: ruleta, cofres, logros y clasificaciones                  */
  /* ================================================================ */
  const DOCK = [
    { id: 'ruleta', mode: 'wheel', label: 'Ruleta', icon: 'ruleta', href: '#/ruleta', notice: (n) => (n.wheel ? 1 : 0), says: (c) => (c ? 'Ruleta: tienes una tirada gratis' : 'Ruleta: vuelve mañana a por otra tirada') },
    { id: 'cofres', label: 'Cofres', icon: 'cofre-oro', href: '#/cofres', notice: (n) => Number(n.chests) || 0, says: (c) => (c ? `Cofres: ${c} sin abrir` : 'Cofres') },
    { id: 'logros', label: 'Logros', icon: 'logros', href: '#/logros', notice: (n) => Number(n.achievements) || 0, says: (c) => (c ? `Logros: ${plural(c, 'nuevo', 'nuevos')}` : 'Logros') },
    { id: 'ranking', label: 'Ranking', icon: 'ranking', href: '#/clasificaciones', notice: () => 0, says: () => 'Clasificaciones' },
  ];
  const dockBadges = new Map();
  const dock = h('nav.inicio-dock', { aria: { label: 'Premios y clasificaciones' } }, DOCK.map((d) => {
    const badge = Badge({ count: 0 });
    const tile = Card({ href: d.href, pad: 'sm', class: 'inicio-dock__tile', ariaLabel: d.says(0) },
      h('span.inicio-dock__icon', { aria: { hidden: 'true' } }, icon(d.icon, { size: null })), h('span.inicio-dock__label', d.label), h('span.inicio-dock__badge', badge));
    tile.setAttribute('data-focus-key', `inicio-dock-${d.id}`);
    dockBadges.set(d.id, { badge, tile, def: d });
    return tile;
  }));
  function paintNotices() {
    const n = notices();
    for (const { badge, tile, def } of dockBadges.values()) {
      if (def.mode) tile.hidden = !control.modeOn(def.mode);
      const c = def.notice(n);
      badge.set(c);
      tile.classList.toggle('has-notice', c > 0);
      tile.setAttribute('aria-label', def.says(c));
    }
    dock.dataset.n = [...dock.children].filter((t) => !t.hidden).length;
    const mis = Number(n.missions) || 0;
    avisoBadge.set(mis);
    avisoMisiones.setAttribute('aria-label', mis ? `Misiones: ${plural(mis, 'lista', 'listas')} para recoger` : 'Misiones');
    racha.setValue(me().streak?.current ?? 1, { animate: shown });
    paintBand();
    deberes.paint();
    profe.paint();
  }

  /* ================================================================ */
  /* Misiones de hoy                                                    */
  /* ================================================================ */
  const missionList = h('div.inicio-missions__list', SkeletonRows({ rows: 3 }));
  const missionFoot = h('p.inicio-note.inicio-missions__foot', ' ');
  const panelMissions = Panel({
    title: 'Misiones de hoy', icon: 'misiones', pad: 'sm', class: 'inicio-missions',
    actions: LinkButton({ label: 'Ver todas', href: '#/misiones', class: 'inicio-more' }),
  }, missionList, missionFoot);

  function paintMissions() {
    const d = S.missions?.daily;
    if (!d) return;
    const rows = (d.missions ?? []).map((m) => {
      const row = MissionRow({
        icon: missionIcon(m), title: m.name, value: m.progress, goal: m.target, reward: m.reward, claimed: m.claimed,
        onClaim: (r, btn) => claimMission(m, r, btn),
      });
      row.button?.setAttribute('aria-label', `Recoger el premio de «${m.name}»`);
      return row;
    });
    missionList.replaceChildren(...rows);
    paintMissionFoot();
  }
  function paintMissionFoot() {
    const d = S.missions?.daily;
    if (!d) return;
    const b = d.bonus ?? { claimed: 0, total: 3, granted: false };
    missionFoot.replaceChildren(
      h('span.inicio-missions__bonus', { class: { 'is-done': b.granted }, title: 'Recoge las 3 misiones de hoy y te llevas un cofre de madera' },
        icon(CHEST_ICON[b.chest] ?? 'cofre-madera', { size: 18 }), b.granted ? ' ¡Cofre extra conseguido!' : ` Cofre extra: ${b.claimed}/${b.total}`),
      h('span.inicio-missions__reset', icon('reloj', { size: 16, mono: true }), ' Cambian en ', Countdown(ctx, d.resetsInMs, { onEnd: () => ctx.timeout(loadAll, 1500) })));
  }
  async function claimMission(m, row, btn) {
    const before = snapshot(me());
    let res;
    try { res = await api.post(`/missions/${encodeURIComponent(m.id)}/claim`); }
    catch (e) { actionError(ctx, e); ctx.timeout(loadMissions, 0); return; }
    sfx.play('achievement');
    lumi.setMood('cheer', 1800);
    ctx.particles.starBurst(btn, { count: 10 });
    m.claimed = true; m.claimable = false;
    if (S.missions?.daily?.bonus) { const b = S.missions.daily.bonus; b.claimed = Math.min(b.total, b.claimed + 1); if (res.bonus) b.granted = true; }
    const r = res.rewards ?? {};
    if (isBigReward(r)) await showRewards(r, { before, title: 'Misión completada' });
    else {
      if (r.xp > 0) ctx.fx.floatText(`+${fmtNumber(r.xp)} XP`, btn, { color: 'var(--xp-hi)', size: 'md' });
      await ctx.chrome.topbar.coins.collect(btn, r.coins ?? 0);
    }
    applyWallet(ctx, res.wallet);
    paintMissionFoot();
    await session.refresh();
  }
  async function loadMissions() {
    try { S.missions = await api.get('/missions', { signal: ctx.signal }); paintMissions(); refreshMessages(); }
    catch (e) { if (e.name === 'AbortError') return; missionList.replaceChildren(loadErrorSmall(ctx, e, loadMissions)); missionFoot.replaceChildren(' '); }
  }

  /* ================================================================ */
  /* Carga                                                              */
  /* ================================================================ */
  const quiet = (p, apply) => p.then(apply).catch((e) => { if (e?.name !== 'AbortError') console.info('[inicio]', e?.code ?? e?.message ?? e); });
  let dailyReady = null;
  function loadAll() {
    const opt = { signal: ctx.signal };
    dailyReady = loadDaily();
    return Promise.all([
      session.refresh(),
      dailyReady,
      loadMissions(),
      quiet(deberes.load(), () => {}),
      quiet(profe.load(), () => {}),
      quiet(api.get('/adventure', opt), (a) => { S.adventure = a; paintDestino(); paintPlay(); buildModes(); }),
      quiet(api.get('/packs', opt), (p) => { S.packs = p; paintPlay(); nextPrize?.set(me(), levelPacks()); refreshMessages(); }),
      quiet(api.get('/games/overview', opt), (o) => { S.overview = o; buildModes(); }),
    ]);
  }

  /* ================================================================ */
  /* Montaje                                                            */
  /* ================================================================ */
  let shown = false;
  const side = h('aside.inicio__side', { aria: { label: 'Premios y misiones' } }, panelDaily, dock, panelMissions);
  const main = h('div.inicio__main', deberes.el, profe.el, hero, modes, stats);
  const el = h('section.view--wide.inicio', { class: { 'inicio--hw': profe.visible } }, band, main, side);

  buildModes(); buildStats(); paintNotices(); refreshMessages(); paintPlay();
  // todo lo que cuelga de `me` y de los avisos se repinta solo cuando cambian (tras reclamar, al refrescar...)
  ctx.onCleanup(ctx.store.subscribe('meta', () => { paintNotices(); refreshMessages(); buildModes(); }));
  ctx.onCleanup(ctx.store.subscribe('me', (u) => { if (!u) return; buildStats(); paintPlay(); }));

  fx.stagger([deberes.el, profe.el, hero, ...modes.children, panelDaily, dock, panelMissions].filter((n) => n && !n.hidden), { step: 55 });
  fx.enter(bubble, 'popIn', { duration: 420, delay: 420 });
  const loaded = loadAll();
  // el profe apaga o enciende algo con esta pantalla abierta: planetas, misiones y retos al día, sin repetir la entrada
  onControl(ctx, () => {
    const opt = { signal: ctx.signal };
    paintDestino(); paintPlay();
    loadMissions();
    quiet(api.get('/adventure', opt), (a) => { S.adventure = a; paintDestino(); paintPlay(); buildModes(); });
    quiet(api.get('/packs', opt), (p) => { S.packs = p; paintPlay(); nextPrize?.set(me(), levelPacks()); refreshMessages(); });
    quiet(api.get('/games/overview', opt), (o) => { S.overview = o; buildModes(); });
  });
  ctx.keys({ j: () => jugar.press() });

  /** Tras la entrada: celebración del día nuevo y sus premios. Devuelve lo elegido en ella ('claim' | 'play' | undefined). */
  async function greet() {
    if (!newDay) return undefined;
    const nd = newDay.nd;
    const prizes = nd.rewards && !rewardsEmpty(nd.rewards) ? nd.rewards : null;
    await Promise.race([dailyReady, wait(2500)]).catch(() => {});
    // si el niño ya se ha ido (o hay otra ventana encima), la celebración queda pendiente para la próxima visita
    if (ctx.signal.aborted || anyModalOpen()) return undefined;
    let choice;
    if (!newDay.celebrated) {
      racha.bump?.();
      const shownModal = showNewDay(ctx, nd, { reward: S.daily?.loginReward ?? null, best: me().streak?.best });
      markNewDay(me0, newDay, prizes);          // ya se está viendo: no se repite (los premios, hasta enseñarlos)
      choice = await shownModal;
      if (ctx.signal.aborted) return undefined;
    }
    if (prizes) {
      if (anyModalOpen()) return choice;
      const packs = new Map((S.packs?.packs ?? S.adventure?.planets ?? []).map((p) => [p.id ?? p.packId, p]));
      markNewDay(me0, newDay);
      await showRewards(prizes, {
        before: snapshot(me()), title: 'Premios de tu racha',
        render: { pack: (id) => (packs.get(id) ? planetEl(packs.get(id), { size: 150, animated: true }) : null) },
        packName: (id) => packs.get(id)?.name,
      });
    }
    return choice;
  }
  /** Para quien ya jugaba antes del Camino de niveles: la novedad y lo que ha recibido, una sola vez (docs/NIVELES.md §2.4). */
  async function levelNews() {
    const news = Camino ? session.levelNews : null;
    if (!news || ctx.signal.aborted || anyModalOpen()) return undefined;
    return Camino.showLevelNews(ctx, news, { packs: levelPacks() });
  }

  return {
    el,
    async onShow() {
      shown = true;
      await wait(420, ctx.signal).catch(() => {});
      if (ctx.signal.aborted) return;
      await loaded.catch(() => {});
      const choice = await greet().catch((e) => { if (e?.name !== 'AbortError') console.error('[inicio] día nuevo', e); });
      if (ctx.signal.aborted) return;
      const seen = await levelNews().catch((e) => { console.error('[inicio] novedad', e); });
      if (ctx.signal.aborted) return;
      ctx.store.set('greeting', false);
      if (seen === 'camino') { ctx.navigate('/niveles'); return; }
      if (choice === 'claim' && strip?.todayEl && !strip.claimed) { strip.todayEl.scrollIntoView({ block: 'center' }); strip.todayEl.click(); }
      else if (choice === 'play') jugar.focus({ preventScroll: true });
      // aviso de descanso: al llegar y, mientras se está aquí, cada medio minuto
      const checkBreak = () => { if (!ctx.signal.aborted && breakDue(me())) showBreak(ctx); };
      checkBreak();
      ctx.interval(checkBreak, 30_000);
    },
  };
}
