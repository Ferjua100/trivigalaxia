// EL JUEGO EN LÍNEA, PARA SU PROFE: la pestaña «🌐 En línea» de la Zona del profesor y las clases que salen arriba en ella y en «🛡️ Clanes».
// Lo que enseña y lo que cambia lo dice el servidor (server/routes/royale-cuenta.js): solo sus clases.
import { clear, h } from '../../src/ui/dom.js';
import { connectOnline } from '../../src/ui/onlineClient.js';
import { openTeacherLeague } from '../../src/ui/screens/teacherLeague.js';
import { cambiaDeClase } from './enlinea.js';
import { conexion } from './firebase.js';

const CADA_MS = 5000;
const ESTADOS = { jugando: '⚔️ En una batalla', buscando: '🔎 Buscando rival', sala: '🟢 Dentro del juego' };

async function pide(ruta = '', metodo = 'GET', cuerpo) {
  const r = await fetch(`/api/royale/linea${ruta}`, { method: metodo, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: cuerpo && JSON.stringify(cuerpo) });
  if (!r.ok) throw new Error(`linea ${r.status}`);
  return r.json();
}

/**
 * Pinta en `body` sus clases y, debajo, lo que diga `pinta(clase, todo)`, que devuelve los trozos de la clase elegida.
 * @param {object} pantalla la Zona del profesor · @param {() => boolean} sigue ¿sigue en la pestaña?
 */
