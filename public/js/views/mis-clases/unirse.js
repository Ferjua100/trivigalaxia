// TriviGalaxia — UNIRME A UNA CLASE · #/mis-clases/unirse y #/mis-clases/unirse/:code (docs/CLASES.md §5)
//
//   1. código de 6 en casillas (o ya puesto, si se llega con el enlace o el QR del profe) → GET /api/groups/join/:code
//   2. vista previa: nombre de la clase, su profe y qué verá de ti → «Entrar en la clase» → POST /api/groups/join
//
// Sin sesión no se llega aquí: la guarda del router manda a la portada con ?volver= y, tras entrar o registrarse, se vuelve.
// Usa la escena de las pantallas de entrada (views/registro/escena.js), igual que «Unirse a una sala».

import { h, useCss, animate, fx } from '/js/core/dom.js';
import { GROUPS, ROOM } from '/shared/constants.js';
import { Button, CodeInput, LinkButton, toast } from '/js/ui/index.js';
import { artIcon } from '/js/ui/glyphs.js';
import { icon } from '/js/art/index.js';
import { AuthScene } from '/js/views/registro/escena.js';
import { forgetMine } from './alumno-comun.js';

const LENGTH = GROUPS.codeLength;
const HINT = `Son ${LENGTH} letras y números. Te lo da tu profe.`;
const cleanCode = (s) => [...String(s ?? '').toUpperCase()].filter((c) => ROOM.codeAlphabet.includes(c)).join('').slice(0, LENGTH);

/** Lo que verá el profe, sin letra pequeña. */
const SEES = [
  'Tu apodo, tu avatar, tu curso y tu nivel.',
  'Tus deberes y cómo te salen.',
  'Qué temas se te dan mejor o peor.',
  'Qué día jugaste por última vez.',
  'Los mensajes secretos que os mandéis en la clase.',
  'Lo que escribas en el clan de la clase. Allí tus compañeros verán tu apodo.',
];

export async function JoinView(ctx) {
  await Promise.all([useCss('/css/views/registro.css'), useCss('/css/views/mis-clases.css')]);
  return ctx.session.me?.isTeacher ? teacherScene(ctx) : joinScene(ctx);
}

/** Una cuenta de profe no se une a clases: las crea. */
function teacherScene(ctx) {
  const scene = AuthScene(ctx, {
    mood: 'happy', say: '¡Hola, profe! Este código es para tus alumnos.', logoHref: '#/inicio', back: () => ctx.back('/mis-clases'),
    title: 'Aquí entran los alumnos', subtitle: 'Las cuentas de profe no se unen a clases: las crean.',
    content: [h('p.mis-clases-note', artIcon('info'), h('span', 'Para probarlo como alumno, entra con una cuenta de jugador. Para dar de alta a tu clase, comparte su código desde «Mis clases».'))],
    footer: [Button({ label: 'Ir a mis clases', icon: 'clase', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: () => ctx.navigate('/mis-clases', { replace: true }) })],
    class: 'mis-clases-join',
  });
  return { el: scene.el, onShow: scene.onShow };
}

