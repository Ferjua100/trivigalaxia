// TriviGalaxia — CREAR JUGADOR (asistente por pasos) · #/registro
//
//   1 Apodo       comprobación en vivo (GET /api/auth/available, con espera), consejo de seguridad e ideas de apodos
//   2 Contraseña  ver/ocultar y pistas que se van marcando
//   3 Curso       1.º a 6.º (ajusta la dificultad de las preguntas)
//   4 Avatar      los que el catálogo da de inicio (obtain: free) + ficha de jugador de muestra
//   5 Adulto      «Para la persona adulta»: elige el PIN de la zona de adultos (dos casillas, sin que el niño lo vea).
//                 Obligatorio: las cuentas no tienen email y la puerta aritmética no distingue a un adulto de un niño
//                 mayor, así que el PIN se crea aquí, con la persona adulta delante (docs/SPEC.md §10, decisión del dueño)
//   → POST /api/auth/register (con adultPin) → el código de recuperación se enseña en #/codigo-secreto (paso 6, registro-codigo.js)
//
// El borrador (apodo, curso, avatar y paso; NUNCA la contraseña ni el PIN) vive en sessionStorage para sobrevivir a una recarga.
// Respeta `?volver=` y todos los errores del servidor campo a campo (vuelve al paso del dato que falla).

import { h, useCss, fx, animate, pick, fmtOrdinal } from '../core/dom.js';
import { ACCOUNT, GRADES, DIFFICULTIES, gradeToDifficulty } from '/shared/constants.js';
import { AVATARS, findItem, DEFAULT_EQUIPPED } from '/shared/catalog.js';
import { Button, LinkButton, TextField, Chip, DifficultyChip, toast } from '../ui/index.js';
import { glyph, artIcon } from '../ui/glyphs.js';
import { avatarEl, icon } from '../art/index.js';
import { AuthScene, StepBar, REGISTRO_PASOS, cooldown, retrySeconds, safeReturnPath, pendingCode, rememberNewDay } from './registro/escena.js';

