// TriviGalaxia — lo del clan de la clase que llega estés donde estés (docs/CLAN.md §16.2). Lo arranca online/global.js.
//
//   clan_dot { groupId }        algo nuevo: se enciende el punto del escudo. Sin contenido ni motivo
//   clan_out { groupId, what }  ya no puedes con eso. 'clan': el escudo se va y, si su pantalla está abierta, se cierra (views/clan.js)
//   class_approved { clan }     tu profe ha dicho que eres de la clase: el punto y, si los mensajes están apagados (si no, ya lo dice online/cruci-global.js), una frase
//
//   clan_alert { groupId, kind, urgent }   al profe: hay algo del chat que mirar. El número del menú y, si corre prisa, un aviso sin nombres
//
//   avisarAMiClan({ ctx, code })   el botón de las salas de espera: pone la tarjeta de esa sala en el chat (§11). null si no hay clan; si su chat no está para esta persona, no se ve
import { h } from '/js/core/dom.js';
import { ws } from '/js/core/ws.js';
import { currentClan, dropClan, myClans, setDot } from '/js/core/clan.js';
import { session } from '/js/core/session.js';
import { router } from '/js/core/router.js';
import { Button } from '/js/ui/button.js';
import { toast } from '/js/ui/toast.js';
import { busyPlaying } from './global.js';

export function initClan() {
  ws.on('clan_dot', ({ groupId }) => { if (myClans().some((c) => c.groupId === groupId)) setDot(groupId, true); else if (session.authed) session.refresh(); });      // el primero: acaba de nacer
  ws.on('clan_out', ({ groupId, what }) => { if (what === 'clan') dropClan(groupId); });
  ws.on('clan_alert', ({ groupId, urgent }) => {
    if (!session.authed || !session.me?.isTeacher) return;
    session.refresh();
    if (!urgent || (router.current?.name === 'mis-clases' && String(router.current.params?.id) === String(groupId))) return;      // la propia clase lo enseña
    toast('Hay algo en el chat de una de tus clases. Míralo hoy.', { type: 'info', icon: 'clase', id: 'clan-profe', sound: 'notify', duration: 12_000, action: { label: 'Verlo', onClick: () => router.navigate(`/mis-clases/${groupId}`, { query: { ver: 'clan' } }) } });
  });
  ws.on('class_approved', (m) => {
    if (!m.clan) return;
    setDot(m.groupId, true);
    if (m.messages === false && !busyPlaying() && router.current?.name !== 'clan') toast(`Tu profe ha dicho que eres de ${m.groupName}. Ya puedes entrar en el clan de la clase.`, { type: 'success', icon: 'clase', id: 'clan-visto', duration: 8000, action: { label: 'Ver mi clan', onClick: () => router.navigate('/clan') } });
  });
}

export function avisarAMiClan({ ctx, code }) {
  const clan = currentClan();
  if (!clan) return null;
  const btn = Button({ label: 'Avisar a mi clan', icon: 'escudo', size: 'sm', variant: 'info', dataset: { act: 'avisar-clan' }, onClick: async () => {
    const { tellClan } = await import('./clan-say.js');
    try {
      await tellClan(clan.groupId, code);
      if (btn.isConnected) { btn.setLabel('¡Avisado!'); btn.setDisabled(true); }
      toast('Tu clan ya lo sabe.', { type: 'success', icon: 'check', id: 'clan-aviso' });
    } catch (e) { toast(e.code === 'clan_closed' ? 'El chat de tu clan está cerrado ahora.' : e.message, { type: 'info', id: 'clan-aviso' }); }
  } });
  const box = h('span.clan-avisar', { hidden: true }, btn);
  ctx.api.get(`/clan/${clan.groupId}`, { signal: ctx.signal }).then(({ clan: { gate, chat } }) => { box.hidden = gate !== null || chat !== null; }, () => { /* sin conexión, o ya no está: no sale */ });
  return box;
}
