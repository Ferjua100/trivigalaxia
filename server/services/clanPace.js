// El ritmo del chat del clan (docs/CLAN.md §10), en memoria: lo que ha mandado cada persona en los últimos minutos. Si el servidor se reinicia se empieza de cero, y
// no pasa nada: el tope del día se cuenta en la base. El historial no está aquí.
import { CLAN } from '../../shared/clan.js';

const RULES = CLAN.chat, KEEP_MS = 600_000;

/** @param {{ now: () => number }} ctx */
export default function createClanPaceService(ctx) {
  /** `${clase} ${persona}` → [{ at, kind, key, greeting }], de viejo a nuevo */
  const sent = new Map();
  /** persona → [{ text, at }]: lo suyo escrito, en cualquier clase (para lo que se reparte entre varios mensajes) */
  const texts = new Map();
  /** `${persona} ${cid}` → { id, at } */
  const cids = new Map();

  const fresh = (list, ms = KEEP_MS) => (list ?? []).filter((one) => ctx.now() - one.at < ms);
  const mine = (groupId, userId, ms) => fresh(sent.get(`${groupId} ${userId}`), ms);
  /** Cuántas personas han escrito en la clase en los 2 últimos minutos. Los saludos no cuentan, porque en la pantalla se juntan. */
  function writers(groupId) {
    let n = 0;
    for (const [key, list] of sent) if (key.startsWith(`${groupId} `) && fresh(list, RULES.gap.windowMs).some((one) => !one.greeting)) n++;
    return n;
  }

  /** Lo que tiene que esperar para escribir, en ms. 0: ya puede. Con mucha gente, más: así el chat se puede leer. */
  function wait(groupId, userId, kind = null) {
    const now = ctx.now(), list = mine(groupId, userId), last = list.at(-1);
    if (!last) return 0;
    const gap = Math.min(RULES.gap.max, Math.max(RULES.gap.min, writers(groupId) * RULES.gap.perWriter)), until = [last.at + gap];
    const full = (some, { n, ms }) => { const used = some.filter((one) => now - one.at < ms); if (used.length >= n) until.push(used.at(-n).at + ms); };
    full(list, RULES.burst);
    if (kind === 'emote') full(list.filter((one) => one.kind === 'emote'), RULES.emotes);
    if (kind === 'game') full(list.filter((one) => one.kind === 'game'), RULES.card);
    return Math.max(0, Math.max(...until) - now);
  }
  /** ¿Lo acaba de mandar? Un saludo, el mismo, una vez cada 10 minutos. */
  const repeated = (groupId, userId, key, greeting) => mine(groupId, userId, greeting ? RULES.greetingMs : RULES.sameMs).some((one) => one.key === key);

  function add(groupId, userId, { kind, key, greeting = false, text = null }) {
    const at = ctx.now(), id = `${groupId} ${userId}`;
    sent.set(id, [...fresh(sent.get(id)), { at, kind, key, greeting }]);
    if (text !== null) texts.set(userId, [...recent(userId), { text, at }]);
  }
  const recent = (userId) => fresh(texts.get(userId), 5 * 60_000);

  return {
    wait, repeated, add, recent, writers,
    /** El mensaje que ya se guardó con ese `cid`: un reintento no lo duplica. */
    byCid: (userId, cid) => cids.get(`${userId} ${cid}`)?.id ?? null,
    setCid: (userId, cid, id) => { cids.set(`${userId} ${cid}`, { id, at: ctx.now() }); },
    /** Fuera lo viejo, para que la memoria no crezca. Lo llama el reloj del chat. */
    sweep() {
      for (const map of [sent, texts]) for (const [key, list] of map) { const left = fresh(list); if (left.length) map.set(key, left); else map.delete(key); }
      for (const [key, { at }] of cids) if (ctx.now() - at >= KEEP_MS) cids.delete(key);
    },
    size: () => sent.size + texts.size + cids.size,
  };
}
