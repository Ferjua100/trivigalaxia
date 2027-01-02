// TriviGalaxia — la portada de «Mi clan» (#/clan, docs/CLAN.md §18). De momento: el escudo, el nombre y el nivel, y lo que le falta a quien aún no está del todo.
// env, en views/clan.js.
import { h } from '/js/core/dom.js';
import { Button, ScreenHeader, toast } from '/js/ui/index.js';
import { Cabecera } from './comun.js';

export default function portada({ ctx, clan, reload }) {
  async function welcome() {
    try { await ctx.api.post(`/clan/${clan.groupId}/welcome`); } catch (e) { toast.error(ctx.api.messageOf(e)); return; }
    ctx.session.refresh();
    reload();
  }
  return { el: h('div', ScreenHeader({ title: 'Mi clan', back: true, level: 2 }), Cabecera(clan),
    clan.gate === 'waiting' ? h('p.clan-falta', `Falta un paso: ${clan.teacher} tiene que decir que eres de esta clase.`) : null,
    clan.gate === 'welcome' ? h('div.clan-falta', h('p', 'Es el clan de toda la clase. Los demás verán tu apodo y tu dibujo, nunca tus resultados.'), Button({ label: 'Entendido', icon: 'check', attrs: { 'data-autofocus': '' }, onClick: welcome })) : null) };
}
