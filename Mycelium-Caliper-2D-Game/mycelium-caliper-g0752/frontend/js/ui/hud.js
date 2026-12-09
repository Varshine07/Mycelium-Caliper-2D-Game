/* HUD: top bar (score / moves / hull / parts), message ribbon, and the right-hand panel
 * (part card, LCD readout, bin legend, jaw / grip / drive buttons). Pure display + buttons;
 * every number shown comes from the backend state. */
class Hud {
  constructor(scene, layout, handlers) {
    this.scene = scene; this.layout = layout; this.h = handlers;
    this.lastMoves = null;
    this.buildTop();
    this.buildRibbon();
    this.buildPanel();
  }

  // ------------------------------------------------------------- top bar
  buildTop() {
    const s = this.scene; const D = 50;
    const g = s.add.graphics().setDepth(D);
    g.fillStyle(0x07050f, 0.94); g.fillRect(0, 0, CFG.W, 64);
    g.lineStyle(2, CFG.C.cyan, 0.5); g.lineBetween(0, 64, CFG.W, 64);

    UI.txt(s, 16, 8, 'LEVEL ' + (this.layout.index + 1), 12, '#8fb5b0', { bold: true, depth: D + 1 });
    UI.txt(s, 16, 24, this.layout.name, 24, '#e8fff8', { bold: true, depth: D + 1, glow: '#35f2d0', glowBlur: 8 });

    UI.txt(s, 330, 8, 'SCORE', 12, '#8fb5b0', { bold: true, depth: D + 1 });
    this.scoreTxt = UI.txt(s, 330, 24, '0', 26, '#ffc94d', { bold: true, mono: true, depth: D + 1 });

    UI.txt(s, 450, 8, 'MOVES LEFT', 12, '#8fb5b0', { bold: true, depth: D + 1 });
    this.movesTxt = UI.txt(s, 450, 20, '0', 32, '#35f2d0', { bold: true, mono: true, depth: D + 1 });
    this.movesOf = UI.txt(s, 0, 40, '', 12, '#8fb5b0', { mono: true, depth: D + 1 });
    this.bar = s.add.graphics().setDepth(D + 1);

    UI.txt(s, 680, 8, 'HULL', 12, '#8fb5b0', { bold: true, depth: D + 1 });
    this.hullG = s.add.graphics().setDepth(D + 1);

    UI.txt(s, 810, 8, 'PARTS SORTED', 12, '#8fb5b0', { bold: true, depth: D + 1 });
    this.partsTxt = UI.txt(s, 810, 24, '0 / 0', 26, '#e8fff8', { bold: true, mono: true, depth: D + 1 });
  }

  // -------------------------------------------------------------- ribbon
  buildRibbon() {
    const s = this.scene;
    const g = s.add.graphics().setDepth(50);
    g.fillStyle(0x0a0818, 0.85); g.fillRoundedRect(CFG.BX, 68, 660, 20, 6);
    this.ribbon = UI.txt(s, CFG.BX + 330, 78, '', 13, '#bff', { ox: 0.5, oy: 0.5, depth: 51, bold: true });
  }

  message(text, color = '#bff') {
    this.ribbon.setText(text).setColor(color).setAlpha(0);
    this.scene.tweens.add({ targets: this.ribbon, alpha: 1, duration: 140 });
  }

