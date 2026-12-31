// TriviGalaxia — tarjeta del CÓDIGO DE RECUPERACIÓN (se enseña una sola vez: registro, recuperación, zona de adultos).
//
//   import { RecoveryCode } from '/js/views/registro/codigo.js';       // + await useCss('/css/views/registro.css')
//   const tarjeta = RecoveryCode({ code: 'PERLA-MAR-4653', username: 'Luna_7', onConfirm: (ok) => ... });
//   tarjeta.confirmed        // ¿ha marcado «Lo he guardado»?
//   tarjeta.nudge()          // recuerda con suavidad que falta marcar la casilla (devuelve false)
//
// Grande y legible, con «Copiar», «Descargar» (archivo .txt generado aquí) e «Imprimir» (hoja limpia solo con el código).

import { h, s, fx } from '../../core/dom.js';
import { sfx } from '../../audio/sfx.js';
import { Button, toast } from '../../ui/index.js';
import { glyph, artIcon } from '../../ui/glyphs.js';
import { GAME_NAME } from '/shared/constants.js';

/** Icono de impresora con el estilo del arte (no hay uno en icon()). */
export const printerIcon = () => {
  const line = { stroke: '#2B3A8C', 'stroke-width': 1.7, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
  return s('svg', { viewBox: '0 0 24 24', class: 'tg-art tga-icon icon-art', attrs: { 'aria-hidden': 'true' } },
    s('rect', { x: 6.6, y: 2.8, width: 10.8, height: 6.4, rx: 1.3, fill: '#FFFFFF', ...line }),
    s('rect', { x: 2.9, y: 8.2, width: 18.2, height: 9.4, rx: 2.6, fill: '#8EC5FF', ...line }),
    s('rect', { x: 6.6, y: 13.6, width: 10.8, height: 7.6, rx: 1.3, fill: '#FFFFFF', ...line }),
    s('path', { d: 'M9.2 16.6h5.6M9.2 18.8h3.6', fill: 'none', ...line, 'stroke-width': 1.3 }),
    s('circle', { cx: 17.6, cy: 11.2, r: 1.05, fill: '#FFD166' }));
};

const hoy = () => new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

/** Texto del archivo que se descarga. */
export function recoveryFileText({ code, username }) {
  return [
    `${GAME_NAME} — Código de recuperación`,
    '=====================================',
    '',
    `Apodo: ${username}`,
    `Código de recuperación: ${code}`,
    `Fecha: ${hoy()}`,
    '',
    '¿Para qué sirve?',
    'Si algún día olvidas tu contraseña, con este código podrás poner una nueva',
    'desde «He olvidado mi contraseña».',
    '',
    'Guárdalo en un lugar seguro y no se lo enseñes a nadie.',
    'Cada código vale una sola vez: al usarlo, el juego te dará otro nuevo.',
    '',
  ].join('\r\n');
}

async function copyText(text) {
  try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; } } catch { /* sin permiso: plan B */ }
  try {
    const ta = h('textarea', { style: { position: 'fixed', left: '-99rem', top: '0' }, attrs: { readonly: '', 'aria-hidden': 'true', tabindex: '-1' } });
    ta.value = text; document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove();
    return ok;
  } catch { return false; }
}

function downloadText(filename, text) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/plain;charset=utf-8' }));
  const a = h('a', { href: url, download: filename, style: { display: 'none' } });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function printSheet({ code, username }) {
  const sheet = h('div.registro-print',
    h('h1', `${GAME_NAME} — Código de recuperación`),
    h('p', 'Apodo: ', h('b', username)),
    h('div.registro-print__code', code),
    h('p', 'Si algún día olvidas tu contraseña, con este código podrás poner una nueva desde «He olvidado mi contraseña».'),
    h('p', 'Guárdalo en un lugar seguro y no se lo enseñes a nadie. Cada código vale una sola vez: al usarlo, el juego te dará otro nuevo.'),
    h('p', `Fecha: ${hoy()}`));
  const root = document.documentElement;
  const done = () => { root.classList.remove('registro-printing'); sheet.remove(); window.removeEventListener('afterprint', done); };
  document.body.appendChild(sheet);
  root.classList.add('registro-printing');
  window.addEventListener('afterprint', done);
  try { window.print(); } catch { /* sin impresora */ }
  setTimeout(done, 60000);       // por si el navegador no avisa con «afterprint»
}

