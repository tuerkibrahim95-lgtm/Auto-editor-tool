/* Schnittplatz als Android-App: verbindet die Seite mit der App.
   Die App stellt "SPAppNative" bereit. Fehlt es (Browser, Claude), tut diese Datei nichts.
   Die Seite kennt eine Schnittstelle "window.claude.use(name)" für Sichern und Vorschläge von Claude.
   Hier wird sie für die App erfüllt: Sichern in Filme, Bilder oder Downloads, Claude über einen eigenen API-Schlüssel.
   Dazu: Bildschirm an bei Export und Mitschreiben, Zurück-Taste, Vollbild, Zahnrad. Gegenstück in der App: AppBridge.java. */
(function () {
  'use strict';
  const N = window.SPAppNative;
  if (!N) return;

  let info = {};
  try { info = JSON.parse(N.info()) || {}; } catch (e) { info = {}; }
  const waits = new Map();
  let seq = 0;
  const err = (code, message) => Object.assign(new Error(message || code), { code });

  // Aufruf in die App, Antwort kommt später über __spApp.done(id, ergebnis)
  const call = (fn, ...args) => new Promise(ok => {
    const id = 'a' + (++seq);
    waits.set(id, ok);
    try { N[fn](id, ...args); } catch (e) { waits.delete(id); ok({ ok: false, code: 'upstream_error', message: String((e && e.message) || e) }); }
  });

  const toB64 = blob => new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => { const s = String(r.result); ok(s.slice(s.indexOf(',') + 1)); };
    r.onerror = () => no(r.error || new Error('Lesen fehlgeschlagen'));
    r.readAsDataURL(blob);
  });

  // Fortschritt in der vorhandenen Leiste der Seite
  const busy = (text, p) => {
    const b = document.getElementById('busy'); if (!b) return;
    if (text == null) { b.hidden = true; return; }
    b.hidden = false;
    const t = b.querySelector('.busy-t'), i = b.querySelector('.bar i');
    if (t) t.textContent = text;
    if (i) i.style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + '%';
  };

  /* ---------- Sichern ---------- */
  const MIME = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', json: 'application/json', txt: 'text/plain', srt: 'application/x-subrip', vtt: 'text/vtt', wav: 'audio/wav', m4a: 'audio/mp4', mp3: 'audio/mpeg' };
  // Die Endung entscheidet: Android hängt sonst eine zweite Endung an, wenn Typ und Name nicht zusammenpassen.
  // Zusätze wie „;codecs=…“ kennt der Medienspeicher nicht.
  const mimeOf = (name, blob) => MIME[String(name || '').split('.').pop().toLowerCase()] || String((blob && blob.type) || '').split(';')[0].trim().toLowerCase() || 'application/octet-stream';
  let lastSave = null;

  const downloads = {
    app: true,
    async save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const name = String(filename || 'schnittplatz');
      const id = N.saveBegin(name, mimeOf(name, blob));
      if (!id) throw err('host_unavailable');
      const STEP = 3 << 20, big = blob.size > (24 << 20);
      let ok = false;
      try {
        for (let o = 0; o < blob.size; o += STEP) {
          if (big) busy(`Sichern … ${name}`, o / blob.size);
          if (!N.saveChunk(id, await toB64(blob.slice(o, o + STEP)))) throw err('write_failed');
        }
        ok = true;
      } finally {
        const where = N.saveEnd(id, ok);
        if (big) busy(null);
        if (ok) lastSave = { where, at: Date.now() };
      }
      return true;
    }
  };

  /* ---------- Claude über den eigenen API-Schlüssel ---------- */
  const ask = (payload, signal) => new Promise(ok => {
    if (signal && signal.aborted) { ok({ ok: false, code: 'cancelled' }); return; }
    const id = 'c' + (++seq);
    const stop = () => { try { N.claudeCancel(id); } catch (e) { /* schon fertig */ } const w = waits.get(id); if (w) { waits.delete(id); w({ ok: false, code: 'cancelled' }); } };
    waits.set(id, res => { if (signal) signal.removeEventListener('abort', stop); ok(res); });
    if (signal) signal.addEventListener('abort', stop, { once: true });
    try { N.claude(id, JSON.stringify(payload)); } catch (e) { waits.delete(id); ok({ ok: false, code: 'upstream_error', message: String((e && e.message) || e) }); }
  });

  const sample = {
    app: true,
    async limits() { return { images: { maxCount: 12 } }; },
    async json(prompt, o) {
      o = o || {};
      const images = [];
      for (const b of Array.isArray(o.images) ? o.images.slice(0, 12) : []) {
        if (b instanceof Blob && b.size) images.push({ media_type: b.type || 'image/jpeg', data: await toB64(b) });
      }
      const payload = { prompt: String(prompt), images };
      let res = await ask(payload, o.signal);
      if (!res.ok && res.code === 'no_key') {
        const k = await call('askKey', 'vorschlag');
        if (!k || !k.ok) throw err('cancelled');
        res = await ask(payload, o.signal);
      }
      if (!res.ok) throw err(res.code || 'upstream_error', res.message);
      const t = String(res.text || ''), a = t.indexOf('{'), z = t.lastIndexOf('}');
      if (a < 0 || z < a) throw err('invalid_json');
      try { return JSON.parse(t.slice(a, z + 1)); } catch (e) { throw err('invalid_json'); }
    }
  };

  const permissions = {
    async request() {
      if (N.hasKey()) return { sample: 'granted' };
      const k = await call('askKey', 'regie');
      return { sample: k && k.ok ? 'granted' : 'denied' };
    }
  };

  window.claude = Object.freeze({
    app: true,
    use: async name => {
      if (name === 'sample') return sample;
      if (name === 'downloads') return downloads;
      if (name === 'permissions') return permissions;
      throw err('not_declared');
    }
  });

  /* ---------- Bildschirm an lassen, solange exportiert oder mitgeschrieben wird ---------- */
  // Der Export bittet selbst darum (navigator.wakeLock). Das Mitschreiben tut das nicht, dauert am Handy aber Minuten:
  // Hier wird deshalb zusätzlich darauf geachtet, ob es läuft (SP.asr.run).
  let locks = 0, hearing = false, awake = false;
  const working = () => locks > 0 || hearing;
  const syncWake = () => { const on = working(); if (on === awake) return; awake = on; try { N.keepScreenOn(on); } catch (e) { /* ältere App */ } };
  const wakeLock = {
    async request() {
      locks++; syncWake();
      let gone = false;
      const s = {
        type: 'screen', released: false, onrelease: null,
        addEventListener() {}, removeEventListener() {},
        async release() { if (gone) return; gone = true; s.released = true; locks = Math.max(0, locks - 1); syncWake(); }
      };
      return s;
    }
  };
  try { Object.defineProperty(navigator, 'wakeLock', { value: wakeLock, configurable: true }); } catch (e) { /* bleibt beim Browser */ }
  const watchAsr = () => setInterval(() => { const SP = window.SP, on = !!(SP && SP.asr && SP.asr.run); if (on !== hearing) { hearing = on; syncWake(); } }, 1000);

  /* ---------- Vollbild: die Seite füllt die App (eigener Weg der Seite), die App blendet die Systemleisten aus ---------- */
  // Echtes Element-Vollbild bräuchte in der WebView eine eigene Ansicht; der Weg der Seite (Klasse „vollbild“) ist robuster.
  try { Object.defineProperty(document, 'fullscreenEnabled', { get: () => false, configurable: true }); } catch (e) { /* bleibt beim Browser */ }
  let immersive = false;
  const watchBig = () => {
    const sync = () => { const on = document.body.classList.contains('vollbild'); if (on !== immersive) { immersive = on; try { N.immersive(on); } catch (e) { /* ältere App */ } } };
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    sync();
  };

  /* ---------- Rückweg aus der App ---------- */
  let warned = 0;
  window.__spApp = {
    done(id, res) { const w = waits.get(id); if (w) { waits.delete(id); w(res || {}); } },
    back() {
      const SP = window.SP;
      if (document.querySelector('.menu')) { if (SP && SP.closeMenu) SP.closeMenu(); return true; }
      if (document.querySelector('.ask') || document.body.classList.contains('vollbild') || document.fullscreenElement) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        return true;
      }
      // Im Hintergrund bremst Android die Seite: Export und Mitschreiben bleiben dann stehen. Einmal warnen, beim zweiten Mal gehen.
      if (working() && Date.now() - warned > 4000 && SP && typeof SP.toast === 'function') {
        warned = Date.now();
        SP.toast('Schnittplatz arbeitet noch. Lass die App offen, im Hintergrund hält Android sie an. Noch einmal Zurück verlässt sie trotzdem.', { ms: 4000 });
        return true;
      }
      return false;
    },
    help() { const SP = window.SP; if (SP && SP.help) SP.help(); }
  };
  window.SPApp = Object.freeze({ info, settings: () => N.openSettings() });

  /* ---------- Nach dem Laden: Zahnrad oben, Ort beim Sichern ---------- */
  const hook = () => {
    const SP = window.SP;
    if (!SP || hook.done) return;
    hook.done = true;
    const toast = SP.toast;
    if (typeof toast === 'function') {
      SP.toast = function (msg, o) {
        if (lastSave && lastSave.where && Date.now() - lastSave.at < 5000 && typeof msg === 'string' && /gesichert/i.test(msg)) {
          const where = lastSave.where; lastSave = null;
          msg = msg.replace(/gesichert\.?/i, m => `${m.replace(/\.$/, '')} in ${where}.`);
        }
        return toast.call(this, msg, o);
      };
    }
    watchBig();
    watchAsr();
    const end = document.querySelector('#top .top-end'), ex = document.getElementById('b-export');
    if (end && ex && !document.getElementById('b-app')) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ib'; b.id = 'b-app';
      b.title = 'App: Claude, Selbsttest, Lizenzen'; b.setAttribute('aria-label', 'App-Einstellungen');
      b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M10.19 5.24 10.66 2.49h2.68l.47 2.75 1.69.7 2.28-1.61 1.89 1.89-1.61 2.28.7 1.69 2.75.47v2.68l-2.75.47-.7 1.69 1.61 2.28-1.89 1.89-2.28-1.61-1.69.7-.47 2.75h-2.68l-.47-2.75-1.69-.7-2.28 1.61-1.89-1.89 1.61-2.28-.7-1.69-2.75-.47v-2.68l2.75-.47.7-1.69-1.61-2.28 1.89-1.89 2.28 1.61z"/></svg>';
      b.onclick = () => N.openSettings();
      end.insertBefore(b, ex);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
})();
