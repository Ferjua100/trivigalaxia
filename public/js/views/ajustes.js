// TriviGalaxia — AJUSTES · #/ajustes (con o sin sesión)
//
// Sonido (efectos, música, lectura en voz alta), accesibilidad (dislexia, alto contraste, texto grande, reducir
// movimiento), juego (dificultad preferida y curso) y cuenta (contraseña, cerrar sesión, Zona de adultos).
// Cada cambio se nota al instante (core/settings.js) y, con sesión, se guarda en la cuenta con
// session.saveSettings() (PATCH /api/me/settings) tras una pequeña espera para no saturar.
// Sin sesión los ajustes se quedan en este dispositivo y la tarjeta de cuenta invita a entrar.

import { h, mount, useCss, fx, fmtOrdinal } from '../core/dom.js';
import { control, onControl } from '/js/core/control.js';
import { gameAvailable } from '/js/core/games.js';
import { ACCOUNT, GRADES, DIFFICULTIES, gradeToDifficulty, GAME_NAME } from '/shared/constants.js';
import {
  ScreenHeader, Panel, Button, IconButton, LinkButton, tooltip, Slider, Switch, Segmented, SettingRow, TextField, DifficultyIcon, DifficultyChip,
  openModal, confirmDialog, toast,
} from '../ui/index.js';
import { glyph } from '../ui/glyphs.js';
import { avatarEl, icon } from '../art/index.js';
import { pendingCode } from './registro/escena.js';

const EDADES = { 1: '6-7 años', 2: '7-8 años', 3: '8-9 años', 4: '9-10 años', 5: '10-11 años', 6: '11-12 años' };

/** Versión publicada: la del service worker (no hay otra fuente en el cliente). */
async function leerVersion() {
  try {
    const nombres = await caches.keys();
    const m = nombres.map((n) => /^trivigalaxia-(.+)$/.exec(n)).find(Boolean);
    if (m) return m[1];
  } catch { /* sin caché */ }
  try {
    const txt = await (await fetch('/sw.js', { cache: 'force-cache' })).text();
    return /const VERSION = '([^']+)'/.exec(txt)?.[1] ?? null;
  } catch { return null; }
}