  // --------------------------------------------------------- right panel
  buildPanel() {
    const s = this.scene; const X = 690; const Wd = 256; const D = 30;

    // part card
    UI.panel(s, X, 92, Wd, 112, { color: CFG.C.amber, lineAlpha: 0.5, depth: D });
    this.cardTitle = UI.txt(s, X + 10, 98, 'INCOMING PART', 11, '#8fb5b0', { bold: true, depth: D + 1 });
    this.cardWidth = UI.txt(s, X + 10, 112, '--', 30, '#ffc94d', { bold: true, mono: true, depth: D + 1 });
    this.cardTol = UI.txt(s, X + Wd - 10, 124, '', 15, '#e8fff8', { bold: true, mono: true, ox: 1, depth: D + 1 });
    this.cardG = s.add.graphics().setDepth(D + 1);
    this.cardNext = UI.txt(s, X + 10, 184, '', 11, '#8fb5b0', { mono: true, depth: D + 1 });

    // LCD
    UI.panel(s, X, 212, Wd, 60, { fill: 0x07140f, color: 0x1f7a52, lineAlpha: 0.9, depth: D });
    UI.txt(s, X + 10, 216, 'JAW OPENING', 10, '#4fae7d', { bold: true, depth: D + 1 });
    this.lcd = UI.txt(s, X + 10, 226, '0.0', 34, '#7dff9b', { bold: true, mono: true, depth: D + 1 });
    this.lcdUnit = UI.txt(s, X + 98, 246, 'mm', 14, '#4fae7d', { bold: true, mono: true, depth: D + 1 });
    this.lcdStatus = UI.txt(s, X + Wd - 10, 230, '', 14, '#7dff9b', { bold: true, ox: 1, depth: D + 1 });
    this.lcdSub = UI.txt(s, X + Wd - 10, 252, '', 11, '#4fae7d', { mono: true, ox: 1, depth: D + 1 });

    // bins legend
    const letters = Object.keys(this.layout.bins).sort();
    UI.panel(s, X, 280, Wd, 104, { color: CFG.C.violet, lineAlpha: 0.45, depth: D });
    UI.txt(s, X + 10, 285, 'SORTING BINS  (exact width ranges)', 11, '#8fb5b0', { bold: true, depth: D + 1 });
    this.binCounts = {};
    letters.forEach((L, i) => {
      const y = 302 + i * 20; const b = this.layout.bins[L]; const col = CFG.BIN[L];
      const sw = s.add.graphics().setDepth(D + 1);
      sw.fillStyle(col, 1); sw.fillRoundedRect(X + 10, y, 18, 16, 4);
      UI.txt(s, X + 19, y + 8, L, 12, '#05040d', { bold: true, ox: 0.5, oy: 0.5, depth: D + 2 });
      UI.txt(s, X + 38, y + 1, CFG.mm(b.lo) + ' – ' + CFG.mm(b.hi) + ' mm', 13, '#e8fff8', { mono: true, bold: true, depth: D + 1 });
      this.binCounts[L] = UI.txt(s, X + Wd - 12, y + 1, '×0', 13, '#8fb5b0', { mono: true, bold: true, ox: 1, depth: D + 1 });
    });

    // jaw buttons
    const jb = [['-1.0', -10], ['-0.1', -1], ['+0.1', 1], ['+1.0', 10]];
    this.jawBtns = jb.map(([label, d], i) =>
      UI.button(s, X + i * 65, 392, 61, 38, label, () => this.h.jaw(d), { size: 15, color: CFG.C.violet, depth: D + 2 }));

    // grip / drop
    this.actBtn = UI.button(s, X, 438, Wd, 48, 'GRIP / DROP  [SPACE]', () => this.h.interact(), { size: 17, depth: D + 2 });

    // small buttons
    this.restartBtn = UI.button(s, X, 494, 80, 28, 'RESTART', () => this.h.restart(), { size: 12, color: CFG.C.amber, depth: D + 2 });
    this.pauseBtn = UI.button(s, X + 88, 494, 80, 28, 'PAUSE', () => this.h.pause(), { size: 12, color: CFG.C.violet, depth: D + 2 });
    this.muteBtn = UI.button(s, X + 176, 494, 80, 28, Sfx.muted ? 'SOUND OFF' : 'SOUND ON', () => this.h.mute(), { size: 12, color: CFG.C.cyan, depth: D + 2 });

    // key help
    UI.txt(s, X + 6, 532, 'ARROWS/WASD drive\nQ / E  jaws ∓1.0 mm\nZ / X  jaws ∓0.1 mm\nSPACE  grip / drop\nR restart · ESC pause\nM mute sound', 11, '#8fb5b0',
      { mono: true, lineSpacing: 4, depth: D + 1 });

    // D-pad for mouse / touch
    const cx = 892; const cy = 584;
    [['^', 0, -34, 'up'], ['v', 0, 34, 'down'], ['<', -34, 0, 'left'], ['>', 34, 0, 'right']].forEach(([lab, dx, dy, dir]) => {
      UI.button(s, cx + dx - 16, cy + dy - 16, 32, 32, lab, () => this.h.move(dir), { size: 15, color: CFG.C.cyan, depth: D + 2 });
    });
    const dg = s.add.graphics().setDepth(D + 1);
    dg.fillStyle(CFG.C.cyan, 0.2); dg.fillCircle(cx, cy, 8);
  }

  setMuteLabel() { this.muteBtn.setLabel(Sfx.muted ? 'SOUND OFF' : 'SOUND ON'); }

  setEnabled(v) {
    this.jawBtns.forEach((b) => b.setEnabled(v));
    this.actBtn.setEnabled(v);
  }

  // ------------------------------------------------------------- update
  tileChar() {
    const [x, y] = this.state.rover;
    return this.layout.map[y][x];
  }

