// TriviGalaxia — MIS CLASES · PROFE · cómo entran los alumnos: código, enlace, QR y «Proyectar».
//
//   JoinCard(ctx, group, { big, onOpenJoin, live })   tarjeta de la clase; `big`: aún no hay alumnos y es lo principal
//   projectCode(ctx, group, { live })                 código a pantalla completa para la pizarra
//   live: { count, subscribe(fn) → quitar }           cuántos alumnos hay, para ver cómo van entrando

import { h, fx, plural } from '/js/core/dom.js';
import { Button, Modal, Stage, glyph } from '/js/ui/index.js';
import { icon, lumiEl } from '/js/art/index.js';
import { qrSvg } from '/js/views/clase/qr.js';
import { CopyText, joinAddressParts, joinLink } from './profe-comun.js';

const codeTiles = (code, className) => h('span', { class: ['mcp-code', className], role: 'img', aria: { label: `Código ${[...code].join(' ')}` } }, [...code].map((c) => h('span.mcp-code__tile', c)));
const qrOf = (group) => qrSvg(joinLink(group.code), { title: `Código QR para entrar en la clase ${group.name}` });
const countText = (n) => (n ? `${plural(n, 'alumno', 'alumnos')} en la clase` : 'Esperando al primer alumno…');

/** Texto que cambia solo cuando entra alguien. */
function LiveCount(ctx, live, className) {
  const el = h('p', { class: ['mcp-live', className], role: 'status' }, h('i.mcp-live__dot'), h('span', countText(live.count)));
  const off = live.subscribe((n) => { el.lastChild.textContent = countText(n); fx.bump(el); ctx.sfx.play('pop'); });
  ctx.onCleanup(off);
  el.off = off;
  return el;
}

const opened = new Set();                             // clases con el código a la vista, mientras no se recargue
export function JoinCard(ctx, group, { big = false, onOpenJoin, live }) {
  const project = () => projectCode(ctx, group, { live });
  const locked = !group.joinOpen;
  const lockNote = locked ? h('p.mcp-join__locked', { role: 'status' }, icon('candado', { size: 22 }), h('span', 'La entrada está cerrada: ahora no puede unirse nadie.'),
    Button({ label: 'Abrir la entrada', size: 'sm', variant: 'secondary', dataset: { act: 'abrir-entrada' }, onClick: onOpenJoin })) : null;
  const copyCode = CopyText({ label: big ? 'Copiar código' : 'Copiar', done: '¡Copiado!', text: group.code, ariaLabel: 'Copiar el código', dataset: { act: 'copiar-codigo' } });
  const copyLink = CopyText({ label: big ? 'Copiar enlace' : 'Enlace', done: '¡Copiado!', text: joinLink(group.code), icon: 'compartir', ariaLabel: 'Copiar el enlace para unirse', dataset: { act: 'copiar-enlace' } });
  const projectBtn = Button({ label: 'Proyectar', icon: 'pantalla-completa', size: big ? 'md' : 'sm', variant: big ? 'primary' : 'secondary', dataset: { act: 'proyectar' }, onClick: project });

  if (!big) {
    const full = h('section.mcp-join.panel.panel--glass', { class: { 'is-locked': locked }, aria: { label: 'Código de la clase' } },
      h('button.mcp-join__qr', { type: 'button', aria: { label: 'Ver el código QR en grande' }, title: 'Ver en grande', 'on:click': () => { ctx.sfx.play('click'); project(); } }, qrOf(group)),
      h('div.mcp-join__code', h('span.mcp-join__label', 'Código para unirse'), codeTiles(group.code)),
      h('div.mcp-join__actions', copyCode, copyLink, projectBtn), locked ? null : lockNote);
    // Con gente en la clase, el código ya casi no hace falta: una línea que se abre al tocarla
    full.hidden = !opened.has(group.id);
    const line = h('button.mcp-codigo', { type: 'button', aria: { expanded: String(!full.hidden) }, dataset: { act: 'ver-codigo' }, 'on:click': () => { ctx.sfx.play('click'); full.hidden = !full.hidden; if (full.hidden) opened.delete(group.id); else opened.add(group.id); line.setAttribute('aria-expanded', String(!full.hidden)); } },
      h('span', 'Código ', h('b', { aria: { label: [...group.code].join(' ') } }, group.code)), glyph('down'));
    return h('div.mcp-codigos', line, lockNote, full);
  }
  const count = locked ? null : LiveCount(ctx, live);
  const stage = Stage({ tone: 'aurora', pad: 'lg', class: `mcp-start${locked ? ' is-locked' : ''}`, aria: { label: 'Cómo se unen tus alumnos' } },
    h('div.mcp-start__steps',
      h('div.mcp-start__cabeza', h('h2.mcp-start__title', 'Que entren tus alumnos'), Button({ label: 'Crear sus cuentas', icon: 'anadir', size: 'sm', variant: 'secondary', href: `#/adultos?seccion=cuentas&clase=${group.id}&crear=1`, title: '¿Aún no tienen cuenta? Créalas tú, todas de una vez', dataset: { act: 'crear-cuentas' } })),
      h('ol.mcp-start__list',
        h('li', h('span', 'Cada uno abre el juego ', h('b', 'con su cuenta'), ' y va a'), h('b.mcp-start__url', joinAddressParts())),
        h('li', h('span', 'Escribe este código:'), codeTiles(group.code, 'mcp-code--big')),
        h('li', h('span', 'Y aparecerá aquí, en la pestaña ', h('b', 'Alumnos'), '.'))),
      h('div.mcp-start__actions', projectBtn, copyCode, copyLink), lockNote),
    h('figure.mcp-start__qr', h('div.mcp-qr', qrOf(group)), h('figcaption', 'O con la cámara de la tableta'), count));
  stage.stop = () => count?.off();                     // al cambiar la tarjeta por otra
  return stage;
}