async function conClases(pantalla, body, sigue, pinta) {
  const { ctx } = pantalla, zona = h('div.te-linea', {}, h('p.mx-dim', {}, 'Cargando tus clases…'));
  body.append(zona);
  let todo;
  try { todo = await pide(); } catch {
    if (sigue()) zona.replaceChildren(h('p', {}, 'No se han podido cargar tus clases.'), h('button.btn.btn-small', { onclick: () => pantalla.renderPanel() }, '🔄 Probar otra vez'));
    return;
  }
  if (!sigue()) return;
  if (!todo.clases.length) { zona.replaceChildren(h('p.te-linea-nada', {}, 'Aún no tienes ninguna clase. Créala en «Mis clases», en el mapa de MultiGalaxia.')); return; }
  const clase = todo.clases.find(({ id }) => id === conexion.clase) ?? todo.clases[0];
  conexion.clase = clase.id;
  const elige = async ({ id }) => { ctx.audio?.play?.('click'); if (id === conexion.clase) return; await cambiaDeClase(ctx, id); if (sigue()) pantalla.renderPanel(); };
  clear(zona);
  if (todo.clases.length > 1) {
    zona.append(h('div.te-row', { role: 'group', 'aria-label': 'Tus clases', style: { display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' } },
      todo.clases.map((una) => h(`button.btn.btn-small${una === clase ? '.btn-primary' : ''}.te-linea-clase`, { 'aria-pressed': String(una === clase), onclick: () => elige(una) }, una.nombre))));
  }
  await pinta(zona, clase, todo);
}

export function pestanaEnLinea(pantalla, body) {
  const { ctx } = pantalla, vez = (pantalla.vezLinea = (pantalla.vezLinea ?? 0) + 1), sigue = () => pantalla.alive && pantalla.tab === 'online' && pantalla.vezLinea === vez && body.isConnected;
  const avisa = (texto, type = 'info') => ctx.ui.toast?.show(texto, { icon: type === 'info' ? '🌐' : '📡', type });
  body.append(h('h2', {}, '🌐 El juego en línea de tus clases'),
    h('p.mx-dim', {}, 'Juegan entre compañeros de la misma clase, sin escribir nada: solo hay frases ya hechas. Tú puedes entrar a mirar sin que te vean.'));
  return conClases(pantalla, body, sigue, (zona, primera, { cursoNuevo }) => {
    let clase = primera;
    const cartel = h('p.te-linea-cartel', { role: 'status', style: { fontWeight: 800 } }), lista = h('div.te-online-classes.te-linea-gente'), botones = h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '10px', margin: '12px 0' } });
    const cambia = async (hace, bien) => {
      for (const b of botones.children) b.disabled = true;
      try { clase = await hace(); if (sigue()) avisa(bien); } catch { if (sigue()) avisa('No se ha podido cambiar. Prueba otra vez.', 'warn'); }
      if (sigue()) { pintaGente(); pintaBotones(); }
    };
    const entra = async () => { ctx.audio?.play?.('click'); ctx.router.go('online'); };
    const liga = async () => {
      ctx.audio?.play?.('click');
      try { const { fb } = await connectOnline(ctx); if (sigue()) openTeacherLeague(ctx, fb, { code: fb.db.saludo.codigo, label: clase.nombre }); } catch { if (sigue()) avisa('No se ha podido abrir la tabla. Prueba otra vez.', 'warn'); }
    };
    const curso = async () => {
      if (await ctx.ui.modal.confirm('🎒 ¿Curso nuevo?', 'Las copas Online de todos los de esta clase se ponen a cero. Sus cartas, monedas y trofeos no se tocan. No se puede deshacer.', { okLabel: 'Empezar curso', cancelLabel: 'Cancelar' })) await cambia(() => pide(`/${clase.id}/curso`, 'POST'), 'Curso nuevo empezado.');
    };
    function pintaGente() {
      const { dentro, cerrada } = clase;
      cartel.textContent = cerrada ? '🔒 La sala está cerrada: nadie puede entrar ni buscar rival.' : dentro.length ? `🟢 Sala abierta · ${dentro.length === 1 ? 'hay 1 alumno' : `hay ${dentro.length} alumnos`} dentro` : '🟢 Sala abierta · ahora no hay nadie dentro';
      lista.replaceChildren(...dentro.map(({ apodo, estado, con }) => h('div.te-online-class', { dataset: { estado } }, h('b', {}, apodo), h('span', {}, ESTADOS[estado] + (con.length ? ` con ${con.join(', ')}` : '')))));
    }
    function pintaBotones() {
      const cerrada = !clase.cerrada;
      botones.replaceChildren(...[
        h(`button.btn.te-linea-cierra${clase.cerrada ? '.btn-primary' : ''}`, { onclick: () => cambia(() => pide(`/${clase.id}`, 'PUT', { cerrada }), cerrada ? 'Sala cerrada. Las batallas que ya habían empezado se acaban.' : 'Sala abierta.') }, clase.cerrada ? '🔓 Abrir la sala' : '🔒 Cerrar la sala'),
        clase.cerrada ? null : h('button.btn.btn-blue.te-linea-entra', { onclick: entra }, '👀 Entrar a mirar'),
        ctx.onlineLeague?.enabled?.() ? h('button.btn.te-linea-liga', { onclick: liga }, '🏆 Liga Online de la clase') : null,
        cursoNuevo ? h('button.btn.te-linea-curso', { onclick: curso }, '🎒 Curso nuevo') : null,
      ].filter(Boolean));
    }
    zona.append(cartel, botones, lista);
    pintaGente(); pintaBotones();
    const mira = async () => {
      if (!sigue()) return;
      const nueva = await pide().then(({ clases }) => clases.find(({ id }) => id === clase.id)).catch(() => null);
      if (!sigue()) return;
      if (nueva) { const otra = nueva.cerrada !== clase.cerrada; clase = nueva; pintaGente(); if (otra) pintaBotones(); }
      setTimeout(mira, CADA_MS);
    };
    setTimeout(mira, CADA_MS);
  });
}

/** «🛡️ Clanes»: se elige la clase y lo demás es la pestaña del juego (screens/teacherClans.js). */
export function pestanaClanes(pantalla, body, tabClans) {
  return conClases(pantalla, body, () => pantalla.alive && pantalla.tab === 'clans' && body.isConnected, (zona) => {
    const clanes = h('div');
    zona.append(clanes);
    return tabClans(pantalla, clanes);
  });
}
