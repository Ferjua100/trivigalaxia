// TriviGalaxia — el chat del clan en su propia pantalla (#/clan/chat, docs/CLAN.md §18). Lo de dentro es chat-panel.js, el mismo que va al lado del escudo en el ordenador.
import { h } from '/js/core/dom.js';
import { Button, EmptyState } from '/js/ui/index.js';
import { Cabecera, onWide, wide } from './comun.js';
import { ChatPanel } from './chat-panel.js';

export default async function chat(env) {
  const { ctx, clan, reload } = env, panel = await ChatPanel(env), off = onWide(reload);
  const head = [Cabecera(env, '/clan/chat')].flat();
  if (!wide() && panel?.dots) head[0].append(panel.dots);
  return { el: h('div.clan-hoja.clan-hoja--chat', head, panel?.el ?? EmptyState({ kind: 'amigos', title: 'El chat está apagado', text: `${clan.teacher} no lo tiene encendido. Las misiones sí.`, action: Button({ label: 'Ver las misiones', icon: 'misiones', onClick: () => ctx.navigate('/clan/misiones') }) })),
    onShow: () => panel?.onShow?.(), destroy: () => { off(); panel?.destroy(); } };
}
