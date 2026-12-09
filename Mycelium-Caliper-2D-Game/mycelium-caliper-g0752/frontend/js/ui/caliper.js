/* Vernier caliper visual.
 *
 * Main scale: 1 mm ticks. Vernier: 10 divisions spanning 9 mm (0.9 mm each), so vernier line k
 * lines up with main-scale line (main + k) when the opening is main.k mm.
 * All numbers (main, vernier index, aligned tick) come from the BACKEND reading; the browser only draws.
 */
class CaliperDisplay {
  constructor(scene, x, y, w, h) {
    this.scene = scene;
    this.x = x; this.y = y; this.w = w; this.h = h;
    this.s = 28;                 // px per mm
    this.x0 = x + 50;            // fixed jaw face
    this.beamTop = y + 20;
    this.edge = y + 58;          // lower edge of beam = scale line
    this.vis = 50;               // animated opening (tenths of a mm)
    this.target = 50;
    this.reading = null;
    this.part = null;
    this.quality = 'none';
    this.carrying = false;
    this.pulse = 0;

    UI.panel(scene, x, y, w, h, { color: CFG.C.violet, lineAlpha: 0.5, depth: 20 });
    UI.txt(scene, x + 12, y + 5, 'VERNIER CALIPER', 11, '#8fb5b0', { bold: true, depth: 21 });
    this.g = scene.add.graphics().setDepth(22);

    this.mainLabels = [];
    for (let mm = 0; mm <= 20; mm++) {
      this.mainLabels.push(UI.txt(scene, this.x0 + mm * this.s, this.beamTop + 8, String(mm), 11, '#14222c',
        { bold: true, ox: 0.5, oy: 0.5, depth: 23 }));
    }
    this.vernLabels = [];
    for (let k = 0; k <= 10; k++) {
      this.vernLabels.push(UI.txt(scene, 0, this.edge + 20, String(k), 10, '#3a2a06',
        { bold: true, ox: 0.5, oy: 0.5, depth: 24 }));
    }
    this.formula = UI.txt(scene, x + w - 12, y + h - 22, '', 13, '#ffc94d',
      { mono: true, bold: true, ox: 1, oy: 0.5, depth: 24 });
    this.caption = UI.txt(scene, x + w - 12, y + h - 40, 'main + vernier line x 0.1', 10, '#8fb5b0',
      { ox: 1, oy: 0.5, depth: 24 });
    this.draw();
  }

  /** reading = server caliper object; part = {width,tolerance} | null; grip = server grip info | null */
  set(reading, part, grip, carrying) {
    this.reading = reading;
    this.target = reading.jaw_tenths;
    this.part = part;
    this.quality = grip ? grip.quality : 'none';
    this.carrying = carrying;
    this.formula.setText(reading.formula.replace(/ x /g, ' × '));
    this.draw();
  }

  snap() { this.vis = this.target; this.draw(); }

  update(time, delta) {
    this.pulse = (Math.sin(time / 220) + 1) / 2;
    const d = this.target - this.vis;
    if (Math.abs(d) > 0.02) {
      this.vis += d * Math.min(1, delta * 0.018);
      if (Math.abs(this.target - this.vis) < 0.05) this.vis = this.target;
    }
    this.draw();
  }

  qualityColor() {
    if (this.carrying) return CFG.C.cyan;
    return { exact: CFG.C.lime, ok: CFG.C.amber, off: CFG.C.danger }[this.quality] || CFG.C.dim;
  }

