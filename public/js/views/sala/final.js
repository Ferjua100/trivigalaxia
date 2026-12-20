// TriviGalaxia — SALA online · FINAL de la partida desde el lado del jugador.
//
//   FinalScreen(env) → { el, update(snap | null), onEmote(msg), onShow(), destroy() }
//   env: { ctx, rc, code, guest, memo, saveMemo(), go(ruta) (sale de la sala y navega) }
//
// Podio y clasificación (results.ranking), tu puesto y tus números, trofeos y liga (batalla rápida), premios con
// showRewards (una sola vez; lo dice el servidor en you.outcome), repaso de preguntas y los botones de cada modo.

import { h, mount, fx, countUp, fmtNumber, fmtOrdinal, fmtSigned, reducedMotion } from '/js/core/dom.js';
import {
  Button, Panel, Leaderboard, StatTile, ProgressBar, LeagueBadge, RewardChips, rewardsEmpty, showRewards, alertDialog, toast, glyph,
} from '/js/ui/index.js';
import { createMascot, planetEl, trophyEl, icon } from '/js/art/index.js';
import { EmoteTray, floatEmote, seatAvatar, answerBadge } from './comun.js';

const optionText = (item, a) => (a == null ? null : typeof a === 'boolean' ? (a ? 'Verdadero' : 'Falso') : item.options?.[a] ?? null);

