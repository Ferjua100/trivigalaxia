// TriviGalaxia — las misiones del clan (#/clan/misiones, docs/CLAN.md §6): las que hay ahora y lo que ya se ha conseguido. Ni plazos ni quién ha hecho qué.
import { h } from '/js/core/dom.js';
import { Button, EmptyState } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { Cabecera, MISSIONS, Mision, onWide } from './comun.js';

const day = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', timeZone: 'UTC' });

export default async function misiones(env) {
  const { ctx, clan, reload } = env, { now, done, rewards } = await ctx.api.get(`/clan/${clan.groupId}/missions`, { signal: ctx.signal });
  const el = h('div.clan-hoja', Cabecera(env, '/clan/misiones'),
    rewards ? h('div.clan-tira', h('span', { aria: { hidden: 'true' } }, icon('trofeo', { size: 40 })), h('p', h('b', '¡Misión cumplida!'), h('small', 'Hay premio para cada persona del clan.')), Button({ label: 'Recoger', icon: 'regalo', size: 'sm', dataset: { act: 'recoger' }, onClick: () => ctx.navigate('/clan') })) : null,
    now.length ? h('div.clan-misiones', now.map((m) => Mision(ctx, m))) : EmptyState({ kind: 'misiones', size: 150, title: '¡Misiones hechas!', text: 'Mañana llega otra.' }),
    done.length ? h('section.clan-caja.clan-hechas', h('h2', 'Lo que ya habéis conseguido'), h('ul', done.map((m) => h('li', icon('trofeo', { size: 34 }), h('span', h('b', m.name ?? MISSIONS[m.id]), h('small', day.format(new Date(`${m.day}T12:00:00Z`)))), m.claimed ? icon('check', { size: 24, title: 'Premio recogido' }) : null)))) : null);
  return { el, destroy: onWide(reload) };
}