  draw() {
    const g = this.g; const s = this.s; const x0 = this.x0; const edge = this.edge; const top = this.beamTop;
    g.clear();
    const xj = x0 + (this.vis / 10) * s;
    const beamEnd = this.x + this.w - 14;

    // tolerance window for the current part (shown on the scale just above the beam)
    if (this.part && !this.carrying) {
      const lo = x0 + ((this.part.width - this.part.tolerance) / 10) * s;
      const hi = x0 + ((this.part.width + this.part.tolerance) / 10) * s;
      const mid = x0 + (this.part.width / 10) * s;
      g.fillStyle(CFG.C.cyan, 0.35);
      g.fillRect(lo, top - 8, Math.max(hi - lo, 2), 7);
      g.fillStyle(CFG.C.amber, 1);
      g.fillTriangle(mid - 5, top - 9, mid + 5, top - 9, mid, top - 1);
    }

    // beam
    g.fillStyle(0xaab8c0, 1); g.fillRect(x0 - 34, top, beamEnd - (x0 - 34), edge - top);
    g.fillStyle(0xdbe6eb, 1); g.fillRect(x0 - 34, top, beamEnd - (x0 - 34), 6);
    g.fillStyle(0x7e8d97, 1); g.fillRect(x0 - 34, edge - 6, beamEnd - (x0 - 34), 6);
    g.lineStyle(1.5, 0x0f1c26, 1);
    for (let mm = 0; mm <= 20; mm++) {
      const tx = x0 + mm * s;
      if (tx > beamEnd - 4) break;
      const len = mm % 10 === 0 ? 22 : mm % 5 === 0 ? 17 : 11;
      g.lineBetween(tx, edge, tx, edge - len);
    }
    this.mainLabels.forEach((t, mm) => t.setVisible(x0 + mm * s <= beamEnd - 8));

    // measured part (behind the jaws), drawn to scale
    if (this.part) {
      const pw = (this.part.width / 10) * s;
      const py = edge + 38;
      g.fillStyle(0xe2a84a, 1); g.fillRect(x0, py, pw, 26);
      g.fillStyle(0xffe19a, 1); g.fillRect(x0, py, pw, 6);
      g.fillStyle(0x9a6a22, 1); g.fillRect(x0, py + 22, pw, 4);
      g.lineStyle(1, 0x5c3b0c, 1); g.strokeRect(x0, py, pw, 26);
    }

    // fixed jaw
    g.fillStyle(0x93a2ad, 1); g.fillRoundedRect(x0 - 18, edge, 18, 74, { tl: 0, tr: 0, bl: 5, br: 0 });
    g.fillStyle(0xc7d3da, 1); g.fillRect(x0 - 18, edge, 5, 74);
    g.lineStyle(2, 0x1a2a36, 1); g.lineBetween(x0, edge, x0, edge + 74);

    // sliding jaw + vernier plate
    const q = this.qualityColor();
    g.fillStyle(0x93a2ad, 1); g.fillRoundedRect(xj, edge, 18, 74, { tl: 0, tr: 0, bl: 0, br: 5 });
    g.fillStyle(0x7e8d97, 1); g.fillRect(xj + 13, edge, 5, 74);
    g.lineStyle(3, q, 0.6 + 0.4 * this.pulse); g.lineBetween(xj, edge + 2, xj, edge + 74);
    const plateW = 9 * s + 24;
    g.fillStyle(0xd9b45f, 1); g.fillRect(xj - 5, edge, plateW, 32);
    g.fillStyle(0xf1d58f, 1); g.fillRect(xj - 5, edge, plateW, 4);
    g.lineStyle(1.5, 0x5a4310, 1); g.strokeRect(xj - 5, edge, plateW, 32);

    // vernier ticks
    g.lineStyle(1.5, 0x2a1d04, 1);
    for (let k = 0; k <= 10; k++) {
      const vx = xj + k * 0.9 * s;
      g.lineBetween(vx, edge, vx, edge + (k % 5 === 0 ? 15 : 10));
      this.vernLabels[k].setPosition(vx, edge + 23);
    }

    // zero pointer
    g.fillStyle(CFG.C.danger, 1); g.fillTriangle(xj - 5, edge - 9, xj + 5, edge - 9, xj, edge);

    // aligned line pair - the vernier reading
    if (this.reading) {
      const ax = xj + this.reading.vernier_index * 0.9 * s;
      g.fillStyle(CFG.C.amber, 0.18 + 0.18 * this.pulse); g.fillRect(ax - 5, edge - 24, 10, 46);
      g.fillStyle(CFG.C.amber, 1); g.fillRect(ax - 1.2, edge - 22, 2.4, 40);
    }
  }
}
