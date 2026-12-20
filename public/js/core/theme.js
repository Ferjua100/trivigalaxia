// TriviGalaxia — temas: aplica cualquier tema de THEMES (shared/catalog.js) cambiando
// variables CSS en :root. El fondo estelar escucha el evento 'tg:theme'.
//
//   import { applyTheme } from '/js/core/theme.js';
//   applyTheme('aurora');                // por id del catálogo
//   applyTheme(findItem('theme', id));   // o con la definición { id, colors: [fondo, medio, neb1, neb2, acento] }

import { THEMES } from '/shared/catalog.js';

/* ---------- utilidades de color (exportadas: útiles para planetas, marcos...) ---------- */
export function hexToRgb(hex) {
  let s = String(hex).trim().replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  const n = parseInt(s.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbToHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
/** Mezcla a con b (t = 0 → a, 1 → b). */
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
export const lighten = (c, t) => mix(c, '#ffffff', t);
export const darken = (c, t) => mix(c, '#000000', t);
export const rgba = (hex, a) => { const [r, g, b] = hexToRgb(hex); return `rgba(${r}, ${g}, ${b}, ${a})`; };
/** Luminancia relativa WCAG (0..1). */
export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
/** Color de texto legible sobre `bg`: tinta oscura teñida del propio color, o blanco. */
export const inkOn = (bg) => (luminance(bg) > 0.36 ? mix(darken(bg, 0.82), '#1d1747', 0.25) : '#ffffff');

let current = THEMES[0];

/** Tema aplicado ahora mismo ({ id, name, colors }). */
export const currentTheme = () => current;

/**
 * Aplica un tema. Acepta la definición del catálogo, su id, o un array de 5 colores.
 * Devuelve la definición aplicada. Lanza el evento window 'tg:theme' (detail = tema).
 */
export function applyTheme(themeDef) {
  let def = themeDef;
  if (typeof def === 'string') def = THEMES.find((t) => t.id === def);
  if (Array.isArray(def)) def = { id: 'custom', name: 'Personalizado', colors: def };
  if (!def?.colors || def.colors.length < 5) def = THEMES[0];
  const [deep, mid, neb1, neb2, accent] = def.colors;
  const st = document.documentElement.style;
  const set = (k, v) => st.setProperty(k, v);

  set('--bg-deep', deep);
  set('--bg-mid', mid);
  set('--neb-1', neb1);
  set('--neb-2', neb2);
  set('--accent', accent);
  // acento: cara clara, labio oscuro y tinta legible
  set('--accent-hi', lighten(accent, 0.42));
  set('--accent-lo', mix(darken(accent, 0.3), neb1, 0.08));
  set('--accent-ink', inkOn(accent));
  set('--accent-glow', rgba(accent, 0.45));
  set('--neb-1-hi', lighten(neb1, 0.32));
  set('--neb-1-lo', darken(neb1, 0.36));
  set('--neb-2-hi', lighten(neb2, 0.4));
  set('--neb-2-lo', darken(neb2, 0.38));
  // superficies: el fondo medio aclarado, translúcido (sin backdrop-filter: barato de pintar)
  const lift = luminance(mid) < 0.03 ? 0.16 : 0.09;
  set('--surface', rgba(mix(lighten(mid, lift), neb1, 0.1), 0.78));
  set('--surface-2', rgba(mix(lighten(mid, lift + 0.1), neb1, 0.16), 0.88));
  set('--surface-solid', mix(lighten(mid, lift * 0.6), deep, 0.18));
  set('--surface-sunk', rgba(darken(deep, 0.35), 0.58));
  // textos secundarios teñidos del tema, garantizando AA sobre el panel
  const panel = mix(lighten(mid, lift), neb1, 0.1);
  let dim = mix('#ffffff', mix(mid, neb1, 0.5), 0.24);
  for (let i = 0; i < 6 && contrast(dim, panel) < 5; i++) dim = lighten(dim, 0.2);
  set('--text-dim', dim);
  let mute = mix('#ffffff', mix(mid, neb1, 0.5), 0.42);
  for (let i = 0; i < 6 && contrast(mute, panel) < 3.6; i++) mute = lighten(mute, 0.2);
  set('--text-mute', mute);

  document.documentElement.dataset.theme = def.id;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', deep);
  current = def;
  window.dispatchEvent(new CustomEvent('tg:theme', { detail: def }));
  return def;
}
