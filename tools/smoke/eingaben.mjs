// Ungewöhnliche Videos vom Handy (docs/ABNAHME.md, J1 bis J8): die Seite der App in Chrome mit Handy-Maßen bekommt Videos,
// wie Handys und Messenger sie liefern, und geht den einfachen Weg (Auswählen, Los geht’s, fertig).
//   J1  gelesen wird richtig: gedreht (Drehung nur im Kopf der Datei), quer 16:9, 60 Bilder/s, wechselnde Bildrate, Ton mono
//       mit 44,1 kHz, Bildschirmaufnahme 1080 × 2400, 4K hochkant, 0,8 s kurz, ohne Ton: Größe, Drehung, Länge und Ton stimmen
//   J2  gedreht: das fertige Video steht richtig herum
//   J3  quer: fertig in 1080 × 1920, ohne Fehler
//   J4  ohne Ton: fertig, „Es musste nichts raus.“, keine Meldung über fehlenden Ton
//   J5  abgeschnittene Datei (Übertragung abgebrochen): der lesbare Teil zählt, eine Meldung sagt es, der Ton reicht bis ans Ende;
//       abgebrochen vor dem Index (Index am Ende, wie Kameras schreiben): klare Meldung, kein Hänger
//   J6  Tondatei statt Video: Der Bildschirm sagt, was es ist; das nächste Video beginnt ohne diese Datei als Musik
//   J7  ein Video, das dieses Gerät nicht lesen kann (hier HEVC, in der App am Handy meist lesbar): klare Meldung, kein Hänger
//   J8  Gesang über den einfachen Weg: als Gesang erkannt, gestimmt und fertig ohne Fehler
// Aufruf: node tools/smoke/eingaben.mjs   (vorher: python3 tools/prepare_assets.py)
// Ergebnis: tools/smoke/out/eingaben.json
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { inRuhe } from './tippen.mjs';
import { singe, LIEDER, SR } from './gesang-synth.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DIRS = [path.join(ROOT, 'android/app/src/main/assets'), path.join(ROOT, 'android/model/src/main/assets')];
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain', wasm: 'application/wasm', woff2: 'font/woff2', onnx: 'application/octet-stream', mp4: 'video/mp4', svg: 'image/svg+xml' };
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const OUT = path.join(ROOT, 'tools/smoke/out'), DIR = path.join(OUT, 'eingaben');
fs.mkdirSync(DIR, { recursive: true });
const CSP = (fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/de/schnittplatz/app/AssetServer.java'), 'utf8').match(/String CSP = "([^"]+)"/) || [])[1];
if (!CSP) { console.error('CSP in AssetServer.java nicht gefunden.'); process.exit(1); }
const t00 = Date.now();

/* ---------- Videos wie vom Handy (aus der Vergleichsaufnahme, 4 s) ---------- */
const S = path.join(ROOT, 'tools/quality/referenz/sprache.mp4'), V = n => path.join(DIR, n + '.mp4');
const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);
const x264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p'], aac = ['-c:a', 'aac', '-b:a', '160k'];
// bunt: Testbild mit rotem Streifen und „OBEN“ am oberen Rand (für die Richtung), dazu die Stimme der Vergleichsaufnahme
const SCHRIFT = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf'].find(f => fs.existsSync(f));
ff('-f', 'lavfi', '-i', 'testsrc2=s=720x1280:r=30:d=4', '-t', '4', '-i', S, '-filter_complex', `[0:v]drawbox=x=0:y=0:w=720:h=200:color=red@1:t=fill${SCHRIFT ? `,drawtext=fontfile=${SCHRIFT}:text=OBEN:fontsize=120:fontcolor=white:x=(w-tw)/2:y=40` : ''}[v]`, '-map', '[v]', '-map', '1:a', ...x264, ...aac, '-shortest', V('bunt'));
ff('-i', V('bunt'), '-vf', 'transpose=2', ...x264, '-c:a', 'copy', V('liegend'));
ff('-display_rotation:v:0', '-90', '-i', V('liegend'), '-c', 'copy', V('gedreht'));               // hochkant gefilmt, liegend gespeichert, gedreht im Kopf
ff('-t', '4', '-i', S, '-vf', 'scale=-2:1080,pad=1920:1080:(ow-iw)/2:0,setsar=1', ...x264, ...aac, V('quer'));      // quadratische Bildpunkte, sonst 1920 × 1081
ff('-t', '4', '-i', S, '-vf', 'fps=60', ...x264, ...aac, V('60fps'));
ff('-t', '4', '-i', S, '-vf', "select='not(eq(mod(n\\,7)\\,3))*not(eq(mod(n\\,11)\\,5))'", '-fps_mode', 'vfr', ...x264, ...aac, V('vfr'));
ff('-t', '4', '-i', S, ...x264, '-c:a', 'aac', '-ac', '1', '-ar', '44100', V('mono44'));
ff('-t', '4', '-i', S, '-vf', 'scale=1080:-2,pad=1080:2400:0:(oh-ih)/2', ...x264, ...aac, V('bildschirm'));
ff('-t', '2', '-i', S, '-vf', 'scale=2160:3840', ...x264, ...aac, V('hoch4k'));
ff('-ss', '2', '-t', '0.8', '-i', S, ...x264, ...aac, V('kurz'));
ff('-t', '4', '-i', S, '-an', ...x264, V('ohne-ton'));
ff('-t', '10', '-i', S, ...x264, ...aac, '-movflags', '+faststart', V('voll'));      // Index (moov) vorn, wie Messenger Videos weitergeben
fs.writeFileSync(V('abgeschnitten'), fs.readFileSync(V('voll')).subarray(0, 60000));                  // die ersten 60 KB: rund 3 s lesbar
{ // Index am Ende (so schreiben Kameras), abgebrochen vor dem Index: ftyp und der Anfang der Daten, kein moov
  const b = fs.readFileSync(V('voll')), box = {}; for (let i = 0; i + 8 <= b.length; ) { const n = b.readUInt32BE(i); box[b.toString('latin1', i + 4, i + 8)] = [i, n]; if (n < 8) break; i += n; }
  fs.writeFileSync(V('ohne-index'), Buffer.concat([b.subarray(box.ftyp[0], box.ftyp[0] + box.ftyp[1]), b.subarray(box.mdat[0], box.mdat[0] + 60000)]));
}
ff('-f', 'lavfi', '-i', 'sine=f=440:d=6', '-c:a', 'aac', path.join(DIR, 'ton.m4a')); fs.copyFileSync(path.join(DIR, 'ton.m4a'), V('ton'));   // Ton in einer .mp4
ff('-t', '4', '-i', S, '-c:v', 'libx265', '-preset', 'ultrafast', '-x265-params', 'log-level=error', '-tag:v', 'hvc1', '-pix_fmt', 'yuv420p', ...aac, V('hevc'));
{ // Gesang: das Pop-Lied aus tools/smoke/gesang-synth.mjs unter einem Testbild. Das Bild bekommt eine feste Länge: Mit -shortest allein
  // schreibt ffmpeg je nach Rechner bis zu einer Sekunde Bild mehr als Ton (am 24. Dezember 2026 auf GitHub 11,5 statt 10,7 s)
  const g = singe(LIEDER.pop), wav = path.join(DIR, 'gesang.f32'); fs.writeFileSync(wav, Buffer.from(Float32Array.from(g.x).buffer));
  ff('-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', wav, '-f', 'lavfi', '-i', `testsrc2=s=720x1280:r=30:d=${(g.x.length / SR).toFixed(2)}`, '-map', '1:v', '-map', '0:a', '-shortest', ...x264, '-c:a', 'aac', '-b:a', '192k', V('gesang'));
}
const echtVoll = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'packet=pts_time', '-select_streams', 'v:0', '-of', 'csv=p=0', V('abgeschnitten')], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).pop();

