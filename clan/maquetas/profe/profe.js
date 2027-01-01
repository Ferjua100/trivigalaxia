// MAQUETA · «Mis clases» → 4.º B → pestaña «Clan». Nada se guarda: los datos son inventados. Piezas y dibujos, los del juego.
//   ?ver=dia (nada que mirar) · avisos · leer · alumnos · clases · primera      &abre=horario | abrir | silenciar      &cerrado=1      &plan=tardes|todas|siempre|mano|mio
import { h, mount } from '/js/core/dom.js';
import { Button, IconButton, ScreenHeader, Segmented, Switch, Tabs, openModal, toast, glyph } from '/js/ui/index.js';
import { avatarEl, icon } from '/js/art/index.js';
const Q = new URLSearchParams(location.search), ver = Q.get('ver') ?? 'dia';
const G = { NoaCometa: ['Noa G.', 'michi'], LeoTurbo: ['Leo', 'rayo'], Pipa7: ['Pilar', 'nube'], DragoMax: ['Marcos', 'chispa'], LunaZeta: ['Lucía', 'unicornio'], SirPanda: ['Adrián', 'panda'], TintaFina: ['Vera', 'gota'], SamuRayo: ['Samuel', 'bolt'] };
const nom = (u) => G[u][0], cara = (u) => h('span.mcp-avatar', { aria: { hidden: 'true' } }, avatarEl(G[u][1], { size: null }));
const quien = (u) => h('span.mcp-who', h('b.mcp-who__name', nom(u)), h('span.mcp-who__user', u));
const S = { abierto: !Q.has('cerrado'), hasta: 'hoy a las 20:00', texto: ver === 'dia' ? 'frases' : 'propio', plan: Q.get('plan') ?? 'tardes' };
/** Lo que lee el profe en cuanto toca una opción: cómo ha quedado, no solo «guardado». */
const QUEDA = { tardes: [true, 'hoy a las 20:00', 'Abierto ahora, hasta las 20:00.'], todas: [true, 'hoy a las 21:00', 'Abierto ahora, hasta las 21:00.'], siempre: [true, 'que tú lo cierres', 'Abierto ahora. Se queda abierto.'], mano: [false, '', 'Cerrado. Lo abres tú, cuando quieras.'], mio: [false, '', 'Cerrado ahora. Se abre el viernes a las 21:30.'] };
if (Q.has('plan')) [S.abierto, S.hasta] = QUEDA[S.plan];
const PLANES = [['tardes', 'Por las tardes', 'De lunes a viernes, de 17:00 a 20:00'], ['todas', 'Todos los días', 'De 10:00 a 21:00, también sábados y domingos'], ['siempre', 'Siempre abierto', 'A cualquier hora, también en vacaciones'], ['mano', 'Solo cuando yo lo abra', 'Con el botón «Abrir ahora»'], ['mio', 'Las horas que yo diga', 'Elige días y horas, también de noche']];
const RATO = 'Abierto a esas horas, puede que no mires hasta el día siguiente.';

