// TriviGalaxia — GUÍAS · #/guias   (docs/GUIAS.md §6). Se llega desde el Perfil y tocando al guía en el inicio de cada juego.
//
//   Arriba, el que acompaña, grande y vivo. Debajo, los siete: tocar uno que se tiene lo elige en ese momento; tocar una silueta
//   cuenta cómo se consigue y lleva a hacerlo. Tuerca se compra aquí mismo o en la tienda.
//   Lo que se tiene, las pistas y lo que falta lo dice el servidor (GET /api/guides), ya escrito.
import { h, useCss, fmtNumber, fx } from '/js/core/dom.js';
import { Button, EmptyState, ProgressBar, ScreenHeader, Skeleton, Price, openModal, anyModalOpen, artIcon, iconNode } from '/js/ui/index.js';
import { la, buyGuide } from '/js/ui/guides.js';
import { createGuide, currentGuide, guideEl, guideInfo } from '/js/art/guias/index.js';
import { line, loadLines } from '/js/art/guias/frases/index.js';
import { onControl } from '/js/core/control.js';
import { chooseGuide, guideNews } from '/js/online/guide-news.js';
import { emoteNews } from '/js/online/emote-news.js';
import { GUIDES } from '/shared/guides.js';

const LUMI = {
  about: ['Una gota de luz llegada del espacio.', 'Está contigo desde el primer día.'],
  hello: ['¡Hola! Soy Lumi. ¿Jugamos?', '¡Hola, hola! Aquí tienes a Lumi.'], chosen: ['¡Aquí estoy, como siempre!', '¡Seguimos en equipo!'],
};
/** Dónde se consigue cada uno: [texto del botón, dibujo, ruta]. */
const WHERE = {
  level: ['Camino de niveles', 'estrella', '/niveles?volver=/guias'], dailyStreak: ['El crucigrama de hoy', 'calendario', '/crucigramas/diario'],
  maps: ['Ir a los mapas', 'aventura', '/crucigramas/mapas'], bosses: ['Ir a la Campaña', 'aventura', '/aventura'],
};
const ownsNot = (id) => `Todavía no ${la(id)} tienes`;