export function FinalScreen(env) {
  const { ctx, rc, memo } = env;
  const sfx = ctx.sfx;
  let snap = rc.snapshot;
  let destroyed = false;
  let closed = false;                // la sala ya no existe (se ven los resultados guardados)
  const { room, you } = snap;
  const res = room.results ?? { ranking: [], questionsPlayed: 0, questionsTotal: 0 };
  const out = you.outcome ?? null;
  const mine = res.ranking.find((r) => r.playerId === you.id) ?? null;
  const place = out?.place ?? mine?.place ?? null;
  const n = res.ranking.length;
  const mode = room.mode;
  const won = !!out?.won || (mode !== 'class' && place === 1 && !res.teams);
  const podium = place != null && place <= 3 && n >= 3;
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

  const lumi = createMascot({ size: 128, mood: won || podium ? 'celebrate' : 'happy' });
  const head = h('header.sala-final__head', h('div.sala-final__lumi', lumi.el), h('div.sala-final__titles', h('h1.sala-final__title', { tabindex: '-1', dataset: { autofocus: '' } }, title), h('p.sala-final__sub', sub)));

  /* ---------- clasificación ---------- */
  const byId = new Map(room.players.map((p) => [p.id, p]));
  const entries = res.ranking.map((r) => {
    const p = byId.get(r.playerId);
    const bits = [`${r.correctCount} de ${res.questionsPlayed} aciertos`];
    if (r.left) bits.push('se fue');
    if (mode === 'quick' && r.trophiesDelta != null) bits.push(`${fmtSigned(r.trophiesDelta)} trofeos`);
    return { id: r.playerId, rank: r.place, name: r.name, score: r.score, avatar: p ? seatAvatar(p, 44) : seatAvatar({ equipped: { avatar: 'lumi' } }, 44), sub: bits.join(' · '), isMe: r.playerId === you.id };
  });
  const many = entries.length > 12;
  const shown = many ? entries.filter((e) => e.rank <= 10) : entries;
  const board = Leaderboard({ entries: shown, podium: true, me: many ? entries.find((e) => e.isMe) : undefined, scoreIcon: 'star', label: 'Clasificación final' });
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
            h('span.sala-review__more', { aria: { hidden: 'true' } }, glyph('down'))),
          h('div.sala-review__body',
            h('p.sala-review__right', h('b', 'Respuesta correcta: '), it.t === 'truefalse' ? null : answerBadge(it.correctAnswer), ' ', optionText(it, it.correctAnswer) ?? ''),
            yours != null && it.correct === false ? h('p.sala-review__yours.sala-review__right', h('b', 'Tú dijiste: '), it.t === 'truefalse' ? null : answerBadge(it.answer), ' ', yours) : null,
            it.answer == null && it.correct !== null ? h('p.sala-review__yours', 'No te dio tiempo a contestar.') : null,
            it.explanation ? h('p.sala-review__why', it.explanation) : null)));
      })))
    : null;

  /* ---------- pie ---------- */
  const tray = room.config.emotes ? EmoteTray({ variant: 'bar', onEmote: (i) => rc.emote(i), onPhrase: (i) => rc.phrase(i) }) : h('span');
  const status = h('p.sala-foot__status', { role: 'status' });
  const actions = h('div.sala-final__actions');
  const foot = h('footer.sala-foot.sala-foot--final', tray, h('div.sala-foot__go', status, actions));
  let again = null;

  function paintActions(s) {
    const y = s?.you ?? you;
    const r = s?.room ?? room;
    const exit = (label = 'Salir') => Button({ label, icon: 'salir', variant: 'secondary', size: 'lg', dataset: { act: 'salir' }, onClick: () => env.go(env.guest ? '/unirse' : '/online') });
    status.textContent = '';
    if (mode === 'quick') {
      mount(actions, exit(), Button({ label: 'Otra batalla', icon: 'jugar', size: 'lg', shine: true, sound: 'clickBig', dataset: { act: 'otra' }, onClick: () => env.go('/online/cola') }));
    } else if (mode === 'private') {
      if (closed) { mount(actions, exit('Volver')); status.textContent = 'La sala se ha cerrado.'; return; }
      if (y.isHost) {
        again = Button({ label: 'Revancha', icon: 'recargar', size: 'lg', shine: true, sound: 'clickBig', dataset: { act: 'revancha' },
          onClick: async () => { try { await rc.playAgain(); } catch (e) { toast.error(e.message, { id: 'sala-error' }); } } });
        mount(actions, exit(), again);
        status.textContent = 'Tú decides: ¿otra partida con los mismos?';
      } else {
        const host = r.players.find((p) => p.isHost)?.name ?? 'el anfitrión';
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

  const grid = h('div.sala-final__grid', rankPanel, side);
  const el = h('section.view--full.sala.sala-final', { dataset: { place: place ?? '' } }, head, grid, review, foot);

  /* ---------- celebración y premios (una vez) ---------- */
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
      await new Promise((r) => setTimeout(r, 2600));
      if (destroyed) return;
      const w = out.wallet ?? {};
      const rw = out.rewards;
      const lu = (rw.levelUps ?? []).reduce((a, x) => ({ coins: a.coins + (x.rewards?.coins ?? 0), gems: a.gems + (x.rewards?.gems ?? 0) }), { coins: 0, gems: 0 });
      const before = { coins: Math.max(0, (w.coins ?? 0) - (rw.coins ?? 0) - lu.coins), gems: Math.max(0, (w.gems ?? 0) - (rw.gems ?? 0) - lu.gems), xp: Math.max(0, (w.xp ?? 0) - (rw.xp ?? 0)) };
      await showRewards(rw, { before, packName: (id) => packs.get(id)?.name, render: { pack: (id) => (packs.get(id) ? planetEl(packs.get(id), { size: 150, animated: true }) : null) } });
      if (destroyed) return;
    }
    if (firstTime && tr?.leagueChanged) {
      const up = (tr.league.min ?? 0) > (tr.previousLeague?.min ?? 0);
      if (up) {
        sfx.play('unlock'); if (!reducedMotion()) ctx.particles.fireworks({ bursts: 4 });
        await alertDialog({ title: `¡Subes a la Liga ${tr.league.name}!`, message: 'Tus trofeos te han llevado a una liga mejor. ¡Enhorabuena!', hero: trophyEl(tr.league.id, { size: 150, animated: true }), okLabel: '¡Genial!' });
      } else toast.info(`Ahora estás en la Liga ${tr.league.name}. ¡Con un par de victorias vuelves a subir!`, { id: 'sala-liga', icon: 'trofeo', duration: 6000 });
    }
    ctx.session.refresh?.();
  }

  return {
    el,
    update(s) {
      if (destroyed) return;
      if (!s) { closed = true; paintActions(null); return; }
      snap = s;
      paintActions(s);
    },
    onShow() {
      fx.stagger([head, rankPanel, ...side.children, review, foot].filter(Boolean), { step: 70 });
      celebrate();
    },
    onEmote(msg) {
      const p = rc.room?.players.find((x) => x.id === msg.playerId);
      const row = msg.playerId === you.id ? el.querySelector('.lboard__row.is-me .lboard__avatar, .podium__col.is-me .podium__avatar') : null;
      if (msg.playerId !== you.id) sfx.play('emote');
      floatEmote(row, msg, p?.name);
    },
    destroy() { destroyed = true; lumi.destroy(); tray.close?.(); },
  };
}
