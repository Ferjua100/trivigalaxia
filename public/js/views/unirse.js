// TriviGalaxia — UNIRSE CON CÓDIGO · #/unirse y #/unirse/:code   (auth 'any')
//
// Casillas grandes para el código de 5 caracteres → GET /api/online/rooms/:code → entrada:
//   · con sesión: `room_join` y directo a #/sala/:code.
//   · sin sesión: solo el MODO CLASE admite invitados → pide un apodo (2-16 letras, números y espacios; el filtro
//     de palabras y los repetidos los decide el servidor: bad_name / name_taken) y entra con /ws?guest=1.
//     Un torneo de clase (docs/TORNEO.md) va igual, pero entra por su propio cliente y en su pantalla, #/torneo/:code.
//     Si la sala no es de clase explica que hace falta cuenta (→ /entrar?volver=/unirse/CODIGO).
// Mensajes claros para código inexistente, sala llena, cerrada por el anfitrión, ya empezada o terminada, y sin conexión.
//
// Los códigos de clase (docs/CLASES.md) tienen 6: quien llega con uno —pegado, en el enlace o tecleado— encuentra el
// camino a #/mis-clases/unirse.
//
// Usa la escena de las pantallas de entrada (views/registro/escena.js) para que el alumno invitado vea lo mismo
// que en la portada: Lumi guiando a la izquierda y un panel a la derecha.

import { h, useCss, animate, fx, plural } from '/js/core/dom.js';
import { GROUPS, ROOM } from '/shared/constants.js';
import { Button, LinkButton, TextField, CodeInput, askReload, isOutdated } from '/js/ui/index.js';
import { artIcon } from '/js/ui/glyphs.js';
import { icon } from '/js/art/index.js';
import { AuthScene } from '/js/views/registro/escena.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { roomTarget } from '/js/online/room-path.js';

const NAME_KEY = 'tg:online:guest-name';
const MODE = {
  class: { name: 'Modo clase', icon: 'clase' },
  private: { name: 'Sala privada', icon: 'sala' },
  quick: { name: 'Batalla rápida', icon: 'online' },
  race: { name: 'Carrera de crucigramas', icon: 'sala' },
  duo: { name: 'Crucigrama a dúo', icon: 'sala' },
  board: { name: 'El Gran Viaje', icon: 'ruleta' },
  tournament: { name: 'Torneo', icon: 'bandera' },
};
const letters = (s) => [...String(s ?? '').toUpperCase()].filter((c) => ROOM.codeAlphabet.includes(c)).join('');
const cleanCode = (s) => letters(s).slice(0, ROOM.codeLength);
const isClassCode = (s) => letters(s).length === GROUPS.codeLength;
const cleanName = (s) => String(s ?? '').replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s{2,}/g, ' ').slice(0, 16);
const remembered = () => { try { return sessionStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } };
const remember = (n) => { try { sessionStorage.setItem(NAME_KEY, n); } catch { /* modo privado */ } };

