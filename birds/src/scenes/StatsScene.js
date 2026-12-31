// Escena 'Stats' — "Modo profesor": panel de estadísticas para docentes y familias, con el
// mismo estilo amable del juego. Tres pestañas:
//   Resumen   → tarjetas (multiplicaciones, % acierto, tiempo medio, tablas dominadas, días),
//               mapa de calor 12×12 (fila a × columna b, color = % de acierto, gris = sin intentar)
//               y las 10 multiplicaciones más difíciles.
//   Tablas    → barra de acierto por tabla, cobertura de hechos, tiempo medio e insignia de dominio.
//   Evolución → gráfica de líneas por día (% de acierto y tiempo medio) + sesiones recientes.
// Botón "Exportar CSV" (stats/CsvExport.js). Todos los datos salen de StatsTracker (solo lectura).

import { GAME_W, GAME_H, COLORS, FONTS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import Theme from '../ui/Theme.js';
import Button from '../ui/Button.js';
import Toast from '../ui/Toast.js';
import TopBar from '../ui/TopBar.js';
import Transitions from '../ui/Transitions.js';
import StatsTracker, { MASTERY, accuracyColor, fmtPct, fmtSeconds, modeLabel } from '../stats/StatsTracker.js';
import { downloadCsv } from '../stats/CsvExport.js';

const BROWN = '#5D3A1A';
const SOFT = '#8A5A2B';
const AREA = { x: 110, y: 215, w: GAME_W - 220, h: 665 }; // zona de contenido (panel crema)

const txt = (scene, x, y, str, size = 26, color = BROWN, o = {}) =>
  scene.add.text(x, y, str, { fontFamily: o.title ? FONTS.title : FONTS.body, fontStyle: 'bold', fontSize: `${size}px`, color, ...o.style }).setOrigin(o.ox ?? 0.5, o.oy ?? 0.5);

// encoge un texto (escala) si no cabe en el ancho dado; nunca lo agranda
const fitW = (t, maxW) => {
  if (t.width > maxW) t.setScale(maxW / t.width);
  return t;
};

function fitIcon(img, size) {
  img.setScale(size / Math.max(img.width || 1, img.height || 1));
  return img;
}

export default class StatsScene extends Phaser.Scene {
  constructor() {
    super('Stats');
  }

  init(data = {}) {
    this.tab = ['resumen', 'tablas', 'evolucion'].includes(data.tab) ? data.tab : 'resumen';
    this.backTo = typeof data.back === 'string' ? data.back : 'Menu'; // 4.0 (menú): se abre también desde Ajustes
  }

  create() {
    this.drawBackground();
    new TopBar(this, { title: 'Estadísticas', back: this.backTo });
    this.makeTeacherBadge();

    this.exportBtn = new Button(this, GAME_W - 200, 66, {
      text: 'Exportar CSV',
      width: 330,
      height: 90,
      color: 'ok',
      icon: 'icon_chest',
      iconSize: 56,
      fontSize: 32,
      onClick: () => this.exportCsv(),
    });

    // datos (se calculan una vez al entrar)
    this.N = StatsTracker.DISPLAY_TABLES; // mismo N que summary(), Entrenamiento y el CSV
    this.summary = StatsTracker.summary();
    this.tables = StatsTracker.tableMastery(undefined, this.N);
    this.hardest = StatsTracker.hardestFacts(10);
    this.evo = StatsTracker.evolution();
    this.sessions = StatsTracker.sessions();

    // pestañas
    const tabs = [
      ['resumen', 'Resumen', 'blue'],
      ['tablas', 'Tablas', 'purple'],
      ['evolucion', 'Evolución', 'teal'],
    ];
    this.tabBtns = {};
    this.pages = {};
    tabs.forEach(([id, label, color], i) => {
      this.tabBtns[id] = new Button(this, GAME_W / 2 + (i - 1) * 300, 160, { text: label, width: 270, height: 68, color, fontSize: 32, onClick: () => this.showTab(id) });
      this.pages[id] = this.add.container(0, 0).setVisible(false);
    });
    this.tabRing = this.add.graphics().setDepth(2);

    this.buildSummary(this.pages.resumen);
    this.buildTables(this.pages.tablas);
    this.buildEvolution(this.pages.evolucion);
    this.showTab(this.tab, true);

    Transitions.enter(this);
    AudioManager.playMusic('menu');
  }

  drawBackground() {
    const g = this.add.graphics();
    g.fillGradientStyle(0x4fc3f7, 0x4fc3f7, 0xb3e5fc, 0xb3e5fc, 1);
    g.fillRect(0, 0, GAME_W, GAME_H);
    if (this.textures.exists('title_art')) {
      const bg = this.add.image(GAME_W / 2, GAME_H / 2, 'title_art').setAlpha(0.3);
      bg.setScale(Math.max(GAME_W / bg.width, GAME_H / bg.height));
    }
    const p = this.add.graphics();
    Theme.drawPanel(p, AREA.x, AREA.y, AREA.w, AREA.h, { radius: 30 });
  }

  /** Píldora "Modo profesor" junto al botón Volver */
  makeTeacherBadge() {
    const c = this.add.container(345, 66);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(-135, -26, 270, 62, 31);
    g.fillStyle(COLORS.border, 1).fillRoundedRect(-139, -34, 278, 68, 34);
    g.fillStyle(0x9c6ade, 1).fillRoundedRect(-135, -30, 270, 60, 30);
    g.fillStyle(0xffffff, 0.3).fillRoundedRect(-123, -26, 246, 14, 7);
    c.add(g);
    if (this.textures.exists('icon_medal')) c.add(fitIcon(this.add.image(-100, -2, 'icon_medal'), 48));
    c.add(txt(this, 22, -3, 'Modo profesor', 28, '#FFFFFF', { title: true, style: { stroke: '#4A2A80', strokeThickness: 6 } }));
  }

  showTab(id, silent = false) {
    this.tab = id;
    Object.entries(this.pages).forEach(([k, p]) => p.setVisible(k === id));
    Object.entries(this.tabBtns).forEach(([k, b]) => b.setAlpha(k === id ? 1 : 0.7));
    const b = this.tabBtns[id];
    this.tabRing.clear();
    this.tabRing.lineStyle(7, COLORS.gold, 1).strokeRoundedRect(b.x - b.w / 2 - 9, b.y - b.h / 2 - 9, b.w + 18, b.h + 28, 30);
    if (this.tooltip) this.tooltip.setVisible(false);
    if (!silent) AudioManager.play('click');
  }

  /** Mensaje cuando aún no hay datos */
  emptyMessage(page) {
    if (this.textures.exists('icon_chest')) {
      const ic = fitIcon(this.add.image(GAME_W / 2, 470, 'icon_chest'), 150);
      page.add(ic);
      this.tweens.add({ targets: ic, y: 455, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    page.add(txt(this, GAME_W / 2, 600, 'Todavía no hay datos', 48, '#FF8A00', { title: true }));
    page.add(txt(this, GAME_W / 2, 660, '¡Juega o entrena un poco y aquí verás cómo vas!', 30, SOFT));
  }

  // ---------------------------------------------------------------------------
  // Pestaña Resumen
  // ---------------------------------------------------------------------------
  buildSummary(page) {
    const s = this.summary;
    // tarjetas
    const cards = [
      ['Multiplicaciones', String(s.total), 'icon_slingshot', COLORS.primary, s.total ? `${s.correct} bien · ${s.wrong} mal` : ''],
      ['Aciertos', fmtPct(s.accuracy), 'icon_star', COLORS.ok, ''],
      ['Tiempo medio', fmtSeconds(s.avgMs), 'icon_bolt', COLORS.blue, 'por respuesta'],
      // (auditoría 4.0: aquí cuentan las tablas del 1 al N; el Álbum matemático cuenta del 2 al 12 → se rotula para no confundir)
      ['Tablas dominadas', `${s.mastered} / ${this.N}`, 'icon_trophy', COLORS.gold, s.weak ? `del 1 al ${this.N} · ${s.weak} por reforzar` : `tablas del 1 al ${this.N}`],
      ['Días de práctica', String(s.days), 'icon_medal', 0x9c6ade, `${s.sessions} ${s.sessions === 1 ? 'sesión' : 'sesiones'}`],
    ];
    const cw = 252,
      gap = 22,
      cy = 300;
    const x0 = GAME_W / 2 - (cards.length * cw + (cards.length - 1) * gap) / 2 + cw / 2;
    cards.forEach(([label, value, icon, col, sub], i) => {
      const x = x0 + i * (cw + gap);
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.15).fillRoundedRect(x - cw / 2, cy - 58 + 6, cw, 120, 22);
      g.fillStyle(COLORS.border, 1).fillRoundedRect(x - cw / 2 - 3, cy - 61, cw + 6, 126, 24);
      g.fillStyle(0xffffff, 1).fillRoundedRect(x - cw / 2, cy - 58, cw, 120, 22);
      g.fillStyle(col, 1).fillRoundedRect(x - cw / 2, cy - 58, 16, 120, { tl: 22, bl: 22, tr: 0, br: 0 });
      page.add(g);
      if (this.textures.exists(icon)) page.add(fitIcon(this.add.image(x - cw / 2 + 52, cy - 8, icon), 56));
      page.add(fitW(txt(this, x + 34, cy - 36, label, 24, SOFT), cw - 112));
      page.add(fitW(txt(this, x + 34, cy + 2, value, 40, '#2B2D42', { title: true }), cw - 112));
      if (sub) page.add(fitW(txt(this, x + 34, cy + 40, sub, 23, SOFT), cw - 112));
    });

    if (!s.total) {
      const c = this.add.container(0, 60);
      this.emptyMessage(c);
      page.add(c);
      return;
    }
    this.buildHeatmap(page);
    this.buildHardest(page);
  }

  /** Mapa de calor N×N: fila = primer factor, columna = segundo factor */
  buildHeatmap(page) {
    const N = this.N;
    const cell = 32;
    const left = 200,
      top = 448;
    const hm = StatsTracker.heatmap(undefined, N);
    page.add(txt(this, left + (N * cell) / 2, 398, 'Mapa de las tablas (fila × columna)', 26, BROWN, { title: true }));
    const g = this.add.graphics();
    g.fillStyle(COLORS.border, 1).fillRoundedRect(left - 4, top - 4, N * cell + 8, N * cell + 8, 10);
    page.add(g);
    for (let a = 1; a <= N; a++) {
      // cabeceras
      page.add(txt(this, left - 22, top + (a - 0.5) * cell, String(a), 19, BROWN));
      page.add(txt(this, left + (a - 0.5) * cell, top - 19, String(a), 19, BROWN));
      for (let b = 1; b <= N; b++) {
        const c = hm[a - 1][b - 1];
        const x = left + (b - 1) * cell;
        const y = top + (a - 1) * cell;
        g.fillStyle(c ? accuracyColor(c.accuracy) : 0xd9d3c7, 1).fillRect(x + 1, y + 1, cell - 2, cell - 2);
        // zona sensible para el detalle
        const z = this.add.zone(x + cell / 2, y + cell / 2, cell, cell).setInteractive();
        z.on('pointerover', () => this.showTip(x + cell / 2, y, a, b, c));
        z.on('pointerout', () => this.tooltip && this.tooltip.setVisible(false));
        page.add(z);
      }
    }
    // diagonal marcada (cuadrados: 3×3, 4×4…)
    g.lineStyle(2, 0xffffff, 0.5);
    for (let i = 0; i < N; i++) g.strokeRect(left + i * cell + 2, top + i * cell + 2, cell - 4, cell - 4);

    // leyenda de colores bajo el mapa
    const ly = top + N * cell + 30;
    const lg = this.add.graphics();
    const steps = 20,
      lw = 260;
    for (let i = 0; i < steps; i++) lg.fillStyle(accuracyColor(i / (steps - 1)), 1).fillRect(left + 40 + (i * lw) / steps, ly - 10, lw / steps + 1, 20);
    lg.lineStyle(2, COLORS.border, 1).strokeRect(left + 40, ly - 10, lw, 20);
    lg.fillStyle(0xd9d3c7, 1).fillRect(left + 390, ly - 10, 24, 20);
    lg.strokeRect(left + 390, ly - 10, 24, 20);
    page.add(lg);
    page.add(txt(this, left + 22, ly, '0 %', 21, SOFT, { ox: 1 }));
    page.add(txt(this, left + 46 + lw, ly, '100 %', 21, SOFT, { ox: 0 }));
    page.add(txt(this, left + 422, ly, 'sin intentar', 21, SOFT, { ox: 0 }));

    // tooltip
    this.tooltip = this.add.container(0, 0).setDepth(50).setVisible(false);
    this.tipBg = this.add.graphics();
    this.tipText = txt(this, 0, 0, '', 22, '#FFFFFF');
    this.tooltip.add([this.tipBg, this.tipText]);
  }

  showTip(x, y, a, b, c) {
    if (!this.tooltip) return;
    const line = c ? `${a} × ${b} = ${a * b}\n${c.c} bien · ${c.w} mal · ${fmtPct(c.accuracy)}${c.ms ? ` · ${fmtSeconds(c.ms)}` : ''}` : `${a} × ${b} = ${a * b}\nsin intentar`;
    this.tipText.setText(line).setAlign('center');
    const w = this.tipText.width + 30,
      h = this.tipText.height + 18;
    this.tipBg.clear();
    this.tipBg.fillStyle(0x2b2d42, 0.95).fillRoundedRect(-w / 2, -h / 2, w, h, 12);
    this.tipBg.fillTriangle(-10, h / 2, 10, h / 2, 0, h / 2 + 10);
    this.tooltip.setPosition(Phaser.Math.Clamp(x, 120 + w / 2, GAME_W - 120 - w / 2), y - h / 2 - 12).setVisible(true);
  }

  /** Las 10 multiplicaciones más difíciles (2 columnas × 5) */
  buildHardest(page) {
    const x0 = 820,
      top = 395;
    page.add(txt(this, x0 + 300, top, 'Las que más cuestan', 26, BROWN, { title: true }));
    if (!this.hardest.length) {
      page.add(txt(this, x0 + 300, top + 140, '¡Ningún error todavía!\n¡Fenomenal!', 34, '#1E9E54', { title: true, style: { align: 'center' } }));
      return;
    }
    this.hardest.forEach((f, i) => {
      const col = Math.floor(i / 5);
      const row = i % 5;
      const x = x0 + col * 310;
      const y = top + 58 + row * 78;
      const g = this.add.graphics();
      g.fillStyle(COLORS.border, 1).fillRoundedRect(x - 3, y - 31, 296, 66, 18);
      g.fillStyle(0xffffff, 1).fillRoundedRect(x, y - 28, 290, 60, 16);
      g.fillStyle(accuracyColor(f.accuracy), 1).fillCircle(x + 30, y + 2, 20);
      page.add(g);
      page.add(txt(this, x + 30, y + 1, String(i + 1), 22, '#FFFFFF', { title: true, style: { stroke: BROWN, strokeThickness: 4 } }));
      page.add(txt(this, x + 62, y - 8, `${f.a} × ${f.b} = ${f.a * f.b}`, 26, '#2B2D42', { title: true, ox: 0 }));
      page.add(txt(this, x + 62, y + 18, `${f.w} ${f.w === 1 ? 'error' : 'errores'} · ${fmtPct(f.accuracy)} bien`, 21, SOFT, { ox: 0 }));
    });
  }

  // ---------------------------------------------------------------------------
  // Pestaña Tablas
  // ---------------------------------------------------------------------------
  buildTables(page) {
    const top = 262,
      rowH = 50;
    const cols = { label: 150, bar: 330, barW: 520, pct: 900, cov: 1010, time: 1150, badge: 1350 };
    // cabeceras
    [
      ['Tabla', cols.label, 0],
      ['Aciertos', cols.bar + cols.barW / 2, 0.5],
      ['Hechos', cols.cov, 0.5],
      ['Tiempo', cols.time, 0.5],
      ['Estado', cols.badge, 0.5],
    ].forEach(([t, x, ox]) => page.add(txt(this, x, top - 22, t, 22, SOFT, { ox })));
    this.tables.forEach((t, i) => {
      const y = top + 14 + i * rowH;
      const st = MASTERY[t.status];
      const g = this.add.graphics();
      if (i % 2 === 0) g.fillStyle(0xf3e6cc, 0.7).fillRoundedRect(cols.label - 20, y - rowH / 2 + 3, 1330, rowH - 6, 12);
      // barra de acierto
      g.fillStyle(COLORS.border, 1).fillRoundedRect(cols.bar - 3, y - 15, cols.barW + 6, 30, 15);
      g.fillStyle(0xe8dcc4, 1).fillRoundedRect(cols.bar, y - 12, cols.barW, 24, 12);
      if (t.accuracy != null) {
        const w = Math.max(24, cols.barW * t.accuracy);
        g.fillStyle(accuracyColor(t.accuracy), 1).fillRoundedRect(cols.bar, y - 12, w, 24, 12);
        g.fillStyle(0xffffff, 0.35).fillRoundedRect(cols.bar + 6, y - 9, Math.max(8, w - 12), 7, 4);
      }
      // marcas 70 % y 90 %
      g.lineStyle(2, COLORS.border, 0.45);
      [0.7, 0.9].forEach((p) => g.lineBetween(cols.bar + cols.barW * p, y - 15, cols.bar + cols.barW * p, y + 15));
      // insignia
      g.fillStyle(st.dark, 1).fillRoundedRect(cols.badge - 115, y - 19, 230, 38, 19);
      g.fillStyle(st.color, 1).fillRoundedRect(cols.badge - 112, y - 16, 224, 32, 16);
      page.add(g);
      page.add(txt(this, cols.label, y, `Tabla del ${t.table}`, 26, '#2B2D42', { title: true, ox: 0 }));
      page.add(txt(this, cols.pct, y, t.total ? fmtPct(t.accuracy) : '—', 24, '#2B2D42', { title: true }));
      page.add(txt(this, cols.cov, y, `${t.factsCorrect}/${t.factsTotal}`, 24, BROWN));
      page.add(txt(this, cols.time, y, fmtSeconds(t.avgMs), 24, BROWN));
      if (t.status === 'dominada' && this.textures.exists('icon_medal')) page.add(fitIcon(this.add.image(cols.badge - 96, y - 1, 'icon_medal'), 34));
      page.add(txt(this, cols.badge + (t.status === 'dominada' ? 12 : 0), y - 1, st.label, 20, '#FFFFFF', { title: true, style: { stroke: Phaser.Display.Color.IntegerToColor(st.dark).rgba, strokeThickness: 4 } }));
    });
    page.add(
      txt(this, GAME_W / 2, 862, 'Dominada: 90 % o más, todos los hechos (×2 en adelante) acertados y menos de 5 s.   Reforzar: menos de 70 % o muchos errores.', 22, SOFT),
    );
  }

  // ---------------------------------------------------------------------------
  // Pestaña Evolución: gráfica de líneas con Phaser Graphics + sesiones recientes
  // ---------------------------------------------------------------------------
  buildEvolution(page) {
    if (!this.evo.length) {
      this.emptyMessage(page);
      return;
    }
    const days = this.evo.slice(-14); // últimos 14 días con actividad
    const L = 230,
      R = 1080,
      T = 300,
      B = 760;
    const maxMs = Math.max(5000, ...days.map((d) => d.avgMs || 0));
    const maxS = Math.ceil(maxMs / 1000 / 2) * 2; // eje derecho redondeado a pares de segundos
    page.add(txt(this, (L + R) / 2, 250, 'Evolución por día', 28, BROWN, { title: true }));

    const g = this.add.graphics();
    g.fillStyle(0xffffff, 1).fillRoundedRect(L - 20, T - 20, R - L + 40, B - T + 40, 16);
    // rejilla y ejes
    for (let p = 0; p <= 100; p += 25) {
      const y = B - ((B - T) * p) / 100;
      g.lineStyle(2, 0xe8dcc4, 1).lineBetween(L, y, R, y);
      page.add(txt(this, L - 30, y, `${p} %`, 18, '#1E9E54', { ox: 1 }));
      page.add(txt(this, R + 30, y, `${((maxS * p) / 100).toFixed(maxS > 8 ? 0 : 1).replace('.', ',')} s`, 18, '#2364B0', { ox: 0 }));
    }
    g.lineStyle(3, COLORS.border, 1).lineBetween(L, B, R, B);
    page.add(g);

    const n = days.length;
    const xAt = (i) => (n === 1 ? (L + R) / 2 : L + 30 + ((R - L - 60) * i) / (n - 1));
    const accPts = days.map((d, i) => ({ x: xAt(i), y: B - (B - T) * (d.accuracy || 0) }));
    const msPts = days.map((d, i) => ({ x: xAt(i), y: d.avgMs ? B - ((B - T) * d.avgMs) / 1000 / maxS : B }));

    const lines = this.add.graphics();
    const series = [
      [msPts, COLORS.blue, COLORS.blueDark],
      [accPts, COLORS.ok, COLORS.okDark],
    ];
    series.forEach(([pts, col, dark]) => {
      if (pts.length > 1) {
        lines.lineStyle(9, dark, 0.35).strokePoints(pts, false);
        lines.lineStyle(6, col, 1).strokePoints(pts, false);
      }
      pts.forEach((p) => {
        lines.fillStyle(dark, 1).fillCircle(p.x, p.y, 10);
        lines.fillStyle(0xffffff, 1).fillCircle(p.x, p.y, 5);
      });
    });
    page.add(lines);
    // etiquetas de fecha (dd/mm) y nº de preguntas
    days.forEach((d, i) => {
      if (n > 8 && i % 2 === 1 && i !== n - 1) return;
      const [, mm, dd] = d.date.split('-');
      page.add(txt(this, xAt(i), B + 24, `${dd}/${mm}`, 18, BROWN));
      page.add(txt(this, xAt(i), B + 46, `${d.total} preg.`, 15, SOFT));
    });
    // leyenda
    const lg = this.add.graphics();
    lg.fillStyle(COLORS.ok, 1).fillRoundedRect(L, 850 - 8, 40, 16, 8);
    lg.fillStyle(COLORS.blue, 1).fillRoundedRect(L + 300, 850 - 8, 40, 16, 8);
    page.add(lg);
    page.add(txt(this, L + 52, 850, '% de aciertos', 22, '#1E9E54', { ox: 0 }));
    page.add(txt(this, L + 352, 850, 'Tiempo medio (s)', 22, '#2364B0', { ox: 0 }));

    // sesiones recientes
    const sx = 1210;
    page.add(txt(this, sx + 130, 250, 'Sesiones recientes', 26, BROWN, { title: true }));
    const recent = this.sessions.slice(-6).reverse();
    recent.forEach((s, i) => {
      const y = 320 + i * 92;
      const d = new Date(s.start);
      const p2 = (v) => String(v).padStart(2, '0');
      const g2 = this.add.graphics();
      g2.fillStyle(COLORS.border, 1).fillRoundedRect(sx - 3, y - 39, 266, 82, 16);
      g2.fillStyle(0xffffff, 1).fillRoundedRect(sx, y - 36, 260, 76, 14);
      g2.fillStyle(accuracyColor(s.accuracy), 1).fillRoundedRect(sx, y - 36, 12, 76, { tl: 14, bl: 14, tr: 0, br: 0 });
      page.add(g2);
      page.add(txt(this, sx + 26, y - 16, `${p2(d.getDate())}/${p2(d.getMonth() + 1)}  ${p2(d.getHours())}:${p2(d.getMinutes())}`, 20, '#2B2D42', { title: true, ox: 0 }));
      const modes = s.modes.length === 1 ? modeLabel(s.modes[0]) : 'Varios modos';
      page.add(txt(this, sx + 26, y + 12, `${s.total} preg. · ${fmtPct(s.accuracy)} · ${modes}`, 21, SOFT, { ox: 0 }));
    });
  }

  // ---------------------------------------------------------------------------
  exportCsv() {
    const r = downloadCsv();
    if (r.ok) Toast.show(this, `¡Archivo guardado!\n${r.filename}`, { color: COLORS.ok, icon: 'icon_chest', duration: 2200, size: 30 });
    else Toast.show(this, 'No se pudo exportar el archivo', { color: COLORS.bad });
  }
}
