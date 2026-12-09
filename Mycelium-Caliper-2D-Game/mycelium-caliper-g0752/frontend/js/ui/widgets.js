/* Small reusable UI helpers for Phaser scenes (Canvas 2D renderer). */
const UI = {
  txt(scene, x, y, str, size = 16, color = '#e8fff8', o = {}) {
    const t = scene.add.text(x, y, str, {
      fontFamily: o.mono ? CFG.MONO : CFG.FONT,
      fontSize: size + 'px',
      fontStyle: o.bold ? 'bold' : 'normal',
      color,
      align: o.align || 'left',
      stroke: o.stroke,
      strokeThickness: o.strokeThickness || 0,
      lineSpacing: o.lineSpacing || 0,
      wordWrap: o.wrap ? { width: o.wrap } : undefined,
    });
    t.setOrigin(o.ox !== undefined ? o.ox : 0, o.oy !== undefined ? o.oy : 0);
    if (o.glow) {
      t.setShadow(0, 0, o.glow, o.glowBlur || 10, true, true);
      if (o.ox === 0.5) t.setPadding((o.glowBlur || 10) * 2);   // keep the glow from being clipped to a box
    }
    if (o.depth !== undefined) t.setDepth(o.depth);
    return t;
  },

  /** Clickable rounded button. (x, y) is the top-left corner. */
  button(scene, x, y, w, h, label, onClick, o = {}) {
    const color = o.color !== undefined ? o.color : CFG.C.cyan;
    const c = scene.add.container(x + w / 2, y + h / 2);
    const g = scene.add.graphics();
    const t = UI.txt(scene, 0, 0, label, o.size || 16, '#e8fff8', { bold: true, ox: 0.5, oy: 0.5, align: 'center' });
    const hit = scene.add.rectangle(0, 0, w, h, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
    c.add([g, t, hit]);
    if (o.depth !== undefined) c.setDepth(o.depth);
    const btn = { container: c, enabled: true, state: 'idle', color, label: t };
    const draw = () => {
      g.clear();
      const k = btn.color;
      const a = !btn.enabled ? 0.04 : btn.state === 'press' ? 0.5 : btn.state === 'hover' ? 0.3 : 0.14;
      g.fillStyle(0x080d18, 0.94);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
      g.fillStyle(k, a);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
      g.lineStyle(2, k, btn.enabled ? (btn.state === 'idle' ? 0.75 : 1) : 0.25);
      g.strokeRoundedRect(-w / 2, -h / 2, w, h, 8);
      t.setAlpha(btn.enabled ? 1 : 0.4);
    };
    hit.on('pointerover', () => { btn.state = 'hover'; draw(); });
    hit.on('pointerout', () => { btn.state = 'idle'; c.setScale(1); draw(); });
    hit.on('pointerdown', () => { if (btn.enabled) { btn.state = 'press'; c.setScale(0.96); draw(); } });
    hit.on('pointerup', () => {
      const wasPress = btn.state === 'press';
      btn.state = 'hover'; c.setScale(1); draw();
      if (wasPress && btn.enabled) { Sfx.play('click'); onClick(); }
    });
    btn.setLabel = (s) => t.setText(s);
    btn.setEnabled = (v) => { btn.enabled = v; draw(); };
    btn.setColor = (k) => { btn.color = k; draw(); };
    btn.press = () => { if (btn.enabled) { Sfx.play('click'); onClick(); } };
    draw();
    return btn;
  },

  panel(scene, x, y, w, h, o = {}) {
    const g = scene.add.graphics();
    g.fillStyle(o.fill !== undefined ? o.fill : 0x0a0818, o.alpha !== undefined ? o.alpha : 0.92);
    g.fillRoundedRect(x, y, w, h, o.r || 10);
    g.lineStyle(o.lw || 2, o.color !== undefined ? o.color : CFG.C.cyan, o.lineAlpha !== undefined ? o.lineAlpha : 0.55);
    g.strokeRoundedRect(x, y, w, h, o.r || 10);
    if (o.depth !== undefined) g.setDepth(o.depth);
    return g;
  },

  /** Floating text that drifts up and fades. */
  float(scene, x, y, str, o = {}) {
    const t = UI.txt(scene, x, y, str, o.size || 20, o.color || '#ffffff',
      { bold: true, ox: 0.5, oy: 0.5, stroke: '#05040d', strokeThickness: 4, depth: 120 });
    scene.tweens.add({
      targets: t, y: y - (o.rise || 46), alpha: { from: 1, to: 0 }, scale: { from: 0.8, to: o.scale || 1.15 },
      duration: o.duration || 1100, ease: 'Cubic.out', onComplete: () => t.destroy(),
    });
    return t;
  },

  /** Radial burst of glowing sparks. */
  burst(scene, x, y, color = 'cyan', count = 12, o = {}) {
    for (let i = 0; i < count; i++) {
      const s = scene.add.image(x, y, 'glow_' + color).setBlendMode(Phaser.BlendModes.ADD)
        .setScale((o.scale || 0.22) * Phaser.Math.FloatBetween(0.6, 1.3)).setDepth(o.depth || 90);
      const a = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const d = (o.dist || 46) * Phaser.Math.FloatBetween(0.5, 1.2);
      scene.tweens.add({
        targets: s, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, alpha: 0, scale: 0.02,
        duration: (o.life || 560) * Phaser.Math.FloatBetween(0.7, 1.2), ease: 'Cubic.out',
        onComplete: () => s.destroy(),
      });
    }
  },

  /** Five-point star polygon on a Graphics object. */
  star(g, cx, cy, r, fillColor, alpha = 1) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.45;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push({ x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad });
    }
    g.fillStyle(fillColor, alpha);
    g.fillPoints(pts, true);
  },

  /** Page header with title and a back button. */
  header(scene, title, onBack) {
    UI.txt(scene, 480, 48, title, 34, '#e8fff8', { bold: true, ox: 0.5, oy: 0.5, glow: '#35f2d0', glowBlur: 16 });
    if (onBack) UI.button(scene, 20, 20, 110, 36, '< BACK', onBack, { size: 14, color: CFG.C.violet });
  },
};
