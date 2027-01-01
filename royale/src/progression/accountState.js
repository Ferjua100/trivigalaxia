// Cuentas (design/accounts/ARCHITECTURE.md §12): lo único que la cuenta deja DENTRO del guardado es informativo: con qué
// apodo se guardó por última vez. La cuenta activa, las revisiones y las copias viven fuera (son del dispositivo). Puro.
export function defaultAccountState() { return { nick: null, since: null }; }

/** Normaliza save.account sin perder nada (idempotente). */
export function normalizeAccountState(a) {
  const src = a && typeof a === 'object' ? a : {};
  return {
    ...src,
    nick: typeof src.nick === 'string' && src.nick ? src.nick.slice(0, 12) : null,
    since: Number.isFinite(Number(src.since)) && Number(src.since) > 0 ? Number(src.since) : null,
  };
}
