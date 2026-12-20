// TriviGalaxia · Arte — cofres ilustrados (madera, plata, oro), cerrados y abiertos.
//   chestEl(chestId, { open = false, size = 160, animated = false, title })
// Lo reexportan scenes.js (chestEl) e icons.js (icon('cofre-oro')).
import { g, P, C, E, R, f, stroke, root, defs, tint, shade, ink, mix, starD, spark } from './core.js';

export const CHEST_LOOK = {
  wood:   { body: '#C98A4B', dark: '#8A5428', band: '#8D99AE', lock: '#FFD23F', gem: '#4CC9F0', lining: '#5A2E1A' },
  silver: { body: '#D5DEF0', dark: '#8E9BC0', band: '#5E8BFF', lock: '#FFD23F', gem: '#7CF5C4', lining: '#27336B' },
  gold:   { body: '#FFD23F', dark: '#F08A00', band: '#E5387A', lock: '#FFF3B0', gem: '#FF5D73', lining: '#6A1239' },
};
const ALIAS = { madera: 'wood', plata: 'silver', oro: 'gold' };

/** Cofre ilustrado. chestId: 'wood' | 'silver' | 'gold' (o 'madera' | 'plata' | 'oro'). */
export function chestEl(chestId = 'wood', { open = false, size = 160, animated = false, title } = {}) {
  const id = CHEST_LOOK[chestId] ? chestId : ALIAS[chestId] ?? 'wood';
  const L = CHEST_LOOK[id];
  const d = defs();
  const s = root('0 0 200 180', { size, title, cls: `tga-chest tga-chest--${id}` });
  s.appendChild(d.el);
  const I = ink(L.dark, 0.5), IB = ink(L.band, 0.5);
  const gBody = d.lin([[0, tint(L.body, 0.2)], [1, mix(L.body, L.dark, 0.55)]]);
  const gLid = d.lin([[0, tint(L.body, 0.5)], [0.5, L.body], [1, mix(L.body, L.dark, 0.4)]]);
  const gBand = d.lin([[0, tint(L.band, 0.45)], [1, shade(L.band, 0.2)]]);
  const gGold = d.lin([[0, '#FFF3B0'], [0.5, '#FFD23F'], [1, '#F08A00']]);
  const o = (w = 3.4) => stroke(I, w);
  const rivet = (x, y) => [C(x, y, 3, tint(L.band, 0.6), stroke(IB, 1.4))];
  const fancy = id !== 'wood';

  const body = [
    P('M32 92H168V148a12 12 0 0 1-12 12H44a12 12 0 0 1-12-12Z', gBody, o()),
    id === 'wood'
      ? P('M78 96V158M122 96V158M34 126H166', null, stroke(L.dark, 2.4, { opacity: 0.45 }))
      : P('M40 150Q100 138 160 150', null, stroke(tint(L.body, 0.7), 3, { opacity: 0.6 })),
    R(50, 92, 16, 68, 0, gBand, stroke(IB, 2.6)), R(134, 92, 16, 68, 0, gBand, stroke(IB, 2.6)),
    rivet(58, 108), rivet(58, 146), rivet(142, 108), rivet(142, 146),
    P('M38 152V104', null, stroke('#FFFFFF', 3, { opacity: 0.35 })),
  ];
  const lock = g({ class: animated && !open ? 'tga-beat' : null }, [
    P('M84 84H116V104Q116 116 100 120Q84 116 84 104Z', gGold, stroke('#8A5A00', 3)),
    P('M100 94a5 5 0 0 1 3 9l1.600 7h-9.200l1.600-7a5 5 0 0 1 3-9Z', '#6B3F00'),
    P('M88.500 88.500H104', null, stroke('#FFFFFF', 2.4, { opacity: 0.7 })),
  ]);
  const gems = fancy ? [[100, 58], [44, 76], [156, 76]].map(([x, y], i) => g(null, [P(`M${x} ${y - 7}L${x + 6} ${y}L${x} ${y + 7}L${x - 6} ${y}Z`, i ? tint(L.gem, 0.2) : L.gem, stroke(ink(L.gem, 0.5), 2)), P(`M${x - 2.5} ${y - 1.500}L${x} ${y - 4.500}`, null, stroke('#FFFFFF', 1.6, { opacity: 0.9 }))])) : null;

  let top, front = null, extra = null, glow = null;
  if (!open) {
    top = [
      P('M28 94V74C28 50 52 36 100 36C148 36 172 50 172 74V94Z', gLid, o()),
      id === 'wood' ? P('M78 40V90M122 40V90', null, stroke(L.dark, 2.4, { opacity: 0.4 })) : null,
      P('M50 92V56Q50 46 66 41V92ZM150 92V56Q150 46 134 41V92Z', gBand, stroke(IB, 2.6)),
      P('M40 62Q52 46 84 42', null, stroke('#FFFFFF', 4, { opacity: 0.5 })),
      R(26, 84, 148, 13, 5, gBand, stroke(IB, 2.8)), P('M32 88H120', null, stroke('#FFFFFF', 2, { opacity: 0.45 })),
      rivet(58, 62), rivet(142, 62), id === 'gold' ? gems.slice(0, 1) : null,
      lock,
    ];
    if (id === 'gold') extra = g({ fill: '#FFFFFF' }, [spark(178, 44, 9, undefined, { class: animated ? 'tga-twinkle' : null }), spark(22, 66, 6, undefined, { class: animated ? 'tga-twinkle tga-d3' : null }), spark(164, 22, 5, '#FFF3B0', { class: animated ? 'tga-twinkle tga-d2' : null })]);
    if (id === 'silver') extra = g({ fill: '#FFFFFF' }, [spark(176, 48, 7, undefined, { class: animated ? 'tga-twinkle' : null })]);
  } else {
    // tapa abierta (se ve su interior), boca del cofre, tesoro y resplandor
    let rays = '';
    for (let i = 0; i < 7; i++) { const a = (-152 + i * 20) * Math.PI / 180, a2 = (-148 + i * 20 + (i % 2 ? 0 : 4)) * Math.PI / 180; rays += `M100 84L${f(100 + Math.cos(a) * 96)} ${f(84 + Math.sin(a) * 96)}L${f(100 + Math.cos(a2) * 96)} ${f(84 + Math.sin(a2) * 96)}Z`; }
    glow = [
      C(100, 70, 92, d.rad([[0, '#FFF3B0', 0.95], [0.45, '#FFD23F', 0.4], [1, '#FFD23F', 0]], 0.5, 0.5, 0.5), { class: animated ? 'tga-pulse-soft' : null }),
      P(rays, d.rad([[0, '#FFFFFF', 0.9], [0.5, '#FFE66D', 0.6], [1, '#FFD23F', 0]], 100, 84, 84, true), { class: animated ? 'tga-rays' : null }),
    ];
    const coin = (x, y, r = 11) => g(null, [E(x, y, r, r * 0.86, gGold, stroke('#8A5A00', 2.2)), E(x, y, r * 0.58, r * 0.48, null, { stroke: '#FFF3B0', 'stroke-width': 1.6, opacity: 0.8 })]);
    const gem = (x, y, c, sc = 1) => g({ transform: `translate(${x} ${y}) scale(${sc})` }, [P('M-9-4L-5-10H5L9-4L0 9Z', c, stroke(ink(c, 0.5), 2.2)), P('M-9-4H9M-3-4L0 9L3-4', null, stroke(tint(c, 0.6), 1.2, { opacity: 0.9 })), P('M-4.500-7.500H0', null, stroke('#FFFFFF', 1.6, { opacity: 0.9 }))]);
    top = [
      P('M40 80V42C40 24 62 12 100 12C138 12 160 24 160 42V80Z', d.lin([[0, tint(L.lining, 0.12)], [1, L.lining]]), o()),
      P('M40 44C40 24 62 12 100 12C138 12 160 24 160 44', null, stroke(L.body, 8)), P('M40 44C40 24 62 12 100 12C138 12 160 24 160 44', null, { stroke: I, 'stroke-width': 3.4, 'stroke-linecap': 'round', transform: 'translate(0 -4)' }),
      P('M56 76V30M144 76V30', null, stroke(L.band, 9, { opacity: 0.85 })),
      P('M30 94L42 74H158L170 94Z', shade(L.lining, 0.3), o()),
      g({ class: animated ? 'tga-loot' : null }, [
        coin(70, 80), coin(128, 79), coin(98, 73, 12), coin(84, 86, 10), coin(114, 87, 10), coin(142, 86, 9), coin(58, 87, 9),
        gem(100, 58, L.gem, 1.15), fancy ? gem(128, 62, id === 'gold' ? '#4CC9F0' : '#B79CFF', 0.85) : null, id === 'gold' ? gem(73, 62, '#7CF5C4', 0.8) : null,
      ]),
    ];
    front = [R(26, 88, 148, 12, 5, gBand, stroke(IB, 2.8)), P('M32 92H120', null, stroke('#FFFFFF', 2, { opacity: 0.45 }))];
    extra = g({ fill: '#FFFFFF', stroke: '#C98A00', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }, [
      spark(36, 40, 9, undefined, { class: animated ? 'tga-twinkle' : null }), spark(170, 52, 7, undefined, { class: animated ? 'tga-twinkle tga-d2' : null }),
      spark(150, 16, 5, '#FFF3B0', { class: animated ? 'tga-twinkle tga-d3' : null }), id !== 'wood' ? spark(22, 78, 5, undefined, { class: animated ? 'tga-twinkle tga-d4' : null }) : null,
      id === 'gold' ? P(starD(182, 86, 8, 4), '#FFD23F', stroke('#8A5A00', 1.6, { class: animated ? 'tga-twinkle tga-d5' : null })) : null,
    ]);
  }
  s.appendChild(g(null, [
    E(100, 166, 76, 9, '#0B1030', { opacity: 0.25 }),
    glow,
    g({ class: animated && !open ? 'tga-chest-idle' : null }, [open ? top : null, body, open ? front : top, open ? null : gems?.slice(1)]),
    extra,
  ]));
  return s;
}