  update(st) {
    this.state = st;
    const lay = this.layout;

    // top bar
    this.scoreTxt.setText(String(st.score));
    this.movesTxt.setText(String(st.moves_left));
    this.movesOf.setText('/ ' + st.budget).setX(450 + this.movesTxt.width + 6);
    const ratio = st.moves_left / st.budget;
    const col = ratio > 0.5 ? CFG.C.cyan : ratio > 0.25 ? CFG.C.amber : CFG.C.danger;
    this.movesTxt.setColor(CFG.hex(col));
    this.bar.clear();
    this.bar.fillStyle(0x1a2338, 1); this.bar.fillRoundedRect(450, 56, 190, 5, 2);
    this.bar.fillStyle(col, 1); this.bar.fillRoundedRect(450, 56, Math.max(2, 190 * ratio), 5, 2);
    if (this.lastMoves !== null && this.lastMoves !== st.moves_left) {
      this.scene.tweens.add({ targets: this.movesTxt, scale: { from: 1.25, to: 1 }, duration: 220, ease: 'Back.out' });
    }
    this.lastMoves = st.moves_left;

    this.hullG.clear();
    for (let i = 0; i < st.max_hull; i++) {
      const hx = 690 + i * 26; const hy = 38; const alive = i < st.hull;
      if (alive) {
        this.hullG.fillStyle(0x6bf0d8, 1); this.hullG.fillRoundedRect(hx - 9, hy - 8, 18, 16, 6);
        this.hullG.fillStyle(0xffffff, 0.5); this.hullG.fillCircle(hx - 3, hy - 3, 2);
      } else {
        this.hullG.lineStyle(2, CFG.C.danger, 0.6); this.hullG.strokeRoundedRect(hx - 9, hy - 8, 18, 16, 6);
        this.hullG.lineBetween(hx - 5, hy - 4, hx + 5, hy + 4);
      }
    }
    this.partsTxt.setText(st.part_index + ' / ' + st.parts_total);

    // part card
    const p = st.current_part;
    this.cardG.clear();
    if (p) {
      this.cardTitle.setText('INCOMING PART  ' + (p.index + 1) + ' / ' + st.parts_total + (st.carrying ? '   (CARRYING)' : ''));
      this.cardWidth.setText(CFG.mm(p.width) + ' mm');
      this.cardTol.setText('± ' + CFG.mm(p.tolerance) + ' mm');
      const sc = 17; const bx = 700; const by = 156;
      const pw = (p.width / 10) * sc;
      this.cardG.fillStyle(0xe2a84a, 1); this.cardG.fillRect(bx, by, Math.max(pw, 2), 14);
      this.cardG.fillStyle(0xffe19a, 1); this.cardG.fillRect(bx, by, Math.max(pw, 2), 4);
      if (p.tolerance > 0) {
        const tw = (p.tolerance / 10) * sc;
        this.cardG.lineStyle(2, CFG.C.cyan, 1);
        this.cardG.lineBetween(bx + pw - tw, by + 18, bx + pw + tw, by + 18);
        this.cardG.lineBetween(bx + pw - tw, by + 14, bx + pw - tw, by + 22);
        this.cardG.lineBetween(bx + pw + tw, by + 14, bx + pw + tw, by + 22);
      } else {
        this.cardG.lineStyle(2, CFG.C.amber, 1); this.cardG.lineBetween(bx + pw, by + 14, bx + pw, by + 24);
      }
      const nxt = st.queue.slice(1, 5).map((q) => CFG.mm(q.width)).join('  ');
      this.cardNext.setText(nxt ? 'NEXT  ' + nxt : 'LAST PART');
    } else {
      this.cardTitle.setText('ALL PARTS SORTED');
      this.cardWidth.setText('--'); this.cardTol.setText(''); this.cardNext.setText('');
    }

    // LCD
    this.lcd.setText(st.caliper.display);
    this.lcdUnit.setX(690 + 10 + this.lcd.width + 6);
    this.lcdSub.setText(st.caliper.main_mm + ' + ' + st.caliper.vernier_index + '×0.1');
    if (st.carrying) {
      this.lcdStatus.setText('JAWS LOCKED').setColor('#35f2d0');
    } else if (st.grip) {
      const gq = st.grip;
      if (gq.quality === 'exact') this.lcdStatus.setText('EXACT  +' + lay.refund + ' REFUND').setColor('#9dff5c');
      else if (gq.quality === 'ok') this.lcdStatus.setText('IN TOLERANCE').setColor('#ffc94d');
      else this.lcdStatus.setText('OFF ' + (gq.diff_mm > 0 ? '+' : '') + gq.diff_mm.toFixed(1) + ' mm').setColor('#ff5a3c');
    } else {
      this.lcdStatus.setText('');
    }

    // bin counts
    Object.keys(this.binCounts).forEach((L) => this.binCounts[L].setText('×' + (st.bin_counts[L] || 0)));

    // contextual action button
    const ch = this.tileChar();
    let label = 'GRIP / DROP  [SPACE]'; let color = CFG.C.dim;
    if (st.status !== 'playing') { label = 'LEVEL OVER'; }
    else if (ch === 'I' && !st.carrying) { label = 'GRIP PART  [SPACE]'; color = CFG.C.amber; }
    else if (lay.bins[ch] && st.carrying) { label = 'DROP IN BIN ' + ch + '  [SPACE]'; color = CFG.BIN[ch]; }
    else if (st.carrying) { label = 'CARRYING - FIND A BIN'; color = CFG.C.cyan; }
    else if (lay.bins[ch]) { label = 'BIN ' + ch + ' (GRIP A PART FIRST)'; color = CFG.BIN[ch]; }
    else { label = 'GO TO THE INTAKE (I)'; color = CFG.C.dim; }
    this.actBtn.setLabel(label); this.actBtn.setColor(color);
    this.setEnabled(st.status === 'playing');
  }
}
