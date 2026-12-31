// TriviGalaxia · Arte — EMOTES de los guías. Cada función devuelve un <svg>; sus movimientos, en /css/emotes.css con .em--<id>.
import { g, P, C, E, R, f, stroke, defs, starD, spark, en, vars, sombra, rotulo, estrella, gota, nube, corazon, nota, zeta, manaza, brazo, guia, aPiedra, lienzo, confeti, JA, NOCHE, ORO, ORO_B, AGUA, AGUA_B, AGUA_L, PAPELES, ojito, mix } from './kit.js';

const MENTA = ['#7CF5C4', '#14806F', '#E3FFF4'], CORAL = ['#FF7263', '#8A1F3A', '#FFD9CB'];
const golpe = (d, color = '#FFFFFF') => rotulo(d, color, 4.6);

/** Lumi se ríe hasta rodar: tiembla, cae a un lado, patalea, y al otro. */
export async function risa() {
  const d = defs(), lumi = await guia('lumi', 'cheer');
  lumi.querySelector('.lm-look').append(...[[80, 130, -1], [160, 130, 1]].flatMap(([x, y, l], j) => [0, 1].map((i) => en(x, y, 'ri-gota', gota(0.72), { '--l': l, '--r': `${-(i * 0.3 + j * 0.13)}s` }))));
  const ja = (x, y, s, i, r) => en(x, y, `ri-ja ri-ja${i}`, rotulo(JA, i % 2 ? '#FFFFFF' : ORO, 5.400), { s, r });
  return lienzo('risa', d, [
    sombra(120, 58, 240, 'ri-sombra'),
    g({ class: 'ri-izq' }, [ja(22, 74, 1.2, 1, -14), ja(66, 40, 1.5, 2, -4)]), g({ class: 'ri-der' }, [ja(158, 74, 1.2, 3, 12), ja(112, 40, 1.5, 4, 4)]),
    g({ class: 'ri-polvo' }, [en(36, 236, 'e-puf', nube(9), {}), en(206, 236, 'e-puf', nube(9), { '--r': '-.2s' })]),
    g({ class: 'ri-gira' }, [g({ class: 'ri-tiembla' }, [lumi])]),
  ], 'Lumi se parte de risa');
}

/** Suspiro llora a mares: dos chorros, un charco que crece y un barquito que se lo toma con calma. */
export async function llanto() {
  const d = defs(), s = await guia('suspiro', 'surprised', { quita: ['eyes-open', 'brow-wow'], pon: ['brow-soft', 'eyes-sleep'] });
  s.querySelectorAll('.su-atras').forEach((n) => n.remove());   // ese mechón es solo para cuando lleva gorro: suelto, parecía que se le despegaba la punta
  s.querySelectorAll('.lm-look > g:not([class]) , .lm-look > [class=""]').forEach((n) => n.remove());
  s.querySelector('.lm-look').append(g({ class: 'll-boca' }, [P('M103 143C104 128 111 123 120 123S136 128 137 143Q129 137 120 137.500T103 143Z', '#7A2540', stroke(NOCHE, 3.6)), P('M111 135Q120 129 129 135Q120 133 111 135Z', '#FF7A9A')]));
  const gAgua = d.lin([[0, AGUA_L], [0.4, AGUA], [1, '#2F9BEF']]), gCharco = d.lin([[0, '#9BE2FF'], [1, '#3AA3F0']]);
  const chorro = (l) => { const dd = 'M94 108C62 78 24 92 10 206'; return g({ class: 'll-chorro', transform: l > 0 ? 'translate(240 0) scale(-1 1)' : null }, [P(dd, null, stroke(AGUA_B, 19)), P(dd, null, stroke(AGUA, 13.6)), P(dd, null, { ...stroke('#FFFFFF', 5), 'stroke-dasharray': '16 26', class: 'll-corre' }), [[8, 206, 0], [-1, 200, 1], [22, 204, 2]].map(([x, y, i]) => en(x, y, 'll-salpica', gota(0.7), { '--r': `${-i * 0.22}s`, '--x': `${(i - 1) * 14}px` }))]); };
  const barco = [P('M-24 0H24L15 13H-15Z', '#FFFFFF', stroke('#6D7DB8', 3)), P('M0-26L17-2H-17Z', '#FFF6D8', stroke('#6D7DB8', 3)), P('M0-26V-2', null, stroke('#6D7DB8', 2)), P('M-15 13L-24 0H-6Z', '#DCE4FA')];
  return lienzo('llanto', d, [
    en(120, 226, 'll-charco', [E(0, 0, 122, 25, gCharco, stroke(AGUA_B, 3.4)), E(-14, -3, 92, 14, '#C9F1FF', { opacity: 0.55 }), P('M-84 6Q-62 12-40 7M28 13Q56 15 80 7', null, stroke('#FFFFFF', 3.4, { opacity: 0.8 }))]),
    g({ class: 'll-cuerpo' }, [s]),
    chorro(-1), chorro(1),
    en(120, 222, 'll-ondas', [P('M-52 6Q-26 15 0 15T52 6', null, stroke('#FFFFFF', 3.6, { opacity: 0.85 }))]),
    g({ class: 'll-viaje' }, [en(176, 224, 'll-barco', barco)]),
  ], 'Suspiro llora a mares');
}

