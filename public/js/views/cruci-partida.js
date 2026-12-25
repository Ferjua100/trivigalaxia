// TriviGalaxia — UN CRUCIGRAMA · #/crucigramas/jugar/:play (docs/CRUCIGRAMAS.md §6.4, §6.9 y §6.12)
//
// `play` es la jugada: 'pirata-07' (nivel de un mapa), 'd-2027-01-15' (el de un día) o 's-123' (uno que ha enviado un amigo).
// El tablero, la pista y los teclados son de /js/ui/cruci-board.js; aquí van la cabecera, las ayudas, la palabra secreta y el final.
// Todo se guarda en el servidor en cada comprobación: salir no pierde nada, y lo que esté a medio teclear se recuerda en la pestaña.
//
//   .cruc-juego            toda la pantalla
//     .cru-partida         b.el: escenario · .cru-cabecera · tablero · pista · .cru-ayudas · teclado
//     .cru-secreta         la palabra secreta y el final, encima

import { h, mount, useCss, fmtNumber, animate, reducedMotion } from '/js/core/dom.js';
import { Button, confirmDialog, iconNode, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { helpsArt, stageEl } from '/js/art/crucigramas/tablero.js';
import { applyMapPalette, mapInfo } from '/js/art/crucigramas/mapas.js';
import { CRU_ATLAS_CSS } from '/js/art/crucigramas/atlas.js';
import { helpIconEl, mapIconEl } from '/js/art/crucigramas/iconos.js';
import { CrosswordBoard, keyRow, useBoardCss } from '/js/ui/cruci-board.js';
import { cruSfx } from '/js/audio/crucigramas.js';
import { currentGuide, guideEl, guideName } from '/js/art/guias/index.js';
import { offReason } from '/js/core/control.js';
import { router } from '/js/core/router.js';
import { gameAvailable } from '/js/core/games.js';
import { CROSSWORDS, HELP_IDS, crosswordStars, parsePuzzleId } from '/shared/crosswords.js';
import { apuntarBolsa, fallo, finalDe, inicio, mapaActual, marcarHecho, olvidar, playTitle, quienManda, siguienteDe } from './cruci-partida/comun.js';
import { openHelps } from './cruci-partida/ayudas.js';
import { verMapaCompleto } from './cruci-partida/mapa-completo.js';
import { esPrimera, tutorial } from './cruci-partida/tutorial.js';
import { verFinal, verSecreta } from './cruci-partida/final.js';

const SONIDO = { letter: 'linterna', column: 'llave', sweep: 'escoba', word: 'susurro' };
const FALLOS = 3;            // fallos en una fila, sin ayudas, para que Lumi proponga otra pista
/** La pantalla que hay detrás en el historial. «Siguiente» pasa de un crucigrama a otro sin moverla. */
let detras = null;

export default async function view(ctx) {
  if (router.current?.name !== 'cruci-partida') detras = router.current?.path ?? null;
  await Promise.all([useBoardCss(), useCss(CRU_ATLAS_CSS), useCss('/css/views/cruci-comun.css'), useCss('/css/views/cruci-partida.css')]);
  const { play } = ctx.params, donde = parsePuzzleId(play);
  const root = h('section.view--full.cruc-juego');
  const clave = `tg:cruci:b:${ctx.session.me?.id}:${play}`;
  const salida = donde?.kind === 'map' ? `/crucigramas/mapas/${donde.map}` : donde?.kind === 'daily' ? '/crucigramas/diario' : '/crucigramas/envios';
  const base = `/crosswords/plays/${encodeURIComponent(play)}`;
  const salir = () => ctx.back(salida);

  let v = null, b = null, guia = null, capa = null, ocupada = false, acabado = false;    // v: PlayView · b: tablero · capa: secreta o final
  const otras = {};                                                    // fila → { clue, image } cambiada con «Otra pista»

  ctx.onCleanup(() => ctx.tts?.cancel?.());

  /* ───────── cabecera ───────── */
  const titulo = h('span.cruc-cab__titulo'), sub = h('small');
  const emblema = h('span.cruc-cab__emblema', { aria: { hidden: 'true' } });
  const estrellas = h('span.cru-chapa.cruc-cab__estrellas', { role: 'img' }, [1, 2, 3].map(() => iconNode('star')));
  const monedas = h('span.cru-chapa.cruc-cab__monedas', iconNode('coin'), h('b', ''));
  const flecha = h('button.cru-mes__flecha.cruc-cab__volver', { type: 'button', aria: { label: 'Salir. Se guarda todo' }, 'on:click': () => { ctx.sfx.play('back'); salir(); } }, icon('atras', { size: null }));
  const cabecera = h('header.cru-cabecera', flecha, h('h1.cru-cabecera__titulo', emblema, h('span', titulo, sub)), estrellas, monedas);
  let brillan = 3;
  function pintarCabecera() {
    const t = playTitle(v), n = crosswordStars(v.board);
    titulo.textContent = t.title; sub.textContent = t.sub;
    if (!emblema.firstChild) emblema.append(mapIconEl(v.map, { size: null }));
    [...estrellas.children].forEach((s, i) => { const on = i < n; if (!on && i < brillan && !reducedMotion()) animate(s, [{ transform: 'none' }, { transform: 'scale(1.6) rotate(20deg)' }, { transform: 'none' }], { duration: 420 }); s.classList.toggle('es-apagada', !on); });
    brillan = n;
    estrellas.setAttribute('aria-label', `Vas a por ${n} ${n === 1 ? 'estrella' : 'estrellas'} de 3`);
    monedas.lastChild.textContent = fmtNumber(v.coins); monedas.setAttribute('aria-label', `${fmtNumber(v.coins)} monedas`); monedas.setAttribute('role', 'img');
  }

  /* ───────── ayudas ───────── */
  const ayudas = helpsArt({ counts: { letter: 0, column: 0, sweep: 0, word: 0 }, onHelp: (kind) => { if (kind === 'secret') secreta(); else ayudar(kind); } });
  const mano = (extra) => ayudas.update({ counts: { ...v.bag, ...extra }, off: [...(v.board.secret.known || keyRow(v.board) < 0 ? ['column'] : []), ...(v.board.secret.known ? ['secret'] : [])] });
  const vacia = () => HELP_IDS.every((k) => !v.bag[k]);

  function sinAyuda(kind) {
    if (guia) { b.note('Lumi te dará tus primeras ayudas al terminar este'); cruSfx.play('casi'); return; }
    openHelps(ctx, { kind, onBag: (bag, k) => { v.bag = bag; v.coins = ctx.session.me?.coins ?? v.coins; pintarCabecera(); ayudas.update({ counts: { ...bag, [k]: bag[k] - 1 } }); ayudas.earn(k, bag[k], null); } });
  }
  async function ayudar(kind) {
    if (ocupada || !v || v.board.done || capa) return;
    if (!v.bag[kind]) { sinAyuda(kind); return; }
    if (b.guessing) b.closeSecret();
    let { row, cell } = b.selected;
    if (kind !== 'column' && v.board.rows[row].done) { const libre = v.board.rows.findIndex((r) => !r.done); if (libre < 0) return; b.select(libre); ({ row, cell } = b.selected); }
    // la Llave es para la secreta: si la letra de esta fila ya se ve, va a la siguiente que falte
    if (kind === 'column') { row = keyRow(v.board, row); if (row < 0) { b.note('Ya se ven todas las letras de la secreta'); return; } }
    const fila = v.board.rows[row];
    if (kind === 'sweep' && fila.removed.length) { b.note('En esta fila ya has pasado la Escoba'); return; }
    if (kind === 'word') {
      ocupada = true;
      const si = await confirmDialog({ title: `¿Que te la diga ${guideName()}?`, message: `${guideName()} escribe la palabra entera. Esa fila no da monedas y pierdes una estrella.`, confirmLabel: '¡Sí, dímela!', cancelLabel: 'Lo intento yo', hero: currentGuide() === 'lumi' ? h('span.cruc-ayudas__hero', helpIconEl('word', { size: null })) : guideEl({ size: 110, mood: 'happy', animated: true }) });
      ocupada = false;
      if (!si || ctx.signal.aborted) return;
    }
    ocupada = true;
    if (kind === 'word') b.comment('word');
    cruSfx.play(SONIDO[kind]);
    mano({ [kind]: v.bag[kind] - 1 });                       // se gasta a la vista ya; si no sale, vuelve
    const cuerpo = { kind, row, seen: v.board.helps + v.board.told };
    if (kind === 'letter' && !fila.cells[cell]) cuerpo.cell = cell;
    try {
      const r = await enFila(() => ctx.api.post(`${base}/help`, cuerpo, { signal: ctx.signal }), 1);
      await recibir(r);
      if (r.outcome.status === 'stale') b.note('El tablero estaba en otro sitio: ya está al día');
      else if (r.outcome.status === 'useless') b.note('Aquí no hacía falta');
      else if (kind === 'sweep') b.note('¡Listo! Fuera letras que no están');
    } catch (e) {
      if (e?.name === 'AbortError') return;
      mano();
      if (e?.code === 'no_help' || e?.details?.reason === 'no_help') { v.bag = { ...v.bag, [kind]: 0 }; mano(); sinAyuda(kind); } else b.note(e?.isNetwork ? 'Sin conexión. No has gastado la ayuda' : e?.message ?? 'Ahora no se puede', { tono: 'espera' });
    } finally { ocupada = false; }
  }
  // en el ordenador, las ayudas también están en los números del 1 al 5
  ctx.keys(Object.fromEntries([...HELP_IDS, 'secret'].map((kind, i) => [String(i + 1), () => { if (capa || !b) return false; if (kind === 'secret') secreta(); else ayudar(kind); return undefined; }])));
  ctx.keys({ Escape: () => { if (b?.guessing) b.closeSecret(); else salir(); } });

  /* ───────── hablar con el servidor ───────── */
  // De una en una y en orden: si llegaran cruzadas, una vista vieja borraría una fila nueva.
  let cadena = Promise.resolve();
  function enFila(pedir, reintentos = 0) {
    const intento = async () => { for (let i = 0; ; i++) { try { return await pedir(); } catch (e) { if (!e?.isNetwork || i >= reintentos || ctx.signal.aborted) throw e; await new Promise((r) => setTimeout(r, 600)); } } };
    const turno = cadena.then(intento, intento).catch((e) => { if (!retirado(e)) throw e; yaNoEsta(); throw new DOMException('Ya no está', 'AbortError'); });
    cadena = turno.catch(() => {});
    return turno;
  }
  const conOtras = (board) => ({ ...board, rows: board.rows.map((r) => (otras[r.i] && !r.done ? { ...r, ...otras[r.i] } : r)) });

  async function recibir(r) {
    if (acabado) return;                              // ya se está enseñando el final: lo que llegue con retraso no lo repite
    const antes = v;
    v = r;
    apuntarBolsa(v.bag);
    pintarCabecera(); mano();
    const animado = b.update(conOtras(r.board), r.outcome);
    const final = finalDe(r);
    if (final !== undefined) { terminar(final, animado); return; }
    guia?.paso(v);
    if (r.outcome?.type === 'secret' && r.outcome.status === 'right') { await animado; ensenarSecreta(); return; }
    if (r.outcome?.type === 'word' && r.outcome.status === 'wrong') {
      const fila = v.board.rows[r.outcome.row];
      if (fila.tries >= FALLOS && fila.tries > (antes.board.rows[r.outcome.row]?.tries ?? 0) && vacia()) animado.then(() => { if (!ctx.signal.aborted && b.selected.row === r.outcome.row) b.offer(r.outcome.row); });
    }
    await animado;
  }

  async function otraPista(row) {
    const actual = b.view.rows[row].clue;
    try {
      const r = await ctx.api.get(base, { query: { pistas: v.clues === 'hard' ? 'easy' : 'hard' }, signal: ctx.signal });
      const una = r.board.rows[row], suya = v.board.rows[row], { clue, image } = una.clue === actual ? suya : una;
      otras[row] = { clue, image };                       // con su dibujo, si lo tiene
      cruSfx.play('pagina'); b.refresh(conOtras(v.board));
      if (ctx.tts?.enabled) ctx.tts.speak(otras[row].clue);
    } catch (e) { if (retirado(e)) yaNoEsta(); else if (e?.name !== 'AbortError') b.note('Ahora no se puede. Prueba en un momento', { tono: 'espera' }); }
  }

  /* ───────── la secreta y el final ───────── */
  function secreta() { if (ocupada || capa || !v || v.board.done) return; if (b.guessing) { b.closeSecret(); return; } if (b.askSecret()) guia?.callar(); }
  function ensenarSecreta() {
    ctx.sfx.play('correct', { combo: 3 });
    capa = verSecreta(ctx, { root, board: b, view: v, onReport: v.message?.canReport ? queja : null, onClose: () => { capa = null; b.start(); guia?.paso(v); } });
  }
  function borrarBorrador() { try { sessionStorage.removeItem(clave); } catch { /* modo privado */ } }

  async function terminar(finished, animado) {
    acabado = true;
    b.setBusy(true); if (b.guessing) b.closeSecret(); guia?.fin(); guia = null;
    borrarBorrador(); olvidar(); if (finished?.first || finished?.newStars) marcarHecho(play);
    ctx.session.refresh();                       // monedas, nivel y avisos al día, sin esperar
    await Promise.all([animado, new Promise((r) => { ctx.timeout(r, 650); }), ...(finished ? [mirarLoSiguiente(finished)] : [])]);
    if (ctx.signal.aborted) return;
    faltaSello = !!finished?.mapDone;
    if (finished) ensenarFinal(finished, true); else ensenarSinPremio();
  }
  /** Tras uno enviado (o el último de un mapa), qué toca después. Si tarda o no se sabe, el final sale sin ello. Tras el diario no se ofrece nada: se vuelve. */
  let luego = null;                             // { maps, siguiente: id de mapa | null, seguir: { play, name } | null }
  async function mirarLoSiguiente(finished) {
    luego = null;
    if (finished.next || v.kind === 'daily' || !gameAvailable('crosswords')) return;
    const pide = (async () => {
      const d = await inicio(ctx, { fresh: true }), id = finished.openedMaps?.[0] ?? mapaActual({ ...d, resume: null }), suyo = d.maps.find((m) => m.id === id);
      const quedan = suyo?.open && suyo.done < CROSSWORDS.perMap;
      const nivel = !quedan || finished.mapDone ? null : siguienteDe((await ctx.api.get(`/crosswords/maps/${id}`, { signal: ctx.signal, retries: 0 })).levels);
      luego = { maps: d.maps, siguiente: quedan ? id : null, seguir: nivel && { play: nivel.play, name: mapInfo(id).name } };
    })().catch(() => { /* sin «Seguir en…» */ });
    await Promise.race([pide, new Promise((r) => { ctx.timeout(r, 2500); })]);
  }
  /** El momento de completar un mapa: el sello, el que se enciende y a por él. */
  let faltaSello = false;
  function ensenarSello() {
    faltaSello = false;
    capa?.close();
    verMapaCompleto(ctx, { root, view: v, maps: luego.maps, siguiente: luego.siguiente, album: () => ctx.navigate('/crucigramas/mapas', { replace: true }), ir: (id) => ctx.navigate(`/crucigramas/mapas/${id}`, { replace: true }) });
  }
  function ensenarFinal(finished, nuevo) {
    capa?.close();
    const sigue = gameAvailable('crosswords');   // si el profe lo ha apagado mientras tanto, no se ofrece lo que ya no se puede abrir
    capa = verFinal(ctx, {
      root, board: b, view: v, finished, nuevo,
      acciones: {
        // «Volver al mapa» lleva al mapa también si se entró con «¡Jugar!» desde el inicio: ahí se ve avanzar
        ...(sigue && donde?.kind === 'map' ? { volverTexto: 'Volver al mapa', volver: () => (detras === salida ? salir() : ctx.navigate(salida, { replace: true })) } : { volverTexto: 'Volver', volver: salir }),
        sello: faltaSello && sigue && luego ? ensenarSello : null,
        seguir: sigue ? luego?.seguir ?? null : null,
        siguiente: !sigue ? null : (id) => ctx.navigate(`/crucigramas/jugar/${id}`, { replace: true }),
        otra: !sigue ? null : () => { capa.close(); capa = null; abrir({ again: true }); },
        enviar: !sigue || v.kind === 'sent' ? null : enviar,
        contestar: sigue && v.message?.canReply && v.sent?.from?.id ? () => ctx.navigate('/crucigramas/mensaje', { query: { para: v.sent.from.id } }) : null,
        queja: v.message?.canReport ? queja : null,
        mirar: () => {
          capa = null; b.reveal(); b.setBusy(false); b.note('Toca una palabra para leer su curiosidad', { ms: 5000 });
          b.setHelps(h('div.cruc-verfinal', Button({ label: 'Ver el final', icon: 'back', onClick: () => ensenarFinal(finished, false) })));
        },
      },
    });
  }
  /** «Esto no me ha gustado»: el mensaje desaparece, así que se vuelve a la bandeja. */
  async function queja() {
    const { openReport } = await import('/js/online/cruci-message.js');
    if (await openReport(ctx, { id: v.sent.id, name: quienManda(v) })) ctx.navigate('/crucigramas/envios', { replace: true });
  }
  async function enviar() {
    try {
      const { openSendDialog } = await import('/js/online/cruci-send.js');
      if (!ctx.signal.aborted) await openSendDialog(ctx, { play });
    } catch (e) { console.warn('[crucigramas] enviar', e); toast('Ahora no se puede enviar. Prueba otra vez en un momento.', { type: 'error' }); }
  }

  /** Lo han retirado mientras lo hacía (ya no comparten clase, lo ha borrado su profe, ya no son amigos): se dice con calma y se vuelve a la bandeja. */
  let ido = false;
  const retirado = (e) => e?.status === 404 && play.startsWith('s-');
  async function yaNoEsta() {
    if (ido) return;
    ido = true; b?.setBusy(true); if (b?.guessing) b.closeSecret();
    if (v) borrarBorrador();
    olvidar();
    const { openGone } = await import('/js/online/cruci-message.js');
    if (ctx.signal.aborted) return;
    await openGone(ctx, { message: Boolean(v?.message) });
    if (!ctx.signal.aborted) ctx.navigate(salida, { replace: true });
  }

  /* ───────── abrir ───────── */
  async function abrir({ again = false } = {}) {
    // mientras llega, el escenario de su mapa y Lumi buscando fichas: nunca una pantalla en blanco
    const espera = h('div.cru-partida.cruc-espera', donde?.map ? stageEl(donde.map, { zone: donde.zone ?? 1 }) : null, h('p.cruc-espera__texto', { role: 'status' }, 'Colocando las fichas…'));
    if (donde?.map) applyMapPalette(espera, donde.map);
    b?.destroy(); b = null; capa = null; guia?.fin(); guia = null; acabado = false;
    mount(root, espera);
    let r;
    try {
      r = await ctx.api.post('/crosswords/plays', { play, ...(again ? { again: true } : {}) }, { signal: ctx.signal });
    } catch (e) {
      if (e?.name === 'AbortError') return;
      // apagado por el profe con uno a medias: lo empezado se termina
      if (offReason(e)) { try { r = await ctx.api.get(base, { signal: ctx.signal }); } catch { /* no lo tenía empezado */ } }
      if (ctx.signal.aborted) return;
      if (!r) { cerrado(e); return; }
    }
    if (ctx.signal.aborted) return;
    montar(r, again);
  }

  function cerrado(e) {
    const motivo = e?.details?.reason;
    if (retirado(e)) { yaNoEsta(); return; }
    if (e?.code === 'locked' && !offReason(e)) {
      const texto = { map: 'Este mapa todavía está cerrado', zone: 'Esta zona todavía está cerrada', not_yet: 'Este día todavía no ha llegado' }[motivo] ?? e.message;
      toast(texto, { type: 'info' }); ctx.navigate(motivo === 'map' ? '/crucigramas/mapas' : salida, { replace: true }); return;
    }
    mount(root, h('div.cruc.cruc-juego__fallo', fallo(ctx, e, () => abrir()), Button({ label: 'Volver', variant: 'ghost', sound: 'back', onClick: salir })));
  }

  function leerBorrador() { try { const x = JSON.parse(sessionStorage.getItem(clave)); return x?.p === v.puzzle ? x.d : null; } catch { return null; } }

  function montar(r, again) {
    v = r; brillan = crosswordStars(v.board);
    for (const k of Object.keys(otras)) delete otras[k];
    ctx.setTitle(`${playTitle(v).title} · ${playTitle(v).sub}`);
    pintarCabecera(); mano();
    const terminado = v.board.done;
    b = CrosswordBoard(ctx, {
      view: conOtras(v.board), map: v.map, zone: v.zone ?? 1, header: cabecera, helps: ayudas.el, readOnly: terminado, drafts: again || v.renewed ? null : leerBorrador(),
      secretPrize: () => v.secretPrize,
      onWord: async (row, word) => { recibir(await enFila(() => ctx.api.post(`${base}/word`, { row, word }, { signal: ctx.signal, silent429: true }))); },
      onSecret: async (word) => { await recibir(await enFila(() => ctx.api.post(`${base}/secret`, { word }, { signal: ctx.signal, silent429: true }))); },
      onSecretMode: (on) => { ayudas.el.querySelector('.cru-ayuda--secret')?.classList.toggle('es-puesta', on); },
      onOtherClue: otraPista, leadIn: () => guia?.porLeer(),
      onDraft: (d) => { try { if (Object.keys(d).length) sessionStorage.setItem(clave, JSON.stringify({ p: v.puzzle, d })); else sessionStorage.removeItem(clave); } catch { /* modo privado */ } },
    });
    if (!terminado) b.setClues(v.clues);
    mount(root, b.el);
    if (terminado) { v.last ? repasar() : ensenarSinPremio(); return; }
    if (v.renewed) { borrarBorrador(); b.note('Este crucigrama ha cambiado: empieza de nuevo', { ms: 6000 }); }
    if (esPrimera(v)) { guia = tutorial(ctx, { board: b, helps: ayudas.el, el: b.el, map: v.map }); guia.paso(v); }
    entrar();
  }
  /** Las filas llegan una detrás de otra y se empieza a escribir ya, sin esperar a que acaben. */
  function entrar() {
    if (!reducedMotion()) {
      cruSfx.play('pagina');
      v.board.rows.forEach((_, i) => animate(b.art.cellEl(i, 0).parentElement, [{ transform: `translateX(${i % 2 ? 34 : -34}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, delay: 40 + i * 45, easing: 'out', fill: 'backwards' }));
    }
    b.start();
  }
  const ensenarSinPremio = () => { v.last = { stars: v.best.stars, newStars: 0, rows: v.board.rows.length, own: v.board.rows.length, helps: 0, told: 0, guessed: false, first: false, helpsWon: [], bar: null, rewards: {}, next: null, sent: null }; repasar(); };
  /** Uno ya terminado: cómo quedó y, si es de un mapa, cuál es el siguiente que le falta. */
  async function repasar() {
    b.reveal(); b.setBusy(true);
    let next = null;
    if (donde?.kind === 'map') { try { const m = await ctx.api.get(`/crosswords/maps/${donde.map}`, { signal: ctx.signal, retries: 0 }); next = siguienteDe(m.levels, donde.n)?.play ?? null; } catch { /* sin «Siguiente» */ } }
    await mirarLoSiguiente({ next });
    if (!ctx.signal.aborted) ensenarFinal({ ...v.last, next }, false);
  }

  abrir();
  return { el: root };
}