/* ---------- 1 · cómo está el chat ---------- */
const est = h('div.clp-caja.clp-estado');
const solo = () => S.plan === 'mano' || S.plan === 'siempre';   // cerrado a mano, no hay otro rato que lo abra
function estado() {
  const p = PLANES.find(([id]) => id === S.plan), t = S.abierto;
  mount(est, h('span.clp-luz', { class: { si: t } }, icon(t ? 'check' : 'candado', { size: 28, mono: true })),
    h('div', h('h2', t ? 'El chat está abierto' : 'El chat está cerrado'), h('p.clp-sub', t ? ['Hasta ', h('b', S.hasta), '. Lo que escriben lo ves aquí.'] : [solo() ? 'Hasta que tú lo abras' : ['Se abre solo ', h('b', 'mañana a las 17:00')], '. Pueden leer, no escribir.'])),
    h('div.clp-acc', t ? Button({ label: 'Cerrar', icon: 'candado', variant: 'secondary', onClick: () => { S.abierto = false; estado(); if (solo()) toast.success('Cerrado hasta que tú lo abras.'); else toast.success('Cerrado. Mañana a las 17:00 se abre solo.', { action: { label: 'Que no se abra', onClick() {} } }); } }) : Button({ label: 'Abrir ahora', icon: 'candado-abierto', onClick: abrir }),
      Button({ label: 'Horario', icon: 'reloj', variant: 'secondary', onClick: horario })),
    h('div.clp-como', h('div', h('b', '¿Cómo escriben?'), h('p.clp-sub', S.texto === 'frases' ? 'Con 84 frases preparadas y sus emotes.' : 'También con sus palabras. El filtro no lo para todo: échale un vistazo de vez en cuando.')),
      Segmented({ label: 'Cómo escriben en 4.º B', value: S.texto, options: [{ value: 'frases', label: 'Frases y emotes' }, { value: 'propio', label: 'También su texto' }], onChange: (v) => { S.texto = v; setTimeout(estado, 260); } })),
    S.texto === 'propio' ? h('div.clp-red', Switch({ checked: true, label: 'Si paso una semana sin mirarlo, que vuelva a frases', sub: 'En cuanto entres a mirar, vuelve solo. El horario no cambia.' })) : null,
    h('p.clp-sub', { style: { gridColumn: '1 / -1' } }, h('b', 'Horario: '), `${p[1].toLowerCase()} (${p[2].charAt(0).toLowerCase()}${p[2].slice(1)}).${solo() ? '' : ' En vacaciones, cerrado.'}`));
}
/** Lista propia y no <input type=time>: el navegador lo pinta en 12 horas si está en inglés. De cuarto en cuarto. */
const hora = (label, value) => h('select', { aria: { label } }, Array.from({ length: 96 }, (_, i) => `${Math.floor(i / 4)}:${String((i % 4) * 15).padStart(2, '0')}`).map((t) => h('option', { value: t, selected: t === value }, t)));
function abrir() {
  const m = openModal({ title: '¿Hasta cuándo lo abro?', size: 'sm', content: h('div.clp-listas', ['Media hora', 'Una hora', 'Dos horas', 'Hasta que yo lo cierre'].map((t, i) => Button({ label: t, block: true, variant: i === 1 ? 'primary' : 'secondary', onClick: () => { S.abierto = true; S.hasta = ['hoy a las 22:10', 'hoy a las 22:40', 'hoy a las 23:40', 'que tú lo cierres'][i]; estado(); m.close(); } })), h('p.clp-sub', 'Vale a cualquier hora, esté o no en tu horario. Después sigue el horario de siempre.')) });
}
function horario() {
  let sel = Q.get('plan') ?? S.plan; const L = ['L', 'M', 'X', 'J', 'V', 'S', 'D'], N = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'], dias = new Set([4, 5]);
  const caja = h('div.clp-listas', { role: 'radiogroup', aria: { label: 'Horario del chat' } }), pie = h('div.clp-listas');
  const linea = () => h('p.clp-linea', { role: 'status' }, icon('info', { size: 20 }), sel === 'mio' ? 'Viernes y sábado, de 21:30 a 1:00. ' + RATO : RATO);
  const ahora = h('p.clp-ahora', { role: 'status' }), dilo = () => mount(ahora, h('i', { class: { si: QUEDA[sel][0] } }), QUEDA[sel][2]);
  const guarda = () => { S.plan = sel; [S.abierto, S.hasta] = QUEDA[sel]; estado(); dilo(); };
  const pinta = () => { mount(caja, PLANES.map(([id, a, b]) => [h('button.clp-op', { type: 'button', role: 'radio', aria: { checked: String(id === sel) }, 'on:click': () => { sel = id; guarda(); pinta(); } }, h('i'), h('b', a), h('span', b)),
    id === 'mio' && sel === 'mio' ? h('div.clp-mio', h('div.clp-dias', { role: 'group', aria: { label: 'Días' } }, L.map((d, i) => h('button', { type: 'button', aria: { pressed: String(dias.has(i)), label: N[i] }, 'on:click': (e) => { if (dias.has(i)) dias.delete(i); else dias.add(i); e.currentTarget.setAttribute('aria-pressed', String(dias.has(i))); } }, d))),
      h('div.clp-horas', 'De', hora('Desde', '21:30'), 'a', hora('Hasta', '1:00'), h('span.clp-sub', 'del día siguiente')), h('div', Button({ label: 'Añadir otro rato', icon: 'anadir', size: 'sm', variant: 'ghost' }))) : null]));
  mount(pie, ['siempre', 'mio'].includes(sel) ? linea() : null, ['siempre', 'mano'].includes(sel) ? null : Switch({ checked: false, label: 'También en vacaciones y fiestas', sub: 'Las de Ajustes de la clase' })); };
  pinta(); dilo();
  const m = openModal({ title: '¿Cuándo está abierto?', content: h('div.clp-listas', ahora, caja, pie), actions: [Button({ label: 'Listo', onClick: () => m.close() })] });
}
function silenciar(u = 'DragoMax') {
  const m = openModal({ title: `Silenciar a ${nom(u)}`, size: 'sm', content: h('div.clp-listas', ['Una hora', 'Hasta mañana', 'Hasta que yo lo cambie'].map((t, i) => Button({ label: t, block: true, variant: i === 1 ? 'primary' : 'secondary', onClick: () => { toast.success(`${nom(u)} no puede escribir ${t.toLowerCase()}.`); m.close(); } })), h('p.clp-sub', `${nom(u)} podrá leer, pero no escribir ni mandar emotes. Lo sabrá solo ${nom(u)}; la clase, no.`), Switch({ checked: false, label: 'Parar también sus mensajes secretos' })) });
}

