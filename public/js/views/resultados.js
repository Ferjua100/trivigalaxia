// TriviGalaxia — RESULTADOS de una partida individual · #/resultados
//
// Enseña el final de la última partida: celebración según cómo haya ido, puntuación que cuenta, datos (aciertos,
// precisión, mejor racha, tiempo medio), premios (secuencia showRewards con lo que dice el servidor), misiones
// por recoger, repaso de las preguntas con su explicación y los botones para seguir jugando.
//
// De dónde sale el resultado (core/launch.js):
//   1. takeLastResult()      lo que acaba de dejar #/partida (trae también `wallet`)
//   2. recallLastResult()    copia en sessionStorage (recarga de la página; recuerda si los premios ya se enseñaron)
//   3. GET /api/games/last   última partida que contó, según el servidor
// En los deberes (`summary.homework`) la nota es la del intento entero, y dejarlos a medias también cobra lo acertado.
// Aquí no se calcula ningún premio: `summary`, `rewards` y `wallet` vienen del servidor.
// Bajo los premios, una línea con lo que falta para el siguiente premio del Camino de niveles (docs/NIVELES.md).

import { h, useCss, wait, animate, reducedMotion, fmtNumber, countUp } from '/js/core/dom.js';
import {
  Button, Chip, StatTile, Stars, Panel, Tabs, Currency, RewardChips, rewardsEmpty, showRewards, MissionRow, EmptyState, Skeleton, toast, DifficultyChip, PictureThumb, withThumb,
  FormatAnswer, isNewFormat,
} from '/js/ui/index.js';
import { SoundLine } from '/js/ui/listen.js';   // de su archivo y no de ui/index.js: ver docs/CLIENT.md §4.10 quater
import { ReportButton } from '/js/ui/question-report.js';      // de su archivo y no de ui/index.js (docs/CLIENT.md §4.10 quater)
import { artIcon, glyph } from '/js/ui/glyphs.js';
import { guideEl, bossEl, planetEl, rocketEl } from '/js/art/index.js';
import { GuideSays } from '/js/ui/guides.js';
import { guideNews } from '/js/online/guide-news.js';
import { emoteNews } from '/js/online/emote-news.js';
import { takeLastResult, recallLastResult, markResultSeen, replayBody, startGame } from '/js/core/launch.js';
import { control, onControl } from '/js/core/control.js';
import { TRIVIA_NAME, LADDER } from '/shared/constants.js';
import { modeName, modeIcon as iconOfMode, bossName, shortPlanet } from './partida/textos.js';
import { LadderResult, ladderResultCss } from './resultados/escalera.js';
import { describe, missionIcon, fmtSeconds, earningsLines, levelUpTotals } from './resultados/textos.js';
import { topicWord } from './modos/comun.js';
import { loadMine } from './mis-clases/alumno-comun.js';
import { trackPlay, breakDue, showBreak } from './inicio/descanso.js';
import { findItem } from '/shared/catalog.js';

// Piezas del Camino de niveles, con red de seguridad: una pestaña abierta con la versión anterior sigue sin ellas.
const caminoReady = import('/js/views/niveles/comun.js').catch(() => null);

const ITEM_KINDS = { avatar: 'Avatar', frame: 'Marco', theme: 'Tema', title: 'Título' };
/** Suma dos recuentos { id: n } (los comodines de la partida y los de las subidas de nivel). */
const sumCounts = (a = {}, b = {}) => { const out = { ...a }; for (const [id, n] of Object.entries(b)) out[id] = (out[id] ?? 0) + n; return out; };
const FALLBACK_PACK = { id: 'galaxia', name: TRIVIA_NAME, colors: ['#8B5CF6', '#4361EE', '#FFD166'], style: 'spots' };

