// TriviGalaxia — zona de adultos · RESUMEN DE ACTIVIDAD (GET /api/adults/learning + GET /api/adventure).
//
//   const sec = Actividad(ctx, zona);   host.append(sec);   sec.load();
//
// Ficha del jugador + 6 datos clave (con números que cuentan) + columnas de los últimos 14 días (preguntas, partidas
// o minutos respondiendo) + planetas (aciertos por asignatura, punto fuerte y para reforzar) + dificultad + Campaña.
// Todo lo calcula el servidor; aquí solo se suma lo que hace falta para escribirlo (totales de 14 días, minutos).

import { h, fx, countUp, fmtNumber, plural } from '/js/core/dom.js';
import { Panel, StatTile, Segmented, Chip, ProgressBar, EmptyState, Button, LinkButton } from '/js/ui/index.js';
import { avatarEl, planetEl, icon } from '/js/art/index.js';
import { SecHead, failBox, loadingBox, fmtDate, gradeName } from './comun.js';
import { DayColumns, HBars, Ring } from './graficos.js';

const minutesOf = (d) => ((d.answers || 0) * (d.avgMs || 0)) / 60000;
const fmtMin = (m) => (m <= 0 ? '0' : m < 1 ? '<1' : fmtNumber(Math.round(m)));
const toneFor = (acc) => (acc >= 80 ? 'ok' : acc >= 60 ? 'info' : 'warn');

