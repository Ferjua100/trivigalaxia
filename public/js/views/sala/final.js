// TriviGalaxia — SALA online · FINAL de la partida desde el lado del jugador.
//
//   FinalScreen(env) → { el, update(snap | null), onEmote(msg), onShow(), destroy() }
//   env: { ctx, rc, code, guest, memo, saveMemo(), go(ruta) (sale de la sala y navega) }
//
// Podio y clasificación (results.ranking), tu puesto y tus números, trofeos y liga (batalla rápida), premios con
// showRewards (una sola vez; lo dice el servidor en you.outcome), repaso de preguntas y los botones de cada modo.

import { control, onControl } from '/js/core/control.js';
import { h, mount, fx, countUp, fmtNumber, fmtOrdinal, fmtSigned, reducedMotion } from '/js/core/dom.js';
import {
  Button, Panel, Leaderboard, Podium, StatTile, ProgressBar, LeagueBadge, RewardChips, rewardsEmpty, alertDialog, toast, glyph, closeAllModals, PictureThumb, FormatAnswer, MapThumb, HandsThumb, isNewFormat,
} from '/js/ui/index.js';
import { SoundLine } from '/js/ui/listen.js';   // de su archivo y no de ui/index.js: ver docs/CLIENT.md §4.10 quater
import { ReportButton } from '/js/ui/question-report.js';      // de su archivo y no de ui/index.js (docs/CLIENT.md §4.10 quater)
import { createGuide, planetEl, trophyEl, icon } from '/js/art/index.js';
import { roomTray, seatAvatar, answerBadge, openRewards } from './comun.js';
import { GuideBeside, GuideSays } from '/js/ui/guides.js';
import { emoteNews } from '/js/online/emote-news.js';
import { guideNews } from '/js/online/guide-news.js';
import { breakDue, showBreak } from '/js/views/inicio/descanso.js';

const optionText = (item, a) => (a == null ? null : typeof a === 'boolean' ? (a ? 'Verdadero' : 'Falso') : item.options?.[a] ?? null);

const pic = (item, a) => (item.optionImages?.[a] ? PictureThumb(item.optionImages[a], { size: 'sm', decorative: true }) : null);

