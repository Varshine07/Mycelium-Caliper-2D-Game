/* Generates all procedural textures, then opens the menu. */
class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  create() {
    Art.generate(this);
    // Browsers only allow audio after a user gesture: start the ambient drone on the first one.
    const unlock = () => { Sfx.ambient(); };
    this.input.once('pointerdown', unlock);
    this.input.keyboard.once('keydown', unlock);
    this.scene.start('Menu');
  }
}
