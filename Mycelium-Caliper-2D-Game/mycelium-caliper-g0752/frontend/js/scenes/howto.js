/* Rules and controls. */
class HowToScene extends Phaser.Scene {
  constructor() { super('HowTo'); }

  create() {
    Backdrop.create(this, { motes: 16 });
    UI.header(this, 'HOW TO PLAY', () => this.scene.start('Menu'));
    this.input.keyboard.on('keydown-ESC', () => this.scene.start('Menu'));
    UI.panel(this, 40, 90, 880, 520, { color: CFG.C.violet, lineAlpha: 0.5 });

    const steps = [
      ['1', CFG.C.cyan, 'Drive the vehicle to the INTAKE (I). Every step costs 1 move.'],
      ['2', CFG.C.violet, 'Set the vernier jaws to the part\'s required width with Q/E (±1.0 mm) and Z/X (±0.1 mm). Each click costs 1 move.'],
      ['3', CFG.C.amber, 'GRIP with SPACE (1 move). Inside the tolerance the part holds. An EXACT width match refunds moves - nothing else does.'],
      ['4', CFG.C.lime, 'Carry the part to the bin whose width range contains it and press SPACE. A wrong bin costs 2 moves.'],
      ['5', CFG.C.danger, 'Never touch a dormant SPORE POD: it bursts for -3 moves and -1 hull. Rock walls just block you (free).'],
      ['6', CFG.C.magenta, 'Calibration nodes (K) snap the jaws to 5.0 mm - useful, but they also reset your setting.'],
    ];
    steps.forEach(([n, col, text], i) => {
      const y = 108 + i * 52;
      const g = this.add.graphics(); g.fillStyle(col, 1); g.fillCircle(72, y + 16, 14);
      UI.txt(this, 72, y + 16, n, 16, '#05040d', { bold: true, ox: 0.5, oy: 0.5 });
      UI.txt(this, 100, y + 2, text, 15, '#e8fff8', { wrap: 790, lineSpacing: 2 });
    });

    UI.txt(this, 60, 428, 'Win by sorting every part. Lose when your move budget or hull reaches zero. Stars reward finishing near par.', 14, '#ffc94d', { bold: true, wrap: 820 });
    const keys = [['Drive', 'Arrows / WASD'], ['Jaws ±1.0 mm', 'Q / E'], ['Jaws ±0.1 mm', 'Z / X'], ['Grip / drop', 'SPACE or ENTER'], ['Restart · Pause · Mute', 'R · ESC · M']];
    keys.forEach(([a, b], i) => {
      const y = 474 + i * 25;
      UI.txt(this, 100, y, a, 14, '#8fb5b0', { bold: true });
      UI.txt(this, 340, y, b, 14, '#35f2d0', { mono: true, bold: true });
    });
    UI.txt(this, 560, 474, 'All rules are enforced by the FastAPI\nbackend - the browser only sends what you\ndo and draws what the server answers.', 13, '#8fb5b0', { lineSpacing: 5 });
    UI.button(this, CFG.W / 2 - 100, 560, 200, 38, 'GOT IT', () => this.scene.start('Menu'), { size: 15 });
  }
}
