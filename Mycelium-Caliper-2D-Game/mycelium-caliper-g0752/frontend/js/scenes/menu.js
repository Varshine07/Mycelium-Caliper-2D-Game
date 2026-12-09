/* Title screen: Play / Continue, Level select, How to play, sound toggle, server status. */
class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }

  create() {
    Backdrop.create(this, { motes: 36, strong: true });
    const cx = CFG.W / 2;

    UI.txt(this, cx, 96, 'MYCELIUM', 74, '#e8fff8', { bold: true, ox: 0.5, oy: 0.5, glow: '#35f2d0', glowBlur: 26 });
    UI.txt(this, cx, 172, 'CALIPER', 74, '#ff9ae8', { bold: true, ox: 0.5, oy: 0.5, glow: '#ff4fd8', glowBlur: 26 });
    UI.txt(this, cx, 226, 'G0752  ·  a vernier puzzle in the subterranean fungal groves', 16, '#8fb5b0', { ox: 0.5, oy: 0.5 });

    this.status = UI.txt(this, cx, 590, 'Checking server…', 13, '#8fb5b0', { ox: 0.5, oy: 0.5, bold: true, depth: 20, stroke: '#05040d', strokeThickness: 3 });
    this.playBtn = UI.button(this, cx - 150, 262, 300, 50, 'PLAY', () => this.play(), { size: 20 });
    this.levelsBtn = UI.button(this, cx - 150, 322, 300, 44, 'LEVEL SELECT', () => this.scene.start('Levels'), { size: 16, color: CFG.C.violet });
    UI.button(this, cx - 150, 376, 300, 44, 'HOW TO PLAY', () => this.scene.start('HowTo'), { size: 16, color: CFG.C.amber });
    this.muteBtn = UI.button(this, cx - 150, 430, 300, 38, Sfx.muted ? 'SOUND: OFF' : 'SOUND: ON',
      () => { Sfx.toggleMute(); this.muteBtn.setLabel(Sfx.muted ? 'SOUND: OFF' : 'SOUND: ON'); }, { size: 14, color: CFG.C.dim });
    this.retryBtn = UI.button(this, cx - 110, 604, 220, 26, 'RETRY CONNECTION', () => this.connect(), { size: 11, color: CFG.C.danger, depth: 20 });
    this.retryBtn.container.setVisible(false);
    this.playBtn.setEnabled(false); this.levelsBtn.setEnabled(false);

    this.drawRover();
    this.input.keyboard.on('keydown-ENTER', () => this.play());
    this.connect();
  }

  drawRover() {
    // the vehicle patrols the tunnel at the bottom of the title screen
    const y = 530;
    const floor = this.add.graphics();
    floor.fillStyle(0x0b1d22, 1); floor.fillRect(0, y + 18, CFG.W, 40);
    floor.lineStyle(2, CFG.C.cyan, 0.5); floor.lineBetween(0, y + 18, CFG.W, y + 18);
    for (let i = 0; i < 10; i++) {
      this.add.image(40 + i * 100 + (i % 2) * 20, y + 18, 'shroom' + (i % 5)).setOrigin(0.5, 1).setScale(0.8 + (i % 3) * 0.2).setAlpha(0.85);
    }
    const rover = this.add.container(-60, y);
    const body = this.add.image(0, 0, 'rover');
    const glow = this.add.image(26, 0, 'glow_amber').setBlendMode(Phaser.BlendModes.ADD).setScale(0.8).setAlpha(0.5);
    const claw = this.add.graphics();
    claw.fillStyle(0x93a2ad, 1); claw.fillRect(20, -9, 12, 3); claw.fillRect(20, 6, 12, 3); claw.fillRect(18, -9, 3, 18);
    rover.add([glow, body, claw]);
    this.tweens.add({ targets: rover, x: CFG.W + 60, duration: 11000, repeat: -1, ease: 'Linear' });
    this.tweens.add({ targets: body, y: { from: -1, to: 1 }, duration: 120, yoyo: true, repeat: -1 });
  }

  async connect() {
    this.retryBtn.container.setVisible(false);
    this.status.setText('Checking server…').setColor('#8fb5b0');
    try {
      const h = await Net.guard(() => Api.health(), { label: 'Waking the server…' });
      const lv = await Net.guard(() => Api.levels(), { label: 'Loading levels…' });
      this.levels = lv.levels;
      this.status.setText('● Server online  ·  ' + h.levels + ' levels  ·  ' + Api.base).setColor('#9dff5c');
      const next = Math.max(0, this.levels.filter((l) => l.unlocked).length - 1);
      this.nextLevel = next;
      const any = this.levels.some((l) => l.stars > 0);
      this.playBtn.setLabel(any ? 'CONTINUE  ·  LEVEL ' + (next + 1) : 'PLAY');
      this.playBtn.setEnabled(true); this.levelsBtn.setEnabled(true);
    } catch (e) {
      this.status.setText('● Server offline  ·  ' + Api.base).setColor('#ff5a3c');
      this.retryBtn.container.setVisible(true);
    }
  }

  play() {
    if (!this.playBtn.enabled) return;
    this.scene.start('Game', { level: this.nextLevel || 0 });
  }
}
