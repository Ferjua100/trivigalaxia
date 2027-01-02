// TriviGalaxia — elegir el escudo y el nombre del clan (#/clan/voto, docs/CLAN.md §4): hasta tres de cada, en dos pasos. No se enseña cuántos votos lleva nadie, ni aquí ni después.
import { h, mount } from '/js/core/dom.js';
import { Button, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { guideEl } from '/js/art/guias/index.js';
import { NOMBRES_FIGURA, escudoEl } from '/js/art/clan/escudo.js';
import { CLAN, NAMES, SHIELDS } from '/shared/clan.js';
import { Cabecera } from './comun.js';

const MAX = CLAN.vote.picks;
const COLORS = { cielo: 'azul', brasa: 'rojo', noche: 'azul oscuro', uva: 'morado', aurora: 'turquesa', sol: 'naranja', bosque: 'verde', rosa: 'rosa' };
const KINDS = {
  shields: { title: `Los ${MAX} escudos que más te gusten`, all: SHIELDS, list: 'ul.clan-lote', label: (s) => `${NOMBRES_FIGURA[s.figure]}, ${COLORS[s.color]}`, draw: (s) => escudoEl(s.id) },
  names: { title: `Los ${MAX} nombres que más te gusten`, all: NAMES, list: 'ul.clan-nombres', label: (n) => n.name, draw: (n) => h('span', n.name) },
};

export default async function voto(env) {
  const { ctx, clan } = env, url = `/clan/${clan.groupId}/vote`, el = h('div.clan-hoja.clan-votar'), body = h('div.clan-votar__cuerpo');
  let now = await ctx.api.get(url, { signal: ctx.signal });
  const mine = { shields: [...now.mine.shields], names: [...now.mine.names] };
  const steps = (n) => h('ol.clan-pasos', ['Votad', `Visto bueno de ${clan.teacher}`].map((text, i) => h('li', { class: { 'es-hecho': i < n, 'es-ahora': i === n }, aria: { current: i === n ? 'step' : null } }, h('i', i < n ? icon('check', { size: 18 }) : String(i + 1)), text)));
  const end = (mood, title, text, actions) => mount(body, steps(now.state === 'open' ? 0 : 1), h('div.clan-votar__fin', { tabindex: -1 }, guideEl({ guide: 'lumi', mood, size: 170, animated: true }), h('h2', title), h('p', text), h('div', actions)));
  const home = () => Button({ label: 'Volver a mi clan', size: 'lg', dataset: { act: 'listo' }, onClick: () => ctx.navigate('/clan') });

  function choose(kind, focus = true) {
    const { title, all, list, label, draw } = KINDS[kind], count = h('b'), last = kind === 'names', buttons = new Map();
    const next = Button({ label: last ? '¡Votar!' : 'Siguiente: el nombre', iconRight: last ? null : 'next', size: 'lg', shine: last, dataset: { act: last ? 'votar' : 'siguiente' }, onClick: () => (last ? send() : choose('names')) });
    const head = h('h2', { tabindex: -1 }, title), say = h('p.sr-only', { role: 'status' });
    function paint() {
      count.textContent = String(mine[kind].length);
      for (const [id, b] of buttons) { const on = mine[kind].includes(id); b.classList.toggle('es-este', on); b.setAttribute('aria-pressed', String(on)); b.querySelector('.clan-marca').hidden = !on; }
      next.setDisabled(last && !mine.names.length && !mine.shields.length);
    }
    function toggle(id) {
      const on = mine[kind].includes(id);
      if (!on && mine[kind].length >= MAX) { ctx.sfx.play('error'); toast(`Ya tienes ${MAX}. Quita uno para poner otro.`, { type: 'info', id: 'clan-voto' }); return; }
      ctx.sfx.play(on ? 'toggleOff' : 'toggleOn');
      mine[kind] = on ? mine[kind].filter((one) => one !== id) : [...mine[kind], id];
      paint(); say.textContent = `${mine[kind].length} de ${MAX}`;
    }
    for (const one of all) buttons.set(one.id, h('button', { type: 'button', aria: { label: label(one), pressed: 'false' }, dataset: { elegir: one.id }, 'on:click': () => toggle(one.id) }, draw(one), h('i.clan-marca', { hidden: true, aria: { hidden: 'true' } }, icon('check', { size: 22 }))));
    mount(body, steps(0), h('div.clan-votar__lado', h('span.clan-votar__cuenta', { aria: { hidden: 'true' } }, count, h('small', `de ${MAX}`)), h('div', head, h('p', 'Nadie ve lo que marcas. Gana lo que más guste a toda la clase.')), say),
      h(list, [...buttons.values()].map((b) => h('li', b))), h('div.clan-votar__pie', last ? Button({ label: 'Los escudos', icon: 'back', size: 'lg', variant: 'secondary', sound: 'back', dataset: { act: 'escudos' }, onClick: () => choose('shields') }) : null, next));
    paint();
    if (focus) { head.focus({ preventScroll: true }); window.scrollTo(0, 0); }
  }
  async function send() {
    try { now = await ctx.api.post(url, mine); } catch (e) {
      if (e?.code === 'vote_closed') { now = { ...now, state: 'closed' }; closed(true); return; }
      toast.error(ctx.api.messageOf(e), { id: 'clan' }); return;
    }
    ctx.sfx.play('unlock'); ctx.session.refresh(); thanks();
  }
  const thanks = () => end('celebrate', '¡Voto guardado!', `Cuando vote la clase, ${clan.teacher} le da el visto bueno. Hasta entonces puedes cambiarlo.`, [Button({ label: 'Cambiar mi voto', icon: 'editar', size: 'lg', variant: 'secondary', dataset: { act: 'cambiar' }, onClick: () => choose('shields') }), home()]);
  const closed = (late = false) => end('happy', 'La votación ha terminado', `${late ? 'Tu voto no ha llegado a tiempo. ' : ''}Falta el visto bueno de ${clan.teacher}. Muy pronto veréis vuestro escudo.`, [home()]);

  if (now.state === 'open') { if (mine.shields.length || mine.names.length) thanks(); else choose('shields', false); } else if (now.state === 'closed') closed();
  else end('happy', 'Ahora no hay votación', clan.named ? `Vuestro clan es ${clan.name}.` : `Cuando ${clan.teacher} la abra, votáis aquí el escudo y el nombre.`, [home()]);
  mount(el, Cabecera(env, '/clan/voto'), body);
  return { el };
}