/* ---------- 2 · lo que necesita atención ---------- */
const btn = (label, o = {}) => Button({ label, size: 'sm', variant: 'secondary', ...o });
const quita = (e, dicho) => { e.currentTarget.closest('li').remove(); toast.success(dicho); };
const avisos = () => h('section.mcp-block', { aria: { label: 'Necesita tu atención' } }, h('h2.mcp-block__title', 'Necesita tu atención', h('span.mcp-block__n', '2')), h('ul.clp-avisos',
  h('li.mcp-msg__aviso.es-urgente.es-ayuda', h('div.mcp-msg__quien', cara('Pipa7'), h('div', h('b', 'Puede que pida ayuda: Pilar'), h('span', 'Hoy, 17:42 · No se ha enviado: solo lo ves tú'))), h('p.mcp-msg__texto', '«me pegan en el recreo y no lo sabe nadie»'),
    h('p.mcp-msg__guia', 'Puede ser una broma o puede ser de verdad. Habla con tranquilidad con quien lo ha escrito y sigue el protocolo de tu centro.'), h('div.mcp-msg__botones', Button({ label: 'Ya lo he visto', icon: 'check', size: 'sm', onClick: (e) => quita(e, 'Visto. Sigue guardado en «Leer el chat» 60 días.') }))),
  h('li.mcp-msg__aviso', h('div.mcp-msg__quien', cara('LunaZeta'), h('div', h('b', 'A Lucía no le ha gustado un mensaje'), h('span', 'Hoy, 18:03 · Lo escribió Marcos'))),
    h('p.clp-antes', h('b', 'Adrián: '), '¿Quién se viene a las cartas?'), h('p.mcp-msg__texto', '«Lucía no que siempre pierde»'),
    h('p.mcp-msg__guia', 'Hasta que decidas, Lucía no ve nada de Marcos. Marcos no lo sabe.'),
    h('div.mcp-msg__botones', Button({ label: 'Quitar el mensaje', icon: 'borrar', size: 'sm', onClick: (e) => quita(e, 'Quitado para toda la clase. Tú lo sigues teniendo 60 días.') }), btn('Dejarlo', { onClick: (e) => quita(e, 'Visto. Lucía vuelve a ver a Marcos.') }), btn('Silenciar a Marcos', { variant: 'ghost', onClick: () => silenciar() })))));
const ojo = () => h('section.mcp-block', h('div.clp-cab', h('h2.mcp-block__title', 'Échale un ojo'), btn('Todo bien', { icon: 'check', onClick: (e) => { e.currentTarget.closest('section').remove(); toast.success('Hecho.'); } }), h('p.clp-sub', 'El juego les preguntó antes de mandarlos, y los mandaron. Nadie se ha quejado.')), h('ul.clp-ojo', [['DragoMax', 'Leo es el peor portero jajaja', '18:06'], ['TintaFina', 'Marcos qué pesado', '18:09']].map(([u, t, x]) => h('li', cara(u), h('p', t, h('small', `${nom(u)} · ${x}`)), IconButton({ icon: 'borrar', label: 'Quitar este mensaje', size: 'sm', onClick: (e) => quita(e, 'Quitado para toda la clase.') })))));
const nada = () => h('section.clp-caja.clp-ok', h('span.clp-ok__v', icon('check', { size: 24, mono: true })), h('div', h('b', 'Nada que mirar'), h('p.clp-sub', '64 mensajes desde ayer y ninguna queja.')));
const pieza = (n) => h('img', { src: `/maquetas/planeta/piezas/${n}.webp`, alt: '' });
const planeta = () => h('section.mcp-block', h('h2.mcp-block__title', 'El planeta'), h('div.clp-caja.clp-planeta', h('span.clp-planeta__foto', pieza('ed-feria-2')), h('div', h('b', 'Hoy decoran Leo, Noa y Adrián'), h('p.clp-sub', 'En la feria, la playa y el bosque. Después les toca a Lucía, Marcos y Vera.')), h('div.clp-acc', btn('Verlo', { icon: 'ojo' }), btn('Dejarlo como ayer', { icon: 'recargar', variant: 'ghost' }))));
const mas = () => h('section.mcp-block', h('div.mcp-msg__botones.clp-mas', btn('Leer el chat', { icon: 'ojo', href: '?ver=leer' }), btn('Quién puede escribir', { icon: 'amigos', href: '?ver=alumnos' }), btn('Mensajes secretos', { icon: 'crucigrama' }), btn('Ajustes del clan', { icon: 'escudo' })), h('p.mcp-msg__pie', 'La clase sabe que lo lees todo. El chat se borra solo a los 30 días; lo que alguien ha marcado o el filtro ha parado, a los 60.'));

