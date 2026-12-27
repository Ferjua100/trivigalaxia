// Los dieciséis parques nacionales, cada uno un redondel con un pino, sobre las comunidades.
import { H, W, backdrop, plainSpain, project } from './_espana.mjs';
import { sprite } from './_geo.mjs';
import { sayAll, spots } from './_europa2.mjs';

const SAY = sayAll({
  'un parque entre montañas': 'picos-de-europa ordesa-y-monte-perdido aiguestortes sierra-de-guadarrama sierra-nevada sierra-de-las-nieves', 'un parque en unas islas, junto a la costa': 'islas-atlanticas', 'un parque en una isla pequeña': 'archipielago-de-cabrera', 'un parque en el interior': 'monfrague cabaneros tablas-de-daimiel',
  'un parque junto al mar': 'donana', 'un parque en una isla del recuadro': 'teide garajonay caldera-de-taburiente timanfaya',
});
export default () => {
  const zones = spots('espana-parques', project, { r: 12, ring: false, fill: '#FFFFFF', says: SAY });
  return {
    w: W, h: H, project, alt: 'Mapa de España con un pino en cada parque nacional, sin nombres. Hay unas islas en un recuadro, abajo a la derecha.', under: [backdrop('parques'), plainSpain()],
    over: Object.values(zones).map(({ circle: [x, y] }) => sprite('abeto', x, y, 19)), zones,
  };
};