export default async function unirse(ctx) {
  await Promise.all([useCss('/css/views/registro.css'), useCss('/css/views/unirse.css')]);
  if (isClassCode(ctx.params.code)) { ctx.navigate('/mis-clases/unirse/:code', { params: { code: letters(ctx.params.code) }, replace: true }); return h('div'); }
  const authed = () => ctx.session.authed;
  const home = () => (authed() ? '/online' : '/');
  let room = null;              // respuesta de GET /online/rooms/:code
  let checking = 0;             // ficha de la comprobación en vuelo
  let entering = false;
  let retryEnter = false;       // «Reintentar» tras un fallo de red entrando con cuenta

  /* ---------- piezas ---------- */
  const code = CodeInput({
    label: 'Código de la sala', autofocus: true, value: cleanCode(ctx.params.code),
    hint: 'Son 5 letras y números. Te lo dice quien ha creado la sala.',
    onChange: (v) => { if (v.length < ROOM.codeLength) reset(); },
    onComplete: (v) => check(v),
  });
  /* ¿código de clase? Al pegarlo se va directo; al teclearlo, la 6.ª letra seguida se recuerda para el enlace de abajo */
  let sixth = '', lastKeyAt = 0;
  const toClass = (c = '') => ctx.navigate(c ? '/mis-clases/unirse/:code' : '/mis-clases/unirse', c ? { params: { code: c } } : undefined);
  code.addEventListener('paste', (e) => {
    const text = e.clipboardData?.getData('text') ?? '';
    if (isClassCode(text)) { e.preventDefault(); e.stopPropagation(); toClass(letters(text)); }
  }, true);
  code.addEventListener('beforeinput', (e) => {
    const ch = letters(e.data), now = Date.now();
    sixth = ch.length === 1 && code.value.length === ROOM.codeLength && e.target === code.querySelector('input:last-of-type') && now - lastKeyAt < 1500 ? code.value + ch : '';
    lastKeyAt = now;
    if (sixth) paintClassLink();
  }, true);
  const classLink = LinkButton({ label: '', onClick: () => toClass(sixth) });
  const paintClassLink = () => { classLink.textContent = sixth ? `Mi código es ${sixth}: es de mi clase` : `Mi código tiene ${GROUPS.codeLength}: es de mi clase`; };
  paintClassLink();
  const info = h('div.unirse-room', { hidden: true, aria: { live: 'polite' } });
  const stepBox = h('div.unirse-step');
  const alertBox = h('div.registro-alert', { role: 'alert', hidden: true });
  const main = Button({ label: 'Comprobar código', iconRight: 'next', size: 'lg', shine: true, onClick: () => primary() });
  const links = h('div.registro-links');

  const scene = AuthScene(ctx, {
    mood: 'wave', say: '¡Hola! Escribe el código de la sala y te llevo con tus amigos.',
    title: 'Unirse a una sala', subtitle: 'Escribe el código que te han dado.',
    back: () => ctx.back(home()), logoHref: authed() ? '#/inicio' : '#/',
    content: [code, info, stepBox, alertBox],
    footer: [main, links],
    class: 'unirse',
  });
  scene.footer.classList.add('registro-footer--stack');

  const showAlert = (msg, kind = 'info') => {
    alertBox.replaceChildren(artIcon(kind), h('span', msg)); alertBox.hidden = false;
    animate(alertBox, [{ transform: 'scale(.95)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: 'spring', fill: 'none' });
  };

  /* ---------- pasos ---------- */
  let step = 'code';            // code | checking | name | account | blocked | entering
  let nameField = null;

  function setStep(next) {
    step = next;
    alertBox.hidden = true;
    stepBox.replaceChildren(); links.replaceChildren();
    main.hidden = false; main.setLoading(false); main.setDisabled(false);
    if (next === 'code') {
      info.hidden = true; main.setLabel('Comprobar código');
      scene.setTitle('Unirse a una sala', 'Escribe el código que te han dado.');
      if (!authed()) links.append(LinkButton({ label: 'Ya tengo cuenta', onClick: () => ctx.navigate('/entrar', { query: { volver: backPath() } }) }));
      paintClassLink(); links.append(classLink);
    } else if (next === 'checking') {
      main.setLabel('Comprobando…'); main.setLoading(true);
    } else if (next === 'name') {
      main.setLabel('¡Entrar!');
      scene.setTitle('¿Cómo te llamas?', 'Así te verán tu profe y tu clase.');
      nameField = TextField({
        label: 'Tu nombre', name: 'apodo', icon: 'perfil', placeholder: 'Por ejemplo: Lucía', maxLength: 16, minLength: 2, value: remembered(),
        hint: 'Entre 2 y 16 letras. Sin apellidos ni datos personales.', autocapitalize: 'words',
        transform: cleanName, onEnter: () => main.press(),
      });
      stepBox.append(nameField);
      links.append(LinkButton({ label: 'Tengo cuenta: entrar con ella', onClick: () => ctx.navigate('/entrar', { query: { volver: backPath() } }) }));
      scene.say('¡Sala encontrada! Dime tu nombre y entramos. No hace falta cuenta.', 'happy', 2200);
      fx.popIn(nameField, { duration: 320 });
      setTimeout(() => nameField?.focus(), 60);
    } else if (next === 'account') {
      main.setLabel('Entrar con mi cuenta');
      scene.setTitle('Esta sala necesita cuenta', 'Las salas privadas son para jugadores con cuenta.');
      stepBox.append(h('p.unirse-note', artIcon('info'), h('span', 'Entra con tu jugador (o crea uno gratis) y volverás aquí con el código ya puesto.')));
      links.append(LinkButton({ label: 'Crear un jugador nuevo', onClick: () => ctx.navigate('/registro', { query: { volver: backPath() } }) }));
      scene.say('Para esta sala hace falta tener un jugador. ¡Se crea en un minuto!', 'point', 0);
    } else if (next === 'blocked') {
      main.setLabel('Probar otro código');
    } else if (next === 'entering') {
      main.setLabel('Entrando…'); main.setLoading(true);
    }
  }
  const backPath = () => (code.value.length === ROOM.codeLength ? `/unirse/${code.value}` : '/unirse');

  function reset() {
    checking++; room = null;
    if (step !== 'code') { code.setHint('Son 5 letras y números. Te lo dice quien ha creado la sala.'); setStep('code'); }
  }

  function paintRoom(r) {
    const m = MODE[r.game === 'tournament' ? 'tournament' : r.mode] ?? MODE.private;
    const title = r.title?.trim() || (r.game === 'tournament' ? `Torneo de ${r.hostName}` : r.mode === 'class' ? `Clase de ${r.hostName}` : `Sala de ${r.hostName}`);
    info.replaceChildren(
      h('span.unirse-room__icon', { aria: { hidden: 'true' } }, icon(m.icon, { size: null })),
      h('span.unirse-room__text',
        h('strong', title),
        h('span', `${m.name} · ${r.players ? `${plural(r.players, 'jugador', 'jugadores')} dentro` : 'todavía no ha entrado nadie'}`)),
      h('span.unirse-room__code', { aria: { label: `Código ${r.code}` } }, r.code));
    info.hidden = false;
    fx.popIn(info, { duration: 320 });
  }

  /* ---------- comprobar el código ---------- */
  async function check(value) {
    const c = cleanCode(value);
    if (c.length < ROOM.codeLength) { code.setError('Faltan letras: el código tiene 5.'); code.focus(); return; }
    const mine = ++checking;
    setStep('checking');
    try {
      const res = await ctx.api.get(`/online/rooms/${encodeURIComponent(c)}?juegos=1&tablero=1&torneo=1`, { signal: ctx.signal, retries: 1, silent401: true });
      if (mine !== checking) return;
      room = res.room;
      paintRoom(room);
      code.setOk('¡Sala encontrada!');
      ctx.sfx.play('unlock');
      if (room.game === 'crosswords' || room.game === 'board' || (room.game === 'tournament' && (authed() || !room.guestsAllowed))) return otherGame(room);
      // ¿ya tengo asiento en esa sala? (invitado que recarga, o jugador que vuelve): directo
      if (await seatedAlready(room)) return go(room);
      // Clase cerrada por el profe: el alumno invitado que se cayó y perdió su identidad recupera su sitio
      // escribiendo su mismo nombre, así que se le deja intentarlo (si no estaba dentro, el servidor dirá room_locked).
      if (room.reason === 'locked' && room.guestsAllowed && !authed()) {
        setStep('name');
        showAlert('Tu profe ha cerrado la entrada a la clase. Si ya estabas dentro, escribe el mismo nombre de antes para volver a tu sitio.');
        scene.say('Si ya estabas en la clase, dime tu nombre de antes.', 'think', 0);
        return undefined;
      }
      if (!room.joinable) return blocked(room);
      if (authed()) return enter();
      setStep(room.guestsAllowed ? 'name' : 'account');
    } catch (e) {
      if (e.name === 'AbortError' || mine !== checking) return;
      setStep('code');
      if (e.status === 404 || e.code === 'not_found') {
        code.setError(sixth ? '¿Tiene 6 letras? Entonces es de tu clase: pulsa abajo.' : 'No hay ninguna sala con ese código. Revisa que esté bien escrito.');
        scene.say('Mmm… ese código no me suena. Míralo otra vez, letra a letra.', 'think', 2600);
        code.focus();
      } else if (e.code === 'validation') {
        code.setError('Ese código no vale. Son 5 letras y números.');
      } else if (e.code === 'rate_limited') {
        showAlert('Has probado muchos códigos seguidos. Espera un minuto y vuelve a intentarlo.');
      } else {
        ctx.sfx.play('error');
        showAlert(e.isNetwork ? 'No hay conexión con el juego. Comprueba el wifi y pulsa «Comprobar código» otra vez.' : ctx.api.messageOf(e), e.isNetwork ? 'sin-conexion' : 'info');
        scene.say('¡Vaya! No he podido mirar ese código. Probamos otra vez.', 'sad-soft', 2400);
      }
    }
  }

  /** Una sala de Crucigramas o de «El Gran Viaje», o un torneo: siempre con cuenta (en el torneo de clase, también sin ella: `enter`), y entra su propia pantalla (que vale también para volver al sitio). */
  function otherGame(r) {
    if (!authed()) { setStep('account'); return undefined; }
    entering = true;
    scene.say(r.game === 'board' ? '¡Buen viaje!' : r.game === 'tournament' ? '¡A por el torneo!' : '¡A por ese crucigrama!', 'celebrate', 0);
    const [path, to] = roomTarget(r);
    return ctx.navigate(path, { ...to, replace: true });
  }

  /** El cliente del torneo solo se trae si hace falta. */
  const tournaments = async () => (await import('/js/online/tournament-client.js')).tournaments;
  const isTour = (r) => r.game === 'tournament';
  const isClass = (r) => r.mode === 'class' || r.kind === 'class';
  async function seatedAlready(r) {
    if (!authed() && !rc.hasGuestToken()) return false;
    try {
      const s = isTour(r) ? await (await tournaments()).connect({ guest: true, timeout: 5000 }) : await rc.connect({ guest: true, timeout: 5000 });
      return s?.room?.code === r.code;
    } catch { return false; }
  }

  function blocked(r) {
    setStep('blocked');
    const text = r.reason === 'full' ? 'La sala está llena. Pídele a quien la ha creado que haga otra.'
      : r.reason === 'in_progress' ? 'La partida ya ha empezado. Espera a la siguiente o pide otro código.'
        : r.reason === 'locked' ? (isClass(r) ? 'Tu profe ha cerrado la entrada a la clase. Si tenías que estar dentro, díselo.' : 'Quien ha creado la sala ha cerrado la entrada: ya no puede entrar nadie más.')
          : 'Esa partida ya ha terminado. Pide un código nuevo.';
    code.setError(r.reason === 'full' ? 'Sala llena.' : r.reason === 'in_progress' ? 'Partida ya empezada.' : r.reason === 'locked' ? 'Sala cerrada.' : 'Partida terminada.');
    showAlert(text);
    scene.say(r.reason === 'full' ? '¡Uy, no cabe nadie más! Habrá que hacer otra sala.'
      : r.reason === 'locked' ? '¡Vaya! La puerta de esta sala ya está cerrada.' : '¡Llegamos tarde a esa! Pide otro código.', 'sad-soft', 0);
  }

  /* ---------- entrar ---------- */
  async function go(r) {
    entering = true;
    scene.say(isTour(r) ? '¡Despegamos hacia el torneo!' : '¡Despegamos hacia la sala!', 'celebrate', 0);
    const [path, to] = roomTarget(r);
    await ctx.navigate(path, { ...to, replace: true });
  }

  async function enter(name) {
    if (entering || !room) return;
    entering = true;
    setStep('entering');
    try {
      if (isTour(room)) {
        const tour = await tournaments();
        await tour.connect({ guest: true });
        await tour.join(room.code, name);
      } else {
        await rc.connect({ guest: true });
        await rc.joinRoom(room.code, name);
      }
      if (name) remember(name);
      ctx.sfx.play('join');
      await go(room);
    } catch (e) {
      entering = false;
      const field = e.details?.field === 'name' || e.code === 'bad_name' || e.code === 'name_taken';
      if (field && room.guestsAllowed && !authed()) {
        setStep('name');
        nameField.value = name ?? '';
        nameField.setError(e.message);
        nameField.focus();
        scene.say(e.code === 'name_taken' ? '¡Ya hay alguien con ese nombre! Añade un número o tu inicial.' : 'Ese nombre no vale. ¡Prueba con otro!', 'think', 2600);
        return;
      }
      ctx.sfx.play('error');
      if (e.code === 'already_in_room' && e.details?.code) {
        setStep('blocked');
        showAlert('Ya estás jugando en otra sala. Termina esa partida antes de entrar en esta.');
        links.append(LinkButton({ label: 'Volver a mi partida', onClick: () => ctx.navigate(...roomTarget(e.details)) }));
        return;
      }
      if (isOutdated(e)) { setStep('blocked'); showAlert(e.message); askReload(); return; }              // pestaña de antes de los formatos nuevos
      if (e.code === 'guests_not_allowed') { setStep('account'); return; }
      if (['room_full', 'game_in_progress', 'mode_off', 'room_not_found', 'banned', 'online_off', 'room_locked'].includes(e.code)) {
        setStep('blocked');
        showAlert(e.code === 'online_off' ? 'El juego online está apagado. Pide a un adulto que lo active en la Zona de adultos.'
          : e.code === 'room_locked' ? (isClass(room) ? 'Tu profe ha cerrado la entrada a la clase. Si tenías que estar dentro, díselo.' : 'Quien ha creado la sala ha cerrado la entrada: ya no puede entrar nadie más.')
            : e.message);
        scene.say('¡Vaya! En esta sala no podemos entrar.', 'sad-soft', 0);
        return;
      }
      setStep(name != null ? 'name' : 'blocked');
      if (name != null && nameField) nameField.value = name;
      if (step === 'blocked') main.setLabel('Reintentar');
      showAlert(e.isNetwork ? 'No hay conexión con el juego. Comprueba el wifi y prueba otra vez.' : (e.message ?? 'No se ha podido entrar. Prueba otra vez.'), e.isNetwork ? 'sin-conexion' : 'info');
      if (step === 'blocked') retryEnter = true;
    }
  }

  function primary() {
    if (step === 'code') return check(code.value);
    if (step === 'name') {
      const name = cleanName(nameField.value).trim();
      if (name.length < 2) { nameField.setError('Escribe tu nombre: al menos 2 letras.'); nameField.focus(); return undefined; }
      return enter(name);
    }
    if (step === 'account') return ctx.navigate('/entrar', { query: { volver: backPath() } });
    if (step === 'blocked') {
      if (retryEnter && room) { retryEnter = false; return authed() ? enter() : check(code.value); }
      code.clear(); reset(); setStep('code'); code.focus();
      scene.say('Escribe el código nuevo y probamos otra vez.', 'idle', 0);
    }
    return undefined;
  }

  ctx.keys({ Escape: () => ctx.back(home()) });
  setStep('code');

  return {
    el: scene.el,
    onShow() {
      scene.onShow();
      if (code.value.length === ROOM.codeLength) check(code.value);
    },
  };
}
