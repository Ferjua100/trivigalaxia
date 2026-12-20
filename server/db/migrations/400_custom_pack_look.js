// Área extras (paquetes propios): aspecto del planeta de un paquete propio, igual que los oficiales
// del manifiesto (tres colores + estilo de textura). La columna `color` del esquema inicial se conserva
// con el color principal para no romper nada que la lea.
export const sql = `
ALTER TABLE custom_packs ADD COLUMN colors TEXT;                              -- JSON: ["#RRGGBB", "#RRGGBB", "#RRGGBB"]
ALTER TABLE custom_packs ADD COLUMN style  TEXT NOT NULL DEFAULT 'spots';     -- textura del planeta (PLANET_STYLES)
`;
