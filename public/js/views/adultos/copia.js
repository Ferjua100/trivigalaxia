// TriviGalaxia — zona de adultos · COPIA DE SEGURIDAD (docs/AULA.md §1, docs/API.md §17.3). Solo cuentas de profe.
//
//   const copia = CopiaSeguridad(ctx, zona);   (.load() al mostrarla)
//
//   Descargar copia   POST /adults/backup { password }     contraseña de adultos en un diálogo → el servidor la prepara
//                     GET  /adults/backup/job/:id          cada segundo: preparing → ready → downloading → done
//                     GET  /adults/backup/file/:ticket     lo abre el navegador como cualquier descarga (enlace de un solo uso)
//
// La descarga no pasa por la memoria de la página: con muchas fotos son cientos de MB y una tableta no podría con ellos.

import { h, fx } from '/js/core/dom.js';
import { Button, Panel, openModal, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { Facts, SaveNote, SecHead, failBox, fmtWhen, loadingBox } from './comun.js';
import { AdultPasswordField, attemptsText, lockReason, waitText } from './entrada.js';

const POLL_MS = 1000;
const MANUAL_AFTER_MS = 4000;      // si el navegador no arranca la descarga solo (algunos piden un toque), sale un botón
const LOST_AFTER_MS = 60_000;      // sin poder preguntar cómo va durante este rato: se deja de esperar

const megas = (bytes) => `${Math.max(0.1, (bytes || 0) / 1048576).toLocaleString('es-ES', { maximumFractionDigits: 1 })} MB`;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function CopiaSeguridad(ctx, z) {
  const body = h('div.adultos-sec__body');
  const el = h('section.adultos-sec', SecHead({ icon: 'descargar', title: 'Copia de seguridad', text: 'Guarda en tu ordenador una copia de todo el juego, por si algún día hay que recuperarlo.' }), body);
  const last = h('p.adultos-muted', { dataset: { ultima: '' } });
  const note = SaveNote();
  const manual = h('div.adultos-copia__manual', { hidden: true });
  const main = Button({ label: 'Descargar copia', icon: 'descargar', size: 'lg', dataset: { act: 'descargar-copia' }, onClick: () => { askPassword(); } });
  let running = false, painted = false;

  el.load = async () => {
    if (running) return;
    if (!painted) body.replaceChildren(loadingBox(3, { label: 'Cargando la copia de seguridad' }));
    try {
      const st = await z.adult.get('/adults/backup');
      if (!painted) paint();
      showLast(st.last);
      main.setDisabled(!st.available);
      if (!st.available) note.info('Este servidor no guarda los datos en un disco, así que no hay nada que copiar.');
      if (st.job && !running) follow(st.job);
    } catch (e) {
      if (e?.name === 'AbortError' || ctx.api.is(e, 'unauthorized')) return;
      if (!painted) body.replaceChildren(failBox(ctx, e, el.load, { title: ctx.api.is(e, 'teacher_required') ? 'Esta parte es solo para cuentas de profe' : undefined }));
    }
  };

  function showLast(info) {
    last.replaceChildren(...(info ? ['Última copia descargada: ', h('b', fmtWhen(info.at)), info.bytes ? ` (${megas(info.bytes)}).` : '.'] : ['Todavía no has descargado ninguna.']));
  }

  function paint() {
    painted = true;
    const panel = Panel({ pad: 'md', class: 'adultos-copia' },
      h('div.adultos-callout.adultos-callout--warn', { role: 'note' }, icon('candado', { size: 24 }),
        h('p', h('b', 'El archivo lleva los datos de todos los alumnos.'), ' Guárdalo en un sitio privado, como un USB tuyo o tu ordenador con contraseña. No lo envíes por correo ni lo dejes en un ordenador compartido.')),
      h('div.adultos-copia__go', main, last), note, manual,
      h('p.adultos-muted', 'Se puede hacer con gente jugando. Descarga una de vez en cuando (por ejemplo, cada mes) y siempre antes de actualizar el juego, y borra las viejas cuando ya no te hagan falta.'));
    const facts = Panel({ pad: 'md', title: 'Qué lleva la copia', icon: 'info' }, Facts([
      { icon: 'mochila', title: 'Todo el juego', text: 'Cuentas, progreso, monedas, clases, deberes, informes y paquetes de los profes con sus fotos y sus sonidos.' },
      { icon: 'candado', title: 'Las contraseñas, protegidas', text: 'Van cifradas y la clave para volver a ver las de «Cuentas» no está en el archivo. Aun así, cuídalo: las contraseñas fáciles se pueden acabar adivinando.' },
      { icon: 'salir', title: 'Sin sesiones abiertas', text: 'Si se recupera la copia, todos vuelven a entrar con la contraseña que tenían ese día.' },
      { icon: 'recargar', title: 'Cómo se recupera', text: 'No se puede desde aquí, por seguridad. Lo hace quien gestiona el servidor, con los pasos de la guía de instalación (docs/DEPLOY.md, apartado 9.1).' },
    ], { class: 'adultos-facts--compact' }));
    body.replaceChildren(h('div.adultos-stack', panel, facts));
    fx.stagger([panel, facts], { step: 60 });
  }

  /** Pide la contraseña de adultos y empieza la copia. */
  function askPassword() {
    if (running) return;
    let busy = false;
    const field = AdultPasswordField({ hint: 'Se pide otra vez porque el archivo lleva los datos de todos.', onEnter: () => go.press() });
    const go = Button({
      label: 'Descargar', icon: 'descargar', dataset: { act: 'confirmar-copia' },
      onClick: async () => {
        if (busy) return;
        if (!field.value.trim()) { field.setError('Escribe la contraseña de adultos.'); field.focus(); return; }
        busy = true;
        try {
          const { job } = await z.adult.post('/adults/backup', { password: field.value }, { silent429: true });
          m.close(true);
          follow(job);
        } catch (e) {
          if (e?.name === 'AbortError') return;
          const d = e.details ?? {};
          if (d.reason === 'wrong_adult_password') { field.value = ''; field.setError(`No es la contraseña de adultos.${attemptsText(d.attemptsLeft)}`); }
          else if (d.reason === 'adult_password_locked') field.setError(`${lockReason(d.scope)}${waitText(d)}`);
          else field.setError(`${ctx.api.messageOf(e)}${waitText(d)}`);
          field.focus();
        } finally { busy = false; }
      },
    });
    const m = openModal({
      title: 'Descargar copia de seguridad', size: 'sm', align: 'left', class: 'adultos-copia-modal',
      content: [h('p.adultos-muted', 'Escribe la contraseña de adultos para descargar la copia.'), field],
      actions: [Button({ label: 'Cancelar', variant: 'ghost', onClick: () => m.close(false) }), go],
    });
    queueMicrotask(() => field.focus());
  }

  /** Descarga normal del navegador. El enlace solo vale una vez. */
  function save(job) {
    const a = h('a', { href: job.downloadUrl, download: job.name, hidden: true });
    document.body.append(a); a.click(); a.remove();
  }
  function offerManual(job) {
    if (!manual.hidden) return;
    manual.replaceChildren(h('p.adultos-muted', 'La copia está lista. Si la descarga no empieza sola, pulsa aquí:'),
      Button({ label: 'Guardar el archivo', icon: 'descargar', variant: 'secondary', dataset: { act: 'guardar-copia' }, onClick: () => save(job) }));
    manual.hidden = false;
  }

  /** Sigue una copia hasta el final (o hasta que se sale de la zona). */
  async function follow(job) {
    if (running) return;
    running = true; main.setLoading(true); manual.hidden = true;   // «cargando» y no desactivado: así no pierde el foco
    let readyAt = 0, seenAt = Date.now();
    try {
      for (;;) {
        if (job.state === 'preparing') note.saving('Preparando la copia… Puede tardar un poco. No salgas de la Zona de adultos.');
        else if (job.state === 'ready') {
          if (!readyAt) { readyAt = Date.now(); note.saving(`Copia lista (${megas(job.bytes)}). Empezando la descarga…`); save(job); }
          else if (Date.now() - readyAt > MANUAL_AFTER_MS) offerManual(job);
        } else if (job.state === 'downloading') { manual.hidden = true; note.saving(`Descargando ${megas(job.bytes)}… No apagues el ordenador hasta que termine.`); }
        else break;
        await pause(POLL_MS);
        try {
          const res = await ctx.api.get(`/adults/backup/job/${job.id}`, { signal: ctx.signal, retries: 0 });
          job = res.job; seenAt = Date.now();
          if (job.state === 'done') showLast(res.last);
        } catch (e) {
          if (!e.isNetwork || Date.now() - seenAt > LOST_AFTER_MS) throw e;   // un corte breve de la wifi no estropea nada
        }
      }
      if (job.state === 'done') {
        note.ok(`Copia enviada: ${job.name}. Comprueba que está en la carpeta de descargas y guárdala en un sitio privado.`);
        ctx.sfx.play('unlock');
        toast.success('Copia de seguridad descargada.', { id: 'adultos-copia' });
      } else if (job.state === 'cut') note.error('La descarga se ha cortado y ese archivo no sirve: bórralo y descarga otra copia.');
      else if (job.state === 'expired') note.error(job.error?.message ?? 'Ha pasado demasiado tiempo sin guardar el archivo y la copia se ha borrado. Descarga otra.');
      else note.error(job.error?.message ?? 'No se ha podido hacer la copia. Vuelve a intentarlo.');
    } catch (e) {
      if (e?.name === 'AbortError') return;
      note.error(ctx.api.is(e, 'not_found') ? 'La copia se ha interrumpido (puede que el juego se haya reiniciado). Descarga otra.' : ctx.api.messageOf(e));
    } finally {
      running = false; main.setLoading(false); manual.hidden = true;
    }
  }

  return el;
}
