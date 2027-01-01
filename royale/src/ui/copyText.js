// Copiar al portapapeles con aviso (Zona del profesor). Funciona también con el archivo abierto con doble clic.
export function copyText(ctx, text) {
  ctx.audio?.play?.('click');
  const ok = () => ctx.ui.toast?.show('Copiado', { icon: '📋', type: 'success' });
  // Plan B (archivo abierto con doble clic, sin permiso de portapapeles): copiar con un cuadro de texto oculto.
  const fallback = () => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta); ta.select();
      const done = document.execCommand('copy'); ta.remove();
      if (done) ok(); else ctx.ui.toast?.show('Selecciónalo y cópialo a mano (Ctrl+C)', { icon: '📋' });
    } catch { ctx.ui.toast?.show('Selecciónalo y cópialo a mano (Ctrl+C)', { icon: '📋' }); }
  };
  try { navigator.clipboard.writeText(text).then(ok, fallback); } catch { fallback(); }
}