/* ---------- Seite ---------- */
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), rel = decodeURIComponent(u.pathname).replace(/^\/assets\//, '');
  if (!u.pathname.startsWith('/assets/www/') || rel.includes('..')) { res.writeHead(404).end(); return; }
  const file = DIRS.map(d => path.join(d, rel)).find(f => fs.existsSync(f) && fs.statSync(f).isFile());
  if (!file) { res.writeHead(404).end(); return; }
  const head = { 'content-type': MIME[path.extname(file).slice(1)] || 'application/octet-stream', 'cache-control': 'no-store' };
  if (file.endsWith('.html')) head['content-security-policy'] = CSP;
  res.writeHead(200, head); fs.createReadStream(file).pipe(res);
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;
const fails = [], rows = [];
const check = (ok, what, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${what}${info ? ': ' + info : ''}`); rows.push({ ok: !!ok, what, info }); if (!ok) fails.push(what); };
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
console.log(`Chrome ${browser.version()}`);
const kurz = ms => new Promise(r => setTimeout(r, ms));
const until = async (page, fn, ms) => { const t = Date.now(); for (;;) { if (await page.evaluate(fn)) return true; if (Date.now() - t > ms) return false; await kurz(300); } };
const seite = async () => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });
  const page = inRuhe(await ctx.newPage()), errors = [];
  page.on('pageerror', e => errors.push(String(e && e.message || e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|csp-probe\.invalid/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
  await page.addInitScript(() => {
    const T = (window.__t = { saves: {}, meldungen: [] });
    window.SPAppNative = { info: () => JSON.stringify({ version: 'test', build: 0, model: 'claude-sonnet-5-5', webview: 'chrome' }), hasKey: () => false, immersive() {}, openSettings() {}, keepScreenOn() {}, work() {},
      saveBegin: (name, mime) => { const id = 's' + Object.keys(T.saves).length; T.saves[id] = { name, mime, bytes: 0, done: null }; return id; }, saveChunk: (id, b64) => { T.saves[id].bytes += atob(b64).length; return true; },
      saveEnd: (id, ok) => { T.saves[id].done = ok; return ok ? 'Filme/Schnittplatz' : ''; }, shareLast: () => false, claude: () => {}, claudeCancel: () => {}, askKey: () => {} };
  });
  await page.goto(`${base}/assets/www/index.html`);
  await page.waitForFunction(() => window.SP && window.SP.ready === true && window.SP.einfach, null, { timeout: 120000 });
  // Meldungen mitschreiben (einmal, nach dem einfachen Modus, der sie für sich umschreibt)
  await page.evaluate(() => { const SP = window.SP, o = SP.toast; SP.toast = (m, ...a) => { window.__t.meldungen.push(String(m)); return o(m, ...a); }; });
  return { ctx, page, errors };
};
const waehlen = async (page, file) => { const ch = page.waitForEvent('filechooser'); const start = page.locator('#ef-waehlen'); await ((await start.count()) ? start.first() : page.locator('#einfach button', { hasText: /Video wählen/ }).first()).tap(); await (await ch).setFiles(file); };
const gelesen = async page => { await until(page, () => window.SP.einfach.bildschirm() === 'stil', 20000); await until(page, () => !window.SP.importing(), 240000); await kurz(500); };
const lage = page => page.evaluate(() => {
  const SP = window.SP, k = SP.P.takes[0], A = k && SP.A.get(k.asset);
  const rms = (b, a, e) => { if (!b) return -200; const x = b.getChannelData(0), i0 = Math.max(0, Math.floor(a * b.sampleRate)), i1 = Math.min(x.length, Math.floor(e * b.sampleRate)); let s = 0; for (let i = i0; i < i1; i++) s += x[i] * x[i]; return i1 > i0 ? 10 * Math.log10(s / (i1 - i0) + 1e-20) : -200; };
  return { screen: SP.einfach.bildschirm(), takes: SP.P.takes.length, musik: !!SP.P.music, assets: Object.values(SP.P.assets).map(a => a.kind),
    A: A ? { w: A.w, h: A.h, rot: A.rot || 0, dur: +A.dur.toFixed(2), ton: A.audio ? +A.audio.duration.toFixed(2) : null, abgeschnitten: A.abgeschnitten || null, tonEnde: A.audio ? +rms(A.audio, A.dur - 0.9, A.dur - 0.1).toFixed(1) : null } : null,
    hinweis: [...document.querySelectorAll('#einfach [role=alert]')].map(e => e.textContent).join(' | '), meldungen: window.__t.meldungen.slice() };
});
const fertigMachen = async (page, stil) => {
  if (stil) await page.locator('#einfach .ef-stil', { hasText: stil }).first().tap();
  await page.locator('#ef-los').first().tap();
  await until(page, () => window.SP.einfach.bildschirm() === 'arbeit', 10000);
  const ok = await until(page, () => !window.SP.einfach.arbeit(), 1200000);
  await kurz(1500);
  return ok && page.evaluate(async () => {
    const SP = window.SP, E = SP.exportState, R = E.res && E.res.report;
    const r = { screen: SP.einfach.bildschirm(), text: (document.querySelector('#einfach .ef-s') || {}).innerText || '', video: R ? { w: R.w, h: R.h, frames: R.frames, dur: +R.dur.toFixed(2) } : null, pruefung: E.res ? (E.res.check || []).filter(c => !c.ok).map(c => c.text) : ['kein Video'] };
    // Richtung: ein Bild aus dem fertigen Video, Farbe oben und unten
    if (E.res && E.res.blob) {
      const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(E.res.blob);
      await new Promise(ok => { v.onloadeddata = ok; setTimeout(ok, 5000); }); v.currentTime = Math.min(1, (v.duration || 2) / 2); await new Promise(ok => { v.onseeked = ok; setTimeout(ok, 5000); });
      const c = document.createElement('canvas'); c.width = 108; c.height = 192; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(v, 0, 0, 108, 192);
      const band = (y0, y1) => { const d = x.getImageData(0, y0, 108, y1 - y0).data; let rr = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4) { rr += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } return [rr / n, g / n, b / n].map(Math.round); };
      r.oben = band(2, 14); r.unten = band(178, 190); URL.revokeObjectURL(v.src);
    }
    return r;
  });
};
const E = {};

/* ---------- J1: gelesen wird richtig ---------- */
const SOLL = {
  gedreht: a => a.w === 720 && a.h === 1280 && a.rot % 180 !== 0 && Math.abs(a.dur - 4) < 0.15, quer: a => a.w === 1920 && a.h === 1080 && Math.abs(a.dur - 4) < 0.15,
  '60fps': a => a.w === 720 && a.h === 1280 && Math.abs(a.dur - 4) < 0.15 && Math.abs(a.ton - 4) < 0.15, vfr: a => Math.abs(a.dur - 4) < 0.25 && Math.abs(a.ton - 4) < 0.15,
  mono44: a => Math.abs(a.ton - 4) < 0.15 && a.tonEnde > -60, bildschirm: a => a.w === 1080 && a.h === 2400, hoch4k: a => a.w === 2160 && a.h === 3840 && Math.abs(a.dur - 2) < 0.15,
  kurz: a => Math.abs(a.dur - 0.8) < 0.1 && a.ton !== null, 'ohne-ton': a => a.ton === null && Math.abs(a.dur - 4) < 0.15
};
for (const n of Object.keys(SOLL)) {
  const { ctx, page, errors } = await seite();
  await waehlen(page, V(n)); await gelesen(page);
  const L = await lage(page); E[n] = L;
  const stumm = n !== 'ohne-ton' || !L.meldungen.some(m => /Ton .* ließ sich nicht lesen/.test(m));
  check(L.A && SOLL[n](L.A) && stumm && !L.hinweis && !errors.length, `J1 ${n}: gelesen wie gefilmt`, L.A ? `${L.A.w} × ${L.A.h}, Drehung ${L.A.rot}°, ${L.A.dur} s, Ton ${L.A.ton === null ? 'keiner' : L.A.ton + ' s'}${errors.length ? ' · ' + errors[0] : ''}` : `nicht gelesen: ${L.hinweis || L.meldungen.join(' | ')}`);
  await ctx.close();
}

/* ---------- J2 bis J4, J8: bis zum fertigen Video ---------- */
const durch = async (n, stil) => { const { ctx, page, errors } = await seite(); await waehlen(page, V(n)); await gelesen(page); const r = await fertigMachen(page, stil); const L = await lage(page); await ctx.close(); return { r, L, errors }; };
{
  const { r, errors } = await durch('gedreht', 'Doku'); E.J2 = r;
  const rot = c => c && c[0] > 150 && c[1] < 100 && c[2] < 100;
  check(r && r.screen === 'fertig' && r.video && r.video.w === 1080 && r.video.h === 1920 && rot(r.oben) && !rot(r.unten) && !r.pruefung.length && !errors.length, 'J2 gedreht: Das fertige Video steht richtig herum (roter Streifen oben)', r ? `oben ${JSON.stringify(r.oben)}, unten ${JSON.stringify(r.unten)}` : 'nicht fertig');
}
{
  const { r, errors } = await durch('quer'); E.J3 = r;
  check(r && r.screen === 'fertig' && r.video && r.video.w === 1080 && r.video.h === 1920 && Math.abs(r.video.dur - 4) < 1 && !r.pruefung.length && !errors.length, 'J3 quer: fertig in 1080 × 1920, ohne Fehler', r && r.video ? `${r.video.w} × ${r.video.h}, ${r.video.dur} s` : 'nicht fertig');
}
{
  const { r, L, errors } = await durch('ohne-ton'); E.J4 = r;
  check(r && r.screen === 'fertig' && r.video && /Es musste nichts raus/.test(r.text) && !L.meldungen.some(m => /Ton .* ließ sich nicht lesen/.test(m)) && !r.pruefung.length && !errors.length, 'J4 ohne Ton: fertig, „Es musste nichts raus.“, keine Meldung über fehlenden Ton', r && r.video ? `${r.video.dur} s` : 'nicht fertig');
}

/* ---------- J5: abgeschnittene Datei ---------- */
{
  const { ctx, page, errors } = await seite();
  await waehlen(page, V('abgeschnitten')); await gelesen(page);
  const L = await lage(page); E.J5 = { ...L, echtVoll };
  const m = L.meldungen.find(x => /nur bis \d+:\d\d vollständig/.test(x)) || '';
  check(L.A && L.A.abgeschnitten && Math.abs(L.A.dur - echtVoll) < 0.25 && L.A.abgeschnitten.dur > 9 && L.A.ton >= L.A.dur - 0.2 && L.A.tonEnde > -60 && m && !errors.length, 'J5 abgeschnittene Datei: der lesbare Teil zählt (Bild und Ton bis ans Ende), eine Meldung sagt es',
    L.A ? `Kopf verspricht ${L.A.abgeschnitten ? L.A.abgeschnitten.dur.toFixed(1) : '–'} s, lesbar ${echtVoll.toFixed(2)} s, App nimmt ${L.A.dur} s, Ton ${L.A.ton} s (zuletzt ${L.A.tonEnde} dB); „${m}“` : 'nicht gelesen');
  await ctx.close();
}

{ // J5, Index am Ende: Ohne Index ist nichts lesbar; dann eine klare Meldung und kein Hänger
  const { ctx, page, errors } = await seite(), t = Date.now();
  await waehlen(page, V('ohne-index')); await gelesen(page);
  const L = await lage(page), sek = (Date.now() - t) / 1000; E.J5ende = { ...L, sek };
  const knopf = await page.evaluate(() => [...document.querySelectorAll('#einfach button')].some(b => /Anderes Video wählen/.test(b.textContent)));
  check(!L.A && /ließ sich nicht öffnen/.test(L.hinweis) && knopf && sek < 60 && !errors.length, 'J5 abgebrochen vor dem Index (Index am Ende, wie Kameras schreiben): klare Meldung, „Anderes Video wählen“, kein Hänger',
    `„${L.hinweis}“ nach ${sek.toFixed(0)} s${errors.length ? ' · ' + errors[0] : ''}`);
  await ctx.close();
}

{ // J5: War vorher ein eigenes Video offen, führt „Weitermachen“ am Start zu ihm zurück
  const { ctx, page, errors } = await seite();
  await waehlen(page, V('kurz')); await gelesen(page); await kurz(1200);
  const vor = await page.evaluate(() => ({ id: window.SP.P.id, name: window.SP.P.name })); await page.evaluate(() => window.SP.einfach.zurueck()); await until(page, () => window.SP.einfach.bildschirm() === 'start', 8000);
  await waehlen(page, V('ohne-index')); await gelesen(page);
  const k = await page.evaluate(() => ({ titel: (document.querySelector('#einfach .ef-h1') || {}).textContent || '', los: !!document.getElementById('ef-los'), gelb: [...document.querySelectorAll('#einfach .ef-btn.primary')].map(b => b.textContent.trim()).join() }));
  await page.evaluate(() => window.SP.einfach.zurueck()); await until(page, () => window.SP.einfach.bildschirm() === 'start', 8000); await kurz(500);
  const zeile = await page.evaluate(() => (document.getElementById('ef-weiter') || {}).innerText || ''); if (zeile) await page.locator('#ef-weiter').tap(); await until(page, () => window.SP.einfach.bildschirm() === 'stil' && window.SP.P.takes.length === 1, 20000); await kurz(400);
  const nach = await page.evaluate(() => ({ id: window.SP.P.id, screen: window.SP.einfach.bildschirm(), takes: window.SP.P.takes.length, da: !!window.SP.A.get((window.SP.P.takes[0] || {}).asset) }));
  check(k.titel === 'Das Video geht nicht auf' && !k.los && k.gelb === 'Anderes Video wählen' && /Weitermachen/.test(zeile) && nach.id === vor.id && nach.takes === 1 && nach.da && !errors.length, 'J5 ein Video, das nicht aufgeht, bekommt einen eigenen Bildschirm ohne „Los geht’s“; das Video von vorher ist nicht weg: „Weitermachen“ am Start öffnet es wieder',
    `„${k.titel}“ [${k.gelb}]; „${zeile.replace(/\n/g, ' · ')}“ → ${nach.id === vor.id ? 'dasselbe Projekt' : 'ein anderes Projekt'}, ${nach.screen}${errors.length ? ' · ' + errors[0] : ''}`);
  await ctx.close();
}

/* ---------- J6: Tondatei statt Video ---------- */
{
  const { ctx, page, errors } = await seite();
  await waehlen(page, V('ton')); await gelesen(page);
  const a = await lage(page);
  await waehlen(page, V('kurz')); await until(page, () => !window.SP.importing() && window.SP.P.takes.length > 0, 120000); await kurz(500);
  const b = await lage(page); E.J6 = { a, b };
  check(/Tondatei, kein Video/.test(a.hinweis) && a.musik && b.takes === 1 && !b.musik && !b.assets.includes('audio') && !errors.length, 'J6 Tondatei statt Video: Der Bildschirm sagt, was es ist; das nächste Video beginnt ohne sie als Musik', `„${a.hinweis}“; danach Musik ${b.musik ? 'dabei' : 'keine'}`);
  await ctx.close();
}

{ // J6: ein Bild statt eines Videos. Und: Was ohne Video liegen blieb, liegt nach einem Neustart nicht unter dem nächsten
  const { ctx, page, errors } = await seite(), BILD = path.join(DIR, 'j6.png'); ff('-f', 'lavfi', '-i', 'testsrc2=s=720x900', '-frames:v', '1', BILD);
  await waehlen(page, BILD); await gelesen(page); const a = await page.evaluate(() => ({ h: (document.querySelector('#einfach .ef-h1') || {}).textContent || '', los: !!document.getElementById('ef-los') }));
  await waehlen(page, V('kurz')); await until(page, () => !window.SP.importing() && window.SP.P.takes.length > 0, 120000); await kurz(500); const b = await lage(page);
  check(a.h === 'Das ist ein Bild' && !a.los && b.takes === 1 && !b.assets.includes('image') && !errors.length, 'J6 Bild statt Video: Der Bildschirm sagt, was es ist; das nächste Video beginnt ohne dieses Bild', `„${a.h}“; danach ${b.assets.join(', ')}`);
  await page.evaluate(() => window.SP.einfach.zurueck()); await until(page, () => window.SP.einfach.bildschirm() === 'start', 8000); await waehlen(page, V('ton')); await gelesen(page); await kurz(1500);
  await page.evaluate(() => window.SP.store.flush()); await page.reload(); await page.waitForFunction(() => window.SP && window.SP.ready === true && window.SP.einfach, null, { timeout: 120000 }); await kurz(500);
  const alt = await page.evaluate(() => ({ assets: Object.values(window.SP.P.assets).map(x => x.kind), s: window.SP.einfach.bildschirm() })); await waehlen(page, V('kurz')); await until(page, () => !window.SP.importing() && window.SP.P.takes.length > 0, 120000); await kurz(500); const c = await lage(page);
  check(c.takes === 1 && !c.musik && !c.assets.includes('audio'), 'J6 Tondatei gewählt, App neu gestartet, dann ein Video: Die Tondatei liegt nicht als Musik darunter', `nach dem Neustart offen: ${alt.assets.join(', ') || 'nichts'}; danach ${c.assets.join(', ')}`);
  await ctx.close();
}

/* ---------- J7: ein Video, das dieses Gerät nicht lesen kann ---------- */
{
  const { ctx, page, errors } = await seite(), t = Date.now();
  await waehlen(page, V('hevc')); await gelesen(page);
  const L = await lage(page), sek = (Date.now() - t) / 1000; E.J7 = { ...L, sek };
  const knopf = await page.evaluate(() => [...document.querySelectorAll('#einfach button')].some(b => /Anderes Video wählen/.test(b.textContent)));
  // Chrome ohne Grafikkarte liest HEVC nicht; liest es doch einmal, ist das hier nicht zu prüfen
  const gelesenDoch = L.A && L.A.w === 720;
  check(gelesenDoch || (/ließ sich nicht öffnen/.test(L.hinweis) && L.meldungen.some(m => /kann dieses Gerät nicht/.test(m)) && knopf && sek < 60 && !errors.length), 'J7 ein Video, das dieses Gerät nicht lesen kann: klare Meldung, „Anderes Video wählen“, kein Hänger',
    gelesenDoch ? 'dieses Chrome liest HEVC' : `„${L.meldungen.find(m => /kann dieses Gerät/.test(m)) || ''}“ nach ${sek.toFixed(0)} s`);
  await ctx.close();
}

/* ---------- J8: Gesang über den einfachen Weg ---------- */
{
  const { r, errors } = await durch('gesang'); E.J8 = r;
  check(r && r.screen === 'fertig' && r.video && /Als Gesang erkannt: gestimmt und abgemischt/.test(r.text) && Math.abs(r.video.dur - 10.7) < 0.6 && !r.pruefung.length && !errors.length, 'J8 Gesang über den einfachen Weg: als Gesang erkannt, gestimmt und fertig ohne Fehler',
    r ? `„${(r.text.match(/Als Gesang[^\n]*/) || [''])[0]}“, ${r.video ? r.video.dur + ' s' : 'kein Video'}` : 'nicht fertig');
}

fs.writeFileSync(path.join(OUT, 'eingaben.json'), JSON.stringify({ rows, E }, null, 1));
await browser.close(); server.close();
console.log(`  (${((Date.now() - t00) / 1000).toFixed(0)} s; Werte in tools/smoke/out/eingaben.json)`);
console.log(fails.length ? `\nEingaben: ${fails.length} Prüfung(en) nicht bestanden.` : '\nEingaben: alle Prüfungen bestanden.');
process.exit(fails.length ? 1 : 0);
