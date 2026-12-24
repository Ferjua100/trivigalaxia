// TriviGalaxia — MIS CLASES · PROFE · premios: monedas y, si hay crucigramas encendidos, ayudas para ellos (docs/CONTROL.md §1.4).
//
//   openGiftDialog(ctx, { groupId, members, chosen, onGiven, onGone })   qué, cuántas, por qué y a quién
//   GiftHistory(ctx, groupId)                                           «Últimos premios» de la clase: { el, load() }
//
// El envío es de todo o nada. Si se corta la conexión no se sabe si ha llegado: se deja la elección quieta y «Reintentar»
// manda el MISMO `requestId`, así que el servidor no puede pagar dos veces.

import { h, mount, fmtNumber, listText, plural } from '/js/core/dom.js';
import { CONTROL } from '/shared/constants.js';
import { Button, LinkButton, Panel, SkeletonRows, TextField, glyph, openModal, toast } from '/js/ui/index.js';
import { coinEl, icon } from '/js/art/index.js';
import { gameAvailable } from '/js/core/games.js';
import { HelpArt, helpDesc, helpName } from '/js/ui/help-prize.js';
import { HELP_IDS } from '/shared/crosswords.js';
import { Field, StudentAvatar, StudentName, actionFailed, dayText, lostTeacher, nameOf } from './profe-comun.js';

const AMOUNTS = [10, 25, 50, 100, 200];
// `??`: una pestaña abierta con la versión anterior carga este archivo con las constantes de entonces
const HELP_MAX = CONTROL.helpMax ?? 5, HELP_DAY = CONTROL.helpPerStudentPerDay ?? 5;
const REASON = new Map(CONTROL.giftReasons.map((r) => [r.id, r.label]));
const HISTORY_SHORT = 5;                        // los que se ven sin pulsar «Ver todos»
const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
const coins = (n) => plural(n, 'moneda', 'monedas');
/** «2 × Linterna»: el nombre no se pone en plural porque «Susurro de Lumi» no se deja. */
const helpText = (kind, n) => `${n} × ${helpName(kind)}`;
const newRequestId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
/** «Lucía, Hugo y 3 más». */
const someNames = (names, max = 4) => (names.length <= max ? listText(names) : `${names.slice(0, max - 1).join(', ')} y ${names.length - max + 1} más`);

