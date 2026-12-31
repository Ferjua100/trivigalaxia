// TriviGalaxia — lo que comparten la lista de preguntas avisadas (#/panel/preguntas), su editor y el Panel del profe (docs/AVISOS.md §8 y §9). Sin pantallas.

export const TEXTS = Object.freeze({
  saved: 'Guardada. Ya sale así en todo el juego.',
  off: 'Apagada. Ya no saldrá más.',
  on: 'Encendida. Ya vuelve a salir.',
  back: 'Vuelve a salir la original.',
  started: 'Las partidas empezadas y los deberes ya mandados siguen con la de antes.',
  seen: 'Visto. Si alguien nuevo avisa, volverá a salir.',
  stale: 'El juego se ha actualizado y trae esta pregunta cambiada: ahora sale la nueva.',
  refused: 'Se apagó, pero sigue saliendo: el juego se ha actualizado y a su planeta le quedarían muy pocas preguntas. Puedes editarla.',
  askOff: { title: '¿Apagar esta pregunta?', message: 'No le saldrá a nadie. Puedes encenderla cuando quieras.', confirmLabel: 'Apagarla', cancelLabel: 'Cancelar' },
  askBack: { title: '¿Volver a la original?', message: 'Se perderá lo que has cambiado.', confirmLabel: 'Volver a la original', cancelLabel: 'Cancelar', danger: true },
});

export const pathOf = (id) => `/teacher/questions/${encodeURIComponent(id)}`;
/** Si al escribir otro profe se había adelantado, la pregunta como está ahora. */
export const newerItem = (e) => (e?.details?.reason === 'changed_meanwhile' ? e.details.item ?? null : null);

const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' });
const TIME = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: 'numeric', minute: '2-digit' });
const DATE = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'long' });
/** «hoy a las 10:32», «ayer a las 9:05», «el 3 de diciembre» */
export function whenText(iso) {
  const date = new Date(iso);
  const days = Math.round((Date.parse(DAY.format(new Date())) - Date.parse(DAY.format(date))) / 86_400_000);
  if (days > 1) return `el ${DATE.format(date)}`;
  return `${days === 1 ? 'ayer' : 'hoy'} a las ${TIME.format(date)}`;
}