/** Tuerca baila el bip-bop en su pista de colores. */
export async function baile() {
  const d = defs(), a = await guia('tuerca', 'cheer', { cls: 'ba-robot' }), otra = await guia('tuerca', 'happy');
  a.querySelectorAll('.tu-amor').forEach((n) => n.remove());
  // los dos gestos de cada brazo: arriba (cheer) y abierto (happy); el CSS enciende uno u otro
  for (const l of ['L', 'R']) { const mio = a.querySelector(`.lm-arm${l}`), suyo = otra.querySelector(`.lm-arm${l}`); const A = g({ class: `ba-alto ba-alto${l}` }, [...mio.children]), B = g({ class: `ba-bajo ba-bajo${l}` }, [...suyo.children]); mio.append(A, B); }
  const pantalla = [...a.querySelectorAll('.lm-move > rect')].at(0) ?? a.querySelector('rect');
  pantalla.after(g(null, ['#7CF5C4', '#FFE66D', '#FF9ECD', '#4CC9F0', '#7CF5C4'].map((c, i) => en(103 + i * 8.5, 192, `ba-barra ba-barra${i}`, R(-3, -18, 6, 18, 2, c)))));
  const luz = (x, c, i) => en(x, -14, `ba-foco ba-foco${i}`, P('M0 0L46 262H-46Z', d.lin([[0, c, 0.6], [1, c, 0.04]])));
  const losa = (i) => { const y0 = 214, y1 = 252, k = (v, y) => 120 + v * (y === y0 ? 31 : 42.5); return P(`M${k(i - 3, y0)} ${y0}H${k(i - 2, y0)}L${k(i - 2, y1)} ${y1}H${k(i - 3, y1)}Z`, ['#FF5D8F', '#FFC93C', '#36D58A', '#38BDF8', '#B58CFF', '#FF8A4C'][i], { stroke: '#FFFFFF', 'stroke-width': 2.6, 'stroke-linejoin': 'round', class: `ba-losa ba-losa${i % 2}` }); };
  return lienzo('baile', d, [
    luz(52, '#FF9ECD', 1), luz(188, '#7BE7F7', 2), [0, 1, 2, 3, 4, 5].map(losa), sombra(120, 44, 240),
    g({ transform: 'translate(120 236) scale(.86) translate(-120 -236)' }, [g({ class: 'ba-cuerpo' }, [a])]),
    en(18, 92, 'ba-nota', nota(ORO, true), { s: 1.1 }), en(226, 78, 'ba-nota', nota('#7CF5C4'), { s: 1.15, '--r': '-.6s' }), en(206, 34, 'ba-nota', nota('#FF9ECD', true), { s: 0.85, '--r': '-1.1s' }),
  ], 'Tuerca baila');
}

