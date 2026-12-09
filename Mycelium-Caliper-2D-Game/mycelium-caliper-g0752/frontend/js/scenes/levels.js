/* Level select: cards show lock state, stars and best score from the backend. */
class LevelsScene extends Phaser.Scene {
  constructor() { super('Levels'); }

  async create() {
    Backdrop.create(this, { motes: 20 });
    UI.header(this, 'SELECT A GROVE', () => this.scene.start('Menu'));
    this.input.keyboard.on('keydown-ESC', () => this.scene.start('Menu'));
    let levels;
    try {
      levels = (await Net.guard(() => Api.levels(), { label: 'Loading levels…' })).levels;
    } catch (e) { this.scene.start('Menu'); return; }
    if (!this.scene.isActive()) return;

    const cw = 270; const ch = 180; const gap = 24;
    const x0 = (CFG.W - (3 * cw + 2 * gap)) / 2;
    levels.forEach((lv, i) => {
      const x = x0 + (i % 3) * (cw + gap); const y = 110 + Math.floor(i / 3) * (ch + gap + 10);
      const col = lv.unlocked ? CFG.C.cyan : CFG.C.dim;
      UI.panel(this, x, y, cw, ch, { color: col, lineAlpha: lv.unlocked ? 0.7 : 0.25, alpha: lv.unlocked ? 0.92 : 0.7 });
      UI.txt(this, x + 14, y + 10, 'LEVEL ' + (lv.index + 1), 12, '#8fb5b0', { bold: true });
      UI.txt(this, x + 14, y + 26, lv.name, 21, lv.unlocked ? '#e8fff8' : '#6a7f86', { bold: true });
      UI.txt(this, x + 14, y + 58, lv.parts_total + ' parts  ·  ' + lv.budget + ' moves  ·  hull ' + lv.max_hull, 12, '#8fb5b0', { mono: true });
      const sg = this.add.graphics();
      for (let k = 0; k < 3; k++) {
        if (k < lv.stars) UI.star(sg, x + 30 + k * 34, y + 98, 13, CFG.C.amber, 1);
        else UI.star(sg, x + 30 + k * 34, y + 98, 13, 0x2a3350, 1);
      }
      if (lv.unlocked) {
        UI.txt(this, x + 14, y + 112, lv.best_score ? 'Best score  ' + lv.best_score : 'Not cleared yet', 13, lv.best_score ? '#ffc94d' : '#8fb5b0', { mono: true, bold: true });
        UI.button(this, x + 14, y + ch - 44, cw - 28, 34, lv.stars ? 'REPLAY' : 'ENTER', () => this.scene.start('Game', { level: lv.index }), { size: 14 });
      } else {
        UI.txt(this, x + 14, y + 128, 'LOCKED', 15, '#ff5a3c', { bold: true });
        UI.txt(this, x + 14, y + 150, 'Clear level ' + lv.index + ' to unlock.', 12, '#8fb5b0');
      }
    });
  }
}