export default async function ajustes(ctx) {
  await useCss('/css/views/ajustes.css');
  const { settings, session } = ctx;
  const me = session.me;
  const conSesion = !!me;

  /* ---------- guardado en la cuenta (con espera) ---------- */
  const estado = h('span.ajustes-status', { role: 'status' });
  let saveTimer = 0, guardando = false, pendiente = false, extra = {};
  function pintaEstado(tipo) {
    // [texto completo, texto corto para pantallas estrechas (en una sola línea), icono]
    const T = {
      local: ['Se guardan en este dispositivo', 'En este dispositivo', null],
      listo: ['Guardado en tu cuenta', 'Guardado', 'check'],
      guardando: ['Guardando…', 'Guardando…', null],
      error: ['Sin conexión: guardado solo en este dispositivo', 'Solo en este dispositivo', null],
    }[tipo];
    estado.dataset.state = tipo;
    estado.replaceChildren(T[2] ? glyph(T[2]) : '', h('span.ajustes-status__long', T[0]), h('span.ajustes-status__short', { aria: { hidden: 'true' } }, T[1]));
  }
  async function guardarYa() {
    clearTimeout(saveTimer); saveTimer = 0;
    if (!session.authed) return;
    if (guardando) { pendiente = true; return; }
    guardando = true; pintaEstado('guardando');
    const envio = extra; extra = {};
    const ok = await session.saveSettings(envio);
    guardando = false;
    if (!ok) extra = { ...envio, ...extra };
    if (pendiente) { pendiente = false; return guardarYa(); }
    pintaEstado(ok ? 'listo' : 'error');
    if (ok) fx.bump(estado, { duration: 260 });
  }
  function guardar(mas) {
    if (mas) Object.assign(extra, mas);
    if (!session.authed) return;
    clearTimeout(saveTimer); saveTimer = setTimeout(guardarYa, 600);
  }
  ctx.onCleanup(() => { if (saveTimer) guardarYa(); });
  pintaEstado(conSesion ? 'listo' : 'local');
  const cambia = (parcial) => { settings.set(parcial); guardar(); };

  /* ================================================================ */
  /* Sonido                                                            */
  /* ================================================================ */
  const pct = (v) => (v <= 0 ? 'Silencio' : `${Math.round(v * 100)} %`);
  const sEfectos = Slider({
    value: settings.get('sfxOn') ? settings.get('sfxVolume') : 0, min: 0, max: 1, step: .05, ariaLabel: 'Volumen de los efectos', format: pct,
    icon: icon(settings.get('sfxOn') && settings.get('sfxVolume') > 0 ? 'sonido-on' : 'sonido-off', { size: null }),
    onInput: (v) => { settings.set({ sfxVolume: v, sfxOn: v > 0 }); sEfectos.setIcon(icon(v > 0 ? 'sonido-on' : 'sonido-off', { size: null })); },
    onChange: (v) => { if (v > 0) ctx.sfx.play('coin'); guardar(); },
  });
  const sMusica = Slider({
    value: settings.get('musicOn') ? settings.get('musicVolume') : 0, min: 0, max: 1, step: .05, ariaLabel: 'Volumen de la música', format: pct,
    icon: icon(settings.get('musicOn') && settings.get('musicVolume') > 0 ? 'musica-on' : 'musica-off', { size: null }),
    onInput: (v) => {
      settings.set({ musicVolume: v, musicOn: v > 0 }); sMusica.setIcon(icon(v > 0 ? 'musica-on' : 'musica-off', { size: null }));
      if (v > 0 && !ctx.music.current) ctx.music.play('menu', { fade: .4 });     // para oír cómo queda
    },
    onChange: () => guardar(),
  });
  const probarVoz = IconButton({
    icon: 'altavoz-voz', label: 'Probar la voz', variant: 'secondary', round: true, size: 'sm',
    onClick: () => { if (!ctx.tts.speak('¡Hola! Así te leeré las preguntas.', { force: true })) toast.info('Este dispositivo no tiene voz para leer en alto.', { id: 'voz' }); },
  });
  tooltip(probarVoz, 'Probar la voz');
  const vozOk = ctx.tts.supported;
  const swVoz = Switch({ checked: vozOk && !!settings.get('voice'), disabled: !vozOk, ariaLabel: 'Leer las preguntas en voz alta', onChange: (on) => { cambia({ voice: on }); if (on) ctx.tts.speak('Voz activada.', { force: true }); else ctx.tts.cancel?.(); } });
  if (!vozOk) probarVoz.setDisabled(true);
  const swOir = Switch({ checked: settings.get('questionSounds') !== false, ariaLabel: 'Preguntas con sonido', onChange: (on) => cambia({ questionSounds: on }) });
  const filaOir = SettingRow({ icon: 'sonido-on', label: 'Preguntas con sonido', sub: ' ', control: swOir });
  const pintaOir = () => { filaOir.querySelector('.setting-row__sub').textContent = control.soundsOn() ? 'Para jugar de oído' : 'Tu profe las ha apagado para todos'; };
  pintaOir();
  onControl(ctx, pintaOir);
  // los de los emotes se guardan en la cuenta: quien juega sin ella los ve moverse y los oye (docs/EMOTES.md §7)
  const filaEmotes = conSesion ? SettingRow({ icon: 'amigos', label: 'Sonido de los emotes', sub: 'Un sonidito corto con cada uno', control: Switch({ checked: session.me?.settings?.emoteSounds !== false, ariaLabel: 'Sonido de los emotes', onChange: (on) => guardar({ emoteSounds: on }) }) }) : null;
  const pSonido = Panel({ variant: 'glass', title: 'Sonido', icon: 'sonido-on', class: 'ajustes-panel' },
    SettingRow({ icon: 'rayo', label: 'Efectos', sub: 'Clics, aciertos y premios', control: sEfectos, stack: true, class: 'ajustes-row--slider' }),
    SettingRow({ icon: 'musica-on', label: 'Música', sub: 'La melodía de fondo', control: sMusica, stack: true, class: 'ajustes-row--slider' }),
    SettingRow({ icon: 'altavoz-voz', label: 'Leer en voz alta', sub: vozOk ? 'La voz del juego lee las preguntas' : 'Aquí no hay voz disponible', control: [probarVoz, swVoz] }),
    filaOir, filaEmotes);

  /* ================================================================ */
  /* Accesibilidad                                                     */
  /* ================================================================ */
  const fila = (ico, label, sub, clave, leer = () => !!settings.get(clave)) => SettingRow({
    icon: ico, label, sub, control: Switch({ checked: leer(), ariaLabel: label, onChange: (on) => cambia({ [clave]: on }) }),
  });
  const pAcces = Panel({ variant: 'glass', title: 'Accesibilidad', icon: 'ojo', class: 'ajustes-panel' },
    fila('editar', 'Letra para dislexia', 'Más fácil de leer', 'dyslexia'),
    fila('ojo', 'Alto contraste', 'Colores más fuertes', 'highContrast'),
    fila('buscar', 'Texto grande', 'Letras más grandes', 'largeText'),
    fila('pausa', 'Reducir movimiento', 'Menos animaciones', 'reduceMotion', () => settings.reducedMotion));

  /* ================================================================ */
  /* Juego (solo con sesión)                                           */
  /* ================================================================ */
  let pJuego = null;
  if (conSesion) {
    const difInfo = h('p.ajustes-note', { role: 'status' });
    const pintaDif = (v) => {
      const auto = v === 'auto';
      const d = DIFFICULTIES[auto ? control.effective(gradeToDifficulty(session.me?.grade ?? 3)) : v];
      difInfo.replaceChildren(auto
        ? h('span', 'El juego empieza con el nivel de tu curso (', h('b', d?.name.toLowerCase() ?? 'media'), ') y se adapta según vas acertando.')
        : h('span', 'Las preguntas serán siempre de nivel ', h('b', d?.name.toLowerCase() ?? ''), v === 4 ? ': preguntas para retarse, más allá de primaria.' : '.'));
    };
    // solo las dificultades encendidas; la guardada no se borra: mientras esté apagada se juega la encendida más alta que no la supere
    const dif = h('div');
    const montaDif = () => {
      const valor = control.effective(session.me?.settings?.difficulty ?? me.settings?.difficulty ?? 'auto');
      mount(dif, Segmented({
        label: 'Dificultad preferida', fill: true, value: valor,
        options: [
          { value: 'auto', label: 'Auto', icon: DifficultyIcon('auto') },
          ...control.difficulties().map((n) => ({ value: n, label: DIFFICULTIES[n].name, icon: DifficultyIcon(n) })),
        ],
        onChange: (v) => { pintaDif(v); guardar({ difficulty: v }); },
      }));
      pintaDif(valor);
    };
    montaDif();
    onControl(ctx, montaDif);

    let cursoActual = me.grade, cambiandoCurso = false;
    const curso = Segmented({
      label: 'Tu curso', fill: true, value: me.grade,
      options: GRADES.map((g) => ({ value: g, label: fmtOrdinal(g) })),
      onChange: async (g) => {
        if (cambiandoCurso || g === cursoActual) return;
        cambiandoCurso = true; cursoInfo.textContent = 'Guardando…';
        try {
          const res = await ctx.api.patch('/me/grade', { grade: g });
          cursoActual = res.grade ?? g;
          session.patch({ grade: cursoActual });
          pintaCurso(); pintaDif(dif.value);
          ctx.sfx.play('select');
        } catch (e) {
          curso.setValue(cursoActual); pintaCurso();
          if (e.name !== 'AbortError' && !ctx.api.is(e, 'unauthorized')) toast.error(e.isNetwork ? 'No hay conexión: no he podido cambiar el curso.' : ctx.api.messageOf(e), { id: 'ajustes-curso' });
        } finally { cambiandoCurso = false; }
      },
    });
    const cursoInfo = h('p.ajustes-note', { role: 'status' });
    const pintaCurso = () => { cursoInfo.replaceChildren(h('span', `${fmtOrdinal(cursoActual)} de primaria (${EDADES[cursoActual]}). `), DifficultyChip(gradeToDifficulty(cursoActual))); };
    pintaCurso();
    /** Pistas de los crucigramas: las del curso o las que prefiera. En un crucigrama ya empezado siguen siendo las que tenía. */
    const pistas = () => {
      const texto = { auto: 'Las pistas van con tu curso: fáciles de 1.º a 3.º y de reto de 4.º a 6.º.', easy: 'Pistas cortas y claras, para cualquier curso.', hard: 'Pistas para pensar un poco más.' };
      const info = h('p.ajustes-note', { role: 'status' });
      const valor = session.me?.settings?.crosswordClues ?? 'auto';
      const pinta = (v) => info.replaceChildren(h('span', texto[v] ?? texto.auto));
      pinta(valor);
      return h('div.ajustes-game__item.ajustes-game__item--ancho', SettingRow({
        icon: 'crucigrama', label: 'Pistas de los crucigramas', sub: 'Para los crucigramas que empieces', stack: true,
        control: Segmented({
          label: 'Pistas de los crucigramas', fill: true, value: valor,
          options: [{ value: 'auto', label: 'Las de mi curso' }, { value: 'easy', label: 'Fáciles' }, { value: 'hard', label: 'De reto' }],
          onChange: (v) => { pinta(v); guardar({ crosswordClues: v }); },
        }),
      }), info);
    };
    /** «Emotes de los demás»: los propios no cambian. */
    const emotes = () => {
      const texto = { move: 'Salen y se mueven.', still: 'Salen, pero no se mueven.', off: 'No sale ninguno. Tú puedes seguir mandando los tuyos.' };
      const info = h('p.ajustes-note', { role: 'status' }), valor = texto[session.me?.settings?.emotes] ? session.me.settings.emotes : 'move';
      const pinta = (v) => info.replaceChildren(h('span', texto[v]));
      pinta(valor);
      return h('div.ajustes-game__item.ajustes-game__item--ancho', SettingRow({
        icon: 'amigos', label: 'Emotes de los demás', sub: 'Los dibujos que te mandan en las partidas', stack: true,
        control: Segmented({
          label: 'Emotes de los demás', fill: true, value: valor,
          options: [{ value: 'move', label: 'Moviéndose' }, { value: 'still', label: 'Quietos' }, { value: 'off', label: 'No verlos' }],
          onChange: (v) => { pinta(v); guardar({ emotes: v }); },
        }),
      }), info);
    };
    pJuego = Panel({ variant: 'glass', title: 'Juego', icon: 'jugar', class: 'ajustes-panel ajustes-panel--wide' },
      h('div.ajustes-game',
        h('div.ajustes-game__item', SettingRow({ icon: 'cerebro', label: 'Dificultad preferida', sub: 'Para tus partidas en solitario', control: dif, stack: true }), difInfo),
        h('div.ajustes-game__item', SettingRow({ icon: 'clase', label: 'Tu curso', sub: 'Ajusta el nivel de las preguntas', control: curso, stack: true }), cursoInfo),
        emotes(),
        gameAvailable('crosswords') ? pistas() : null));
  }

  /* ================================================================ */
  /* Cuenta                                                            */
  /* ================================================================ */
  function cambiarPassword() {
    let enviando = false, modal;
    const fActual = TextField({ label: 'Tu contraseña de ahora', name: 'current-password', type: 'password', icon: 'candado', autocomplete: 'current-password', maxLength: 200, autofocus: true, onEnter: () => fNueva.focus() });
    const fNueva = TextField({
      label: 'Tu contraseña nueva', name: 'new-password', type: 'password', icon: 'candado-abierto', autocomplete: 'new-password', maxLength: ACCOUNT.passwordMax,
      hint: `Mínimo ${ACCOUNT.passwordMin} letras o números.`, onEnter: () => ok.press(),
    });
    const cancelar = Button({ label: 'Cancelar', variant: 'ghost', sound: 'back', onClick: () => modal.close() });
    const ok = Button({
      label: 'Cambiar', icon: 'check',
      onClick: async () => {
        if (enviando) return;
        const currentPassword = fActual.value, newPassword = fNueva.value;
        if (!currentPassword) { fActual.setError('Escribe tu contraseña de ahora.'); fActual.focus(); return; }
        if (newPassword.length < ACCOUNT.passwordMin) { fNueva.setError(`La contraseña nueva necesita al menos ${ACCOUNT.passwordMin} letras o números.`); fNueva.focus(); return; }
        if (newPassword === currentPassword) { fNueva.setError('La contraseña nueva tiene que ser distinta de la de ahora.'); fNueva.focus(); return; }
        if (newPassword.toLowerCase() === String(session.me?.username ?? '').toLowerCase()) { fNueva.setError('No uses tu apodo como contraseña: sería muy fácil de adivinar.'); fNueva.focus(); return; }
        enviando = true;
        try {
          await ctx.api.post('/me/password', { currentPassword, newPassword });
          modal.close();
          ctx.sfx.play('unlock');
          toast.success('¡Contraseña cambiada! Acuérdate bien de la nueva.', { id: 'ajustes-pass' });
        } catch (e) {
          if (e.name === 'AbortError' || ctx.api.is(e, 'unauthorized')) return;
          const campo = e.details?.field;
          if (campo === 'currentPassword') { fActual.setError('Esa no es tu contraseña de ahora. Prueba otra vez.'); fActual.focus(); }
          else if (campo === 'newPassword') { fNueva.setError(e.message); fNueva.focus(); }
          else if (ctx.api.is(e, 'rate_limited')) fNueva.setError('Has probado muchas veces. Espera un rato y vuelve a intentarlo.');
          else fNueva.setError(e.isNetwork ? 'No hay conexión con el juego. Prueba otra vez en un momento.' : ctx.api.messageOf(e));
        } finally { enviando = false; }
      },
    });
    modal = openModal({
      title: 'Cambiar contraseña', hero: icon('candado', { size: 64 }), size: 'sm',
      content: h('form.ajustes-form', { novalidate: '', 'on:submit': (e) => e.preventDefault() }, fActual, fNueva,
        h('p.ajustes-form__note', 'Si la de ahora te la dio tu profe, tu profe puede verla. La que pongas tú, no la ve nadie.')),
      actions: [cancelar, ok],
    });
  }

  async function cerrarSesion() {
    const hayCodigo = !!pendingCode.for(session.me?.username);
    const ok = await confirmDialog({
      title: '¿Cerrar sesión?', icon: 'salir',
      message: hayCodigo
        ? 'Ojo: aún no has guardado tu código de recuperación. Si sales ahora, no podrás volver a verlo.'
        : 'Para volver a jugar tendrás que escribir tu apodo y tu contraseña.',
      confirmLabel: 'Cerrar sesión', cancelLabel: 'Seguir jugando', danger: true,
    });
    if (!ok) return;
    clearTimeout(saveTimer); saveTimer = 0;
    salir.setLoading(true);
    if (Object.keys(extra).length || guardando) await guardarYa();
    pendingCode.clear();
    await session.logout();
    toast.success('¡Hasta pronto! Sesión cerrada.', { id: 'ajustes-salir' });
    await ctx.navigate('/', { replace: true });
  }

  let pCuenta, salir = null;
  if (conSesion) {
    const hayCodigo = !!pendingCode.for(me.username);
    salir = Button({ label: 'Cerrar sesión', icon: 'salir', variant: 'danger', block: true, onClick: () => cerrarSesion() });
    pCuenta = Panel({ variant: 'glass', title: 'Mi cuenta', icon: 'perfil', class: 'ajustes-panel' },
      h('div.ajustes-me', h('span.ajustes-me__avatar', avatarEl(me.equipped?.avatar, { size: null, frame: me.equipped?.frame })),
        h('div.ajustes-me__text', h('b', me.username), h('span', `Nivel ${me.level ?? 1} · ${fmtOrdinal(me.grade)} de primaria`))),
      hayCodigo ? SettingRow({ icon: 'sala', label: 'Tu código de recuperación', sub: 'Aún no lo has guardado', control: Button({ label: 'Ver', variant: 'primary', size: 'sm', ariaLabel: 'Ver mi código de recuperación', onClick: () => ctx.navigate('/codigo-secreto') }) }) : null,
      SettingRow({ icon: 'candado', label: 'Contraseña', sub: 'Cámbiala cuando quieras', control: Button({ label: 'Cambiar', variant: 'secondary', size: 'sm', ariaLabel: 'Cambiar contraseña', onClick: cambiarPassword }) }),
      SettingRow({ icon: 'adultos', label: 'Zona de adultos', sub: 'Control parental y datos', control: Button({ label: 'Entrar', variant: 'secondary', size: 'sm', ariaLabel: 'Entrar en la Zona de adultos', onClick: () => ctx.navigate('/adultos') }) }),
      h('div.ajustes-logout', salir));
  } else {
    pCuenta = Panel({ variant: 'glass', title: 'Mi cuenta', icon: 'perfil', class: 'ajustes-panel ajustes-panel--guest' },
      h('div.ajustes-guest', icon('perfil', { size: 56 }),
        h('p', h('b', 'Todavía no has entrado.'), ' Estos ajustes se guardan en este dispositivo. Con tu jugador, te acompañan a cualquier ordenador o tableta.')),
      h('div.ajustes-guest__btns',
        Button({ label: 'Crear jugador', icon: 'aventura', block: true, onClick: () => ctx.navigate('/registro') }),
        Button({ label: 'Ya tengo cuenta', variant: 'secondary', block: true, onClick: () => ctx.navigate('/entrar', { query: { volver: '/ajustes' } }) })));
  }

  /* ---------- pie: ayuda, privacidad y versión ---------- */
  const version = h('span.ajustes-version', `${GAME_NAME}`);
  leerVersion().then((v) => { if (v) version.textContent = `${GAME_NAME} · versión ${v.replace(/^v/, '')}`; });
  const pie = h('footer.ajustes-foot',
    h('nav.ajustes-foot__links', { aria: { label: 'Más información' } },
      LinkButton({ label: 'Ayuda', href: '#/ayuda' }), LinkButton({ label: 'Privacidad', href: '#/privacidad' }),
      conSesion ? LinkButton({ label: 'Repetir el tutorial', href: '#/tutorial' }) : LinkButton({ label: 'Para familias y profes', href: '#/ayuda?seccion=familias' })),
    version);

  const cabecera = ScreenHeader({ title: 'Ajustes', icon: 'ajustes', back: () => ctx.back(session.authed ? '/inicio' : '/'), actions: [estado] });
  const columnas = h('div.ajustes-grid', pSonido, pAcces, pCuenta, pJuego);
  const el = h('section.ajustes.view--wide', cabecera, columnas, pie);

  // si los ajustes cambian desde fuera (otra pestaña, sesión que llega), los controles lo reflejan
  const off = settings.subscribe((todos, cambiados) => {
    if ('sfxVolume' in cambiados || 'sfxOn' in cambiados) { const v = todos.sfxOn ? todos.sfxVolume : 0; if (Math.abs(sEfectos.value - v) > .001) sEfectos.setValue(v); }
    if ('musicVolume' in cambiados || 'musicOn' in cambiados) { const v = todos.musicOn ? todos.musicVolume : 0; if (Math.abs(sMusica.value - v) > .001) sMusica.setValue(v); }
    if ('voice' in cambiados && swVoz.checked !== !!todos.voice) swVoz.setChecked(!!todos.voice);
    if ('questionSounds' in cambiados && swOir.checked !== !!todos.questionSounds) swOir.setChecked(!!todos.questionSounds);
  });
  ctx.onCleanup(off);
  ctx.keys({ Escape: () => ctx.back(session.authed ? '/inicio' : '/') });

  fx.stagger([pSonido, pAcces, pCuenta, pJuego], { step: 70 });
  return { el };
}
