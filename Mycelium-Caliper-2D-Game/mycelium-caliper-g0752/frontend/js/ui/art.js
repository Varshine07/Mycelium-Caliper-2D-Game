/* Procedural 2D art: every texture is drawn with the Canvas 2D API at start-up.
 * No image files, no WebGL. */
const Art = {
  rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },

  canvas(scene, key, w, h, fn) {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const tex = scene.textures.createCanvas(key, w, h);
    fn(tex.getContext(), w, h);
    tex.refresh();
  },

  SHROOMS: [
    { cap: ['#35f2d0', '#127c8a'], spot: '#d9fff8', glow: 'cyan' },
    { cap: ['#ff4fd8', '#8a1c78'], spot: '#ffd9f5', glow: 'magenta' },
    { cap: ['#ffc94d', '#a8641a'], spot: '#fff1c9', glow: 'amber' },
    { cap: ['#9dff5c', '#3f8f1d'], spot: '#efffd9', glow: 'lime' },
    { cap: ['#8a6cff', '#3d2a99'], spot: '#e5dcff', glow: 'violet' },
  ],

  drawShroom(c, w, h, v) {
    const cx = w / 2;
    c.fillStyle = '#e8e0c6';
    c.beginPath();
    c.moveTo(cx - w * 0.09, h * 0.97);
    c.quadraticCurveTo(cx - w * 0.05, h * 0.62, cx - w * 0.11, h * 0.48);
    c.lineTo(cx + w * 0.11, h * 0.48);
    c.quadraticCurveTo(cx + w * 0.05, h * 0.62, cx + w * 0.09, h * 0.97);
    c.closePath(); c.fill();
    const g = c.createLinearGradient(0, h * 0.1, 0, h * 0.56);
    g.addColorStop(0, v.cap[0]); g.addColorStop(1, v.cap[1]);
    c.fillStyle = g;
    c.beginPath(); c.ellipse(cx, h * 0.52, w * 0.48, h * 0.42, 0, Math.PI, Math.PI * 2); c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.beginPath(); c.ellipse(cx, h * 0.52, w * 0.48, h * 0.07, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = v.spot; c.globalAlpha = 0.85;
    [[0.3, 0.32, 0.07], [0.55, 0.22, 0.055], [0.7, 0.38, 0.06], [0.45, 0.42, 0.04]].forEach(([x, y, r]) => {
      c.beginPath(); c.arc(w * x, h * y, w * r, 0, Math.PI * 2); c.fill();
    });
    c.globalAlpha = 1;
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1.5;
    c.beginPath(); c.ellipse(cx, h * 0.52, w * 0.4, h * 0.34, 0, Math.PI * 1.1, Math.PI * 1.45); c.stroke();
  },

  generate(scene) {
    const T = CFG.T;

    // ---- soft glows (colour baked in; Canvas renderer has no per-sprite tint) ----
    const glows = { cyan: '53,242,208', magenta: '255,79,216', amber: '255,201,77', lime: '157,255,92',
      violet: '138,108,255', red: '255,90,60', white: '255,255,255' };
    Object.keys(glows).forEach((k) => {
      Art.canvas(scene, 'glow_' + k, 128, 128, (c) => {
        const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
        g.addColorStop(0, 'rgba(' + glows[k] + ',1)');
        g.addColorStop(0.25, 'rgba(' + glows[k] + ',0.45)');
        g.addColorStop(1, 'rgba(' + glows[k] + ',0)');
        c.fillStyle = g; c.fillRect(0, 0, 128, 128);
      });
    });

    // ---- backgrounds ----
    Art.canvas(scene, 'bg_grad', CFG.W, CFG.H, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a0618'); g.addColorStop(0.55, '#130a2b'); g.addColorStop(1, '#071a1f');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      const r = c.createRadialGradient(w * 0.5, h * 0.95, 20, w * 0.5, h * 0.95, w * 0.6);
      r.addColorStop(0, 'rgba(53,242,208,0.16)'); r.addColorStop(1, 'rgba(53,242,208,0)');
      c.fillStyle = r; c.fillRect(0, 0, w, h);
      const m = c.createRadialGradient(w * 0.15, h * 0.2, 10, w * 0.15, h * 0.2, w * 0.4);
      m.addColorStop(0, 'rgba(255,79,216,0.09)'); m.addColorStop(1, 'rgba(255,79,216,0)');
      c.fillStyle = m; c.fillRect(0, 0, w, h);
    });
    Art.canvas(scene, 'vignette', CFG.W, CFG.H, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, h * 0.38, w / 2, h / 2, w * 0.68);
      g.addColorStop(0, 'rgba(2,1,8,0)'); g.addColorStop(1, 'rgba(2,1,8,0.72)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    });

    // ---- tiles ----
    for (let i = 0; i < 3; i++) {
      Art.canvas(scene, 'rock' + i, T, T, (c, w, h) => {
        const r = Art.rng(100 + i * 17);
        const g = c.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#271c47'); g.addColorStop(1, '#150f29');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        for (let k = 0; k < 46; k++) {
          c.fillStyle = r() < 0.5 ? 'rgba(180,160,255,0.06)' : 'rgba(0,0,0,0.28)';
          const s = 1 + r() * 3.2; c.fillRect(r() * w, r() * h, s, s);
        }
        c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 1;
        for (let k = 0; k < 2; k++) {
          c.beginPath(); let x = r() * w, y = r() * h; c.moveTo(x, y);
          for (let s = 0; s < 3; s++) { x += (r() - 0.5) * 18; y += (r() - 0.5) * 18; c.lineTo(x, y); }
          c.stroke();
        }
        c.strokeStyle = 'rgba(138,108,255,0.14)'; c.strokeRect(0.5, 0.5, w - 1, h - 1);
      });
    }
    for (let i = 0; i < 2; i++) {
      Art.canvas(scene, 'floor' + i, T, T, (c, w, h) => {
        const r = Art.rng(300 + i * 31);
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#0c2226'); g.addColorStop(1, '#0a1a20');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        for (let k = 0; k < 34; k++) {
          c.fillStyle = r() < 0.6 ? 'rgba(53,242,208,0.07)' : 'rgba(0,0,0,0.25)';
          const s = 1 + r() * 2.4; c.fillRect(r() * w, r() * h, s, s);
        }
        c.fillStyle = 'rgba(157,255,92,0.10)';
        for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(r() * w, r() * h, 1.6 + r() * 1.6, 0, Math.PI * 2); c.fill(); }
      });
    }

    // ---- mushrooms (small decor + big backdrop) ----
    Art.SHROOMS.forEach((v, i) => {
      Art.canvas(scene, 'shroom' + i, 36, 42, (c, w, h) => Art.drawShroom(c, w, h, v));
    });
    Art.canvas(scene, 'bigshroom0', 160, 200, (c, w, h) => Art.drawShroom(c, w, h, Art.SHROOMS[0]));
    Art.canvas(scene, 'bigshroom1', 160, 200, (c, w, h) => Art.drawShroom(c, w, h, Art.SHROOMS[1]));
    Art.canvas(scene, 'bigshroom2', 160, 200, (c, w, h) => Art.drawShroom(c, w, h, Art.SHROOMS[4]));

    // ---- crystals ----
    [['#35f2d0', '#0e6a74'], ['#ff4fd8', '#7a1668']].forEach((cols, i) => {
      Art.canvas(scene, 'crystal' + i, 26, 32, (c, w, h) => {
        [[0.3, 0.95, 0.5, 0.15, 0.1], [0.55, 0.95, 0.75, 0.0, 0.5], [0.75, 0.95, 0.9, 0.35, 0.28]].forEach(([bx, by, tx, ty, wd]) => {
          const g = c.createLinearGradient(0, h * ty, 0, h * by);
          g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]);
          c.fillStyle = g; c.beginPath();
          c.moveTo(w * (bx - wd * 0.5), h * by); c.lineTo(w * tx, h * ty); c.lineTo(w * (bx + wd * 0.5 + 0.05), h * by);
          c.closePath(); c.fill();
          c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1; c.stroke();
        });
      });
    });

    // ---- dormant spore pod (the dead-end hazard) ----
    Art.canvas(scene, 'spore', T, T, (c, w, h) => {
      c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.ellipse(22, 38, 13, 4, 0, 0, Math.PI * 2); c.fill();
      const g = c.createRadialGradient(17, 18, 2, 22, 24, 18);
      g.addColorStop(0, '#a695cf'); g.addColorStop(1, '#3a2c58');
      c.fillStyle = g; c.beginPath(); c.ellipse(22, 24, 15, 14, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(190,175,230,0.55)';
      [[12, 14, 3], [22, 10, 2.6], [31, 15, 3], [26, 19, 2]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); });
      c.strokeStyle = '#1b1230'; c.lineWidth = 2; c.lineCap = 'round';
      c.beginPath(); c.arc(16, 25, 3.4, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
      c.beginPath(); c.arc(28, 25, 3.4, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
      c.beginPath(); c.moveTo(20, 31); c.lineTo(24, 31); c.stroke();
      c.strokeStyle = 'rgba(255,120,60,0.8)'; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(30, 12); c.lineTo(33, 17); c.lineTo(31, 20); c.stroke();
    });

    // ---- calibration node ----
    Art.canvas(scene, 'calib', T, T, (c) => {
      c.strokeStyle = '#ffc94d'; c.lineWidth = 3;
      c.beginPath(); c.arc(22, 22, 14, 0, Math.PI * 2); c.stroke();
      c.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        c.beginPath(); c.moveTo(22 + Math.cos(a) * 14, 22 + Math.sin(a) * 14);
        c.lineTo(22 + Math.cos(a) * (i % 2 ? 18 : 20), 22 + Math.sin(a) * (i % 2 ? 18 : 20)); c.stroke();
      }
      const g = c.createLinearGradient(14, 12, 30, 34);
      g.addColorStop(0, '#d9fff8'); g.addColorStop(1, '#35f2d0');
      c.fillStyle = g; c.beginPath(); c.moveTo(22, 10); c.lineTo(30, 22); c.lineTo(22, 34); c.lineTo(14, 22); c.closePath(); c.fill();
    });

    // ---- intake plate ----
    Art.canvas(scene, 'intake', T, T, (c, w, h) => {
      c.fillStyle = '#1b2230'; c.fillRect(2, 2, w - 4, h - 4);
      c.strokeStyle = '#ffc94d'; c.lineWidth = 2; c.strokeRect(3, 3, w - 6, h - 6);
      c.fillStyle = '#ffc94d';
      [[3, 3], [w - 11, 3], [3, h - 11], [w - 11, h - 11]].forEach(([x, y]) => c.fillRect(x, y, 8, 8));
      c.fillStyle = '#10151f'; c.fillRect(8, 8, w - 16, h - 16);
    });

    // ---- the vehicle (top-down, facing right) ----
    Art.canvas(scene, 'rover', 44, 32, (c) => {
      [[8, 1], [8, 24], [27, 1], [27, 24]].forEach(([x, y]) => {
        c.fillStyle = '#0d1219'; c.beginPath(); c.roundRect(x, y, 10, 7, 2); c.fill();
        c.fillStyle = '#3b4a5c'; c.fillRect(x + 3, y + 2, 4, 3);
      });
      const g = c.createLinearGradient(0, 5, 0, 27);
      g.addColorStop(0, '#6cf5df'); g.addColorStop(0.55, '#2aaebb'); g.addColorStop(1, '#176a7c');
      c.fillStyle = g; c.beginPath(); c.roundRect(3, 5, 37, 22, 6); c.fill();
      c.strokeStyle = '#0b3e4a'; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = 'rgba(8,24,34,0.85)'; c.beginPath(); c.roundRect(16, 9, 14, 14, 5); c.fill();
      c.fillStyle = 'rgba(120,240,255,0.55)'; c.beginPath(); c.roundRect(18, 10.5, 8, 5, 3); c.fill();
      c.fillStyle = '#ff7a4d'; c.fillRect(4, 8, 3, 4); c.fillRect(4, 20, 3, 4);
      c.fillStyle = '#fff2b0'; c.fillRect(37, 8, 3, 4); c.fillRect(37, 20, 3, 4);
      c.fillStyle = '#ffc94d'; c.beginPath(); c.arc(11, 16, 2.2, 0, Math.PI * 2); c.fill();
    });
  },
};
