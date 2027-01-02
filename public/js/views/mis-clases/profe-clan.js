// TriviGalaxia — MIS CLASES · PROFE · pestaña «Clan» (docs/CLAN.md §11): el clan de ESTA clase. Nace apagado: hasta que se crea aquí, los alumnos no ven nada.
//
//   ClanTab({ ctx, id, S })  → { el, load() }      GET /api/groups/:id/clan. Se carga al abrir la pestaña
//
// De momento: crearlo, encenderlo y apagarlo. El chat (horario, mensajes, quejas, quién escribe), cuando esté.
import { h, mount } from '/js/core/dom.js';
import { Button, SkeletonRows, confirmDialog } from '/js/ui/index.js';
import { escudoEl } from '/js/art/clan/escudo.js';
import { actionFailed, failBox } from './profe-comun.js';

export function ClanTab({ ctx, id }) {
  const el = h('div.mcp-tab.mcp-clan', SkeletonRows({ rows: 3 }));
  const url = `/groups/${id}/clan`;
  let data = null;

  async function send(method, body) {
    try { data = await ctx.api[method](url, body); } catch (e) { actionFailed(ctx, e); return; }
    paint();
  }
  const turnOff = async () => { if (await confirmDialog({ title: '¿Apagar el clan?', message: 'Tus alumnos dejarán de verlo. Lo que tiene se guarda, y sigue igual cuando lo enciendas.', confirmLabel: 'Apagar', cancelLabel: 'Dejarlo' })) send('patch', { enabled: false }); };
  function paint() {
    const { allOn, ready, on, clan } = data;
    if (!allOn) { mount(el, h('p', 'Los clanes de clase están apagados para todos en el Panel del profe.')); return; }
    if (!ready) {
      mount(el, h('p', 'Un clan para toda la clase, con su escudo: suben de nivel juntos jugando a cualquier juego. Está apagado, y tus alumnos no ven nada hasta que lo crees.'),
        Button({ label: 'Crear el clan de la clase', icon: 'mas', dataset: { act: 'clan-crear' }, onClick: () => send('post', {}) }));
      return;
    }
    mount(el, h('div.mcp-clan__cabecera', { class: { 'es-apagado': !on } }, escudoEl(clan.shield, { level: clan.level, size: 72 }), h('div', h('h2', clan.name), h('p', on ? `Nivel ${clan.level}` : 'Apagado: tus alumnos no lo ven.'))),
      on ? Button({ label: 'Apagar el clan', variant: 'ghost', size: 'sm', dataset: { act: 'clan-apagar' }, onClick: turnOff }) : Button({ label: 'Encender el clan', dataset: { act: 'clan-encender' }, onClick: () => send('patch', { enabled: true }) }));
  }
  async function load() {
    try { data = await ctx.api.get(url, { signal: ctx.signal }); } catch (e) { if (e?.name !== 'AbortError') mount(el, failBox(ctx, e, load)); return; }
    paint();
  }
  return { el, load };
}
