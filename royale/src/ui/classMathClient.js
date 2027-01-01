// Ajustes de matemáticas de la CLASE en el dispositivo del alumno (design/math_class/SPEC.md §5.2). Sin pantalla propia:
// descarga classMath/<código de la clase> y lo guarda en la caché de la partida (ctx.math.setClassMath), que el motor aplica
// con prioridad sobre los ajustes del ordenador. Nunca bloquea ni enseña errores: sin Online, sin clase, sin red o con
// reglas antiguas se sigue con la caché o con los ajustes del ordenador.
//   - Al arrancar (2 s después de app:ready) con Online configurado y clase: lee una vez.
//       · Con cuenta (su cliente ya está conectado) o si la sesión de Online ya estaba abierta: ESCUCHA los cambios en vivo.
//       · Invitado sin sesión abierta: conecta, lee UNA vez y CIERRA la sesión si nadie más la ha pedido entretanto (los
//         invitados no ocupan una conexión fuera de Online: el plan gratuito admite 100 a la vez).
//   - Cada minuto mira (sin red) si cambió la clase del dispositivo (lectura inmediata), si el niño ha abierto Online (se
//     escucha en vivo con esa sesión, sin conexión nueva) o si han pasado 10 min sin escuchar (lee otra vez).
import { onlineConfigInfo, connectOnline, currentOnlineSession, closeOnlineSession, onlineSessionUses, onlineSessionIsAccount } from './onlineClient.js';
import { readClassMath, watchClassMath } from '../net/classMathService.js';
import { deviceClassCode } from '../math/classMathCache.js';

export const CLASS_MATH_REFRESH_MS = 10 * 60 * 1000;
const TICK_MS = 60 * 1000;
const st = { code: null, lastAt: 0, watch: null, busy: false, timer: null, installed: null };

const apply = (ctx, code, raw) => {
  try { if (deviceClassCode(ctx.store.get()) === code) ctx.math?.setClassMath?.(code, raw); } catch { /* nada */ }
};
const stopWatch = () => { try { st.watch?.off?.(); } catch { /* nada */ } st.watch = null; };

/** Lee (y escucha si se puede) los ajustes de la clase del dispositivo. Devuelve 'ok' | 'noclass' | 'noconfig' | código de error. */
export async function refreshClassMath(ctx) {
  const code = deviceClassCode(ctx.store.get());
  if (!code) { stopWatch(); st.code = null; return 'noclass'; }
  if (!onlineConfigInfo(ctx).config) return 'noconfig';
  if (st.busy) return 'busy';
  st.busy = true;
  let once = null;   // invitado sin sesión abierta: { session, uses } para cerrarla después de leer
  try {
    const hadSession = !!currentOnlineSession();
    const session = await connectOnline(ctx);
    if (!hadSession && !onlineSessionIsAccount()) once = { session, uses: onlineSessionUses() };
    const fb = session.fb;
    const { raw } = await readClassMath(fb, code);
    st.code = code; st.lastAt = Date.now();
    apply(ctx, code, raw);
    if (once) { stopWatch(); return 'ok'; }
    if (!st.watch || st.watch.code !== code || st.watch.fb !== fb) {
      stopWatch();
      const off = watchClassMath(fb, code, ({ raw: r }) => { st.lastAt = Date.now(); apply(ctx, code, r); }, () => stopWatch());
      st.watch = { code, fb, session, off };
    }
    return 'ok';
  } catch (e) {
    st.lastAt = Date.now();   // reintento en el siguiente ciclo de 10 min (o al cambiar de clase)
    return e?.code || 'error';
  } finally {
    st.busy = false;
    // Solo se cierra si sigue siendo la misma sesión y nadie más la ha pedido (p. ej. el niño ha abierto Online mientras).
    if (once && currentOnlineSession() === once.session && onlineSessionUses() === once.uses) closeOnlineSession().catch(() => {});
  }
}

/** Revisión periódica sin red: ¿cambió la clase? ¿se cerró la sesión que escuchaba? ¿toca volver a leer? */
export function classMathTick(ctx, now = Date.now()) {
  const code = deviceClassCode(ctx.store.get());
  if (st.watch && (st.watch.code !== code || currentOnlineSession() !== st.watch.session)) stopWatch();
  if (!code) { st.code = null; return null; }
  if (code !== st.code) return refreshClassMath(ctx);
  // El niño ha abierto Online (sesión ya conectada): se escucha en vivo con ella, sin conexión nueva.
  if (!st.watch && !st.busy && currentOnlineSession()?.fb?.uid && now - st.lastAt >= TICK_MS) return refreshClassMath(ctx);
  if (!st.watch && now - st.lastAt >= CLASS_MATH_REFRESH_MS) return refreshClassMath(ctx);
  return null;
}

/** Instala la sincronización (una vez por ctx). */
export function installClassMath(ctx, { delayMs = 2000 } = {}) {
  return;   // [web] lo que pone su profe ya viene con la partida (casa/juego/accountClient.js): no se abre una conexión para eso
  if (st.installed === ctx) return;
  st.installed = ctx;
  const start = () => setTimeout(() => {
    refreshClassMath(ctx).catch(() => {});
    if (!st.timer) st.timer = setInterval(() => { try { classMathTick(ctx)?.catch?.(() => {}); } catch { /* nada */ } }, TICK_MS);
  }, delayMs);
  ctx.bus?.on?.('app:ready', start);
  // Al entrar en una clase (código de invitado nuevo o cuenta en otra clase) se lee enseguida, sin esperar al minuto.
  let pend = null; let tried = null;
  ctx.bus?.on?.('state:changed', () => {
    if (pend) return;
    let code = null;
    try { code = deviceClassCode(ctx.store.get()); } catch { return; }
    if (!code || code === st.code || code === tried) return;
    pend = setTimeout(() => { pend = null; tried = code; refreshClassMath(ctx).catch(() => {}); }, 500);
  });
}

/** Aviso del niño (§5.5): texto para enseñar UNA vez (o null) y lo marca como visto. Nunca en batalla: lo llama el Inicio. */
export function takeClassMathNotice(ctx) {
  try {
    const n = ctx.math?.pendingClassNotice?.();
    if (!n) return null;
    ctx.math.markClassNoticeSeen(n.seen);
    return n.text || null;
  } catch { return null; }
}

/** Para pruebas: estado interno (código escuchado, si hay escucha en vivo). */
export function classMathClientInfo() { return { code: st.code, live: !!st.watch, lastAt: st.lastAt }; }