/* ---------- 3 · leer ---------- */
const M = (u, x, t, k, nota) => h('li.clp-m', { class: k }, u ? cara(u) : h('span', icon('adultos', { size: 34 })), h('div', h('span.clp-m__n', u ? nom(u) : 'Tú', h('small', x)), h('p', t), nota ? h('em', nota) : null), u && k !== 'quitado' && k !== 'parado' ? h('span.mcp-msg__acciones', IconButton({ icon: 'borrar', label: `Quitar el mensaje de ${nom(u)}`, size: 'sm' }), Button({ label: 'Silenciar', ariaLabel: `Silenciar a ${nom(u)}`, size: 'sm', variant: 'ghost', onClick: () => silenciar(u) })) : null);
const leer = () => [h('div.clp-cab', Button({ label: 'Clan', icon: 'atras', size: 'sm', variant: 'secondary', href: '?ver=avisos' }), Segmented({ size: 'sm', label: 'Qué se enseña', value: 'todo', options: [{ value: 'todo', label: 'Todo' }, { value: 'propio', label: 'Solo lo escrito por ellos' }] })),
  h('ol.clp-hilo', { aria: { label: 'El chat de 4.º B' } }, h('li.clp-dia', 'Hoy, miércoles 13 de enero'), M('SirPanda', '17:58', '¿Quién se viene a las cartas?', '', 'Con sala: se unieron 3'), M('NoaCometa', '17:59', '¡Yo me apunto!', 'frase'), M('DragoMax', '18:01', 'Lucía no que siempre pierde', 'quitado', 'Lo has quitado. La clase ya no lo ve; Marcos sabe que lo quitaste tú.'), M('LeoTurbo', '18:02', '¿El ejercicio 4 de mates cómo era?', ''), M('TintaFina', '18:04', 'Hay que pasar los metros a centímetros', ''), M('LeoTurbo', '18:05', 'eres un inutil', 'parado', 'No se envió: puede hacer daño'), M(null, '18:07', 'Mañana traed la autorización de la excursión.', 'profe', 'Fijado hasta mañana'), M('NoaCometa', '18:08', '¡Entendido!', 'frase')),
  h('div.clp-escribe', h('label', h('span.clp-sub', 'Escribe a la clase'), h('input.clp-in', { type: 'text', placeholder: 'Se verá que lo escribes tú', style: { width: '100%', minHeight: '3rem', marginTop: '.3rem', padding: '0 .9rem', border: 0, borderRadius: 'var(--r-md)', background: 'var(--surface-sunk)', color: 'var(--text)', font: '600 var(--fs-md)/1 var(--font-body)', boxShadow: 'inset 0 0 0 2px var(--line-strong)' } })), Button({ label: 'Enviar' }))];
