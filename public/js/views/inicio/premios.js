// TriviGalaxia — «Tus premios»: lo que es de la cuenta y no de un juego (premio diario, misiones, cofres y logros), para el inicio de
// los juegos que no son el Trivial (docs/CRUCIGRAMAS.md §6.8). El del Trivial lo lleva dentro, a su manera (views/inicio.js).
//
//   const premios = CommonPrizes(ctx);  premios.el
import { h, useCss } from '/js/core/dom.js';
import { icon } from '/js/art/index.js';

const DOORS = [
  { id: 'premio', label: 'Premio de hoy', icon: 'regalo', to: '/recompensa-diaria', count: (n) => (n.dailyReward ? 1 : 0) },
  { id: 'misiones', label: 'Misiones', icon: 'misiones', to: '/misiones', count: (n) => n.missions },
  { id: 'cofres', label: 'Cofres', icon: 'cofre-oro', to: '/cofres', count: (n) => n.chests },
  { id: 'logros', label: 'Logros', icon: 'logros', to: '/logros', count: (n) => n.achievements },
];

export function CommonPrizes(ctx) {
  useCss('/css/views/premios-comunes.css');
  const doors = DOORS.map((d) => {
    const badge = h('b.premios-comunes__aviso', { hidden: true });
    const el = h('a.premios-comunes__puerta', { href: `#${d.to}`, 'data-focus-key': `premios-${d.id}`, 'on:click': () => ctx.sfx.play('click') },
      h('span.premios-comunes__icono', { aria: { hidden: 'true' } }, icon(d.icon, { size: null })), h('span', d.label), badge);
    return { ...d, el, badge };
  });
  function paint() {
    const notices = ctx.store.get('meta')?.notices ?? {};
    for (const { el, badge, label, count } of doors) {
      const n = Number(count(notices)) || 0;
      badge.hidden = !n;
      badge.textContent = String(n);
      el.classList.toggle('es-listo', n > 0);
      el.setAttribute('aria-label', n ? `${label}: ${n === 1 ? '1 por recoger' : `${n} por recoger`}` : label);
    }
  }
  paint();
  ctx.onCleanup(ctx.store.subscribe('meta', paint));
  return { el: h('nav.premios-comunes', { aria: { label: 'Tus premios' } }, doors.map((d) => d.el)) };
}
