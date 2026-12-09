/* Global configuration.
 * The backend URL can be changed three ways (first match wins):
 *   1. query string:   http://localhost:5173/?api=http://localhost:9000
 *   2. a global:       <script>window.MYCELIUM_API_BASE = "http://host:8000"</script> before config.js
 *   3. default:        http://<this page's hostname>:8000
 */
const CFG = {
  API_BASE: (function () {
    const q = new URLSearchParams(location.search).get('api');
    if (q) return q.replace(/\/+$/, '');
    if (window.MYCELIUM_API_BASE) return String(window.MYCELIUM_API_BASE).replace(/\/+$/, '');
    return 'http://' + (location.hostname || 'localhost') + ':8000';
  })(),

  W: 960,
  H: 640,
  T: 44,        // tile size in px
  BX: 14,       // board origin
  BY: 92,

  FONT: "'Trebuchet MS','Segoe UI',Verdana,sans-serif",
  MONO: "'Courier New',Consolas,monospace",

  C: {
    cyan: 0x35f2d0, magenta: 0xff4fd8, amber: 0xffc94d, lime: 0x9dff5c,
    violet: 0x8a6cff, danger: 0xff5a3c, ink: 0xe8fff8, dim: 0x8fb5b0,
  },
  BIN: { A: 0x4de3ff, B: 0x8dff6a, C: 0xffcf4d, D: 0xff6fd8 },
};

CFG.hex = (n) => '#' + n.toString(16).padStart(6, '0');
CFG.mm = (tenths) => (tenths / 10).toFixed(1);
