// Ventanas modales reutilizables:
//  - Modal.open(scene, {w, h, title}) → {panel, close()} con fondo oscuro que bloquea clics.
//  - Modal.confirm(scene, {title, text, yesText, noText, yesColor, onYes, onNo}) diálogo Sí/No.
//  - Modal.keyboard(scene, {title, value, maxLength, onDone}) teclado en pantalla para escribir
//    (también acepta el teclado físico). Ideal para tabletas sin depender del teclado del sistema.
import { GAME_W, GAME_H, COLORS, FONTS, DEPTHS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import Theme from './Theme.js';
import Panel from './Panel.js';
import Button from './Button.js';

const Modal = {
  open(scene, o = {}) {
    const depth = o.depth ?? DEPTHS.modal;
    const shade = scene.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0b1630, 0.6).setScrollFactor(0).setDepth(depth);
    shade.setInteractive();
    shade.on('pointerdown', (p, lx, ly, ev) => ev && ev.stopPropagation && ev.stopPropagation());
    shade.setAlpha(0);
    scene.tweens.add({ targets: shade, alpha: 1, duration: 200 });
    const panel = new Panel(scene, GAME_W / 2, GAME_H / 2 + (o.title ? 30 : 0), o.w || 820, o.h || 460, { title: o.title, ribbonColor: o.ribbonColor });
    panel.setDepth(depth + 1);
    panel.popIn();
    let closed = false;
    // contador de modales abiertos (TopBar ignora ESC mientras haya alguno)
    scene.__modals = (scene.__modals || 0) + 1;
    const close = (cb) => {
      if (closed) return;
      closed = true;
      scene.__modals = Math.max(0, (scene.__modals || 1) - 1);
      scene.tweens.add({ targets: shade, alpha: 0, duration: 200, onComplete: () => shade.destroy() });
      panel.popOut(cb);
      if (o.onClose) o.onClose();
    };
    return { panel, shade, close };
  },

  confirm(scene, o = {}) {
    const m = Modal.open(scene, { w: o.w || 860, h: o.h || 440, title: o.title || '¿Seguro?', ribbonColor: o.ribbonColor ?? COLORS.bad });
    const { panel } = m;
    if (o.icon && scene.textures.exists(o.icon)) {
      const ic = scene.add.image(0, -100, o.icon);
      ic.setScale(110 / Math.max(ic.width, ic.height));
      panel.add(ic);
    }
    panel.add(Theme.text(scene, 0, o.icon ? 10 : -40, o.text || '', { size: 34, color: '#5D3A1A', wrap: 720 }));
    const yes = new Button(scene, 180, 140, {
      text: o.yesText || 'Sí',
      width: 300,
      height: 96,
      color: o.yesColor || 'bad',
      fontSize: 36,
      onClick: () => m.close(() => o.onYes && o.onYes()),
    });
    const no = new Button(scene, -180, 140, {
      text: o.noText || 'No',
      width: 300,
      height: 96,
      color: 'ok',
      fontSize: 36,
      onClick: () => m.close(() => o.onNo && o.onNo()),
    });
    panel.add(yes);
    panel.add(no);
    yes.setScrollFactor(0);
    no.setScrollFactor(0);
    return m;
  },

  keyboard(scene, o = {}) {
    const maxLength = o.maxLength || 12;
    // el nombre por defecto no se conserva: así el niño empieza a escribir desde cero
    let value = String(o.value && o.value !== 'Jugador' ? o.value : '').slice(0, maxLength);
    const m = Modal.open(scene, { w: 1240, h: 700, title: o.title || 'Escribe tu nombre', ribbonColor: COLORS.blue });
    const { panel } = m;
    // campo de texto
    const field = scene.add.graphics();
    field.fillStyle(COLORS.border, 1).fillRoundedRect(-404, -284, 808, 98, 24);
    field.fillStyle(0xffffff, 1).fillRoundedRect(-400, -280, 800, 90, 20);
    panel.add(field);
    const txt = Theme.text(scene, 0, -236, '', { size: 52, style: 'heading' });
    panel.add(txt);
    const caret = scene.add.rectangle(0, -236, 5, 56, COLORS.primary);
    panel.add(caret);
    scene.tweens.add({ targets: caret, alpha: 0, duration: 450, yoyo: true, repeat: -1 });
    const refresh = () => {
      txt.setText(value || ' ');
      caret.x = value ? txt.width / 2 + 8 : 0;
    };
    refresh();

    const type = (ch) => {
      if (value.length >= maxLength) {
        scene.tweens.add({ targets: txt, x: 8, duration: 50, yoyo: true, repeat: 2 });
        return;
      }
      // primera letra en mayúscula, el resto en minúscula (más natural para un nombre)
      const prevSpace = !value.length || value.endsWith(' ');
      value += prevSpace ? ch.toUpperCase() : ch.toLowerCase();
      refresh();
    };
    const back = () => {
      value = value.slice(0, -1);
      refresh();
    };
    const done = () => {
      const v = value.trim();
      if (scene.input.keyboard) scene.input.keyboard.off('keydown', onKey);
      m.close(() => o.onDone && o.onDone(v));
    };

    // teclas (distribución española con Ñ)
    const rows = ['QWERTYUIOP', 'ASDFGHJKLÑ', 'ZXCVBNM'];
    const kw = 98,
      kh = 84,
      gap = 12;
    rows.forEach((row, r) => {
      const n = row.length;
      const total = n * kw + (n - 1) * gap;
      [...row].forEach((ch, i) => {
        const b = new Button(scene, -total / 2 + kw / 2 + i * (kw + gap), -110 + r * (kh + 16), {
          text: ch,
          width: kw,
          height: kh,
          color: 'blue',
          fontSize: 40,
          onClick: () => type(ch),
        });
        panel.add(b);
      });
    });
    const by = -110 + 3 * (kh + 16) + 20;
    const keys = [
      new Button(scene, -360, by, { text: 'Borrar', width: 260, height: 90, color: 'bad', fontSize: 34, onClick: back }),
      new Button(scene, 0, by, { text: 'Espacio', width: 360, height: 90, color: 'grey', fontSize: 34, onClick: () => value && !value.endsWith(' ') && type(' ') }),
      new Button(scene, 360, by, { text: 'Listo', width: 260, height: 90, color: 'ok', fontSize: 38, onClick: done }),
    ];
    keys.forEach((k) => panel.add(k));
    panel.list.forEach((c) => c.setScrollFactor && c.setScrollFactor(0));

    // teclado físico
    const onKey = (ev) => {
      if (ev.key === 'Backspace') back();
      else if (ev.key === 'Enter') done();
      else if (ev.key === 'Escape') {
        if (scene.input.keyboard) scene.input.keyboard.off('keydown', onKey);
        m.close();
      } else if (ev.key.length === 1 && /[a-zA-ZñÑáéíóúÁÉÍÓÚüÜ0-9 ]/.test(ev.key)) {
        if (ev.key === ' ' && (!value || value.endsWith(' '))) return;
        type(ev.key);
      }
    };
    if (scene.input.keyboard) scene.input.keyboard.on('keydown', onKey);
    AudioManager.play('click');
    return m;
  },
};

export default Modal;
export { Modal };
