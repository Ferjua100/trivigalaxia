// TriviGalaxia — ESTADÍSTICAS · #/estadisticas (solo las tuyas: GET /api/stats, docs/API.md §12.3)
//
//   .estad
//     ScreenHeader
//     Stage (.estad-hero)      Lumi + bocadillo + «punto fuerte» / «para repasar»  |  6 StatTile (resumen)
//     .estad-charts            Panel «Por planeta» (barras) · Panel «Por dificultad» (anillos) · Panel «Últimos 14 días» (columnas)
//     Panel «Récords por modo» rejilla de tarjetas
//     Panel «Crucigramas»      sus números, si hay crucigramas (perfil/crucigramas.js)
//
// Gráficos hechos con SVG/CSS del sistema (sin bibliotecas), con el valor escrito y texto alternativo. Los mensajes
// de Lumi solo ANIMAN: aquí no se calcula ningún premio ni ninguna puntuación (todo viene del servidor).

import { h, s, useCss, fx, fmtNumber, plural, animate, reducedMotion } from '/js/core/dom.js';
import {
  ScreenHeader, Stage, Panel, Button, LinkButton, StatTile, ProgressBar, SpeechBubble, EmptyState, Skeleton, SkeletonRows,
  DifficultyChip, Chip, tooltip,
} from '/js/ui/index.js';
import { createGuide, planetEl, icon } from '/js/art/index.js';
import { control } from '/js/core/control.js';
import { playPath } from '/js/core/games.js';
import { crosswordTiles } from '/js/views/perfil/crucigramas.js';
import { loadPacks, failState, dayParts, fmtSeconds, modeIconEl } from '/js/views/perfil/social.js';
import { TRIVIA_NAME } from '/shared/constants.js';

const MAX_PLANETS = 5;        // planetas a la vista antes de «Ver todos»
const pct = (n) => `${fmtNumber(n)} %`;

