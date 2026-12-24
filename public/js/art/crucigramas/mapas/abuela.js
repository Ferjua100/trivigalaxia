// Mapa 5 · La casa de la abuela. Por dentro, una tarde de sol: cocina, salón, costurero y desván. La senda es el hilo de un ovillo de lana.
import { P, C, E, R, g, stroke, tint, shade, ink, starD, f } from '../kit.js';
import { POINTS } from '../puntos.js';

const puntos = POINTS.abuela;
const MAD = '#B9794A', MAD2 = '#8E5636', CREMA = '#FFF3DC';

const cuadro = (k, x, y, w, h, dentro, c = '#D9A34A', oval = false) => [oval ? E(x + w / 2, y + h / 2, w / 2, h / 2, dentro.fondo, k.o(c, 13)) : R(x, y, w, h, 6, dentro.fondo, k.o(c, 13)), oval ? E(x + w / 2, y + h / 2, w / 2, h / 2, null, stroke(c, 7)) : R(x, y, w, h, 6, null, stroke(c, 7)), dentro.figura];
const tarro = (k, x, y, w, h, c, tapa = '#D9644F') => [R(x, y - h, w, h, 7, k.vv('#FFFFFF', '#E3F1F2'), k.o('#7FA8B0', 3.5)), R(x + 3, y - h * 0.68, w - 6, h * 0.64, 5, k.v(c)), P(`M${x + 7} ${y - h + 10}V${y - 12}`, null, stroke('#FFFFFF', 4, { opacity: 0.8 })), R(x - 2, y - h - 8, w + 4, 12, 4, k.v(tapa), k.o(tapa, 3.5))];
const alfombra = (k, x, y, rx, ry, c, c2) => [E(x, y + 5, rx, ry, '#5A2E24', { opacity: 0.35 }), E(x, y, rx, ry, k.v(c), k.o(c, 5)), E(x, y, rx * 0.84, ry * 0.8, null, stroke(c2, 7)), E(x, y, rx * 0.58, ry * 0.54, k.v(c2), stroke(shade(c, 0.1), 4)), E(x, y, rx * 0.3, ry * 0.26, c)];
/** Ovillo de lana. */
const ovillo = (k, x, y, r, c) => [k.sombra(x, y + r * 0.95, r * 0.95, r * 0.2, 0.3), C(x, y, r, k.r(c), k.o(c, 5)), P(`M${x - r * 0.8} ${y - r * 0.3}Q${x} ${y - r * 0.7} ${x + r * 0.8} ${y - r * 0.2}M${x - r * 0.9} ${y + r * 0.1}Q${x} ${y - r * 0.3} ${x + r * 0.9} ${y + r * 0.2}M${x - r * 0.5} ${y - r * 0.8}Q${x + r * 0.5} ${y} ${x + r * 0.2} ${y + r * 0.95}M${x - r * 0.1} ${y - r * 0.95}Q${x + r * 0.9} ${y - r * 0.1} ${x + r * 0.6} ${y + r * 0.75}`, null, stroke(shade(c, 0.24), r * 0.09, { opacity: 0.7 })), P(`M${x - r * 0.5} ${y - r * 0.5}Q${x - r * 0.3} ${y - r * 0.72} ${x} ${y - r * 0.74}`, null, stroke('#FFFFFF', r * 0.12, { opacity: 0.6 }))];

