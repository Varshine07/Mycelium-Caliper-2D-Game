/* REST client + network UX (loading spinner, error dialog with retry).
 *
 * ApiError.kind:
 *   'network' - backend unreachable or timed out   -> error dialog with Retry
 *   'server'  - HTTP 5xx / unreadable reply         -> error dialog with Retry
 *   'client'  - HTTP 4xx (rule/validation refusal)  -> thrown to the caller, no dialog
 */
class ApiError extends Error {
  constructor(message, { status = 0, code = 'network_error', kind = 'network' } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.kind = kind;
  }
}

const Api = {
  base: CFG.API_BASE,

  playerId: (function () {
    const KEY = 'mycelium_player_id';
    try {
      let id = localStorage.getItem(KEY);
      if (id && /^[A-Za-z0-9_-]{8,64}$/.test(id)) return id;
      id = 'p_' + ((window.crypto && crypto.randomUUID) ? crypto.randomUUID().replace(/-/g, '')
        : Math.random().toString(16).slice(2) + Date.now().toString(16));
      localStorage.setItem(KEY, id);
      return id;
    } catch (e) {
      return 'p_session_' + Math.random().toString(16).slice(2, 12); // storage blocked: per-tab id
    }
  })(),

  async request(method, path, body, timeoutMs = 8000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(Api.base + path, {
        method,
        mode: 'cors',
        headers: Object.assign({ Accept: 'application/json' }, body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
      });
    } catch (e) {
      const timeout = e && e.name === 'AbortError';
      throw new ApiError(
        timeout ? 'The game server took too long to answer.' : 'Cannot reach the game server at ' + Api.base + '.',
        { code: timeout ? 'timeout' : 'network_error', kind: 'network' });
    } finally {
      clearTimeout(timer);
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* non-JSON body */ }
    if (!res.ok) {
      const err = data && data.error;
      throw new ApiError((err && err.message) || ('Server error (' + res.status + ').'),
        { status: res.status, code: (err && err.code) || 'http_' + res.status, kind: res.status >= 500 ? 'server' : 'client' });
    }
    if (data === null) throw new ApiError('The server sent an unreadable reply.', { code: 'bad_payload', kind: 'server' });
    return data;
  },

  health: () => Api.request('GET', '/api/health', undefined, 4000),
  levels: () => Api.request('GET', '/api/levels?player_id=' + encodeURIComponent(Api.playerId)),
  newGame: (level) => Api.request('POST', '/api/games', { level, player_id: Api.playerId }),
  getGame: (id) => Api.request('GET', '/api/games/' + id),
  move: (id, direction) => Api.request('POST', '/api/games/' + id + '/move', { direction }),
  jaw: (id, delta) => Api.request('POST', '/api/games/' + id + '/jaw', { delta }),
  interact: (id) => Api.request('POST', '/api/games/' + id + '/interact', {}),
  restart: (id) => Api.request('POST', '/api/games/' + id + '/restart', {}),
  resetProgress: () => Api.request('DELETE', '/api/progress/' + encodeURIComponent(Api.playerId)),
};

/* ---------------------------------------------------------------- Net UX */
const Net = {
  _pending: 0,
  _timer: null,
  _toastTimer: null,
  _el: (id) => document.getElementById(id),

  _loadingStart(text) {
    this._pending++;
    if (this._pending === 1) {
      clearTimeout(this._timer);
      // only show the spinner if the call is actually slow (avoids flicker on localhost)
      this._timer = setTimeout(() => {
        this._el('net-loading-text').textContent = text || 'Contacting the grove…';
        this._el('net-loading').classList.remove('hidden');
      }, 250);
    }
  },
  _loadingEnd() {
    this._pending = Math.max(0, this._pending - 1);
    if (this._pending === 0) {
      clearTimeout(this._timer);
      this._el('net-loading').classList.add('hidden');
    }
  },

  /** Shows the error dialog; resolves 'retry' or 'dismiss'. */
  _showError(err) {
    return new Promise((resolve) => {
      const box = this._el('net-error');
      this._el('net-error-title').textContent = err.kind === 'server' ? 'The grove is in trouble' : 'Lost the signal';
      this._el('net-error-msg').textContent = err.message;
      this._el('net-error-hint').textContent = err.kind === 'network'
        ? 'Start the backend in its own terminal:\n  cd backend\n  python -m uvicorn app.main:app --reload --port 8000'
        : '';
      box.classList.remove('hidden');
      const retry = this._el('net-retry');
      const dismiss = this._el('net-dismiss');
      const done = (v) => {
        box.classList.add('hidden');
        retry.onclick = dismiss.onclick = null;
        resolve(v);
      };
      retry.onclick = () => done('retry');
      dismiss.onclick = () => done('dismiss');
      retry.focus();
    });
  },

  /**
   * Runs an async API call with loading state and retry dialog.
   * - network/server failures: dialog; Retry re-runs fn, Dismiss rejects (err.handled = true)
   * - client (4xx) failures: rejected straight away for the caller to deal with
   */
  async guard(fn, { label } = {}) {
    for (let attempt = 0; ; attempt++) {
      this._loadingStart(label);
      try {
        const out = await fn(attempt);
        this._loadingEnd();
        return out;
      } catch (e) {
        this._loadingEnd();
        const err = e instanceof ApiError ? e : new ApiError(String(e && e.message || e), { code: 'client_bug', kind: 'server' });
        if (err.kind === 'client') throw err;
        if ((await this._showError(err)) === 'dismiss') { err.handled = true; throw err; }
      }
    }
  },

  toast(msg, ms = 3200) {
    const t = this._el('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
  },
};