export default async function resultados(ctx) {
  await useCss('/css/views/resultados.css');
  const Camino = await caminoReady;
  ctx.setTitle('Resultados');
  const { api, signal } = ctx;
  const root = h('section.view--wide.resultados', { aria: { label: 'Resultados de la partida' } });
  let packs = {};
  let repaintActions = null;      // rehace los botones si el profe apaga o enciende algo con esta pantalla abierta
  const pack = (id) => packs[id] ?? { ...FALLBACK_PACK, id: id ?? FALLBACK_PACK.id };
  const aborted = (e) => e?.name === 'AbortError' || signal.aborted;
  if (ctx.session.me?.id != null) trackPlay(ctx.session.me.id);

  /* Aviso amable de descanso (SPEC §6 y §10): el final de una partida es la pausa natural, aunque el niño encadene
     «Jugar otra vez» o «Siguiente nivel» sin volver a inicio. Nunca tapa la secuencia de premios (showBreak espera). */
  let sequenceBusy = false;
  async function checkBreak() {
    if (signal.aborted || sequenceBusy || !breakDue(ctx.session.me)) return false;
    return showBreak(ctx);
  }

  /* ------------------------------------------------------------------ */
  /* Carga                                                               */
  /* ------------------------------------------------------------------ */
  function skeleton() {
    root.replaceChildren(h('div.resultados__skel', { aria: { busy: 'true', label: 'Cargando los resultados' } },
      h('div.resultados__skel-hero', Skeleton({ variant: 'circle', width: '9rem', height: '9rem' }), Skeleton({ variant: 'block', width: '70%', height: '2.6rem' }), Skeleton({ variant: 'block', width: '45%', height: '4rem' }),
        h('div.resultados__skel-row', Skeleton({ variant: 'block', height: '4.4rem' }), Skeleton({ variant: 'block', height: '4.4rem' }), Skeleton({ variant: 'block', height: '4.4rem' }), Skeleton({ variant: 'block', height: '4.4rem' }))),
      h('div.resultados__skel-side', Skeleton({ variant: 'card', height: '11rem' }), Skeleton({ variant: 'block', height: '3.6rem' }), Skeleton({ variant: 'block', height: '3.6rem' }))));
  }

  async function load() {
    skeleton();
    const fresh = takeLastResult();
    const meId = ctx.session.me?.id ?? null;
    let R = fresh ? { ...fresh, isFresh: true } : null;
    const refreshing = ctx.session.refresh().catch(() => null);          // saldos y avisos al día
    const packsReq = api.get('/packs', { signal }).then((r) => r.packs ?? [], () => []);
    try {
      if (!R) {
        const mem = recallLastResult();
        const mine = mem && mem.uid != null && mem.uid === meId ? mem : null;   // nunca el resultado de otra cuenta en este mismo navegador
        let server = null, failed = null;
        try { server = (await api.get('/games/last', { signal })).result ?? null; } catch (e) { if (aborted(e)) return; failed = e; }
        if (mine && (!server || server.summary.gameId === mine.summary.gameId || String(mine.summary.finishedAt ?? '') >= String(server.summary.finishedAt ?? ''))) R = mine;
        else if (server) R = { ...server, wallet: null, seen: true };
        else if (failed) throw failed;
      }
      for (const p of await packsReq) packs[p.id] = p;
      for (const p of R?.summary?.teacherPacks ?? []) packs[p.id] ??= { ...p, custom: true };
      if (R?.summary?.homework) await loadHomeworkPacks(R.summary);
      if (R?.summary?.ladder) await ladderResultCss();                      // Escalera estelar: los estilos de su bloque
      await refreshing;
    } catch (e) {
      if (aborted(e)) return;
      return showError();
    }
    if (signal.aborted) return;
    if (!R?.summary) return showEmpty();
    if (R.summary.mode === 'assignment') return void ctx.navigate(R.summary.assignment?.id ? `/deberes/${R.summary.assignment.id}` : '/deberes', { replace: true });      // los deberes nuevos tienen su propio final
    render(R);
  }

  /** Planetas propios del profe: no vienen en /packs; están en los deberes del alumno. Sin ellos se ve el planeta de reserva. */
  async function loadHomeworkPacks(s) {
    if (!(s.packIds ?? []).some((id) => !packs[id])) return;
    try { for (const p of (await loadMine(ctx)).homework.find((hw) => hw.id === s.homework.id)?.packs ?? []) packs[p.id] ??= p; } catch { /* */ }
  }

  function showError() {
    root.replaceChildren(h('div.resultados__state', EmptyState({
      kind: 'conexion', title: 'No hemos podido traer tus resultados',
      text: 'Parece que falla la conexión. Tus premios están a salvo: inténtalo otra vez.',
      action: h('div.resultados__state-actions',
        Button({ label: 'Reintentar', icon: 'recargar', attrs: { 'data-autofocus': '' }, onClick: () => load() }),
        Button({ label: 'Inicio', icon: 'casa', variant: 'ghost', sound: 'nav', onClick: () => ctx.navigate('/inicio') })),
    })));
  }
  function showEmpty() {
    root.replaceChildren(h('div.resultados__state', EmptyState({
      kind: 'resultados', title: 'Aquí verás cómo te ha ido',
      text: 'Todavía no has terminado ninguna partida. ¡Juega una y vuelve a por tus premios!',
      action: h('div.resultados__state-actions',
        Button({ label: '¡A jugar!', icon: 'jugar', size: 'lg', shine: true, attrs: { 'data-autofocus': '' }, sound: 'nav', onClick: () => ctx.navigate('/jugar') }),
        Button({ label: 'Inicio', icon: 'casa', variant: 'ghost', sound: 'nav', onClick: () => ctx.navigate('/inicio') })),
    })));
  }

  /* ------------------------------------------------------------------ */
  /* Pantalla                                                            */
  /* ------------------------------------------------------------------ */
  function render(R) {
    const s = R.summary, rw = R.rewards ?? {}, a = s.adventure, hw = s.homework ?? null;
    const dropped = s.abandoned && !hw;          // unos deberes a medias no se pierden: lo acertado se cobra
    const mainPack = pack(a?.packId ?? (s.packIds?.length === 1 ? s.packIds[0] : null));
    const D = describe(s, mainPack);
    const showSequence = !R.seen && !dropped && !rewardsEmpty(rw);
    ctx.setTitle(D.title.replace(/[¡!]/g, ''));
    root.dataset.kind = D.kind; root.dataset.mode = s.mode;

    /* ---------- cartera: saldos de antes y de después (los dice el servidor) ---------- */
    const me = ctx.session.me ?? {};
    const after = { coins: R.wallet?.coins ?? me.coins ?? 0, gems: R.wallet?.gems ?? me.gems ?? 0, xp: R.wallet?.xp ?? me.xp ?? 0 };
    const lu = levelUpTotals(rw);
    const before = { coins: Math.max(0, after.coins - (rw.coins ?? 0) - lu.coins), gems: Math.max(0, after.gems - (rw.gems ?? 0) - lu.gems), xp: Math.max(0, after.xp - (rw.xp ?? 0)) };
    const coinsC = Currency({ kind: 'coin', value: showSequence ? before.coins : after.coins, size: 'sm' });
    const gemsC = Currency({ kind: 'gem', value: showSequence ? before.gems : after.gems, size: 'sm' });

    /* ---------- cabecera ---------- */
    // el mismo dibujo que en «Jugar»: la partida rápida es el cohete
    const modeIcon = s.mode === 'classic' ? rocketEl({ size: null, animated: false }) : iconOfMode(s.mode);
    if (modeIcon instanceof Element) modeIcon.classList.add('icon-art');
    const modeChip = Chip({ icon: modeIcon, label: modeName(s.mode), class: 'resultados__mode' });
    const where = a
      ? h('span.resultados__where', planetEl(mainPack, { size: 28, animated: false }), `${mainPack.name} · ${a.boss ? 'Jefe' : `Nivel ${a.level}`}`)
      : s.packIds?.length === 1 ? h('span.resultados__where', planetEl(mainPack, { size: 28, animated: false }), mainPack.name)
      : s.packIds?.length > 1 && s.mode !== 'daily' && s.mode !== 'review' ? h('span.resultados__where', artIcon('planeta'), `${s.packIds.length} ${topicWord(s.packIds)}`) : null;
    const top = h('header.resultados__top', h('div.resultados__crumbs', modeChip, hw && s.packIds?.length > 1 ? null : where, s.trial ? Chip({ icon: 'regalo', label: 'Prueba del día' }) : null),
      h('div.resultados__wallet', { aria: { label: 'Tus monedas y gemas' } }, coinsC, gemsC));

    /* ---------- héroe ---------- */
    const art = a?.boss
      ? h('div.resultados__art.resultados__art--boss', { aria: { hidden: 'true' } }, bossEl(mainPack, { size: null, mood: D.bossMood, animated: true }), h('span.resultados__art-lumi', guideEl({ size: null, mood: D.mood, animated: true })))
      : h('div.resultados__art', { aria: { hidden: 'true' } }, guideEl({ size: null, mood: D.mood, animated: true }));
    const stars = s.mode === 'adventure' && !s.abandoned ? Stars({ max: 3, value: 0, size: 'clamp(2.6rem, 2rem + 2.4vw, 3.6rem)', arc: true, class: 'resultados__stars' }) : null;
    const scoreNum = h('span.resultados__score-num', '0');
    // En la Campaña el récord es el de ESE nivel (summary.adventure); en el resto, el del modo (summary.records).
    // La primera vez que se juega un nivel no hay marca con la que comparar.
    const firstTry = !!a && (a.attempts ?? 1) <= 1;
    const rec = a
      ? { newBest: !firstTry && !!a.newBestScore && s.score > 0, best: firstTry ? 0 : (a.bestScore ?? 0), newLabel: '¡Récord del nivel!', bestLabel: 'Tu mejor marca en este nivel' }
      : { newBest: !!s.records?.newBestScore && s.score > 0, best: s.records?.bestScore ?? 0, newLabel: '¡Nuevo récord!', bestLabel: 'Tu récord' };
    const record = rec.newBest
      ? h('span.resultados__record', artIcon('trofeo'), rec.newLabel)
      : (rec.best > 0 && !s.abandoned ? h('span.resultados__best', `${rec.bestLabel}: ${fmtNumber(rec.best)}`) : null);
    // deberes: en grande, los aciertos (o, a medias, las contestadas) del intento entero; en el resto, los puntos
    const big = !hw ? { value: s.score, label: 'puntos', aria: `Puntuación: ${fmtNumber(s.score)} puntos` }
      : hw.finished ? { value: hw.correct, label: `de ${hw.total} aciertos`, aria: `${hw.correct} aciertos de ${hw.total}` }
        : { value: hw.answered, label: `de ${hw.total} contestadas`, aria: `${hw.answered} preguntas contestadas de ${hw.total}` };
    const score = h('div.resultados__score', { role: 'status', aria: { label: `${big.aria}${rec.newBest ? `. ${rec.newLabel}` : ''}` } },
      h('span.resultados__score-star', { aria: { hidden: 'true' } }, glyph('star')), scoreNum, h('span.resultados__score-label', { aria: { hidden: 'true' } }, big.label));
    const stats = h('div.resultados__stats', hw ? homeworkTiles(s, hw) : [
      StatTile({ icon: 'check', value: s.total ? `${s.correct} / ${s.total}` : String(s.correct), label: 'Aciertos', tone: 'ok' }),
      StatTile({ icon: 'rayo', value: `${s.accuracy ?? 0} %`, label: 'Precisión', tone: 'info' }),
      StatTile({ icon: 'fuego', value: s.maxStreak ?? 0, label: 'Mejor racha', tone: 'accent' }),
      // Escalera estelar: no hay reloj («piensa con calma»), así que no se mide el tiempo; en su lugar, los comodines gastados
      s.ladder ? StatTile({ icon: 'ayuda', value: `${(s.ladder.lifelinesUsed ?? []).length} / ${LADDER.lifelines.length}`, label: 'Comodines', tone: 'xp' })
        : StatTile({ icon: 'cronometro', value: s.answered ? fmtSeconds(s.avgMs) : '—', label: 'Tiempo medio', tone: 'xp' })]);
    const hero = h('div.resultados__hero',
      art,
      h('p.resultados__kicker', D.kicker),
      h('h1.resultados__title', D.title),
      stars,
      h('p.resultados__text', D.text),
      dropped ? null : GuideSays(D.party >= 2 ? 'win' : 'end'),
      s.ladder ? LadderResult(s) : null,                                    // Escalera estelar: su bloque (peldaño, qué pasó, récord)
      h('div.resultados__scorebox', score, record),
      stats);

    /* ---------- premios ---------- */
    const lines = earningsLines(s, rw, { levelBase: Camino?.levelBase });
    // planetas: los de la partida y los que se abren al subir de nivel (llegan dentro de levelUps[].rewards.packs)
    const wonPacks = [...new Set([...(rw.packs ?? []), ...(rw.levelUps ?? []).flatMap((x) => x?.rewards?.packs ?? [])])];
    const levelItems = (rw.levelUps ?? []).flatMap((x) => x?.rewards?.items ?? []);
    const extras = [
      ...(rw.levelUps ?? []).map((x) => Chip({ icon: 'estrella', label: `¡Nivel ${x.level}!`, variant: 'accent' })),
      (rw.achievements?.length ? Chip({ icon: 'logros', label: rw.achievements.length === 1 ? '1 logro nuevo' : `${rw.achievements.length} logros nuevos`, variant: 'ok' }) : null),
      ...[...(rw.items ?? []), ...levelItems].map((it) => { const def = findItem(it.kind, it.id); return Chip({ icon: 'mochila', label: def ? `${ITEM_KINDS[it.kind] ?? 'Objeto'}: ${def.name}` : 'Objeto nuevo', variant: 'info' }); }),
      ...wonPacks.map((id) => Chip({ icon: 'planeta', label: pack(id).name, variant: 'info' })),
    ].filter(Boolean);
    const hasPrizes = !rewardsEmpty(rw) && !dropped;
    const again = hasPrizes && Button({ label: 'Ver otra vez', variant: 'ghost', size: 'sm', icon: 'regalo', onClick: () => playRewards(false) });
    const prizes = Panel({ title: hasPrizes ? 'Has ganado' : 'Premios', icon: 'regalo', class: 'resultados__prizes', actions: again || null },
      hasPrizes
        ? [
          // el total incluye lo de las subidas de nivel (que `rewards.coins` no suma): así cuadra con el desglose
          h('div.resultados__chips', RewardChips({ ...rw, coins: (rw.coins ?? 0) + lu.coins, gems: (rw.gems ?? 0) + lu.gems, powerups: sumCounts(rw.powerups, lu.powerups), chests: [...(rw.chests ?? []), ...lu.chests] }), extras),
          lines.length ? h('ul.resultados__lines', lines.map((l) => h('li', { class: { 'is-struck': l.struck, 'is-note': l.note } }, h('span', l.label),
            l.struck ? h('b', h('s', l.value), h('span.sr-only', ' (no caben en la hucha de hoy)')) : h('b', l.value)))) : null,
          rw.coinsCapped ? h('p.resultados__note', artIcon('info'), 'Hoy ya has llenado la hucha de monedas por partidas. ¡Mañana más!') : null,
        ]
        : h('p.resultados__noprize', guideEl({ size: 56, mood: 'idle', animated: true }), h('span', D.noPrize)));

    /* ---------- lo que falta para el siguiente premio del Camino de niveles ---------- */
    const levelPacks = Camino?.activePacks(Object.values(packs));
    const nextPrize = !dropped && Camino ? Camino.NextPrizeLine(ctx.session.me, { packs: levelPacks, back: '/resultados', class: 'resultados__next' }) : null;

    /* ---------- misiones completadas (hay que recogerlas) ---------- */
    const missions = (rw.missions ?? []).filter((m) => m && m.id);
    const missionRows = missions.length && !dropped
      ? missions.map((m) => MissionRow({
        icon: missionIcon(m), title: m.name ?? m.title ?? 'Misión', value: m.target ?? 1, goal: m.target ?? 1, reward: m.reward,
        onClaim: (row) => claim(m, row),
      }))
      : [];
    const missionsPanel = missionRows.length
      ? Panel({ title: missions.length === 1 ? '¡Misión completada!' : '¡Misiones completadas!', icon: 'misiones', class: 'resultados__missions' }, missionRows)
      : null;
    // Si se vuelve a esta pantalla (recarga, otro día), el servidor dice cuáles están ya recogidas o han caducado.
    if (missionsPanel && !R.isFresh) {
      api.get('/missions', { signal }).then((r) => {
        const now = [...(r.daily?.missions ?? []), ...(r.weekly?.missions ?? [])];
        missions.forEach((m, i) => {
          const cur = now.find((x) => x.id === m.id);
          if (cur?.claimed) missionRows[i].setClaimed(true);
          else if (!cur?.claimable) missionRows[i].remove();
        });
        if (!missionsPanel.querySelector('.mission')) missionsPanel.remove();
      }, () => null);
    }

    /* ---------- botones ---------- */
    const actions = h('div.resultados__actions', buildActions(R, mainPack));
    repaintActions = () => { actions.replaceChildren(...buildActions(R, mainPack)); if (!control.modeOn('review')) root.querySelector('.resultados__to-review')?.remove(); };

    /* ---------- repaso de las preguntas ---------- */
    const review = buildReview(s);

    // Con misiones por recoger, los premios ya llenan su columna: los botones bajan junto al marcador para que todo quepa en un portátil.
    const many = missionRows.length > 0;
    root.replaceChildren(top, many
      ? h('div.resultados__main.resultados__main--many', h('div.resultados__lead', hero, actions), h('div.resultados__side', prizes, nextPrize, missionsPanel))
      : h('div.resultados__main', hero, h('div.resultados__side', prizes, nextPrize, missionsPanel, actions)), review);

    /* ---------- secuencia de entrada ---------- */
    let played = false;
    async function playRewards(first) {
      if (played && first) return;
      played = true;
      const done = await showRewards({ ...rw, missions: (rw.missions ?? []).map((m) => ({ ...m, icon: missionIcon(m) })) }, {
        before, packName: (id) => pack(id).name, packs: levelPacks,
        render: { pack: (id) => planetEl(pack(id), { size: 150, animated: true }) },
        signal,   // si el niño sale de resultados (p. ej. «atrás» del navegador), la secuencia se cierra con la vista
      });
      if (signal.aborted) return;
      if (first) {
        markResultSeen(s.gameId);
        coinsC.setValue(after.coins); gemsC.setValue(after.gems);
        ctx.session.refresh().catch(() => null);
      }
      if (done) focusPrimary();
    }
    const focusPrimary = () => actions.querySelector('.btn')?.focus({ preventScroll: true });

    (async () => {
      const calm = reducedMotion();
      if (!calm) {
        animate(art, [{ opacity: 0, transform: 'scale(.4) translateY(30px)' }, { opacity: 1, transform: 'none' }], { duration: 560, easing: 'spring', fill: 'backwards' });
        [...hero.children].slice(1).forEach((c, i) => animate(c, [{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 160 + i * 90, easing: 'spring', fill: 'backwards' }));
        [prizes, nextPrize, missionsPanel, actions, review].filter(Boolean).forEach((c, i) => animate(c, [{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: 420 + i * 110, easing: 'spring', fill: 'backwards' }));
      }
      // música y sonido según el resultado (la escena del jefe ya ha sonado si venimos de ella)
      if (!R.seen) {
        if (D.party >= 2 && !R.celebrated) { ctx.sfx.play('win'); ctx.music.play('victoria', { then: 'menu' }); }
        else if (!R.celebrated) { if (D.party === 1) ctx.sfx.play('reveal'); ctx.music.play('menu', { fade: 1.2 }); }
      } else ctx.music.play('menu', { fade: 1.2 });
      focusPrimary();
      try {
        await wait(calm ? 0 : 520, signal);
        if (stars) await stars.reveal(s.stars ?? 0, { sound: !R.seen });
        if (R.seen || calm) scoreNum.textContent = fmtNumber(big.value);
        else if (big.value > 0) { ctx.sfx.play('xp'); await countUp(scoreNum, 0, big.value, Math.min(1500, 500 + s.score / 3)); }
        if (signal.aborted) return;
        if (!R.seen && D.party >= 2) {
          if (D.party >= 3) ctx.particles.fireworks({ bursts: 4 });
          ctx.particles.confetti({ count: D.party >= 3 ? 150 : 90 });
        }
        if (record && !R.seen && rec.newBest) { ctx.particles.starBurst(record, { count: 14 }); ctx.sfx.play('achievement'); }
        if (dropped || rewardsEmpty(rw)) markResultSeen(s.gameId);
        if (showSequence) { sequenceBusy = true; await wait(calm ? 300 : 900, signal); await playRewards(true); }
        if (!R.seen && !dropped && !signal.aborted) { await guideNews(rw); await emoteNews(rw, { signal }); }
        sequenceBusy = false;
        await checkBreak();
      } catch (e) { sequenceBusy = false; if (!aborted(e)) console.warn('[resultados]', e); }
    })();

    /* ---------- recoger una misión ---------- */
    async function claim(m, row) {
      const meNow = ctx.session.me ?? {};
      try {
        const res = await api.post(`/missions/${encodeURIComponent(m.id)}/claim`);
        if (res.wallet) { coinsC.setValue(res.wallet.coins); gemsC.setValue(res.wallet.gems); }
        await showRewards(res.rewards, { before: { coins: meNow.coins ?? 0, gems: meNow.gems ?? 0, xp: meNow.xp ?? 0 }, packName: (id) => pack(id).name, render: { pack: (id) => planetEl(pack(id), { size: 150, animated: true }) }, signal });
        ctx.session.refresh().catch(() => null);
      } catch (e) {
        if (aborted(e)) throw e;
        if (e.status === 409 || e.status === 404) { toast(api.messageOf(e), { type: 'info', icon: 'misiones', id: 'mision' }); return; }   // ya estaba recogida: la fila queda como «recogida»
        toast.error(api.messageOf(e), { id: 'mision' });
        row.button?.setLoading(false);
        throw e;
      }
    }
  }

  /** Datos de unos deberes. La racha es solo de este rato: el resto del intento pudo ser otro día. */
  function homeworkTiles(s, hw) {
    const streak = StatTile({ icon: 'fuego', value: s.maxStreak ?? 0, label: s.answered < hw.answered ? 'Racha ahora' : 'Mejor racha', tone: 'accent' });
    const attempt = StatTile({ icon: 'recargar', value: `${hw.attempt}.º`, label: 'Intento', tone: 'xp' });
    if (!hw.finished) return [StatTile({ icon: 'check', value: hw.correct, label: 'Aciertos', tone: 'ok' }), StatTile({ icon: 'misiones', value: hw.total - hw.answered, label: 'Te faltan', tone: 'info' }), streak, attempt];
    return [StatTile({ icon: 'check', value: `${hw.pct} %`, label: 'Tu nota', tone: 'ok' }), StatTile({ icon: 'trofeo', value: `${hw.bestPct} %`, label: 'Mejor nota', tone: 'info' }), streak, attempt];
  }

  /* ------------------------------------------------------------------ */
  /* Botones según el modo                                               */
  /* ------------------------------------------------------------------ */
  /** Nada lleva a lo que el profe haya apagado mientras se jugaba (docs/CONTROL.md). */
  function buildActions(R, mainPack) {
    const s = R.summary, a = s.adventure;
    const out = [];
    const main = (o) => Button({ size: 'lg', shine: true, block: true, sound: 'clickBig', ...o });
    const second = (o) => Button({ variant: 'secondary', block: true, sound: 'nav', ...o });
    const replay = replayBody(s);
    // antes de lanzar otra partida, si toca descansar, se avisa primero (luego puede seguir si quiere)
    const go = (bodyOf, from) => async () => { await checkBreak(); if (!signal.aborted) return startGame(ctx, bodyOf, { from, replace: true }); };
    const fromDefault = R.from && !/^\/(partida|resultados)/.test(R.from) ? R.from : (s.mode === 'review' && control.modeOn('review') ? '/repaso' : '/jugar');

    if (s.homework) {
      const toClass = { label: 'Mis clases', icon: 'clase', sound: 'nav', onClick: () => ctx.navigate('/mis-clases') };
      if (!s.homework.finished) out.push(main({ label: 'Seguir con los deberes', icon: 'jugar', onClick: go(replay, '/mis-clases') }), second(toClass));
      else out.push(main(toClass), replay ? second({ label: 'Repetir', icon: 'recargar', sound: 'click', onClick: go(replay, '/mis-clases') }) : null);
    } else if (s.mode === 'adventure' && a) {
      const planet = `/planeta/${a.packId}`;
      const playable = !!replay;
      const canNext = playable && a.passed && a.nextLevelUnlocked && a.nextLevel;
      if (canNext) out.push(main({ label: a.nextLevel >= 10 ? '¡A por el jefe!' : 'Siguiente nivel', iconRight: 'next', onClick: go({ mode: 'adventure', packId: a.packId, level: a.nextLevel }, planet) }));
      const again = { label: a.passed ? (a.boss ? 'Repetir el combate' : 'Repetir nivel') : 'Intentarlo otra vez', icon: 'recargar', onClick: go(replay, planet) };
      const toPlanet = { label: 'Volver al planeta', icon: planetEl(mainPack, { size: 28, animated: false }), sound: 'nav', onClick: () => ctx.navigate(planet) };
      if (!control.modeOn('adventure')) out.push(main({ label: 'Jugar a otra cosa', icon: 'jugar', sound: 'nav', onClick: () => ctx.navigate('/jugar') }));
      else if (!playable) out.push(main({ label: 'Elegir otro planeta', icon: 'aventura', sound: 'nav', onClick: () => ctx.navigate('/aventura') }));
      else if (canNext) out.push(second({ ...again, sound: 'click' }), second(toPlanet));
      else if (a.passed) out.push(main(toPlanet), second({ ...again, sound: 'click' }));        // jefe vencido o último nivel: lo natural es volver al mapa
      else out.push(main(again), second(toPlanet));
    } else if (s.mode === 'daily') {
      out.push(main({ label: 'Ver clasificación', icon: 'ranking', sound: 'nav', onClick: () => ctx.navigate('/clasificaciones') }));
      out.push(second({ label: 'Otra partida', icon: 'jugar', onClick: () => ctx.navigate('/jugar') }));
    } else if (s.mode === 'review') {
      if (replay && (s.review?.remaining ?? 1) > 0) out.push(main({ label: 'Repasar más', icon: 'cerebro', onClick: go(replay, fromDefault) }));
      else out.push(main({ label: 'Jugar una partida', icon: 'jugar', sound: 'nav', onClick: () => ctx.navigate('/jugar') }));
    } else if (replay) {
      out.push(main({ label: 'Jugar otra vez', icon: 'recargar', onClick: go(replay, fromDefault) }));
      out.push(second({ label: 'Otro modo', icon: 'jugar', onClick: () => ctx.navigate('/jugar') }));
    } else {
      out.push(main({ label: 'Elegir otra partida', icon: 'jugar', sound: 'nav', onClick: () => ctx.navigate('/jugar') }));
    }
    out.push(second({ label: 'Inicio', icon: 'casa', variant: 'ghost', onClick: () => ctx.navigate('/inicio') }));
    return out.filter(Boolean);
  }

  /* ------------------------------------------------------------------ */
  /* Repaso de las preguntas                                             */
  /* ------------------------------------------------------------------ */
  function buildReview(s) {
    const answers = s.answers ?? [];
    if (!answers.length) return null;
    const wrong = answers.filter((x) => !x.correct);
    const earlier = s.homework ? s.homework.answered - answers.length : 0;      // deberes: contestadas en otros ratos
    const said = (x, v) => (x.t === 'truefalse' ? (v === true ? 'Verdadero' : v === false ? 'Falso' : null) : (x.options?.[v] ?? null));
    const pic = (x, v) => (x.optionImages?.[v] ? PictureThumb(x.optionImages[v], { size: 'sm', decorative: true }) : null);
    const noAnswer = s.homework ? 'Sin contestar' : 'Se acabó el tiempo';      // en los deberes no hay reloj
    /** Unir, ordenar y escribir: cada pareja o puesto con su ✓ o ✗. */
    const formatPart = (x) => h('div.resultados__q-answers',
      x.timedOut ? h('span.resultados__q-ans.is-bad', glyph('clock'), noAnswer) : null,
      x.timedOut && x.answer === null ? FormatAnswer(x, { correct: x.correctAnswer }) : FormatAnswer(x, { correct: x.correctAnswer, chosen: x.answer, ok: x.correct }));
    const item = (x) => {
      const p = pack(x.packId);
      const mine = x.timedOut ? null : said(x, x.answer);
      const good = said(x, x.correctAnswer);
      const state = x.correct ? 'ok' : x.timedOut ? 'time' : 'bad';
      return h('li.resultados__q.on-paper', { dataset: { state } },
        h('span.resultados__q-mark', { aria: { hidden: 'true' } }, x.correct ? glyph('check') : x.timedOut ? glyph('clock') : glyph('cross')),
        h('div.resultados__q-body',
          h('div.resultados__q-meta', h('span.resultados__q-num', `Pregunta ${earlier + x.number}`), h('span.chip.chip--cat', planetEl(p, { size: 22, animated: false }), shortPlanet(p)), DifficultyChip(x.d),
            x.points > 0 ? h('span.resultados__q-points', `+${fmtNumber(x.points)}`) : null),
          withThumb(h('p.resultados__q-text', x.q), x.image, { size: 'md' }),
          SoundLine(x),
          isNewFormat(x.t) ? formatPart(x) : h('div.resultados__q-answers',
            x.correct
              ? h('span.resultados__q-ans.is-ok', h('span.sr-only', 'Acertaste: '), glyph('check'), pic(x, x.correctAnswer), good ?? '')
              : [
                h('span.resultados__q-ans.is-bad', x.timedOut ? [glyph('clock'), noAnswer] : [glyph('cross'), pic(x, x.answer), h('span', h('span.resultados__q-tag', 'Tu respuesta: '), mine ?? '—')]),
                h('span.resultados__q-ans.is-ok', glyph('check'), pic(x, x.correctAnswer), h('span', h('span.resultados__q-tag', 'La correcta: '), good ?? '')),
              ]),
          x.explanation ? h('p.resultados__q-why', guideEl({ size: 34, mood: x.correct ? 'cheer' : 'point', animated: false }), h('span', x.explanation), report(x)) : report(x) ? h('div.report-row', report(x)) : null));
    };
    const report = (x) => ReportButton({ ctx, questionId: x.reportId ?? x.id, packId: x.packId, rev: x.reportRev, compact: true });
    const list = (arr) => h('ol.resultados__qs', arr.map(item));
    const allGood = h('div.resultados__allgood', guideEl({ size: 90, mood: 'celebrate', animated: true }), h('p', '¡Ni un solo fallo! Aquí no hay nada que repasar.'));
    const tabs = Tabs({
      label: 'Qué preguntas ver', value: wrong.length ? 'falladas' : 'todas',
      tabs: [
        { id: 'falladas', label: `Para repasar (${wrong.length})`, icon: 'cerebro', content: () => (wrong.length ? list(wrong) : allGood) },
        { id: 'todas', label: `Todas (${answers.length})`, icon: 'ayuda', content: () => list(answers) },
      ],
    });
    const toReview = wrong.length && s.mode !== 'review' && !s.trial && control.modeOn('review')
      ? Button({ label: 'Ir al Repaso', icon: 'cerebro', variant: 'ghost', size: 'sm', sound: 'nav', class: 'resultados__to-review', onClick: () => ctx.navigate('/repaso') }) : null;
    return h('section.resultados__review', { aria: { label: s.homework ? 'Repaso de los deberes' : 'Repaso de la partida' } },
      h('header.resultados__review-head',
        h('h2', artIcon('cerebro'), s.homework ? 'Repaso de los deberes' : 'Repaso de la partida'),
        h('p', earlier ? 'Las preguntas que has contestado en este rato.' : wrong.length ? 'Mira las que se te han resistido: la próxima vez, ¡te las sabes!' : 'Todas tus respuestas, con su explicación.'),
        toReview),
      tabs);
  }

  load();
  onControl(ctx, () => repaintActions?.());
  // los atajos, en onShow: ctx.keys los cuelga de la capa de teclado activa (ver nota en partida.js)
  const bindKeys = () => ctx.keys({ Escape: () => { ctx.navigate(root.dataset.mode === 'homework' ? '/mis-clases' : '/inicio'); } });
  let offKeys = bindKeys();
  // si se queda un rato en esta pantalla, también se le avisa al llegar la hora
  ctx.interval(() => { checkBreak().catch(() => {}); }, 30_000);
  return { el: root, onShow() { offKeys?.(); offKeys = bindKeys(); } };
}

void bossName;