export default async function guias(ctx) {
  await useCss('/css/guides.css');
  // la presentación de cada uno va con sus frases; si alguna no llega, su tarjeta sale sin ella
  const abouts = new Map(await Promise.all(GUIDES.map(async ({ id }) => [id, id === 'lumi' ? LUMI.about : (await import(`/js/art/guias/frases/${id}.js`).catch(() => ({}))).about ?? []])));

  const lumi = createGuide({ size: null, mood: 'wave' });
  ctx.onCleanup(() => lumi.destroy());
  const says = h('p.bubble.gu-dice.guias-yo__dice', { role: 'status' });
  const name = h('h2.guias-yo__nombre'), about = h('p.guias-yo__quien');
  const yo = h('section.guias-yo', { aria: { label: 'Te acompaña' } },
    h('div.guias-yo__dibujo', { aria: { hidden: 'true' } }, lumi.el),
    h('div.guias-yo__texto', h('p.guias-yo__antes', 'Te acompaña'), name, about, says));
  const list = h('ul.guias-lista', { aria: { label: 'Todos los guías' } });
  const body = h('div.guias__cuerpo', yo, list);
  const el = h('section.view--wide.guias', ScreenHeader({ title: 'Guías', icon: 'perfil', back: '/perfil' }), body,
    h('p.guias__nota', 'Tu guía cambia el dibujo y lo que te dice. Con cualquiera se juega igual.'));

  let data = null, first = true;

  function say(moment) {
    const text = line(moment, LUMI[moment]);
    says.textContent = text; says.hidden = !text;
  }
  function paintMe() {
    const id = currentGuide();
    name.textContent = guideInfo(id).name; about.textContent = abouts.get(id).join(' ');
  }

  function card(g) {
    const on = g.owned && g.id === currentGuide(), short = abouts.get(g.id)[0] ?? '';
    const art = guideEl({ guide: g.id, size: null, mood: on ? 'happy' : 'idle' });
    art.classList.toggle('gu-silueta', !g.owned);
    const p = g.owned ? null : g.progress;
    const label = g.owned ? `${g.name}. ${short} ${on ? 'Te acompaña ahora.' : 'Elegir.'}`
      : `${g.name}. ${ownsNot(g.id)}. ${g.hint}.${p ? ` ${p.text}.` : ''}${g.blocked ? ` ${g.blocked.message}` : ''}`;
    return h('li.guias-uno', { class: { 'es-mio': g.owned, 'es-elegido': on }, dataset: { guia: g.id } },
      h('button.guias-carta', {
        type: 'button', dataset: { focusKey: `guia-${g.id}` }, aria: { label, ...(g.owned && { pressed: String(on) }) },
        'on:click': () => { ctx.sfx.play('click'); if (g.owned) choose(g.id); else explain(g); },
      },
      h('span.guias-carta__dibujo', { aria: { hidden: 'true' } }, art, g.owned ? null : h('span.guias-carta__candado', iconNode('candado'))),
      h('span.guias-carta__texto',
        h('b.guias-carta__nombre', g.name), h('span.guias-carta__quien', short),
        g.owned ? h('span.guias-carta__estado', on ? [iconNode('check'), 'Te acompaña'] : 'Tocar para elegir')
          : h('span.guias-carta__pista', g.hint, g.blocked ? h('span.guias-carta__ahora', artIcon('info', { size: 18 }), h('span', g.blocked.message)) : p ? h('span.guias-carta__avance', h('i', { style: { '--v': Math.min(1, p.current / p.target) } }), h('small', p.text)) : null))),
      !g.owned && g.price ? Button({ label: g.canAfford ? 'Comprar' : 'Ganar monedas', size: 'sm', variant: g.canAfford ? 'primary' : 'secondary', class: 'guias-uno__comprar', ariaLabel: g.canAfford ? `Comprar el guía ${g.name} por ${fmtNumber(g.price.amount)} monedas` : null, iconRight: g.canAfford ? Price({ kind: 'coin', amount: g.price.amount }) : null, dataset: { act: 'comprar', focusKey: `comprar-${g.id}` }, onClick: () => (g.canAfford ? buy(g) : explain(g)) }) : null);
  }
  function paint() {
    const key = list.contains(document.activeElement) ? document.activeElement.dataset.focusKey : null;
    list.replaceChildren(...data.guides.filter((g) => abouts.has(g.id)).map(card));
    if (key) (list.querySelector(`[data-focus-key="${key}"]`) ?? list.querySelector(`[data-focus-key="${key.replace('comprar', 'guia')}"]`))?.focus({ preventScroll: true });
    paintMe();
    if (first) { first = false; say('hello'); fx.stagger([yo, ...list.children], { step: 45, fill: 'backwards' }); }
  }

  let turn = 0;
  async function choose(id) {
    if (id === currentGuide()) { say('chosen'); lumi.setMood('cheer', 1600); return; }
    const mine = ++turn, sent = chooseGuide(id);          // el dibujo cambia ya; el servidor contesta después
    paint();
    lumi.setMood('celebrate', 1900);
    says.hidden = true;
    await loadLines(id);
    if (mine === turn && currentGuide() === id) say('chosen');
    if (!await sent && mine === turn && !ctx.signal.aborted) { paint(); say('hello'); }
  }

  async function buy(g) {
    const rewards = await buyGuide(ctx, g);
    if (!rewards) { load(); ctx.session.refresh(); return; }      // si ya lo compró en otra pestaña, también el saldo
    await load();
    await guideNews(rewards);
    await emoteNews(rewards, { signal: ctx.signal });
    if (!ctx.signal.aborted) { paint(); ctx.session.refresh(); }
  }

  /** Una silueta: quién es, cómo se consigue, lo que llevas y un botón para ir a por ello. */
  function explain(g) {
    const where = g.id === 'suspiro' ? (g.open ? ['¡A jugar!', 'jugar', '/juegos'] : null) : g.price ? (g.canAfford ? null : ['Ganar monedas', 'misiones', '/misiones']) : WHERE[g.obtain?.type];
    const art = guideEl({ guide: g.id, size: 170, mood: 'wave' });
    art.classList.add('gu-silueta');
    const m = openModal({
      title: g.name, size: 'sm', class: 'guias-como', hero: art,
      content: [
        h('p', (abouts.get(g.id) ?? []).join(' ')),
        h('p.guias-como__pista', g.hint),
        g.progress ? ProgressBar({ value: g.progress.current / g.progress.target, color: 'accent', animateIn: true, ariaLabel: g.progress.text }) : null,
        g.progress ? h('p.guias-como__llevas', g.progress.text) : null,
        g.blocked ? h('p.guias-como__ahora', artIcon('info'), ` ${g.blocked.message}`) : null,
      ],
      actions: [
        Button({ label: 'Vale', variant: where && !g.blocked ? 'ghost' : 'primary', onClick: () => m.close() }),
        g.price && g.canAfford ? Button({ label: 'Comprar', iconRight: Price({ kind: 'coin', amount: g.price.amount }), attrs: { 'data-autofocus': '' }, onClick: async () => { await m.close(); buy(g); } }) : null,
        where && !g.blocked ? Button({ label: where[0], icon: where[1], attrs: { 'data-autofocus': '' }, onClick: async () => { await m.close(); const [to, q] = where[2].split('?'); ctx.navigate(to, q ? { query: Object.fromEntries(new URLSearchParams(q)) } : undefined); } }) : null,
      ].filter(Boolean),
    });
  }

  async function load() {
    try { data = await ctx.api.get('/guides', { signal: ctx.signal }); paint(); } catch (e) {
      if (e.name === 'AbortError' || e.status === 401 || data) return;
      list.replaceChildren(h('li.guias-fallo', EmptyState({
        kind: 'conexion', title: 'No hemos podido traer a los guías', text: e.isNetwork ? 'Parece que no hay conexión. Comprueba el wifi y vuelve a intentarlo.' : 'Prueba otra vez dentro de un momento.',
        action: Button({ label: 'Reintentar', icon: 'recargar', onClick: () => { waiting(); load(); } }),
      })));
    }
  }
  const waiting = () => list.replaceChildren(...GUIDES.map(() => h('li.guias-uno', Skeleton({ variant: 'card', height: '9rem' }))));

  paintMe(); say('hello'); waiting();
  // si llega uno nuevo o se elige en su celebración, la pantalla lo cuenta sin recargar
  let before = currentGuide();
  ctx.onCleanup(ctx.store.subscribe('me', () => queueMicrotask(() => { if (data && !ctx.signal.aborted && currentGuide() !== before) { before = currentGuide(); paint(); } })));
  onControl(ctx, load);          // el profe apaga o enciende algo con la pantalla abierta
  ctx.keys({ Escape: () => { if (!anyModalOpen()) ctx.back('/perfil'); } });
  load();
  return { el };
}
