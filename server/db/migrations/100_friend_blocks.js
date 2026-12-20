// Área economía/meta (amigos): a quién ha silenciado cada jugador. Un rechazo silencia las nuevas
// solicitudes de ese jugador durante 30 días; un bloqueo, para siempre (hasta desbloquear).
// Las solicitudes silenciadas se guardan en `friends` con status 'hidden': quien la envía la ve como
// pendiente, pero a quien la recibe no le llega ni aparece en su lista (ver services/friends.js).
export const sql = `
CREATE TABLE friend_blocks (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,  -- quien silencia
  other_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,  -- a quien silencia
  kind       TEXT    NOT NULL CHECK (kind IN ('rejected', 'blocked')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, other_id),
  CHECK (user_id <> other_id)
) WITHOUT ROWID;
CREATE INDEX idx_friend_blocks_other ON friend_blocks (other_id, kind);
`;