/**
 * @param {{ code: string, username: string, onConfirm?: (marcado: boolean) => void, checkLabel?: string }} o
 */
export function RecoveryCode(o = {}) {
  const code = String(o.code ?? '');
  const username = String(o.username ?? '');
  const parts = code.split('-');

  const value = h('div.registro-code__value', { aria: { label: `Código: ${parts.join(', ')}` } },
    parts.flatMap((p, i) => [
      i ? h('span.registro-code__sep', { aria: { hidden: 'true' } }, '-') : null,
      h('span', { class: ['registro-code__part', /^\d+$/.test(p) && 'registro-code__part--num'], aria: { hidden: 'true' } }, p),
    ]));
  const ticket = h('div.registro-code__ticket',
    h('span.registro-code__label', 'Tu código de recuperación'),
    value,
    h('span.registro-code__who', 'Jugador: ', h('b', username)));

  const copiar = Button({
    label: 'Copiar', icon: 'copiar', variant: 'secondary', sound: false,
    onClick: async () => {
      if (await copyText(code)) { sfx.play('pop'); copiar.setLabel('¡Copiado!'); fx.bump(value); setTimeout(() => copiar.setLabel('Copiar'), 2200); }
      else toast.warn('No se ha podido copiar. Apúntalo en un papel.', { id: 'codigo' });
    },
  });
  const descargar = Button({
    label: 'Descargar', icon: 'descargar', variant: 'secondary',
    onClick: () => {
      try { downloadText(`multigalaxia-codigo-${username.replace(/[^\wñÑáéíóúÁÉÍÓÚüÜ-]/g, '_')}.txt`, recoveryFileText({ code, username })); toast.success('Código descargado. Guarda bien el archivo.', { id: 'codigo', duration: 2600 }); }
      catch { toast.warn('No se ha podido descargar. Apúntalo en un papel.', { id: 'codigo' }); }
    },
  });
  const imprimir = Button({ label: 'Imprimir', icon: printerIcon(), variant: 'secondary', onClick: () => printSheet({ code, username }) });

  const input = h('input', { type: 'checkbox' });
  const hint = h('div.registro-check__hint', { role: 'status' });
  const check = h('label.registro-check', input, h('span.registro-check__box', glyph('check')), h('span', o.checkLabel ?? 'Lo he guardado en un lugar seguro'));
  input.addEventListener('change', () => {
    sfx.play(input.checked ? 'toggleOn' : 'toggleOff');
    check.classList.remove('is-missing'); hint.textContent = '';
    o.onConfirm?.(input.checked);
  });

  const el = h('div.registro-code',
    ticket,
    h('div.registro-code__actions', { role: 'group', aria: { label: 'Guardar el código' } }, copiar, descargar, imprimir),
    h('p.registro-code__why', artIcon('info'),
      h('span', 'Si algún día ', h('b', 'olvidas tu contraseña'), ', con este código podrás poner una nueva. ', h('b', 'Solo se enseña esta vez'), ': apúntalo o pide ayuda a una persona adulta.')),
    check, hint);

  Object.defineProperty(el, 'confirmed', { get: () => input.checked });
  el.nudge = () => {
    check.classList.add('is-missing'); hint.textContent = 'Antes de seguir, guarda tu código y marca la casilla.';
    sfx.play('error'); fx.wiggle(check); input.focus();
    return false;
  };
  el.checkbox = input; el.ticket = ticket;
  return el;
}
