// Base (rendimiento): índices para las claves foráneas hacia users que no tenían ninguno. Con
// foreign_keys=ON, borrar una cuenta (ON DELETE CASCADE / SET NULL) recorría ENTERAS friends,
// online_matches y daily_challenge_scores, y contar las solicitudes de amistad pendientes de alguien
// (services/friends.js, countOutgoing) recorría friends en cada solicitud. Todo es síncrono: con
// decenas de miles de cuentas, el servidor entero se paraba medio segundo en cada borrado.
export const sql = `
CREATE INDEX IF NOT EXISTS idx_friends_requested_by ON friends (requested_by, status);
CREATE INDEX IF NOT EXISTS idx_online_matches_host ON online_matches (host_user_id);
CREATE INDEX IF NOT EXISTS idx_daily_challenge_user ON daily_challenge_scores (user_id);
`;
