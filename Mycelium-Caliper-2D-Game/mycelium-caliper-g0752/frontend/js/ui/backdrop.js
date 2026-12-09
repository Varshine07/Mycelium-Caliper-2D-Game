/* Animated subterranean backdrop: gradient cave, faint hyphae web, glowing giant
 * mushroom silhouettes and drifting spores. */
const Backdrop = {
  create(scene, o = {}) {
    const motes = o.motes !== undefined ? o.motes : 26;
    const strong = o.strong || false;
    scene.add.image(CFG.W / 2, CFG.H / 2, 'bg_grad').setDepth(-100);

    // faint web of hyphae threads
    const web = scene.add.graphics().setDepth(-95);
    const r = Art.rng(77);
    web.lineStyle(1, CFG.C.cyan, strong ? 0.12 : 0.07);
    for (let i = 0; i < 30; i++) {
      let x = r() * CFG.W; let y = r() * CFG.H;
      web.beginPath(); web.moveTo(x, y);
      for (let s = 0; s < 6; s++) { x += (r() - 0.5) * 120; y += (r() - 0.3) * 70; web.lineTo(x, y); }
      web.strokePath();
    }

    // giant glowing mushrooms in the dark
    const spots = [[70, 628, 1.0, 0, 1], [892, 636, 1.15, 1, -1], [300, 650, 0.7, 2, 1], [690, 652, 0.8, 0, -1],
      [18, 330, 0.55, 1, 1], [948, 260, 0.6, 2, -1]];
    spots.forEach(([x, y, sc, v, flip], i) => {
      const glowKey = ['glow_cyan', 'glow_magenta', 'glow_violet'][v];
      const glow = scene.add.image(x, y - 90 * sc, glowKey).setBlendMode(Phaser.BlendModes.ADD)
        .setScale(4.2 * sc).setAlpha(strong ? 0.3 : 0.16).setDepth(-90);
      scene.tweens.add({ targets: glow, alpha: glow.alpha * 0.45, duration: 2400 + i * 400, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      scene.add.image(x, y, 'bigshroom' + v).setOrigin(0.5, 1).setScale(sc * flip, sc)
        .setAlpha(strong ? 0.5 : 0.24).setDepth(-89);
    });

    // drifting spores
    const keys = ['glow_cyan', 'glow_lime', 'glow_magenta', 'glow_amber'];
    for (let i = 0; i < motes; i++) {
      const m = scene.add.image(Phaser.Math.Between(0, CFG.W), Phaser.Math.Between(60, CFG.H), Phaser.Math.RND.pick(keys))
        .setBlendMode(Phaser.BlendModes.ADD).setScale(Phaser.Math.FloatBetween(0.07, 0.2))
        .setAlpha(Phaser.Math.FloatBetween(0.25, 0.7)).setDepth(-80);
      scene.tweens.add({
        targets: m, y: m.y - Phaser.Math.Between(50, 150), x: m.x + Phaser.Math.Between(-50, 50),
        alpha: m.alpha * 0.2, duration: Phaser.Math.Between(4000, 9000), yoyo: true, repeat: -1,
        ease: 'Sine.inOut', delay: Phaser.Math.Between(0, 2500),
      });
    }
  },
};
