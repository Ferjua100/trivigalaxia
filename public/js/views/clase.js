// TriviGalaxia — MODO CLASE desde el lado del PROFESOR.
//
//   #/clase                  panel: nueva clase, mis informes y cómo funciona            (clase/panel.js)
//   #/clase?informe=<id>     informe completo de una clase (por alumno y por pregunta)  (clase/informe.js)
//   #/clase/:code            pantalla para PROYECTAR en la pizarra (el profesor no juega) (clase/proyector.js)
//
// Los alumnos entran por /unirse (o #/unirse) y juegan en #/sala/:code (pantallas del equipo online).

import '/js/core/stale.js?e=2';   // siempre la primera: recarga las pestañas que se quedaron con una versión anterior
import { useCss } from '/js/core/dom.js';

export default async function clase(ctx) {
  await useCss('/css/views/clase.css');
  if (ctx.params.code) {
    await useCss('/css/views/sala.css');            // reutiliza la clasificación animada de la sala (RankList)
    const { ProjectorView } = await import('./clase/proyector.js');
    return ProjectorView(ctx);
  }
  if (ctx.query.informe) {
    const { ReportView } = await import('./clase/informe.js');
    return ReportView(ctx);
  }
  const { PanelView } = await import('./clase/panel.js');
  return PanelView(ctx);
}
