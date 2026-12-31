// TriviGalaxia — CREAR JUGADOR (asistente por pasos) · #/registro
//
//   1 ¿Quién?     «Alumno o alumna» / «Profe» (es una cuenta de profe: decisión del dueño). Con «Profe» aparece el campo
//                 «Contraseña de adultos del juego» (la de la instalación) y el servidor la comprueba al crear la cuenta.
//                 Si el servidor no la tiene configurada (GET /api/auth/register-options), se explica y solo se puede ser alumno.
//   2 Apodo       comprobación en vivo (GET /api/auth/available, con espera), consejo de seguridad e ideas de apodos
//   3 Contraseña  ver/ocultar y pistas que se van marcando
//   4 Curso       1.º a 6.º (ajusta la dificultad de las preguntas)
//   5 Avatar      los que el catálogo da de inicio (obtain: free) + ficha de jugador de muestra
//   → POST /api/auth/register (teacher + adultPassword si es profe) → el código de recuperación se enseña en
//     #/codigo-secreto (paso 6, registro-codigo.js)
//
// El borrador (tipo de cuenta, apodo, curso, avatar y paso; NUNCA las contraseñas) vive en sessionStorage para sobrevivir a una recarga.
// Respeta `?volver=` y todos los errores del servidor campo a campo (vuelve al paso del dato que falla).

import { h, useCss, fx, animate, pick, fmtOrdinal } from '../core/dom.js';
import { ACCOUNT, GRADES, DIFFICULTIES, gradeToDifficulty } from '/shared/constants.js';
import { AVATARS, findItem, DEFAULT_EQUIPPED } from '/shared/catalog.js';
import { Button, LinkButton, TextField, Chip, DifficultyChip, toast } from '../ui/index.js';
import { glyph, artIcon } from '../ui/glyphs.js';
import { avatarEl, icon } from '../art/index.js';
import { AuthScene, StepBar, cooldown, retrySeconds, safeReturnPath, pendingCode, rememberNewDay } from './registro/escena.js';

const DRAFT_KEY = 'tg:registro:borrador';
const PASOS = ['¿Quién?', 'Apodo', 'Contraseña', 'Curso', 'Avatar', 'Código'];
const PAUSA_MS = 900;        // sin teclear, antes de mirar si el apodo está libre: en 3.º se busca cada tecla, y con menos se preguntaría una vez por letra
const ADULT_MIN = 8;
const ADULT_MAX = 64;
const EDADES = { 1: '6-7 años', 2: '7-8 años', 3: '8-9 años', 4: '9-10 años', 5: '10-11 años', 6: '11-12 años' };
const FRASES = [
  ['¡Hola! ¿Vas a jugar tú o eres profe? Toca lo que te toque.', 'wave'],
  ['¡Vamos a crear tu jugador! Lo primero: un apodo de explorador.', 'happy'],
  ['Ahora, una contraseña secreta. ¡Que no la adivine nadie!', 'think'],
  ['¿En qué curso estás? Así te pongo preguntas a tu medida.', 'happy'],
  ['¡Elige tu personaje! Más adelante podrás conseguir muchos más.', 'cheer'],
];
const FRASES_PROFE = {
  0: ['¡Hola, profe! Para una cuenta de profe hace falta la contraseña de adultos del juego.', 'think'],
  1: ['¡Bienvenida o bienvenido, profe! Elige el apodo con el que te verán tus alumnos.', 'happy'],
  3: ['¿Con qué curso trabajas? Así te pongo preguntas de ese nivel cuando juegues.', 'happy'],
};
const TITULOS = [
  ['¿Quién eres?', 'Así preparo tu cuenta.'],
  ['Elige tu apodo', 'Así te verán los demás jugadores.'],
  ['Crea tu contraseña', 'La necesitarás cada vez que entres.'],
  ['¿En qué curso estás?', 'Sirve para ajustar la dificultad de las preguntas. Podrás cambiarlo en Ajustes.'],
  ['Elige tu avatar', 'Es tu personaje en el juego.'],
];

