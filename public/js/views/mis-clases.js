// TriviGalaxia — MIS CLASES (docs/CLASES.md §5). Reparte cada ruta a su pantalla:
//
//   PROFE   #/mis-clases                       sus grupos                     (mis-clases/profe-lista.js)
//           #/mis-clases/:id                   deberes, alumnos, seguimiento  (mis-clases/profe-clase.js)
//           #/mis-clases/:id/deberes/nuevo     preparar deberes               (mis-clases/profe-deberes.js)
//           #/mis-clases/:id/deberes/:hid      resultados de unos deberes     (mis-clases/profe-informe.js)
//   ALUMNO  #/mis-clases                       deberes y clases               (mis-clases/alumno.js)
//           #/mis-clases/unirse(/:code)        entrar en una clase            (mis-clases/unirse.js)
import '/js/core/stale.js?e=2';   // siempre la primera: recarga las pestañas que se quedaron con una versión anterior
import { useCss } from '/js/core/dom.js';

export default async function misClases(ctx) {
  const teacher = Boolean(ctx.session.me?.isTeacher);
  await useCss(teacher ? '/css/views/mis-clases-profe.css' : '/css/views/mis-clases.css');
  if (ctx.path?.startsWith('/mis-clases/unirse')) return (await import('./mis-clases/unirse.js')).JoinView(ctx);
  if (!teacher) return (await import('./mis-clases/alumno.js')).StudentView(ctx);
  if (ctx.params.hid) return (await import('./mis-clases/profe-informe.js')).HomeworkReportView(ctx);
  if (ctx.path?.endsWith('/deberes/nuevo')) return (await import('./mis-clases/profe-deberes.js')).NewHomeworkView(ctx);
  if (ctx.params.id) return (await import('./mis-clases/profe-clase.js')).GroupView(ctx);
  return (await import('./mis-clases/profe-lista.js')).GroupsView(ctx);
}