export default async function view(ctx) {
  await useCss('/css/views/estadisticas.css');
  const body = h('div.estad__body');
  const el = h('section.view--wide.estad',
    ScreenHeader({ title: 'Estadísticas', icon: 'cerebro', subtitle: 'Así vas aprendiendo', back: '/perfil' }),
    body);
  ctx.keys({ Escape: () => ctx.back('/perfil') });
  let lumi = null;
  ctx.onCleanup(() => lumi?.destroy());

  function skeleton() {
    return h('div.estad__stack', { role: 'status', aria: { busy: 'true', label: 'Cargando estadísticas' } },
      Skeleton({ variant: 'card', height: '11rem' }),
      h('div.estad-charts', Panel({ pad: 'sm' }, SkeletonRows({ rows: 4 })), Panel({ pad: 'sm' }, SkeletonRows({ rows: 3 })), Panel({ pad: 'sm' }, Skeleton({ variant: 'block', height: '11rem' }))));
  }

  async function load() {
    body.replaceChildren(skeleton());
    try {
      const [stats, packs] = await Promise.all([
        ctx.api.get('/stats', { signal: ctx.signal }),
        loadPacks(ctx).catch(() => new Map()),         // sin planetas se pinta igual (con un icono genérico)
      ]);
      paint(stats, packs);
    } catch (e) {
      if (e.name === 'AbortError' || ctx.api.is(e, 'unauthorized')) return;
      body.replaceChildren(failState(ctx, e, load));
    }
  }

  /* ------------------------------------------------------------------ */
  function paint(st, packs) {
    lumi?.destroy(); lumi = null;
    const t = st.totals ?? {};
    const cross = crosswordTiles(st.crosswords);
    const crossEl = cross && Panel({ title: 'Crucigramas', icon: 'crucigrama', pad: 'sm', class: 'estad-panel estad-cross' }, h('div.estad-cross__tiles', { role: 'group', aria: { label: 'Tus crucigramas' } }, cross));
    if (!(t.answers > 0) && crossEl) {                      // solo ha jugado a los crucigramas
      body.replaceChildren(h('div.estad__stack', crossEl, h('p.estad-note.estad-cross__more', `Cuando juegues a ${TRIVIA_NAME}, aquí verás también cómo vas en cada planeta.`)));
      return;
    }
    if (!(t.answers > 0)) {
      body.replaceChildren(EmptyState({
        kind: 'resultados', size: 200,
        title: 'Aún no hay nada que contar',
        text: 'Juega tu primera partida y aquí verás cómo vas aprendiendo, planeta a planeta.',
        action: Button({ label: '¡Jugar ahora!', icon: 'jugar', size: 'lg', shine: true, attrs: { 'data-autofocus': '' }, onClick: () => ctx.navigate(playPath().slice(1)) }),
      }));
      return;
    }
    const heroEl = hero(st, packs);
    const planetsEl = byPack(st, packs), diffEl = byDifficulty(st), daysEl = byDay(st);
    const modesEl = byMode(st);
    body.replaceChildren(h('div.estad__stack', heroEl, h('div.estad-charts', planetsEl, diffEl, daysEl), modesEl, crossEl));
    fx.stagger([heroEl, planetsEl, diffEl, daysEl, modesEl, crossEl].filter(Boolean), { step: 70 });
  }

  /* ---------- resumen + Lumi ---------- */
  function hero(st, packs) {
    const t = st.totals;
    const best = st.byPack?.find((p) => p.packId === st.bestPack);
    const weak = st.byPack?.find((p) => p.packId === st.weakestPack);
    const frase = t.accuracy >= 90 ? `¡Guau! Aciertas ${Math.round(t.accuracy / 10)} de cada 10 preguntas. ¡Eres una estrella!`
      : best ? `Tu punto fuerte es el ${best.name}. ¡Se te da genial!`
        : t.bestStreak >= 5 ? `Tu mejor racha son ${fmtNumber(t.bestStreak)} aciertos seguidos. ¿La superas hoy?`
          : '¡Buen comienzo! Cada partida te hace un poco más sabio.';
    lumi = createGuide({ size: 132, mood: t.accuracy >= 80 ? 'cheer' : 'happy' });
    const bubble = SpeechBubble({ text: frase, tail: 'left' });

    const insight = (kind, pack, text, action) => h('div', { class: ['estad-insight', `estad-insight--${kind}`] },
      h('span.estad-insight__art', packs.get(pack.packId) ? planetEl(packs.get(pack.packId), { size: null, animated: false }) : icon('planeta', { size: null })),
      h('span.estad-insight__text', h('span.estad-insight__label', icon(kind === 'best' ? 'estrella' : 'cerebro', { size: 16 }), kind === 'best' ? ' Tu punto fuerte' : ' Prueba a repasar'),
        h('span.estad-insight__name', pack.name)),
      h('span.estad-insight__sub', text), action ?? null);
    const insights = h('div.estad-hero__insights',
      best ? insight('best', best, pct(best.accuracy)) : null,
      weak ? insight('weak', weak, '', control.modeOn('review') ? LinkButton({ label: 'Repasar', href: '#/repaso' }) : null) : null);

    const tiles = [
      StatTile({ icon: 'jugar', value: t.games ?? 0, label: (t.games ?? 0) === 1 ? 'Partida' : 'Partidas', tone: 'info' }),
      StatTile({ icon: 'check', value: t.correct ?? 0, label: (t.correct ?? 0) === 1 ? 'Acierto' : 'Aciertos', tone: 'ok' }),
      StatTile({ icon: 'ranking', value: pct(t.accuracy ?? 0), label: 'Precisión', tone: 'accent' }),
      StatTile({ icon: 'cronometro', value: fmtSeconds(t.avgMs), label: 'Tiempo medio', tone: 'info' }),
      StatTile({ icon: 'rayo', value: t.bestStreak ?? 0, label: 'Mejor racha', tone: 'accent' }),
      StatTile({ icon: 'calendario', value: t.daysPlayed ?? 0, label: (t.daysPlayed ?? 0) === 1 ? 'Día jugado' : 'Días jugados', tone: 'xp' }),
    ];
    return Stage({ class: 'estad-hero', tone: 'dawn', aria: { label: 'Resumen' } },
      h('div.estad-hero__lumi', lumi.el),
      h('div.estad-hero__bubble', bubble), insights,
      h('div.estad-hero__tiles', { role: 'group', aria: { label: 'Tus números' } }, tiles));
  }

  /* ---------- precisión por planeta (barras) ---------- */
  function byPack(st, packs) {
    const rows = [...(st.byPack ?? [])].sort((a, b) => b.answers - a.answers);
    const tone = (acc) => (acc >= 80 ? 'ok' : acc >= 50 ? 'accent' : 'info');
    const row = (p) => {
      const meta = packs.get(p.packId);
      const tag = p.packId === st.bestPack ? Chip({ icon: 'estrella', label: 'Punto fuerte', variant: 'accent' }) : p.packId === st.weakestPack ? Chip({ icon: 'cerebro', label: 'Para repasar' }) : null;
      return h('li.estad-bar',
        h('span.estad-bar__art', meta ? planetEl(meta, { size: null, animated: false }) : icon('planeta', { size: null })),
        h('div.estad-bar__main',
          h('div.estad-bar__head', h('span.estad-bar__name', p.name), tag),
          ProgressBar({ value: p.accuracy / 100, color: tone(p.accuracy), size: 'sm', shine: false, animateIn: true, ariaLabel: `${p.name}: ${p.accuracy} % de aciertos (${p.correct} de ${p.answers})` }),
          h('span.estad-bar__sub', `${fmtNumber(p.correct)} de ${plural(p.answers, 'respuesta', 'respuestas')}`)),
        h('span.estad-bar__value.t-num', { aria: { hidden: 'true' } }, pct(p.accuracy)));
    };
    const list = h('ul.estad-bars', rows.slice(0, MAX_PLANETS).map(row));
    let more = null;
    if (rows.length > MAX_PLANETS) {
      more = Button({
        label: `Ver los ${rows.length} planetas`, variant: 'ghost', size: 'sm', block: true, onClick: () => {
          const extra = rows.slice(MAX_PLANETS).map(row);
          list.append(...extra); fx.stagger(extra, { step: 40 }); more.remove();
        },
      });
    }
    return Panel({ title: 'Por planeta', icon: 'planeta', pad: 'sm', class: 'estad-panel' },
      rows.length ? list : h('p.estad-note', 'Juega en algún planeta y aquí verás tu puntería.'), more);
  }

  /* ---------- precisión por dificultad (anillos) ---------- */
  function ring(value, { size = 96, empty = false, label } = {}) {
    const r = 40, c = 2 * Math.PI * r;
    const arc = s('circle', { class: 'estad-ring__arc', cx: 50, cy: 50, r, fill: 'none', 'stroke-width': 12, 'stroke-linecap': 'round', 'stroke-dasharray': `${c} ${c}`, 'stroke-dashoffset': c, transform: 'rotate(-90 50 50)' });
    const svg = s('svg', { viewBox: '0 0 100 100', width: size, height: size, 'aria-hidden': 'true' },
      s('circle', { class: 'estad-ring__track', cx: 50, cy: 50, r, fill: 'none', 'stroke-width': 12 }), empty ? null : arc);
    const target = c * (1 - Math.max(0.001, Math.min(1, value / 100)));
    if (!empty) {
      if (reducedMotion()) arc.setAttribute('stroke-dashoffset', String(target));
      else requestAnimationFrame(() => requestAnimationFrame(() => { arc.style.transition = 'stroke-dashoffset 900ms cubic-bezier(.2,.8,.2,1)'; arc.setAttribute('stroke-dashoffset', String(target)); }));
    }
    return h('div.estad-ring', { role: 'img', aria: { label } }, svg, h('span.estad-ring__num.t-num', empty ? '–' : pct(value)));
  }
  function byDifficulty(st) {
    const items = (st.byDifficulty ?? []).map((d) => {
      const empty = !(d.answers > 0);
      return h('li', { class: ['estad-diff', `estad-diff--${d.difficulty}`, { 'is-empty': empty }] },
        ring(d.accuracy, { empty, label: empty ? `${d.name}: aún sin respuestas` : `${d.name}: ${d.accuracy} % de aciertos (${d.correct} de ${d.answers})` }),
        DifficultyChip(d.difficulty),
        h('span.estad-diff__sub', empty ? 'Aún por probar' : `${fmtNumber(d.correct)} de ${fmtNumber(d.answers)}`));
    });
    return Panel({ title: 'Por dificultad', icon: 'rayo', pad: 'sm', class: 'estad-panel' }, h('ul.estad-diffs', items));
  }

  /* ---------- actividad de los últimos días (columnas) ---------- */
  function byDay(st) {
    const days = st.days ?? [];
    const max = Math.max(1, ...days.map((d) => d.answers));
    const played = days.filter((d) => d.answers > 0).length;
    const today = days[days.length - 1]?.day;
    const cols = days.map((d, i) => {
      const p = dayParts(d.day);
      const total = d.answers / max, ok = d.answers ? d.correct / d.answers : 0;
      const text = d.answers ? `${p?.long ?? d.day}: ${plural(d.answers, 'respuesta', 'respuestas')}, ${plural(d.correct, 'acierto', 'aciertos')} (${d.accuracy} %)` : `${p?.long ?? d.day}: sin jugar`;
      const fill = h('span.estad-col__fill', { style: { '--h': String(total) } }, h('span.estad-col__ok', { style: { '--part': String(ok) } }));
      const col = h('div', { class: ['estad-col', { 'is-today': d.day === today, 'is-empty': !d.answers }], tabindex: '0', aria: { label: text } },
        h('span.estad-col__value.t-num', { aria: { hidden: 'true' } }, d.answers ? fmtNumber(d.answers) : ''),
        h('span.estad-col__track', { aria: { hidden: 'true' } }, fill),
        h('span.estad-col__day', { aria: { hidden: 'true' } }, h('b', p?.letter ?? ''), h('span', String(p?.dayNum ?? ''))));
      tooltip(col, text);
      if (!reducedMotion()) animate(fill, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 600, delay: 150 + i * 28, easing: 'spring' });
      return col;
    });
    const table = h('div.sr-only', h('table', h('caption', 'Actividad de los últimos 14 días'),
      h('thead', h('tr', h('th', 'Día'), h('th', 'Respuestas'), h('th', 'Aciertos'), h('th', 'Partidas'))),
      h('tbody', days.map((d) => h('tr', h('th', dayParts(d.day)?.long ?? d.day), h('td', String(d.answers)), h('td', String(d.correct)), h('td', String(d.games)))))));
    const total = days.reduce((a, d) => a + d.answers, 0);
    return Panel({ title: 'Últimos 14 días', icon: 'calendario', pad: 'sm', class: 'estad-panel estad-days' },
      h('div.estad-cols', { role: 'group', aria: { label: `Respuestas por día. Has jugado ${played} de los últimos ${days.length} días.` } }, cols),
      h('div.estad-legend', h('span', h('i.estad-legend__ok'), 'Aciertos'), h('span', h('i.estad-legend__rest'), 'Otras respuestas')),
      h('p.estad-note', played >= 7 ? `¡Qué constancia! Has jugado ${played} de los últimos ${days.length} días.`
        : `Has jugado ${plural(played, 'día', 'días')} de los últimos ${days.length}: ${plural(total, 'respuesta', 'respuestas')} en total.`),
      table);
  }

  /* ---------- récords por modo ---------- */
  function byMode(st) {
    const played = (st.byMode ?? []).filter((m) => m.games > 0);
    const rest = (st.byMode ?? []).filter((m) => !(m.games > 0));
    const cards = played.map((m) => {
      const online = ['quick', 'private'].includes(m.mode), lights = m.mode === 'tournament';      // en un torneo no hay puntuación: luces
      return h('li.estad-mode', { aria: { label: `${m.name}: ${lights ? 'récord de luces' : 'mejor puntuación'} ${m.bestScore}, ${m.mode === 'ladder' ? 'peldaño más alto' : 'récord de aciertos'} ${m.bestCorrect}, ${m.games} partidas` } },
        h('span.estad-mode__icon', modeIconEl(m.mode, { size: null })),
        h('span.estad-mode__text', h('span.estad-mode__name', m.name),
          h('span.estad-mode__best.t-num', fmtNumber(m.bestScore), h('small', lights ? ' luces' : ' puntos')),
          h('span.estad-mode__sub', m.mode === 'ladder' ? `Peldaño más alto: ${fmtNumber(m.bestCorrect)}` : `Récord de aciertos: ${fmtNumber(m.bestCorrect)}`),
          h('span.estad-mode__sub', online ? `${plural(m.games, 'partida', 'partidas')} · ${plural(m.wins, 'victoria', 'victorias')}` : plural(m.games, 'partida', 'partidas'))));
    });
    return Panel({ title: 'Récords por modo', icon: 'trofeo', pad: 'sm', class: 'estad-panel estad-modes-panel' },
      cards.length ? h('ul.estad-modes', cards) : null,
      rest.length ? h('div.estad-rest', h('span.estad-rest__label', cards.length ? 'Aún por estrenar:' : 'Todos los modos están por estrenar:'),
        h('ul.estad-rest__list', rest.map((m) => h('li', Chip({ icon: modeIconEl(m.mode, { size: 18 }), label: m.name }))))) : null);
  }

  load();
  return { el };
}
