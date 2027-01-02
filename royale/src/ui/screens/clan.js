// Clanes (design/clans/ARCHITECTURE.md §14): equipos de compañeros del servidor del profe.
// Estados de la pantalla (root.dataset.clState):
//   noconfig   → «Los clanes todavía no están activados» + ir a la Zona del profesor (nunca un botón muerto)
//   noclass    → «Para usar los clanes, primero entra en tu clase» + Ir a Online
//   connecting / error → conectando (inicio de sesión anónimo) / error en español con «Reintentar»
//   noclan     → invitaciones, buscar clanes (Unirse / Solicitar), ➕ Crear clan
//   form       → crear o editar clan (nombre, escudo, descripción, tipo, trofeos mínimos)
//   clan       → mi clan: pestañas 💬 Chat (mensajes, frases rápidas, emotes, pedir y donar cartas, Denunciar),
//                👥 Miembros (solicitudes, invitar, rangos, expulsar, ⚔️ Amistosa contra un compañero en línea), ⚔️ Guerra
//                (guerras de clanes, design/clan_wars: cuenta atrás, clasificación de la clase, mis 4 mazos de guerra, buscar
//                batalla contra OTRO clan, cofre de guerra y «Resultado de la guerra») y ℹ️ Info
// params: { tab?: 'chat'|'members'|'war'|'info', warPreview?: modelo } (warPreview: solo las pruebas de maquetación; pinta la
//   pestaña Guerra con un modelo de ejemplo y sin red).
// Amistosas: «⚔️ Amistosa» reta a un compañero del clan en línea (siempre sin trofeos; la partida la lleva la pantalla Online)
// y, mientras se está aquí, los retos que llegan se ven en una ventana («Amistosa: no se ganan ni se pierden trofeos»).
// Nada se simula: todo lo que se ve son compañeros reales del servidor (o un mensaje honesto si no hay nadie).
import { h, clear, imgWithFallback } from '../dom.js';
import { clanBadge } from '../clanBadge.js';
import { avatarOf, challengeBody, onlineDeckProblem } from './online.js';
import { currentOnlineSession } from '../onlineClient.js';
import { puente } from '../../../casa/puente.js';   // [web]
import { pestanaClanes } from '../../../casa/juego/profe.js';
import { connectOnline } from '../onlineClient.js';
import { tabClans } from './teacherClans.js';
import { connectClans, clanAccessOf, clanBridge, clanIdentity, nextClanNotice, markSelfLeave, clanGone, clanBadgeInfo } from '../clanClient.js';
import { hubBar, hubPlan, mountHub, unmountHub, onlinePrizeCount } from '../onlineHub.js';
import { getClanState } from '../../progression/clans.js';
import { chatProblem, clanNameProblem, foldName, cleanChat } from '../../net/chatFilter.js';
import { ROLE, ROLE_LABEL, CLAN_TYPES, clanConfig, memberActions, sortMembers, lastSeenLabel, isOnline, weeklyDonations, joinButtonState,
  requestableCards, donationCheck, clanTotals, pickSuccessor, requestSpec, chatRateCheck } from '../../net/clanLogic.js';
import { messageText, senderName, removedText, goneText, canReport, composerState, unreadCount, requestProgress, cooldownText, requestLimitsText, leaveConfirmText,
  TYPE_HELP, typeLabel, ROLE_HELP, chatTime, donationToastText } from '../clanView.js';
import { RARITY_LABEL } from '../../core/util.js';
import { comingSoon } from './online.js';
import { renderWarTab, deckChip, resultBody, rewardText, chestInfo, leagueChip, leaguesBody, promotionBody, pointsWord } from '../clanWarView.js';
import { WAR_MESSAGES } from '../../net/clanWarLogic.js';

const sfx = (ctx, n) => { try { ctx.audio?.play?.(n); } catch { /* sin audio */ } };
const memory = { tab: 'chat' };
const TABS = ['chat', 'members', 'war', 'info'];
const REPORTED_KEY = 'mr_clan_reported';
const HOUSEKEEP_KEY = 'mr_clan_housekeeping';
const reportedSet = () => { try { return new Set(JSON.parse(localStorage.getItem(REPORTED_KEY) || '[]')); } catch { return new Set(); } };
const addReported = (mid) => { try { const s = [...reportedSet(), mid].slice(-200); localStorage.setItem(REPORTED_KEY, JSON.stringify(s)); } catch { /* nada */ } };
const avatarEl = (content, id, cls = 'ol-avatar') => { const a = avatarOf(content, id); return h(`div.${cls}`, {}, imgWithFallback(a.src, { emoji: a.emoji || '👥', color: '#3a8dff', className: 'ol-avatar-img' })); };
const fmt = (n) => (Number(n) || 0).toLocaleString('es-ES');