/** Olmo aplaude con las alas y le caen hojas. */
export async function aplauso() {
  const d = defs(), o = await guia('olmo', 'cheer');
  // las alas, por delante del cuerpo: se juntan en la barriga
  const alas = [...o.querySelectorAll('.lm-armL-pose, .lm-armR-pose')]; o.querySelector('.lm-move').append(g({ class: 'ap-alas' }, alas));
  const hoja = (c) => [P('M0 0C9-7 10-20 0-30C-10-20-9-7 0 0Z', c, stroke('#2F6B2A', 2.6)), P('M0 4V-22', null, stroke('#2F6B2A', 2))];
  return lienzo('aplauso', d, [
    sombra(), [[24, '#9BE15D', 0], [64, ORO, -1], [176, '#9BE15D', -1.7], [214, '#FFB35C', -0.5]].map(([x, c, r]) => en(x, 118, 'ap-hoja', hoja(c), { '--r': `${r}s`, r: x > 120 ? 24 : -20 })),
    g({ class: 'ap-cuerpo' }, [o]),
    en(120, 184, 'ap-plas', golpe('M-34-20L-48-32M-41-2H-58M34-20L48-32M41-2H58', ORO)),
    en(34, 60, 'ap-plas ap-plas2', golpe('M-14 0L-2-12M4 8L16-4', '#FFFFFF')), en(206, 60, 'ap-plas ap-plas2', golpe('M14 0L2-12M-4 8L-16-4', '#FFFFFF')),
  ], 'Olmo aplaude');
}

/** Cometa se queda de piedra, con pedestal y pajarito. */
export async function piedra() {
  const d = defs(), viva = await guia('cometa', 'surprised', { cls: 'pi-viva' }), roca = aPiedra(await guia('cometa', 'surprised', { cls: 'pi-roca' }));
  roca.append(g(null, [P('M92 58L100 74L92 84L104 98M170 176L158 188L166 200L154 214M66 178L76 186L72 196', null, stroke('#3E4560', 3.4)), P('M69 126Q74 132 82 131Q80 139 69 140Q61 134 69 126Z', '#8FBF6A', stroke('#4C7A3A', 2)), P('M150 214Q160 206 170 212Q168 221 156 221Z', '#8FBF6A', stroke('#4C7A3A', 2))]));
  const pajaro = [P('M-13 2C-13-10-3-15 6-11C14-8 15 2 9 8C3 14-10 12-13 2Z', '#FFD34D', stroke('#A86A00', 2.8)), P('M13-4L23-1L13 3Z', '#FF8A3D', stroke('#A8480F', 2.2)), C(6, -4, 2.4, NOCHE), g({ class: 'pi-ala' }, [P('M-4 0Q-12-2-15 7Q-6 9-1 5Z', '#FFB020', stroke('#A86A00', 2.2))]), P('M-2 11V17M4 10V16', null, stroke('#A8480F', 2.6))];
  const ped = [P('M-62 0H62L56 11H-56Z', '#C9CFDF', stroke('#4A5270', 3.2)), P('M-52 11H52V25H-52Z', '#A9B1C8', stroke('#4A5270', 3.2)), P('M-64 25H64V37H-64Z', '#C9CFDF', stroke('#4A5270', 3.2)), P('M-54 5H20', null, stroke('#FFFFFF', 2.6, { opacity: 0.8 })), P('M-14 18H14', null, stroke('#4A5270', 3, { opacity: 0.6 }))];
  return lienzo('piedra', d, [
    sombra(120, 66, 247), en(120, 207, 'pi-pedestal', ped),
    g({ class: 'pi-sube' }, [g({ transform: 'translate(120 212) scale(.86) translate(-120 -230)' }, [viva, g({ class: 'pi-tiembla' }, [roca])])]),
    [[-60, -70], [58, -84], [-80, 0], [84, 6], [-34, -110], [36, -118]].map(([x, y], i) => en(120, 130, 'pi-trozo', P('M-7-5L3-8L8 1L1 8L-7 5Z', i % 2 ? '#C9CFDF' : '#8E97B3', stroke('#3E4560', 2.4)), { '--dx': `${x}px`, '--dy': `${y}px` })),
    en(120, 52, 'pi-pajaro', [g({ class: 'pi-pio' }, pajaro)], { s: 1.15 }), en(158, 30, 'pi-nota', nota('#FFFFFF'), { s: 0.8 }),
  ], 'Cometa se queda de piedra');
}

