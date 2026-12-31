// TriviGalaxia — zona de adultos · CUENTAS · «Tarjetas de acceso» (docs/CONTROL.md §1.5).
//
//   await openCards(ctx, zona, cuentas)    cuentas: [{ id, username, avatar, frame }] (como mucho MAX_CARDS)
//
//   1. Pregunta al servidor de quién se puede ver ya la contraseña y EXPLICA a quién se le va a cambiar y a quién no.
//   2. Al confirmar: POST /adults/accounts/passwords (al azar, solo a los que se han anunciado).
//   3. Hoja para imprimir y recortar, con 8 o 10 tarjetas por página. Al cerrarla no queda nada en la página.
//
// Si se corta la conexión a medias, volver a pedirlas no cambia dos veces a nadie: quien ya tiene una visible la conserva.

import { h, plural } from '/js/core/dom.js';
import { Button, Segmented, openModal, toast } from '/js/ui/index.js';
import { avatarEl, icon } from '/js/art/index.js';
import { printerIcon } from '/js/views/registro/codigo.js';
import { GAME_NAME } from '/shared/constants.js';

export const MAX_CARDS = 60;              // lo que admite el servidor en una sola petición
const CREATE_TIMEOUT = 180_000;           // calcular 60 contraseñas en un servidor modesto puede tardar
const PER_PAGE = [8, 10];
const LONG = 22;                          // a partir de aquí la letra de la contraseña es más pequeña

const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
const nameOf = (a) => a.alias ?? a.username;
const names = (list) => h('ul.adultos-cards__names', list.map((a) => h('li', avatarEl(a.avatar, { size: 26, frame: a.frame }), h('b', a.username), a.alias ? h('span', a.alias) : null)));
const isLocal = () => /^(localhost|127\.|\[::1\])/.test(location.hostname);

function Card(account) {
  const row = (label, value, className) => h('div.acceso__row', h('span.acceso__lbl', label), h('b', { class: ['acceso__val', className, { 'is-long': value.length > LONG }] }, value));
  return h('article.acceso',
    h('div.acceso__head', h('span', GAME_NAME), account.alias ? h('b', account.alias) : null),
    row('Entra en', location.host, 'acceso__val--web'),
    row('Usuario', account.username),
    row('Contraseña', account.password, 'acceso__val--pass'),
    h('p.acceso__foot', 'Guárdala bien y no se la enseñes a nadie.'));
}

/** Páginas con sus tarjetas: cada tarjeta va entera en una página. */
function Pages(accounts, perPage) {
  const pages = [];
  for (let i = 0; i < accounts.length; i += perPage) pages.push(h('div', { class: ['acceso-page', `acceso-page--${perPage}`] }, accounts.slice(i, i + perPage).map(Card)));
  return pages;
}

