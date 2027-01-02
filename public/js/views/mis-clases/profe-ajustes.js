// TriviGalaxia — MIS CLASES · PROFE · pestaña «Ajustes»: nombre, curso y color; entrada y código; privacidad; borrar.

import { h, mount, plural } from '/js/core/dom.js';
import { Button, Panel, Switch, confirmDialog, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { porRevisar } from './avisos.js';
import { actionFailed, classForm } from './profe-comun.js';
import { HomeworkSettings } from './mandar/curso.js';

export function SettingsTab({ ctx, id, S, patchGroup, groupChanged, homeworkChanged }) {
  let dirty = false, form = null;
  const homework = HomeworkSettings({ ctx, id, S, onDeleted: homeworkChanged });       // fiestas, lo que no habéis dado y borrar los del curso
  homework.load();

  const saveBtn = Button({ label: 'Guardar cambios', icon: 'check', disabled: true, dataset: { act: 'guardar' }, onClick: save });
  function setDirty(value) { dirty = value; saveBtn.setDisabled(!value); }
  async function save() {
    if (!form.check()) return;
    setDirty(false);
    try {
      await patchGroup(form.values(), { quiet: true });
      toast.success('Cambios guardados.', { id: 'mcp-guardar' });
    } catch (e) {
      setDirty(true);
      if (e.details?.field === 'name') { form.nameField.setError(e.message); form.nameField.focus(); } else actionFailed(ctx, e);
    }
  }

  async function newCode() {
    if (!await confirmDialog({ title: '¿Cambiar el código?', message: `El código ${S.group.code} y su QR dejarán de valer. Los alumnos que ya están en la clase siguen dentro.`, confirmLabel: 'Cambiar', cancelLabel: 'Cancelar' })) return;
    try {
      S.group = (await ctx.api.post(`/groups/${id}/code`)).group;
      groupChanged();
      toast.success(`Código nuevo: ${S.group.code}`, { icon: 'sala', id: 'mcp-codigo' });
    } catch (e) { actionFailed(ctx, e); }
  }

  async function remove() {
    const lost = [S.members.length ? plural(S.members.length, 'alumno', 'alumnos') : null, S.homework.length ? `${S.homework.length} deberes con sus resultados` : null].filter(Boolean).join(' y ');
    const avisos = porRevisar({ ...S.alerts, waiting: 0, clan: S.clanNotes ?? 0 });
    const ok = await confirmDialog({
      title: `¿Borrar «${S.group.name}»?`, danger: true, confirmLabel: 'Borrar la clase', cancelLabel: 'Cancelar',
      message: `${avisos ? `${avisos}. Míralo antes: si borras la clase, ya no podrás verlo. ` : ''}${lost ? `Tiene ${lost}. ` : ''}Se borrará para siempre. ${S.group.clan ? 'También se borran su clan y su chat. ' : ''}Las cuentas de los alumnos y lo que han ganado no cambian. Si quieres guardar los datos, descarga antes los CSV.`,
    });
    if (!ok) return;
    try {
      await ctx.api.del(`/groups/${id}`);
      toast.success('Clase borrada.', { icon: 'borrar', id: 'mcp-borrar' });
      ctx.navigate('/mis-clases', { replace: true });
    } catch (e) { actionFailed(ctx, e); }
  }

  /* La entrada y el código se crean una vez y se ponen al día en el sitio, para no perder el foco del teclado. */
  const formBox = h('div.mcp-settings__form');
  const joinSwitch = Switch({ label: 'Pueden entrar alumnos nuevos', sub: 'Ciérrala cuando ya estén todos.', onChange: (joinOpen) => patchGroup({ joinOpen }) });
  const codeText = h('b.mcp-settings__code');
  const el = h('div.mcp-tab.mcp-settings',
    Panel({ pad: 'sm', title: 'La clase', icon: 'editar', class: 'mcp-panel' }, formBox, h('div.mcp-settings__row', saveBtn)),
    h('div.mcp-settings__side',
      Panel({ pad: 'sm', title: 'Entrada', icon: 'sala', class: 'mcp-panel' },
        joinSwitch,
        h('div.mcp-settings__row', h('span', 'Código actual: ', codeText), Button({ label: 'Cambiar el código', icon: 'recargar', size: 'sm', variant: 'secondary', dataset: { act: 'codigo' }, onClick: newCode }))),
      Panel({ pad: 'sm', title: 'Qué ve cada uno', icon: 'escudo', class: 'mcp-panel' },
        h('ul.mcp-privacy',
          h('li', icon('ojo', { size: 22 }), h('span', h('b', 'Tú: '), 'su apodo, cuándo juega, sus aciertos por tema y sus deberes, desde que entra en la clase.')),
          h('li', icon('ojo-off', { size: 22 }), h('span', h('b', 'Los alumnos: '), 'solo lo suyo. En el clan ven el apodo y el avatar de sus compañeros. Nunca sus resultados ni el «nombre en clase».')))),
      homework.nodes,
      Panel({ pad: 'sm', title: 'Borrar la clase', icon: 'borrar', class: 'mcp-panel' },
        h('p.mcp-settings__text', 'Se borran la clase, sus deberes, sus resultados, su clan y su chat.'),
        h('div.mcp-settings__row', Button({ label: 'Borrar la clase', icon: 'borrar', variant: 'danger', size: 'sm', dataset: { act: 'borrar' }, onClick: remove })))));

  /** Pone los datos de la clase (si hay cambios sin guardar, el formulario no se toca). */
  function refresh() {
    joinSwitch.setChecked(S.group.joinOpen);
    codeText.textContent = S.group.code;
    if (dirty) return;
    form = classForm({ group: S.group, onChange: () => setDirty(true), onEnter: () => saveBtn.press() });
    mount(formBox, form.nodes);
  }
  return { el, refresh };
}