const levanta = ([c, b, l], palma, dd = 'M168 162Q196 152 199 112', x = 200, y = 92, r = 6) => g({ class: 'ch-brazo' }, [...brazo(dd, c, b, l), en(x, y, 'ch-mano', manaza(c, b, l, palma), { s: 1.18, r })]);
/** Lumi ofrece la mano: espera a que alguien se la choque. */
export async function choca() {
  const d = defs(), l = await guia('lumi', 'wave', { quita: ['armR-pose'] });
  l.querySelector('.lm-move').append(levanta(MENTA, '#FF9ECD'));
  return lienzo('choca', d, [
    sombra(108, 44, 240, 'ch-sombra'),
    en(192, 88, 'ch-aro', C(0, 0, 44, null, stroke(ORO, 5))), en(192, 88, 'ch-aro ch-aro2', C(0, 0, 44, null, stroke('#FFFFFF', 4))),
    g({ class: 'ch-salta' }, [g({ class: 'ch-ladea' }, [l])]),
    en(192, 34, 'ch-rayas', golpe('M-22 6L-30-6M0-2V-16M22 6L30-6', ORO)),
  ], 'Lumi quiere chocar esos cinco');
}
/** … y quien contesta hace que salga este: los dos chocan en el aire. En el juego, el guía de cada cual. */
export async function chocados() {
  const d = defs(), a = await guia('lumi', 'cheer', { quita: ['armR-pose'] }), b = await guia('brasa', 'cheer', { quita: ['br-altoR', 'armR-pose', 'br-cola-pose', 'br-alaR-pose'] });
  a.querySelector('.lm-move').append(levanta(MENTA, '#FF9ECD', 'M168 162Q206 154 221 108', 226, 90, 16)); b.querySelector('.lm-move').append(levanta(CORAL, '#FFD27A', 'M165 170Q206 158 221 108', 226, 90, 16));
  const mitad = (n, cls, x, espejo) => g({ class: cls }, [g({ transform: `translate(${x} 98) scale(${espejo ? -0.59 : 0.59} .59)` }, [n])]);
  return lienzo('chocados', d, [
    sombra(44, 30, 243, 'cd-sombra'), sombra(196, 34, 243, 'cd-sombra'),
    en(120, 104, 'cd-estallido', [P(starD(0, 0, 70, 42, 11), ORO, stroke(ORO_B, 4)), P(starD(0, 0, 44, 27, 11, -74), '#FFFFFF')]),
    mitad(a, 'cd-uno', -24), mitad(b, 'cd-dos', 264, true),
    [[-72, -46, '#FFFFFF', 0], [-40, -84, ORO, 1], [4, -98, '#FF9ECD', 2], [46, -82, '#FFFFFF', 0], [76, -42, ORO, 1]].map(([x, y, c, i]) => en(120, 104, 'cd-chispa', i === 1 ? estrella(10, c) : spark(0, 0, 12, c), { '--dx': `${x}px`, '--dy': `${y}px` })),
  ], 'Lumi y Brasa chocan esos cinco');
}