export function openGiftDialog(ctx, { groupId, members, chosen = [], onGiven, onGone } = {}) {
  let list = [...members].sort((a, b) => collator.compare(nameOf(a), nameOf(b)));
  const single = list.length === 1;                            // desde la ficha: ya se sabe a quién
  const picked = new Set(single ? [list[0].userId] : chosen);
  const withHelps = gameAvailable('crosswords');
  let what = 'coins', help = HELP_IDS[0], helpAmount = 1;       // 'coins' | 'helps'
  let amount = 50, reason = CONTROL.giftReasons[0].id, requestId = newRequestId();
  let busy = false, unsure = false;                            // unsure: se cortó y no se sabe si ha llegado

  const choice = (value, current, label, onPick) => h('button.mcp-date__quick.mcp-gift__opt', {
    type: 'button', role: 'radio', aria: { checked: String(value === current) }, tabindex: value === current ? '0' : '-1', dataset: { value }, 'on:click': () => { ctx.sfx.play('select'); onPick(value); },
  }, label);
  const radios = (label, options, current, onPick) => {
    const box = h('div.mcp-gift__opts', { role: 'radiogroup', aria: { label } }, options.map((o) => choice(o.value, current, o.label, (v) => { box.set(v); onPick(v); })));
    box.set = (v) => {
      let any = false;
      for (const b of box.children) { const on = b.dataset.value === String(v); any ||= on; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; }
      if (!any) box.firstElementChild.tabIndex = 0;            // cantidad escrita a mano: se puede seguir entrando con el tabulador
    };
    box.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const all = [...box.children], next = all[(all.indexOf(document.activeElement) + step + all.length) % all.length];
      next.click(); next.focus();
    });
    return box;
  };

  const amountPick = radios('Cantidades habituales', AMOUNTS.map((n) => ({ value: n, label: String(n) })), amount, (n) => { amount = n; field.value = String(n); changed(); });
  amountPick.querySelector('[aria-checked="true"]').setAttribute('data-autofocus', '');
  const field = TextField({
    ariaLabel: 'Otra cantidad de monedas', value: String(amount), inputmode: 'numeric', maxLength: 3, icon: 'moneda', class: 'mcp-gift__field',
    transform: (t) => t.replace(/\D+/g, ''), onInput: (v) => { amount = Number(v); amountPick.set(amount); changed(); }, onEnter: () => ok.press(),
  });
  const reasonPick = radios('Motivo', CONTROL.giftReasons.map((r) => ({ value: r.id, label: r.label })), reason, (r) => { reason = r; changed(); });
  const people = h('div.mcp-gift__people', { role: 'group', aria: { label: 'Alumnos' } });
  const all = LinkButton({ label: 'Toda la clase', onClick: () => { if (picked.size === list.length) picked.clear(); else for (const m of list) picked.add(m.userId); paintPeople(); changed(); } });
  const status = h('div.mcp-gift__status', { role: 'status', aria: { live: 'polite' } });
  const intro = h('p.mcp-gift__intro');
  const whatPick = withHelps ? radios('Qué les das', [{ value: 'coins', label: 'Monedas' }, { value: 'helps', label: 'Ayudas de crucigramas' }], what, (v) => { what = v; paintWhat(); changed(); }) : null;
  const helpSub = h('span');
  const helpPick = withHelps ? radios('Ayuda', HELP_IDS.map((k) => ({ value: k, label: h('span.mcp-gift__help', HelpArt(k, { size: '1.7em' }), helpName(k)) })), help, (k) => { help = k; paintWhat(); changed(); }) : null;
  const helpAmountPick = withHelps ? radios('Cuántas ayudas', Array.from({ length: HELP_MAX }, (_, i) => ({ value: i + 1, label: String(i + 1) })), helpAmount, (n) => { helpAmount = Number(n); changed(); }) : null;
  const coinFields = h('div.mcp-gift__part', Field('Cuántas', h('div.mcp-gift__amount', amountPick, field)));
  const helpFields = withHelps ? h('div.mcp-gift__part', Field('Qué ayuda', helpPick, helpSub), Field('Cuántas a cada uno', helpAmountPick)) : null;
  function paintWhat() {
    const isHelp = what === 'helps';
    coinFields.hidden = isHelp;
    if (helpFields) helpFields.hidden = !isHelp;
    helpSub.textContent = helpDesc(help);
    intro.textContent = isHelp ? `Sirven para cuando se atascan en un crucigrama. Hasta ${HELP_DAY} al día por alumno.` : 'Las monedas son un premio del juego: no salen de tu cuenta.';
  }
  paintWhat();
  const form = h('div.mcp-gift',
    withHelps ? Field('Qué les das', whatPick) : null, intro, coinFields, helpFields,
    Field('Por qué', reasonPick, 'Lo leerá en su pantalla al recibirlas.'),
    single ? null : h('div.mcp-field', h('div.mcp-gift__who', h('span.mcp-field__label', 'A quién'), all), people),
    status);

  const isHelp = () => what === 'helps';
  /** «50 monedas» o «2 × Linterna». */
  const prize = () => (isHelp() ? helpText(help, helpAmount) : coins(amount));
  const validAmount = () => isHelp() || validCoins();
  const validCoins = () => Number.isInteger(amount) && amount >= CONTROL.giftMin && amount <= CONTROL.giftMax;
  function changed() {
    requestId = newRequestId();                                // otra cosa distinta: otro envío
    mount(status);
    sync();
  }
  function sync() {
    const n = picked.size;
    if (validCoins()) field.clearState(); else field.setHint(`De ${CONTROL.giftMin} a ${CONTROL.giftMax} monedas.`);
    if (validCoins()) field.setHint('');
    all.textContent = n === list.length && n ? 'Quitar a todos' : 'Toda la clase';
    ok.setLabel(unsure ? 'Reintentar' : !n ? 'Elige a quién' : !validAmount() ? 'Dar monedas' : single ? `Dar ${prize()}` : `Dar ${isHelp() ? '' : `${fmtNumber(amount)} `}a ${n === 1 ? '1 alumno' : `${n} alumnos`}`);
    ok.setIcon(isHelp() ? 'regalo' : 'moneda');
    ok.setDisabled(!n || !validAmount());
  }
  function paintPeople() {
    mount(people, list.map((m) => {
      const btn = h('button.mcp-gift__one', { type: 'button', aria: { pressed: String(picked.has(m.userId)) }, dataset: { id: m.userId }, 'on:click': () => {
        const on = !picked.has(m.userId);
        if (on) picked.add(m.userId); else picked.delete(m.userId);
        ctx.sfx.play(on ? 'toggleOn' : 'toggleOff');
        btn.setAttribute('aria-pressed', String(on));
        changed();
      } }, StudentAvatar(m), StudentName(m), h('span.mcp-gift__check', { aria: { hidden: 'true' } }, glyph('check')));
      return btn;
    }));
  }
  function warn(text, action) {
    mount(status, h('div.mcp-gift__warn', icon('info', { size: 24 }), h('div', h('p', text), action ?? null)));
    status.scrollIntoView({ block: 'center' });                 // en una clase grande quedaría por debajo de lo que se ve
  }
  const namesOf = (ids) => list.filter((m) => ids.includes(m.userId)).map(nameOf);

  async function send() {
    if (busy || !picked.size || !validAmount()) return;
    busy = true; ok.setLoading?.(true); form.inert = true; mount(status);
    const userIds = [...picked];
    try {
      const res = await ctx.api.post('/teacher/gifts', { groupId, userIds, ...(isHelp() ? { help, amount: helpAmount } : { coins: amount }), reason, requestId });
      ctx.sfx.play(isHelp() ? 'powerup' : 'coinRain');
      const who = userIds.length === 1 ? nameOf(list.find((m) => m.userId === userIds[0])) : plural(res.given ?? userIds.length, 'alumno', 'alumnos');
      toast.success(`${prize()} para ${who}. Se lo decimos ahora mismo o cuando entre.`, { id: 'mcp-premio', icon: isHelp() ? 'crucigrama' : 'moneda', duration: 5000 });
      m.close('ok');
      onGiven?.(res);
    } catch (e) {
      busy = false; ok.setLoading?.(false);
      if (e.name === 'AbortError') return;
      const why = e.details?.reason, ids = e.details?.userIds ?? [];
      unsure = !!(e.isNetwork || e.status >= 500);
      form.inert = unsure;
      if (unsure) warn('Se ha cortado la conexión y no sabemos si han llegado. Pulsa «Reintentar»: aunque hubieran llegado, no se darán dos veces.');
      else if (why === 'gift_limit') {
        const names = namesOf(ids);
        warn(`No se han dado ${isHelp() ? 'ayudas' : 'monedas'} a nadie: con estas, ${someNames(names)} ${names.length === 1 ? 'pasaría' : 'pasarían'} de ${isHelp() ? `${e.details.max ?? HELP_DAY} ayudas` : `${fmtNumber(e.details.max ?? CONTROL.giftPerStudentPerDay)} monedas`} de premio en un día.`,
          !single && names.length < picked.size ? LinkButton({ label: names.length === 1 ? 'Dárselas a los demás' : 'Dárselas al resto', onClick: () => { ids.forEach((x) => picked.delete(x)); paintPeople(); changed(); ok.focus(); } }) : null);
      } else if (why === 'not_in_group' || why === 'no_students') {
        const gone = why === 'no_students' ? list.map((x) => x.userId) : ids;
        const names = namesOf(gone);
        onGone?.(gone);
        list = list.filter((x) => !gone.includes(x.userId)); gone.forEach((x) => picked.delete(x));
        if (!single) paintPeople();
        requestId = newRequestId();
        sync();
        warn(`No se ha dado nada a nadie: ${someNames(names)} ya no ${names.length === 1 ? 'está' : 'están'} en la clase.${list.length ? ' Repasa la lista y vuelve a pulsar.' : ''}`);
        return;
      } else if (await lostTeacher(ctx, e)) { m.close(); return; } else warn(ctx.api.messageOf(e));
      sync();
      if (unsure) ok.focus();
    }
  }

  const ok = Button({ label: 'Dar monedas', icon: 'moneda', size: 'lg', dataset: { act: 'dar' }, onClick: send });
  paintPeople(); sync();
  const m = openModal({
    title: single ? `${withHelps ? 'Premio' : 'Monedas'} para ${nameOf(list[0])}` : withHelps ? 'Dar un premio' : 'Dar monedas', size: single ? 'md' : 'lg', align: 'left', class: 'mcp-gift-modal',
    hero: single ? h('span.mcp-gift__hero', coinEl({ size: null })) : null, content: form,
    actions: [Button({ label: 'Cancelar', variant: 'ghost', onClick: () => m.close() }), ok],
    onClose: () => { if (unsure) onGiven?.(null); },            // quizá llegaron: que el historial diga la verdad
  });
  return m;
}

