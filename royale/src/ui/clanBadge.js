// Escudos de clan (design/clans/ARCHITECTURE.md §9): 12 diseños originales dibujados en SVG (forma + colores + símbolo).
// Sin imágenes ni arte de terceros. clanBadgeSvg(id, content) → texto SVG (puro, se prueba sin DOM);
// clanBadge(id, content, size) → elemento <span> con el SVG dentro.

const SHAPES = {
  shield: 'M32 3 L58 11 V30 C58 46 46 56 32 61 C18 56 6 46 6 30 V11 Z',
  circle: 'M32 4 A28 28 0 1 1 31.99 4 Z',
  hexagon: 'M32 3 L57 17.5 V46.5 L32 61 L7 46.5 V17.5 Z',
  diamond: 'M32 2 L61 32 L32 62 L3 32 Z',
  flag: 'M8 5 H56 V50 L32 61 L8 50 Z',
};

// Símbolos en una caja de 64×64 centrados en (32, 32). Trazos (stroke) o rellenos (fill) en el color de acento.
const SYMBOLS = {
  times: { stroke: 'M22 22 L42 42 M42 22 L22 42' },
  plus: { stroke: 'M32 19 V45 M19 32 H45' },
  equals: { stroke: 'M20 26 H44 M20 38 H44' },
  star: { fill: 'M32 15 L36.9 26.6 L49.5 27.6 L39.9 35.8 L42.8 48.1 L32 41.5 L21.2 48.1 L24.1 35.8 L14.5 27.6 L27.1 26.6 Z' },
  bolt: { fill: 'M35 13 L21 35 H30 L27 51 L43 28 H34 Z' },
  wave: { stroke: 'M15 28 C20 22 25 22 30 28 S40 34 45 28 S50 24 50 26 M15 39 C20 33 25 33 30 39 S40 45 45 39 S50 35 50 37' },
  leaf: { fill: 'M18 46 C18 26 30 16 48 16 C48 34 38 46 18 46 Z', stroke2: 'M20 44 L40 24' },
  crown: { fill: 'M16 42 L14 22 L24 31 L32 18 L40 31 L50 22 L48 42 Z M16 45 H48 V49 H16 Z' },
  snow: { stroke: 'M32 16 V48 M18 24 L46 40 M46 24 L18 40 M28 18 L32 22 L36 18 M28 46 L32 42 L36 46' },
  heart: { fill: 'M32 48 C14 36 15 20 25 19 C29 19 31 21 32 24 C33 21 35 19 39 19 C49 20 50 36 32 48 Z' },
  flame: { fill: 'M32 14 C36 22 44 26 44 37 C44 45 38 50 32 50 C26 50 20 45 20 37 C20 30 25 27 26 21 C29 25 29 28 31 30 C33 25 31 20 32 14 Z' },
  gear: { fill: 'M29 14 H35 L36 19 L41 21 L45 18 L49 22 L46 26 L48 31 L53 32 V38 L48 39 L46 43 L49 47 L45 51 L41 48 L36 50 L35 55 H29 L28 50 L23 48 L19 51 L15 47 L18 43 L16 39 L11 38 V32 L16 31 L18 26 L15 22 L19 18 L23 21 L28 19 Z', hole: true },
};

const FALLBACK = { id: 'b01', shape: 'shield', color: '#2f6fd6', accent: '#f5c542', symbol: 'times', name: 'Escudo' };
const safeColor = (c, d) => (/^#[0-9a-fA-F]{3,8}$/.test(String(c || '')) ? c : d);

/** Definición del escudo (content/clans.json › badges) o la primera por defecto. */
export function badgeDef(id, content) {
  const list = content?.clans?.badges || [];
  return list.find((b) => b.id === id) || list[0] || FALLBACK;
}

/** Texto SVG del escudo (puro). */
export function clanBadgeSvg(id, content, { title = null } = {}) {
  const b = badgeDef(id, content);
  const color = safeColor(b.color, FALLBACK.color); const accent = safeColor(b.accent, FALLBACK.accent);
  const shape = SHAPES[b.shape] || SHAPES.shield;
  const sym = SYMBOLS[b.symbol] || SYMBOLS.times;
  const gid = `cbg-${b.id}`;
  const parts = [
    `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".35"/><stop offset=".55" stop-color="#ffffff" stop-opacity="0"/></linearGradient></defs>`,
    `<path d="${shape}" fill="${color}" stroke="${accent}" stroke-width="3.5" stroke-linejoin="round"/>`,
    `<path d="${shape}" fill="url(#${gid})" transform="translate(32 32) scale(.86) translate(-32 -32)"/>`,
  ];
  if (sym.fill) parts.push(`<path d="${sym.fill}" fill="${accent}" stroke="rgba(0,0,0,.25)" stroke-width="1.2" stroke-linejoin="round"${sym.hole ? ' fill-rule="evenodd"' : ''}/>`);
  if (sym.hole) parts.push(`<circle cx="32" cy="34.5" r="6.5" fill="${color}"/>`);
  if (sym.stroke) parts.push(`<path d="${sym.stroke}" fill="none" stroke="${accent}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`);
  if (sym.stroke2) parts.push(`<path d="${sym.stroke2}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/>`);
  const t = title ? `<title>${String(title).replace(/[<>&"]/g, '')}</title>` : '';
  return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${String(b.name || 'Escudo').replace(/[<>&"]/g, '')}">${t}${parts.join('')}</svg>`;
}

/** Elemento con el escudo. size en px (32 listas, 56 cabecera, 64 selector). */
export function clanBadge(id, content, size = 32, cls = '') {
  const el = document.createElement('span');
  el.className = `cl-badge${cls ? ` ${cls}` : ''}`;
  el.style.width = `${size}px`; el.style.height = `${size}px`;
  el.dataset.badge = badgeDef(id, content).id;
  el.innerHTML = clanBadgeSvg(id, content);
  return el;
}