/* ---------- ideas de apodos (se generan aquí, sin servidor) ---------- */
const NOMBRES = ['Cometa', 'Luna', 'Astro', 'Rayo', 'Estrella', 'Meteoro', 'Cohete', 'Robot', 'Zorro', 'Panda', 'Pulpo', 'Ninja', 'Piloto', 'Dragón', 'Búho', 'Nebula', 'Órbita', 'Galaxia', 'Capitán', 'Pingu'];
const ADJETIVOS = ['Veloz', 'Azul', 'Genial', 'Lunar', 'Solar', 'Feliz', 'Curioso', 'Estelar', 'Turbo', 'Mágico', 'Listo', 'Valiente', 'Saltarín', 'Brillante', 'Cósmico', 'Risueño'];
function ideaDeApodo(base) {
  for (let i = 0; i < 30; i++) {
    const n = String(Math.floor(Math.random() * 90) + 10);
    const raiz = base && Math.random() < .7 ? base : null;
    const cand = raiz
      ? pick([`${raiz}${pick(ADJETIVOS)}`, `${raiz}${n}`, `${raiz}_${pick(ADJETIVOS)}`, `Super${raiz}`, `${pick(NOMBRES)}${raiz}`])
      : pick([`${pick(NOMBRES)}${pick(ADJETIVOS)}`, `${pick(NOMBRES)}${pick(ADJETIVOS)}${n}`, `${pick(NOMBRES)}_${pick(ADJETIVOS)}`, `${pick(NOMBRES)}${n}`]);
    if (ACCOUNT.usernameRegex.test(cand)) return cand;
  }
  return `Astro${Math.floor(Math.random() * 9000) + 1000}`;
}
function ideas(n, base) {
  const raiz = base && /^[A-Za-zñÑáéíóúÁÉÍÓÚüÜ]{3,9}$/.test(base) ? base[0].toUpperCase() + base.slice(1) : null;
  const out = new Set();
  for (let i = 0; i < 60 && out.size < n; i++) out.add(ideaDeApodo(raiz));
  return [...out];
}

/** Grupo de radio con botones grandes (curso, avatar). Flechas para moverse; devuelve { el, value, set(v), focus() }. */
function radioGrid({ options, value = null, label, className, render, onChange }) {
  let current = value;
  const btns = options.map((op) => h('button', { type: 'button', role: 'radio', class: className, aria: { checked: 'false', label: op.label }, 'on:click': () => choose(op.value, true) }, render(op)));
  const el = h('div', { role: 'radiogroup', aria: { label } }, btns);
  function sync() {
    const idx = options.findIndex((op) => op.value === current);
    btns.forEach((b, i) => { b.setAttribute('aria-checked', String(i === idx)); b.tabIndex = i === idx || (idx < 0 && i === 0) ? 0 : -1; });
  }
  function choose(v, user) {
    const changed = v !== current;
    current = v; sync();
    if (user) onChange?.(v, btns[options.findIndex((op) => op.value === v)], changed);
  }
  el.addEventListener('keydown', (e) => {
    const cols = Math.max(1, getComputedStyle(el).gridTemplateColumns.split(' ').length);
    const from = Math.max(0, btns.indexOf(document.activeElement));
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
    if (!step) return;
    e.preventDefault();
    const to = (from + step + btns.length) % btns.length;
    btns[to].focus(); choose(options[to].value, true);
  });
  sync();
  return { el, get value() { return current; }, set: (v) => choose(v, false), focus: () => (btns.find((b) => b.tabIndex === 0) ?? btns[0]).focus(), buttons: btns };
}