export function pinta(k) {
  const { d } = k;
  // cielo de fuera, tejado y jardín a los lados
  k.pinta(R(0, 0, 2400, 1240, 0, d.lin(['#8FD0EE', [0.5, '#FFE6B8'], [1, '#FFC98A']])), k.nube(420, 90, 0.8, '#FFFFFF', 0.9), k.nube(1900, 70, 0.7, '#FFFFFF', 0.85));
  k.pinta(P('M-40 330L120 118H2280L2440 330Z', k.v('#C65A48', 0.18, 0.2), k.o('#C65A48', 8)));
  const tejas = []; for (let j = 0; j < 4; j++) for (let i = 0; i < 48; i++) if (120 - j * 38 + i * 50 + (j % 2) * 25 + 44 < 2276 + j * 40) tejas.push(`M${f(120 - j * 38 + i * 50 + (j % 2) * 25)} ${150 + j * 46}q22 24 44 0`);
  k.pinta(P(tejas.join(''), null, stroke('#8E3428', 5, { opacity: 0.5 })), P('M128 126H2272', null, stroke('#FFB79A', 8, { opacity: 0.6 })));
  k.pinta(R(1050, 40, 74, 120, 5, k.v('#C9745A'), k.o('#8E3428', 6)), R(1040, 28, 94, 22, 6, k.v('#A95842'), k.o('#8E3428', 6)));
  k.figura([1040, -60, 100, 100], [C(1080, 22, 16, '#FFFFFF', { opacity: 0.8 }), C(1096, -10, 21, '#FFFFFF', { opacity: 0.6 }), C(1078, -40, 15, '#FFFFFF', { opacity: 0.4 })], 'cru-humo');

  // paredes de las cuatro habitaciones
  const pared = (x, c, c2, dib) => { k.pinta(R(x, 290, 600, 620, 0, k.vv(tint(c, 0.12), shade(c, 0.05)))); const out = []; for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) out.push(dib(x + 26 + i * 50 + (j % 2) * 25, 330 + j * 58)); k.pinta(P(out.join(''), c2, { opacity: 0.5 })); };
  const flor = (x, y) => `M${x} ${y - 9}a5 5 0 1 1 0 9a5 5 0 1 1 0 9a5 5 0 1 1 0-9a5 5 0 1 1 0-9Z`;
  pared(0, '#FFDF9E', '#F2B45C', (x, y) => `M${x - 6} ${y}a6 6 0 1 0 12 0a6 6 0 1 0-12 0`);
  pared(600, '#8FBFA8', '#6FA48C', (x, y) => `M${x} ${y - 16}Q${x + 14} ${y} ${x} ${y + 16}Q${x - 14} ${y} ${x} ${y - 16}Z`);
  pared(1200, '#F5B9C0', '#E890A0', flor);
  k.pinta(R(1800, 290, 600, 620, 0, k.vv('#C99A6A', '#9A6A48')), P(Array.from({ length: 9 }, (_, i) => `M1800 ${340 + i * 64}H2400`).join('') + 'M1920 290V340M2100 340V404M2260 404V468M1880 468V532M2180 532V596M2040 596V660M2320 660V724M1950 724V788', null, stroke('#7A4E34', 5, { opacity: 0.6 })));
  // azulejo de la cocina
  k.pinta(R(0, 640, 600, 270, 0, '#F7F3EA'), P(k.tiles(Array.from({ length: 45 }, (_, i) => [33 + (i % 9) * 66, 667 + Math.floor(i / 9) * 54, 0, 60, 48]), 5), '#CFE8EC'), P(k.tiles(Array.from({ length: 22 }, (_, i) => [33 + ((i * 2) % 9) * 66, 667 + Math.floor(i * 2 / 9) * 54, 45, 20, 20]), 3), '#5FA9C4'), R(0, 628, 600, 16, 0, k.v('#5FA9C4'), k.o('#3E7F9A', 4)));
  k.pinta(R(600, 760, 600, 150, 0, k.vv('#F4EAD6', '#D9C6A6')), P('M640 780h100v110h-100ZM780 780h100v110h-100ZM920 780h100v110h-100ZM1060 780h100v110h-100Z', null, stroke('#B79B74', 5)), R(600, 750, 600, 16, 0, k.v('#F4EAD6'), k.o('#B79B74', 4)));

  // suelo de madera en perspectiva
  k.pinta(R(0, 900, 2400, 340, 0, d.lin(['#C98A58', [0.3, '#D99C66'], [1, '#A8683E']])));
  const lin = []; for (let i = -14; i <= 14; i++) lin.push(`M${1200 + i * 92} 900L${1200 + i * 178} 1240`);
  k.pinta(P(lin.join('') + 'M0 958H2400M0 1036H2400M0 1132H2400', null, stroke('#8E5636', 4, { opacity: 0.35 })), R(0, 896, 2400, 18, 0, k.v(CREMA, 0.2, 0.2), k.o('#B79B74', 4)));
  // rayos de sol de las ventanas
  const rayo = (x1, x2, x3, x4) => P(`M${x1} 578H${x2}L${x4} 1240H${x3}Z`, d.lin([[0, '#FFF6C9', 0], [0.12, '#FFF6C9', 0.3], [1, '#FFF6C9', 0]]));

  // ── cocina ──
  k.pinta(k.ventana(330, 380, 170, 190, { marco: CREMA, poyo: true }), P('M322 372Q360 420 336 500L318 372ZM508 372Q470 420 494 500L512 372Z', k.v('#F0705C'), k.o('#C24A3C', 4)), P('M314 368H516V396Q490 414 465 396T414 396T364 396T314 396Z', k.v('#F0705C'), k.o('#C24A3C', 4)), P('M330 384h10M380 390h10M430 384h10M480 390h10', null, stroke('#FFFFFF', 6)));
  k.pinta(k.gato(420, 570, 0.62, '#E9E4F0'));
  // estante con tarros
  k.pinta(R(40, 540, 250, 16, 5, k.v(MAD), k.o(MAD2, 4)), P('M66 556V580M264 556V580', null, k.o(MAD2, 9)), tarro(k, 56, 538, 44, 62, '#E2513F'), tarro(k, 112, 538, 40, 50, '#F2B632', '#5FA9C4'), tarro(k, 164, 538, 46, 66, '#8CCB5E'), tarro(k, 222, 538, 40, 52, '#B06AC9', '#F2B632'));
  k.pinta(R(40, 420, 250, 14, 5, k.v(MAD), k.o(MAD2, 4)), [70, 130, 190, 250].map((x, i) => [C(x, 392, 26, k.r(['#FFFFFF', '#BFE3EC', '#FFFFFF', '#FFD9A6'][i]), k.o('#7FA8B0', 4)), C(x, 392, 15, null, stroke(['#5FA9C4', '#FFFFFF', '#E2513F', '#E08A3C'][i], 4))]));
  // cocina de hierro con olla
  k.pinta(k.sombra(130, 912, 130, 14, 0.3), R(20, 730, 220, 180, 10, k.v('#5E7F8E'), k.o('#38505C', 6)), R(12, 716, 236, 20, 6, k.v('#89A9B6'), k.o('#38505C', 5)), R(44, 770, 172, 100, 8, k.v('#486472'), k.o('#38505C', 5)), R(62, 790, 136, 52, 8, k.vv('#FFD977', '#FF8A3C'), k.o('#38505C', 4)), P('M60 756H200', null, stroke('#DCE8EC', 7)), [70, 110, 150, 190].map((x) => C(x, 744, 6, '#F2B632', k.o('#38505C', 3))));
  k.pinta(P('M56 716V664H150V716Q103 730 56 716Z', k.v('#E2513F'), k.o('#A8342C', 5)), P('M48 664H158', null, k.o('#A8342C', 13)), P('M48 664H158', null, stroke('#F07A66', 6)), C(103, 650, 8, '#3A2A2A'), P('M174 716V690Q176 676 196 676Q216 676 218 690V716Z', k.v('#F2B632'), k.o('#C2822A', 4)), P('M218 688Q236 684 232 668', null, k.o('#C2822A', 8)));
  k.figura([50, 540, 110, 110], [P('M80 640Q60 616 82 594T78 552M118 640Q98 616 120 594T116 556', null, stroke('#FFFFFF', 9, { opacity: 0.75 }))], 'cru-humo', { dur: 3.8 });
  // mesa con tarta
  k.pinta(k.sombra(430, 936, 150, 14, 0.3), P('M320 930V800M548 930V800', null, k.o(MAD2, 20)), P('M320 930V800M548 930V800', null, stroke(MAD, 12)), R(290, 778, 288, 26, 8, k.v('#D99A62'), k.o(MAD2, 5)), P('M306 780H560V824Q528 846 497 824T433 824T370 824T306 824Z', k.vv('#FFFFFF', '#F2E6EE'), k.o('#C9A9B8', 4)), P('M320 800h16M360 800h16M400 800h16M440 800h16M480 800h16M520 800h16', null, stroke('#E2513F', 7)));
  k.pinta(P('M372 778L384 742H476L488 778Z', k.v('#F2C983'), k.o('#B4742E', 5)), P('M376 744Q386 716 430 714Q474 716 484 744Q430 756 376 744Z', k.v('#E9A44C'), k.o('#B4742E', 5)), P('M404 720L420 746M430 716V750M456 720L442 746', null, stroke('#FFE0A0', 6)), R(500, 734, 36, 44, 6, k.v('#7FC7DB'), k.o('#3E7F9A', 4)), k.flor(510, 718, 1.1, '#FF8FB1'), k.flor(530, 712, 1, '#FFD166', '#E08A3C'));
  k.pinta(rayo(340, 500, 380, 700));

  // ── salón ──
  k.pinta(cuadro(k, 650, 400, 96, 116, { fondo: '#F6E3C0', figura: [C(698, 446, 20, '#F2C09A'), k.cara(698, 450, 0.66), P('M668 512Q670 474 698 472Q726 474 728 512Z', '#5E7F8E'), P('M676 444Q676 420 698 420Q720 420 720 444Q698 432 676 444Z', '#5A3A2A')] }), cuadro(k, 780, 380, 84, 104, { fondo: '#E7D7F0', figura: [C(822, 424, 18, '#F3C7A3'), k.cara(822, 428, 0.6, { mood: 'happy' }), P('M796 480Q798 450 822 448Q846 450 848 480Z', '#D9644F'), P('M800 428Q796 398 822 398Q848 398 844 428Q836 412 822 412T800 428Z', '#C9C2D6')] }, '#8E5636', true), cuadro(k, 670, 560, 120, 84, { fondo: '#A9DDF0', figura: [P('M674 640L710 596L736 622L756 606L786 640Z', '#6FAE72'), C(762, 582, 9, '#FFE27A')] }));
  // radio antigua sobre un mueble
  k.pinta(k.sombra(710, 914, 110, 12, 0.3), R(620, 790, 180, 122, 10, k.v(MAD), k.o(MAD2, 6)), R(636, 810, 70, 84, 6, k.v('#CB8D5B'), k.o(MAD2, 4)), R(716, 810, 70, 84, 6, k.v('#CB8D5B'), k.o(MAD2, 4)), C(698, 852, 5, '#F2C24A'), C(724, 852, 5, '#F2C24A'));
  k.pinta(P('M640 790V726Q640 680 710 680Q780 680 780 726V790Z', k.v('#A8623C'), k.o('#6B3A22', 6)), C(684, 738, 30, '#E9C58E', k.o('#6B3A22', 4)), P('M662 726H706M660 738H708M662 750H706', null, stroke('#A8764A', 4)), R(726, 712, 40, 24, 5, k.vv('#FFF3B8', '#FFCB6B'), k.o('#6B3A22', 3)), C(734, 758, 8, '#F2C24A', k.o('#6B3A22', 3)), C(760, 758, 8, '#F2C24A', k.o('#6B3A22', 3)));
  k.figura([770, 620, 90, 80], [g({ fill: '#7A3F5E' }, [E(794, 676, 9, 7), P('M799 676V640L826 632V668', null, stroke('#7A3F5E', 5)), E(821, 668, 9, 7)])], 'cru-humo', { dur: 5 });
  // reloj de pared con péndulo
  k.pinta(g({ transform: 'translate(-14 0)' }, [R(1092, 420, 84, 470, 10, k.v('#9A5B36'), k.o('#5E3420', 6)), P('M1084 424Q1134 360 1184 424Z', k.v('#B9794A'), k.o('#5E3420', 6)), C(1134, 478, 32, '#FFF6E0', k.o('#5E3420', 5)), P('M1134 478V458M1134 478L1148 486', null, stroke('#3A2A2A', 5)), R(1108, 530, 52, 250, 8, k.vv('#4A2A1C', '#6B4028'), k.o('#5E3420', 4)), R(1084, 868, 100, 42, 8, k.v('#9A5B36'), k.o('#5E3420', 6))]));
  k.figura([1090, 536, 60, 220], [P('M1120 540V700', null, stroke('#F2C24A', 6)), C(1120, 716, 22, k.r('#FFD166'), k.o('#C2822A', 5))], 'cru-barre', { origen: '50% 2%', dur: 2.4, '--de': '-7deg', '--a': '7deg' });
  // la abuela en su butaca, haciendo punto, con lámpara
  k.pinta(P('M1046 906V560', null, k.o('#8E5636', 11)), P('M1046 906V560', null, stroke('#D9A34A', 6)), E(1046, 908, 30, 8, k.v('#D9A34A'), k.o('#8E5636', 4)), k.halo(1046, 590, 130, '#FFE08A', 0.6), P('M1000 590L1020 512H1072L1092 590Z', k.vv('#FFF0B8', '#F5B95E'), k.o('#C2822A', 5)), P('M1000 590h11v10h10v-10h10v10h10v-10h10v10h10v-10h10v10h10v-10h11', null, stroke('#C2822A', 4)));
  k.pinta(k.sombra(940, 916, 130, 14, 0.3), P('M846 906V720Q846 620 940 620Q1034 620 1034 720V906Z', k.v('#C2574F'), k.o('#8E2F35', 6)), [[900, 690], [980, 690], [940, 660], [900, 740], [980, 740]].map(([x, y]) => C(x, y, 5, '#8E2F35')), g({ transform: 'translate(938 890)' }, [
    P('M-46 0Q-56-86 0-92Q56-86 46 0Z', k.v('#7A6BC4'), k.o('#4E4494', 5)), P('M-34 4Q-40-44 0-46Q40-44 34 4Z', k.v('#F7EFE0'), k.o('#C9B08A', 4)), C(0, -120, 34, k.r('#F3C7A3', 0.3, 0.12), k.o('#D99A78', 5)),
    P('M-36-118Q-42-160 0-162Q42-160 36-118Q28-142 0-140T-36-118Z', k.v('#EDE9F4'), k.o('#A9A2BC', 5)), C(0, -168, 17, k.r('#EDE9F4'), k.o('#A9A2BC', 5)), g({ fill: 'none', ...stroke('#5A4A78', 3.5) }, [C(-13, -116, 10), C(13, -116, 10), P('M-3-116H3')]), k.cara(0, -116, 1, { mood: 'happy' }),
    P('M-44-62Q-58-36-22-30M44-62Q58-36 22-30', null, k.o('#7A6BC4', 17)), P('M-44-62Q-58-36-22-30M44-62Q58-36 22-30', null, stroke('#8E80D6', 10)), P('M-30-56L26-18M30-56L-26-18', null, stroke('#D9DDEA', 5)), P('M-20-34H22L18 4Q0 10-18 4Z', k.v('#46B9A8'), k.o('#2A8276', 4)), P('M-16-22H18M-16-10H16', null, stroke('#BFF0E6', 4)),
  ]), R(832, 780, 34, 128, 15, k.v('#D26A60'), k.o('#8E2F35', 6)), R(1014, 780, 34, 128, 15, k.v('#D26A60'), k.o('#8E2F35', 6)));

  // ── costurero ──
  k.pinta(k.ventana(1470, 390, 150, 200, { marco: CREMA, arco: true }), P('M1452 376H1640', null, k.o('#D9A34A', 9)), P('M1458 380Q1494 470 1462 620H1444Q1452 480 1446 380ZM1632 380Q1598 470 1630 620H1650Q1640 480 1646 380Z', k.v('#FFFFFF', 0, 0.1), k.o('#E0A3AE', 4)));
  k.pinta(R(1240, 440, 180, 14, 5, k.v(MAD), k.o(MAD2, 4)), ['#E2513F', '#F2B632', '#46B9A8', '#7A6BC4', '#FF8FB1'].map((c, i) => [R(1250 + i * 33, 398, 24, 42, 4, k.h(c), k.o(c, 3)), R(1246 + i * 33, 392, 32, 8, 3, '#EBC08E', k.o(MAD2, 2.5)), R(1246 + i * 33, 434, 32, 8, 3, '#EBC08E', k.o(MAD2, 2.5))]));
  k.pinta(R(1240, 560, 180, 14, 5, k.v(MAD), k.o(MAD2, 4)), [0, 1, 2, 3].map((i) => R(1254, 534 - i * 24, 104 - (i % 2) * 12, 24, 6, k.v(['#8FC7E8', '#FFD166', '#FF9EB0', '#A9DDB8'][i]), k.o('#8E6A78', 3.5))), tarro(k, 1374, 558, 40, 54, '#F7E3D0', '#7A6BC4'), [[1384, 536, '#E2513F'], [1400, 546, '#46B9A8'], [1386, 550, '#F2B632'], [1402, 530, '#7A6BC4']].map(([x, y, c]) => C(x, y, 6, c)));
  // mesa con la máquina de coser
  k.pinta(k.sombra(1330, 916, 130, 12, 0.3), P('M1236 906L1262 776M1428 906L1402 776M1246 860H1418', null, k.o('#3A3A4E', 11)), P('M1262 860Q1332 800 1402 860', null, k.o('#3A3A4E', 7)), R(1206, 756, 252, 24, 8, k.v('#D99A62'), k.o(MAD2, 5)));
  k.pinta(R(1236, 734, 196, 24, 6, k.v('#3E4664'), k.o('#262B42', 5)), P('M1390 736V650Q1390 632 1370 632H1270Q1246 632 1246 660V700H1276V674H1340Q1352 674 1352 690V736Z', k.v('#3E4664'), k.o('#262B42', 6)), P('M1290 652H1360', null, stroke('#FFD166', 6)), P('M1261 700V732', null, stroke('#D9DDEA', 5)), C(1404, 676, 25, null, k.o('#262B42', 9)), C(1404, 676, 25, null, stroke('#FFD166', 5)), R(1310, 606, 22, 28, 4, k.h('#E2513F'), k.o('#A8342C', 3)), P('M1212 736Q1238 720 1290 736L1300 758H1206Z', k.v('#8FC7E8'), k.o('#4E8FB4', 4)));
  // maniquí
  k.pinta(k.sombra(1700, 912, 56, 10, 0.3), P('M1700 906V800M1662 910Q1700 880 1738 910', null, k.o(MAD2, 11)), P('M1650 640Q1652 596 1690 590V570H1712V590Q1750 596 1752 640Q1750 700 1738 720H1664Q1650 700 1650 640Z', k.v('#FFF0DA'), k.o('#C9A27A', 5)), P('M1664 716Q1622 800 1640 836Q1700 856 1762 836Q1780 800 1738 716Z', k.v('#F2705C'), k.o('#B9403A', 5)), P('M1652 640Q1700 668 1750 640L1738 720H1664Z', k.v('#F2705C'), k.o('#B9403A', 5)), [[1670, 780], [1700, 800], [1732, 776], [1690, 750], [1720, 742], [1656, 816], [1744, 816]].map(([x, y]) => C(x, y, 6, '#FFE3B0')), P('M1666 716H1738', null, stroke('#FFD166', 9)), P('M1690 596Q1660 640 1690 700', null, stroke('#FFD94F', 7)), C(1701, 562, 13, k.r(MAD), k.o(MAD2, 4)));
  k.pinta(rayo(1480, 1615, 1520, 1810));

  // ── desván ──
  k.pinta(P('M1800 290H2400V640L2130 330H2070L1800 640Z', k.v('#8E5E40', 0.1, 0.1), k.o('#6B4028', 6)), P('M1800 560L2030 300M2400 560L2170 300M1800 440L1920 300M2400 440L2280 300', null, stroke('#6B4028', 8, { opacity: 0.5 })), R(1800, 520, 600, 20, 3, k.v('#A8764A'), k.o('#6B4028', 5)));
  k.pinta(k.halo(2100, 440, 150, '#FFF3B8', 0.8), C(2100, 440, 62, k.vv('#CFF0FF', '#FFE9B0'), k.o('#6B4028', 17)), C(2100, 440, 62, null, stroke('#D9A34A', 9)), P('M2100 378V502M2038 440H2162', null, stroke('#D9A34A', 7)), P('M2056 480L2144 480L2420 1240H2040Z', d.lin([[0, '#FFF6C9', 0.5], [1, '#FFF6C9', 0]])));
  k.pinta(P('M1812 540Q1850 540 1852 580M1812 540Q1836 566 1812 590M1806 560Q1830 556 1846 540', null, stroke('#FFFFFF', 3, { opacity: 0.6 })));
  k.pinta(k.sombra(1890, 912, 110, 12, 0.35), R(1810, 800, 160, 110, 10, k.v('#A8623C'), k.o('#6B3A22', 6)), P('M1804 804Q1804 746 1890 746T1976 804Z', k.v('#C27A4C'), k.o('#6B3A22', 6)), R(1836, 752, 18, 156, 2, k.v('#D9A34A'), k.o('#8E5636', 3)), R(1926, 752, 18, 156, 2, k.v('#D9A34A'), k.o('#8E5636', 3)), R(1876, 792, 28, 32, 5, k.v('#FFD166'), k.o('#C2822A', 4)));
  // gramófono sobre una pila de cajas
  k.pinta(k.sombra(2130, 914, 100, 12, 0.35), R(2060, 836, 140, 76, 6, k.v('#D9A66E'), k.o('#8E5636', 5)), P('M2130 836V912M2060 860H2200', null, stroke('#B4804C', 5)), R(2078, 786, 104, 50, 8, k.v('#8E4A2E'), k.o('#5E2F1C', 5)), E(2130, 784, 50, 11, k.v('#3A3550'), k.o('#262040', 4)), P('M2160 780Q2190 730 2150 700Q2100 706 2070 640Q2140 660 2196 610Q2220 680 2176 706Q2208 748 2170 786Z', k.v('#F2B632', 0.3, 0.2), k.o('#C2822A', 5)), E(2134, 632, 66, 26, k.v('#C2822A'), { transform: 'rotate(-14 2134 632)', ...k.o('#C2822A', 5) }));
  // espejo, muñeca de trapo y álbum
  k.pinta(P('M2262 906L2282 620M2378 906L2358 620', null, k.o(MAD2, 12)), E(2320, 740, 60, 104, k.vv('#E6F7FC', '#A9D4E2'), k.o('#8E5636', 13)), E(2320, 740, 60, 104, null, stroke('#D9A34A', 7)), P('M2290 720L2324 660M2300 760L2350 676', null, stroke('#FFFFFF', 8, { opacity: 0.7 })));

  // tabiques con arcos entre habitaciones
  for (const x of [600, 1200, 1800]) k.pinta(R(x - 16, 290, 32, 616, 0, k.h('#F0DDBE', 0.3, 0.2), k.o('#B79B74', 5)), R(x - 24, 882, 48, 30, 4, k.v('#F0DDBE'), k.o('#B79B74', 4)));
  k.pinta(R(-10, 270, 2420, 26, 0, k.v('#8E5636'), k.o('#5E3420', 5)));

  // alfombras
  k.pinta(alfombra(k, 260, 1050, 220, 62, '#5FA9C4', '#FFF0D0'), alfombra(k, 930, 1020, 250, 70, '#C2574F', '#FFDC9A'), alfombra(k, 1560, 1040, 210, 60, '#7A6BC4', '#FFD5DE'), alfombra(k, 2130, 1030, 200, 58, '#4E9C86', '#FFE3B0'));
  // la lana: contorno, hebra y torsión
  const ruta = [[-60, 1120], ...puntos, [2330, 880]];
  k.pinta(P(k.smooth(ruta), null, stroke('#5A2E24', 30, { transform: 'translate(0 10)', opacity: 0.35 })), P(k.smooth(ruta), null, stroke('#A82F5C', 36)), P(k.smooth(ruta), null, stroke('#F0568C', 27)), P(k.smooth(ruta), null, stroke('#FF8FB4', 11, { transform: 'translate(-2 -5)' })));
  k.pinta(P(k.along(ruta, 19).map((p) => { const [a, b] = k.side(p, -12, 6), [c, e] = k.side(p, 12, -6); return `M${f(a)} ${f(b)}L${f(c)} ${f(e)}`; }).join(''), null, stroke('#C23A6E', 5, { opacity: 0.8 })));
  k.pinta(ovillo(k, 2328, 846, 46, '#F0568C'));
  // detalles delante
  k.pinta(k.sombra(700, 1130, 70, 14), P('M642 1128L632 1070H768L758 1128Q700 1142 642 1128Z', k.v('#D9A66E'), k.o('#8E5636', 5)), P('M634 1088H766M638 1106H762', null, stroke('#B4804C', 5)), ovillo(k, 670, 1062, 25, '#46B9A8'), ovillo(k, 716, 1054, 30, '#F2B632'), ovillo(k, 744, 1070, 20, '#7A6BC4'), P('M650 1070L616 1010M690 1060L720 996', null, stroke('#D9DDEA', 6)), C(616, 1010, 6, '#E2513F'), C(720, 996, 6, '#E2513F'));
  k.pinta(P('M632 1070H768', null, stroke('#8E5636', 7)));
  k.figura([1040, 920, 120, 120], [k.gato(1090, 1030, 0.92, '#F2A65A')], 'cru-salta', { dur: 5 });
  k.pinta(k.sombra(1340, 1190, 70, 12), R(1276, 1130, 130, 56, 8, k.v('#7A4A8E'), k.o('#4E2A60', 5)), R(1284, 1124, 114, 48, 6, '#FFF6E4', k.o('#C9A27A', 4)), P('M1341 1126V1170', null, stroke('#D9BC94', 4)), R(1296, 1134, 34, 27, 3, '#A9DDF0', k.o('#7FA8B0', 2.5)), R(1352, 1134, 34, 27, 3, '#FFD5DE', k.o('#C98A9A', 2.5)));
  k.pinta(g({ transform: 'translate(1880 1190)' }, [k.sombra(0, 2, 52, 10), P('M-30 0Q-46-40-10-46Q34-50 40-14Q42 0 30 0Z', k.r('#B9B4C7'), k.o('#7C748F', 4)), P('M38-8Q70-6 74-30', null, stroke('#D99AAE', 6)), C(-20, -50, 13, '#F0B9C6', k.o('#7C748F', 4)), C(0, -54, 13, '#F0B9C6', k.o('#7C748F', 4)), P('M-44-26Q-34-50-8-46Q12-40 6-20Q-10-4-32-12Z', k.r('#C9C4D6'), k.o('#7C748F', 4)), C(-24, -32, 4.4, '#2A2350'), C(-44, -25, 5, '#FF8FB1')]));
  k.pinta(g({ transform: 'translate(2200 1186) rotate(-8)' }, [R(-34, -24, 68, 52, 4, '#FFFDF4', k.o('#C9A27A', 3.5)), R(-27, -17, 54, 30, 2, '#A9DDF0'), P('M-27 13L-8-8L6 6L14-2L27 13Z', '#6FAE72')]), [[430, 1180, '#E2513F'], [470, 1194, '#46B9A8'], [1650, 1190, '#F2B632'], [1690, 1176, '#7A6BC4'], [1720, 1200, '#E2513F']].map(([x, y, c]) => [E(x, y + 3, 17, 12, '#5A2E24', { opacity: 0.3 }), E(x, y, 17, 12, k.v(c), k.o(c, 3.5)), C(x - 4, y - 1, 2, ink(c)), C(x + 4, y - 1, 2, ink(c)), C(x - 4, y + 4, 2, ink(c)), C(x + 4, y + 4, 2, ink(c))]));
  // motas de polvo en el rayo de sol
  k.figura([2060, 520, 220, 300], [[2090, 560, 4], [2140, 620, 5], [2180, 700, 4], [2120, 740, 5], [2220, 780, 4], [2160, 540, 3]].map(([x, y, r]) => C(x, y, r, '#FFFBE0', { opacity: 0.9 })), 'cru-flota', { dur: 8 });
  k.pinta(k.ambiente('#FFE9A8', 0.26, '#4A1E2E', 0.34));
}