/* ---------- 4 · quién puede escribir ---------- */
const PER = [{ value: 'todo', label: 'Todo' }, { value: 'frases', label: 'Solo frases' }, { value: 'nada', label: 'Nada' }];
const alumnos = () => [h('div.clp-cab', Button({ label: 'Clan', icon: 'atras', size: 'sm', variant: 'secondary', href: '?ver=avisos' }), h('p.clp-sub', 'Vale solo para el chat de esta clase. Los demás no se enteran.')), h('ul.clp-gente', Object.keys(G).map((u) => h('li', cara(u), h('div', quien(u), u === 'DragoMax' ? h('small', 'Silenciado hasta mañana a las 8:00') : u === 'SamuRayo' ? h('small', 'Online apagado en la Zona de adultos: no entra al chat') : null), u === 'SamuRayo' ? null : Segmented({ size: 'sm', label: `Qué puede escribir ${nom(u)}`, value: u === 'DragoMax' ? 'nada' : u === 'NoaCometa' ? 'frases' : 'todo', options: PER, onChange: (v) => v === 'nada' && silenciar(u) }))))];
/* ---------- todas mis clases ---------- */
const clases = () => h('ul.clp-clases', [['4.º B', '4.º', '#3F6DFF', true, 'Abierto hasta las 20:00 · Nada que mirar'], ['4.º A', '4.º', '#EE7A0E', true, '2 cosas que mirar · Puede que alguien pida ayuda'], ['Ajedrez del jueves', '', '#0FA391', false, 'Cerrado · Se abre solo el jueves a las 16:00']].map(([n, c, col, on, t], i) => h('li.clp-caja', h('span.mcp-emblem', { style: { '--clase': col } }, c || icon('clase', { size: null, mono: true })), h('div', h('h3', n), h('p.clp-sub', i === 1 ? h('b', t) : t)), i === 1 ? Button({ label: 'Verlo', size: 'sm' }) : Button({ label: on ? 'Cerrar' : 'Abrir ahora', size: 'sm', variant: 'secondary' }))));
/* ---------- la primera vez ---------- */
const primera = () => h('div.clp-caja.clp', h('div', h('h2.mcp-block__title', 'Preparar el clan de 4.º B'), h('p.clp-sub', 'Todo viene puesto. Cámbialo cuando quieras.')),
  h('ol.clp-clases', [['1', '¿Conoces a todos?', '24 personas han entrado con el código. Solo entran al chat las que tú conozcas.', 'Ver los 24'], ['2', 'El chat', 'Abierto de lunes a viernes, de 17:00 a 20:00.', 'Cambiar'], ['3', 'Cómo escriben', 'Con frases preparadas y emotes. Su propio texto, apagado.', 'Cambiar'], ['4', 'Escudo y nombre', 'Los vota la clase: cinco minutos, o cuando quieras.', 'Empezar']].map(([n, a, b, c]) => h('li', h('span.mcp-emblem', { style: { '--clase': '#6C4DF6' } }, n), h('div', h('h3', a), h('p.clp-sub', b)), Button({ label: c, size: 'sm', variant: 'secondary' })))),
  h('p.clp-linea', icon('info', { size: 20 }), 'Lo lees todo y la clase lo sabe: se lo decimos al entrar.'), Button({ label: 'Crear el clan', icon: 'check', block: true, onClick: () => { location.search = '?ver=dia'; } }));

/* ---------- la página ---------- */
await Promise.all(['600 16px Fredoka', '700 16px Nunito'].map((f) => document.fonts.load(f)));
estado();
const dentro = { dia: () => [est, nada(), planeta(), mas()], avisos: () => [est, avisos(), ojo(), mas()], leer, alumnos, primera: () => [primera()] };
const cab = ver === 'clases' ? ScreenHeader({ title: 'Mis clases', icon: 'clase', back: '/inicio' }) : ScreenHeader({ title: '4.º B', icon: 'clase', back: '/mis-clases', subtitle: '4.º de primaria · 24 alumnos' });
const cuerpo = ver === 'clases' ? h('div.clp', clases()) : Tabs({ label: 'Apartados de la clase', class: 'mcp-tabs', value: 'clan', tabs: [{ id: 'deberes', label: 'Deberes', icon: 'misiones', content: h('p') }, { id: 'alumnos', label: 'Alumnos', icon: 'amigos', content: h('p') }, { id: 'seguimiento', label: 'Seguimiento', icon: 'ranking', content: h('p') }, { id: 'clan', label: 'Clan', icon: 'escudo', badge: ver === 'avisos' ? h('span.chip.mcp-tabcount.is-warn', '2') : null, content: h('div.clp', dentro[ver]()) }, { id: 'ajustes', label: 'Ajustes', icon: 'ajustes', content: h('p') }] });
document.getElementById('view').append(h('section.mcp.mcp-class', cab, cuerpo));
({ horario, abrir, silenciar })[Q.get('abre')]?.(); void glyph;
document.body.dataset.lista = '1';
