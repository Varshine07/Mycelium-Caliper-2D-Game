/* Gameplay scene.
 *
 * The browser NEVER decides a rule. Each key press / button becomes an HTTP request
 * (move / jaw / interact); the backend validates it and answers with `events` + new `state`,
 * which this scene animates and displays. Requests are serialised through a small queue so
 * moves are applied in the order they were pressed.
 */
const HEADING_ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
const KEY_ACTIONS = {
  ArrowUp: ['move', 'up'], KeyW: ['move', 'up'],
  ArrowDown: ['move', 'down'], KeyS: ['move', 'down'],
  ArrowLeft: ['move', 'left'], KeyA: ['move', 'left'],
  ArrowRight: ['move', 'right'], KeyD: ['move', 'right'],
  KeyQ: ['jaw', -10], KeyE: ['jaw', 10], KeyZ: ['jaw', -1], KeyX: ['jaw', 1],
  Space: ['interact'], Enter: ['interact'],
};

class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }

  init(data) { this.levelIndex = (data && data.level) || 0; }

  create() {
    this.gameId = null;
    this.finished = false;
    this.busy = false;
    this.queue = [];
    this.overlay = null;
    this.lastAct = 0;
    this.shownPart = -1;
    this.spores = {};
    this.bins = {};

    Backdrop.create(this, { motes: 14 });
    this.setupInput();
    this.startGame();
  }

  // ---------------------------------------------------------------- setup
  async startGame() {
    try {
      const res = await Net.guard(() => Api.newGame(this.levelIndex), { label: 'Planting the grove…' });
      if (!this.sys.isActive()) return;
      this.gameId = res.game_id; this.layout = res.level; this.state = res.state;
    } catch (e) {
      if (e.kind === 'client') Net.toast(e.message);
      this.scene.start('Menu');
      return;
    }
    this.buildBoard();
    this.hud = new Hud(this, this.layout, {
      jaw: (d) => this.dispatch('jaw', d), move: (d) => this.dispatch('move', d),
      interact: () => this.dispatch('interact'), restart: () => this.restart(),
      pause: () => this.pause(), mute: () => this.toggleMute(),
    });
    this.caliper = new CaliperDisplay(this, CFG.BX, 498, 660, 136);
    this.add.image(CFG.W / 2, CFG.H / 2, 'vignette').setDepth(45);
    this.refresh(true);
    this.hud.message(this.layout.hint, '#bff');
  }

  tc(x, y) { return { x: CFG.BX + x * CFG.T + CFG.T / 2, y: CFG.BY + y * CFG.T + CFG.T / 2 }; }

  isWall(x, y) {
    const m = this.layout.map;
    return y < 0 || x < 0 || y >= m.length || x >= m[0].length || m[y][x] === '#';
  }

  buildBoard() {
    const T = CFG.T; const lay = this.layout; const map = lay.map;
    const rnd = Art.rng(1000 + lay.index * 13);
    const floors = [];

    for (let y = 0; y < lay.height; y++) {
      for (let x = 0; x < lay.width; x++) {
        const p = this.tc(x, y);
        if (map[y][x] === '#') this.add.image(p.x, p.y, 'rock' + ((x * 7 + y * 3) % 3)).setDepth(10);
        else { this.add.image(p.x, p.y, 'floor' + ((x + y) % 2)).setDepth(10); floors.push([x, y]); }
      }
    }

    // glowing rim where tunnels meet rock
    const rim = this.add.graphics().setDepth(11).setBlendMode(Phaser.BlendModes.ADD);
    floors.forEach(([x, y]) => {
      const x0 = CFG.BX + x * T; const y0 = CFG.BY + y * T;
      [[0, -1, x0, y0, x0 + T, y0], [0, 1, x0, y0 + T, x0 + T, y0 + T],
        [-1, 0, x0, y0, x0, y0 + T], [1, 0, x0 + T, y0, x0 + T, y0 + T]].forEach(([dx, dy, ax, ay, bx, by]) => {
        if (this.isWall(x + dx, y + dy)) {
          rim.lineStyle(7, CFG.C.cyan, 0.08); rim.lineBetween(ax, ay, bx, by);
          rim.lineStyle(2, CFG.C.cyan, 0.5); rim.lineBetween(ax, ay, bx, by);
        }
      });
    });

    // fungal decor peeking out of the rock
    let glows = 0;
    for (let y = 0; y < lay.height; y++) {
      for (let x = 0; x < lay.width; x++) {
        if (map[y][x] !== '#') continue;
        let near = false;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!this.isWall(x + dx, y + dy)) near = true;
        if (!near || rnd() > 0.42) continue;
        const p = this.tc(x, y);
        const crystal = rnd() < 0.2;
        const vi = Math.floor(rnd() * 5);
        const key = crystal ? 'crystal' + (rnd() < 0.5 ? 0 : 1) : 'shroom' + vi;
        const sc = (crystal ? 0.75 : 0.5) + rnd() * 0.3;
        const ox = (rnd() - 0.5) * 12;
        const img = this.add.image(p.x + ox, p.y + T * 0.42, key).setOrigin(0.5, 1).setScale(sc).setDepth(13);
        if (glows < 26) {
          glows++;
          const gk = crystal ? (key === 'crystal0' ? 'glow_cyan' : 'glow_magenta') : 'glow_' + Art.SHROOMS[vi].glow;
          const gl = this.add.image(img.x, img.y - 12, gk).setBlendMode(Phaser.BlendModes.ADD).setScale(0.55).setAlpha(0.32).setDepth(12);
          this.tweens.add({ targets: gl, alpha: 0.12, duration: 1400 + rnd() * 1600, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: rnd() * 1500 });
        }
      }
    }

    this.buildHyphae(floors);

    // dormant spore pods, calibration nodes, intake, bins
    for (let y = 0; y < lay.height; y++) {
      for (let x = 0; x < lay.width; x++) {
        const ch = map[y][x]; const p = this.tc(x, y);
        if (ch === 'S') this.addSpore(x, y, p);
        else if (ch === 'K') {
          const gl = this.add.image(p.x, p.y, 'glow_amber').setBlendMode(Phaser.BlendModes.ADD).setScale(0.9).setAlpha(0.35).setDepth(14);
          this.tweens.add({ targets: gl, alpha: 0.12, duration: 1100, yoyo: true, repeat: -1 });
          const k = this.add.image(p.x, p.y, 'calib').setDepth(15);
          this.tweens.add({ targets: k, angle: 360, duration: 9000, repeat: -1 });
          UI.txt(this, p.x, p.y + 1, 'K', 11, '#05040d', { bold: true, ox: 0.5, oy: 0.5, depth: 16 });
        } else if (ch === 'I') {
          const gl = this.add.image(p.x, p.y, 'glow_amber').setBlendMode(Phaser.BlendModes.ADD).setScale(1.1).setAlpha(0.3).setDepth(14);
          this.tweens.add({ targets: gl, alpha: 0.1, duration: 900, yoyo: true, repeat: -1 });
          this.add.image(p.x, p.y, 'intake').setDepth(15);
          UI.txt(this, p.x, p.y + 17, 'IN', 9, '#ffc94d', { bold: true, ox: 0.5, oy: 0.5, depth: 17 });
        } else if (lay.bins[ch]) this.addBin(ch, p);
      }
    }
    this.intakePart = this.add.graphics().setDepth(18);
    const ip = this.tc(lay.intake[0], lay.intake[1]);
    this.intakePart.setPosition(ip.x, ip.y - 3);

    // the vehicle
    const sp = this.tc(lay.start[0], lay.start[1]);
    this.rover = this.add.container(sp.x, sp.y).setDepth(30);
    this.headlight = this.add.image(30, 0, 'glow_amber').setBlendMode(Phaser.BlendModes.ADD).setScale(1.0).setAlpha(0.28);
    this.roverBody = this.add.image(0, 0, 'rover');
    this.claw = this.add.graphics();
    // visuals live in an inner container that does the TURNING; the outer one does the MOVING,
    // so killing a move tween can never cancel a turn.
    this.roverRot = this.add.container(0, 0, [this.headlight, this.roverBody, this.claw]);
    this.rover.add(this.roverRot);
    this.rover.setScale(0.86);

    // frame around the board
    const fr = this.add.graphics().setDepth(46);
    fr.lineStyle(3, CFG.C.cyan, 0.45);
    fr.strokeRoundedRect(CFG.BX - 2, CFG.BY - 2, lay.width * T + 4, lay.height * T + 4, 6);
  }

  buildHyphae(floors) {
    const T = CFG.T; const rnd = Art.rng(555 + this.layout.index);
    const set = new Set(floors.map(([x, y]) => x + ',' + y));
    const g = this.add.graphics().setDepth(12).setBlendMode(Phaser.BlendModes.ADD);
    const edges = [];
    floors.forEach(([x, y]) => {
      const a = this.tc(x, y);
      [[1, 0], [0, 1]].forEach(([dx, dy]) => {
        if (!set.has((x + dx) + ',' + (y + dy))) return;
        const b = this.tc(x + dx, y + dy);
        const mx = (a.x + b.x) / 2 + (rnd() - 0.5) * 9; const my = (a.y + b.y) / 2 + (rnd() - 0.5) * 9;
        const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(a.x, a.y), new Phaser.Math.Vector2(mx, my), new Phaser.Math.Vector2(b.x, b.y));
        const pts = curve.getPoints(8);
        g.lineStyle(5, CFG.C.cyan, 0.05); g.strokePoints(pts);
        g.lineStyle(1.5, CFG.C.cyan, 0.38); g.strokePoints(pts);
        edges.push([[x, y], [x + dx, y + dy]]);
      });
      g.fillStyle(CFG.C.lime, 0.35); g.fillCircle(a.x, a.y, 2.2);
      if (rnd() < 0.55) {   // little twig
        const ang = rnd() * Math.PI * 2; const len = 6 + rnd() * 8;
        g.lineStyle(1, CFG.C.lime, 0.28);
        g.lineBetween(a.x, a.y, a.x + Math.cos(ang) * len, a.y + Math.sin(ang) * len);
      }
    });
    // signals pulsing through the network
    const nbrs = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => set.has((x + dx) + ',' + (y + dy))).map(([dx, dy]) => [x + dx, y + dy]);
    for (let i = 0; i < Math.min(8, floors.length); i++) {
      let cur = floors[Math.floor(rnd() * floors.length)];
      const s = this.add.image(0, 0, 'glow_cyan').setBlendMode(Phaser.BlendModes.ADD).setScale(0.16).setAlpha(0.85).setDepth(12);
      const p0 = this.tc(cur[0], cur[1]); s.setPosition(p0.x, p0.y);
      const hop = () => {
        if (!this.sys.isActive()) return;
        const ns = nbrs(cur[0], cur[1]); if (!ns.length) return;
        const nx = ns[Math.floor(Math.random() * ns.length)]; const p = this.tc(nx[0], nx[1]);
        cur = nx;
        this.tweens.add({ targets: s, x: p.x, y: p.y, duration: 500 + Math.random() * 500, ease: 'Sine.inOut', onComplete: hop });
      };
      this.time.delayedCall(Math.random() * 1500, hop);
    }
  }

  addSpore(x, y, p) {
    const gl = this.add.image(p.x, p.y, 'glow_red').setBlendMode(Phaser.BlendModes.ADD).setScale(0.95).setAlpha(0.22).setDepth(14);
    this.tweens.add({ targets: gl, alpha: 0.06, duration: 1700 + (x * 97 + y * 53) % 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    const img = this.add.image(p.x, p.y, 'spore').setDepth(16);
    this.tweens.add({ targets: img, scaleY: { from: 1, to: 1.06 }, scaleX: { from: 1, to: 0.97 }, duration: 1900, yoyo: true, repeat: -1, ease: 'Sine.inOut', delay: (x * 211 + y * 97) % 900 });
    this.spores[x + ',' + y] = { img, gl };
  }

  addBin(letter, p) {
    const col = CFG.BIN[letter]; const T = CFG.T;
    const gl = this.add.image(p.x, p.y, 'glow_white').setBlendMode(Phaser.BlendModes.ADD).setScale(1.2).setAlpha(0.25).setDepth(14);
    const c = this.add.container(p.x, p.y).setDepth(16);
    const g = this.add.graphics();
    g.fillStyle(0x0a1020, 1); g.fillRoundedRect(-T / 2 + 3, -T / 2 + 3, T - 6, T - 6, 8);
    g.fillStyle(col, 0.22); g.fillRoundedRect(-T / 2 + 3, -T / 2 + 3, T - 6, T - 6, 8);
    g.lineStyle(3, col, 1); g.strokeRoundedRect(-T / 2 + 3, -T / 2 + 3, T - 6, T - 6, 8);
    g.lineStyle(2, col, 0.5); g.strokeRoundedRect(-T / 2 + 9, -T / 2 + 9, T - 18, T - 18, 4);
    const t = UI.txt(this, 0, 0, letter, 22, CFG.hex(col), { bold: true, ox: 0.5, oy: 0.5 });
    c.add([g, t]);
    this.tweens.add({ targets: gl, alpha: 0.1, duration: 1300, yoyo: true, repeat: -1 });
    this.bins[letter] = { c, gl, p, col };
  }

  // -------------------------------------------------------------- refresh
  refresh(snap) {
    const st = this.state;
    if (snap) {
      const p = this.tc(st.rover[0], st.rover[1]);
      this.rover.setPosition(p.x, p.y);
      this.roverRot.rotation = HEADING_ANGLE[st.heading];
      this.shownPart = -1;
    }
    this.hud.update(st);
    this.caliper.set(st.caliper, st.current_part, st.grip, st.carrying);
    if (snap) this.caliper.snap();
    this.drawClaw();
    this.drawIntakePart();
  }

  /** Jaw gap on the vehicle's claw mirrors the caliper opening. */
  drawClaw() {
    const st = this.state; const g = this.claw;
    const gap = 3 + (st.jaw / 10) * 1.4;
    g.clear();
    g.fillStyle(0x93a2ad, 1);
    g.fillRect(14, -gap / 2 - 5, 3, gap + 10);
    g.fillRect(14, -gap / 2 - 4, 13, 4);
    g.fillRect(14, gap / 2, 13, 4);
    g.fillStyle(0xdbe6eb, 1);
    g.fillRect(14, -gap / 2 - 4, 13, 1.4); g.fillRect(14, gap / 2, 13, 1.4);
    if (st.carrying) {
      g.fillStyle(0xe2a84a, 1); g.fillRect(19, -gap / 2, 7, gap);
      g.fillStyle(0xffe19a, 1); g.fillRect(19, -gap / 2, 7, 2);
    }
  }

  drawIntakePart() {
    const st = this.state; const g = this.intakePart; g.clear();
    const p = st.current_part;
    if (!p || st.carrying) { this.shownPart = -1; return; }
    const w = Phaser.Math.Clamp((p.width / 10) * 2.6, 6, 30);
    g.fillStyle(0xe2a84a, 1); g.fillRect(-w / 2, -8, w, 16);
    g.fillStyle(0xffe19a, 1); g.fillRect(-w / 2, -8, w, 4);
    g.lineStyle(1, 0x5c3b0c, 1); g.strokeRect(-w / 2, -8, w, 16);
    if (this.shownPart !== p.index) {
      this.shownPart = p.index;
      this.tweens.add({ targets: g, scaleX: { from: 0.2, to: 1 }, scaleY: { from: 0.2, to: 1 }, alpha: { from: 0, to: 1 }, duration: 260, ease: 'Back.out' });
    }
  }

  update(time, delta) {
    if (this.caliper) this.caliper.update(time, delta);
  }

  // ---------------------------------------------------------------- input
  setupInput() {
    const kb = this.input.keyboard;
    kb.addCapture('UP,DOWN,LEFT,RIGHT,SPACE');
    this._onKey = (e) => this.onKey(e);
    kb.on('keydown', this._onKey);
    this.events.once('shutdown', () => { kb.off('keydown', this._onKey); kb.removeCapture('UP,DOWN,LEFT,RIGHT,SPACE'); });
  }

  onKey(e) {
    const k = e.code;
    if (k === 'KeyM') { this.toggleMute(); return; }
    if (this.overlay) {
      if (k === 'Escape' && this.overlay.esc) this.overlay.esc();
      else if ((k === 'Enter' || k === 'Space') && this.overlay.enter) this.overlay.enter();
      return;
    }
    if (!this.hud) return;
    if (k === 'Escape') { this.pause(); return; }
    if (k === 'KeyR') { this.restart(); return; }
    const a = KEY_ACTIONS[k];
    if (a) this.dispatch(a[0], a[1], e.repeat);
  }

  toggleMute() {
    Sfx.toggleMute();
    if (this.hud) this.hud.setMuteLabel();
    if (this.overlay && this.overlay.refreshMute) this.overlay.refreshMute();
  }

  dispatch(kind, arg, isRepeat = false) {
    if (this.overlay || this.finished || !this.gameId) return;
    const now = this.time.now;
    if (isRepeat && (this.busy || this.queue.length || now - this.lastAct < 90)) return;
    if (this.queue.length >= 4) return;
    this.queue.push({ kind, arg });
    this.lastAct = now;
    this.pump();
  }

  async pump() {
    if (this.busy) return;
    this.busy = true;
    try {
      while (this.queue.length && !this.finished && !this.overlay) await this.perform(this.queue.shift());
    } finally { this.busy = false; }
  }

  async perform(a) {
    const id = this.gameId; const before = this.state.actions;
    const call = a.kind === 'move' ? () => Api.move(id, a.arg) : a.kind === 'jaw' ? () => Api.jaw(id, a.arg) : () => Api.interact(id);
    let res;
    try {
      res = await Net.guard(async (attempt) => {
        if (attempt > 0) {
          // A retry after a lost reply must not apply the action twice: check what the server already did.
          const cur = await Api.getGame(id);
          if (cur.state.actions !== before) return { events: [], state: cur.state, progress: null, new_best: false };
        }
        return call();
      }, { label: 'Sending…' });
    } catch (e) {
      this.queue.length = 0;
      if (e.handled) { this.hud.message('Connection problem - press a key to try again.', '#ff5a3c'); return; }
      this.hud.message(e.message, '#ff5a3c');
      if (e.code === 'no_such_game') { Net.toast('Game session expired - starting over.'); this.scene.restart({ level: this.levelIndex }); }
      return;
    }
    this.state = res.state;
    this.playEvents(res.events);
    this.refresh(false);
    if (this.state.status !== 'playing' && !this.finished) this.finish(res);
  }

  // --------------------------------------------------------------- events
  rotateTo(heading) {
    const target = HEADING_ANGLE[heading];
    let d = target - this.roverRot.rotation;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.tweens.killTweensOf(this.roverRot);
    this.tweens.add({ targets: this.roverRot, rotation: this.roverRot.rotation + d, duration: 110, ease: 'Sine.out' });
  }

  moveRoverTo(cell) {
    const p = this.tc(cell[0], cell[1]);
    this.tweens.killTweensOf(this.rover);
    this.tweens.add({ targets: this.rover, x: p.x, y: p.y, duration: 120, ease: 'Sine.inOut' });
    this.tweens.add({ targets: this.roverBody, scaleY: { from: 1, to: 0.94 }, duration: 60, yoyo: true });
  }

  jerk(cell) {
    const p = this.tc(this.state.rover[0], this.state.rover[1]);
    const q = this.tc(cell[0], cell[1]);
    const dx = (q.x - p.x) * 0.22; const dy = (q.y - p.y) * 0.22;
    this.tweens.killTweensOf(this.rover);
    this.rover.setPosition(p.x, p.y);
    this.tweens.add({ targets: this.rover, x: p.x + dx, y: p.y + dy, duration: 70, yoyo: true, ease: 'Sine.out' });
  }

  playEvents(events) {
    const st = this.state; const hud = this.hud;
    const rp = () => ({ x: this.rover.x, y: this.rover.y });
    for (const ev of events) {
      switch (ev.type) {
        case 'moved':
          this.rotateTo(st.heading); this.moveRoverTo(ev.to); Sfx.play('move');
          UI.burst(this, this.tc(ev.from[0], ev.from[1]).x, this.tc(ev.from[0], ev.from[1]).y, 'lime', 2, { scale: 0.1, dist: 10, life: 320, depth: 25 });
          break;
        case 'blocked':
          this.rotateTo(st.heading); this.jerk(ev.pos); Sfx.play('bump');
          hud.message('Solid rock - the tunnel is blocked (no move spent).', '#8fb5b0');
          break;
        case 'spore_hit': {
          this.rotateTo(st.heading); this.jerk(ev.pos); Sfx.play('spore');
          const sp = this.spores[ev.pos[0] + ',' + ev.pos[1]];
          const p = this.tc(ev.pos[0], ev.pos[1]);
          if (sp) this.tweens.add({ targets: sp.img, scale: { from: 1.6, to: 1 }, duration: 380, ease: 'Back.out' });
          UI.burst(this, p.x, p.y, 'lime', 12, { dist: 52 }); UI.burst(this, p.x, p.y, 'amber', 8, { dist: 40 });
          this.cameras.main.shake(240, 0.007); this.cameras.main.flash(180, 255, 70, 40);
          UI.float(this, p.x, p.y - 20, '-' + ev.cost + ' MOVES  -1 HULL', { color: '#ff7a5c', size: 20 });
          hud.message('A dormant spore pod burst! -' + ev.cost + ' moves, hull ' + ev.hull + ' left.', '#ff7a5c');
          break;
        }
        case 'calibrated': {
          Sfx.play('calibrate');
          const p = this.tc(ev.pos[0], ev.pos[1]);
          UI.burst(this, p.x, p.y, 'amber', 10, { dist: 40 });
          UI.float(this, p.x, p.y - 22, 'JAWS = 5.0 mm', { color: '#ffc94d', size: 16 });
          hud.message('Calibration node: jaws snapped to 5.0 mm.', '#ffc94d');
          break;
        }
        case 'jaw':
          Sfx.play('jaw');
          hud.message('Jaws set to ' + CFG.mm(ev.value) + ' mm.', '#bff');
          break;
        case 'jaw_locked': hud.message('Jaws are locked while you carry a part.', '#ffc94d'); Sfx.play('bump'); break;
        case 'jaw_limit': hud.message('Jaws are at their limit (0.0 - 12.0 mm). No move spent.', '#ffc94d'); Sfx.play('bump'); break;
        case 'grip_exact': {
          Sfx.play('grip_exact'); const p = rp();
          UI.burst(this, p.x, p.y, 'lime', 16, { dist: 56 }); UI.burst(this, p.x, p.y, 'white', 6, { dist: 30 });
          UI.float(this, p.x, p.y - 26, 'EXACT!  +' + ev.refund + ' MOVES', { color: '#9dff5c', size: 22 });
          if (ev.combo > 1) UI.float(this, p.x, p.y - 56, 'COMBO ×' + ev.combo, { color: '#ffc94d', size: 18, duration: 1300 });
          this.cameras.main.flash(120, 120, 255, 140);
          hud.message('EXACT MATCH! Gripped and ' + ev.refund + ' moves refunded.', '#9dff5c');
          break;
        }
        case 'grip_ok':
          Sfx.play('grip_ok'); UI.burst(this, rp().x, rp().y, 'amber', 6, { dist: 26 });
          hud.message('Grip holds - within tolerance (no refund). Find the right bin!', '#ffc94d');
          break;
        case 'grip_slip': {
          Sfx.play('slip'); const p = rp();
          this.tweens.add({ targets: this.rover, angle: this.rover.angle + 6, duration: 50, yoyo: true, repeat: 2 });
          UI.float(this, p.x, p.y - 22, 'SLIPPED  ' + (ev.diff > 0 ? '+' : '') + (ev.diff / 10).toFixed(1) + ' mm', { color: '#ff7a5c', size: 18 });
          hud.message('The part slipped - jaws off by ' + (ev.diff > 0 ? '+' : '') + (ev.diff / 10).toFixed(1) + ' mm (-1 move).', '#ff7a5c');
          break;
        }
        case 'sorted': {
          Sfx.play('sorted');
          const b = this.bins[ev.bin]; const p = rp();
          const fly = this.add.graphics().setDepth(40).setPosition(p.x, p.y);
          fly.fillStyle(0xe2a84a, 1); fly.fillRect(-9, -6, 18, 12);
          this.tweens.add({ targets: fly, x: b.p.x, y: b.p.y, scale: 0.3, alpha: 0, duration: 420, ease: 'Cubic.in', onComplete: () => fly.destroy() });
          this.time.delayedCall(380, () => {
            this.tweens.add({ targets: b.c, scale: { from: 1.3, to: 1 }, duration: 260, ease: 'Back.out' });
            UI.burst(this, b.p.x, b.p.y, 'white', 10, { dist: 44 });
            UI.float(this, b.p.x, b.p.y - 24, '+' + ev.points, { color: '#ffc94d', size: 22 });
          });
          hud.message('Sorted into bin ' + ev.bin + '! +' + ev.points + ' points.', '#9dff5c');
          break;
        }
        case 'rejected': {
          Sfx.play('reject');
          const b = this.bins[ev.bin];
          this.tweens.add({ targets: b.c, x: b.p.x + 5, duration: 45, yoyo: true, repeat: 4, onComplete: () => b.c.setX(b.p.x) });
          this.cameras.main.shake(160, 0.004);
          UI.float(this, b.p.x, b.p.y - 22, 'REJECTED -' + ev.cost, { color: '#ff7a5c', size: 18 });
          hud.message('Bin ' + ev.bin + ' rejects it! That part belongs in bin ' + ev.correct + ' (-' + ev.cost + ' moves).', '#ff7a5c');
          break;
        }
        case 'hands_full': hud.message('Your claw is full - drop the part in a bin first.', '#ffc94d'); break;
        case 'no_part': hud.message('Nothing to drop. Grip a part at the intake first.', '#ffc94d'); break;
        case 'nothing_here': hud.message('Nothing to grip or drop here. Find the intake (I) or a bin.', '#8fb5b0'); break;
        default: break;
      }
    }
  }

  // ------------------------------------------------------ end-of-level UI
  finish(res) {
    this.finished = true;
    this.queue.length = 0;
    const won = this.state.status === 'won';
    Sfx.play(won ? 'win' : 'lose');
    if (won) { UI.burst(this, this.rover.x, this.rover.y, 'amber', 20, { dist: 80 }); }
    this.time.delayedCall(1100, () => this.showResult(res));
  }

  openOverlay(kind, w, h) {
    const o = { kind, objs: [] };
    const dim = this.add.rectangle(CFG.W / 2, CFG.H / 2, CFG.W, CFG.H, 0x020108, 0.72).setDepth(200).setInteractive();
    const px = (CFG.W - w) / 2; const py = (CFG.H - h) / 2;
    const panel = UI.panel(this, px, py, w, h, { color: CFG.C.cyan, lineAlpha: 0.8, depth: 201 });
    o.objs.push(dim, panel); o.px = px; o.py = py; o.w = w; o.h = h;
    this.overlay = o;
    return o;
  }

  addToOverlay(...objs) {
    objs.forEach((ob) => {
      if (ob.container) { ob.container.setDepth(202); this.overlay.objs.push(ob.container); }
      else { ob.setDepth(202); this.overlay.objs.push(ob); }
    });
  }

  closeOverlay() {
    if (!this.overlay) return;
    this.overlay.objs.forEach((o) => o.destroy());
    this.overlay = null;
  }

  pause() {
    if (this.overlay || this.finished || !this.hud) return;
    const o = this.openOverlay('pause', 360, 330);
    const cx = CFG.W / 2; const y = o.py;
    this.addToOverlay(UI.txt(this, cx, y + 40, 'PAUSED', 34, '#e8fff8', { bold: true, ox: 0.5, oy: 0.5, glow: '#35f2d0', glowBlur: 14 }));
    const resume = UI.button(this, cx - 130, y + 80, 260, 44, 'RESUME', () => this.closeOverlay(), { size: 17 });
    const rst = UI.button(this, cx - 130, y + 134, 260, 40, 'RESTART LEVEL', () => { this.closeOverlay(); this.restart(); }, { size: 15, color: CFG.C.amber });
    const snd = UI.button(this, cx - 130, y + 184, 260, 40, Sfx.muted ? 'SOUND: OFF' : 'SOUND: ON', () => this.toggleMute(), { size: 15, color: CFG.C.dim });
    const quit = UI.button(this, cx - 130, y + 234, 260, 40, 'QUIT TO MENU', () => this.scene.start('Menu'), { size: 15, color: CFG.C.violet });
    this.addToOverlay(resume, rst, snd, quit);
    o.esc = () => this.closeOverlay(); o.enter = () => this.closeOverlay();
    o.refreshMute = () => snd.setLabel(Sfx.muted ? 'SOUND: OFF' : 'SOUND: ON');
  }

  showResult(res) {
    if (this.overlay) return;
    const st = this.state; const lay = this.layout; const won = st.status === 'won';
    const hasNext = won && res.progress && res.progress.unlocked > lay.index + 1;
    const o = this.openOverlay(won ? 'win' : 'lose', 520, 470);
    const cx = CFG.W / 2; const y = o.py;
    this.addToOverlay(UI.txt(this, cx, y + 38, won ? 'GROVE SORTED!' : 'THE GROVE WENT DARK', 32, won ? '#ffc94d' : '#ff7a5c',
      { bold: true, ox: 0.5, oy: 0.5, glow: won ? '#ffc94d' : '#ff5a3c', glowBlur: 16 }));

    if (won) {
      const sg = this.add.graphics().setDepth(202); this.overlay.objs.push(sg);
      for (let i = 0; i < 3; i++) {
        const sx = cx - 60 + i * 60; const earned = i < st.stars;
        UI.star(sg, sx, y + 92, 24, earned ? CFG.C.amber : 0x2a3350, 1);
        if (earned) {
          const pop = this.add.image(sx, y + 92, 'glow_amber').setBlendMode(Phaser.BlendModes.ADD).setScale(0.1).setAlpha(0).setDepth(202);
          this.overlay.objs.push(pop);
          this.tweens.add({ targets: pop, scale: 0.9, alpha: { from: 0.8, to: 0 }, duration: 600, delay: 250 + i * 250 });
        }
      }
    } else {
      this.addToOverlay(UI.txt(this, cx, y + 86, st.lose_reason === 'hull'
        ? 'Your hull was shredded by spore pods.' : 'You ran out of moves.', 16, '#e8fff8', { ox: 0.5, oy: 0.5 }));
    }

    const rows = [
      ['Score', String(st.score) + (res.new_best ? '   NEW BEST!' : ''), '#ffc94d'],
      ['Moves used', st.moves_used + ' / ' + st.budget + '   (par ' + lay.par + ')', '#e8fff8'],
      ['Parts sorted', st.part_index + ' / ' + st.parts_total, '#e8fff8'],
      ['Exact matches', st.exact_count + '   (best combo ×' + st.best_combo + ')', '#9dff5c'],
      ['Slips · wrong bins', st.slips + ' · ' + st.rejects, '#e8fff8'],
      ['Spore pods burst', String(st.spore_hits), st.spore_hits ? '#ff7a5c' : '#e8fff8'],
    ];
    if (won) rows.push(['Finish bonus', '+' + st.finish_bonus, '#ffc94d']);
    rows.forEach(([a, b, col], i) => {
      const ry = y + 134 + i * 26;
      this.addToOverlay(UI.txt(this, o.px + 50, ry, a, 15, '#8fb5b0', { bold: true }),
        UI.txt(this, o.px + o.w - 50, ry, b, 15, col, { mono: true, bold: true, ox: 1 }));
    });

    const by = y + o.h - 78;
    if (won) {
      const primary = hasNext
        ? UI.button(this, cx - 235, by, 220, 46, 'NEXT LEVEL', () => this.scene.restart({ level: lay.index + 1 }), { size: 17, color: CFG.C.lime })
        : UI.button(this, cx - 235, by, 220, 46, 'ALL GROVES CLEARED', () => this.scene.start('Levels'), { size: 14, color: CFG.C.lime });
      const replay = UI.button(this, cx + 15, by, 105, 46, 'REPLAY', () => { this.closeOverlay(); this.restart(); }, { size: 14, color: CFG.C.amber });
      const menu = UI.button(this, cx + 130, by, 105, 46, 'MENU', () => this.scene.start('Menu'), { size: 14, color: CFG.C.violet });
      this.addToOverlay(primary, replay, menu);
      o.enter = () => primary.press();
    } else {
      const retry = UI.button(this, cx - 235, by, 220, 46, 'TRY AGAIN', () => { this.closeOverlay(); this.restart(); }, { size: 17, color: CFG.C.amber });
      const lv = UI.button(this, cx + 15, by, 105, 46, 'LEVELS', () => this.scene.start('Levels'), { size: 14, color: CFG.C.violet });
      const menu = UI.button(this, cx + 130, by, 105, 46, 'MENU', () => this.scene.start('Menu'), { size: 14, color: CFG.C.violet });
      this.addToOverlay(retry, lv, menu);
      o.enter = () => retry.press();
    }
  }

  // -------------------------------------------------------------- restart
  async restart() {
    if (!this.gameId || this.restarting) return;
    this.restarting = true;
    try {
      const res = await Net.guard(() => Api.restart(this.gameId), { label: 'Resetting the grove…' });
      this.queue.length = 0;
      this.closeOverlay();
      this.finished = false;
      this.state = res.state;
      this.tweens.killTweensOf(this.rover);
      this.refresh(true);
      this.hud.message(this.layout.hint, '#bff');
    } catch (e) {
      if (e.code === 'no_such_game') this.scene.restart({ level: this.levelIndex });
      else if (!e.handled) this.hud.message(e.message, '#ff5a3c');
    } finally { this.restarting = false; }
  }
}