export function tarjeta(k) {
  const { d } = k, out = [];
  k.pinta(R(0, 0, 300, 380, 0, k.vv('#9CCBB4', '#7FB298')));
  for (let i = 0; i < 8; i++) for (let j = 0; j < 7; j++) { const x = 16 + i * 40 + (j % 2) * 20, y = 20 + j * 36; out.push(`M${x} ${y - 11}Q${x + 9} ${y} ${x} ${y + 11}Q${x - 9} ${y} ${x} ${y - 11}Z`); }
  k.pinta(P(out.join(''), '#6FA48C', { opacity: 0.5 }), R(0, 266, 300, 114, 0, d.lin(['#D99C66', '#A8683E'])), P('M40 266L-20 380M110 266L80 380M190 266L210 380M260 266L320 380M0 310H300', null, stroke('#8E5636', 3, { opacity: 0.4 })), R(0, 258, 300, 12, 0, k.v(CREMA), k.o('#B79B74', 3)));
  k.pinta(g({ transform: 'translate(24 34) scale(.8)' }, cuadro(k, 0, 0, 84, 104, { fondo: '#E7D7F0', figura: [C(42, 44, 18, '#F3C7A3'), k.cara(42, 48, 0.6, { mood: 'happy' }), P('M16 100Q18 70 42 68Q66 70 68 100Z', '#D9644F'), P('M20 48Q16 18 42 18Q68 18 64 48Q56 32 42 32T20 48Z', '#C9C2D6')] }, '#D9A34A', true)), k.halo(248, 100, 96, '#FFE08A', 0.7), P('M248 268V120', null, k.o('#8E5636', 8)), P('M218 124L232 72H264L278 124Z', k.vv('#FFF0B8', '#F5B95E'), k.o('#C2822A', 4)));
  k.pinta(P('M72 290V148Q72 66 148 66Q224 66 224 148V290Z', k.v('#C2574F'), k.o('#8E2F35', 6)), [[118, 116], [178, 116], [148, 94], [118, 156], [178, 156]].map(([x, y]) => C(x, y, 4, '#8E2F35')), P('M84 270Q148 240 212 270V296H84Z', k.v('#D26A60'), k.o('#8E2F35', 5)), R(58, 196, 32, 104, 14, k.v('#D26A60'), k.o('#8E2F35', 5)), R(206, 196, 32, 104, 14, k.v('#D26A60'), k.o('#8E2F35', 5)), k.gato(146, 262, 1.05, '#F2A65A'));
  k.pinta(E(150, 340, 130, 26, k.v('#5FA9C4'), k.o('#5FA9C4', 4)), E(150, 340, 104, 18, null, stroke('#FFF0D0', 5)), P('M-10 372Q60 318 130 348T236 334', null, stroke('#A82F5C', 16)), P('M-10 372Q60 318 130 348T236 334', null, stroke('#F0568C', 11)), ovillo(k, 244, 324, 28, '#F0568C'));
}
