/* Phaser bootstrap. Renderer is forced to CANVAS: pure 2D, no WebGL. */
window.addEventListener('load', () => {
  window.__game = new Phaser.Game({   // exposed for the e2e test script
    type: Phaser.CANVAS,
    parent: 'game',
    width: CFG.W,
    height: CFG.H,
    backgroundColor: '#05040d',
    banner: false,
    disableContextMenu: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [BootScene, MenuScene, LevelsScene, HowToScene, GameScene],
  });
});
