// TriviGalaxia — MIS CLASES (docs/CLASES.md §5). Reparte cada ruta a su pantalla:
//
//   DOCENTE #/mis-clases                       sus grupos                              (mis-clases/profe-lista.js)
//           #/mis-clases/:id                   deberes, alumnos, mensajes, ajustes     (mis-clases/profe-clase.js)
//           #/mis-clases/:id/deberes/nuevo     mandar deberes (docs/DEBERES.md §14)     (mis-clases/mandar.js)
//           #/mis-clases/:id/crucigrama        un crucigrama con sus palabras, a la pizarra (mis-clases/crucigrama-clase.js)
//           #/mis-clases/:id/dibuja            sus mesas de «Dibuja y adivina»         (mis-clases/profe-dibuja.js)
//           #/mis-clases/:id/deberes/n/:aid    resultados de unos deberes              (mis-clases/nuevos-resultados.js)
//           #/mis-clases/:id/deberes/:hid      resultados de unos de antes             (mis-clases/profe-informe.js)
//           #/mis-clases/:id/alumno/:uid       ficha e informe de una persona          (mis-clases/nuevos-ficha.js)
//   ALUMNO  #/mis-clases                       deberes y clases               (mis-clases/alumno.js)
//           #/mis-clases/unirse(/:code)        entrar en una clase            (mis-clases/unirse.js)
import { useCss } from '/js/core/dom.js';

export default async function misClases(ctx) {
  const teacher = Boolean(ctx.session.me?.isTeacher);
  await Promise.all((teacher ? ['mis-clases-profe', 'visto-bueno', 'mandar'] : ['mis-clases']).map((name) => useCss(`/css/views/${name}.css`)));
  if (ctx.path?.startsWith('/mis-clases/unirse')) return (await import('./mis-clases/unirse.js')).JoinView(ctx);
  if (!teacher) return (await import('./mis-clases/alumno.js')).StudentView(ctx);
  if (ctx.params.aid) return (await import('./mis-clases/nuevos-resultados.js')).ResultsView(ctx);
  if (ctx.params.uid) return (await import('./mis-clases/nuevos-ficha.js')).PersonView(ctx);
  if (ctx.params.hid) return (await import('./mis-clases/profe-informe.js')).HomeworkReportView(ctx);
  if (ctx.path?.endsWith('/deberes/nuevo')) return (await import('./mis-clases/mandar.js')).SendView(ctx);
  if (ctx.path?.endsWith('/crucigrama')) return (await import('./mis-clases/crucigrama-clase.js')).ClassCrosswordView(ctx);
  if (ctx.path?.endsWith('/dibuja')) return (await import('./mis-clases/profe-dibuja.js')).DrawClassView(ctx);
  if (ctx.params.id) return (await import('./mis-clases/profe-clase.js')).GroupView(ctx);
  return (await import('./mis-clases/profe-lista.js')).GroupsView(ctx);
}
