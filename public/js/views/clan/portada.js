// TriviGalaxia — la portada de «Mi clan» (#/clan, docs/CLAN.md §18): el escudo con toda la clase debajo, el nivel y su barra, los rayos de la semana y la misión.
// En el ordenador, el chat va al lado. De la gente salen todos, siempre en orden alfabético: aquí nadie ve quién ayuda más ni menos. env, en views/clan.js.
// Abierta, se entera de lo que cambia en el clan (votación, premio, nivel, escudo y nombre) sin tocar el chat ni lo que se esté escribiendo. La barra no se mueve sola (§5.4).
import { h, mount } from '/js/core/dom.js';
import { Button, openModal, showRewards, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { escudoEl } from '/js/art/clan/escudo.js';
import { borderOf } from '/shared/clan.js';
import { ws } from '/js/core/ws.js';
import { Cabecera, Mision, barra, cara, onWide, voteText, wide } from './comun.js';

const BORDER = { gold: 'de oro', crystal: 'de cristal' };
const times = (n) => (n === 1 ? '1 vez' : `${n} veces`);

export default async function portada(env) {
  const { ctx, clan, reload } = env, url = `/clan/${clan.groupId}`;
  let { front } = env, dead = false, timer = 0, lost = false;
  const [{ people }, chat] = await Promise.all([
    ctx.api.get(`${url}/people`, { signal: ctx.signal }).catch((e) => { if (e?.name === 'AbortError') throw e; return { people: [] }; }),
    wide() ? import('./chat-panel.js').then((m) => m.ChatPanel(env)) : null,
  ]);

  /* ---------- lo que espera: el premio y la votación. De uno en uno, para que el escudo no se quede sin sitio ---------- */
  async function claim() {
    try {
      const { rewards: got } = await ctx.api.post(`${url}/claim`);
      ctx.sfx.play('unlock');
      if (!await showRewards(got, { title: '¡Misión cumplida!', signal: ctx.signal })) toast('¡Misión cumplida! Lo habéis hecho entre todo el clan.', { type: 'success', icon: 'trofeo', id: 'clan-premio' });
      ctx.session.refresh(); fresh();
    } catch (e) { toast.error(ctx.api.messageOf(e), { id: 'clan' }); }
  }
  const strip = (pic, title, text, btn) => h('div.clan-tira', h('span', { aria: { hidden: 'true' } }, icon(pic, { size: 40 })), h('p', h('b', title), h('small', text)), btn);
  function news() {
    const { rewards, vote, voteUntil } = front;
    if (rewards) return strip('trofeo', '¡Misión cumplida!', 'Hay premio para cada persona del clan.', Button({ label: 'Recoger', icon: 'regalo', size: 'sm', shine: true, dataset: { act: 'recoger' }, onClick: claim }));
    if (vote === 'open') return strip('escudo', 'Elegid el escudo y el nombre', `${voteText(voteUntil)} Nadie ve lo que marcas.`.trim(), Button({ label: 'Votar', icon: 'check', size: 'sm', shine: true, dataset: { act: 'votar' }, onClick: () => ctx.navigate('/clan/voto') }));
    if (vote === 'closed') return strip('escudo', 'La votación ha terminado', `Falta el visto bueno de ${clan.teacher}.`);
    return clan.gate === 'waiting' && !chat ? h('div.clan-tira.clan-falta-paso', h('span', { aria: { hidden: 'true' } }, icon('reloj', { size: 40 })), h('p', h('b', 'Falta un paso para el chat'), h('small', `${clan.teacher} tiene que decir que eres de esta clase.`))) : null;
  }

  /* ---------- el escudo, los rayos y la misión ---------- */
  function seat({ percent }) {
    const sky = h('div.clan-sede__cielo', h('span.clan-sede__rayos', { aria: { hidden: 'true' } }), h('span.clan-sede__estrellas', { aria: { hidden: 'true' } }),
      h('span.clan-sede__escudo', escudoEl(clan.shield, { level: clan.level, title: `El escudo de ${clan.name}` })),
      people.length ? h('a.clan-sede__gente', { href: '#/clan/gente', class: { 'son-muchas': people.length > 16 }, aria: { label: 'La gente del clan' }, 'on:click': () => ctx.sfx.play('nav') }, people.map((p) => cara(p, null))) : null);
    return h('section.clan-sede', { aria: { label: 'Nuestro clan' } }, sky, h('div.clan-sede__pie', h('span.clan-sede__nivel', h('small', 'Nivel'), h('b', String(clan.level))),
      h('div', h('strong', percent >= 80 ? '¡Ya casi sube de nivel!' : 'Cada partida que acabáis lo llena'), barra(percent, { label: `Camino al nivel ${clan.level + 1}` }))));
  }
  const rays = ({ rays: n }) => h('section.clan-caja.clan-rayos', h('span', { aria: { hidden: 'true' } }, [0, 1, 2, 3, 4].map((i) => h('i', { class: { 'es-on': i < n } }, icon('rayo', { size: null })))),
    h('p', h('b', n ? `Esta semana ya has dado energía ${times(n)}.` : 'Acaba una partida y das energía al clan.'), h('small', 'Poco o mucho, todo suma.')), Button({ label: 'Ver misiones', icon: 'misiones', size: 'sm', variant: 'secondary', dataset: { act: 'misiones' }, onClick: () => ctx.navigate('/clan/misiones') }));
  const task = (mission) => (mission ? Mision(ctx, mission, { short: true }) : h('section.clan-caja.clan-sin-mision', icon('trofeo', { size: 54 }), h('p', h('b', '¡Misiones hechas!'), h('small', 'Mañana llega otra.'))));

  const left = h('div.clan-izq');
  function paint() {
    const on = left.contains(document.activeElement) ? document.activeElement.dataset.act : null;
    mount(left, Cabecera(env, '/clan'), news(), seat(front.energy), h('div.clan-abajo', task(front.mission), rays(front.energy)));
    if (on) left.querySelector(`[data-act="${on}"]`)?.focus({ preventScroll: true });
    clearTimeout(timer);
    const ms = front.vote === 'open' && front.voteUntil !== null ? front.voteUntil - ws.serverNow() + 1500 : 0;
    if (ms > 0 && ms < 86_400_000) timer = setTimeout(fresh, ms);      // se cierra sola a su hora
  }
  /** Algo ha cambiado: se pide otra vez y se pinta la izquierda. El chat no se toca, salvo que ahora pueda entrar, o ya no. */
  async function fresh() {
    try {
      const next = await ctx.api.get(url, { signal: ctx.signal });
      if (dead) return;
      if (next.clan.gate !== clan.gate || next.clan.chat !== clan.chat) { reload(); return; }
      // la barra y las partes de la misión, solo con un nivel o un premio nuevos: verlas moverse diría quién está jugando
      const big = next.clan.level !== clan.level || next.rewards !== front.rewards;
      front = { ...next, energy: big ? next.energy : { ...front.energy, rays: next.energy.rays }, mission: big || !front.mission ? next.mission : front.mission };
      Object.assign(clan, next.clan);
      paint();
    } catch { /* sin conexión: al volver se pide otra vez */ }
  }

  /* ---------- ha subido de nivel: una vez, al entrar. Queda como vista cuando se ha enseñado ---------- */
  function celebrate() {
    const { levelUp } = front;
    if (!levelUp || dead) return;
    const was = borderOf(levelUp.from), is = borderOf(levelUp.to);
    ctx.sfx.play('unlock');
    const m = openModal({ title: '¡El clan ha subido de nivel!', size: 'sm', class: 'modal--clan', hero: h('span.clan-subida__escudo', escudoEl(clan.shield, { level: levelUp.to })),
      content: [h('p.clan-subida__nivel', 'Nivel ', h('b', String(levelUp.to))), h('p', was === is ? 'Lo habéis hecho entre todo el clan.' : `Y vuestro escudo ya es ${BORDER[is]}. ¡Lo habéis hecho entre todo el clan!`)],
      actions: [Button({ label: '¡Genial!', block: true, size: 'lg', attrs: { 'data-autofocus': '' }, onClick: () => m.close() })] });
    ctx.particles?.confetti({ count: 70 });
    ctx.onCleanup(() => m.close());
    ctx.api.post(`${url}/seen`, { level: levelUp.to }).catch(() => {});
  }

  paint();
  const offs = [onWide(reload), ws.on('clan_dot', (m) => { if (m.front && m.groupId === clan.groupId) fresh(); }), ws.onStatus((s) => { if (s !== 'open') lost = true; else if (lost) { lost = false; fresh(); } }),
    ...(chat ? [] : [ws.on('class_approved', (m) => { if (m.groupId === clan.groupId) reload(); })])];
  return { el: chat ? h('div.clan-ancho', left, chat.el) : left, onShow: () => { chat?.onShow?.(); celebrate(); }, destroy: () => { dead = true; clearTimeout(timer); offs.forEach((off) => off()); chat?.destroy(); } };
}