/** «Últimos premios»: qué se ha dado en esta clase (los últimos 30 envíos). No ocupa nada si no hay ninguno. */
export function GiftHistory(ctx, groupId) {
  const el = h('section.mcp-gifts', { hidden: true });
  let open = false, gifts = null;

  /** Nombre del momento de quien sigue en la clase (el servidor manda el «nombre en clase» de ahora). */
  function who(gift) {
    const names = gift.students.map(nameOf), left = gift.count - names.length;
    if (!names.length) return plural(left, 'alumno que ya no está en la clase', 'alumnos que ya no están en la clase');
    return [someNames(names, 5), left ? ` y ${plural(left, 'alumno que ya no está', 'alumnos que ya no están')}` : ''].join('');
  }
  const row = (gift) => h('li.mcp-line', { dataset: { gift: gift.id } },
    h('span.mcp-gifts__coin', { aria: { hidden: 'true' } }, gift.help ? HelpArt(gift.help, { size: '100%' }) : coinEl({ size: null })),
    h('div.mcp-line__main', h('b', who(gift)), h('span', `${REASON.get(gift.reason) ?? 'Premio'} · ${dayText(gift.day)}`)),
    h('span.mcp-line__n.t-num', `${gift.help ? helpText(gift.help, gift.amount) : `+${fmtNumber(gift.coins)}`}${gift.count > 1 ? ' a cada uno' : ''}`));

  function paint() {
    el.hidden = !gifts?.length;
    if (el.hidden) { mount(el); return; }
    const shown = open ? gifts : gifts.slice(0, HISTORY_SHORT);
    mount(el, Panel({ pad: 'sm', title: 'Últimos premios', icon: 'moneda', class: 'mcp-panel' },
      h('ul.mcp-lines', shown.map(row)),
      gifts.length > HISTORY_SHORT ? LinkButton({ label: open ? 'Ver menos' : `Ver los ${gifts.length}`, class: 'mcp-gifts__more', onClick: () => { open = !open; paint(); el.querySelector('.mcp-gifts__more')?.focus(); } }) : null));
  }
  async function load({ quiet = true } = {}) {
    try {
      const res = await ctx.api.get('/teacher/gifts', { query: { groupId }, signal: ctx.signal });
      gifts = [...res.gifts, ...(res.helps ?? [])].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      paint();
    } catch (e) { if (!quiet) actionFailed(ctx, e); }
  }
  return { el, load };
}
