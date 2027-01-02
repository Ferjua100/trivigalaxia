// TriviGalaxia — lo del clan de la clase que llega estés donde estés (docs/CLAN.md §16.2). Lo arranca online/global.js.
//
//   clan_dot { groupId }        algo nuevo: se enciende el punto del escudo. Sin contenido ni motivo
//   clan_out { groupId, what }  ya no puedes con eso. 'clan': el escudo se va y, si su pantalla está abierta, se cierra (views/clan.js)
//   class_approved { clan }     tu profe ha dicho que eres de la clase: el punto y, si los mensajes están apagados (si no, ya lo dice online/cruci-global.js), una frase
import { ws } from '/js/core/ws.js';
import { dropClan, myClans, setDot } from '/js/core/clan.js';
import { session } from '/js/core/session.js';
import { router } from '/js/core/router.js';
import { toast } from '/js/ui/toast.js';
import { busyPlaying } from './global.js';

export function initClan() {
  ws.on('clan_dot', ({ groupId }) => { if (myClans().some((c) => c.groupId === groupId)) setDot(groupId, true); else if (session.authed) session.refresh(); });      // el primero: acaba de nacer
  ws.on('clan_out', ({ groupId, what }) => { if (what === 'clan') dropClan(groupId); });
  ws.on('class_approved', (m) => { 
    if (!m.clan) return;
    setDot(m.groupId, true);
    if (m.messages === false && !busyPlaying() && router.current?.name !== 'clan') toast(`Tu profe ha dicho que eres de ${m.groupName}. Ya puedes entrar en el clan de la clase.`, { type: 'success', icon: 'clase', id: 'clan-visto', duration: 8000, action: { label: 'Ver mi clan', onClick: () => router.navigate('/clan') } });
  });
}