export function Actividad(ctx, z) {
  const body = h('div.adultos-sec__body');
  const el = h('section.adultos-sec', { aria: { labelledby: 'adultos-h-actividad' } },
    SecHead({ icon: 'cerebro', title: 'Resumen de actividad', text: 'Cuánto juega, cómo acierta y qué asignaturas se le dan mejor. Datos de los últimos 14 días y del total.' }),
    body);
  el.querySelector('h2').id = 'adultos-h-actividad';

  el.load = async () => {
    body.replaceChildren(loadingBox(5, { tiles: 6, label: 'Cargando la actividad' }));
    try {
      const [learn, adv] = await Promise.all([
        z.learning({ fresh: true }),
        ctx.api.get('/adventure', { signal: ctx.signal }).catch((e) => { if (e?.name === 'AbortError') throw e; return null; }),
      ]);
      paint(learn, adv);
    } catch (e) {
      if (e?.name === 'AbortError' || ctx.api.is(e, 'unauthorized')) return;
      body.replaceChildren(failBox(ctx, e, el.load));
    }
  };

  function kidCard(learn) {
    const me = ctx.session.me ?? {};
    const t = learn.totals ?? {};
    const rec = learn.records ?? {};
    const streak = rec.loginStreak ?? me.streak?.current ?? 0;
    const best = rec.bestLoginStreak ?? me.streak?.best ?? streak;
    return Panel({ pad: 'md', class: 'adultos-kid' },
      h('div.adultos-kid__avatar', avatarEl(me.equipped?.avatar, { size: 96, frame: me.equipped?.frame, title: `Avatar de ${learn.username ?? me.username}` })),
      h('div.adultos-kid__info',
        h('h3.adultos-kid__name', learn.username ?? me.username ?? ''),
        h('p.adultos-kid__meta', gradeName(learn.grade ?? me.grade), ' · Nivel ', h('b.t-num', String(me.level ?? 1)),
          z.account?.createdAt ? [' · Juega desde el ', fmtDate(z.account.createdAt)] : null),
        h('div.adultos-kid__chips',
          Chip({ icon: 'fuego', label: `Racha: ${plural(streak, 'día seguido', 'días seguidos')}${best > streak ? ` (mejor: ${best})` : ''}` }),
          learn.reviewPending ? Chip({ icon: 'repaso', label: `${fmtNumber(learn.reviewPending)} para repasar` }) : null)),
      t.answers > 0 ? h('div.adultos-kid__ring', Ring({ value: t.accuracy ?? 0, label: 'aciertos', size: '6.6rem', color: `var(--${toneFor(t.accuracy ?? 0)})` })) : null);
  }

  function tiles(learn, adv) {
    const t = learn.totals ?? {};
    const rec = learn.records ?? {};
    const stars = adv?.totals?.stars ?? rec.stars ?? ctx.session.me?.stars ?? 0;
    const defs = [
      { icon: 'jugar', value: t.games ?? null, label: 'Partidas jugadas', tone: 'accent' },
      { icon: 'ayuda', value: t.answers ?? 0, label: 'Preguntas respondidas', tone: 'info' },
      { icon: 'check', value: t.accuracy ?? 0, suffix: ' %', label: 'Aciertos', tone: 'ok' },
      { icon: 'calendario', value: t.daysPlayed ?? 0, label: plural(t.daysPlayed ?? 0, 'Día con juego', 'Días con juego').replace(/^\d+ /, ''), tone: 'xp' },
      { icon: 'fuego', value: t.bestStreak ?? rec.bestStreak ?? 0, label: 'Mejor racha de aciertos', tone: 'bad' },
      { icon: 'estrella', value: stars, label: 'Estrellas de Campaña', tone: 'accent' },
    ].filter((d) => d.value !== null);
    const els = defs.map((d) => {
      const tile = StatTile({ icon: d.icon, value: '0', label: d.label, tone: d.tone });
      tile.dataset.target = String(d.value); tile.dataset.suffix = d.suffix ?? '';
      return tile;
    });
    return h('div.adultos-tiles', els);
  }

  function daysPanel(learn) {
    const days = learn.days ?? [];
    const today = days.at(-1)?.day;
    const metrics = {
      answers: { unit: 'Preguntas', get: (d) => ({ value: d.answers || 0 }) },
      games: { unit: 'Partidas', get: (d) => ({ value: d.games || 0 }) },
      minutes: { unit: 'Minutos respondiendo (aprox.)', get: (d) => { const m = minutesOf(d); return { value: m, label: fmtMin(m) }; } },
    };
    const hasGames = days.some((d) => typeof d.games === 'number');
    let metric = 'answers';
    const data = () => days.map((d) => ({ day: d.day, ...metrics[metric].get(d) }));
    const chart = DayColumns({ days: data(), today, caption: 'Actividad de los últimos 14 días', unit: metrics[metric].unit });
    const sw = Segmented({
      size: 'sm', label: 'Qué enseñar en el gráfico', value: metric,
      options: [{ value: 'answers', label: 'Preguntas' }, hasGames ? { value: 'games', label: 'Partidas' } : null, { value: 'minutes', label: 'Minutos' }].filter(Boolean),
      onChange: (v) => { metric = v; chart.setData(data()); },
    });
    const sum = (k) => days.reduce((a, d) => a + (Number(d[k]) || 0), 0);
    const mins = days.reduce((a, d) => a + minutesOf(d), 0);
    const active = days.filter((d) => d.answers > 0).length;
    const td = days.at(-1) ?? {};
    return Panel({ pad: 'md', class: 'adultos-days', title: 'Últimos 14 días', icon: 'calendario', actions: sw },
      chart,
      h('div.adultos-days__foot',
        h('p', h('b', 'Hoy: '), `${plural(td.answers || 0, 'pregunta', 'preguntas')}`, hasGames ? `, ${plural(td.games || 0, 'partida', 'partidas')}` : '', ` y ≈ ${fmtMin(minutesOf(td))} min respondiendo.`),
        h('p', h('b', 'En 14 días: '), `${plural(active, 'día', 'días')} con juego · ${fmtNumber(sum('answers'))} preguntas`, hasGames ? ` · ${fmtNumber(sum('games'))} partidas` : '', ` · ≈ ${fmtMin(mins)} min respondiendo.`)),
      h('p.adultos-note', icon('info', { size: 18 }), h('span', 'Los minutos suman lo que tarda en contestar cada pregunta. No cuentan el tiempo en menús, tienda o pantallas de premios.')));
  }

  function packsPanel(learn, planets) {
    const list = [...(learn.byPack ?? [])].sort((a, b) => b.answers - a.answers);
    const items = (arr) => arr.map((p) => {
      const meta = planets.get(p.packId);
      const tag = p.packId === learn.bestPack ? Chip({ label: 'Punto fuerte', variant: 'ok', class: 'adultos-tag' })
        : p.packId === learn.weakestPack ? Chip({ label: 'Para reforzar', class: 'adultos-tag adultos-tag--warn' }) : null;
      return {
        art: meta ? planetEl({ id: p.packId, colors: meta.colors, style: meta.style }, { size: 40, animated: false }) : icon('planeta', { size: 34 }),
        name: p.name ?? meta?.name ?? p.packId, tag, value: p.accuracy, tone: toneFor(p.accuracy),
        sub: `${plural(p.answers, 'respuesta', 'respuestas')} · ${meta?.subject ?? ''}`.replace(/ · $/, ''),
      };
    });
    const MAX = 6;
    const host = h('div');
    let all = false;
    const more = list.length > MAX ? LinkButton({ label: `Ver los ${list.length}`, onClick: () => { all = !all; paintList(); more.textContent = all ? 'Ver menos' : `Ver los ${list.length}`; } }) : null;
    const paintList = () => host.replaceChildren(HBars({ items: items(all ? list : list.slice(0, MAX)), caption: 'Aciertos por planeta', head: ['Planeta', 'Aciertos', 'Respuestas'] }));
    paintList();
    const best = list.find((p) => p.packId === learn.bestPack), weak = list.find((p) => p.packId === learn.weakestPack);
    return Panel({ pad: 'md', class: 'adultos-packs', title: 'Asignaturas (planetas)', icon: 'planeta', actions: more },
      list.length ? host : h('p.adultos-muted', 'Aún no hay respuestas por planeta.'),
      (best || weak) ? h('p.adultos-insight', icon('cerebro', { size: 22 }), h('span',
        best ? ['Se le da muy bien ', h('b', best.name), ` (${best.accuracy}\u00a0%)`] : null,
        best && weak ? '. ' : null,
        weak ? ['Puede reforzar ', h('b', weak.name), ` (${weak.accuracy}\u00a0%): el modo Repaso le vuelve a preguntar lo que falló.`] : '.')) : null,
      h('p.adultos-note', icon('info', { size: 18 }), h('span', '«Punto fuerte» y «Para reforzar» solo tienen en cuenta planetas con 10 respuestas o más.')));
  }

  function diffPanel(learn) {
    const rows = (learn.byDifficulty ?? []).map((d) => ({
      // Barras como el icono de dificultad del juego: 3 (Fácil, Media, Difícil) y 4 en Experto.
      art: h('span.adultos-diff', { class: `is-d${d.difficulty}` }, Array.from({ length: Math.max(3, d.difficulty) }, () => h('span'))),
      name: d.name, value: d.accuracy, tone: d.answers ? toneFor(d.accuracy) : null,
      text: d.answers ? `${d.accuracy}\u00a0%` : '—', sub: d.answers ? plural(d.answers, 'respuesta', 'respuestas') : 'Sin jugar',
    }));
    const modes = (learn.byMode ?? []).filter((m) => m.games > 0).sort((a, b) => b.games - a.games);
    return Panel({ pad: 'md', class: 'adultos-diffs', title: 'Dificultad y modos', icon: 'rayo' },
      HBars({ items: rows, caption: 'Aciertos por dificultad', head: ['Dificultad', 'Aciertos', 'Respuestas'] }),
      modes.length ? h('div.adultos-modes',
        h('h4.adultos-mini-title', 'Modos que más juega'),
        h('ul.adultos-modes__list', modes.slice(0, 5).map((m) => h('li',
          h('span', m.name), h('b.t-num', plural(m.games, 'partida', 'partidas')),
          ['quick', 'private', 'class'].includes(m.mode) && m.wins ? h('span.adultos-muted', ` · ${plural(m.wins, 'victoria', 'victorias')}`) : null)))) : null);
  }

  function campaignPanel(adv) {
    if (!adv?.totals) return null;
    const t = adv.totals;
    const owned = (adv.planets ?? []).filter((p) => p.owned);
    const maxOwned = owned.reduce((a, p) => a + (p.maxStars ?? 30), 0) || 1;
    const top = [...owned].sort((a, b) => b.stars - a.stars || b.levelsCleared - a.levelsCleared).slice(0, 4);
    return Panel({ pad: 'md', class: 'adultos-camp', title: 'Campaña', icon: 'aventura' },
      h('div.adultos-camp__sum',
        h('div.adultos-camp__big', icon('estrella', { size: 38 }), h('span', h('b.t-num', fmtNumber(t.stars)), ` de ${fmtNumber(maxOwned)} estrellas posibles en ${owned.some((p) => p.byTeacher) ? 'los' : 'sus'} ${owned.length} planetas`)),
        ProgressBar({ value: t.stars / maxOwned, color: 'coin', size: 'md', ariaLabel: 'Estrellas de Campaña conseguidas' }),
        h('p.adultos-camp__facts',
          h('span', h('b.t-num', fmtNumber(t.levelsCleared)), ' niveles superados'), h('span', h('b.t-num', fmtNumber(t.bossesBeaten)), ' jefes vencidos'),
          h('span', h('b.t-num', fmtNumber(t.planetsCompleted)), ' planetas completados'))),
      top.length ? h('ul.adultos-camp__list', top.map((p) => h('li',
        planetEl({ id: p.packId, colors: p.colors, style: p.style }, { size: 44, animated: false }),
        h('span.adultos-camp__name', h('b', p.name), h('span', p.completed ? 'Completado' : `Nivel ${p.nextLevel ?? p.levelsCleared + 1} de ${p.levelCount}`)),
        h('span.adultos-camp__stars.t-num', icon('estrella', { size: 18 }), ` ${p.stars}/${p.maxStars}`)))) : null);
  }

  function paint(learn, adv) {
    const planets = new Map((adv?.planets ?? []).map((p) => [p.packId, p]));
    const t = learn.totals ?? {};
    const kid = kidCard(learn);
    if (!(t.answers > 0)) {
      const empty = Panel({ pad: 'lg', class: 'adultos-empty' }, EmptyState({
        guide: 'lumi', kind: 'resultados', size: 190, title: 'Todavía no hay actividad',
        text: 'Cuando juegue su primera partida, aquí verás cuánto juega, cómo acierta y qué asignaturas se le dan mejor.',
        action: Button({ label: 'Actualizar', icon: 'recargar', variant: 'secondary', onClick: el.load }),
      }));
      body.replaceChildren(h('div.adultos-stack', kid, empty, campaignPanel(adv)));
      fx.stagger([kid, empty], { step: 70 });
      return;
    }
    const tl = tiles(learn, adv);
    const [days, packsP, diffP, campP] = [daysPanel(learn), packsPanel(learn, planets), diffPanel(learn), campaignPanel(adv)];
    const blocks = [days, packsP, diffP, campP].filter(Boolean);
    body.replaceChildren(h('div.adultos-stack', kid, tl, days, h('div.adultos-grid', packsP, h('div.adultos-stack', diffP, campP))));
    fx.stagger([kid, ...tl.children, ...blocks], { step: 55 });
    for (const tile of tl.children) {
      const v = tile.querySelector('.stat__value');
      const suffix = tile.dataset.suffix;
      countUp(v, 0, Number(tile.dataset.target) || 0, 900, { format: (n) => `${fmtNumber(Math.round(n))}${suffix}` });
    }
  }

  return el;
}
