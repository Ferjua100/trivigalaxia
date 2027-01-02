// TriviGalaxia — la gente del clan (#/clan/gente, docs/CLAN.md §13): apodo y avatar, por orden alfabético. Sin niveles, sin quién está conectado y sin cuántos ayudan.
import { h } from '/js/core/dom.js';
import { Cabecera, cara, onWide } from './comun.js';

export default async function gente(env) {
  const { ctx, clan, reload } = env, { people } = await ctx.api.get(`/clan/${clan.groupId}/people`, { signal: ctx.signal }), me = ctx.session.me?.id;
  return { destroy: onWide(reload), el: h('div.clan-hoja', Cabecera(env, '/clan/gente'), h('section.clan-caja.clan-gente', h('h2', 'La gente del clan'),
    h('ul', people.map((p) => h('li', { class: { 'es-tu': p.id === me } }, cara(p, null), h('b', p.username), p.id === me ? h('small', 'Tú') : null))))) };
}