function joinScene(ctx) {
  const back = () => ctx.back('/mis-clases');
  let step = 'code';            // code | checking | ready | member | joining
  let checking = 0;             // ficha de la comprobación en vuelo

  const code = CodeInput({
    length: LENGTH, label: 'Código de la clase', hint: HINT, autofocus: true, value: cleanCode(ctx.params.code),
    onChange: (v) => { if (v.length < LENGTH) reset(); },
    onComplete: (v) => check(v),
  });
  const preview = h('div.mis-clases-preview', { hidden: true, aria: { live: 'polite' } });
  const alertBox = h('div.registro-alert', { role: 'alert', hidden: true });
  const main = Button({ label: 'Buscar mi clase', iconRight: 'next', size: 'lg', shine: true, onClick: () => primary() });
  const links = h('div.registro-links', LinkButton({ label: 'Mi código tiene 5: es de una sala', onClick: () => ctx.navigate('/unirse', { replace: true }) }));
  const scene = AuthScene(ctx, {
    mood: 'wave', say: '¡Hola! Escribe el código de tu clase y te llevo con tu profe.',
    title: 'Unirme a mi clase', subtitle: 'Así verás los deberes que mande tu profe.', back, logoHref: '#/inicio',
    content: [code, preview, alertBox], footer: [main, links], class: 'mis-clases-join',
  });
  scene.footer.classList.add('registro-footer--stack');

  function showAlert(msg, kind = 'info') {
    alertBox.replaceChildren(artIcon(kind), h('span', msg)); alertBox.hidden = false;
    animate(alertBox, [{ transform: 'scale(.95)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: 'spring', fill: 'none' });
  }

  function setStep(next) {
    step = next;
    alertBox.hidden = true;
    const found = next === 'ready' || next === 'member' || next === 'joining';
    preview.hidden = !found; links.hidden = found;
    main.setLoading(next === 'checking' || next === 'joining');
    main.setLabel({ code: 'Buscar mi clase', checking: 'Buscando…', ready: 'Entrar en la clase', member: 'Ver mis deberes', joining: 'Entrando…' }[next]);
    scene.setTitle(found ? '¿Es esta tu clase?' : 'Unirme a mi clase', found ? 'Comprueba el nombre antes de entrar.' : 'Así verás los deberes que mande tu profe.');
    if (next === 'member') scene.setTitle('Ya estás en esta clase', 'No hace falta que entres otra vez.');
  }
  function reset() {
    checking++;
    if (step !== 'code') { code.setHint(HINT); setStep('code'); }
  }

  function paintPreview(group, member) {
    preview.style.setProperty('--clase', group.color);
    preview.replaceChildren(...[
      h('div.mis-clases-preview__card',
        h('span.mis-clases-group__mark', { aria: { hidden: 'true' } }, icon('clase', { size: null })),
        h('span.mis-clases-group__text', h('b', group.name), h('span', `Con ${group.teacher}`))),
      member ? null : h('div.mis-clases-preview__see',
        h('strong', icon('ojo', { size: 22 }), h('span', `Qué verá ${group.teacher} de ti`)),
        h('ul', SEES.map((t) => h('li', t))),
        h('p', icon('escudo', { size: 20 }), h('span', 'Nunca verá tu lista de amigos ni una contraseña que hayas elegido tú. Empieza a contar hoy y, si te sales de la clase, deja de ver cómo vas.'))),
    ].filter(Boolean));
  }

  async function check(value) {
    const c = cleanCode(value);
    if (c.length < LENGTH) { code.setError(`Faltan letras: el código tiene ${LENGTH}.`); code.focus(); return; }
    const mine = ++checking;
    setStep('checking');
    try {
      const res = await ctx.api.get(`/groups/join/${encodeURIComponent(c)}`, { signal: ctx.signal, retries: 1, silent429: true });
      if (mine !== checking) return;
      paintPreview(res.group, res.alreadyMember);
      setStep(res.alreadyMember ? 'member' : 'ready');
      code.setOk('¡Clase encontrada!');
      ctx.sfx.play('unlock');
      scene.say(res.alreadyMember ? '¡Si ya estás dentro! Te llevo a tus deberes.' : '¡La encontré! Si es la tuya, entra.', 'happy', 2200);
      fx.popIn(preview, { duration: 320 });
      main.focus({ preventScroll: true });
    } catch (e) {
      if (e.name === 'AbortError' || mine !== checking) return;
      fail(e);
    }
  }

  function fail(e) {
    setStep('code');
    if (e.status === 404) {
      code.setError('No hay ninguna clase con ese código. Revisa que esté bien escrito.');
      scene.say('Mmm… ese código no me suena. Míralo otra vez, letra a letra.', 'think', 2600);
      code.focus();
      return;
    }
    ctx.sfx.play('error');
    if (e.isNetwork) showAlert('No hay conexión con el juego. Comprueba el wifi y pulsa «Buscar mi clase» otra vez.', 'sin-conexion');
    else if (e.status === 429) showAlert('Has probado muchos códigos seguidos. Espera un rato y vuelve a intentarlo.');
    else showAlert(ctx.api.messageOf(e));
    scene.say('¡Vaya! Todavía no podemos entrar.', 'sad-soft', 2400);
  }

  async function join() {
    setStep('joining');
    try {
      const { group } = await ctx.api.post('/groups/join', { code: cleanCode(code.value) }, { silent429: true });
      forgetMine();
      ctx.sfx.play('join');
      toast(`¡Ya estás en ${group.name}!`, { type: 'success', icon: 'clase', id: 'mis-clases' });
      ctx.session.refresh();
      await ctx.navigate('/mis-clases', { replace: true });
    } catch (e) {
      if (e.name === 'AbortError') return undefined;
      if (e.details?.reason === 'already_member') return ctx.navigate('/mis-clases', { replace: true });
      fail(e);
    }
    return undefined;
  }

  function primary() {
    if (step === 'code') return check(code.value);
    if (step === 'ready') return join();
    if (step === 'member') return ctx.navigate('/mis-clases', { replace: true });
    return undefined;
  }

  ctx.keys({ Escape: back });
  return {
    el: scene.el,
    onShow() {
      scene.onShow();
      if (step === 'code' && code.value.length === LENGTH) check(code.value);
    },
  };
}