/** Cometa hecho un ovillo, con gorro de dormir y una pompa en la nariz. */
export async function sueno() {
  const d = defs(), c = await guia('cometa', 'sleep'), gGorro = d.lin([[0, '#8FA8FF'], [1, '#4C5FD6']]);
  c.querySelector('.gu-cabeza').append(
    g({ class: 'su-gorro' }, [P('M76 74C80 34 124 14 164 30C186 39 198 58 200 78C186 68 172 62 160 66C150 58 120 56 76 74Z', gGorro, stroke('#28337F', 3.4)), P('M97 60Q112 40 138 38M150 32Q170 40 180 54', null, stroke('#FFFFFF', 3, { opacity: 0.45 })), [[112, 50], [140, 50], [170, 50]].map(([x, y]) => P(starD(x, y, 5.5, 2.6), ORO)), g({ class: 'su-borla' }, [P('M200 76V82', null, stroke('#28337F', 5)), C(200, 90, 11, '#FFFFFF', stroke('#7D8AC9', 3)), P('M194 88Q196 83 200 82', null, stroke('#DCE4FF', 3))])]),
    P('M70 78Q120 50 170 78', null, stroke('#7D8AC9', 19)), P('M70 78Q120 50 170 78', null, stroke('#FFFFFF', 13)),
    en(126, 128, 'su-pompa', [C(17, 7, 19, d.rad([[0, '#FFFFFF', 0.95], [0.5, '#BDEBFF', 0.6], [1, '#6FC4F5', 0.75]], 0.35, 0.3, 0.8), stroke('#3E8FCB', 2.6)), P('M8 0Q11-6 18-6', null, stroke('#FFFFFF', 3.4)), C(25, 15, 2.6, '#FFFFFF')]),
    en(143, 135, 'su-plop', golpe('M-14-14L-20-20M14-14L20-20M16 8L24 10M-16 8L-24 10', '#BDEBFF')));
  const luna = [P('M16-26A30 30 0 1 0 26 14A24 24 0 0 1 16-26Z', d.lin([[0, '#FFF6C2'], [1, '#FFD24A']]), stroke(ORO_B, 3.2)), P('M-9 1Q-4 6 1 1', null, stroke(NOCHE, 3)), P('M-6 12Q-2 14 2 11', null, stroke(NOCHE, 2.6))];
  return lienzo('sueno', d, [
    [[14, 58, 7, 0], [92, 18, 5, -0.8], [30, 124, 5, -1.5]].map(([x, y, r, t]) => en(x, y, 'su-lucero', estrella(r), { '--r': `${t}s` })),
    en(50, 44, 'su-luna', luna, { s: 1.05 }), sombra(130, 82, 245),
    g({ class: 'su-cuerpo' }, [c]),
    [[206, 104, 1.2, 0], [220, 72, 1.7, -1.2], [204, 36, 2.2, -2.4]].map(([x, y, s, t]) => en(x, y, 'su-zeta', zeta(s), { '--r': `${t}s` })),
  ], 'Cometa duerme como un tronco');
}

