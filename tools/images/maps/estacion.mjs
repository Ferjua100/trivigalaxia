// El plano de la estación de tren: cuatro andenes con su vía y su cartel, la pasarela que los une y el edificio al sur.
import { compassRose } from './_base.mjs';
import { GRASS, doors, tag } from './_planos.mjs';
import { INK, art, caption, line, rect, sites, texto } from './_planos2.mjs';

const W = 640, H = 500, ROW = 76, EDGE = 524;
const TRAINS = [['Playa', '9:00', '#E5383B'], ['Sierra', '9:20', '#3F6DFF'], ['Valle', '9:45', '#3FA66B'], ['Lago', '10:15', '#8E6FC9']];
const ROOM = 616 / 6, BUILD = 336, TALL = 100;
const room = (i, fill, label, icon, size = 48) => ({ box: [12 + i * ROOM, BUILD, ROOM, TALL], fill, label, icon, size, font: 16.5 });
export default () => {
  const { zones, over, labels, walls } = sites({
    consignas: room(0, '#FFF0B8', 'Consignas', 'casillas'), taquillas: room(1, '#FFE0EA', 'Taquillas', 'ticket'), vestibulo: room(2, '#F7F2E4', 'Vestíbulo', 'reloj', 46), 'sala-de-espera': room(3, '#DDE7FF', 'Sala de|espera', 'bancos', 42), cafeteria: room(4, '#F6DFC6', 'Cafetería', 'hot-beverage'), banos: room(5, '#E8E0FF', 'Baños', 'restroom', 46),
    'parada-de-autobus': { box: [12, 446, 214, 46, 8], fill: '#FFDDB8', label: 'Parada de autobús', icon: null },
  }, { edge: { stroke: INK, 'stroke-width': 3.5 } });
  labels.pop(); walls.pop();
  const tracks = [], signs = [];
  TRAINS.forEach(([place, time, color], i) => { // el 1, pegado al edificio; el 4, al norte de todo
    const y = 12 + (3 - i) * ROW, rail = y + 13;
    zones[`anden-${i + 1}`] = { rect: [12, y, EDGE - 12, ROW - 4], fill: ['#FBE3D4', '#E1E8FB', '#DDEFD6', '#E9E0F7'][i], say: `pone «Andén ${i + 1}, ${place}, ${time}»` };
    tracks.push(rect(12, y, EDGE - 12, 27, { fill: '#D8CDBB' }), line(Array.from({ length: 32 }, (_, k) => `M${20 + k * 16},${y + 4}v19`).join(''), '#A9875F', 4), line(`M12,${rail - 6}H${EDGE}M12,${rail + 6}H${EDGE}`, '#6F7A94', 2.6), line(`M12,${y + 28}H${EDGE}`, '#FFC93C', 3.4));
    const x = [36, 300, 160, 400][i];
    tracks.push([0, 1].map((k) => rect(x + k * 50, y + 2, 48, 23, { rx: 4, fill: color, stroke: INK, 'stroke-width': 1.8 })), [0, 1].map((k) => [6, 18, 30].map((d) => rect(x + k * 50 + d, y + 7, 9, 8, { rx: 2, fill: '#CDEBFA' }))), line(`M${x + 2},${y + 20}h94`, '#fff', 2));
    signs.push(rect(24, y + 34, 32, 32, { rx: 9, fill: color, stroke: '#fff', 'stroke-width': 2.4 }), texto(i + 1, 40, y + 50.5, 23, { color: '#fff', peso: 700 }), rect(150, y + 36, 178, 28, { rx: 7, fill: '#2B2540' }), art('high-speed-train', 170, y + 50, 21));
    labels.push(texto(`Andén ${i + 1}`, 65, y + 51, 17.5, { color: INK, ancla: 'start' }), texto(`${place} ${time}`, 253, y + 50.5, 18, { color: '#FFE27A' }));
  });
  zones.pasarela = { rect: [540, 12, 56, 300, 6], fill: '#F2D9B0', say: 'pone «Pasarela»' };
  const steps = line(Array.from({ length: 24 }, (_, i) => `M546,${22 + i * 12.2}h44`).join(''), '#D1AE7A', 2), bridges = [0, 1, 2, 3].map((i) => rect(EDGE - 4, 12 + i * ROW + 38, 20, 24, { fill: '#F2D9B0', stroke: '#9A6A3A', 'stroke-width': 2 }));
  return {
    w: W, h: H, alt: 'Plano de una estación de tren vista desde arriba, con cuatro andenes, un cartel en cada uno y el nombre de cada sitio.',
    under: [rect(0, 0, W, H, { fill: GRASS }), rect(6, 306, 628, 32, { fill: '#F7F2E4' }), rect(0, 438, W, 62, { fill: '#C9C6D2' }), line('M240,470H636', '#fff', 3).replace('/>', ' stroke-dasharray="16 14"/>')],
    over: [tracks, bridges, steps, rect(540, 12, 56, 300, { rx: 6, fill: 'none', stroke: '#9A6A3A', 'stroke-width': 4 }), signs, [[366, 58], [366, 134], [366, 210], [366, 286]].map(([x, y]) => [art('banco', x + 30, y + 2, 26), art('banco', x + 80, y + 2, 26)]), over, walls,
      doors([[12 + 2.5 * ROOM, BUILD, 1, 40], [12 + 2.5 * ROOM, BUILD + TALL, 1, 44], [12 + 0.5 * ROOM, BUILD, 1], [12 + 1.5 * ROOM, BUILD, 1], [12 + 3.5 * ROOM, BUILD, 1], [12 + 4.5 * ROOM, BUILD, 1], [12 + 5.5 * ROOM, BUILD, 1]]), art('bus-stop', 34, 469, 34), art('bus', 474, 470, 44), art('automobile', 560, 472, 38), compassRose(616, 34, 19)],
    labels: [labels, caption('Parada de autobús', 134, 469, 16.5), tag('Pasarela', 568, 168, 16), tag('Entrada', 12 + 2.5 * ROOM, 456, 15)], points: { entrada: [12 + 2.5 * ROOM, 432], 'pasarela-sur': [568, 322] }, zones,
  };
};