export default {
  id: 'clan', title: 'Clan', showTopBar: false, showNav: false,

  mount(root, params = {}, ctx) {
    this.ctx = ctx; this.root = root; this.alive = true; this.params = params || {};
    this.offs = []; this.clanOffs = []; this.timers = []; this.busy = false;
    this.challengeModalFor = null; this.closeChallengeModal = null;
    this.warResultChecked = false;
    if (TABS.includes(this.params.tab)) memory.tab = this.params.tab;
    root.classList.add('cl-root');
    this.busOffs = [
      ctx.bus.on('clan:changed', () => this.onClanChanged()),
      ctx.bus.on('clan:joined', (e) => this.onJoined(e)),
      ctx.bus.on('clan:badges', () => this.paintTabBadges?.()),
    ];
    if (this.params.warPreview) { this.renderWarPreview(this.params.warPreview); return; }
    this.start();
  },

  unmount() {
    // Un reto sin contestar al salir de la pantalla: «Ahora no» (antes de dejar de estar viva, para que se conteste).
    try { this.closeChallengeModal?.(); } catch { /* nada */ }
    this.closeChallengeModal = null;
    this.alive = false;
    this.root?.classList.remove('cl-root', 'ol-hub-on');
    this.stopClan();
    for (const f of this.offs.splice(0)) { try { f?.(); } catch { /* nada */ } }
    for (const f of this.busOffs || []) { try { f?.(); } catch { /* nada */ } }
    for (const t of this.timers.splice(0)) { clearTimeout(t); clearInterval(t); }
  },

  later(fn, ms) { const t = setTimeout(() => { if (this.alive) fn(); }, ms); this.timers.push(t); return t; },
  every(fn, ms) { const t = setInterval(() => { if (this.alive) fn(); }, ms); this.timers.push(t); return t; },
  setState(s) { this.state = s; if (this.root) this.root.dataset.clState = s; },
  toast(text, icon = 'ℹ️', type = 'info', duration = 2800) { try { this.ctx.ui.toast?.show(text, { icon, type, duration }); } catch { /* nada */ } },
  stopClan() { for (const f of this.clanOffs.splice(0)) { try { f?.(); } catch { /* nada */ } } this.clan = null; },

  frame(title, sub, kids, { back = null, cls = '', hub = false } = {}) {
    const { ctx, root } = this;
    clear(root);
    unmountHub(root);
    const backBtn = h('button.btn.btn-small.ol-back.cl-back', { 'aria-label': 'Volver', onclick: () => { sfx(ctx, 'click'); (back || (() => ctx.router.go('home', {}, { replace: true })))(); } }, '◀ Volver');
    const page = h(`div.cl-page${cls ? `.${cls}` : ''}`, {},
      h('div.cl-head', {}, backBtn, h('div.cl-head-text', {}, h('h1.cl-title', {}, h('span', { 'aria-hidden': 'true' }, '🛡️'), ` ${title}`), sub ? h('p.cl-sub', {}, sub) : null)),
      ...[].concat(kids).filter(Boolean));
    // Barra de secciones «⚔️ Jugar · 🎁 Premios · 🛡️ Clan» (design/online_menu §2.6): sin clan y en mi clan. Desde aquí se
    // vuelve a jugar Online (o a sus premios) con un solo toque. Los formularios y los avisos no la llevan.
    if (hub && hubPlan('clan', this.state) && (ctx.router.has?.('online') ?? true)) {
      let clanInfo = { count: 0, dot: false }; try { clanInfo = clanBadgeInfo(ctx) || clanInfo; } catch { /* nada */ }
      const bar = hubBar(ctx, { active: 'clan', prizes: onlinePrizeCount(ctx), clan: clanInfo,
        onPlay: () => ctx.router.go('online', { again: true, tab: 'play' }),
        onPrizes: () => ctx.router.go('online', { again: true, tab: 'prizes' }),
        onClan: () => { try { page.scrollTo({ top: 0, behavior: 'smooth' }); } catch { page.scrollTop = 0; } } });
      return mountHub(root, page, bar);
    }
    root.append(page);
    return page;
  },

  // ================================================================ entrada
  async start() {
    const { ctx } = this;
    const access = clanAccessOf(ctx);
    if (access === 'noconfig') { this.renderNoConfig(); return; }
    if (puente.profe) { this.renderTeacher(); return; }   // [web]
    this.setState('connecting');
    this.frame('Clanes', 'Conectando con el servidor de la clase…', h('div.ol-card.ol-connecting', {}, h('div.ol-spinner', { 'aria-hidden': 'true' }), h('p', {}, 'Conectando…')));
    let cid = null;
    try {
      // [web] La clase la dice el servidor al conectar. Si no puede entrar, Online le cuenta por qué y le deja elegir clase.
      try { await connectOnline(ctx); } catch (e) { if (this.alive && ctx.account.motivo) { ctx.router.go('online', { motivo: ctx.account.motivo }, { replace: true }); return; } throw e; }
      this.svc = await connectClans(ctx);
      cid = await this.svc.myClanId();
    } catch (e) {
      if (!this.alive) return;
      if (e?.code === 'not-player') { ctx.router.go('online', {}, { replace: true }); return; }   // [web] allí se le dice qué pasa
      this.renderError(e?.message || 'No se pudo conectar con el servidor. Prueba de nuevo.');
      return;
    }
    if (!this.alive) return;
    this.bridge = clanBridge(ctx);
    this.housekeeping(cid);
    const cl = getClanState(ctx);
    if (cid && cl.clanId !== cid) {
      const meta = (await this.svc.getClan(cid).catch(() => null))?.meta;
      this.bridge.setMembership({ clanId: cid, name: meta?.name || null, badge: meta?.badge || null, role: ROLE.MEMBER });
    } else if (!cid && cl.clanId) {
      // Import de una partida en otro dispositivo, o me sacaron estando sin conexión.
      this.bridge.clearMembership(`No te encontramos en el clan «${cl.name || ''}». Pide entrar de nuevo.`);
    }
    if (!this.alive) return;
    if (cid) this.openClan(cid); else this.renderNoClan();
    this.showNotices();
  },

  showNotices() {
    const n = nextClanNotice(this.ctx);
    if (n?.text) { sfx(this.ctx, 'error'); this.ctx.ui.modal.alert('🛡️ Clanes', n.text).then(() => { if (this.alive) this.showNotices(); }); }
  },

  housekeeping(cid) {
    let last = 0;
    try { last = Number(localStorage.getItem(HOUSEKEEP_KEY)) || 0; } catch { /* nada */ }
    if (Date.now() - last < 10 * 60 * 1000) return;
    try { localStorage.setItem(HOUSEKEEP_KEY, String(Date.now())); } catch { /* nada */ }
    this.svc.housekeeping(cid, { rank: getClanState(this.ctx).role }).catch(() => {});
  },

  onClanChanged() {
    if (!this.alive || !this.svc) return;
    const cl = getClanState(this.ctx);
    if (this.state === 'clan' && !cl.clanId) { this.stopClan(); this.renderNoClan(); this.showNotices(); }
  },
  onJoined(e) {
    if (!this.alive || !this.svc || (this.state === 'clan' && this.clan?.cid === e?.cid)) return;
    sfx(this.ctx, 'unlock');
    if (this.state === 'clan') this.toast(`Tu profe te ha pasado al clan «${e?.name || ''}».`, '🛡️', 'info', 4500);   // [web]
    else this.toast(`¡Ya estás en el clan «${e?.name || ''}»!`, '🛡️', 'success', 3500);
    this.openClan(e.cid);
  },

  /** [web] Su profe no entra en ningún clan: los ve, les cambia el nombre, los borra y mueve a sus alumnos. */
  renderTeacher() {
    this.setState('teacher'); this.tab = 'clans';
    const body = h('div.ol-card.cl-teacher');
    this.frame('Clanes', 'Los equipos de tus alumnos en Operation Royale', body);
    pestanaClanes(this, body, tabClans);
  },
  renderPanel() { this.start(); },

  renderNoConfig() {
    const { ctx } = this;
    this.setState('noconfig');
    this.frame('Clanes', 'Equipos de compañeros de tu clase', comingSoon(ctx, 'Aquí harás equipo con tus compañeros de clase. Lo estamos preparando.'));
  },

  renderError(text) {
    const { ctx } = this;
    this.setState('error');
    this.frame('Clanes', null, h('div.ol-card.ol-error', {},
      h('div.ol-big-icon', { 'aria-hidden': 'true' }, '📡'),
      h('h2', {}, 'No se pudo entrar'),
      h('p.ol-error-text', {}, text),
      h('div.ol-actions', {},
        h('button.btn.btn-primary.cl-retry', { onclick: () => { sfx(ctx, 'click'); this.start(); } }, '🔄 Reintentar'),
        h('button.btn', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('home', {}, { replace: true }); } }, 'Volver'))));
  },

  // ================================================================ sin clan: invitaciones, buscar y crear
  renderNoClan() {
    const { ctx } = this;
    this.stopClan();
    for (const f of this.offs.splice(0)) { try { f?.(); } catch { /* nada */ } }
    this.setState('noclan');
    this.query = this.query || '';
    const invBox = h('div.ol-card.cl-invites', { hidden: true });
    const listEl = h('div.cl-list', {}, h('p.ol-dim', {}, 'Buscando clanes…'));
    const search = h('input.ol-input.cl-search', { type: 'search', placeholder: 'Buscar clan por nombre', 'aria-label': 'Buscar clan por nombre', maxlength: '20', value: this.query });
    const refresh = h('button.btn.btn-small.cl-refresh', { 'aria-label': 'Actualizar la lista', onclick: () => { sfx(ctx, 'tap'); load(); } }, '🔄');
    const create = h('button.btn.btn-primary.btn-big.cl-create-btn', { onclick: () => { sfx(ctx, 'click'); this.renderForm(); } }, '➕ Crear clan');
    const createCard = h('div.ol-card.cl-create-card', {}, h('p', {}, '¿Quieres tu propio equipo? Crear un clan es gratis.'), create);
    // Cofres de guerra ganados con un clan en el que ya no está (salió, lo echaron o el clan se borró): se recogen aquí.
    const warChests = h('div.cw-noclan-chests', { hidden: true });
    this.noClanWarBox = warChests;
    let all = null;
    const paint = () => {
      if (!this.alive || this.state !== 'noclan') return;
      if (!all) return;
      const f = foldName(this.query);
      const list = f ? all.filter((c) => foldName(c.name).includes(f)) : all;
      createCard.hidden = !all.length;   // con la lista vacía, el botón «Crear clan» ya está en el mensaje (uno solo)
      if (!all.length) {
        listEl.replaceChildren(h('div.cl-empty', {}, h('div.ol-big-icon', { 'aria-hidden': 'true' }, '🏳️'), h('p', {}, 'Todavía no hay clanes. ¡Crea el primero!'),
          h('button.btn.btn-primary.cl-create-empty', { onclick: () => { sfx(ctx, 'click'); this.renderForm(); } }, '➕ Crear clan'), h('p.ol-dim', {}, 'Con dos clanes en la clase ya puede empezar la guerra.')));
        return;
      }
      if (!list.length) { listEl.replaceChildren(h('p.cl-empty-line', {}, `No hay ningún clan que se llame «${this.query}».`)); return; }
      listEl.replaceChildren(...list.map((c) => this.clanRow(c, () => load())));
    };
    const load = async () => {
      try {
        await this.checkSentRequests();
        all = await this.svc.listClans();
      } catch (e) { if (this.alive) listEl.replaceChildren(h('p.ol-error-text', {}, e?.message || 'No se pudo leer la lista de clanes.')); return; }
      paint();
      // LIGAS: el emblema de cada clan llega después (la lista no espera por él).
      const list = all;
      const map = await ctx.clanWar?.leaguesOf?.(currentOnlineSession(), list.map((c) => c.cid), { code: this.warCode() }).catch(() => ({}));
      if (!this.alive || this.state !== 'noclan' || all !== list || !map || !Object.keys(map).length) return;
      this.leagueMap = { ...(this.leagueMap || {}), ...map };
      paint();
    };
    search.addEventListener('input', () => { this.query = search.value; paint(); });
    this.offs.push(this.svc.watchInvitations((invs) => {
      if (!this.alive || this.state !== 'noclan') return;
      invBox.hidden = !invs.length;
      invBox.replaceChildren(h('h2', {}, `📩 Invitaciones (${invs.length})`), ...invs.map((i) => h('div.cl-invite', { dataset: { cid: i.cid } },
        clanBadge(i.badge, ctx.content, 36),
        h('div.cl-invite-text', {}, h('b', {}, `«${i.name || 'Clan'}»`), h('small', {}, `Te invita ${i.byNick || 'un compañero'}`)),
        h('div.cl-invite-btns', {},
          h('button.btn.btn-small.btn-green.cl-inv-accept', { onclick: (e) => this.answerInvitation(i, true, e.currentTarget) }, 'Aceptar'),
          h('button.btn.btn-small.cl-inv-decline', { onclick: (e) => this.answerInvitation(i, false, e.currentTarget) }, 'Rechazar')))));
    }));
    this.frame('Clanes', 'Un clan es un equipo de 8 como mucho, dentro de tu clase: os donáis cartas y jugáis guerras contra los otros clanes.', [
      invBox,
      h('div.ol-card.cl-browse', {},
        h('div.cl-search-row', {}, search, refresh),
        listEl),
      createCard,
      h('div.ol-card.cw-noclan', {}, h('b', {}, '⚔️ Guerra de clanes'), h('p', {}, `${WAR_MESSAGES.noClan}. Cada semana, los clanes de tu clase compiten por un cofre.`), warChests),
    ], { cls: 'cl-page-noclan', hub: true });
    load();
    this.loadNoClanWar(warChests);
    // [web] Toda la clase abre «Clan» a la vez: el clan que acaba de crear un compañero sale solo, sin pulsar 🔄 (si no, cada uno haría el suyo).
    const vez = this.listaViva = {};
    const mira = () => this.later(async () => {
      if (this.listaViva !== vez || this.state !== 'noclan') return;
      const nueva = await this.svc.listClans().catch(() => null);
      if (nueva && all && JSON.stringify(nueva) !== JSON.stringify(all) && this.state === 'noclan') { all = nueva; paint(); }
      mira();
    }, 5000);
    mira();
  },

  /** Quita de la partida las solicitudes que ya no existen (rechazadas o caducadas). */
  async checkSentRequests() {
    const cl = getClanState(this.ctx);
    for (const r of cl.sentRequests) {
      let still = true;
      try { still = await this.svc.hasRequest(r.cid); } catch { still = true; }
      if (!still) this.bridge.removeSentRequest(r.cid);
    }
  },

  joinState(c) {
    const cl = getClanState(this.ctx);
    return joinButtonState(c.cid, c, { n: c.n }, { clanId: cl.clanId, trophies: clanIdentity(this.ctx).tr, sentRequests: cl.sentRequests.map((x) => x.cid) }, this.ctx.content);
  },

  joinButton(c, after) {
    const st = this.joinState(c);
    const cls = st.state === 'join' ? '.btn-green' : st.state === 'request' && st.enabled ? '.btn-blue' : '';
    return h(`button.btn.btn-small.cl-join${cls}`, { disabled: !st.enabled, dataset: { state: st.state },
      onclick: (e) => { e.stopPropagation(); if (st.state === 'join') this.join(c, e.currentTarget); else if (st.state === 'request') this.requestJoin(c, e.currentTarget, after); } }, st.label);
  },

  clanRow(c, after) {
    const { ctx } = this;
    const cfg = clanConfig(ctx.content);
    return h('div.cl-row', { dataset: { cid: c.cid }, role: 'button', tabindex: '0', 'aria-label': `Clan ${c.name}: ver detalles`,
      onclick: () => { sfx(ctx, 'tap'); this.openDetail(c, after); },
      onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); this.openDetail(c, after); } } },
    clanBadge(c.badge, ctx.content, 42),
    h('div.cl-row-main', {},
      h('b.cl-row-name', {}, c.name),
      h('div.cl-chips', {},
        // LIGAS: la liga del clan (si se ha podido leer; sin red o con reglas antiguas no se inventa).
        this.leagueMap?.[c.cid] ? leagueChip(this.leagueMap[c.cid].league, { size: 20 }) : null,
        h(`span.cl-chip.is-${c.type}`, {}, typeLabel(c.type)),
        h('span.cl-chip', { title: 'Miembros' }, `👥 ${c.n}/${cfg.maxMembers}`),
        h('span.cl-chip', { title: 'Trofeos del clan' }, `🏆 ${fmt(c.trophies)}`),
        c.minTr ? h('span.cl-chip.is-min', { title: 'Trofeos mínimos para entrar' }, `Mín. 🏆 ${fmt(c.minTr)}`) : null)),
    this.joinButton(c, after));
  },

  async openDetail(c, after) {
    const { ctx } = this;
    const body = h('div.cl-detail', {}, h('p.ol-dim', {}, 'Cargando…'));
    const m = ctx.ui.modal.open({ title: `🛡️ ${c.name}`, content: body, className: 'cl-detail-modal' });
    let full = null;
    try { full = await this.svc.getClan(c.cid); } catch { full = null; }
    if (!full) { body.replaceChildren(h('p', {}, 'Ese clan ya no existe.')); return; }
    const list = sortMembers(full.members);
    const now = this.svc.serverNow();
    const st = this.joinState({ ...c, ...full.meta, n: full.n });
    const isSent = st.state === 'sent';
    body.replaceChildren(
      h('div.cl-detail-head', {}, clanBadge(full.meta.badge, ctx.content, 64),
        h('div', {}, h('h3', {}, full.meta.name), h('p.ol-dim', {}, `${typeLabel(full.meta.type)} · ${TYPE_HELP[full.meta.type] || ''}`))),
      h('div.cl-chips', {}, this.leagueMap?.[c.cid] ? leagueChip(this.leagueMap[c.cid].league, { size: 22 }) : null,
        h('span.cl-chip', {}, `👥 ${full.n}/${clanConfig(ctx.content).maxMembers}`), h('span.cl-chip', {}, `🏆 ${fmt(clanTotals(full.members).trophies)}`),
        h('span.cl-chip', {}, full.meta.minTr ? `Mín. 🏆 ${fmt(full.meta.minTr)}` : 'Sin mínimo de trofeos')),
      h('h4', {}, 'Miembros'),
      h('div.cl-detail-members', {}, list.map((x) => h('div.cl-mini-member', {},
        h(`span.cl-dot${isOnline(x, now, ctx.content) ? '.on' : ''}`), h('b', {}, x.nick), h(`span.cl-role.r${x.r}`, {}, ROLE_LABEL[x.r]), h('small', {}, `🏆 ${fmt(x.tr)}`)))),
      h('div.ol-actions', {},
        isSent ? h('button.btn.btn-small.cl-cancel-req', { onclick: async () => {
          sfx(ctx, 'click');
          try { await this.svc.cancelRequest(c.cid); } catch { /* nada */ }
          this.bridge.removeSentRequest(c.cid);
          m.close(); this.toast('Solicitud cancelada', '📩'); after?.();
        } }, 'Cancelar solicitud') : null,
        (() => { const b = this.joinButton({ ...c, ...full.meta, n: full.n }, () => { m.close(); after?.(); }); b.classList.remove('btn-small'); return b; })()));
  },

  async join(c, btn) {
    const { ctx } = this;
    if (this.busy) return;
    this.busy = true; if (btn) btn.disabled = true;
    sfx(ctx, 'click');
    try {
      await this.svc.joinClan(c.cid);
      this.bridge.setMembership({ clanId: c.cid, name: c.name, badge: c.badge, role: ROLE.MEMBER });
      ctx.ui.modal.closeAll();
      sfx(ctx, 'unlock');
      this.toast(`¡Bienvenido a «${c.name}»!`, '🛡️', 'success');
      this.openClan(c.cid);
    } catch (e) { sfx(ctx, 'error'); this.toast(e?.message || 'No se pudo entrar.', '⚠️', 'warn', 3500); if (btn) btn.disabled = false; }
    finally { this.busy = false; }
  },

  async requestJoin(c, btn, after) {
    const { ctx } = this;
    if (this.busy) return;
    this.busy = true; if (btn) btn.disabled = true;
    sfx(ctx, 'click');
    try {
      await this.svc.requestJoin(c.cid);
      this.bridge.addSentRequest(c.cid);
      this.toast('Solicitud enviada. Espera a que te acepten.', '📩', 'success', 3200);
      if (btn) { btn.textContent = 'Solicitud enviada'; btn.dataset.state = 'sent'; btn.classList.remove('btn-blue'); }
      after?.();
    } catch (e) { sfx(ctx, 'error'); this.toast(e?.message || 'No se pudo enviar la solicitud.', '⚠️', 'warn', 3500); if (btn) btn.disabled = false; }
    finally { this.busy = false; }
  },

  async answerInvitation(inv, accept, btn) {
    const { ctx } = this;
    if (this.busy) return;
    this.busy = true; if (btn) btn.disabled = true;
    sfx(ctx, 'click');
    try {
      await this.svc.answerInvitation(inv.cid, accept);
      if (accept) {
        this.bridge.setMembership({ clanId: inv.cid, name: inv.name, badge: inv.badge, role: ROLE.MEMBER });
        sfx(ctx, 'unlock');
        this.toast(`¡Bienvenido a «${inv.name}»!`, '🛡️', 'success');
        this.openClan(inv.cid);
      }
    } catch (e) { sfx(ctx, 'error'); this.toast(e?.message || 'No se pudo.', '⚠️', 'warn', 3500); if (btn) btn.disabled = false; }
    finally { this.busy = false; }
  },

  // ================================================================ crear / editar
  renderForm(edit = null) {
    const { ctx } = this;
    const prevState = this.state;
    this.setState('form');
    const cfg = clanConfig(ctx.content);
    const fcfg = this.svc.filterConfig;
    const badges = ctx.content.clans?.badges || [];
    const v = { name: edit?.name || '', badge: edit?.badge || badges[0]?.id || 'b01', type: edit?.type || 'open', minTr: Number(edit?.minTr) || 0 };
    const cuenta = h('small.cl-name-count', { 'aria-hidden': 'true' });   // [web]
    const name = h('input.ol-input.cl-name-input', { maxlength: String(fcfg.nameMax), value: v.name, autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Nombre del clan', id: 'cl-name' });
    const nameMsg = h('p.ol-field-msg');
    const badgeGrid = h('div.cl-badge-grid', { role: 'radiogroup', 'aria-label': 'Escudo' }, badges.map((b) => h(`button.cl-badge-pick${b.id === v.badge ? '.on' : ''}`, {
      type: 'button', dataset: { badge: b.id }, role: 'radio', 'aria-checked': String(b.id === v.badge), 'aria-label': b.name, title: b.name,
      onclick: () => { sfx(ctx, 'tap'); v.badge = b.id; badgeGrid.querySelectorAll('.cl-badge-pick').forEach((x) => { const on = x.dataset.badge === b.id; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); }); check(); } },
    clanBadge(b.id, ctx.content, 52))));
    const typeBox = h('div.cl-types', { role: 'radiogroup', 'aria-label': 'Tipo de clan' }, CLAN_TYPES.map((t) => h(`button.cl-type${t === v.type ? '.on' : ''}`, {
      type: 'button', dataset: { type: t }, role: 'radio', 'aria-checked': String(t === v.type),
      onclick: () => { sfx(ctx, 'tap'); v.type = t; typeBox.querySelectorAll('.cl-type').forEach((x) => { const on = x.dataset.type === t; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); }); } },
    h('b', {}, `${t === 'open' ? '🔓' : t === 'invite' ? '📩' : '🔒'} ${typeLabel(t)}`), h('small', {}, TYPE_HELP[t]))));
    // Desplegable (como en el juego original): todas las opciones de content/clans.json, y la del clan si no estuviera.
    const minOpts = [...new Set([...cfg.minTrophyOptions, Number(v.minTr) || 0])].sort((a, b) => a - b);
    const minBox = h('select.cl-min-select', { 'aria-label': 'Trofeos mínimos para entrar',
      onchange: () => { sfx(ctx, 'tap'); v.minTr = Number(minBox.value) || 0; } },
    minOpts.map((n) => h('option', { value: String(n), ...(n === v.minTr ? { selected: true } : {}) }, n ? `🏆 ${fmt(n)}` : 'Sin mínimo')));
    minBox.value = String(Number(v.minTr) || 0);
    const msg = h('p.ol-msg.ko');
    const submit = h('button.btn.btn-primary.btn-big.cl-submit', {}, edit ? '💾 Guardar cambios' : '🛡️ Crear clan');
    const check = () => {
      const np = clanNameProblem(cleanChat(name.value), fcfg);
      const vacio = !name.value.trim();   // [web] sin regañar antes de escribir, y cuántas letras lleva
      cuenta.textContent = `${name.value.length} de ${fcfg.nameMax} letras`;
      nameMsg.textContent = vacio ? 'Escribe el nombre de tu clan.' : np || '¡Buen nombre!';
      nameMsg.classList.toggle('ko', !!np && !vacio);
      submit.disabled = !!np;
      submit.title = np || '';
      return !np;
    };
    name.addEventListener('input', () => { msg.textContent = ''; check(); });
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!submit.disabled) submit.click(); } });
    const cancel = () => { if (edit) this.openClan(edit.cid, 'info'); else this.renderNoClan(); };
    submit.addEventListener('click', async () => {
      sfx(ctx, 'click');
      if (!check() || this.busy) return;
      this.busy = true; submit.disabled = true; msg.textContent = '';
      const settings = { name: cleanChat(name.value), badge: v.badge, type: v.type, minTr: v.minTr };
      try {
        if (edit) {
          const patch = {};
          for (const k of ['name', 'badge', 'type', 'minTr']) if (settings[k] !== edit[k]) patch[k] = settings[k];
          if (Object.keys(patch).length) await this.svc.editClan(edit.cid, patch);
          this.bridge.setMembership({ clanId: edit.cid, name: settings.name, badge: settings.badge, role: getClanState(ctx).role, joinedAt: getClanState(ctx).joinedAt });
          this.toast(Object.keys(patch).length ? 'Ajustes del clan guardados' : 'No has cambiado nada', '🛡️', 'success');
          this.openClan(edit.cid, 'info');
        } else {
          const cid = await this.svc.createClan(settings);
          this.bridge.setMembership({ clanId: cid, name: settings.name, badge: settings.badge, role: ROLE.LEADER });
          sfx(ctx, 'unlock');
          this.toast(`¡Has creado «${settings.name}»!`, '🛡️', 'success', 3200);
          this.openClan(cid, 'chat');
        }
      } catch (e) {
        sfx(ctx, 'error'); submit.disabled = false; msg.textContent = '';
        if (e?.code === 'name-taken' || /nombre/i.test(e?.message || '')) { nameMsg.textContent = e.message; nameMsg.classList.add('ko'); name.focus(); } else msg.textContent = e?.message || 'No se pudo guardar.';   // [web] un solo mensaje, junto al nombre
      }
      finally { this.busy = false; }
    });
    const costGold = Number(cfg.createCost?.gold) || 0;
    this.frame(edit ? 'Editar clan' : 'Crear clan', edit ? `«${edit.name}»` : 'Tu propio equipo de compañeros', [
      h('div.ol-card.cl-form', {},
        h('div.ol-field', {}, h('label', { for: 'cl-name' }, 'Nombre del clan'), name, cuenta, nameMsg),
        h('div.ol-field', {}, h('span', {}, 'Escudo'), badgeGrid),
        h('div.ol-field', {}, h('span', {}, 'Tipo'), typeBox),
        h('div.ol-field', {}, h('span', {}, 'Trofeos mínimos para entrar'), minBox),
        msg,
        edit ? null : h('p.cl-free', {}, costGold ? `Crear un clan cuesta ${costGold} monedas.` : 'Crear un clan es gratis.'),
        h('div.ol-actions', {}, submit, h('button.btn.cl-form-cancel', { onclick: () => { sfx(ctx, 'click'); cancel(); } }, 'Cancelar')),
        h('p.ol-privacy', {}, '🔒 No pongas nombres de verdad ni datos personales. Tu profe ve los nombres de los clanes y puede cambiarlos.')),
    ], { back: cancel, cls: 'cl-page-form' });
    check();
    void prevState;
  },

  // ================================================================ mi clan
  openClan(cid, tab = null) {
    const { ctx } = this;
    this.stopClan();
    for (const f of this.offs.splice(0)) { try { f?.(); } catch { /* nada */ } }
    if (tab) memory.tab = tab;
    this.setState('clan');
    const c = this.clan = { cid, meta: null, members: {}, requests: {}, chat: [], joinReqs: [], mode: 'quick', muted: false, me: null, hadMe: false, loaded: false };
    const live = () => this.alive && this.clan === c;
    this.renderClanFrame();
    const on = (off) => this.clanOffs.push(off);
    on(this.svc.watchClan(cid, ({ meta, members }) => {
      if (!live()) return;
      if (c.meta && !meta) return;   // el clan se ha borrado: lo explica el aviso del segundo plano
      c.meta = meta; c.members = members || {};
      if (meta) {
        const cl = getClanState(ctx);
        if (cl.clanId === cid && (cl.name !== meta.name || cl.badge !== meta.badge)) this.bridge.setMembership({ clanId: cid, name: meta.name, badge: meta.badge, role: cl.role, joinedAt: cl.joinedAt });
      }
      this.paintHeader(); this.paintTab(['members', 'info']); this.paintChat(); this.paintSide();
    }));
    on(this.svc.watchMyMember(cid, (m) => {
      if (!live()) return;
      if (m) { c.hadMe = true; c.me = m; if (m.r !== getClanState(ctx).role) this.bridge.setRole(m.r); this.paintHeader(); this.paintTab(['members', 'info']); this.paintChat(); return; }
      c.me = null;
      if (c.hadMe) {
        // Ya no estoy (me han sacado o se borró el clan): el segundo plano guarda el aviso; aquí se vuelve a «Sin clan».
        this.later(async () => {
          if (this.clan !== c || c.me) return;
          const otro = await this.svc.myClanId().catch(() => null);   // [web] su profe le ha pasado a otro
          if (!this.alive || this.clan !== c || c.me) return;
          if (otro && otro !== cid) return;   // lo abre onJoined
          if (getClanState(ctx).clanId === cid) {
            const gone = await clanGone(this.svc, cid);
            if (!this.alive || this.clan !== c || c.me) return;
            const name = c.meta?.name || getClanState(ctx).name || '';
            if (getClanState(ctx).clanId === cid) this.bridge.clearMembership(gone ? goneText(name) : removedText(name));
          }
          this.stopClan(); this.renderNoClan(); this.showNotices();
        }, 1200);
      }
    }));
    on(this.svc.watchChat(cid, (list) => { if (!live()) return; c.chat = list; c.loaded = true; this.paintChat(); this.markRead(); }));
    on(this.svc.watchRequests(cid, (reqs) => { if (!live()) return; c.requests = reqs; this.paintChat(); }));
    on(this.svc.watchChatMode((mode) => { if (!live()) return; c.mode = mode; this.paintComposer(); }));
    on(this.svc.watchMuted((muted) => { if (!live()) return; c.muted = muted; this.paintComposer(); }));
    on(this.svc.watchJoinRequests(cid, (list) => { if (!live()) return; c.joinReqs = list; this.paintTabBadges(); if (memory.tab === 'members') this.paintTab(['members']); }));
    this.svc.heartbeat(cid).catch(() => {});
    // Retos de compañeros (amistosas desde el clan) mientras se está en esta pantalla.
    const session = currentOnlineSession();
    const myCode = ctx.store.get().online?.classCode || null;
    if (session && myCode) { try { on(session.watchChallenges((list) => { if (live()) this.onChallenges(list); }, myCode)); } catch { /* nada */ } }
    // Reloj de la pantalla: «En línea», cuentas atrás y peticiones terminadas.
    this.every(() => { if (live()) { this.paintSide(); if (memory.tab === 'chat') this.paintChat(); if (memory.tab === 'war') this.loadWar({ force: true }); } }, 30000);
    // Guerra de clanes: se carga al abrir el clan (alta de la semana, cofre por recoger y «Resultado de la guerra»).
    this.loadWar();
  },

  myRank() { return Number(this.clan?.me?.r) || getClanState(this.ctx).role || ROLE.MEMBER; },

  renderClanFrame() {
    const { ctx } = this;
    const cl = getClanState(ctx);
    const c = this.clan;
    this.headEl = h('div.cl-clanhead');
    this.tabsEl = h('div.cl-tabs', { role: 'tablist' });
    this.bodyEl = h('div.cl-body');
    this.sideEl = h('aside.cl-side', { 'aria-label': 'Miembros en línea' });
    const page = this.frame(cl.name || 'Mi clan', null, [this.headEl, this.tabsEl, h('div.cl-main', {}, this.bodyEl, this.sideEl)], { cls: 'cl-page-clan', hub: true });
    page.querySelector('.cl-head').classList.add('is-compact');
    void c;
    this.paintHeader();
    this.paintTabs();
    this.paintBody();
  },

  paintHeader() {
    const { ctx } = this;
    const c = this.clan; if (!c || !this.headEl) return;
    const cl = getClanState(ctx);
    const meta = c.meta || { name: cl.name || 'Mi clan', badge: cl.badge, type: 'open' };
    const n = Object.keys(c.members).length;
    const title = this.root.querySelector('.cl-title');
    if (title) title.replaceChildren(h('span', { 'aria-hidden': 'true' }, '🛡️'), ` ${meta.name}`);
    this.headEl.replaceChildren(
      clanBadge(meta.badge, ctx.content, 56, 'cl-head-badge'),
      h('div.cl-clanhead-info', {},
        h('b.cl-clanname', {}, meta.name),
        h('div.cl-chips', {},
          h('span.cl-chip', {}, `👥 ${n}/${clanConfig(ctx.content).maxMembers}`),
          h('span.cl-chip', {}, `🏆 ${fmt(clanTotals(c.members).trophies)}`),
          h(`span.cl-chip.is-${meta.type}`, {}, typeLabel(meta.type)),
          h(`span.cl-role.r${this.myRank()}.cl-myrole`, {}, ROLE_LABEL[this.myRank()]),
          // LIGAS: la liga del clan (cuando ya se ha leído la guerra); al tocarla, la ventana «Ligas».
          c.war?.league?.league ? leagueChip(c.war.league.league, { onClick: () => this.openLeagues() }) : null)));
  },

  paintTabs() {
    const { ctx } = this;
    const tabs = [['chat', '💬 Equipo'], ['members', '👥 Miembros'], ['war', '⚔️ Guerra'], ['info', 'ℹ️ Info']];
    this.tabsEl.replaceChildren(...tabs.map(([id, label]) => h(`button.cl-tab${memory.tab === id ? '.on' : ''}`, { role: 'tab', dataset: { tab: id }, 'aria-selected': String(memory.tab === id),
      onclick: () => { if (memory.tab === id || this.clan?.preview) return; sfx(ctx, 'tap'); memory.tab = id; this.paintTabs(); this.paintBody(); } }, label, h('span.cl-tab-badge'))));
    this.paintTabBadges();
  },

  paintTabBadges() {
    const c = this.clan; if (!c || !this.tabsEl) return;
    const cl = getClanState(this.ctx);
    const seq = c.chat.length ? Math.max(...c.chat.map((m) => Number(m.s) || 0)) : 0;
    const unread = memory.tab === 'chat' ? 0 : unreadCount(seq, cl.lastReadSeq);
    const reqs = this.myRank() >= ROLE.ELDER ? c.joinReqs.length : 0;
    const set = (id, txt, dot = false) => { const b = this.tabsEl.querySelector(`[data-tab="${id}"] .cl-tab-badge`); if (!b) return; b.textContent = txt; b.className = `cl-tab-badge${txt || dot ? ' on' : ''}${dot ? ' is-dot' : ''}`; };
    set('chat', '', unread > 0);
    set('members', reqs ? String(reqs) : '');
    set('war', '', (c.war?.chests || []).some((x) => x.state === 'ready'));
  },

  paintBody() {
    const c = this.clan; if (!c || !this.bodyEl) return;
    this.root.querySelector('.cl-page-clan')?.setAttribute('data-tab', memory.tab);
    if (!TABS.includes(memory.tab)) memory.tab = 'chat';
    if (memory.tab === 'chat') this.renderChatTab();
    else if (memory.tab === 'members') this.renderMembersTab();
    else if (memory.tab === 'war') this.renderWarTab();
    else this.renderInfoTab();
  },
  paintTab(ids) { if (ids.includes(memory.tab) && memory.tab !== 'chat') this.paintBody(); this.paintTabBadges(); },

  /** Lista lateral (solo en pantallas anchas, pestaña Chat): quién está en línea. */
  paintSide() {
    const { ctx } = this;
    const c = this.clan; if (!c || !this.sideEl || !this.svc) return;
    const now = this.svc.serverNow();
    const list = sortMembers(c.members);
    const on = list.filter((m) => isOnline(m, now, ctx.content));
    this.sideEl.replaceChildren(h('h3', {}, `En línea (${on.length})`), ...list.slice(0, 50).map((m) => h(`div.cl-side-row${isOnline(m, now, ctx.content) ? '.on' : ''}`, {},
      h(`span.cl-dot${isOnline(m, now, ctx.content) ? '.on' : ''}`), h('span.cl-side-nick', {}, m.nick), h(`span.cl-role.r${m.r}`, {}, ROLE_LABEL[m.r]))));
  },

  markRead() {
    const c = this.clan; if (!c || memory.tab !== 'chat' || this.state !== 'clan') return;
    const seq = c.chat.length ? Math.max(...c.chat.map((m) => Number(m.s) || 0)) : 0;
    const cl = getClanState(this.ctx);
    if (seq > cl.lastReadSeq || cl.unseenReceived) {
      this.bridge.markRead(seq);
      if (cl.unseenReceived) this.bridge.seenReceived();
      try { this.ctx.store.saveNow?.(); } catch { /* nada */ }
      this.ctx.bus.emit('clan:badges', {});
    }
  },

  // ---------------------------------------------------------------- 💬 Chat
  renderChatTab() {
    const { ctx } = this;
    this.chatList = h('div.cl-chat', { role: 'log', 'aria-live': 'polite', 'aria-label': 'Lo que pasa en el clan' });
    this.noticeEl = h('div.cl-notice', { role: 'status' });
    this.composerEl = h('div.cl-composer');
    this.bodyEl.replaceChildren(h('div.cl-chat-wrap', {}, this.chatList, this.noticeEl, this.composerEl));
    this.chatPainted = 0;
    // Al girar la pantalla o abrir el teclado el chat sigue pegado abajo si lo estaba.
    const list = this.chatList;
    let atBottom = true;
    list.addEventListener('scroll', () => { atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80; }, { passive: true });
    if (typeof ResizeObserver === 'function') {
      this.chatRO?.disconnect();
      const ro = this.chatRO = new ResizeObserver(() => { if (atBottom && list.isConnected) list.scrollTop = list.scrollHeight; });
      ro.observe(list);
      this.offs.push(() => { ro.disconnect(); if (this.chatRO === ro) this.chatRO = null; });
    }
    this.paintChat(true);
    this.paintComposer();
    this.markRead();
    void ctx;
  },

  paintChat(forceBottom = false) {
    const { ctx } = this;
    const c = this.clan;
    if (!c || memory.tab !== 'chat' || !this.chatList || !this.chatList.isConnected) return;
    const el = this.chatList;
    const nearBottom = forceBottom || el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    const reported = reportedSet();
    const myUid = this.svc.uid;
    if (!c.loaded) { el.replaceChildren(h('p.ol-dim.cl-chat-empty', {}, 'Cargando mensajes…')); return; }
    const visible = c.chat.filter((m) => m.k !== 'req' || c.requests[m.rid]);
    const onlySys = visible.every((m) => m.k === 'sys');
    const nodes = visible.map((m) => this.messageEl(m, myUid, reported));
    if (onlySys) {
      const comp = composerState({ mode: c.mode, muted: c.muted });
      nodes.push(h('div.cl-chat-empty', {}, h('p', {}, '¡Saluda a tu clan!'),
        comp.quick ? h('button.btn.btn-small.btn-blue.cl-hello', { onclick: () => this.send({ q: 'q1' }) }, '👋 ¡Hola!') : null));
    }
    el.replaceChildren(...nodes);
    if (nearBottom) el.scrollTop = el.scrollHeight;
    this.paintTabBadges();
  },

  messageEl(m, myUid, reported) {
    const { ctx } = this;
    const c = this.clan;
    if (m.k === 'sys') return h('div.cl-sys', { dataset: { mid: m.mid, sc: m.sc || '' } }, h('span', {}, messageText(m, ctx.content)), h('small', {}, chatTime(m.at)));
    if (m.k === 'req') return this.requestBubble(m, c.requests[m.rid], myUid);
    const mine = m.u === myUid;
    const wasReported = reported.has(m.mid);
    let body;
    if (m.k === 'e') {
      const def = ctx.content.cosmeticsById?.[m.e];
      body = h('div.cl-emote', {}, imgWithFallback(def?.image || def?.art?.find?.((a) => a?.path)?.path || null, { emoji: def?.emoji || '😀', color: 'transparent', className: 'cl-emote-img', alt: def?.name || '' }),
        def?.text ? h('span', {}, def.text) : null);
    } else body = h(`p.cl-text${m.k === 'q' ? '.is-quick' : ''}`, {}, messageText(m, ctx.content));
    const member = c.members[m.u];
    return h(`div.cl-msg${mine ? '.is-mine' : ''}${wasReported ? '.is-reported' : ''}`, { dataset: { mid: m.mid, kind: m.k } },
      h('div.cl-msg-head', {}, h('b.cl-msg-nick', {}, senderName(m, c.members, myUid)), member && member.r > 1 ? h(`span.cl-role.r${member.r}`, {}, ROLE_LABEL[member.r]) : null,
        h('small.cl-msg-time', {}, chatTime(m.at)),
        canReport(m, myUid) && !wasReported ? h('button.cl-more', { 'aria-label': 'Más opciones: denunciar', title: 'Denunciar', onclick: () => this.reportFlow(m) }, '⋯') : null),
      wasReported ? h('p.cl-text.is-hidden', {}, 'Mensaje denunciado') : body);
  },

  requestBubble(m, req, myUid) {
    const { ctx } = this;
    const c = this.clan;
    const def = ctx.content.cardsById?.[req.c];
    const now = this.svc.serverNow();
    const pr = requestProgress(req, now, ctx.content, (u) => c.members[u]?.nick || null);
    const mine = req.uid === myUid;
    const save = ctx.store.get();
    const chk = donationCheck(save, req, { uid: myUid, member: c.me }, ctx.content, now);
    const spare = save.cards?.[req.c] ? Number(save.cards[req.c].shards) || 0 : 0;
    let action = null;
    if (!mine && !c.members[req.uid]) action = h('small.cl-req-gone', {}, 'Ya no está en el clan');   // nadie dona a quien se fue
    else if (!mine) {
      action = h(`button.btn.btn-small.cl-donate${chk.ok ? '.btn-green' : ''}`, { disabled: !chk.ok || this.donating, dataset: { rid: m.rid },
        onclick: () => this.donate(m.rid) }, chk.ok ? `🎁 Donar (tienes ${spare})` : chk.reason);
    }
    return h(`div.cl-msg.cl-req${mine ? '.is-mine' : ''}.is-${pr.state}`, { dataset: { mid: m.mid, kind: 'req', rid: m.rid } },
      h('div.cl-msg-head', {}, h('b.cl-msg-nick', {}, senderName(m, c.members, myUid)), h('small.cl-msg-time', {}, chatTime(m.at))),
      h('div.cl-req-body', {},
        def ? ctx.ui.cardView.renderCardMini(def, { showLevel: false }) : h('div.cl-req-unknown', {}, '❓'),
        h('div.cl-req-info', {},
          h('b', {}, mine ? 'Pides' : 'Pide', ' ', h('span', {}, def?.name || 'Carta desconocida (actualiza el juego)')),
          h(`small.cl-rarity.r-${req.y}`, {}, RARITY_LABEL[req.y] || ''),
          h('div.cl-bar', { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(pr.mx), 'aria-valuenow': String(pr.g) },
            h('span.cl-bar-fill', { style: { width: `${Math.round(pr.pct * 100)}%` } }), h('span.cl-bar-text', {}, pr.label === `${pr.g}/${pr.mx}` ? `${pr.g}/${pr.mx}` : `${pr.g}/${pr.mx} · ${pr.label}`)),
          pr.donors ? h('small.cl-donors', {}, `Donan: ${pr.donors}`) : null)),
      action);
  },

  async donate(rid) {
    const { ctx } = this;
    if (this.donating) return;
    this.donating = true;
    this.paintChat();
    sfx(ctx, 'click');
    try {
      const r = await this.svc.donate(this.clan.cid, rid, this.bridge);
      if (r?.ok) { sfx(ctx, 'coin'); this.toast(donationToastText(r.reward), '🎁', 'reward', 2600); }
      else if (r?.pending) this.toast('Tu donación se está enviando. Se confirmará al volver la conexión.', '📡', 'info', 3500);
    } catch (e) { sfx(ctx, 'error'); this.toast(e?.message || 'No se pudo donar.', '⚠️', 'warn', 3200); }
    finally { this.donating = false; if (this.alive) this.paintChat(); }
  },

  reportFlow(m) {
    const { ctx } = this;
    sfx(ctx, 'tap');
    const handle = ctx.ui.modal.open({ title: '⋯ Mensaje', className: 'cl-report-modal',
      content: h('div.cl-report', {}, h('p', {}, h('b', {}, senderName(m, this.clan?.members || {}, null)), `: ${messageText(m, ctx.content)}`), h('p.ol-dim', {}, '¿Este mensaje es feo, te molesta o comparte datos personales? Denúncialo: tu profe lo verá.')),
      actions: [
        { label: 'Cancelar', value: false },
        { label: '🚩 Denunciar', primary: true, className: 'cl-report-ok', onClick: async () => {
          const ok = await ctx.ui.modal.confirm('¿Denunciar este mensaje?', 'Tu profe lo verá.', { okLabel: 'Denunciar', cancelLabel: 'Cancelar' });
          if (!ok) return false;
          try { await this.svc.report(this.clan.cid, m.mid); addReported(m.mid); this.toast('Gracias. Tu profe lo revisará.', '🚩', 'success'); this.paintChat(); }
          catch (e) { this.toast(e?.message || 'No se pudo denunciar.', '⚠️', 'warn'); }
          return true;
        } },
      ] });
    void handle;
  },

  paintComposer() {
    const { ctx } = this;
    const c = this.clan;
    if (!c || memory.tab !== 'chat' || !this.composerEl || !this.composerEl.isConnected) return;
    const st = composerState({ mode: c.mode, muted: c.muted });
    this.setNotice(st.notice, 'mode');
    const kids = [];
    if (st.text) {
      const input = h('input.cl-input', { type: 'text', maxlength: String(this.svc.filterConfig.maxLen || 80), placeholder: 'Escribe un mensaje…', autocomplete: 'off', 'aria-label': 'Escribe un mensaje', value: this.draft || '' });
      const count = h('small.cl-count', {}, `${(this.draft || '').length}/80`);
      const send = h('button.btn.btn-primary.cl-send', { disabled: !cleanChat(this.draft || ''), 'aria-label': 'Enviar' }, 'Enviar');
      input.addEventListener('input', () => {
        this.draft = input.value;
        count.textContent = `${input.value.length}/80`;
        send.disabled = !cleanChat(input.value) || this.rateLocked;
        if (this.notice?.kind === 'filter') this.setNotice(null);
      });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !send.disabled) { e.preventDefault(); send.click(); } });
      send.addEventListener('click', () => this.send({ text: input.value }, { input, send, count }));
      this.sendBtn = send;
      kids.push(h('div.cl-compose-row', {}, h('div.cl-input-wrap', {}, input, count), send));
    }
    const tools = h('div.cl-tools', {},
      st.quick ? h('button.btn.btn-small.cl-quick-btn', { 'aria-expanded': String(!!this.quickOpen), onclick: () => { sfx(ctx, 'tap'); this.quickOpen = !this.quickOpen; this.paintComposer(); } }, this.quickOpen ? '✕ Cerrar' : '😀 Frases') : null,
      h('button.btn.btn-small.btn-purple.cl-ask-btn', { onclick: () => { sfx(ctx, 'click'); this.openRequestPicker(); } }, '🃏 Pedir carta'));
    kids.push(tools);
    if (st.quick && this.quickOpen) kids.push(this.quickPanel());
    this.composerEl.classList.toggle('is-quick-open', !!(st.quick && this.quickOpen));
    this.composerEl.replaceChildren(...kids);
  },

  quickPanel() {
    const { ctx } = this;
    const phrases = ctx.content.clans?.chat?.quickPhrases || [];
    let emotes = [];
    try { emotes = (ctx.cosmetics?.emoteSlots?.() || ctx.cosmetics?.equipped?.('emote') || []).filter(Boolean); } catch { emotes = []; }
    emotes = [...new Set(emotes)].filter((id) => ctx.content.cosmeticsById?.[id] && String(id).length <= 40).slice(0, 8);
    return h('div.cl-quick-panel', {},
      h('div.cl-qp-list', {}, phrases.map((p) => h('button.cl-qp', { dataset: { q: p.id }, onclick: () => this.send({ q: p.id }) }, p.text))),
      emotes.length ? h('div.cl-emote-list', {}, emotes.map((id) => {
        const d = ctx.content.cosmeticsById[id];
        return h('button.cl-emote-btn', { dataset: { e: id }, 'aria-label': `Emote ${d.name || ''}`, title: d.text || d.name || '', onclick: () => this.send({ e: id }) },
          imgWithFallback(d.image || d.art?.find?.((a) => a?.path)?.path || null, { emoji: d.emoji || '😀', color: 'transparent', className: 'cl-emote-img', alt: '' }));
      })) : h('p.ol-dim', {}, 'Consigue emotes en los cofres y la tienda para usarlos aquí.'));
  },

  setNotice(text, kind = 'info') {
    if (!this.noticeEl) return;
    const base = composerState({ mode: this.clan?.mode, muted: this.clan?.muted }).notice;
    const t = text || base;
    this.notice = text ? { kind, text } : null;
    this.noticeEl.textContent = t || '';
    this.noticeEl.className = `cl-notice${t ? ' on' : ''}${kind === 'filter' || kind === 'rate' ? ' is-warn' : ''}`;
  },

  async send(body, ui = null) {
    const { ctx } = this;
    const c = this.clan; if (!c) return;
    if (body.text != null) {
      const p = chatProblem(body.text, this.svc.filterConfig);
      if (p) { sfx(ctx, 'error'); this.setNotice(`⚠️ ${p.msg}`, 'filter'); return; }
    }
    const rate = chatRateCheck(this.sentAt || [], Date.now(), ctx.content);
    if (!rate.ok) { this.rateFeedback(rate.waitMs, ui); return; }
    if (ui?.send) ui.send.disabled = true;
    try {
      await this.svc.sendMessage(c.cid, body);
      (this.sentAt ||= []).push(Date.now()); if (this.sentAt.length > 30) this.sentAt.shift();
      sfx(ctx, 'tap');
      if (body.text != null) { this.draft = ''; if (ui?.input) { ui.input.value = ''; ui.count.textContent = '0/80'; ui.input.focus(); } }
      if (body.q || body.e) { this.quickOpen = false; this.paintComposer(); }
      this.setNotice(null);
      this.rateFeedback(Math.max(0, (Number(ctx.content.clans?.chat?.minIntervalSec) || 3) * 1000), null, true);
    } catch (e) {
      sfx(ctx, 'error');
      if (e?.code === 'filter') this.setNotice(`⚠️ ${e.message}`, 'filter');
      else if (e?.code === 'rate') this.rateFeedback(3000, ui);
      else this.setNotice(e?.message || 'No se pudo enviar.', 'filter');
      if (ui?.send) ui.send.disabled = !cleanChat(ui.input?.value || '');
    }
  },

  /** Cuenta atrás del botón Enviar tras un mensaje (y aviso si se intenta antes). */
  rateFeedback(ms, ui, silent = false) {
    if (!silent) { sfx(this.ctx, 'error'); this.setNotice('⏳ Espera un poquito antes de enviar otro mensaje.', 'rate'); }
    this.rateLocked = true;
    const until = Date.now() + ms;
    clearInterval(this.rateTimer);
    const tick = () => {
      const left = Math.ceil((until - Date.now()) / 1000);
      const btn = this.sendBtn;
      if (left <= 0 || !this.alive) {
        clearInterval(this.rateTimer); this.rateLocked = false;
        if (btn?.isConnected) { btn.textContent = 'Enviar'; btn.disabled = !cleanChat(this.draft || ''); }
        if (this.notice?.kind === 'rate') this.setNotice(null);
        return;
      }
      if (btn?.isConnected) { btn.textContent = `${left} s`; btn.disabled = true; }
    };
    tick();
    this.rateTimer = setInterval(tick, 250);
    this.timers.push(this.rateTimer);
    void ui;
  },

  async openRequestPicker() {
    const { ctx } = this;
    const c = this.clan; if (!c) return;
    const save = ctx.store.get();
    const cards = requestableCards(save, ctx.content);
    const waitEl = h('p.cl-cooldown');
    const grid = h('div.cl-pick-grid');
    const body = h('div.cl-picker', {}, h('p.ol-dim', {}, requestLimitsText(ctx.content), h('br'), 'Puedes pedir una carta cada 8 horas. Tus compañeros te donan copias.'), waitEl, grid);
    const m = ctx.ui.modal.open({ title: '🃏 Pedir carta', content: body, className: 'cl-picker-modal' });
    let wait = 0;
    try { wait = await this.svc.requestWait(this.bridge); } catch { wait = 0; }
    const until = Date.now() + wait;
    const left = () => Math.max(0, until - Date.now());
    const paintWait = () => { const t = cooldownText(left()); waitEl.textContent = t || ''; waitEl.classList.toggle('on', !!t); grid.classList.toggle('is-locked', !!t); };
    paintWait();
    const tm = setInterval(() => { if (!m.el.isConnected) { clearInterval(tm); return; } const before = grid.classList.contains('is-locked'); paintWait(); if (before && !left()) paintGrid(); }, 1000);
    const paintGrid = () => {
      if (!cards.length) { grid.replaceChildren(h('p.cl-empty-line', {}, 'No tienes cartas que se puedan pedir (todas al máximo).')); return; }
      const groups = ['common', 'special', 'epic'].map((r) => [r, cards.filter((x) => x.rarity === r)]).filter(([, l]) => l.length);
      grid.replaceChildren(...groups.map(([r, list]) => h('div.cl-pick-group', {},
        h(`h4.cl-rarity.r-${r}`, {}, `${RARITY_LABEL[r]} · ${requestSpec(r, ctx.content)?.max} ${requestSpec(r, ctx.content)?.max === 1 ? 'copia' : 'copias'}`),
        h('div.cl-pick-row', {}, list.map((x) => {
          const def = ctx.content.cardsById[x.id];
          const btn = h('button.cl-pick', { dataset: { card: x.id }, disabled: left() > 0, 'aria-label': `Pedir ${x.name}`, onclick: async () => {
            if (left() > 0) return;
            sfx(ctx, 'click');
            if (!(await ctx.ui.modal.confirm(`¿Pedir «${x.name}»?`, 'Hasta dentro de 8 horas no podrás pedir otra carta.', { okLabel: 'Sí, pedirla', cancelLabel: 'Ver otras' }))) return;   // [web]
            grid.querySelectorAll('.cl-pick').forEach((b) => { b.disabled = true; });
            try {
              await this.svc.requestCard(c.cid, x.id, this.bridge);
              clearInterval(tm); m.close();
              sfx(ctx, 'unlock');
              this.toast(`¡Has pedido «${x.name}»! Tus compañeros podrán donarte.`, '🃏', 'success', 3200);
            } catch (e) { sfx(ctx, 'error'); this.toast(e?.message || 'No se pudo pedir la carta.', '⚠️', 'warn', 3200); paintWait(); paintGrid(); }
          } }, ctx.ui.cardView.renderCardMini(def, { level: x.level }), h('small', {}, x.name));
          return btn;
        })))));
    };
    paintGrid();
  },

  // ---------------------------------------------------------------- 👥 Miembros
  renderMembersTab() {
    const { ctx } = this;
    const c = this.clan;
    const now = this.svc.serverNow();
    const rank = this.myRank();
    const myUid = this.svc.uid;
    const kids = [];
    if (rank >= ROLE.ELDER) {
      kids.push(h('div.cl-section.cl-joinreqs', {},
        h('h3', {}, `📩 Solicitudes (${c.joinReqs.length})`),
        c.joinReqs.length ? h('div.cl-list', {}, c.joinReqs.map((r) => h('div.cl-member.cl-joinreq', { dataset: { uid: r.uid } },
          avatarEl(ctx.content, r.av),
          h('div.cl-member-info', {}, h('b.cl-member-nick', {}, r.nick || '¿?'), h('small', {}, `🏆 ${fmt(r.tr)}`)),
          h('div.cl-invite-btns', {},
            h('button.btn.btn-small.btn-green.cl-req-accept', { onclick: (e) => this.answerJoin(r, true, e.currentTarget) }, 'Aceptar'),
            h('button.btn.btn-small.cl-req-decline', { onclick: (e) => this.answerJoin(r, false, e.currentTarget) }, 'Rechazar')))))
          : h('p.ol-dim', {}, 'No hay solicitudes ahora mismo.'),
        h('button.btn.btn-blue.cl-invite-btn', { onclick: () => { sfx(ctx, 'click'); this.openInvite(); } }, '➕ Invitar compañeros')));
    }
    const list = sortMembers(c.members);
    const leader = c.members[c.meta?.leader];
    const leaderInactive = !!leader && Number(leader.at) < now - (clanConfig(ctx.content).leaderTakeoverDays || 7) * 86400000;
    kids.push(h('div.cl-section', {}, h('h3', {}, `👥 Miembros (${list.length}/${clanConfig(ctx.content).maxMembers})`),
      h('div.cl-list.cl-members', {}, list.map((m) => {
        const self = m.uid === myUid;
        const acts = memberActions(rank, m.r, { leaderInactive, self });
        const online = isOnline(m, now, ctx.content);
        return h(`div.cl-member${self ? '.is-me' : ''}`, { dataset: { uid: m.uid }, role: 'button', tabindex: '0', 'aria-label': `${m.nick}, ${ROLE_LABEL[m.r]}`,
          onclick: () => this.memberMenu(m, acts, leaderInactive), onkeydown: (e) => { if (e.key === 'Enter') this.memberMenu(m, acts, leaderInactive); } },
        h('div.cl-av-wrap', {}, avatarEl(ctx.content, m.av), h(`span.cl-dot${online ? '.on' : ''}`, { title: online ? 'En línea' : 'Desconectado' })),
        h('div.cl-member-info', {},
          h('div.cl-member-top', {}, h('b.cl-member-nick', {}, self ? `${m.nick} (tú)` : m.nick), h(`span.cl-role.r${m.r}`, {}, ROLE_LABEL[m.r])),
          h('small', {}, `🏆 ${fmt(m.tr)} · Donadas esta semana: ${weeklyDonations(m, now)} · ${lastSeenLabel(m.at, now, ctx.content)}`)),
        !self && online ? h('button.btn.btn-small.btn-blue.cl-friendly', { 'aria-label': `Retar a ${m.nick} a una amistosa`,
          onclick: (e) => { e.stopPropagation(); this.friendlyChallenge(m); }, onkeydown: (e) => e.stopPropagation() }, '⚔️ Amistosa') : null,
        acts.length ? h('span.cl-member-more', { 'aria-hidden': 'true' }, '⋯') : null);
      }))));
    this.bodyEl.replaceChildren(h('div.cl-tab-scroll', {}, ...kids));
  },

  // ---------------------------------------------------------------- ⚔️ Guerra (design/clan_wars/ARCHITECTURE.md §9.2)
  warEnv() {
    const { ctx } = this;
    const c = this.clan;
    return { content: ctx.content, cardMini: (def, o) => ctx.ui.cardView.renderCardMini(def, o), badge: (id, size) => clanBadge(id, ctx.content, size),
      myUid: this.svc?.uid || null, roster: c?.preview ? (c.roster || []) : c ? sortMembers(c.members).map((m) => ({ uid: m.uid, nick: m.nick })) : [] };
  },
  warCode() { return this.ctx.store.get().online?.classCode || null; },

  renderWarTab() {
    const c = this.clan;
    if (c.war) this.paintWar();
    else this.bodyEl.replaceChildren(h('div.cl-tab-scroll.cw-tab.is-loading', {}, h('div.ol-spinner', { 'aria-hidden': 'true' }), h('p.ol-dim', {}, 'Cargando la guerra…')));
    if (!c.preview) this.loadWar();
  },

  paintWar() {
    const { ctx } = this;
    const c = this.clan;
    if (!c?.war || memory.tab !== 'war' || !this.bodyEl) return;
    const top = this.bodyEl.querySelector('.cw-tab')?.scrollTop || 0;
    const el = renderWarTab(c.war, {
      onSearch: () => this.warPickDeck(),
      onEditDecks: () => { sfx(ctx, 'click'); ctx.router.go('clanWarDecks'); },
      onRetry: c.preview ? null : () => { sfx(ctx, 'click'); c.war = null; this.renderWarTab(); },
      onClaim: (chest, btn) => this.warClaim(chest, btn),
      onLeagues: () => this.openLeagues(),
    }, this.warEnv());
    this.bodyEl.replaceChildren(el);
    el.scrollTop = top;
    this.maybePromotion();
  },

  /** LIGAS: ventana «🏅 Ligas» con las 12 ligas (la de mi clan resaltada). Sin red se ve igual, sin resaltar. */
  openLeagues() {
    const { ctx } = this;
    sfx(ctx, 'click');
    const lg = this.clan?.war?.league || null;
    const list = ctx.clanWar?.leagues?.() || [];
    const m = ctx.ui.modal.open({ title: '🏅 Ligas de guerra', content: leaguesBody(list, { current: lg?.league || null, points: lg ? lg.points : null }), className: 'cw-leagues-modal',
      actions: [{ label: '¡Vale!', primary: true, value: 'ok', className: 'cw-leagues-ok' }] });
    // La lista va de la liga más alta a la más baja: si la del clan queda por debajo del borde (pantallas bajas), se desplaza
    // lo justo para que se vea resaltada, sin esconder más texto del necesario.
    const showCurrent = () => {
      const body = m?.body; const row = body?.querySelector?.('.cw-leagues-row.is-current');
      if (!body || !row || !body.isConnected) return;
      const br = body.getBoundingClientRect();
      // La ventana entra con una pequeña animación de escala: se pasa a píxeles de maquetación para no quedarse corto.
      const scale = body.offsetHeight ? br.height / body.offsetHeight : 1;
      const over = (row.getBoundingClientRect().bottom - br.bottom) / (scale || 1);
      if (over > -48) body.scrollTop += over + 56; // por encima del difuminado y del aviso «Hay más abajo»
    };
    requestAnimationFrame(showCurrent); setTimeout(showCurrent, 300);
    // Al girar el móvil (o cambiar el tamaño) la lista se recoloca: se vuelve a enseñar la liga del clan.
    const onResize = () => { if (!m?.body?.isConnected) { window.removeEventListener('resize', onResize); return; } requestAnimationFrame(showCurrent); };
    window.addEventListener('resize', onResize);
  },

  /**
   * LIGAS: la primera vez que se abre la pestaña Guerra después de que el clan suba de liga, una celebración (una vez por liga y
   * dispositivo; ctx.clanWar.promotion lo guarda en la partida). En la vista de prueba (warPreview) no se guarda nada.
   */
  maybePromotion() {
    const { ctx } = this;
    const c = this.clan;
    const L = c?.war?.league?.league;
    if (!L || memory.tab !== 'war' || this.promoOpen) return;
    const show = c.preview ? !!c.war.promote : ctx.clanWar?.promotion?.(c.cid, L, { partial: !!c.war.league.partial, rules: c.war.league.rules });
    if (!show) return;
    this.promoOpen = true;
    sfx(ctx, 'unlock');
    ctx.ui.modal.open({ title: '🏅 ¡Nueva liga!', content: promotionBody(L), className: 'cw-promo-modal',
      onClose: () => { this.promoOpen = false; },
      actions: [{ label: '¡Genial!', primary: true, value: 'ok', className: 'cw-promo-ok' }] });
  },

  /** Lee el modelo de la guerra (alta de la semana incluida) y los cofres. Nunca lanza; sin clan o sin red, su frase. */
  async loadWar({ force = false } = {}) {
    const { ctx } = this;
    const c = this.clan;
    if (!c || c.preview || c.warLoading || !ctx.clanWar) return;
    if (c.war && !force && Date.now() - (c.warAt || 0) < 15000) return;
    c.warLoading = true;
    const session = currentOnlineSession(); const code = this.warCode();
    let model = null;
    try {
      model = await ctx.clanWar.load(session, { code, cid: c.cid });
      model.chests = model.status === 'ok' ? await ctx.clanWar.chests(session, { code }) : [];
    } catch (e) { console.info('[guerra]', e?.message || e); }
    c.warLoading = false;
    if (!this.alive || this.clan !== c) return;
    if (model) { c.war = model; c.warAt = Date.now(); }
    this.paintHeader();
    if (memory.tab === 'war' && c.war) this.paintWar();
    this.paintTabBadges();
    if (model?.status === 'ok') this.maybeWarResult();
  },

  /**
   * Sin clan: los cofres de guerra que ganó con el clan donde jugó (van con su candado de la semana, no con el clan de hoy)
   * y el «Resultado de la guerra» de la semana pasada. Nunca lanza; sin cofres no se enseña nada.
   */
  async loadNoClanWar(box = this.noClanWarBox) {
    const { ctx } = this;
    if (!box || !ctx.clanWar) return;
    const session = currentOnlineSession(); const code = this.warCode();
    let chests = [];
    try { chests = await ctx.clanWar.chests(session, { code }); } catch { chests = []; }
    if (!this.alive || this.state !== 'noclan' || this.noClanWarBox !== box) return;
    let cur = null; try { cur = ctx.clanWar.phase(session).wk; } catch { cur = null; }
    const cards = chests.filter((c) => c.state === 'ready').map((c) => {
      const i = chestInfo(c, ctx.content, { weeksAgo: Number.isInteger(cur) ? Math.max(0, cur - c.wk) : 0 });
      return h('div.cw-chest.is-ready', { dataset: { wk: String(c.wk), state: 'ready' } },
        h('div.cw-chest-text', {}, h('b', {}, i.title), h('span', {}, i.text)),
        h('button.btn.btn-green.cw-claim', { onclick: (e) => this.warClaim(c, e.currentTarget) }, i.button));
    });
    box.replaceChildren(...cards);
    box.hidden = !cards.length;
    if (session && code) this.maybeWarResult(chests);
  },

  /** «🏁 Resultado de la guerra» de la semana pasada: una sola vez (se guarda en la partida). */
  async maybeWarResult(chests = null) {
    const { ctx } = this;
    if (this.warResultChecked) return;
    this.warResultChecked = true;
    const c = this.clan;
    let r = null;
    try { r = await ctx.clanWar.lastWeekResult(currentOnlineSession(), { code: this.warCode() }); } catch { r = null; }
    if (!r || !this.alive || this.clan !== c) return;
    ctx.clanWar.markResultSeen(r.wk);
    const chest = (chests || c?.war?.chests || []).find((x) => x.wk === r.wk) || null;
    const ready = chest?.state === 'ready';
    sfx(ctx, 'unlock');
    ctx.ui.modal.open({ title: '🏁 Resultado de la guerra', content: resultBody(r, this.warEnv(), { chest, noTab: !c }), className: 'cw-result-modal',
      onClose: (v) => { if (v === 'war' && c && this.alive && this.clan === c && memory.tab !== 'war') { memory.tab = 'war'; this.paintTabs(); this.paintBody(); } },
      actions: [{ label: ready && c ? '🎁 Ir a por el cofre' : '¡Vale!', primary: true, value: ready ? 'war' : 'ok', className: 'cw-result-ok' }] });
  },

  /** «Buscar batalla de guerra»: primero se elige con qué mazo (cada uno, una vez al día). */
  warPickDeck() {
    const { ctx } = this;
    const c = this.clan;
    const m = c?.war;
    if (!m?.search?.ok) return;
    sfx(ctx, 'click');
    const env = this.warEnv();
    let handle = null;
    const listos = m.decks.filter((d) => d.state === 'available');   // [web] con uno solo no hay nada que elegir
    const pick = (deck) => {
      handle?.close?.();
      if (c.preview) return;
      ctx.router.go('online', { direct: { kind: 'war', origin: 'clan', deck, cid: c.cid, code: this.warCode() } });
    };
    if (listos.length === 1) { pick(listos[0].index); return; }
    const body = h('div.cw-pick', {},
      h('p', {}, 'Puedes jugar 4 batallas al día, con el mazo que quieras. Juegas con los niveles de TUS cartas, contra alguien de otro clan. Toca el mazo con el que quieres jugar.'),
      h('div.cw-pick-list', {}, m.decks.map((d) => deckChip(d, env, { onClick: () => pick(d.index) }))));
    handle = ctx.ui.modal.open({ title: '⚔️ ¿Con qué mazo?', content: body, className: 'cw-pick-modal' });
  },

  /** «Recoger» el cofre de guerra: una vez (la semana se marca y se guarda antes de dar el premio). */
  warClaim(chest, btn) {
    const { ctx } = this;
    if (!chest || this.clan?.preview) return;
    if (btn) btn.disabled = true;
    const r = ctx.clanWar.claim(chest.wk, chest.rank, { bonusPct: chest.bonusPct || 0, league: chest.league || null });
    if (r?.ok) {
      sfx(ctx, 'reward');
      const lost = (r.granted?.convertedChests || []).length;
      ctx.ui.modal.alert('🎁 Cofre de guerra', `¡Premio para ti! ${rewardText(r.reward, ctx.content)}.${r.reward?.chest ? (lost ? ' Tus huecos de cofres estaban llenos: el cofre se ha cambiado por monedas.' : ' El cofre te espera en Cofres.') : ''}`);
    } else this.toast('Ese cofre ya lo habías recogido.', '🎁');
    try { ctx.bus.emit('clan:badges', {}); } catch { /* nada */ }
    if (this.state === 'noclan') this.loadNoClanWar(); else this.loadWar({ force: true });
  },

  /** Solo pruebas de maquetación: el marco del clan con la pestaña Guerra pintada desde un modelo, sin red. */
  renderWarPreview(model) {
    this.setState('clan');
    memory.tab = 'war';
    const mine = (model.standings || []).find((x) => x.cid === model.cid) || {};
    this.clan = { cid: model.cid, preview: true, meta: { name: mine.name || 'Mi clan', badge: mine.badge || 'b01', type: 'open' }, members: {}, requests: {}, chat: [], joinReqs: [], mode: 'quick', muted: false,
      me: null, war: model, roster: model.roster || [] };
    this.renderClanFrame();
    if (model.openLeagues) this.openLeagues();
  },

  // ---------------------------------------------------------------- ⚔️ Amistosa
  /** Reta a un compañero del clan en línea a una amistosa: se elige la modalidad y la pantalla Online envía el reto. */
  friendlyChallenge(m) {
    const { ctx } = this;
    sfx(ctx, 'click');
    let deck = [];
    try { deck = ctx.decks?.getActive?.() || []; } catch { deck = []; }
    const problem = onlineDeckProblem(ctx.content, deck);
    if (problem) { this.toast(`${problem} Prepáralo en Mazos.`, '🃏', 'warn', 3500); return; }
    const body = h('div.ol-kind.cl-friendly-pick', {},
      avatarEl(ctx.content, m.av, 'ol-avatar.ol-avatar-big'),
      h('p', {}, 'Amistosa contra ', h('b', {}, m.nick), '. ¿A qué jugáis?'),
      h('p.ol-kind-line.is-friendly', {}, '🤝 Amistosa: no se ganan ni se pierden trofeos.'));
    ctx.ui.modal.open({ title: '⚔️ Amistosa', content: body, className: 'cl-friendly-modal',
      onClose: (v) => {
        if (!this.alive || (v !== 'classic' && v !== 'touchdown')) return;
        ctx.router.go('online', { direct: { kind: 'challenge', origin: 'clan', mode: v, rival: { uid: m.uid, nick: m.nick, avatar: m.av || null } } });
      },
      actions: [{ label: '🏈 Touchdown', value: 'touchdown', className: 'cl-friendly-td' }, { label: '🏰 Clásico', primary: true, value: 'classic', className: 'cl-friendly-classic' }] });
  },

  /** Reto recibido estando en el clan: ventana con el tipo de partida; aceptar lleva a la partida (pantalla Online). */
  onChallenges(list) {
    const { ctx } = this;
    const session = currentOnlineSession();
    if (!this.alive || !session || this.challengeModalFor) return;
    // Los retos de Competitivo Online (x.league) solo se contestan en la sala de la clase: aquí se ignoran.
    const c = (list || []).find((x) => x && !x.league && x.v === session.version && (x.mode === 'classic' || x.mode === 'touchdown'));
    if (!c) return;
    this.challengeModalFor = c.fromUid;
    sfx(ctx, 'unlock');
    let answered = false;
    const answer = async (accept) => {
      if (answered) return; answered = true;
      let deck = [];
      try { deck = ctx.decks?.getActive?.() || []; } catch { deck = []; }
      // Reto de Elección: no hace falta un mazo válido (las cartas se eligen antes de la partida).
      const problem = c.draft === true ? null : onlineDeckProblem(ctx.content, deck);
      try {
        const m = await session.answerChallenge(c.fromUid, accept && !problem, c.mode, { friendly: c.friendly, draft: c.draft === true, code: c.code });
        if (accept && m && this.alive) {
          ctx.router.go('online', { direct: { kind: 'match', origin: 'clan', mode: c.mode, match: m, rival: { uid: c.fromUid, nick: c.nick, avatar: c.avatar || null } } });
          return;
        }
        if (accept && problem) this.toast(`${problem} Prepáralo en Mazos.`, '🃏', 'warn', 3500);
      } catch { /* nada */ }
      this.challengeModalFor = null;
    };
    const handle = ctx.ui.modal.open({ title: '⚔️ ¡Te han retado!', content: challengeBody(ctx, c), className: 'ol-challenge-modal.cl-challenge-modal',
      onClose: (v) => answer(v === 'yes'),
      actions: [{ label: 'Ahora no', value: 'no' }, { label: '✔ Aceptar', primary: true, value: 'yes' }] });
    this.closeChallengeModal = () => { if (!answered) { try { handle?.close?.('no'); } catch { answer(false); } } };
    this.later(() => this.closeChallengeModal?.(), Math.max(10, ctx.content.online?.matchmaking?.challengeSec || 30) * 1000);
  },

  async answerJoin(r, accept, btn) {
    const { ctx } = this;
    if (this.busy) return;
    this.busy = true; if (btn) btn.disabled = true;
    sfx(ctx, 'click');
    try {
      await this.svc.answerRequest(this.clan.cid, r.uid, accept);
      this.toast(accept ? `¡${r.nick} ya está en el clan!` : 'Solicitud rechazada', accept ? '🛡️' : '📩', accept ? 'success' : 'info');
    } catch (e) { sfx(ctx, 'error'); this.toast(e?.message || 'No se pudo.', '⚠️', 'warn', 3200); if (btn) btn.disabled = false; }
    finally { this.busy = false; }
  },

  async openInvite() {
    const { ctx } = this;
    const c = this.clan;
    const box = h('div.cl-invite-list', {}, h('p.ol-dim', {}, 'Buscando compañeros sin clan…'));
    ctx.ui.modal.open({ title: '➕ Invitar compañeros', content: h('div', {}, h('p.ol-dim', {}, 'Compañeros de tu clase que han entrado en el juego y no están en ningún clan.'), box), className: 'cl-invite-modal' });
    let list = [];
    try { list = await this.svc.listInvitablePlayers({ days: 30 }); } catch (e) { box.replaceChildren(h('p.ol-error-text', {}, e?.message || 'No se pudo leer la lista.')); return; }
    if (!list.length) { box.replaceChildren(h('p.cl-empty-line', {}, 'Ahora mismo no hay compañeros sin clan.')); return; }
    const invited = await Promise.all(list.map((p) => this.svc.isInvited(c.cid, p.uid).catch(() => false)));
    box.replaceChildren(...list.map((p, i) => {
      const btn = h(`button.btn.btn-small${invited[i] ? '' : '.btn-blue'}.cl-do-invite`, { disabled: invited[i], onclick: async () => {
        sfx(ctx, 'click'); btn.disabled = true;
        try { await this.svc.invite(c.cid, p.uid); btn.textContent = 'Invitado'; btn.classList.remove('btn-blue'); this.toast(`Invitación enviada a ${p.nick}`, '📩', 'success'); }
        catch (e) { btn.disabled = false; this.toast(e?.message || 'No se pudo invitar.', '⚠️', 'warn', 3200); }
      } }, invited[i] ? 'Invitado' : 'Invitar');
      return h('div.cl-member', { dataset: { uid: p.uid } }, avatarEl(ctx.content, p.av),
        h('div.cl-member-info', {}, h('b.cl-member-nick', {}, p.nick || '¿?'), h('small', {}, `🏆 ${fmt(p.tr)}`)), btn);
    }));
  },

  memberMenu(m, acts, leaderInactive) {
    const { ctx } = this;
    sfx(ctx, 'tap');
    const now = this.svc.serverNow();
    const body = h('div.cl-member-card', {},
      h('div.cl-member-card-head', {}, avatarEl(ctx.content, m.av, 'ol-avatar.ol-avatar-big'),
        h('div', {}, h('h3', {}, m.nick), h(`span.cl-role.r${m.r}`, {}, ROLE_LABEL[m.r]))),
      h('p', {}, `🏆 ${fmt(m.tr)} trofeos`),
      h('p', {}, `🎁 Donadas esta semana: ${weeklyDonations(m, now)}`),
      h('p', {}, `🕒 ${lastSeenLabel(m.at, now, ctx.content)}`),
      acts.length ? h('div.cl-acts', {}, acts.map((a) => h(`button.btn${a.action === 'kick' ? '.btn-red' : '.btn-blue'}.cl-act`, { dataset: { act: a.action, rank: a.rank ? String(a.rank) : '' },
        onclick: () => this.memberAction(m, a, handle) }, a.label))) : null);
    void leaderInactive;
    const handle = ctx.ui.modal.open({ title: m.nick, content: body, className: 'cl-member-modal' });
  },

  async memberAction(m, a, handle) {
    const { ctx } = this;
    const cid = this.clan.cid;
    const confirmText = a.action === 'kick' ? `¿Expulsar a ${m.nick} del clan?`
      : a.action === 'passLeadership' ? `¿Hacer líder a ${m.nick}? Tú pasarás a ser Colíder.`
        : a.action === 'takeLeadership' ? `¿Quieres ser el líder? ${m.nick} pasará a ser Colíder.`
          : `¿${a.label} a ${m.nick}?`;
    const ok = await ctx.ui.modal.confirm(a.label, confirmText, { okLabel: 'Sí', cancelLabel: 'Cancelar' });
    if (!ok || !this.alive) return;
    try {
      if (a.action === 'kick') await this.svc.kick(cid, m.uid);
      else if (a.action === 'setRank') await this.svc.setRank(cid, m.uid, a.rank);
      else if (a.action === 'passLeadership') await this.svc.passLeadership(cid, m.uid);
      else if (a.action === 'takeLeadership') await this.svc.takeLeadership(cid);
      handle?.close?.();
      sfx(ctx, 'correct');
      this.toast('¡Hecho!', '✔', 'success');
    } catch (e) { sfx(ctx, 'error'); this.toast(e?.message || 'No se pudo.', '⚠️', 'warn', 3200); }
  },

  // ---------------------------------------------------------------- ℹ️ Info
  renderInfoTab() {
    const { ctx } = this;
    const c = this.clan;
    const meta = c.meta;
    if (!meta) { this.bodyEl.replaceChildren(h('p.ol-dim', {}, 'Cargando…')); return; }
    const rank = this.myRank();
    const created = Number(meta.createdAt) ? new Date(meta.createdAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    this.bodyEl.replaceChildren(h('div.cl-tab-scroll', {},
      h('div.cl-section.cl-info', {},
        h('h3', {}, meta.name),
        h('div.cl-info-grid', {},
          h('span', {}, 'Tipo'), h('b.cl-info-type', {}, `${typeLabel(meta.type)} (${TYPE_HELP[meta.type] || ''})`),
          h('span', {}, 'Trofeos mínimos'), h('b', {}, meta.minTr ? `🏆 ${fmt(meta.minTr)}` : 'Sin mínimo'),
          created ? h('span', {}, 'Creado') : null, created ? h('b', {}, created) : null,
          h('span', {}, 'Tu rol'), h('b.cl-info-role', {}, ROLE_LABEL[rank]),
          c.war?.league?.league ? h('span', {}, 'Liga de guerra') : null,
          c.war?.league?.league ? h('b.cl-info-league', {}, leagueChip(c.war.league.league, { onClick: () => this.openLeagues() }), ` ${pointsWord(c.war.league.points)} de liga`) : null),
        rank >= ROLE.COLEADER ? h('button.btn.btn-blue.cl-edit', { onclick: () => { sfx(ctx, 'click'); this.stopClan(); this.renderForm({ cid: c.cid, ...meta }); } }, '✏️ Editar clan') : null),
      h('div.cl-section', {},
        h('h3', {}, 'Cómo funciona'),
        h('ul.cl-help', {}, ROLE_HELP.map((x) => h('li', {}, h(`span.cl-role.r${x.r}`, {}, ROLE_LABEL[x.r]), ' ', x.text.replace(/^[^:]+: /, ''))),
          h('li', {}, '🃏 Puedes pedir una carta cada 8 horas, y tu pedido dura 8 días. Donar te da monedas y experiencia.'),
          h('li', {}, '⚔️ En la guerra, los puntos de todos se reparten entre los que habéis entrado esa semana. Así un clan pequeño puede ganar a uno grande.'),
          h('li', {}, '💬 Con tu equipo hablas con frases ya hechas. Si algo te molesta, díselo a tu profe.'))),
      h('div.cl-section.cl-leave-box', {},
        h('button.btn.btn-red.cl-leave', { onclick: () => this.leaveFlow() }, '🚪 Salir del clan'),
        rank >= ROLE.LEADER && meta.leader === this.svc.uid
          ? h('button.btn.btn-red.cl-disband', { onclick: () => this.disbandFlow() }, '🗑️ Eliminar el clan') : null,
        rank >= ROLE.LEADER && meta.leader === this.svc.uid
          ? h('p.ol-dim.cl-disband-help', {}, 'Solo el líder puede eliminar el clan. Todos los miembros se quedarán sin clan.') : null)));
  },

  async disbandFlow() {
    const { ctx } = this;
    sfx(ctx, 'click');
    const c = this.clan;
    const name = c.meta?.name || '';
    const others = Object.keys(c.members || {}).filter((u) => u !== this.svc.uid).length;
    const who = others === 0 ? 'Eres el único miembro.' : others === 1 ? 'El otro miembro se quedará sin clan.' : `Los otros ${others} miembros se quedarán sin clan.`;
    const text = `¿Seguro que quieres eliminar «${name}» para siempre? ${who} Se borrarán los mensajes, las peticiones de cartas y los puntos de liga de guerra del clan. Las cartas, las monedas y el progreso de cada uno no se pierden.`;
    const ok = await ctx.ui.modal.confirm('🗑️ Eliminar el clan', text, { peligro: true, okLabel: 'Sí, eliminar', cancelLabel: 'Cancelar' });
    if (!ok || !this.alive) return;
    const ok2 = await ctx.ui.modal.confirm('🗑️ ¿De verdad?', `«${name}» desaparecerá y no se puede deshacer.`, { peligro: true, okLabel: 'Eliminar para siempre', cancelLabel: 'No, mejor no' });
    if (!ok2 || !this.alive) return;
    const cid = c.cid;
    markSelfLeave(cid);
    try {
      await this.svc.disband(cid);
      if (getClanState(ctx).clanId === cid) this.bridge.clearMembership();
      this.toast(`Has eliminado el clan «${name}».`, '🗑️', 'success', 3200);
      this.stopClan();
      this.renderNoClan();
    } catch (e) { markSelfLeave(null); sfx(ctx, 'error'); this.toast(e?.message || 'No se pudo eliminar el clan.', '⚠️', 'warn', 4000); }
  },

  async leaveFlow() {
    const { ctx } = this;
    sfx(ctx, 'click');
    const c = this.clan;
    const myUid = this.svc.uid;
    const others = Object.keys(c.members).filter((u) => u !== myUid).length;
    const isLeader = c.meta?.leader === myUid;
    const succ = isLeader ? pickSuccessor(c.members, myUid) : null;
    const text = leaveConfirmText({ name: c.meta?.name || '', isLeader, others, successorNick: succ ? c.members[succ]?.nick : null });
    const ok = await ctx.ui.modal.confirm('🚪 Salir del clan', text, { peligro: true, okLabel: 'Sí, salir', cancelLabel: 'Cancelar' });
    if (!ok || !this.alive) return;
    const cid = c.cid;
    markSelfLeave(cid);
    try {
      const r = await this.svc.leave(cid);
      if (getClanState(ctx).clanId === cid) this.bridge.clearMembership();
      this.toast(r?.dissolved ? 'Has salido. El clan se ha borrado.' : 'Has salido del clan.', '🚪');
      this.stopClan();
      this.renderNoClan();
    } catch (e) { markSelfLeave(null); sfx(ctx, 'error'); this.toast(e?.message || 'No se pudo salir.', '⚠️', 'warn', 3200); }
  },
};