function readDraft() {
  try { const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null'); return d && typeof d === 'object' ? d : {}; } catch { return {}; }
}

export default async function registro(ctx) {
  await useCss('/css/views/registro.css');
  const volver = safeReturnPath(ctx.query.volver);
  const gratis = AVATARS.filter((a) => a.obtain?.type === 'free');
  const draft = readDraft();
  const state = {
    step: 0,
    teacher: draft.teacher === true,
    adultPassword: '',                 // nunca se guarda en el borrador
    username: typeof draft.username === 'string' ? draft.username.slice(0, ACCOUNT.usernameMax) : '',
    password: '',
    grade: GRADES.includes(draft.grade) ? draft.grade : null,
    avatar: gratis.some((a) => a.id === draft.avatar) ? draft.avatar : null,
  };
  const saveDraft = () => { try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ teacher: state.teacher, username: state.username, grade: state.grade, avatar: state.avatar, step: Math.min(state.step, 2) })); } catch { /* */ } };
  const punteroFino = window.matchMedia?.('(pointer: fine)').matches;

  /* ================================================================ */
  /* Paso 0 · ¿quién eres? (alumno o profe)                            */
  /* ================================================================ */
  // null = aún no se sabe (se pregunta al servidor); si falla la consulta, se deja intentar y decide el servidor.
  let profeDisponible = null;
  const roles = radioGrid({
    options: [
      { value: false, label: 'Alumno o alumna: voy a jugar y aprender', title: 'Alumno o alumna', sub: 'Voy a jugar, aprender y subir de nivel', art: 'jugar' },
      { value: true, label: 'Profe: es una cuenta de profe', title: 'Profe', sub: 'Es una cuenta de profe: puedo crear clases', art: 'clase' },
    ],
    value: state.teacher, label: '¿Quién eres?', className: 'registro-role',
    render: (op) => [h('span.registro-role__art', icon(op.art, { size: 46 })), h('span.registro-role__text', h('span.registro-role__title', op.title), h('span.registro-role__sub', op.sub)), h('span.registro-role__tick', glyph('check'))],
    onChange: (v, btn, changed) => {
      state.teacher = v; saveDraft(); ctx.sfx.play('select'); aviso.hidden = true;
      if (changed) fx.bump(btn, { duration: 320 });
      pintarProfe(true);
      escena.say(...(v ? FRASES_PROFE[0] : ['¡Genial! Vamos a crear tu jugador.', 'cheer']), v ? 0 : 1400);
    },
  });
  roles.el.classList.add('registro-roles');
  const fAdult = TextField({
    label: 'Contraseña de adultos del juego', name: 'adult-password', type: 'password', icon: 'candado', maxLength: 200,
    autocomplete: 'off', placeholder: 'La contraseña de adultos',
    hint: 'La misma que abre la Zona de adultos. Te la da quien gestiona este juego. No es la contraseña de tu cuenta.',
    onInput: (v) => { state.adultPassword = v; },
    onEnter: () => siguiente.press(),
  });
  const profeSinConfig = h('div.registro-tip.registro-tip--warn', { role: 'note', hidden: true }, icon('candado', { size: 30 }),
    h('span', h('b', 'En este juego todavía no se pueden crear cuentas de profe.'), ' Falta configurar la contraseña de adultos en el servidor: pide a quien lo gestiona que la ponga (variable ADULT_PASSWORD). Mientras, puedes crear una cuenta de alumno.'));
  const profeBox = h('div.registro-profe', { hidden: true },
    h('p.registro-tip', icon('clase', { size: 30 }), h('span', h('b', 'Una cuenta de profe puede crear clases'), ' para jugar con toda la clase a la vez desde la pizarra digital. Para que ningún alumno se haga profe, hace falta la contraseña de adultos del juego.')),
    fAdult, profeSinConfig);
  function pintarProfe(animar = false) {
    const sinConfig = state.teacher && profeDisponible === false;
    const wasHidden = profeBox.hidden;
    profeBox.hidden = !state.teacher;
    fAdult.hidden = sinConfig;
    profeSinConfig.hidden = !sinConfig;
    roles.buttons[1].classList.toggle('is-off', profeDisponible === false);
    if (animar && wasHidden && !profeBox.hidden) fx.slideUp(profeBox, { duration: 260 });
    if (animar && state.teacher && !sinConfig && punteroFino) queueMicrotask(() => fAdult.focus());
  }
  ctx.api.get('/auth/register-options', { signal: ctx.signal, timeout: 8000, silent429: true })
    .then((res) => { profeDisponible = res?.teacher?.available !== false; pintarProfe(); })
    .catch(() => { /* sin respuesta: lo decide el servidor al crear la cuenta */ });
  const pasoQuien = h('div.registro-step.registro-who', roles.el, profeBox);
  pintarProfe();

  /* ================================================================ */
  /* Paso 1 · apodo                                                    */
  /* ================================================================ */
  // estado de la comprobación: idle | short | invalid | checking | ok | bad | unknown
  let disponibilidad = { value: '', state: 'idle', message: '' };
  let checkTimer = 0, checkCtrl = null, checkWaiters = [];
  const settle = () => { const w = checkWaiters; checkWaiters = []; w.forEach((fn) => fn()); };

  const fUser = TextField({
    label: 'Tu apodo', name: 'username', placeholder: 'Por ejemplo: CometaVeloz', icon: 'perfil', maxLength: ACCOUNT.usernameMax,
    autocomplete: 'username', autofocus: punteroFino, value: state.username,
    hint: `De ${ACCOUNT.usernameMin} a ${ACCOUNT.usernameMax} letras o números, sin espacios.`,
    transform: (t) => t.replace(/\s+/g, ''),
    onInput: (v) => revisarApodo(v),
    onEnter: () => siguiente.press(),
  });
  const hintEl = fUser.querySelector('.field__hint');
  const statusEl = fUser.querySelector('.field__status');
  /** Error «suave» mientras escribe: sin sonido ni sacudida (eso se reserva para cuando pulsa «Siguiente»). */
  function softError(msg) {
    fUser.classList.remove('is-ok'); fUser.classList.add('is-error');
    statusEl.replaceChildren(glyph('cross')); hintEl.textContent = msg; fUser.input.setAttribute('aria-invalid', 'true');
  }
  function comprobando() {
    fUser.classList.remove('is-ok', 'is-error'); fUser.input.removeAttribute('aria-invalid');
    statusEl.replaceChildren(); hintEl.textContent = 'Mirando si está libre…';
  }

  function revisarApodo(raw, { inmediato = false } = {}) {
    const v = raw.trim();
    state.username = v; saveDraft();
    clearTimeout(checkTimer); checkCtrl?.abort(); checkCtrl = null;
    if (!v) { fUser.clearState(); disponibilidad = { value: v, state: 'idle' }; settle(); return; }
    if (v.length < ACCOUNT.usernameMin) {
      fUser.clearState(); hintEl.textContent = `Un poco más largo: mínimo ${ACCOUNT.usernameMin} letras.`;
      disponibilidad = { value: v, state: 'short', message: `El apodo necesita al menos ${ACCOUNT.usernameMin} letras o números.` }; settle(); return;
    }
    if (!ACCOUNT.usernameRegex.test(v)) {
      const message = 'Solo valen letras, números y el guion bajo ( _ ).';
      softError(message); disponibilidad = { value: v, state: 'invalid', message }; settle(); return;
    }
    disponibilidad = { value: v, state: 'checking' };
    comprobando();
    checkTimer = setTimeout(() => consultar(v), inmediato ? 0 : PAUSA_MS);
  }

  async function consultar(v) {
    const ctrl = checkCtrl = new AbortController();
    ctx.signal.addEventListener('abort', () => ctrl.abort(), { once: true });
    try {
      const res = await ctx.api.get('/auth/available', { query: { username: v }, signal: ctrl.signal, retries: 0, timeout: 8000, silent429: true });   // la pista explica que no se pudo comprobar
      if (ctrl.signal.aborted || state.username !== v) return;
      if (res.available) {
        disponibilidad = { value: v, state: 'ok' };
        fUser.setOk('¡Está libre! Te queda genial.');
        if (state.step === 1) escena.lumi.setMood('happy', 1200);
      } else {
        disponibilidad = { value: v, state: 'bad', message: res.message ?? 'Ese apodo no se puede usar. Prueba con otro.', reason: res.reason };
        softError(disponibilidad.message);
        if (res.reason === 'taken') pintarIdeas(v);
      }
    } catch (e) {
      if (e.name === 'AbortError') return;
      // límite de frecuencia o sin red: no bloqueamos; el servidor lo vuelve a comprobar al crear la cuenta
      disponibilidad = { value: v, state: 'unknown' };
      fUser.clearState();
      hintEl.textContent = ctx.api.is(e, 'rate_limited') ? 'Ahora no puedo comprobarlo (¡vas muy rápido!). Lo miramos al crear tu jugador.' : 'Ahora no puedo comprobar si está libre. Lo miramos al crear tu jugador.';
    } finally { if (checkCtrl === ctrl) checkCtrl = null; settle(); }
  }
  const esperaComprobacion = () => (disponibilidad.state === 'checking' ? new Promise((r) => checkWaiters.push(r)) : Promise.resolve());

  const listaIdeas = h('div.registro-ideas__list', { role: 'group', aria: { label: 'Ideas de apodos' } });
  function pintarIdeas(base) {
    listaIdeas.replaceChildren(...ideas(4, base).map((apodo) => h('button.registro-idea', {
      type: 'button', aria: { label: `Usar el apodo ${apodo}` },
      'on:click': (ev) => { ctx.sfx.play('pop'); fx.bump(ev.currentTarget, { duration: 320 }); fUser.value = apodo; revisarApodo(apodo, { inmediato: true }); fx.bump(fUser.querySelector('.field__box'), { duration: 360 }); },
    }, apodo)));
    fx.stagger(listaIdeas.children, { step: 45 });
  }
  const otras = LinkButton({ label: 'Otras ideas', onClick: () => { pintarIdeas(); escena.lumi.setMood('think', 900); } });
  const pasoApodo = h('div.registro-step',
    fUser,
    h('p.registro-tip', icon('escudo', { size: 30 }), h('span', h('b', 'No uses tu nombre real ni tus apellidos.'), h('span.registro-tip__more', ' Invéntate un apodo que solo tú conozcas: es más seguro y más divertido.'))),
    h('div.registro-ideas', h('div.registro-ideas__head', h('span.registro-ideas__title', '¿Sin ideas? Toca una'), otras), listaIdeas));

  /* ================================================================ */
  /* Paso 2 · contraseña                                               */
  /* ================================================================ */
  const marca = (cls, contenido, texto) => h('li', { class: cls }, h('span.registro-checks__mark', contenido), h('span', texto));
  const chkLargo = marca('', glyph('check'), `Tiene ${ACCOUNT.passwordMin} letras o números como mínimo`);
  const chkDistinta = marca('', glyph('check'), 'No es igual que tu apodo');
  const fPass = TextField({
    label: 'Tu contraseña secreta', name: 'new-password', type: 'password', placeholder: 'Escribe tu contraseña', icon: 'candado', maxLength: ACCOUNT.passwordMax,
    autocomplete: 'new-password', hint: 'Pulsa el ojo para ver lo que has escrito.',
    onInput: (v) => { state.password = v; pintarChecks(); },
    onEnter: () => siguiente.press(),
  });
  function pintarChecks() {
    const v = state.password;
    const largo = v.length >= ACCOUNT.passwordMin;
    const distinta = v.length > 0 && v.toLowerCase() !== state.username.toLowerCase();
    if (largo && !chkLargo.classList.contains('is-ok')) ctx.sfx.play('pop');
    chkLargo.classList.toggle('is-ok', largo);
    chkDistinta.classList.toggle('is-ok', distinta);
  }
  const pasoPass = h('div.registro-step',
    fPass,
    h('ul.registro-checks', { aria: { label: 'Pistas para una buena contraseña' } },
      chkLargo, chkDistinta,
      marca('is-tip', icon('cerebro', { size: 24 }), 'Que sea fácil de recordar para ti y difícil de adivinar para los demás'),
      marca('is-tip', icon('escudo', { size: 24 }), 'No se la digas a nadie (solo a tu familia)')));

  /* ================================================================ */
  /* Paso 3 · curso                                                    */
  /* ================================================================ */
  const cursoInfo = h('div.registro-grade__info', { role: 'status' });
  function pintarCurso() {
    if (!state.grade) { cursoInfo.replaceChildren(icon('cerebro', { size: 40 }), h('div.registro-grade__text', h('span.registro-grade__name', 'Toca tu curso'), h('span.registro-grade__desc', 'Si no vas al cole todavía o ya has terminado primaria, elige el que más se parezca a lo que sabes.'))); return; }
    const d = DIFFICULTIES[gradeToDifficulty(state.grade)];
    cursoInfo.replaceChildren(icon('cerebro', { size: 40 }),
      h('div.registro-grade__text',
        h('span.registro-grade__name', `${fmtOrdinal(state.grade)} de primaria`, DifficultyChip(d.id)),
        h('span.registro-grade__desc', `Empezarás con preguntas de nivel ${d.name.toLowerCase()} (${EDADES[state.grade]}). Si aciertas mucho, ¡el juego te las pondrá más difíciles!`)));
    fx.popIn(cursoInfo, { duration: 300 });
  }
  const cursos = radioGrid({
    options: GRADES.map((g) => ({ value: g, label: `${fmtOrdinal(g)} de primaria, ${EDADES[g]}` })), value: state.grade, label: 'Tu curso', className: 'registro-gradebtn',
    render: (op) => [h('span.registro-gradebtn__num', fmtOrdinal(op.value)), h('span.registro-gradebtn__age', EDADES[op.value])],
    onChange: (g, btn) => { state.grade = g; saveDraft(); ctx.sfx.play('select'); fx.bump(btn, { duration: 320 }); pintarCurso(); escena.lumi.setMood('happy', 1000); },
  });
  cursos.el.classList.add('registro-grades');
  pintarCurso();
  const pasoCurso = h('div.registro-step.registro-grade', cursos.el, cursoInfo);

  /* ================================================================ */
  /* Paso 4 · avatar                                                   */
  /* ================================================================ */
  const fichaAvatar = h('span.registro-card__avatar');
  const fichaNombre = h('span.registro-card__name');
  const fichaMeta = h('span.registro-card__meta');
  function pintarFicha() {
    // hasta que elige, la ficha enseña un hueco con «?» (no un personaje que parezca ya elegido)
    fichaAvatar.classList.toggle('is-empty', !state.avatar);
    fichaAvatar.replaceChildren(state.avatar
      ? avatarEl(state.avatar, { size: null, frame: DEFAULT_EQUIPPED.frame, animated: true })
      : h('span.registro-card__placeholder', { role: 'img', aria: { label: 'Aún sin personaje: elige uno' } }, '?'));
    fichaNombre.textContent = state.username || 'Tu apodo';
    fichaMeta.replaceChildren(
      Chip({ icon: 'estrella', label: 'Nivel 1', variant: 'accent' }),
      state.grade ? Chip({ label: `${fmtOrdinal(state.grade)} de primaria` }) : null,
      Chip({ label: findItem('title', DEFAULT_EQUIPPED.title)?.name ?? 'Aprendiz espacial' }));
  }
  const avatares = radioGrid({
    options: gratis.map((a) => ({ value: a.id, label: a.name, def: a })), value: state.avatar, label: 'Tu avatar', className: 'registro-avatar',
    render: (op) => [avatarEl(op.value, { size: null }), h('span', op.label), h('span.registro-avatar__tick', glyph('check'))],
    onChange: (id, btn, changed) => {
      state.avatar = id; saveDraft(); ctx.sfx.play('select'); pintarFicha();
      if (changed) { fx.bump(fichaAvatar, { duration: 380 }); ctx.particles.sparks(btn, { count: 8 }); escena.lumi.setMood('cheer', 1100); }
      aviso.hidden = true;
    },
  });
  avatares.el.classList.add('registro-avatars');
  const pasoAvatar = h('div.registro-step', avatares.el, h('div.registro-card', { aria: { label: 'Así será tu ficha de jugador' } }, fichaAvatar, h('span.registro-card__text', fichaNombre, fichaMeta)));

  /* ================================================================ */
  /* Navegación entre pasos                                            */
  /* ================================================================ */
  const pasos = [pasoQuien, pasoApodo, pasoPass, pasoCurso, pasoAvatar];
  const barra = StepBar({ steps: PASOS, current: 0, label: 'Pasos para crear tu jugador' });
  const aviso = h('div.registro-alert', { role: 'alert', hidden: true });
  const espera = h('div.registro-alert.registro-alert--wait', { role: 'status', hidden: true });
  const atras = Button({ label: 'Atrás', icon: 'back', variant: 'ghost', size: 'lg', sound: 'back', onClick: () => ir(state.step - 1) });
  const siguiente = Button({ label: 'Siguiente', iconRight: 'next', size: 'lg', shine: true, onClick: () => avanzar() });
  const yaTengo = LinkButton({ label: 'Ya tengo cuenta', onClick: () => ctx.navigate('/entrar', volver ? { query: { volver } } : undefined) });

  const escena = AuthScene(ctx, {
    mood: FRASES[0][1], say: FRASES[0][0], steps: barra,
    back: () => (state.step > 0 ? ir(state.step - 1) : ctx.back('/')),
    title: TITULOS[0][0], subtitle: TITULOS[0][1],
    content: [pasos[0], aviso, espera],
    footer: [yaTengo, atras, siguiente],
  });
  const bloqueo = cooldown(ctx, {
    key: 'registro', button: siguiente, note: espera,
    text: (t) => `Se han creado muchos jugadores desde aquí. Podrás crear el tuyo en ${t}.`,
  });

  function mostrarAviso(msg) {
    aviso.replaceChildren(artIcon('info'), h('span', msg)); aviso.hidden = false;
    animate(aviso, [{ transform: 'scale(.95)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: 'spring', fill: 'none' });
  }

  function enfocar(step) {
    if (step === 0) { if (state.teacher && !fAdult.hidden && punteroFino) fAdult.focus(); else roles.focus(); }
    else if (step === 1) { if (punteroFino) fUser.focus(); } else if (step === 2) { if (punteroFino) fPass.focus(); } else if (step === 3) cursos.focus(); else avatares.focus();
  }
  const titulo = (step) => (state.teacher && step === 3 ? ['¿Con qué curso trabajas?', 'Sirve para ajustar la dificultad de las preguntas cuando juegues tú. Podrás cambiarlo en Ajustes.'] : TITULOS[step]);
  const frase = (step) => (state.teacher && FRASES_PROFE[step] ? FRASES_PROFE[step] : FRASES[step]);

  async function ir(step, { animar = true, error } = {}) {
    step = Math.max(0, Math.min(pasos.length - 1, step));
    const prev = state.step;
    state.step = step; saveDraft();
    aviso.hidden = true;
    barra.setCurrent(step);
    escena.setTitle(...titulo(step));
    escena.say(frase(step)[0], frase(step)[1], 0);
    atras.hidden = step === 0; yaTengo.hidden = step !== 0;
    siguiente.setLabel(step === pasos.length - 1 ? (state.teacher ? '¡Crear mi cuenta de profe!' : '¡Crear mi jugador!') : 'Siguiente');
    if (step === 2) pintarChecks();
    if (step === 4) pintarFicha();
    const viejo = pasos[prev], nuevo = pasos[step];
    if (viejo !== nuevo || !nuevo.isConnected) {
      const dir = step >= prev ? 1 : -1;
      if (animar && viejo.isConnected) await animate(viejo, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-28 * dir}px)` }], { duration: 120, easing: 'in', fill: 'none' }).finished;
      if (state.step !== step) return;                       // otro cambio de paso llegó mientras tanto
      (viejo.isConnected ? viejo : escena.body.firstChild).replaceWith(nuevo);
      if (animar) animate(nuevo, [{ opacity: 0, transform: `translateX(${36 * dir}px)` }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'spring', fill: 'none' });
    }
    enfocar(step);
    if (error) error();
  }

  async function avanzar() {
    if (bloqueo.active) return;
    const step = state.step;
    if (step === 0) {
      if (!state.teacher) return ir(1);
      if (profeDisponible === false) { ctx.sfx.play('error'); fx.wiggle(profeSinConfig); escena.say('Ahora mismo solo puedo crear cuentas de alumno. ¡Pide ayuda a un adulto!', 'think', 2400); return; }
      const adulto = (state.adultPassword = fAdult.value).trim();
      if (!adulto) { fAdult.setError('Escribe la contraseña de adultos del juego (o elige «Alumno o alumna»).'); fAdult.focus(); return; }
      if (adulto.length < ADULT_MIN || adulto.length > ADULT_MAX) { fAdult.setError(`La contraseña de adultos tiene entre ${ADULT_MIN} y ${ADULT_MAX} caracteres. Revisa que esté bien escrita.`); fAdult.focus(); return; }
      return ir(1);
    }
    if (step === 1) {
      if (disponibilidad.value !== fUser.value.trim()) revisarApodo(fUser.value, { inmediato: true });
      else if (disponibilidad.state === 'checking') { clearTimeout(checkTimer); if (!checkCtrl) consultar(disponibilidad.value); }
      await esperaComprobacion();
      if (state.step !== 1) return;
      const d = disponibilidad;
      if (d.state === 'idle') { fUser.setError('Escribe un apodo para seguir.'); fUser.focus(); return; }
      if (d.state === 'short' || d.state === 'invalid' || d.state === 'bad') { fUser.setError(d.message); fUser.focus(); escena.say('¡Ese no vale! Prueba con otro o toca una de mis ideas.', 'think', 2200); return; }
      return ir(2);
    }
    if (step === 2) {
      const v = state.password = fPass.value;
      if (v.length < ACCOUNT.passwordMin) { fPass.setError(`La contraseña necesita al menos ${ACCOUNT.passwordMin} letras o números.`); fPass.focus(); return; }
      if (v.length > ACCOUNT.passwordMax) { fPass.setError(`La contraseña no puede pasar de ${ACCOUNT.passwordMax} letras.`); fPass.focus(); return; }
      if (v.toLowerCase() === state.username.toLowerCase()) { fPass.setError('No uses tu apodo como contraseña: sería muy fácil de adivinar.'); fPass.focus(); return; }
      return ir(3);
    }
    if (step === 3) {
      if (!state.grade) { ctx.sfx.play('error'); fx.wiggle(cursos.el); mostrarAviso('Toca tu curso para seguir.'); cursos.focus(); return; }
      return ir(4);
    }
    if (!state.avatar) { ctx.sfx.play('error'); fx.wiggle(avatares.el); mostrarAviso('Elige un personaje para seguir.'); avatares.focus(); return; }
    return crear();
  }

  let creando = false;
  async function crear() {
    if (creando) return;
    if (state.teacher && !state.adultPassword.trim()) return ir(0, { error: () => fAdult.setError('Escribe otra vez la contraseña de adultos del juego (no se guarda al recargar la página).') });
    if (!state.password) return ir(2, { error: () => fPass.setError('Escribe otra vez tu contraseña (no se guarda al recargar la página).') });
    creando = true;
    escena.say('¡Preparando tu nave…!', 'think', 0);
    try {
      const body = { username: state.username, password: state.password, grade: state.grade, avatar: state.avatar };
      if (state.teacher) Object.assign(body, { teacher: true, adultPassword: state.adultPassword });
      const res = await ctx.api.post('/auth/register', body, { silent429: true });   // cuenta atrás propia
      try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* */ }
      pendingCode.set({ username: res.user.username, code: res.recoveryCode, origin: 'registro', volver });
      rememberNewDay(ctx, res);
      ctx.sfx.play('unlock');
      ctx.session.setMe(res.user);                                     // desde aquí hay sesión: el código se enseña en su propia pantalla
      await ctx.navigate('/codigo-secreto', { replace: true, transition: 'slide' });
    } catch (e) {
      creando = false;
      if (e.name === 'AbortError') return;
      escena.say(frase(4)[0], 'sad-soft', 1800);
      const campo = e.details?.field;
      const reason = e.details?.reason;
      if (campo === 'adultPassword' || campo === 'teacher' || reason === 'adult_password_locked' || reason === 'adult_password_missing') {
        if (reason === 'adult_password_missing') { profeDisponible = false; pintarProfe(); }
        const left = Number(e.details?.attemptsLeft);
        const msg = reason === 'wrong_adult_password'
          ? `Esa no es la contraseña de adultos del juego.${left > 0 ? ` ${left === 1 ? 'Queda 1 intento' : `Quedan ${left} intentos`} antes de una pausa.` : ''}`
          : e.message;
        return ir(0, { error: () => { if (!fAdult.hidden) { fAdult.value = ''; state.adultPassword = ''; fAdult.setError(msg); } else mostrarAviso(msg); escena.say('¡Uy! Revisa la contraseña de adultos.', 'think', 2400); } });
      }
      if (ctx.api.is(e, 'rate_limited')) { bloqueo.start(retrySeconds(e)); escena.say('¡Uf, cuánta gente! Espera un poquito y lo intentamos otra vez.', 'think', 0); return; }
      if (campo === 'username') return ir(1, { error: () => { fUser.setError(e.message); disponibilidad = { value: state.username, state: 'bad', message: e.message }; if (ctx.api.is(e, 'conflict')) pintarIdeas(state.username); } });
      if (campo === 'password') return ir(2, { error: () => fPass.setError(e.message) });
      if (campo === 'grade') return ir(3, { error: () => mostrarAviso(e.message) });
      if (campo === 'avatar') { mostrarAviso(e.message); ctx.sfx.play('error'); return; }
      mostrarAviso(e.isNetwork ? 'No hay conexión con el juego. Comprueba el wifi y pulsa otra vez «¡Crear mi jugador!».' : ctx.api.messageOf(e));
      if (!e.isNetwork && !ctx.api.is(e, 'validation')) toast.error(ctx.api.messageOf(e), { id: 'registro' });
      else ctx.sfx.play('error');
    }
  }

  ctx.keys({ Escape: () => (state.step > 0 ? ir(state.step - 1) : ctx.back('/')) });
  ctx.onCleanup(() => { clearTimeout(checkTimer); checkCtrl?.abort(); });

  // estado inicial (borrador restaurado: como mucho hasta la contraseña, que nunca se guarda; un profe vuelve al
  // primer paso, porque la contraseña de adultos tampoco se guarda)
  pintarIdeas();
  atras.hidden = true;
  if (state.username) revisarApodo(state.username, { inmediato: true });
  const inicial = state.teacher ? 0 : state.username && draft.step >= 2 ? 2 : draft.step >= 1 ? 1 : 0;
  if (inicial) ir(inicial, { animar: false });

  return {
    el: escena.el,
    onShow() { escena.onShow(); if (state.step === 2 && punteroFino) fPass.focus(); },
  };
}
