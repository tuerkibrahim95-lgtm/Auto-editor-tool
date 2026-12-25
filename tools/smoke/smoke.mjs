// Prüft die Seite der App in Chrome, ohne Handy: so, wie die App sie ausliefert (gleiche Pfade, gleiche Brücke).
//   1. lädt ohne Fehler, Zahnrad ist da
//   2. Selbsttest der Seite (Kodieren, Arbeiter, Speicher, Schriften, Sichern, Modell, Wortgrenzen)
//   3. Sichern läuft über die App-Brücke (stückweise, vollständig), Ort steht im Hinweis
//   4. Claude-Weg mit Attrappe: Vorschläge kommen an, JSON wird gelesen
//   5. Zurück-Taste schließt Dialoge, Bildschirm-an-Sperre geht an die App, Platz beim Tippen, Schalter folgt dem Schlüssel
//   6. Beispielprojekt exportieren und über die Brücke sichern
//   7. Nur wenn das Modell da ist: echtes Mitschreiben der Vergleichsaufnahme (tools/quality/referenz, oder SP_ASR_VIDEO und
//      SP_ASR_REF), Wortgrenzen mit Vosk. Wörter, Untertitel-Karten und .srt gehen nach tools/smoke/out/ für
//      tools/quality/measure_captions.py
//   8. Messlauf der App (Zahnrad → Messlauf) mit den beiliegenden Prüfmustern (Bild, Farbe, Ton; Übergänge)
//   Für die Messung liegen danach in tools/smoke/out/: beispiel.mp4 (Export des Beispiels), muster-export.mp4 und
//   uebergang-export.mp4 (Ergebnisse des Messlaufs, für tools/quality/measure.py und measure_transitions.py)
// Aufruf: node tools/smoke/smoke.mjs   (vorher: python3 tools/prepare_assets.py [--no-model])
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DIRS = [path.join(ROOT, 'android/app/src/main/assets'), path.join(ROOT, 'android/model/src/main/assets')];
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain', wasm: 'application/wasm', woff2: 'font/woff2', onnx: 'application/octet-stream', mp4: 'video/mp4', svg: 'image/svg+xml' };
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
// Sprache fürs Mitschreiben: ohne Angabe die eingefrorene Vergleichsaufnahme (tools/quality/referenz, docs/ABNAHME.md)
const REF_DIR = path.join(ROOT, 'tools/quality/referenz');
const pick = (env, file) => [process.env[env], path.join(REF_DIR, file)].find(f => f && fs.existsSync(f)) || null;
const ASR_VIDEO = pick('SP_ASR_VIDEO', 'sprache.mp4');
const ASR_REF_FILE = process.env.SP_ASR_VIDEO && !process.env.SP_ASR_REF ? null : pick('SP_ASR_REF', 'sprache-woerter.json');
const ASR_REF = ASR_REF_FILE ? JSON.parse(fs.readFileSync(ASR_REF_FILE, 'utf8')) : null;
const OUT = path.join(ROOT, 'tools/smoke/out');
const hasModel = fs.existsSync(path.join(DIRS[1], 'www/asr/decoder_model_merged_quantized.onnx'));
// Dieselbe Regel, mit der die App die Seite ausliefert (Content-Security-Policy): Die Seite darf nur sich selbst laden.
const CSP = (fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/de/schnittplatz/app/AssetServer.java'), 'utf8').match(/String CSP = "([^"]+)"/) || [])[1];
if (!CSP) { console.error('CSP in AssetServer.java nicht gefunden.'); process.exit(1); }

// Wie in der App: /assets/<pfad> aus Basis-Modul oder Asset Pack
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/test/sprache.mp4' && ASR_VIDEO) { res.writeHead(200, { 'content-type': 'video/mp4' }); fs.createReadStream(ASR_VIDEO).pipe(res); return; }
  const rel = decodeURIComponent(u.pathname).replace(/^\/assets\//, '');
  if (!u.pathname.startsWith('/assets/www/') || rel.includes('..')) { res.writeHead(404).end(); return; }
  const file = DIRS.map(d => path.join(d, rel)).find(f => fs.existsSync(f) && fs.statSync(f).isFile());
  if (!file) { res.writeHead(404).end(); return; }
  const head = { 'content-type': MIME[path.extname(file).slice(1)] || 'application/octet-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
  if (file.endsWith('.html')) head['content-security-policy'] = CSP;
  res.writeHead(200, head);
  fs.createReadStream(file).pipe(res);
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;

// Attrappe der App-Brücke (MainActivity → AppBridge). Wird vor allen Skripten der Seite gesetzt.
// Diese Prüfungen gehen durch die Profi-Werkzeuge; den einfachen Modus prüft tools/smoke/bedienung.mjs
const fake = () => {
  try { localStorage.setItem('sp-einfach', JSON.stringify({ aussehen: 2, modus: 'profi' })); } catch (e) { /* ohne Speicher */ }
  window.__t = window.__t || {};
  Object.assign(window.__t, { key: window.__t.key !== false, grant: true, asks: 0, ids: [], saves: {}, wake: [], claude: [], settings: 0, imm: [] });
  const T = window.__t;
  window.SPAppNative = {
    info: () => JSON.stringify({ version: 'test', build: 0, model: 'claude-sonnet-5-5', webview: 'chrome' }),
    hasKey: () => T.key,
    keepScreenOn: on => { T.wake.push(on); },
    immersive: on => { T.imm.push(on); },
    saveBegin: (name, mime) => { const id = 's' + Object.keys(T.saves).length; T.saves[id] = { name, mime, bytes: 0, chunks: 0, done: null }; return id; },
    saveChunk: (id, b64) => { const s = T.saves[id]; s.bytes += atob(b64).length; s.chunks++; return true; },
    saveEnd: (id, ok) => { const s = T.saves[id]; s.done = ok; return ok ? (s.mime.startsWith('video/') ? 'Filme' : s.mime.startsWith('image/') ? 'Bilder' : 'Downloads') + '/Schnittplatz' : ''; },   // wie MediaSaver
    claude: (id, payload) => {
      T.ids.push(id);
      if (!T.key) { setTimeout(() => window.__spApp.done(id, { ok: false, code: 'no_key' }), 5); return; }
      T.claude.push(JSON.parse(payload));
      setTimeout(() => window.__spApp.done(id, { ok: true, text: 'Gern:\n```json\n{"titel":"Test-Titel","einstieg":null,"kuerzen":[],"betonen":[1],"abschluss":"Folgen!"}\n```' }), 30);
    },
    claudeCancel: () => {},
    askKey: id => { T.asks++; T.ids.push(id); setTimeout(() => { if (T.grant) T.key = true; window.__spApp.done(id, { ok: T.grant }); }, 40); },
    openSettings: () => { T.settings++; },
  };
};

const fails = [];
const check = (ok, what, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${what}${info ? ': ' + info : ''}`); if (!ok) fails.push(what); };

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
console.log(`Chrome ${browser.version()} (${CHROME})`);   // Farbumrechnung und Encoder hängen an der Fassung
const page = await browser.newPage({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });
const errors = [];
page.on('pageerror', e => errors.push(String(e && e.message || e)));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|csp-probe\.invalid/.test(m.text())) errors.push('console: ' + m.text()); });
page.on('response', r => {
  const u = new URL(r.url());
  if (r.status() >= 400 && !(!hasModel && u.pathname.startsWith('/assets/www/asr/'))) errors.push(`HTTP ${r.status()} ${u.pathname}`);
});
await page.addInitScript(fake);
await page.goto(`${base}/assets/www/index.html`);
await page.waitForFunction(() => window.SP && window.SP.ready === true, null, { timeout: 120000 });

// 1. geladen
check(await page.evaluate(() => !!document.getElementById('b-app')), 'Zahnrad für die App-Einstellungen');
check(await page.evaluate(() => window.SP.isMobile()), 'Handy-Ansicht aktiv');
await page.click('#b-app');
check(await page.evaluate(() => window.__t.settings === 1), 'Zahnrad öffnet die Einstellungen der App');

// 2. Selbsttest
const st = await page.evaluate(async () => (await window.SP.selftest()).map(t => ({ name: t.name, ok: t.ok, info: t.info, ms: t.ms })));
for (const t of st) console.log(`     Selbsttest ${t.ok ? 'ok ' : 'NEIN'} ${t.name}: ${t.info || ''} (${t.ms} ms)`);
const need = ['Sichere Umgebung', 'Video kodieren (H.264)', 'Video dekodieren', 'Schreiben, lesen, vergleichen', 'Hintergrund-Arbeiter', 'Projekt merken', 'Schriften', 'Sichern'];
if (hasModel) need.push('Spracherkennung (WebAssembly)');
if (fs.existsSync(path.join(DIRS[1], 'www/asr/vosk/de/dateien.json'))) need.push('Wortgrenzen (Vosk)');   // lädt das Modell und hört eine Sekunde
for (const n of need) { const t = st.find(x => x.name === n); check(!!(t && t.ok), 'Selbsttest: ' + n, t ? t.info : 'fehlt'); }
const fonts = st.find(x => x.name === 'Schriften');
check(!!fonts && /^\d+ geladen$/.test(fonts.info || ''), 'Alle Schriften lokal geladen', fonts && fonts.info);
const sv = st.find(x => x.name === 'Sichern');
check(!!sv && sv.info === 'in Filme, Bilder, Downloads', 'Sichern läuft über die App', sv && sv.info);

// 3. Sichern über die Brücke
const save = await page.evaluate(async () => {
  const n = 7 * 1024 * 1024 + 123;
  const ok = await window.SP.saveFile('probe.mp4', new Blob([new Uint8Array(n)], { type: 'video/mp4' }));
  window.SP.toast('Video gesichert.');
  const s = Object.values(window.__t.saves).pop();
  return { ok, n, s, toast: document.getElementById('toasts').textContent };
});
check(save.ok && save.s.bytes === save.n && save.s.done === true && save.s.chunks >= 3, 'Sichern: vollständig, in Stücken', `${save.s.bytes} von ${save.n} Bytes, ${save.s.chunks} Stücke`);
check(/Filme\/Schnittplatz/.test(save.toast), 'Hinweis nennt den Ort', save.toast.trim().slice(0, 80));
const mimes = await page.evaluate(async () => {
  const out = [];
  for (const [name, type] of [['a.srt', 'text/plain;charset=utf-8'], ['b.webm', 'video/webm;codecs=vp9,opus'], ['c.txt', 'text/plain'], ['d.bin', 'Foo/Bar; x=1'], ['e', '']]) {
    await window.SP.saveFile(name, new Blob(['x'], { type }));
    out.push(Object.values(window.__t.saves).pop().mime);
  }
  return out.join(' ');
});
check(mimes === 'application/x-subrip video/webm text/plain foo/bar application/octet-stream', 'Dateityp richtet sich nach der Endung, ohne Zusätze', mimes);
// Untertitel: Die App sichert gleich als .srt (in Claude geht nur .txt), der Knopf steht im Bereich Export
await page.click('#rail button[data-tabs~="export"]');          // Gruppe „Prüfen“ (app/einfach.js), darin der Reiter Export
await page.click('#panel .ef-unter button:has-text("Export")');
const srt = await page.evaluate(async () => {
  const b = [...document.querySelectorAll('#panel button')].find(x => /SRT sichern/.test(x.textContent));
  if (!b || b.disabled) return { found: !!b, disabled: !!(b && b.disabled) };
  const n = Object.keys(window.__t.saves).length; b.click();
  for (let i = 0; i < 40 && Object.keys(window.__t.saves).length === n; i++) await new Promise(r => setTimeout(r, 50));
  await new Promise(r => setTimeout(r, 100));
  const s = Object.values(window.__t.saves).pop();
  return { found: true, name: s.name, mime: s.mime, done: s.done, toast: document.getElementById('toasts').textContent };
});
await page.click('#rail button[data-tab="auto"]');
check(srt.found && /-untertitel\.srt$/.test(srt.name || '') && srt.mime === 'application/x-subrip' && srt.done === true && /Untertitel gesichert in Downloads\/Schnittplatz/.test(srt.toast || ''), 'Untertitel werden als .srt gesichert', JSON.stringify(srt).slice(0, 200));
// Zeitstempel knapp vor einer vollen Sekunde (Gleitkomma: 12,9996 s) dürfen nicht auf die volle Sekunde davor fallen
const stamps = await page.evaluate(() => {
  const SP = window.SP, keep = SP.srtCues;
  SP.srtCues = () => [{ t0: 12.9996, end: 3659.9999, lines: ['a'] }, { t0: 0.0004, end: 59.99951, lines: ['b'] }];
  try { return SP.toSrt().split('\n').filter(l => l.includes('-->')); } finally { SP.srtCues = keep; }
});
check(stamps[0] === '00:00:13,000 --> 01:01:00,000' && stamps[1] === '00:00:00,000 --> 00:01:00,000', 'Untertitel-Datei: Zeiten knapp vor einer vollen Sekunde', stamps.join(' | '));

// 4. Claude mit Attrappe
const cl = await page.evaluate(async () => {
  await window.SP.suggestReady;
  const f = await window.claude.use('sample');
  const j = await f.json('Test', {});
  const lim = await f.limits();
  const p = await (await window.claude.use('permissions')).request(['sample']);
  return { fn: !!window.SP.suggest.fn, j, lim, p, sent: window.__t.claude.length };
});
check(cl.fn, 'Vorschläge von Claude sind in der App verfügbar');
check(cl.j && cl.j.titel === 'Test-Titel' && cl.j.abschluss === 'Folgen!', 'Antwort von Claude wird gelesen', JSON.stringify(cl.j));
check(cl.p && cl.p.sample === 'granted' && cl.lim.images.maxCount === 12 && cl.sent === 1, 'Erlaubnis und Bildgrenze');

// 5. Zurück-Taste und Bildschirm an
const back = await page.evaluate(async () => {
  window.SP.help();
  const open = !!document.querySelector('.ask');
  const a = window.__spApp.back();
  await new Promise(r => setTimeout(r, 50));
  const closed = !document.querySelector('.ask');
  const b = window.__spApp.back();
  const l = await navigator.wakeLock.request('screen'); await l.release();
  return { open, a, closed, b, wake: window.__t.wake.slice(-2) };
});
check(back.open && back.a === true && back.closed, 'Zurück schließt den Dialog');
check(back.b === false, 'Zurück ohne Dialog geht an die App');
check(back.wake[0] === true && back.wake[1] === false, 'Bildschirm-an-Sperre geht an die App');
const work = await page.evaluate(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms)), T = window.__t, n = T.wake.length;
  // Export läuft (Sperre gehalten): Zurück warnt einmal, das zweite Mal geht an die App
  const l = await navigator.wakeLock.request('screen');
  const first = window.__spApp.back(), toast = document.getElementById('toasts').textContent, second = window.__spApp.back();
  await l.release();
  // Mitschreiben läuft: Bildschirm bleibt an, auch ohne dass die Seite darum bittet
  const m = T.wake.length; window.SP.asr.run = { p: 0, step: '', text: '' }; await wait(1300); const on = T.wake.slice(m).join();
  window.SP.asr.run = null; await wait(1300);
  return { first, second, toast: /arbeitet noch/.test(toast), lock: T.wake.slice(n, m).join(), on, off: T.wake.slice(m).join() };
});
check(work.first === true && work.second === false && work.toast && work.lock === 'true,false', 'Zurück während des Exports warnt erst', JSON.stringify(work));
check(work.on === 'true' && work.off === 'true,false', 'Bildschirm bleibt beim Mitschreiben an', `${work.on} / ${work.off}`);
const big = await page.evaluate(async () => {
  const wait = () => new Promise(r => setTimeout(r, 80));
  const fsOff = document.fullscreenEnabled === false;
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
  await wait();
  const on = document.body.classList.contains('vollbild');
  const handled = window.__spApp.back();
  await wait();
  return { fsOff, on, handled, off: !document.body.classList.contains('vollbild'), imm: window.__t.imm.slice() };
});
check(big.fsOff && big.on && big.handled && big.off, 'Vollbild über den Weg der Seite, Zurück verlässt es', JSON.stringify(big));
check(big.imm.join() === 'true,false', 'Systemleisten aus und wieder an', big.imm.join());

// Tastatur: Die App verkleinert die Ansicht. Das Feld, in dem getippt wird, muss sichtbar bleiben.
await page.click('#rail button[data-tab="text"]');
await page.evaluate(() => document.getElementById('titlet').focus());
const box = () => page.evaluate(() => { const r = e => { const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height) }; }, sel = q => { const e = document.querySelector(q); return e && e.offsetParent ? r(e) : null; }; return { vh: innerHeight, on: document.body.classList.contains('tastatur'), field: r(document.activeElement), panel: sel('#panel'), time: sel('#time'), rail: sel('#rail') }; });
const wide = await box();
const settle = async on => { await page.waitForFunction(v => document.body.classList.contains('tastatur') === v, on, { timeout: 5000 }).catch(() => {}); await page.waitForTimeout(250); };
await page.setViewportSize({ width: 412, height: 560 });
await settle(true);
const typing = await box();
await page.setViewportSize({ width: 412, height: 915 });
await settle(false);
const after = await box();
await page.evaluate(() => document.activeElement.blur());
await page.click('#rail button[data-tab="auto"]');
check(!wide.on && typing.on && typing.field.top >= typing.panel.top && typing.field.bottom <= typing.vh && typing.panel.h >= 200 && !typing.time && !typing.rail,
  'Beim Tippen bleibt das Feld sichtbar', `Feld ${typing.field.top}–${typing.field.bottom} von ${typing.vh}, Arbeitsbereich ${typing.panel.h} hoch`);
check(!after.on && !!after.time && !!after.rail && after.panel.h === wide.panel.h, 'Ohne Tastatur steht der Aufbau wieder', JSON.stringify({ on: after.on, panel: after.panel && after.panel.h }));

// Schlüssel: eine Frage zur Zeit, „Ohne Claude“ schaltet die Regie durch Claude aus, ein neuer Schlüssel schaltet sie ein
const keys = await page.evaluate(async () => {
  const T = window.__t, X = window.SP.auto, perm = await window.claude.use('permissions'), f = await window.claude.use('sample');
  const start = X.opt.claude;
  T.key = false; T.grant = false; T.asks = 0;
  const [a, b] = await Promise.all([perm.request(['sample']), f.json('Test', {}).then(() => 'ok', e => e.code)]);
  const declined = { a: a.sample, b, asks: T.asks, opt: X.opt.claude };
  window.__spApp.key(true); const on = X.opt.claude;
  window.__spApp.key(false); const off = X.opt.claude;
  T.grant = true; T.asks = 0;
  const c = await perm.request(['sample']); window.__spApp.key(true);
  window.__spApp.done('a1', { ok: true }); window.__spApp.done('c2', { ok: true });   // Antworten einer früheren Seite: wirkungslos
  return { start, declined, on, off, c: c.sample, asks: T.asks, end: X.opt.claude, kept: JSON.parse(window.SP.mem('auto') || '{}').claude, ids: T.ids.every(i => /^[ac][a-z0-9]+-\d+$/.test(i)) && T.ids.length > 2 };
});
check(keys.start === true && keys.declined.a === 'denied' && keys.declined.b === 'cancelled' && keys.declined.asks === 1 && keys.declined.opt === false,
  'Ohne Schlüssel: eine Frage, „Ohne Claude“ schaltet die Regie durch Claude aus', JSON.stringify(keys.declined));
check(keys.on === true && keys.off === false && keys.c === 'granted' && keys.asks === 1 && keys.end === true && keys.kept === true, 'Schalter „Claude führt Regie“ folgt dem Schlüssel', JSON.stringify(keys));
check(keys.ids, 'Kennungen der Aufrufe sind je Seite eigen');

// 6. Beispielprojekt exportieren und sichern
const ex = await page.evaluate(async () => {
  const SP = window.SP;
  let r = null; SP.on('exported', x => { r = x; });
  const t0 = performance.now();
  const ok = await SP.startExport({ auto: true });
  if (!ok || !r) return { ok: false };
  const saved = await SP.saveFile('beispiel.mp4', r.blob);
  const s = Object.values(window.__t.saves).pop();
  window.__t.blob = r.blob;
  return { ok, saved, size: r.blob.size, bytes: s.bytes, sec: Math.round((performance.now() - t0) / 1000), check: (r.check || []).filter(c => !c.ok).map(c => c.text), report: r.report };
});
check(ex.ok && ex.saved && ex.size > 100000 && ex.bytes === ex.size, 'Export des Beispiels und Sichern', ex.ok ? `${(ex.size / 1e6).toFixed(1)} MB in ${ex.sec} s` : 'Export fehlgeschlagen');
if (ex.check && ex.check.length) console.log('     Hinweise der Dateiprüfung:', ex.check.join(' | '));
// Was die Seite über ihren Export sagt; tools/quality/measure.py misst dieselbe Datei unabhängig nach
const own = r => r ? `${r.w}×${r.h}, ${r.fps} Bilder/s, ${r.video} (${r.hw}), Ton ${r.audio}, ${Number(r.lufs).toFixed(1)} LUFS, Spitze ${Number(r.tp).toFixed(1)} dBTP, Vorlauf des Ton-Encoders ${r.delay} Abtastwerte, gerechnet in ${Number(r.seconds).toFixed(1)} s` : 'kein Bericht';
const pull = async (file, key = 'blob') => {
  // Einen exportierten Blob aus der Seite holen und ablegen
  fs.mkdirSync(OUT, { recursive: true });
  const size = await page.evaluate(k => window.__t[k].size, key), fd = fs.openSync(path.join(OUT, file), 'w');
  for (let o = 0; o < size; o += 3 << 20) {
    const b64 = await page.evaluate(async ([k, a, b]) => { const u = new Uint8Array(await window.__t[k].slice(a, b).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, [key, o, Math.min(size, o + (3 << 20))]);
    fs.writeSync(fd, Buffer.from(b64, 'base64'));
  }
  fs.closeSync(fd);
};
if (ex.ok) { console.log('     Bericht der Seite:', own(ex.report)); await pull('beispiel.mp4'); }

// 8. Messlauf der App (Zahnrad → Messlauf): beide Prüfmuster rechnen und über die Brücke sichern. Gemessen wird außerhalb.
{
  // Beschäftigt (hier: Mitschreiben läuft): keine Rückfrage, nichts passiert
  const busy = await page.evaluate(async () => {
    const SP = window.SP, id = SP.P.id; SP.asr.run = { fake: true };
    try { const m = await window.__spApp.measure(); return { why: m.why, asked: !!document.querySelector('.ask'), same: SP.P.id === id }; }
    finally { SP.asr.run = null; }
  });
  check(busy.why === 'beschäftigt' && !busy.asked && busy.same, 'Messlauf: wartet, solange mitgeschrieben wird', JSON.stringify(busy));
  const pat = await page.evaluate(async () => {
    const SP = window.SP, before = Object.keys(window.__t.saves).length;
    SP.exportState.small = true; SP.exportState.quality = 'klein';   // der Messlauf rechnet trotzdem voll und stellt die Wahl zurück
    // Reihenfolge mitschreiben: Erst speichern, dann schließen
    const order = [], flush = SP.store.flush, fresh = SP.startFresh;
    SP.store.flush = () => { order.push('speichern'); return flush(); };
    SP.startFresh = (...a) => { order.push('schließen'); return fresh(...a); };
    const edited = SP.P.demo && SP.history.undo.length > 0;
    try {
      const run = window.__spApp.measure();
      await new Promise(r => setTimeout(r, 80));
      const start = document.querySelector('.ask .primary');
      if (!start) return { ok: false, why: 'Rückfrage vor dem Messlauf fehlt' };
      const asked = document.querySelector('.ask').textContent;
      start.click();
      const m = await run;
      if (!m.ok) return { ok: false, why: m.why };
      window.__t.blob = m.blob; window.__t.blob2 = m.ueb.blob;
      await new Promise(r => setTimeout(r, 80));
      const done = document.querySelector('.ask'), told = done ? done.textContent : '', buttons = done ? done.querySelectorAll('button').length : 0;
      if (done) document.querySelector('.ask .primary').click();
      const saves = Object.values(window.__t.saves).slice(before), u = m.ueb;
      const projects = (await SP.store.list()).filter(p => p.name === 'Messlauf').length;
      return { ok: true, size: m.blob.size, sec: Math.round(m.sec), report: m.report, check: m.check, dur: SP.tl.dur, asked, told, buttons, edited, order, save: saves[0] || null, name: m.name, where: m.where,
        ueb: { size: u.blob.size, sec: Math.round(u.sec), report: u.report, check: u.check, save: saves[1] || null, name: u.name, segs: SP.tl.segs.length, plan: SP.transPlan === null, takes: SP.P.takes.length },
        motion: { ...SP.P.motion }, caps: SP.P.captions.on, kept: SP.exportState.small === true && SP.exportState.quality === 'klein', projects };
    } finally { SP.store.flush = flush; SP.startFresh = fresh; }
  });
  check(pat.ok && pat.size > 50000, 'Messlauf: Prüfmuster gerechnet', pat.ok ? `${(pat.size / 1e6).toFixed(1)} MB in ${pat.sec} s` : pat.why);
  if (pat.ok) check(pat.ueb.size > 500000 && pat.ueb.segs === 24 && pat.ueb.takes === 2 && pat.ueb.plan, 'Messlauf: Übergänge gerechnet (zwei Aufnahmen, 24 Abschnitte, Plan danach wieder aus)',
    `${(pat.ueb.size / 1e6).toFixed(1)} MB in ${pat.ueb.sec} s, ${pat.dur.toFixed(2)} s lang, ${pat.ueb.segs} Abschnitte`);
  if (pat.ok) {
    check(pat.motion.punch === false && pat.motion.drift === false && pat.caps === false, 'Messlauf: ohne Bewegung und ohne Untertitel');
    check(pat.report.w === 1080 && pat.report.h === 1920 && pat.kept, 'Messlauf: rechnet in voller Größe, die Wahl im Export-Bereich bleibt', `${pat.report.w}×${pat.report.h}, Wahl erhalten: ${pat.kept}`);
    check(pat.order[0] === 'speichern' && pat.order[1] === 'schließen', 'Messlauf: speichert das offene Projekt, bevor er es schließt', pat.order.join(' → '));
    const whole = (sv, size, re, name) => !!sv && sv.done === true && sv.bytes === size && re.test(sv.name) && sv.name === name && sv.mime === 'video/mp4';
    check(whole(pat.save, pat.size, /^schnittplatz-messung-\d{4}-\d{2}-\d{2}-\d{6}\.mp4$/, pat.name) && whole(pat.ueb.save, pat.ueb.size, /^schnittplatz-uebergaenge-\d{4}-\d{2}-\d{2}-\d{6}\.mp4$/, pat.ueb.name),
      'Messlauf: beide Dateien gehen vollständig über die App-Brücke, eigener Name je Lauf', JSON.stringify([pat.save, pat.ueb.save]));
    check(/Messlauf fertig/.test(pat.told) && pat.told.includes('Filme/Schnittplatz') && pat.told.includes(pat.name) && pat.told.includes(pat.ueb.name) && pat.buttons === 1, 'Messlauf: Hinweis nennt Ort und beide Namen, ein Knopf', pat.told.slice(0, 260));
    check(pat.projects === 1, 'Messlauf: hinterlässt ein Projekt je Lauf', `${pat.projects} Projekte „Messlauf“`);
    check(pat.edited ? /verschwinden/.test(pat.asked) : !/geschlossen|verschwinden/.test(pat.asked), 'Messlauf: Rückfrage beim Beispiel wie bei „Neu“', pat.asked.slice(0, 160));
    console.log('     Bericht der Seite:', own(pat.report)); if (pat.check.length) console.log('     Hinweise der Dateiprüfung:', pat.check.join(' | '));
    console.log('     Bericht der Seite (Übergänge):', own(pat.ueb.report)); if (pat.ueb.check.length) console.log('     Hinweise der Dateiprüfung (Übergänge):', pat.ueb.check.join(' | '));
    await pull('muster-export.mp4');
    await pull('uebergang-export.mp4', 'blob2');
    // Eigenes Material offen (hier: das Muster selbst): Die Rückfrage sagt, was geschlossen wird und dass es bleibt. Ablehnen lässt alles stehen
    const again = await page.evaluate(async () => {
      const SP = window.SP, id = SP.P.id, n = Object.keys(window.__t.saves).length;
      const run = window.__spApp.measure();
      await new Promise(r => setTimeout(r, 80));
      const box = document.querySelector('.ask'), text = box ? box.textContent : '';
      if (box) box.querySelector('.btn:not(.primary)').click();
      const m = await run;
      return { text: text.slice(-90), told: /Dafür wird „Messlauf“ geschlossen\. Es bleibt auf diesem Gerät unter „Projekte“\./.test(text), why: m.why, same: SP.P.id === id && Object.keys(SP.P.assets).length === 2, saves: Object.keys(window.__t.saves).length - n };
    });
    check(again.told && again.why === 'abgelehnt' && again.same && again.saves === 0, 'Messlauf: sagt bei eigenem Projekt, was geschlossen wird, Ablehnen ändert nichts', JSON.stringify(again));
    // Vorschau angehalten (kein altes Bild zur Hand): Schieben, Wisch und Überblenden zeigen das neue Bild, nie den leeren Grund
    const still = await page.evaluate(() => {
      const SP = window.SP, c = document.createElement('canvas'), src = document.createElement('canvas'), out = {};
      c.width = 270; c.height = 480; src.width = 1080; src.height = 1920;
      const x = c.getContext('2d', { alpha: false, willReadFrequently: true }), sx = src.getContext('2d'); sx.fillStyle = 'rgb(200,60,90)'; sx.fillRect(0, 0, 1080, 1920);
      try {
        for (const tr of ['schieben', 'wisch', 'ueber']) {
          SP.transPlan = SP.tl.segs.slice(1).map(() => tr);
          const g = SP.tl.segs[2], left = [];
          for (const k of [1, 4, 7]) { SP.render(x, 270, 480, g.t0 + k / 30, () => ({ img: src, w: 1080, h: 1920, rot: 0 }), { purpose: 'vorschau', bare: true, grade: null }); left.push([...x.getImageData(2, 240, 1, 1).data].slice(0, 3).join(',')); }
          out[tr] = { art: SP.transOf(g), left };
        }
      } finally { SP.transPlan = null; }
      return out;
    });
    check(Object.values(still).every(v => v.art && v.left.every(c => c === '200,60,90')), 'Vorschau angehalten: Übergänge ohne altes Bild zeigen das neue, nie den Grund', JSON.stringify(still));
    // Vorschau beim Abspielen: Im Überblenden läuft das alte Bild weiter (Griff), wie im Export. Gelesen wird der Zähler des
    // alten Bilds in jedem Bild, das die Vorschau im Übergang zeichnet (Ereignis 'frame'). Langsame Rechner zeichnen in den
    // 0,3 s nur wenige Bilder: bis zu drei Durchläufe, entschieden wird ab zwei lesbaren Bildern
    const live = await page.evaluate(async () => {
      const SP = window.SP, PL = SP.player, g = SP.tl.segs[2], c = PL.canvas, k = c.width / 1080, sleep = ms => new Promise(r => setTimeout(r, ms));
      const x = c.getContext('2d', { willReadFrequently: true }), tries = [];
      const bit = i => { const cx = (140 + i * 80 + 40) * k, w = 16 * k, h = 30 * k, a = x.getImageData(cx - w / 2, (990 + 65) * k - h / 2, w, h).data, b = x.getImageData(cx - w / 2, (990 + 215) * k - h / 2, w, h).data; let s1 = 0, s2 = 0; for (let j = 1; j < a.length; j += 4) { s1 += a[j]; s2 += b[j]; } s1 /= a.length / 4; s2 /= b.length / 4; return Math.abs(s1 - s2) < 24 ? null : s1 > s2 ? 1 : 0; };
      const read = () => { let v = 0; for (let i = 0; i < 10; i++) { const b = bit(i); if (b === null) return null; v |= b << i; } return v; };   // Szene Y: niedrigstes Bit links
      await sleep(1500);                                      // Vorschaubilder und Tonanalyse fertig, sonst springt die Vorschau neu an
      for (let n = 0; n < 3; n++) {
        const reads = []; let draws = 0;
        const off = SP.on('frame', t => { if (t >= g.t0 && t < g.t0 + 0.3) { draws++; const v = read(); if (v !== null) reads.push(v); } });
        PL.seek(g.t0 - 0.6); await sleep(300); await PL.play();
        const until = performance.now() + 8000;                // spielt die Vorschau nicht, endet die Prüfung trotzdem
        while (PL.playing && PL.t < g.t0 + 0.35 && performance.now() < until) await sleep(15);
        PL.pause(); off(); tries.push({ reads, draws });
        if (reads.length >= 3) break;
      }
      const best = tries.reduce((a, b) => (b.reads.length > a.reads.length ? b : a));
      return { art: SP.transOf(g), tries, reads: best.reads };
    });
    // Stehendes Bild: ein Wert. Laufendes: mehrere, steigend (am Schnitt darf das Video der Uhr ein Bild hinterher sein)
    const ups = live.reads.slice(1).every((v, i) => v >= live.reads[i]), distinct = new Set(live.reads).size;
    if (live.reads.length < 2) console.log(`HINW Vorschau beim Abspielen: dieser Rechner zeichnet zu wenige Bilder im Übergang, nicht prüfbar: ${JSON.stringify(live.tries)}`);
    else check(live.art === 'ueber' && ups && distinct >= 2, 'Vorschau beim Abspielen: im Überblenden läuft das alte Bild weiter (Griff)', JSON.stringify(live));
  }
}

// 7. echtes Mitschreiben
if (hasModel && ASR_VIDEO) {
  const lang = (ASR_REF && ASR_REF.lang) || 'de';
  const asr = await page.evaluate(async ({ url, lang }) => {
    const SP = window.SP;
    SP.startFresh('Spracherkennung');
    const blob = await (await fetch(url)).blob();
    const added = await SP.importFiles([new File([blob], 'sprache.mp4', { type: 'video/mp4' })]);
    const v = added.find(a => a.kind === 'video');
    if (!v) return { ok: false, why: 'kein Video importiert' };
    SP.asr.lang = lang;
    const t0 = performance.now();
    const ok = await SP.asr.start(v.id, { quiet: true });
    // So, wie es im Bild steht: Wörter auf der Zeitleiste und die Karten, zu denen die Seite sie zusammenfasst
    const W = SP.tlWords(), at = new Map(W.map((w, i) => [w, i]));
    const words = W.map(w => ({ t: w.text, s: +w.t0.toFixed(3), e: +w.t1.toFixed(3) }));
    const cards = SP.cards().map(c => ({ t0: +c.t0.toFixed(3), end: +c.end.toFixed(3), text: c.words.map(w => w.text).join(' '), idx: c.words.map(w => at.get(w)) }));
    const { style, per, hl, upper, punct } = SP.P.captions;
    // Schnitte: jedes Wort einzeln herausschneiden, wie beim Löschen im Text (SP.cutSlips), danach den alten Stand zurück
    const take = SP.P.takes.find(k => k.asset === v.id), kept = JSON.stringify(take.kept);
    const CW = (SP.P.words[v.id] || []).map(w => ({ k: take.id, s: w.s, e: w.e, t: w.t, h: w.h || 0 }));   // h: gehörte Grenzen (wie SP.slipWords)
    const cuts = CW.map((w, i) => { const r = { k: take.id, a: i, b: i }; SP.cutSlips(CW, [r]); take.kept = JSON.parse(kept); return { t: w.t, from: +r.from.toFixed(3), to: +r.to.toFixed(3) }; });
    const cues = SP.srtCues().map(c => ({ t0: +c.t0.toFixed(3), end: +c.end.toFixed(3), text: c.lines.join(' '), idx: c.words.map(w => at.get(w)) }));
    return { ok, words, cards, cues, cuts, srt: SP.toSrt(), captions: { style, per, hl, upper, punct }, err: SP.asr.err, sec: Math.round((performance.now() - t0) / 1000), grenzen: (SP.asr.last && SP.asr.last.grenzen) || null };
  }, { url: `${base}/test/sprache.mp4`, lang });
  const said = (asr.words || []).map(w => w.t).join(' '), low = said.toLowerCase();
  const want = ASR_REF ? ASR_REF.woerter.map(w => w.t.toLowerCase()) : ['hallo', 'willkommen', 'schnittplatz', 'untertitel'];
  const hits = want.filter(w => low.includes(w)).length / want.length;
  const g = asr.grenzen;
  check(asr.ok && hits >= 0.5, `Mitschreiben mit Whisper (${lang})`, `${asr.sec} s, ${Math.round(100 * hits)} % der Wörter gefunden: „${said.slice(0, 140)}“${asr.err ? ' Fehler: ' + asr.err : ''}`);
  // Wortgrenzen: In der App hört Vosk nach, wo die Wörter liegen (web/app/wortgrenzen.js). Das Modell liegt im Asset Pack.
  const voskModel = fs.existsSync(path.join(DIRS[1], 'www/asr/vosk/de/dateien.json'));
  if (voskModel) check(!!g && !g.error && g.heard >= 0.8 * g.words, 'Wortgrenzen gehört (Vosk)', g ? `${g.heard} von ${g.words} Wörtern, ${g.snap} Kanten an Pausen, Modell ${g.loadMs} ms (${g.heapMB} MB), zusammen ${g.ms} ms${g.error ? ', Fehler: ' + g.error : ''}` : 'nicht gelaufen');
  else console.log('     Wortgrenzen nicht geprüft (Vosk-Modell fehlt)');
  if (ASR_REF && asr.ok) {
    fs.mkdirSync(OUT, { recursive: true });
    const { srt, ...rest } = asr;
    fs.writeFileSync(path.join(OUT, 'sprache-erkannt.json'), JSON.stringify({ quelle: 'tools/smoke/smoke.mjs', chrome: browser.version(), ...rest }, null, 1));
    fs.writeFileSync(path.join(OUT, 'sprache.srt'), srt);
    check(asr.cards.length > 0 && [...asr.cards, ...asr.cues].every(c => c.idx.every(i => Number.isInteger(i))) && asr.cuts.length === asr.words.length, 'Untertitel-Karten, Wörter und Schnitte für die Messung', `${asr.words.length} Wörter, ${asr.cards.length} Karten, ${asr.cuts.length} Schnitte → tools/smoke/out/sprache-erkannt.json, sprache.srt`);
  }
  // Eingefügter Text: SP.alignTo legt ihn sofort geschätzt, Vosk hört im Hintergrund nach (Hinweis „Wortgrenzen nachgehört.“)
  if (voskModel && ASR_REF && asr.ok) {
    const tx = await page.evaluate(async ({ text }) => {
      const SP = window.SP, id = SP.P.takes[0].asset, n = SP.alignTo(id, text), t0 = performance.now();
      let W = [];
      while (performance.now() - t0 < 30000) { W = SP.P.words[id] || []; if (W.length && W.filter(w => w.h).length >= 0.8 * W.length) break; await SP.sleep(200); }
      await SP.sleep(400);
      return { n, words: W.length, heard: W.filter(w => w.h === 3).length, ms: Math.round(performance.now() - t0), toast: document.body.innerText.includes('Wortgrenzen nachgehört'), err: (window.SP_WORTGRENZEN || {}).error || '' };
    }, { text: ASR_REF.text });
    check(tx.n > 0 && tx.words === tx.n && tx.heard >= 0.8 * tx.n && tx.toast && !tx.err, 'Eingefügter Text: Wortgrenzen im Hintergrund nachgehört', `${tx.heard} von ${tx.n} Wörtern gehört, nach ${tx.ms} ms, Hinweis ${tx.toast ? 'da' : 'fehlt'}${tx.err ? ', Fehler: ' + tx.err : ''}`);
  }
} else {
  console.log(`     Mitschreiben nicht geprüft (${hasModel ? 'kein Testvideo' : 'Modell fehlt'})`);
}

// Die Seite darf nicht ins Netz (wie in der App): Der Versuch muss an der Regel scheitern
const net = await page.evaluate(async () => {
  let blocked = 0; document.addEventListener('securitypolicyviolation', e => { if (/csp-probe\.invalid/.test(e.blockedURI)) blocked++; });
  let fetched = false; try { await fetch('https://csp-probe.invalid/x', { mode: 'no-cors' }); fetched = true; } catch { /* soll scheitern */ }
  try { new WebSocket('wss://csp-probe.invalid/x'); } catch { /* soll scheitern */ }
  await new Promise(r => setTimeout(r, 200));
  return { blocked, fetched };
});
check(net.blocked === 2 && !net.fetched, 'Seite kommt nicht ins Netz (fetch, WebSocket)', JSON.stringify(net));

// Start ohne Schlüssel: Der Schalter „Claude führt Regie“ ist aus und wird angeboten, eine Frage kommt erst beim Einschalten
const page2 = await browser.newPage({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });
page2.on('pageerror', e => errors.push('ohne Schlüssel: ' + String(e && e.message || e)));
await page2.addInitScript(() => { window.__t = { key: false }; });
await page2.addInitScript(fake);
await page2.goto(`${base}/assets/www/index.html`);
await page2.waitForFunction(() => window.SP && window.SP.ready === true, null, { timeout: 120000 });
const nokey = await page2.evaluate(async () => { await window.SP.suggestReady; window.SP.renderPanel(); const t = document.getElementById('au-claude'); return { opt: window.SP.auto.opt.claude, fn: !!window.SP.suggest.fn, shown: !!t, checked: !!(t && t.checked), asks: window.__t.asks }; });
check(nokey.opt === false && nokey.fn && nokey.shown && !nokey.checked && nokey.asks === 0, 'Start ohne Schlüssel: Regie durch Claude ist aus, aber angeboten', JSON.stringify(nokey));
await page2.close();

const real = errors.filter(e => !/favicon/i.test(e));
check(real.length === 0, 'Keine Fehler in der Seite', real.slice(0, 5).join(' | '));
await browser.close();
server.close();
console.log(fails.length ? `\n${fails.length} Prüfung(en) fehlgeschlagen.` : '\nAlle Prüfungen bestanden.');
process.exit(fails.length ? 1 : 0);
