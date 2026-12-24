// TriviGalaxia — EL DE CADA DÍA · #/crucigramas/diario : el calendario del mes, la racha y el de hoy.
// Datos: GET /api/crosswords/daily?month=. Los días pasados se pueden hacer cuando se quiera, pero solo el de hoy cuenta para la racha.
import { h, mount, fx } from '/js/core/dom.js';
import { Button, Skeleton, iconNode } from '/js/ui/index.js';
import { onControl } from '/js/core/control.js';
import { calendarArt, streakArt } from '/js/art/crucigramas/diario.js';
import { mapInfo } from '/js/art/crucigramas/mapas.js';
import { lumiMapEl } from '/js/art/crucigramas/iconos.js';
import { cruSfx } from '/js/audio/crucigramas.js';
import { CROSSWORDS, CROSSWORD_PRIZES } from '/shared/crosswords.js';
import { cruCss, fallo, pantalla } from './cruci-partida/comun.js';

/** La racha y lo que falta para el cofre. El día que se gana, la tira se queda llena hasta mañana. */
function tiraRacha(streak, every, hecho) {
  const lleno = hecho && streak.current > 0 && streak.current % every === 0;
  const el = streakArt({ ...streak, nextChestIn: lleno ? 0 : every - (streak.current % every), every });
  if (lleno) el.setAttribute('aria-label', `Racha de ${streak.current} días. ¡Cofre conseguido! El siguiente, en ${every} días`);
  return el;
}

export default async function view(ctx) {
  await cruCss('diario');
  const el = pantalla('cruc-diario'), mesEl = h('div.cruc-diario__mes'), lado = h('aside.cruc-diario__lado');
  const meses = new Map();                                  // meses ya vistos: cambiar de hoja es inmediato
  let hoy = null, mes = null, pedido = 0;

  function abrir(day) { const d = meses.get(mes).days.find((x) => x.day === day); if (!d) return; ctx.sfx.play('select'); ctx.navigate(`/crucigramas/jugar/${d.play}`); }
  function pintarMes(data) { mesEl.replaceChildren(calendarArt(data, { onOpen: abrir, onMonth: (m) => { cruSfx.play('pagina'); cargar(m); } })); }
  function pintarLado() {
    const de = hoy.days.find((d) => d.day === hoy.today), every = CROSSWORDS.dailyStreakEvery;
    const texto = !de ? 'Hoy no hay crucigrama' : de.stars ? '¡El de hoy ya está hecho! Mañana, otro.' : de.started ? 'Lo tienes a medias. ¡Acábalo hoy!' : `Hoy toca «${mapInfo(de.map).name}»`;
    mount(lado,
      h('section.cruc-hoy.cruc-papel', h('span.cruc-hoy__lumi', { aria: { hidden: 'true' } }, lumiMapEl(de?.map ?? 'barrio', { size: null, mood: de?.stars ? 'celebrate' : 'wave', animated: true })),
        h('div', h('h2', 'El de hoy'), h('p', texto), de && !de.stars ? h('p.cruc-hoy__premio', iconNode('coin'), `+${CROSSWORD_PRIZES.dailyCoins} monedas si lo haces hoy`) : null),
        de && !de.stars ? Button({ label: de.started ? '¡Seguir!' : '¡Jugar!', size: 'lg', block: true, attrs: { 'data-autofocus': '' }, onClick: () => ctx.navigate(`/crucigramas/jugar/${de.play}`) }) : null),
      tiraRacha(hoy.streak, every, !!de?.stars),
      h('p.cruc-diario__nota', 'Los días que se te pasaron siguen aquí: hazlos cuando quieras. Para la racha solo cuenta el de cada día.'));
  }
  async function cargar(month, { fresh = false } = {}) {
    const n = ++pedido;
    if (month && meses.has(month) && !fresh) { mes = month; pintarMes(meses.get(month)); return; }
    mesEl.classList.add('es-cargando');
    try {
      const data = await ctx.api.get('/crosswords/daily', { query: month ? { month } : {}, signal: ctx.signal });
      if (ctx.signal.aborted) return;
      meses.set(data.month, data);
      if (data.month === data.today.slice(0, 7)) { hoy = data; pintarLado(); }
      if (n !== pedido) return;
      mes = data.month; pintarMes(data);
      if (!month) fx.stagger([mesEl, ...lado.children]);
    } catch (e) {
      if (e?.name === 'AbortError' || ctx.signal.aborted || n !== pedido) return;
      mount(mesEl, fallo(ctx, e, () => cargar(month)));
    } finally { mesEl.classList.remove('es-cargando'); }
  }
  mount(mesEl, Skeleton({ width: '100%', height: '30rem', radius: '1.2rem' }));
  mount(el, h('header.cruc-cabeza', h('div', h('h1', 'El de cada día'), h('p', 'Un crucigrama nuevo cada mañana'))), h('div.cruc-diario__rejilla', mesEl, lado));
  cargar();
  onControl(ctx, () => { meses.clear(); cargar(undefined, { fresh: true }); });
  return el;
}