const DRAFT_KEY = 'tg:registro:borrador';
const PASOS = REGISTRO_PASOS;
const PIN_CIFRAS = ACCOUNT.adultPinLength;
const EDADES = { 1: '6-7 años', 2: '7-8 años', 3: '8-9 años', 4: '9-10 años', 5: '10-11 años', 6: '11-12 años' };
const FRASES = [
  ['¡Vamos a crear tu jugador! Lo primero: un apodo de explorador.', 'wave'],
  ['Ahora, una contraseña secreta. ¡Que no la adivine nadie!', 'think'],
  ['¿En qué curso estás? Así te pongo preguntas a tu medida.', 'happy'],
  ['¡Elige tu personaje! Más adelante podrás conseguir muchos más.', 'cheer'],
  ['¡Ya casi está! Llama a una persona adulta y date la vuelta mientras escribe el PIN: ¡sin mirar!', 'wave'],
];
const TITULOS = [
  ['Elige tu apodo', 'Así te verán los demás jugadores.'],
  ['Crea tu contraseña', 'La necesitarás cada vez que entres.'],
  ['¿En qué curso estás?', 'Sirve para ajustar la dificultad de las preguntas. Podrás cambiarlo en Ajustes.'],
  ['Elige tu avatar', 'Es tu personaje en el juego.'],
  ['Para la persona adulta', `Elige un PIN de ${PIN_CIFRAS} cifras para la zona de adultos.`],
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
    username: typeof draft.username === 'string' ? draft.username.slice(0, ACCOUNT.usernameMax) : '',
    password: '',
    adultPin: '',
    grade: GRADES.includes(draft.grade) ? draft.grade : null,
    avatar: gratis.some((a) => a.id === draft.avatar) ? draft.avatar : null,
  };
  const saveDraft = () => { try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ username: state.username, grade: state.grade, avatar: state.avatar, step: Math.min(state.step, 1) })); } catch { /* */ } };
  const punteroFino = window.matchMedia?.('(pointer: fine)').matches;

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
    checkTimer = setTimeout(() => consultar(v), inmediato ? 0 : 450);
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
        if (state.step === 0) escena.lumi.setMood('happy', 1200);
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
    h('div.registro-ideas', h('div.registro-ideas__head', h('span.registro-ideas__title', '¿Sin ideas? Toca una'), otras), listaIdeas),
    h('p.registro-tip', icon('escudo', { size: 30 }), h('span', h('b', 'No uses tu nombre real ni tus apellidos.'), ' Invéntate un apodo que solo tú conozcas: es más seguro y más divertido.')));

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
      Chip({ label: findItem('title', DEFAULT_EQUIPPED.title)?.name ?? 'Explorador novato' }));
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
  /* Paso 5 · para la persona adulta: PIN de la zona de adultos        */
  /* ================================================================ */
  // Dos casillas (PIN y repetir), teclado numérico, ver/ocultar y comprobación en vivo. El PIN nunca va al borrador.
  const soloCifras = (t) => t.replace(/\D/g, '').slice(0, PIN_CIFRAS);
  const campoPin = (o) => {
    const f = TextField({
      type: 'password', inputmode: 'numeric', autocomplete: 'one-time-code', icon: 'candado',   // sin maxlength: soloCifras recorta DESPUÉS de quitar lo que no es cifra (así pegar «07 39» da 0739)
      revealLabel: 'PIN', transform: soloCifras, class: 'registro-pinfield', ...o,
    });
    f.input.setAttribute('pattern', '[0-9]*');                    // teclado de números también en iOS
    // que los gestores de contraseñas no lo guarden como la contraseña del apodo (el niño podría verlo allí)
    f.input.setAttribute('data-lpignore', 'true'); f.input.setAttribute('data-1p-ignore', ''); f.input.setAttribute('data-bwignore', '');
    return f;
  };
  const fPin = campoPin({
    label: `PIN de ${PIN_CIFRAS} cifras`, name: 'adult-pin', placeholder: '•'.repeat(PIN_CIFRAS),
    hint: 'Solo números. Evita 1234 o fechas.',
    onInput: (v) => { state.adultPin = v; pintarPin(); },
    onEnter: () => (fPin2.value ? siguiente.press() : fPin2.focus()),
  });
  const fPin2 = campoPin({
    label: 'Repite el PIN', name: 'adult-pin-repeat', placeholder: '•'.repeat(PIN_CIFRAS),
    hint: 'Escríbelo otra vez, igual.',
    onInput: () => pintarPin(),
    onEnter: () => siguiente.press(),
  });
  const chkCifras = marca('', glyph('check'), `Tiene ${PIN_CIFRAS} cifras`);
  const chkIguales = marca('', glyph('check'), 'Los dos PIN coinciden');
  function pintarPin() {
    const a = fPin.value, b = fPin2.value;
    const completo = a.length === PIN_CIFRAS;
    const iguales = completo && b === a;
    if (completo && !chkCifras.classList.contains('is-ok')) ctx.sfx.play('pop');
    if (iguales && !chkIguales.classList.contains('is-ok')) ctx.sfx.play('pop');
    chkCifras.classList.toggle('is-ok', completo);
    chkIguales.classList.toggle('is-ok', iguales);
    // la segunda casilla avisa en cuanto tiene todas las cifras y no coincide (sin sonido: el error «fuerte» llega al pulsar)
    if (b.length === PIN_CIFRAS && completo && !iguales) {
      fPin2.classList.remove('is-ok'); fPin2.classList.add('is-error'); fPin2.input.setAttribute('aria-invalid', 'true');
      fPin2.querySelector('.field__hint').textContent = 'No coincide con el primero. Revísalo.';
    } else if (iguales) fPin2.setOk('¡Coinciden!');
    else if (fPin2.classList.contains('is-ok') || fPin2.classList.contains('is-error')) fPin2.clearState();
    if (completo && !fPin.classList.contains('is-error')) fPin.setOk('PIN listo.'); else if (!completo && fPin.classList.contains('is-ok')) fPin.clearState();
  }
  const pasoAdulto = h('div.registro-step.registro-adult',
    h('div.registro-adult__intro',
      icon('adultos', { size: 44 }),
      h('div.registro-adult__text',
        h('p', h('b', 'Este paso es para una persona adulta'), ' (familia o docente).'),
        h('p', 'El PIN protege la ', h('b', 'zona de adultos'), ': permisos de juego online, avisos de descanso y datos de la cuenta. Elígelo ',
          h('b', 'sin que el niño o la niña lo vea'), ' y guárdalo bien. Si se olvida, se cambia con el código de recuperación del paso siguiente.'))),
    h('div.registro-adult__fields', fPin, fPin2),
    h('ul.registro-checks.registro-checks--row', { aria: { label: 'Comprobaciones del PIN' } }, chkCifras, chkIguales));

  /* ================================================================ */
  /* Navegación entre pasos                                            */
  /* ================================================================ */
  const pasos = [pasoApodo, pasoPass, pasoCurso, pasoAvatar, pasoAdulto];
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
    if (step === 0) { if (punteroFino) fUser.focus(); } else if (step === 1) { if (punteroFino) fPass.focus(); } else if (step === 2) cursos.focus(); else if (step === 3) avatares.focus();
    else if (punteroFino) (fPin.value.length === PIN_CIFRAS ? fPin2 : fPin).focus();
  }

  async function ir(step, { animar = true, error } = {}) {
    step = Math.max(0, Math.min(pasos.length - 1, step));
    const prev = state.step;
    state.step = step; saveDraft();
    aviso.hidden = true;
    barra.setCurrent(step);
    escena.setTitle(...TITULOS[step]);
    escena.say(FRASES[step][0], FRASES[step][1], 0);
    atras.hidden = step === 0; yaTengo.hidden = step !== 0;
    siguiente.setLabel(step === pasos.length - 1 ? '¡Crear mi jugador!' : 'Siguiente');
    if (step === 1) pintarChecks();
    if (step === 3) pintarFicha();
    if (step === 4) pintarPin();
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
      if (disponibilidad.value !== fUser.value.trim()) revisarApodo(fUser.value, { inmediato: true });
      else if (disponibilidad.state === 'checking') { clearTimeout(checkTimer); if (!checkCtrl) consultar(disponibilidad.value); }
      await esperaComprobacion();
      if (state.step !== 0) return;
      const d = disponibilidad;
      if (d.state === 'idle') { fUser.setError('Escribe un apodo para seguir.'); fUser.focus(); return; }
      if (d.state === 'short' || d.state === 'invalid' || d.state === 'bad') { fUser.setError(d.message); fUser.focus(); escena.say('¡Ese no vale! Prueba con otro o toca una de mis ideas.', 'think', 2200); return; }
      return ir(1);
    }
    if (step === 1) {
      const v = state.password = fPass.value;
      if (v.length < ACCOUNT.passwordMin) { fPass.setError(`La contraseña necesita al menos ${ACCOUNT.passwordMin} letras o números.`); fPass.focus(); return; }
      if (v.length > ACCOUNT.passwordMax) { fPass.setError(`La contraseña no puede pasar de ${ACCOUNT.passwordMax} letras.`); fPass.focus(); return; }
      if (v.toLowerCase() === state.username.toLowerCase()) { fPass.setError('No uses tu apodo como contraseña: sería muy fácil de adivinar.'); fPass.focus(); return; }
      return ir(2);
    }
    if (step === 2) {
      if (!state.grade) { ctx.sfx.play('error'); fx.wiggle(cursos.el); mostrarAviso('Toca tu curso para seguir.'); cursos.focus(); return; }
      return ir(3);
    }
    if (step === 3) {
      if (!state.avatar) { ctx.sfx.play('error'); fx.wiggle(avatares.el); mostrarAviso('Elige un personaje para seguir.'); avatares.focus(); return; }
      return ir(4);
    }
    if (!comprobarPin()) return;
    return crear();
  }

  /** Paso 5: no se puede crear el jugador sin un PIN de N cifras escrito dos veces igual. */
  function comprobarPin() {
    const a = state.adultPin = fPin.value, b = fPin2.value;
    if (a.length !== PIN_CIFRAS) {
      fPin.setError(a ? `Falta${PIN_CIFRAS - a.length === 1 ? '' : 'n'} ${PIN_CIFRAS - a.length} ${PIN_CIFRAS - a.length === 1 ? 'cifra' : 'cifras'}: el PIN tiene ${PIN_CIFRAS}.` : `Escribe un PIN de ${PIN_CIFRAS} cifras.`);
      fPin.focus(); escena.say('¡Hace falta el PIN de la persona adulta para terminar!', 'think', 2200); return false;
    }
    if (b !== a) {
      fPin2.value = ''; pintarPin();
      fPin2.setError(b ? 'Los dos PIN no coinciden. Escríbelo otra vez.' : 'Repite el PIN para comprobarlo.');
      fPin2.focus(); return false;
    }
    return true;
  }

  let creando = false;
  async function crear() {
    if (creando) return;
    if (!state.password) return ir(1, { error: () => fPass.setError('Escribe otra vez tu contraseña (no se guarda al recargar la página).') });
    if (!state.adultPin) return ir(4, { error: () => comprobarPin() });
    creando = true;
    escena.say('¡Preparando tu nave…!', 'think', 0);
    try {
      const res = await ctx.api.post('/auth/register', { username: state.username, password: state.password, grade: state.grade, avatar: state.avatar, adultPin: state.adultPin }, { silent429: true });   // cuenta atrás propia
      try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* */ }
      pendingCode.set({ username: res.user.username, code: res.recoveryCode, origin: 'registro', volver });
      rememberNewDay(ctx, res);
      ctx.sfx.play('unlock');
      ctx.session.setMe(res.user);                                     // desde aquí hay sesión: el código se enseña en su propia pantalla
      await ctx.navigate('/codigo-secreto', { replace: true, transition: 'slide' });
    } catch (e) {
      creando = false;
      if (e.name === 'AbortError') return;
      escena.say(FRASES[state.step]?.[0] ?? FRASES[4][0], 'sad-soft', 1800);
      const campo = e.details?.field;
      if (ctx.api.is(e, 'rate_limited')) { bloqueo.start(retrySeconds(e)); escena.say('¡Uf, cuánta gente! Espera un poquito y lo intentamos otra vez.', 'think', 0); return; }
      if (campo === 'username') return ir(0, { error: () => { fUser.setError(e.message); disponibilidad = { value: state.username, state: 'bad', message: e.message }; if (ctx.api.is(e, 'conflict')) pintarIdeas(state.username); } });
      if (campo === 'password') return ir(1, { error: () => fPass.setError(e.message) });
      if (campo === 'grade') return ir(2, { error: () => mostrarAviso(e.message) });
      if (campo === 'avatar') return ir(3, { error: () => { mostrarAviso(e.message); ctx.sfx.play('error'); } });
      if (campo === 'adultPin') return ir(4, { error: () => { fPin2.value = ''; pintarPin(); fPin.setError(e.message); fPin.focus(); } });
      mostrarAviso(e.isNetwork ? 'No hay conexión con el juego. Comprueba el wifi y pulsa otra vez «¡Crear mi jugador!».' : ctx.api.messageOf(e));
      if (!e.isNetwork && !ctx.api.is(e, 'validation')) toast.error(ctx.api.messageOf(e), { id: 'registro' });
      else ctx.sfx.play('error');
    }
  }

  ctx.keys({ Escape: () => (state.step > 0 ? ir(state.step - 1) : ctx.back('/')) });
  ctx.onCleanup(() => { clearTimeout(checkTimer); checkCtrl?.abort(); });

  // estado inicial (borrador restaurado: como mucho hasta la contraseña, que nunca se guarda)
  pintarIdeas();
  atras.hidden = true;
  if (state.username) revisarApodo(state.username, { inmediato: true });
  const inicial = state.username && draft.step >= 1 ? 1 : 0;
  if (inicial) ir(inicial, { animar: false });

  return {
    el: escena.el,
    onShow() { escena.onShow(); if (state.step === 1 && punteroFino) fPass.focus(); },
  };
}