export function FinalScreen(env) {
  const { ctx, rc, memo } = env;
  const sfx = ctx.sfx;
  let snap = rc.snapshot;
  let destroyed = false;
  const news = new AbortController();      // la llegada de un guía nuevo: se quita si la sala pasa a otra partida
  let closed = false;                // la sala ya no existe (se ven los resultados guardados)
  const { room, you } = snap;
  const res = room.results ?? { ranking: [], questionsPlayed: 0, questionsTotal: 0 };
  const out = you.outcome ?? null;
  const mine = res.ranking.find((r) => r.playerId === you.id) ?? null;
  const place = out?.place ?? mine?.place ?? null;
  const n = res.ranking.length;
  const mode = room.mode;
  const won = !!out?.won || (mode !== 'class' && place === 1 && !res.teams);
  // el podio es el que dice el servidor (results.podium): quien abandonó no sube ni se celebra
  const podiumIds = Array.isArray(res.podium) ? res.podium : res.ranking.filter((r) => !r.left).slice(0, 3).map((r) => r.playerId);
  const podium = n >= 3 && podiumIds.includes(you.id);
  const packs = new Map((room.config.packs ?? []).map((p) => [p.id, p]));

  /* ---------- cabecera ---------- */
  let title, sub;
  if (mode === 'class') title = place === 1 ? '¡Primer puesto!' : podium ? '¡Estás en el podio!' : '¡Buen trabajo!';
  else title = won ? '¡Has ganado!' : podium && place > 1 ? '¡Al podio!' : '¡Buena partida!';
  if (place != null) sub = n > 1 ? `Has quedado ${fmtOrdinal(place)} de ${n}.` : '¡Partida terminada!';
  else sub = 'La partida ha terminado.';
  if (res.ended === 'opponents_left') sub = `${sub} Tus rivales se fueron antes de acabar.`;
  if (res.ended === 'ended_by_host') sub = `${sub} Tu profe ha terminado la partida.`;
  if (res.ended === 'host_left') sub = `${sub} La clase ha terminado.`;
  const winTeam = res.teams?.find((t) => t.id === res.winnerTeam);
  if (winTeam) sub = `${out?.won ? '¡Ha ganado tu equipo!' : `Ha ganado el ${winTeam.name}.`} ${sub}`;
  ctx.setTitle(title.replace(/[¡!]/g, ''));

  const lumi = createGuide({ size: '100%', mood: won || podium ? 'celebrate' : 'happy' });
  const head = h('header.sala-final__head', h('div.sala-final__lumi', lumi.el), h('div.sala-final__titles', h('h1.sala-final__title', { tabindex: '-1', dataset: { autofocus: '' } }, title), h('p.sala-final__sub', sub), GuideSays(won || podium ? 'win' : 'end')));

  /* ---------- clasificación ---------- */
  const byId = new Map(room.players.map((p) => [p.id, p]));
  const entries = res.ranking.map((r) => {
    const p = byId.get(r.playerId);
    const bits = [`${r.correctCount} de ${res.questionsPlayed} aciertos`];
    if (r.left) bits.unshift('Se fue antes de acabar');
    if (mode === 'quick' && r.trophiesDelta != null) bits.push(`${fmtSigned(r.trophiesDelta)} trofeos`);
    return { id: r.playerId, rank: r.place, name: r.name, score: r.score, avatar: p ? seatAvatar(p, 44) : seatAvatar({ equipped: { avatar: 'lumi' } }, 44), sub: bits.join(' · '), isMe: r.playerId === you.id, level: p?.level ?? r.level };       // level → insignia de rango (invitados: sin ella)
  });
  const many = entries.length > 12;
  const podEntries = n >= 3 ? podiumIds.map((id) => entries.find((e) => e.id === id)).filter(Boolean) : [];
  const usePodium = podEntries.length >= 2;
  const listed = usePodium ? entries.filter((e) => !podEntries.includes(e)) : entries;
  const shown = many ? listed.filter((e) => e.rank <= 10) : listed;
  const board = h('div.sala-final__board',
    usePodium ? Podium({ entries: podEntries, class: podEntries.length === 2 ? 'sala-podium--two' : null }) : null,
    shown.length || !usePodium ? Leaderboard({ entries: shown, podium: false, me: many && !podEntries.some((e) => e.isMe) ? entries.find((e) => e.isMe) : undefined, scoreIcon: 'star', label: 'Clasificación final' }) : null);
  // quien se fue no lleva medalla en la lista: su fila va atenuada y con «Se fue antes de acabar»
  // el guía de quien queda en primer lugar lo celebra con esa persona (docs/GUIAS.md §2.2)
  for (const col of board.querySelectorAll(".podium__col[data-rank='1']")) {
    const first = podEntries.filter((e) => e.rank === 1), suyo = first.length === 1 ? GuideBeside(byId.get(first[0].id)?.equipped?.guide, { mood: 'celebrate', class: 'sala-podium__guia' }) : null;
    if (suyo) col.querySelector('.podium__avatar').append(suyo);
  }
  const leftIds = new Set(res.ranking.filter((r) => r.left).map((r) => r.playerId));
  const sortedShown = [...shown].sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9));
  board.querySelectorAll('.lboard > .lboard__row').forEach((row, i) => {
    if (!leftIds.has(sortedShown[i]?.id)) return;
    row.classList.add('is-left');
    row.querySelector('.lboard__rank')?.classList.remove('lboard__rank--medal');
  });
  const teamsEl = res.teams?.length
    ? h('ul.sala-teams.sala-teams--final', [...res.teams].sort((a, b) => a.place - b.place).map((t) => h('li.sala-team', { class: { 'is-mine': t.id === you.team }, style: { '--c': t.color } },
      h('span.sala-team__place', String(t.place)), h('span.sala-team__name', t.name, t.id === you.team ? h('span.chip', 'Tu equipo') : null), h('span.sala-team__score.t-num', fmtNumber(t.score)))))
    : null;
  const rankPanel = Panel({ pad: 'sm', class: 'sala-final__rank', title: 'Clasificación final', icon: 'ranking' }, teamsEl, board);

  /* ---------- tus números ---------- */
  const side = h('div.sala-final__side');
  if (mine) {
    side.append(Panel({ pad: 'sm', title: 'Tu partida', icon: 'estrella', class: 'sala-final__stats' },
      h('div.sala-final__tiles',
        StatTile({ icon: 'estrella', value: mine.score, label: 'Puntos', tone: 'accent' }),
        StatTile({ icon: 'check', value: `${mine.correctCount}/${res.questionsPlayed}`, label: 'Aciertos', tone: 'ok' }),
        StatTile({ icon: 'fuego', value: mine.maxStreak ?? 0, label: 'Mejor racha', tone: 'xp' }),
        StatTile({ icon: 'cronometro', value: mine.avgMs != null ? `${(mine.avgMs / 1000).toFixed(1).replace('.', ',')} s` : '–', label: 'Tiempo medio', tone: 'info' }))));
  }

  /* ---------- trofeos y liga (batalla rápida) ---------- */
  const tr = out?.trophies ?? null;
  let trophyNum = null;
  if (tr) {
    trophyNum = h('b.sala-trophies__num.t-num', fmtNumber(tr.total - tr.delta));
    const delta = h('span', { class: ['sala-trophies__delta', tr.delta > 0 ? 'is-up' : tr.delta < 0 ? 'is-down' : 'is-same'] }, tr.delta === 0 ? '±0' : fmtSigned(tr.delta));
    side.append(Panel({ pad: 'sm', title: 'Trofeos', icon: 'trofeo', class: 'sala-trophies' },
      h('div.sala-trophies__row',
        LeagueBadge({ league: tr.league.id, size: '4.4rem', animated: true }),
        h('div.sala-trophies__text',
          h('span.sala-trophies__league', `Liga ${tr.league.name}`),
          h('span.sala-trophies__total', icon('trofeo', { size: 24 }), trophyNum, delta))),
      tr.nextLeague
        ? h('div.sala-trophies__next', ProgressBar({ value: tr.progress ?? 0, color: 'coin', size: 'sm', ariaLabel: 'Progreso hasta la siguiente liga' }), h('span', `Te faltan ${fmtNumber(tr.nextLeague.missing)} para la Liga ${tr.nextLeague.name}`))
        : h('p.sala-trophies__next', '¡Estás en la liga más alta!'),
      tr.delta < 0 ? h('p.sala-trophies__note', 'Esta vez bajan un poco. ¡En la próxima los recuperas!') : null));
  }

  /* ---------- premios ---------- */
  if (out?.rewards && !rewardsEmpty(out.rewards)) {
    side.append(Panel({ pad: 'sm', title: 'Has ganado', icon: 'regalo', class: 'sala-final__rewards' }, RewardChips(out.rewards, { size: 'md' }),
      out.rewards.coinsCapped ? h('p.sala-final__note', 'Hoy ya has llegado al tope de monedas por partidas. ¡Mañana más!') : null));
  } else if (env.guest) {
    side.append(Panel({ pad: 'sm', title: '¿Quieres tu propio jugador?', icon: 'perfil', class: 'sala-final__guest' },
      h('p', 'Con tu jugador ganas monedas, subes de nivel y guardas tus premios.'),
      Button({ label: 'Crear mi jugador', icon: 'anadir', size: 'sm', variant: 'secondary', onClick: () => env.go('/registro') })));
  }

  /* ---------- lo que falta para el siguiente premio del Camino de niveles (docs/NIVELES.md) ---------- */
  // Solo jugadores con cuenta. La pieza se carga aparte: en una pestaña de la versión anterior no está y no pasa nada.
  const leveled = out?.wallet?.level ? out.wallet : ctx.session.me;
  if (!env.guest && leveled?.level) {
    import('/js/views/niveles/comun.js').then((camino) => {
      const line = destroyed ? null : camino.NextPrizeLine(leveled, { back: '/inicio' });
      if (!line) return;
      line.addEventListener('click', (ev) => { ev.preventDefault(); env.go('/niveles'); });
      side.append(line);
    }, () => {});
  }

  /* ---------- repaso ---------- */
  const items = Object.keys(memo.items).map(Number).sort((a, b) => a - b).map((i) => ({ i, ...memo.items[i] }));
  const review = items.length
    ? Panel({ pad: 'sm', title: 'Repaso de preguntas', icon: 'cerebro', class: 'sala-review' },
      h('ol.sala-review__list', items.map((it) => {
        const p = packs.get(it.packId);
        const state = it.correct === true ? 'ok' : it.correct === false && it.answer != null ? 'bad' : 'none';
        const yours = optionText(it, it.answer);
        return h('li', h('details.sala-review__item', { class: `is-${state}` },
          h('summary',
            h('span.sala-review__n', { aria: { label: `Pregunta ${it.i + 1}: ${state === 'ok' ? 'acertada' : state === 'bad' ? 'no acertada' : 'sin contestar'}` } }, state === 'ok' ? glyph('check') : String(it.i + 1)),
            p ? h('span.sala-review__planet', planetEl(p, { size: 30, animated: false })) : null,
            h('span.sala-review__q', it.q),
            it.image ? PictureThumb(it.image, { size: 'xs', decorative: true }) : it.map ? MapThumb(it, { size: 'xs' }) : it.t === 'clock' && it.solution ? HandsThumb(it, { answer: it.solution.right[0], class: 'handsthumb--xs' }) : null,
            h('span.sala-review__more', { aria: { hidden: 'true' } }, glyph('down'))),
          h('div.sala-review__body',
            it.image ? PictureThumb(it.image, { size: 'lg', zoom: true }) : null,
            SoundLine(it),
            isNewFormat(it.t) ? FormatAnswer(it, { correct: it.correctAnswer, chosen: it.correct === null ? undefined : it.answer, ok: it.correct }) : null,
            isNewFormat(it.t) ? null : h('p.sala-review__right', h('b', 'Respuesta correcta: '), it.t === 'truefalse' ? null : answerBadge(it.correctAnswer), ' ', pic(it, it.correctAnswer), optionText(it, it.correctAnswer) ?? ''),
            yours != null && it.correct === false && !isNewFormat(it.t) ? h('p.sala-review__yours.sala-review__right', h('b', 'Tú dijiste: '), it.t === 'truefalse' ? null : answerBadge(it.answer), ' ', pic(it, it.answer), yours) : null,
            it.answer == null && it.correct !== null ? h('p.sala-review__yours', 'No te dio tiempo a contestar.') : null,
            h('div.report-row', it.explanation ? h('p.sala-review__why', it.explanation) : null, env.guest ? null : ReportButton({ ctx, questionId: it.id, packId: it.packId, rev: it.reportRev, compact: true })))));
      })))
    : null;

  /* ---------- pie ---------- */
  const faces = new Map(entries.map((e) => [e.id, e.avatar.parentElement])), emotes = roomTray(rc, { anchor: (id) => faces.get(id), quiet: () => mode === 'class', avoid: '.podium__name, .lboard__name, .sala-final__title' }), tray = room.config.emotes ? emotes.el : h('span');
  for (const [id, face] of faces) if (id !== you.id) face?.closest('.lboard__row, .podium__col').append(emotes.tap(id));
  const status = h('p.sala-foot__status', { role: 'status' });
  const actions = h('div.sala-final__actions');
  const foot = h('footer.sala-foot.sala-foot--final', tray, h('div.sala-foot__go', status, actions));
  let again = null;

  /* ---------- aviso de descanso (SPEC §6 y §10) ---------- */
  // En la pausa natural (tras el podio y los premios) y antes de «Otra batalla» o «Revancha». Solo jugadores con cuenta
  // (el contador lo pone en marcha app.js). Si la sala pasa a otra partida con el aviso abierto, destroy() lo cierra.
  let breakOpen = false;
  async function maybeBreak() {
    const me = ctx.session.me;
    if (env.guest || !me || destroyed || !breakDue(me)) return false;
    breakOpen = true;
    try { return await showBreak(ctx); } finally { breakOpen = false; }
  }
  /** Antes de seguir jugando: si toca descanso se enseña el aviso y no se sigue (el siguiente toque ya sí sigue). */
  const unlessBreak = (fn) => async (...a) => { if (await maybeBreak()) return undefined; return fn(...a); };

  function paintActions(s) {
    const y = s?.you ?? you;
    const r = s?.room ?? room;
    const exit = (label = 'Salir') => Button({ label, icon: 'salir', variant: 'secondary', size: 'lg', dataset: { act: 'salir' }, onClick: () => env.go(env.guest ? '/unirse' : '/online') });
    status.textContent = '';
    if (mode === 'quick') {
      mount(actions, exit(), !control.modeOn('quick') ? null : Button({ label: 'Otra batalla', icon: 'jugar', size: 'lg', shine: true, sound: 'clickBig', dataset: { act: 'otra' }, onClick: unlessBreak(() => env.go('/online/cola')) }));
    } else if (mode === 'private') {
      if (closed) { mount(actions, exit('Volver')); status.textContent = 'La sala se ha cerrado.'; return; }
      if (!control.modeOn('private')) { mount(actions, exit()); status.textContent = 'Las salas privadas están descansando: hoy no hay revancha.'; return; }
      if (y.isHost) {
        again = Button({ label: 'Revancha', icon: 'recargar', size: 'lg', shine: true, sound: 'clickBig', dataset: { act: 'revancha' },
          onClick: unlessBreak(async () => { try { await rc.playAgain(); } catch (e) { toast.error(e.message, { id: 'sala-error' }); } }) });
        mount(actions, exit(), again);
        status.textContent = 'Tú decides: ¿otra partida con los mismos?';
      } else {
        const host = r.players.find((p) => p.isHost)?.name ?? 'quien manda';
        mount(actions, exit());
        status.textContent = `Si ${host} pide la revancha, volvéis todos a la sala.`;
      }
    } else {
      mount(actions, exit());
      status.textContent = closed ? 'La clase ha terminado.' : 'Si tu profe empieza otra partida, sigues dentro.';
    }
    tray.hidden = closed || !r.config.emotes;
  }
  paintActions(snap);
  onControl(ctx, () => { if (!destroyed) paintActions(snap); });

  const grid = h('div.sala-final__grid', rankPanel, side);
  const el = h('section.view--full.sala.sala-final', { dataset: { place: place ?? '' } }, head, grid, review, foot);

  /* ---------- celebración y premios (una vez) ---------- */
  // La secuencia de premios no puede tapar la partida siguiente (revancha, «Otra ronda» del profe): si la pantalla
  // final se va antes de terminarla (o de empezarla), se cierra y los premios se recuerdan con un aviso breve.
  let rewardsUi = null;
  let rewardsPending = false;
  function rewardsLeftover() {
    if (!rewardsPending || !out?.rewards) return;
    rewardsPending = false;
    rewardsUi?.close(); rewardsUi = null;
    const rw = out.rewards;
    const extra = [
      rw.levelUps?.length ? `¡Has subido al nivel ${rw.levelUps[rw.levelUps.length - 1].level}!` : null,
      rw.achievements?.length ? (rw.achievements.length === 1 ? `Logro: ${rw.achievements[0].name}.` : `${rw.achievements.length} logros nuevos.`) : null,
    ].filter(Boolean).join(' ');
    env.closePrizeToast = toast(h('span.sala-prize-toast', h('b', 'Premios de la partida anterior'), h('span', ' ya guardados en tu cuenta.'), RewardChips(rw, { size: 'sm' }), extra ? h('span', extra) : null),
      { type: 'success', icon: 'regalo', id: 'sala-premios', duration: 7000, sound: false });
  }
  async function celebrate() {
    const firstTime = memo.rewarded !== true;
    if (firstTime) {
      memo.rewarded = true; env.saveMemo();
      if (won || podium) {
        sfx.play('win'); ctx.music.play('victoria', { then: 'menu' });
        if (!reducedMotion()) { ctx.particles.confetti({ count: won ? 140 : 80 }); if (won) setTimeout(() => !destroyed && ctx.particles.fireworks({ bursts: 3 }), 500); }
      } else {
        if (mode !== 'class') sfx.play('lose');
        ctx.music.play('menu');
      }
    } else ctx.music.play('menu');
    if (trophyNum && tr) {
      if (firstTime && tr.delta !== 0) setTimeout(() => !destroyed && countUp(trophyNum, tr.total - tr.delta, tr.total, 900), 700);
      else trophyNum.textContent = fmtNumber(tr.total);
    }
    if (!out) return;
    if (firstTime && !rewardsEmpty(out.rewards)) {
      rewardsPending = true;
      // un respiro para ver el podio; si la sala pasa antes a otra partida, destroy() avisa de los premios en breve
      await new Promise((r) => setTimeout(r, 2600));
      if (destroyed) return;
      const w = out.wallet ?? {};
      const rw = out.rewards;
      const lu = (rw.levelUps ?? []).reduce((a, x) => ({ coins: a.coins + (x.rewards?.coins ?? 0), gems: a.gems + (x.rewards?.gems ?? 0) }), { coins: 0, gems: 0 });
      const before = { coins: Math.max(0, (w.coins ?? 0) - (rw.coins ?? 0) - lu.coins), gems: Math.max(0, (w.gems ?? 0) - (rw.gems ?? 0) - lu.gems), xp: Math.max(0, (w.xp ?? 0) - (rw.xp ?? 0)) };
      rewardsUi = openRewards(rw, { before, packName: (id) => packs.get(id)?.name, render: { pack: (id) => (packs.get(id) ? planetEl(packs.get(id), { size: 150, animated: true }) : null) } });
      await rewardsUi.done;
      rewardsUi = null;
      if (destroyed) return;
      rewardsPending = false;
    }
    if (firstTime && !env.guest) { await guideNews(out?.rewards, { signal: news.signal }); await emoteNews(out?.rewards, { signal: news.signal }); if (destroyed) return; }
    if (firstTime && tr?.leagueChanged) {
      const up = (tr.league.min ?? 0) > (tr.previousLeague?.min ?? 0);
      if (up) {
        sfx.play('unlock'); if (!reducedMotion()) ctx.particles.fireworks({ bursts: 4 });
        await alertDialog({ title: `¡Subes a la Liga ${tr.league.name}!`, message: 'Tus trofeos te han llevado a una liga mejor. ¡Enhorabuena!', hero: trophyEl(tr.league.id, { size: 150, animated: true }), okLabel: '¡Genial!' });
      } else toast.info(`Ahora estás en la Liga ${tr.league.name}. ¡Con un par de victorias vuelves a subir!`, { id: 'sala-liga', icon: 'trofeo', duration: 6000 });
    }
    ctx.session.refresh?.();
    if (!destroyed) await maybeBreak();
  }

  fx.stagger([head, rankPanel, ...side.children, review, foot], { step: 70 });
  return {
    el,
    update(s) {
      if (destroyed) return;
      if (!s) { closed = true; paintActions(null); return; }
      snap = s;
      paintActions(s);
    },
    onShow() {
      celebrate();
    },
    onEmote: (msg) => emotes.show(msg),
    destroy() { destroyed = true; news.abort(); rewardsLeftover(); if (breakOpen) closeAllModals(); lumi.destroy(); emotes.destroy(); },
  };
}
