/* Schnittplatz als Android-App: verbindet die Seite mit der App.
   Die App stellt "SPAppNative" bereit. Fehlt es (Browser, Claude), tut diese Datei nichts.
   Die Seite kennt eine Schnittstelle "window.claude.use(name)" für Sichern und Vorschläge von Claude.
   Hier wird sie für die App erfüllt: Sichern in Filme, Bilder oder Downloads, Claude über einen eigenen API-Schlüssel.
   Dazu: Bildschirm an bei Export und Mitschreiben, Zurück-Taste, Vollbild, Platz beim Tippen, Zahnrad.
   Gegenstück in der App: AppBridge.java. */
(function () {
  'use strict';
  const N = window.SPAppNative;
  if (!N) return;

  let info = {};
  try { info = JSON.parse(N.info()) || {}; } catch (e) { info = {}; }
  const waits = new Map();
  // Kennungen sind je Seite eigen: Lädt die App die Seite neu (Ansicht abgestürzt), passt eine späte Antwort
  // für die alte Seite auf keinen Aufruf der neuen.
  const tag = Math.random().toString(36).slice(2, 8) + '-';
  let seq = 0;
  const err = (code, message) => Object.assign(new Error(message || code), { code });

  // Aufruf in die App, Antwort kommt später über __spApp.done(id, ergebnis)
  const call = (fn, ...args) => new Promise(ok => {
    const id = 'a' + tag + (++seq);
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
  let lastSave = null, saving = 0;

  const downloads = {
    app: true,
    async save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const name = String(filename || 'schnittplatz');
      const id = N.saveBegin(name, mimeOf(name, blob));
      if (!id) throw err('host_unavailable');      // in der App: „Die Datei ließ sich nicht anlegen. Ist der Speicher des Handys voll?“ (tools/prepare_assets.py)
      const STEP = 3 << 20, big = blob.size > (24 << 20);
      let ok = false, where = '';
      saving++;
      try {
        for (let o = 0; o < blob.size; o += STEP) {
          if (big) busy(`Sichern … ${name}`, o / blob.size);
          if (!N.saveChunk(id, await toB64(blob.slice(o, o + STEP)))) throw err('write_failed');
        }
        ok = true;
      } finally {
        saving--;
        where = N.saveEnd(id, ok);
        if (big) busy(null);
        if (ok && where) lastSave = { where, at: Date.now() };
      }
      // Die App meldet den Ort nur, wenn die Datei wirklich abgeschlossen ist (MediaSaver.end). Sonst gilt sie nicht als
      // gesichert: Vorher hieß es auch dann „Video gesichert“, wenn das Abschließen scheiterte.
      if (!where) throw err('write_failed');
      return true;
    }
  };

  /* ---------- Claude über den eigenen API-Schlüssel ---------- */
  const ask = (payload, signal) => new Promise(ok => {
    if (signal && signal.aborted) { ok({ ok: false, code: 'cancelled' }); return; }
    const id = 'c' + tag + (++seq);
    const stop = () => { try { N.claudeCancel(id); } catch (e) { /* schon fertig */ } const w = waits.get(id); if (w) { waits.delete(id); w({ ok: false, code: 'cancelled' }); } };
    waits.set(id, res => { if (signal) signal.removeEventListener('abort', stop); ok(res); });
    if (signal) signal.addEventListener('abort', stop, { once: true });
    try { N.claude(id, JSON.stringify(payload)); } catch (e) { waits.delete(id); ok({ ok: false, code: 'upstream_error', message: String((e && e.message) || e) }); }
  });

  // Nach dem Schlüssel fragt immer nur ein Fenster: Die Regie wartet 90 Sekunden auf die Erlaubnis und fragt beim
  // ersten Aufruf erneut. Wer so lange für den Schlüssel braucht, bekäme sonst ein zweites Fenster über dem ersten.
  let keyAsk = null;
  const askKey = why => keyAsk || (keyAsk = call('askKey', why).then(r => { keyAsk = null; return r; }));

  // „Claude führt Regie“ (Schalter der Automatik) folgt dem Schlüssel. Ohne Schlüssel ist er aus, sonst fragte jeder
  // Lauf nach dem Schlüssel. Wer ihn einschaltet, wird gefragt; wer einen Schlüssel speichert, bekommt ihn eingeschaltet.
  const autoClaude = on => {
    const SP = window.SP, X = SP && SP.auto;
    if (!X || !X.opt || X.opt.claude === on) return;
    X.opt.claude = on;
    try { SP.keep('auto', JSON.stringify(X.opt)); } catch (e) { /* gilt dann bis zum nächsten Start */ }
    const paint = () => { if (SP.tab === 'auto' && !X.run && typeof SP.renderPanel === 'function') SP.renderPanel(); };
    if (SP.ready === true) paint(); else if (SP.whenReady) SP.whenReady.then(paint);
  };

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
        const k = await askKey('vorschlag');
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
      const k = await askKey('regie');
      if (k && k.ok) return { sample: 'granted' };
      autoClaude(false);   // „Ohne Claude“ gilt, bis der Schalter wieder eingeschaltet wird
      return { sample: 'denied' };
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
  const watchAsr = () => setInterval(() => { const SP = window.SP, on = !!(SP && SP.asr && SP.asr.run && !SP.asr.run.vor); if (on !== hearing) { hearing = on; syncWake(); } }, 1000);

  /* ---------- Vollbild: die Seite füllt die App (eigener Weg der Seite), die App blendet die Systemleisten aus ---------- */
  // Echtes Element-Vollbild bräuchte in der WebView eine eigene Ansicht; der Weg der Seite (Klasse „vollbild“) ist robuster.
  try { Object.defineProperty(document, 'fullscreenEnabled', { get: () => false, configurable: true }); } catch (e) { /* bleibt beim Browser */ }
  let immersive = false;
  const watchBig = () => {
    const sync = () => { const on = document.body.classList.contains('vollbild'); if (on !== immersive) { immersive = on; try { N.immersive(on); } catch (e) { /* ältere App */ } } };
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    sync();
  };

  /* ---------- Tastatur: Platz für das Feld, in dem getippt wird ---------- */
  // Die Tastatur verkleinert die Ansicht. Im Handy-Aufbau der Seite bliebe für den Arbeitsbereich dann ein Streifen
  // von gut 50 Pixeln, das Feld läge außerhalb. Solange getippt wird, weichen deshalb Zeitleiste und Leiste unten,
  // das Bild wird klein. Die Bedingung ist dieselbe wie für den Handy-Aufbau der Seite; am Tablet bleibt alles stehen.
  const KBD_CSS = '@media (max-width: 899px), (pointer: coarse) and (max-height: 540px) {'
    + ' body.tastatur #app { grid-template: "top" 44px "stage" minmax(0, 28%) "panel" minmax(0, 1fr) / minmax(0, 1fr) !important; }'
    + ' body.tastatur #time, body.tastatur #rail { display: none !important; } }';
  let baseW = 0, baseH = 0, typing = false;
  const isText = e => !!e && (e.tagName === 'TEXTAREA' || e.isContentEditable || (e.tagName === 'INPUT' && !/^(checkbox|radio|range|color|file|button|submit|reset|image|hidden)$/.test(e.type)));
  const syncKbd = () => {
    const w = window.innerWidth, h = window.innerHeight;
    if (w !== baseW) { baseW = w; baseH = h; } else if (h > baseH) baseH = h;   // größte Höhe bei dieser Breite = ohne Tastatur
    const on = baseH - h > 140 && isText(document.activeElement);
    if (on === typing) return;
    typing = on;
    document.body.classList.toggle('tastatur', on);
    if (on) requestAnimationFrame(() => { const e = document.activeElement; if (isText(e)) e.scrollIntoView({ block: 'nearest' }); });
  };
  const watchKbd = () => {
    document.head.append(Object.assign(document.createElement('style'), { textContent: KBD_CSS }));
    baseW = window.innerWidth; baseH = window.innerHeight;
    window.addEventListener('resize', syncKbd);
    document.addEventListener('focusin', syncKbd);
    document.addEventListener('focusout', () => setTimeout(syncKbd, 0));
  };

  /* ---------- Messlauf: Prüfmuster rechnen und sichern (Zahnrad → Messlauf) ---------- */
  // Zwei Muster liegen der App bei:
  //  1. app/muster.mp4 (tools/quality/make_pattern.py): Farbfelder, Bildzähler, Blitz und Piepton zu jeder vollen Sekunde
  //  2. app/uebergang.mp4 mit dem Plan app/uebergang.json (tools/quality/make_transitions.py): Szenen mit Zähler und
  //     Dauerton, zweimal geladen (zwei Aufnahmen) und nach Plan geschnitten, an jedem Schnitt eine festgelegte Art Übergang
  // Gerechnet wird ohne Bewegung und ohne Untertitel, in Full HD und höchster Qualität. Gemessen wird außerhalb der App,
  // damit sie sich nicht selbst benotet: tools/quality/measure.py --muster und measure_transitions.py (docs/ABNAHME.md).
  let measuring = false;
  const stamp = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`; };
  const fetchFile = async (url, name, why) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(why);
    return new File([await res.blob()], name, { type: 'video/mp4' });
  };
  // Ein Muster rechnen und sichern. setup() richtet das Projekt ein, nachdem die Dateien geladen sind
  const measureOne = async (SP, files, setup, prefix) => {
    SP.startFresh('Messlauf');
    const id = SP.P.id, added = await SP.importFiles(files);
    if (!added || added.filter(a => a.kind === 'video').length !== files.length) throw new Error('Das Prüfmuster ließ sich nicht laden.');
    SP.edit('Messlauf', P => { P.motion.punch = false; P.motion.drift = false; P.captions.on = false; });
    setup();
    SP.showTab('export');
    let r = null; const off = SP.on('exported', x => { r = x; });
    const t0 = performance.now();
    try { if (!(await SP.startExport({ auto: true })) || !r) return { ok: false, why: 'Export fehlgeschlagen' }; }   // den Grund hat die Seite schon gemeldet
    finally { off(); }
    const sec = (performance.now() - t0) / 1000, R = r.report || {};
    // Eigener Name je Lauf: Android hängt bei gleichem Namen „ (1)“ an, und der Hinweis nennte dann den falschen
    const name = `${prefix}-${stamp()}.${r.ext || 'mp4'}`;
    const saved = await SP.saveFile(name, r.blob);
    const where = saved && lastSave && lastSave.where ? lastSave.where : '';
    lastSave = null;
    return { ok: true, id, saved, name, where, sec, blob: r.blob, report: R, check: (r.check || []).filter(c => !c.ok).map(c => c.text) };
  };
  const measure = async () => {
    const SP = window.SP;
    if (!SP || !SP.ready) return { ok: false, why: 'nicht bereit' };
    // Auch das Mitschreiben zählt: Der Export unten läuft mit auto, und den hält die Seite dann nicht selbst auf
    const busyNow = () => measuring || working() || (SP.locked && SP.locked()) || (SP.asr && SP.asr.run) || (SP.auto && SP.auto.run) || (SP.importing && SP.importing());
    if (busyNow()) { SP.toast(measuring ? 'Der Messlauf läuft schon.' : 'Schnittplatz arbeitet noch. Danach geht der Messlauf.'); return { ok: false, why: 'beschäftigt' }; }
    // Wie „Neu“ in der Seite: Ein leeres Projekt braucht keine Rückfrage, ein eigenes bleibt unter „Projekte“
    const P = SP.P, leer = P.demo ? !SP.history.undo.length : !P.takes.length;
    const keeps = SP.store && SP.store.ok ? 'Es bleibt auf diesem Gerät unter „Projekte“.' : 'Sichere es vorher als Datei, wenn du es behalten willst.';
    const what = leer ? '' : ' ' + (P.demo ? 'Das Beispiel und deine Änderungen daran verschwinden.' : `Dafür wird „${P.name}“ geschlossen. ${keeps}`);
    const go = await SP.ask('Messlauf', 'Die App rechnet zwei Prüfmuster und sichert sie als Videos: eins für Bild, Farbe und Ton (8 Sekunden), eins für Übergänge an Schnitten (16 Sekunden). An diesen Dateien lässt sich messen, wie genau alles auf diesem Gerät herauskommt.' + what, 'Starten');
    if (!go) return { ok: false, why: 'abgelehnt' };
    if (busyNow()) { SP.toast('Schnittplatz arbeitet noch. Danach geht der Messlauf.'); return { ok: false, why: 'beschäftigt' }; }   // während der Rückfrage gestartet
    measuring = true; document.body.classList.add('messlauf');
    // Immer in voller Größe und höchster Qualität messen; die Wahl im Export-Bereich gilt danach wieder
    const E = SP.exportState, keep = E ? { small: E.small, quality: E.quality } : null;
    let one = null;
    try {
      if (E) { E.small = false; E.quality = 'hoch'; }
      const muster = await fetchFile('app/muster.mp4', 'muster.mp4', 'Das Prüfmuster fehlt in dieser App.');
      const planRes = await fetch('app/uebergang.json'), plan = planRes.ok ? await planRes.json() : null;
      if (!plan) throw new Error('Das Prüfmuster für Übergänge fehlt in dieser App.');
      const ueb = await fetchFile('app/' + plan.datei, plan.datei, 'Das Prüfmuster für Übergänge fehlt in dieser App.');
      // Den letzten Stand sofort speichern, bevor das Projekt geschlossen wird (sonst wartet die Seite bis zu 2,5 s)
      try { if (SP.store && SP.store.flush) await SP.store.flush(); } catch (e) { /* meldet die Seite selbst */ }
      // 1. Bild, Farbe, Ton
      one = await measureOne(SP, [muster], () => {}, 'schnittplatz-messung');
      if (!one.ok) return one;
      // 2. Übergänge: dieselbe Datei als zwei Aufnahmen, geschnitten nach Plan, die Art je Schnitt aus dem Plan
      let two;
      try {
        two = await measureOne(SP, [1, 2].map(n => new File([ueb], plan.datei.replace(/\.mp4$/, `-${n}.mp4`), { type: 'video/mp4' })), () => {
          SP.edit('Messlauf Übergänge', P => {
            P.takes.forEach((k, i) => { k.kept = plan.aufnahmen[i].map(r => [r[0], r[1]]); });
            Object.assign(P.motion, { emph: false, plan: false, open: false, trans: 'ueber', transAll: true });   // an jedem Schnitt, die Art aus dem Plan
            P.audio.sfx = false; P.progress.on = false;
          });
          if (SP.tl.segs.length !== plan.abschnitte || SP.tl.frames !== plan.bilder_aus) throw new Error(`Der Plan für Übergänge passt nicht (${SP.tl.segs.length} Abschnitte, ${SP.tl.frames} Bilder).`);
          SP.transPlan = plan.uebergaenge.slice();
        }, 'schnittplatz-uebergaenge');
      } finally { SP.transPlan = null; }
      // Das Projekt des ersten Musters stammt von diesem Lauf; es bleibt nur das letzte, wie bisher eins je Lauf
      try { if (SP.store && SP.store.drop && one.id !== SP.P.id) { await SP.store.flush(); await SP.store.drop(one.id); await SP.store.sweep(); } } catch (e) { /* bleibt eben liegen */ }
      const out = { ...one, ueb: two };
      if (!two.ok) return { ...out, ok: false, why: two.why };
      if (!one.saved || !two.saved) { SP.toast('Der Messlauf ist gerechnet, das Sichern hat aber nicht geklappt.', { kind: 'fehler' }); return out; }
      const R = one.report, soft = R.hw === 'prefer-software', where = one.where || two.where, s = x => x.toFixed(1).replace('.', ',');
      // Nicht warten: Der Hinweis bleibt stehen, bis er geschlossen wird. Ein Knopf genügt, abzubrechen gibt es nichts
      SP.ask('Messlauf fertig', `Gesichert${where ? ' in ' + where : ''} als „${one.name}“ und „${two.name}“. Gerechnet in ${s(one.sec)} und ${s(two.sec)} Sekunden`
        + ` (${R.w}×${R.h}, ${R.fps} Bilder/s, Bild ${R.video}${soft ? ', ohne Hardware' : ''}, Ton ${R.audio}). Schick beide Dateien zum Messen weiter.`, 'Fertig');
      const box = [...document.querySelectorAll('.ask')].pop(), extra = box && box.querySelector('.btn:not(.primary)');
      if (extra) extra.remove();
      return out;
    } catch (e) {
      SP.toast((e && e.message && e.message.length < 160 ? e.message : 'Der Messlauf hat nicht geklappt.') + (one && one.saved ? ' Das erste Prüfmuster ist gesichert.' : ''), { kind: 'fehler' });
      return { ok: false, why: String(e && e.message || e) };
    } finally { if (E && keep) Object.assign(E, keep); measuring = false; document.body.classList.remove('messlauf'); }
  };

  /* ---------- Speicher: Kopien der Videos nur für die letzten Projekte (docs/ABNAHME.md, P1) ---------- */
  // Die Seite merkt sich zu jedem Projekt eine Kopie des Materials, damit es nach einem Neustart weitergeht. Im einfachen
  // Modus ist jedes gewählte Video ein neues Projekt: Ohne Grenze füllte sich der Speicher des Handys Video für Video,
  // und niemand sähe, wodurch. Behalten werden die Kopien der zuletzt bearbeiteten Projekte (KOPIEN) und des offenen.
  // Ältere Projekte bleiben in der Liste; ihr Video wählt man beim Öffnen noch einmal aus (die Seite erkennt es an Name
  // und Größe). Die Originale in der Galerie rührt das nicht an.
  const KOPIEN = 3;
  let raeumt = null;
  const aufraeumen = (behalten = KOPIEN) => raeumt || (raeumt = (async () => {
    const SP = window.SP; if (!SP || !SP.store || !window.indexedDB) return 0;
    const all = await SP.store.all();                                     // neueste zuerst; legt den Speicher der Seite an, falls es ihn noch nicht gibt
    const keep = new Set(Object.keys((SP.P && SP.P.assets) || {})); for (const id of SP.A.keys()) keep.add(id);
    for (const p of all.slice(0, Math.max(0, behalten))) for (const id of Object.keys(p.assets || {})) keep.add(id);
    const db = await new Promise((ok, no) => {
      const r = indexedDB.open('schnittplatz', 1);
      r.onupgradeneeded = () => { try { r.transaction.abort(); } catch (e) { /* dann scheitert das Öffnen eben */ } };   // nie selbst anlegen: Das tut die Seite
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error || new Error('Speicher')); r.onblocked = () => no(new Error('blockiert'));
    });
    try {
      if (!db.objectStoreNames.contains('dateien')) return 0;
      const keys = await new Promise((ok, no) => { const q = db.transaction('dateien', 'readonly').objectStore('dateien').getAllKeys(); q.onsuccess = () => ok(q.result || []); q.onerror = () => no(q.error); });
      const weg = keys.filter(k => !keep.has(k)); if (!weg.length) return 0;
      await new Promise((ok, no) => { const t = db.transaction('dateien', 'readwrite'), st = t.objectStore('dateien'); for (const k of weg) st.delete(k); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error || new Error('abgebrochen')); });
      return weg.length;
    } finally { db.close(); }
  })().catch(() => 0).then(n => { raeumt = null; return n; }));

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
      // Einfacher Modus (app/einfach.js): einen Bildschirm zurück; aus den Profi-Werkzeugen zurück in den einfachen Modus
      if (SP && SP.einfach && SP.einfach.zurueck()) return true;
      // Die App arbeitet im Hintergrund weiter (app/hintergrund.js, WorkService): Zurück verlässt sie ohne Warnung.
      // Nur eine ältere App ohne diesen Dienst hält Android im Hintergrund an: einmal warnen, beim zweiten Mal gehen.
      if (!(window.SP_HG && window.SP_HG.app) && working() && Date.now() - warned > 4000 && SP && typeof SP.toast === 'function') {
        warned = Date.now();
        SP.toast('Schnittplatz arbeitet noch. Lass die App offen, im Hintergrund hält Android sie an. Noch einmal Zurück verlässt sie trotzdem.', { ms: 4000 });
        return true;
      }
      return false;
    },
    help() { const SP = window.SP; if (SP && SP.help) SP.help(); },
    // Kopien alter Videos löschen (siehe oben). Vor einem neuen Video: Platz für dessen Kopie, die dann die dritte ist
    aufraeumen,
    // Läuft etwas, das die Seite selbst nicht als Vorgang führt (Messlauf, Bildschirm-an-Wunsch)? Für app/hintergrund.js
    busy: () => measuring || locks > 0 || saving > 0,
    // Zahnrad → Messlauf: Prüfmuster rechnen und sichern
    measure,
    // „Jetzt filmen“ (Aufnahme.java): Eine Aufnahme wartet, weil die Seite von vorhin nicht mehr da war. Der Startbildschirm bietet sie an
    aufnahme() { const SP = window.SP; if (SP && SP.einfach && SP.einfach.aufnahmeDa) SP.einfach.aufnahmeDa(); },
    keineKamera() { const SP = window.SP; if (SP && SP.toast) SP.toast('Auf diesem Handy hat sich keine Kamera-App gemeldet. Filme mit deiner Kamera und wähl das Video dann aus.', { kind: 'fehler' }); },
    // Die App meldet, wenn in den Einstellungen ein Schlüssel dazukam oder gelöscht wurde
    key(on) { autoClaude(!!on); }
  };
  // film: Hat das Handy eine Kamera? wartet(): Seit wann eine Aufnahme auf die Seite wartet (Millisekunden, 0: keine)
  const kannFilmen = (() => { try { return typeof N.canFilm === 'function' && !!N.canFilm(); } catch (e) { return false; } })();
  const wartet = () => { try { const s = kannFilmen && typeof N.recording === 'function' ? N.recording() : ''; return s ? +(JSON.parse(s).seit) || 0 : 0; } catch (e) { return 0; } };
  window.SPApp = Object.freeze({ info, film: kannFilmen, wartet, settings: () => N.openSettings(), share: typeof N.shareLast === 'function' ? (title, name) => { try { return !!(name && typeof N.shareVideo === 'function' ? N.shareVideo(String(title || ''), String(name)) : N.shareLast(String(title || ''))); } catch (e) { return false; } } : null });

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
        // Am Handy scheitert das Sichern fast immer am vollen Speicher: Das sagt die Meldung dann auch
        if (msg === 'Sichern hat nicht geklappt. Versuch es noch einmal.') msg = 'Sichern hat nicht geklappt. Ist auf dem Handy noch genug Speicher frei?';
        return toast.call(this, msg, o);
      };
    }
    watchBig();
    watchAsr();
    watchKbd();
    // Beim Start aufräumen, sobald das gemerkte Projekt zurück ist (sonst gälte dessen Material als verwaist)
    if (SP.whenReady) SP.whenReady.then(() => setTimeout(() => { aufraeumen(); }, 4000));
    let hasKey = true;
    try { hasKey = !!N.hasKey(); } catch (e) { /* ältere App */ }
    if (!hasKey) autoClaude(false);
    const end = document.querySelector('#top .top-end'), ex = document.getElementById('b-export');
    if (end && ex && !document.getElementById('b-app')) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ib'; b.id = 'b-app';
      b.title = 'App: Claude, Selbsttest, Messlauf, Impressum, Datenschutz, Lizenzen'; b.setAttribute('aria-label', 'App-Einstellungen');
      b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M10.19 5.24 10.66 2.49h2.68l.47 2.75 1.69.7 2.28-1.61 1.89 1.89-1.61 2.28.7 1.69 2.75.47v2.68l-2.75.47-.7 1.69 1.61 2.28-1.89 1.89-2.28-1.61-1.69.7-.47 2.75h-2.68l-.47-2.75-1.69-.7-2.28 1.61-1.89-1.89 1.61-2.28-.7-1.69-2.75-.47v-2.68l2.75-.47.7-1.69-1.61-2.28 1.89-1.89 2.28 1.61z"/></svg>';
      b.onclick = () => N.openSettings();
      end.insertBefore(b, ex);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
})();