/** Código a pantalla completa (pantalla completa de verdad si el navegador deja; si no, ocupa toda la ventana). */
export function projectCode(ctx, group, { live }) {
  const count = LiveCount(ctx, live, 'mcp-proy__count');
  const dialog = Modal({
    ariaLabel: `Código para unirse a ${group.name}`, class: 'mcp-proy', sound: false,
    content: [
      h('h2.mcp-proy__title', h('span', 'Únete a la clase '), h('b', group.name)),
      h('div.mcp-proy__main',
        h('div.mcp-proy__steps',
          h('p.mcp-proy__step', h('span.mcp-proy__n', '1'), 'Entra con tu cuenta y ve a'),
          h('p.mcp-proy__url', joinAddressParts()),
          h('p.mcp-proy__step', h('span.mcp-proy__n', '2'), 'Escribe el código'),
          codeTiles(group.code, 'mcp-code--proy')),
        h('figure.mcp-proy__qr', h('div.mcp-qr', qrOf(group)), h('figcaption', 'o escanea esto con la cámara'))),
      h('div.mcp-proy__foot', h('span.mcp-proy__lumi', lumiEl({ size: null, mood: 'point', animated: true })), group.joinOpen ? count : h('p.mcp-live', icon('candado', { size: 26 }), 'La entrada está cerrada')),
    ],
    onClose: () => {
      count.off();
      document.removeEventListener('fullscreenchange', onChange);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    },
  });
  // Al salir de la pantalla completa (Escape lo gestiona el navegador) se cierra también el código.
  const onChange = () => { if (!document.fullscreenElement) dialog.close(); };
  dialog.open();
  dialog.backdrop.classList.add('mcp-proy-back');
  dialog.backdrop.requestFullscreen?.().then(() => document.addEventListener('fullscreenchange', onChange)).catch(() => { /* no se puede: basta con la ventana */ });
  return dialog;
}
