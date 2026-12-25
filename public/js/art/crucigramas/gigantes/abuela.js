// Mapa 5 · La casa de la abuela: la casa de muñecas, abierta para verla por dentro.
import { P, C, E, R, g, stroke, shade, starD } from '../kit.js';
import { casillas } from './piezas.js';

export const silueta = 'M-142 6V-44H-130V-196H-152L-60-296V-332H-24V-318L0-346L152-196H130V-44H142V6Z';

export function hito(k) {
  const rosa = '#F08FA8', madera = '#C98652', tejaD = (() => { let D = ''; for (let f = 0; f < 5; f++) { const y = -204 - f * 26, w = 128 - f * 24; for (let x = -w; x < w - 4; x += 24) D += `M${x} ${y}a12 11 0 0 0 24 0`; } return D; })();
  return [
    R(-54, -330, 30, 64, 4, k.v('#D98A6A'), k.o('#A85A44', 5)), R(-60, -336, 42, 12, 4, k.v('#F0C39A'), k.o('#A85A44', 4)),
    R(-130, -204, 260, 164, 4, '#FFF3E0', k.o('#B5536E', 7)),
    // cuatro cuartos
    R(-124, -198, 121, 72, 0, k.vv('#CFEFF2', '#9ED6DE')), R(3, -198, 121, 72, 0, k.vv('#FFE3A8', '#FFCB74')), R(-124, -120, 121, 76, 0, k.vv('#FFD3DE', '#F5A9BF')), R(3, -120, 121, 76, 0, k.vv('#DCEBC4', '#B3D592')),
    P('M-124-132H-3M3-132H124M-124-50H-3M3-50H124', null, stroke('#B97B4E', 8, { 'stroke-linecap': 'butt' })),
    // dormitorio, desván, cocina, salón
    R(-112, -156, 60, 20, 5, k.v('#7F8FE0'), k.o('#5564B8', 3.5)), R(-114, -170, 10, 34, 4, k.v(madera), k.o('#8E5432', 3.5)), R(-101, -165, 20, 12, 5, '#FFFFFF', k.o('#8FA0D8', 2.6)), k.ventana(-40, -188, 26, 30, { marco: '#FFFFFF', poyo: false, cruz: true }),
    P('M22-136V-166H50V-136', null, k.o('#8E5432', 6)), P('M16-166H56', null, k.o('#8E5432', 7)), P('M16-166H56', null, stroke('#E0A873', 3)), P('M36-168V-180', null, k.o('#D98A1F', 4)), P('M24-178L30-194H42L48-178Z', k.v('#FFF0A0'), k.o('#D98A1F', 3.5)), k.halo(36, -180, 34, '#FFF3B8', 0.7),
    C(92, -152, 15, k.r('#C98F5A'), k.o('#8E5E40', 3.5)), C(80, -172, 5, '#C98F5A', k.o('#8E5E40', 3)), C(104, -172, 5, '#C98F5A', k.o('#8E5E40', 3)), C(92, -166, 11, k.r('#D9A36C'), k.o('#8E5E40', 3.5)), C(88, -168, 1.8, '#2A2350'), C(96, -168, 1.8, '#2A2350'), P('M89-162Q92-159 95-162', null, stroke('#2A2350', 1.8)),
    R(-112, -92, 40, 38, 4, k.v('#5E7FA8'), k.o('#3E5A80', 4)), R(-105, -80, 26, 17, 3, '#FFC46A', k.o('#3E5A80', 2.6)), P('M-104-94V-102H-82V-94', k.v('#E2504A'), k.o('#A8372A', 3.5)), P('M-40-54V-78M-16-54V-78', null, k.o('#8E5432', 5)), P('M-50-79H-8', null, k.o('#8E5432', 8)), P('M-50-79H-8', null, stroke('#E0A873', 3.6)), P('M-38-84Q-38-96-28-96Q-18-96-18-84Z', k.v('#FF8FB1'), k.o('#C24F78', 3)),
    P('M22-54V-82Q22-104 44-104Q66-104 66-82V-54Z', k.v('#C9505A'), k.o('#8E2E3C', 4.5)), P('M14-54V-74Q22-80 28-74V-66H60V-74Q66-80 74-74V-54Z', k.v('#E06A70'), k.o('#8E2E3C', 4.5)), k.mata(100, -54, 0.34, '#4FA35A'), R(88, -110, 24, 22, 2, '#FFF3E0', k.o('#B97B4E', 4)), P('M94-94l6-9 6 9z', '#5DBB63'),
    // tejado
    P('M-152-194L0-344L152-194L140-182L0-318L-140-182Z', k.v('#C24F6A'), k.o('#8E2E48', 5)), P('M-134-200L0-330L134-200Z', k.v('#E8708C', 0.2, 0.14), k.o('#B0405C', 6)), P(tejaD, null, stroke('#B0405C', 3.6, { opacity: 0.6 })), P('M-104-216L-12-306', null, stroke('#FFFFFF', 6, { opacity: 0.55 })),
    C(0, -252, 23, k.vv('#FFF3B8', '#FFC46A'), k.o('#8E2E48', 9)), C(0, -252, 23, null, stroke('#FFF3E0', 5)), P('M0-274V-230M-22-252H22', null, stroke('#FFF3E0', 4)),
    P('M0-124V-48M0-200V-130', null, stroke('#F7D3DC', 7, { 'stroke-linecap': 'butt' })), R(-130, -204, 260, 164, 4, null, stroke('#FFFFFF', 2.5, { opacity: 0.7 })),
    // zócalo con cajón
    R(-142, -46, 284, 50, 9, k.v(madera, 0.24, 0.18), k.o('#8E5432', 6)), P('M-128-37H128', null, stroke('#FFFFFF', 4, { opacity: 0.45 })), casillas(k, 0, -20, { n: 7, s: 27 }), C(-118, -20, 6, '#FFD23F', k.o('#D98A1F', 3)), C(118, -20, 6, '#FFD23F', k.o('#D98A1F', 3)),
  ];
}