/** Abre las tarjetas de esas cuentas. Resuelve true si se ha cambiado alguna contraseña (hay que recargar la lista). */
export async function openCards(ctx, z, chosen) {
  const byId = new Map(chosen.map((a) => [a.id, a]));
  const view = () => z.adult.post('/adults/accounts/passwords/view', { userIds: [...byId.keys()] });
  const known = (id) => byId.get(id);
  let changed = false, busy = false;

  const m = openModal({ title: 'Tarjetas de acceso', size: 'xl', align: 'left', class: 'adultos-cards', content: h('p', { role: 'status' }, 'Mirando qué contraseñas se pueden ver…'), dismissible: true });
  const stopWatching = z.adult.onChange(() => { if (!z.adult.active) m.close(); });   // sesión de adulto caducada: fuera de la pantalla
  const closeBtn = (label = 'Cancelar') => Button({ label, variant: 'ghost', onClick: () => m.close() });
  const problem = (e, retry) => {
    if (e?.name === 'AbortError' || !m.isOpen) return;
    m.setContent(h('p.adultos-cards__error', { role: 'alert' }, icon('info', { size: 24 }), h('span', e?.isNetwork
      ? 'Se ha cortado la conexión. Vuelve a intentarlo: si a alguien ya se le ha puesto la contraseña nueva, no se le cambiará otra vez.' : ctx.api.messageOf(e))));
    m.setActions([closeBtn(), Button({ label: 'Reintentar', icon: 'recargar', onClick: retry })]);
  };

  /* ---------------- 1. a quién se le cambia y a quién no ---------------- */
  async function explain() {
    let now;
    try { now = await view(); } catch (e) { problem(e, explain); return; }
    if (!m.isOpen) return;
    const of = (...reasons) => now.unavailable.filter((u) => reasons.includes(u.reason)).map((u) => known(u.id));
    const change = of('own', 'unreadable'), out = of('protected_account', 'not_found');
    const keep = now.accounts.map((a) => ({ ...known(a.id), alias: a.alias }));
    if (!change.length && keep.length && !out.length) { sheet(now); return; }                    // nada que cambiar: directamente la hoja
    m.setContent(h('div.adultos-cards__ask',
      change.length ? h('section.adultos-cards__group.is-change',
        h('h3', icon('candado', { size: 26 }), h('span', `Se ${change.length === 1 ? 'cambiará 1 contraseña' : `cambiarán ${change.length} contraseñas`}`)),
        h('p', `${change.length === 1 ? 'La eligió el alumno y no se puede ver, así que se le' : 'Las eligieron los alumnos y no se pueden ver, así que se les'} pondrá una nueva al azar. `, h('b', 'La de ahora dejará de valer y se cerrarán sus sesiones'), ': si alguien está jugando, se le cortará la partida.'),
        names(change)) : null,
      keep.length ? h('section.adultos-cards__group',
        h('h3', icon('check', { size: 26 }), h('span', `A ${plural(keep.length, 'alumno', 'alumnos')} no se ${keep.length === 1 ? 'le' : 'les'} cambia`)),
        h('p', `${keep.length === 1 ? 'Ya tiene una puesta' : 'Ya tienen una puesta'} desde aquí, que se puede ver: su tarjeta sale con esa.`), names(keep)) : null,
      out.length ? h('section.adultos-cards__group',
        h('h3', icon('info', { size: 26 }), h('span', 'Sin tarjeta')),
        h('p', 'Son cuentas de profe o de administración, o ya no existen.'), names(out)) : null,
      h('p.adultos-note', icon('escudo', { size: 20 }), h('span', 'Las contraseñas de las tarjetas se guardan cifradas en este juego, para que las puedas volver a ver. Si un alumno la cambia en Ajustes, dejarás de verla.'))));
    m.setActions([closeBtn(), change.length
      ? Button({ label: `Cambiar ${plural(change.length, 'contraseña', 'contraseñas')}`, icon: 'candado', dataset: { act: 'crear-tarjetas' }, onClick: () => create(change) })
      : keep.length ? Button({ label: 'Ver las tarjetas', dataset: { act: 'ver-tarjetas' }, onClick: () => sheet(now) }) : null].filter(Boolean));
  }

  /* ---------------- 2. crear las que faltan ---------------- */
  async function create(change) {
    if (busy) return;
    busy = true;
    m.setContent(h('p.adultos-cards__wait', { role: 'status' }, h('span.spinner', { aria: { hidden: 'true' } }), h('span', `Preparando ${plural(change.length, 'contraseña', 'contraseñas')}. Puede tardar un poco.`)));
    m.setActions([]);
    try {
      changed = true;                                       // aunque se corte: algunas pueden estar cambiadas
      const report = await z.adult.post('/adults/accounts/passwords', { userIds: change.map((a) => a.id) }, { timeout: CREATE_TIMEOUT });
      const res = await view();
      if (report.created.length) ctx.sfx.play('correct');
      sheet(res);
    } catch (e) { problem(e, explain); } finally { busy = false; }
  }

  /* ---------------- 3. la hoja ---------------- */
  const root = document.documentElement;
  const paper = h('div.adultos-print');                     // la copia que se imprime: cuelga de <body> mientras la hoja está abierta
  function sheet(res) {
    if (!m.isOpen) return;
    const accounts = res.accounts.sort((a, b) => collator.compare(nameOf(a), nameOf(b)));
    const missing = res.unavailable.map((u) => known(u.id)).filter(Boolean);
    if (!accounts.length) {
      m.setContent(h('p.adultos-cards__error', { role: 'alert' }, icon('info', { size: 24 }), h('span', 'No se ha podido preparar ninguna tarjeta.')));
      m.setActions([closeBtn('Cerrar'), Button({ label: 'Reintentar', icon: 'recargar', onClick: explain })]);
      return;
    }
    const preview = h('div.adultos-cards__preview', { tabindex: '0', role: 'region', aria: { label: 'Tarjetas' } });
    const paint = (perPage) => { preview.replaceChildren(...Pages(accounts, perPage)); paper.replaceChildren(...Pages(accounts, perPage)); };
    paint(PER_PAGE[0]);
    document.body.append(paper);
    root.classList.add('adultos-printing');
    m.setTitle(plural(accounts.length, 'tarjeta de acceso', 'tarjetas de acceso'));
    m.setContent(h('div.adultos-cards__sheet',
      h('div.adultos-cards__tools',
        h('p', 'Imprime la hoja y recorta por las líneas. En blanco y negro se ve igual de bien.'),
        Segmented({ size: 'sm', label: 'Tarjetas por página', value: PER_PAGE[0], options: PER_PAGE.map((n) => ({ value: n, label: `${n} por hoja` })), onChange: paint })),
      missing.length ? h('p.adultos-cards__error', { role: 'alert' }, icon('info', { size: 24 }), h('span', 'Sin tarjeta: ', h('b', missing.map((a) => a.username).join(', ')), '. No se le ha podido poner una contraseña que se pueda ver, o la acaba de cambiar. Vuelve a pedir las tarjetas si la necesitas.')) : null,
      isLocal() ? h('p.adultos-cards__error', icon('info', { size: 24 }), h('span', h('b', `«${location.host}» solo funciona en este ordenador. `), 'Abre el juego con la dirección que usan los alumnos antes de imprimir, y saldrá esa.')) : null,
      preview));
    m.setActions([closeBtn('Cerrar'), Button({ label: 'Imprimir', icon: printerIcon(), dataset: { act: 'imprimir-tarjetas' }, onClick: () => { try { window.print(); } catch { toast.warn('Este navegador no puede imprimir desde aquí.', { id: 'adultos-cuentas' }); } } })]);
  }

  explain();
  await m.closed;
  stopWatching();
  root.classList.remove('adultos-printing');
  paper.remove();
  paper.replaceChildren();
  m.setContent();
  return changed;
}