/** Brasa coge aire, estornuda y sale un cañonazo de confeti. */
export async function fiesta() {
  const d = defs(), antes = await guia('brasa', 'surprised', { cls: 'fi-antes' }), luego = await guia('brasa', 'cheer', {});
  // el cuerpo, las alas y la cola son los mismos: solo cambian la cabeza y las manos, así que solo eso va dos veces
  luego.querySelectorAll('.br-brota').forEach((n) => n.remove()); luego.querySelectorAll('.gu-cabeza-pose, .br-alto').forEach((n) => { const caja = g({ class: 'fi-luego' }); n.replaceWith(caja); caja.append(n); });
  antes.querySelectorAll('.br-estornudo, .br-alaL-pose, .br-alaR-pose, .br-cola-pose, .lm-feet').forEach((n) => n.remove());
  for (const n of [...antes.querySelector('.lm-move').children]) if (n.tagName === 'path' || (n.hasAttribute('clip-path'))) n.remove();
  // «A… A…» (se tapa la nariz) → «¡CHÍS!» (medio segundo: ojos apretados, manos fuera y la boca soplando) → fiesta. Es la misma cabeza con otra cara
  const mira = antes.querySelector('.lm-look'), abierta = g({ class: 'fi-abre' }, [...mira.querySelectorAll('.lm-eyes-open, .lm-brow-wow, .lm-m-o')]);
  mira.append(abierta, g({ class: 'fi-chis' }, [P('M80 90L104 101L80 112M160 90L136 101L160 112', null, stroke(NOCHE, 6.6)), P('M80 77L104 85M160 77L136 85', null, stroke('#8A1F3A', 5)), E(120, 146, 17, 14, '#7A2540', stroke(NOCHE, 3.6)), E(120, 152, 9, 5, '#FF7A9A')]));
  [...antes.querySelector('.lm-move').lastElementChild.children].slice(-2).forEach((m, i) => { const caja = g({ class: `fi-mano fi-mano${i}` }); m.replaceWith(caja); caja.append(m); });
  return lienzo('fiesta', d, [
    sombra(120, 52), en(120, 128, 'fi-fogonazo', [P(starD(0, 0, 120, 62, 12), '#FFD166', { opacity: 0.55 }), P(starD(0, 0, 84, 46, 12, -75), '#FFF3C4', { opacity: 0.8 })]),
    confeti(9, 120, 134, { semilla: 11 }), g({ class: 'fi-salta' }, [luego, antes]), en(120, 150, 'fi-soplo', golpe('M-34 6L-62 14M34 6L62 14M-24 24L-44 44M24 24L44 44M0 30V54', '#FFFFFF')), confeti(11, 120, 134, { alto: 120, ancho: 112, semilla: 29 }),
  ], 'Brasa lanza una lluvia de confeti');
}

/** Lumi anima con dos pompones. */
export async function animo() {
  const d = defs(), l = await guia('lumi', 'cheer');
  // pompón de flecos: tiras finas y desiguales en dos tonos, con el centro apretado
  const pom = (c, b, l) => { const tiras = (n, r0, r1, giro) => { let p = ''; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + giro, r = i % 2 ? r1 : r0, k = i % 3 ? 0.16 : -0.16; p += `M0 0Q${f(Math.cos(a + k) * r * 0.6)} ${f(Math.sin(a + k) * r * 0.6)} ${f(Math.cos(a) * r)} ${f(Math.sin(a) * r)}`; } return p; };
    const fuera = tiras(22, 33, 27, 0), dentro = tiras(16, 23, 17, 0.2); return [P(fuera, null, stroke(b, 9)), P(fuera, null, stroke(c, 4.6)), P(dentro, null, stroke(l, 3.8)), C(0, 0, 5, b, { opacity: 0.35 })]; };
  // brazos más largos que los suyos: así el pompón queda por fuera de la cara
  l.querySelector('.lm-armL').replaceChildren(...brazo('M71 162L38 193', ...MENTA), en(33, 198, 'an-pom', pom('#FFC21F', '#A86400', '#FFF0A8'))); l.querySelector('.lm-armR').replaceChildren(...brazo('M169 162L202 193', ...MENTA), en(207, 198, 'an-pom', pom('#FF5DA2', '#96174A', '#FFC2DF')));
  let rayos = ''; for (let i = 0; i < 12; i++) { const a = (i * 30 - 6) * Math.PI / 180, b = (i * 30 + 6) * Math.PI / 180; rayos += `M0 0L${f(Math.cos(a) * 150)} ${f(Math.sin(a) * 150)}L${f(Math.cos(b) * 150)} ${f(Math.sin(b) * 150)}Z`; }
  return lienzo('animo', d, [
    en(120, 136, 'an-rayos', P(rayos, d.rad([[0, ORO, 0.75], [0.7, ORO, 0.25], [1, ORO, 0]], 0.5, 0.5, 0.5))), sombra(120, 46, 242, 'an-sombra'),
    g({ class: 'an-salta' }, [l]),
    [[24, 40, 0], [216, 44, -0.5], [120, 14, -1]].map(([x, y, r]) => en(x, y, 'an-brillo', spark(0, 0, 12), { '--r': `${r}s` })),
  ], '¡Tú puedes!');
}
