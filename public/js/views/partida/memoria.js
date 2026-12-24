// TriviGalaxia — memoria local de la partida en curso (sessionStorage): lo justo para repintar tras una recarga
// lo que el servidor no devuelve (aciertos/fallos por pregunta para la tira de progreso y la última pregunta
// mostrada, que en la fase «feedback» ya no viene en GET /api/games/current).

const KEY = 'tg:partida:memo:v1';

export function loadMemo(gameId) {
  try {
    const m = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    return m && m.gameId === gameId ? m : null;
  } catch { return null; }
}

/** El recuerdo que haya, sea de la partida que sea: la que se jugaba en esta pestaña y cuyo final aún no ha llegado aquí. */
export function pendingMemo() {
  try {
    const m = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    return m && typeof m.gameId === 'string' ? m : null;
  } catch { return null; }
}

export function saveMemo(memo) {
  try { sessionStorage.setItem(KEY, JSON.stringify(memo)); } catch { /* sin almacenamiento: la partida sigue igual */ }
}

export function clearMemo() {
  try { sessionStorage.removeItem(KEY); } catch { /* */ }
}
