// Ändern nach dem fertigen Clip und die Rückfragen der Regie (docs/ABNAHME.md, AE1 bis AE14, RF1 bis RF7, GS17, GS22, GS27).
// Ein Sprechvideo geht mit fester Mitschrift den einfachen Weg. Das Video entsteht im Lauf (tools/smoke/out/aendern.mp4): Eine
// künstliche Stimme (espeak-ng) spricht elf Sätze mit echten Pausen dazwischen, das Bild ist ein Testbild mit Formen und Farben
// (ffmpeg), damit Ausschnitt und Format zu sehen sind. Die Mitschrift kennt jeden Satz und seine Zeit. In ihr stehen fünf
// Ansagen an die Regie: eine, die die App versteht („das eben raus“), eine unverständliche („mach das irgendwie lila“), eine, die
// sie noch nicht kann („Zeitlupe“), und zwei Sätze, die eine Ansage sein könnten („Das war nichts.“, „Das kommt wieder raus.“).
// Geprüft wird: die Rückfragen unter dem fertigen Clip, jede einzeln mit der Stelle zum Anhören; „Ändern“ mit dem Bild, das jede
// Änderung sofort zeigt; der Schnitt als Text (anhören, raus, zurück); und dass alles Gewählte auch dann gilt, wenn die Automatik
// neu rechnet (anderer Stil).
// Aufruf: node tools/smoke/aendern.mjs   (vorher: python3 tools/prepare_assets.py). Ergebnis: tools/smoke/out/aendern.json
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { inRuhe } from './tippen.mjs';
import { scanIn, fachIn, glasIn, glasFehler } from './bedien-mass.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DIRS = [path.join(ROOT, 'android/app/src/main/assets'), path.join(ROOT, 'android/model/src/main/assets')];
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain', wasm: 'application/wasm', woff2: 'font/woff2', onnx: 'application/octet-stream', mp4: 'video/mp4', svg: 'image/svg+xml' };
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const OUT = path.join(ROOT, 'tools/smoke/out'), VIDEO = path.join(OUT, 'aendern.mp4'), WOERTER = path.join(OUT, 'aendern-woerter.json');
const CSP = (fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/de/schnittplatz/app/AssetServer.java'), 'utf8').match(/String CSP = "([^"]+)"/) || [])[1];
fs.mkdirSync(OUT, { recursive: true });
// Das Video: Jeder Satz wird einzeln gesprochen (espeak-ng, 22 050 Hz), vorn und hinten bis an die Stimme beschnitten und mit
// 0,7 s Pause an den nächsten gehängt. So kennt die Mitschrift Anfang und Ende jedes Satzes genau; die Wörter teilen sich die
// Zeit ihres Satzes nach ihrer Länge. Als Bild dazu ein Testbild, 720 × 1280, 30 Bilder je Sekunde.
const SAETZE = ['Das ist mein erster Satz hier.', 'Regie: mach das irgendwie lila.', 'Mein Kater schläft den ganzen Tag lang.', 'Das war nichts.', 'Heute zeige ich dir meinen Garten im Sommer.', 'Das kommt wieder raus.',
  'Regie: Zeitlupe.', 'Dort wachsen Tomaten und sehr viele Bohnen.', 'Dieser Satz hier ist mir leider misslungen.', 'Regie: das eben raus.', 'Zum Schluss gieße ich noch alle Blumen.'];
if (!fs.existsSync(VIDEO) || !fs.existsSync(WOERTER)) {
  const RATE = 22050, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aendern-')), teile = [], worte = []; let t = 0.5;
  for (const [i, text] of SAETZE.entries()) {
    const f = path.join(tmp, `satz${i}.wav`); execFileSync('espeak-ng', ['-v', 'de', '-s', '150', '-w', f, text.replace(/^Regie:/, 'Regie,')]);
    const b = fs.readFileSync(f), d = b.indexOf('data', 12); if (d < 0 || b.readUInt32LE(24) !== RATE || b.readUInt16LE(22) !== 1 || b.readUInt16LE(34) !== 16) throw new Error('espeak-ng liefert ein unerwartetes Format');
    const roh = new Int16Array(b.buffer.slice(b.byteOffset + d + 8, b.byteOffset + d + 8 + (Math.min(b.readUInt32LE(d + 4), b.length - d - 8) & ~1)));
    let a = 0, e = roh.length; while (a < e && Math.abs(roh[a]) < 260) a++; while (e > a && Math.abs(roh[e - 1]) < 260) e--; if (e - a < RATE * 0.2) throw new Error(`espeak-ng hat für „${text}“ nichts gesprochen`);
    const pcm = roh.subarray(a, e), dauer = pcm.length / RATE, W = text.split(' '), gewicht = W.map(w => w.length + 2), summe = gewicht.reduce((x, y) => x + y, 0); let u = t;
    W.forEach((w, n) => { const l = dauer * gewicht[n] / summe; worte.push({ s: +(u + 0.01).toFixed(3), e: +(u + l - 0.01).toFixed(3), t: w }); u += l; });
    teile.push({ ab: Math.round(t * RATE), pcm }); t = +(t + dauer + 0.7).toFixed(3);
  }
  const laenge = Math.round((t + 0.3) * RATE), ton = new Int16Array(laenge); for (const x of teile) ton.set(x.pcm, x.ab);
  const kopf = Buffer.alloc(44); kopf.write('RIFF', 0); kopf.writeUInt32LE(36 + laenge * 2, 4); kopf.write('WAVEfmt ', 8); kopf.writeUInt32LE(16, 16); kopf.writeUInt16LE(1, 20); kopf.writeUInt16LE(1, 22); kopf.writeUInt32LE(RATE, 24); kopf.writeUInt32LE(RATE * 2, 28); kopf.writeUInt16LE(2, 32); kopf.writeUInt16LE(16, 34); kopf.write('data', 36); kopf.writeUInt32LE(laenge * 2, 40);
  const wav = path.join(tmp, 'ton.wav'); fs.writeFileSync(wav, Buffer.concat([kopf, Buffer.from(ton.buffer)]));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=720x1280:r=30', '-i', wav, '-map', '0:v', '-map', '1:a', '-shortest', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '48000', '-b:a', '160k', '-movflags', '+faststart', VIDEO]);
  fs.writeFileSync(WOERTER, JSON.stringify(worte)); fs.rmSync(tmp, { recursive: true, force: true });
}
const WORTE = JSON.parse(fs.readFileSync(WOERTER, 'utf8'));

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
const fails = [], rows = [], W = {}, t00 = Date.now();
const check = (ok, what, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${what}${info ? ': ' + info : ''}`); rows.push({ ok: !!ok, what, info }); if (!ok) fails.push(what); };
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
console.log(`Chrome ${browser.version()}`);
const kurz = ms => new Promise(r => setTimeout(r, ms));
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });
const page = inRuhe(await ctx.newPage()), errors = [];
page.on('pageerror', e => errors.push(String(e && e.message || e)));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|csp-probe\.invalid/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
await page.addInitScript(() => {
  const T = (window.__t = { saves: {}, meldungen: [] });
  window.SPAppNative = { info: () => JSON.stringify({ version: 'test', build: 0, model: 'claude-sonnet-5-5', webview: 'chrome' }), hasKey: () => false, immersive() {}, openSettings() {}, keepScreenOn() {}, work() {},
    saveBegin: (name, mime) => { const id = 's' + Object.keys(T.saves).length; T.saves[id] = { name, mime, bytes: 0, done: null }; return id; }, saveChunk: (id, b64) => { T.saves[id].bytes += atob(b64).length; return true; },
    saveEnd: (id, ok) => { T.saves[id].done = ok; return ok ? 'Filme/Schnittplatz' : ''; }, shareLast: () => false, shareVideo: () => true, claude: () => {}, claudeCancel: () => {}, askKey: () => {} };
});
await page.goto(`${base}/assets/www/index.html`);
await page.waitForFunction(() => window.SP && window.SP.ready === true && window.SP.einfach, null, { timeout: 120000 });
await page.evaluate(() => { const SP = window.SP, o = SP.toast; SP.toast = (m, ...a) => { window.__t.meldungen.push(String(m)); return o(m, ...a); }; });
const wo = () => page.evaluate(() => window.SP.einfach.bildschirm());
const warte = async (b, ms) => { const t = Date.now(); while (await wo() !== b) { if (Date.now() - t > ms) throw new Error(`Bildschirm „${b}“ kam nicht, da ist „${await wo()}“`); await kurz(200); } await kurz(450); };
const bis = async (fn, ms, arg) => { const t = Date.now(); for (;;) { if (await page.evaluate(fn, arg)) return true; if (Date.now() - t > ms) return false; await kurz(120); } };
const tap = sel => page.locator(sel).first().tap();
const wahl = (reihe, text) => page.locator(`#einfach [aria-label="${reihe}"] button`, { hasText: text }).first().tap();
const bereich = async k => { await tap('#ef-r-' + k); await kurz(450); };
// Bedienung eines Bildschirms: höchstens ein gelber Knopf und acht Bedienelemente, keine Fachwörter, Tippflächen, das Glas (E2, E3, E6, Z1, Z2, Z6)
const bedienung = async (name, was) => {
  await kurz(300); const s = await scanIn(page, '#einfach', 48), f = fachIn(s.text), g = glasFehler(await glasIn(page));
  await page.screenshot({ path: path.join(OUT, `aendern-${name}.png`) });
  check(s.gelb.length <= 1 && s.n <= 8 && !f.length && !s.klein.length && !g.length, `${was}: höchstens ein gelber Knopf und acht Bedienelemente, keine Fachwörter, Tippflächen mindestens 48 × 48, Schrift auf dem Glas gut lesbar, eine Kartenart`,
    `${s.gelb.length} gelb, ${s.n} Bedienelemente${f.length ? '; Fachwörter: ' + f.join(', ') : ''}${s.klein.length ? '; zu klein: ' + s.klein.slice(0, 4).join('; ') : ''}${g.length ? '; ' + g.join('; ') : ''}`);
  // GS6, GS7: kurze Beschriftungen (ein Knopf höchstens 18 Zeichen) und Abstände aus einem Raster (8, 16, 24; ein Hinweis steht 2 unter
  // seiner Überschrift, die Zeilen einer Liste stoßen aneinander). Dazu: Der Inhalt des Blatts steht genau in seinem Glas (nichts verschoben)
  const m = await page.evaluate(() => {
    const root = document.querySelector('#einfach'), sicht = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('[hidden]'); };
    const lang = [...root.querySelectorAll('.ef-btn, .ef-seg button, .ef-klein, .ef-chips button')].filter(sicht).map(b => b.textContent.trim()).filter(t => t.length > 18);
    const abst = [], lauf = (e, tiefe) => { const K = [...e.children].filter(sicht); for (let i = 0; i < K.length; i++) { if (i) abst.push(Math.round((K[i].getBoundingClientRect().top - K[i - 1].getBoundingClientRect().bottom) * 2) / 2); if (tiefe < 1 && K[i].matches('section, ul')) lauf(K[i], tiefe + 1); } };
    const feld = document.getElementById('ef-feld'); if (feld) lauf(feld, 0);
    const verschoben = [...root.querySelectorAll('.ef-blatt, .ef-s, .ef-buehne, .ef-bildfl, .ef-vorn')].filter(e => e.scrollTop || e.scrollLeft).map(e => `${e.className.slice(0, 20)} ${e.scrollLeft}/${e.scrollTop}`);
    return { lang, abst, verschoben };
  });
  const fremd = m.abst.filter(a => ![0, 2, 8, 16, 24].includes(a));
  check(!m.lang.length && !fremd.length && !m.verschoben.length, `${was}: Beschriftungen kurz (GS6), Abstände aus einem Raster (GS7), der Inhalt steht in seinem Glas`,
    `${m.lang.length ? 'zu lang: ' + m.lang.join(', ') + '; ' : ''}Abstände ${[...new Set(m.abst)].sort((a, b) => a - b).join(', ') || 'keine'}${fremd.length ? ' (nicht im Raster: ' + fremd.join(', ') + ')' : ''}${m.verschoben.length ? '; verschoben: ' + m.verschoben.join(', ') : ''}`);
};
// Wie lange es von einem Tipp dauert, bis sich die Vorschau ändert (GS27: höchstens 400 ms)
const bildNach = async tippen => {
  await page.evaluate(() => { const c = document.getElementById('ef-vs'), x = document.createElement('canvas'); x.width = 54; x.height = 96; const g = x.getContext('2d', { willReadFrequently: true });
    const bild = () => { g.drawImage(c, 0, 0, 54, 96); const d = g.getImageData(0, 0, 54, 96).data; let h = c.width * 31 + c.height; for (let i = 0; i < d.length; i += 4) h = (h * 33 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) >>> 0; return h; };
    const h0 = bild(); window.__b = { ms: null }; let t0 = 0; const los = () => { t0 = performance.now(); const f = () => { const t = performance.now(); if (bild() !== h0) { window.__b.ms = Math.round(t - t0); window.__b.mit = Math.round(performance.now() - t0); return; } if (t - t0 < 5000) requestAnimationFrame(f); }; requestAnimationFrame(f); };      // ms: ohne das Zurücklesen des Tests, mit: samt ihm
    document.addEventListener('touchend', los, { once: true, capture: true }); });
  await tippen(); await bis(() => window.__b.ms !== null, 6000); return page.evaluate(() => window.__b.ms);
};

// ---------- Ein Video mit fester Mitschrift ----------
try {
  { const ch = page.waitForEvent('filechooser'); await tap('#ef-waehlen'); await (await ch).setFiles(VIDEO); }
  await warte('stil', 60000); await bis(() => !window.SP.importing() && window.SP.P.takes.length === 1, 60000);
  await page.evaluate(Wo => { const SP = window.SP, id = SP.P.takes[0].asset; if (SP.asr) { if (SP.asr.run && SP.asr.run.ctl) SP.asr.run.ctl.abort(); SP.asr.start = async () => false; } SP.setWords(id, Wo, 'json'); }, WORTE);
  await kurz(600); await tap('#ef-los'); await warte('fertig', 1500000);

  // ---------- RF1: Unter dem fertigen Clip steht groß, dass die Regie Fragen hat ----------
  const F0 = await page.evaluate(() => { const b = document.getElementById('ef-fragen'), SP = window.SP; return { liste: window.SP_REGIE.liste(SP.P).map(e => e.status), fragen: SP.einfach.fragen(), text: b ? b.innerText.replace(/\s+/g, ' ').trim() : '', farbe: b ? getComputedStyle(b).backgroundColor : '', sichern: getComputedStyle(document.getElementById('ef-sichern')).backgroundColor, erstes: b ? [...document.querySelectorAll('#einfach .ef-rolle button')].indexOf(b) : -1, ansagen: !!document.getElementById('ef-ansagen'), wortImVideo: SP.tlWords().filter(x => !x.hide).map(x => x.w.t).join(' ') }; });
  W.fragen = F0;
  check(F0.fragen.map(f => f.status).join() === 'unklar,vielleicht,vielleicht,nochnicht' && F0.text === 'Die Regie hat vier Fragen Kurz anhören und entscheiden.' && F0.farbe === 'rgb(242, 189, 59)' && F0.sichern !== 'rgb(242, 189, 59)' && F0.erstes === 0 && !F0.ansagen,
    'RF1 Hat die App Ansagen nicht sicher verstanden, steht unter dem fertigen Clip als Erstes „Die Regie hat vier Fragen“: Die Karte ist der gelbe Knopf, „Clip sichern“ ist solange grau', `„${F0.text}“; offen: ${F0.fragen.map(f => f.status).join(', ')}; alle Ansagen: ${F0.liste.join(', ')}`);
  await bedienung('fertig', 'RF7 Fertig mit Rückfragen');
  check(/Das war nichts\./.test(F0.wortImVideo) && /Das kommt wieder raus\./.test(F0.wortImVideo) && !/lila|Zeitlupe|misslungen/.test(F0.wortImVideo), 'RF1 Bis zur Antwort gilt das Sichere: Sätze, die eine Ansage sein könnten, sind noch im Video; die unverständliche Ansage und die verstandene sind heraus', `„${F0.wortImVideo}“`);

  // ---------- RF2 bis RF4: jede Frage einzeln, mit der Stelle zum Anhören ----------
  const frage = () => page.evaluate(() => { const q = s => { const e = document.querySelector(s); return e ? e.textContent.trim() : ''; }, v = document.getElementById('ef-quelle'); return { h: q('#einfach .ef-h1'), zitat: q('#einfach .ef-zitat'), nr: q('#einfach .ef-schild'), ja: q('#ef-frage-ja'), nein: q('#ef-frage-nein'), selbst: q('#ef-frage-selbst'), text: [...document.querySelectorAll('#einfach .ef-rolle .ef-lead')].map(p => p.textContent).join(' '), spielt: !!v && !v.paused, t: v ? v.currentTime : -1, imBild: !!v && !!v.closest('#ef-frage-bild') }; });
  // Der Spieler meldet Anfang und Ende der Stelle
  await page.evaluate(() => { window.__s = []; const o = new MutationObserver(() => haken()), haken = () => { const v = document.getElementById('ef-quelle'); if (!v || v.__h) return; v.__h = 1; v.addEventListener('playing', () => window.__s.push(['an', +v.currentTime.toFixed(2)])); v.addEventListener('pause', () => window.__s.push(['aus', +v.currentTime.toFixed(2)])); }; o.observe(document.getElementById('einfach'), { childList: true, subtree: true }); haken(); });
  await tap('#ef-fragen'); await warte('fragen', 5000);
  const f1von = F0.fragen[0];
  await bis(() => window.__s.some(x => x[0] === 'aus'), 9000);
  const Q1 = await frage(), S1 = await page.evaluate(() => window.__s.slice());
  const an1 = (S1.find(x => x[0] === 'an') || [])[1], aus1 = (S1.find(x => x[0] === 'aus') || [])[1];
  check(Q1.h === 'Nicht verstanden' && Q1.zitat === 'Regie: mach das irgendwie lila.' && /Frage 1 von 4/.test(Q1.nr) && Q1.nein === 'Zurück ins Video' && Q1.ja === 'Raus lassen' && Q1.selbst === 'Selbst schneiden' && /herausgeschnitten/.test(Q1.text) && Q1.imBild,
    'RF2/RF4 Die erste Frage steht allein da: was gehört wurde (wörtlich), was die App damit gemacht hat, zwei Antworten und „Selbst schneiden“', `${Q1.nr}: „${Q1.h}“ „${Q1.zitat}“ · ${Q1.text} · [${Q1.nein}] [${Q1.ja}] [${Q1.selbst}]`);
  check(an1 !== undefined && an1 >= f1von.von - 0.75 && an1 <= f1von.von - 0.2 && aus1 >= f1von.bis + 0.35 && aus1 <= f1von.bis + 0.95,
    'RF2 Die Stelle spielt einmal von selbst vor, mit einem Stück davor und danach (0,6 und 0,5 s), und hält dann an', `Ansage von ${f1von.von} bis ${f1von.bis} s in der Aufnahme; gespielt von ${an1} bis ${aus1} s`);
  await bedienung('frage', 'RF7 Die Frage');
  // noch einmal hören: der Knopf im Bild
  await page.evaluate(() => { window.__s.length = 0; }); await tap('#ef-frage-play'); await bis(() => window.__s.some(x => x[0] === 'an'), 4000);
  const nochmal = await page.evaluate(() => window.__s.slice());
  // Läuft die Stelle, geht der Knopf aus dem Bild (er läge sonst über dem Gesicht); hält sie an, ist er wieder da
  const leise = await bis(() => { const b = document.getElementById('ef-frage-play'), v = document.getElementById('ef-quelle'); return !!b && !!v && !v.paused && b.classList.contains('leise'); }, 2500);
  await bis(() => window.__s.some(x => x[0] === 'aus'), 9000); await kurz(200);
  const wiederDa = await page.evaluate(() => !document.getElementById('ef-frage-play').classList.contains('leise'));
  check(nochmal.some(x => x[0] === 'an' && x[1] <= f1von.von) && leise && wiederDa, 'RF2 Der Knopf im Bild spielt die Stelle noch einmal; solange sie läuft, liegt er nicht über dem Bild', `${JSON.stringify(nochmal)}; beim Laufen ${leise ? 'ausgeblendet' : 'zu sehen'}, danach ${wiederDa ? 'wieder da' : 'weg'}`);
  await tap('#ef-frage-ja'); await kurz(900);                        // „Raus lassen“: ändert nichts am Video
  const Q2 = await frage();
  check(Q2.h === 'War das eine Ansage?' && Q2.zitat === 'Das war nichts.' && /Frage 2 von 4/.test(Q2.nr) && Q2.nein === 'Drin lassen' && Q2.ja === 'Rausschneiden' && /noch im Video/.test(Q2.text),
    'RF3 Ein Satz, der eine Ansage sein könnte: „War das eine Ansage?“ mit „Drin lassen“ und „Rausschneiden“', `${Q2.nr}: „${Q2.h}“ „${Q2.zitat}“ · [${Q2.nein}] [${Q2.ja}]`);
  // RF5, RF6: Mittendrin zurück. Die eine Antwort gilt schon, neu gerechnet wird dafür nichts, und die Frage kommt nicht wieder
  await tap('#einfach .ef-oben .ef-ib'); await kurz(900);
  const Z1 = await page.evaluate(() => { const SP = window.SP, b = document.getElementById('ef-fragen'); return { wo: SP.einfach.bildschirm(), gefragt: !!document.querySelector('.ask'), karte: b ? b.innerText.replace(/\s+/g, ' ').trim() : '', frisch: SP.exportState.stand === JSON.stringify(SP.P), fragen: SP.einfach.fragen().map(f => f.status).join() }; });
  check(Z1.wo === 'fertig' && !Z1.gefragt && /^Die Regie hat drei Fragen/.test(Z1.karte) && Z1.frisch && Z1.fragen === 'vielleicht,vielleicht,nochnicht',
    'RF5/RF6 Eine Antwort, die am Video nichts ändert („Raus lassen“), gilt sofort: Zurück geht ohne Rückfrage, nichts wird neu gerechnet, und die Frage kommt nicht wieder', `Bildschirm ${Z1.wo}; „${Z1.karte}“; offen: ${Z1.fragen}; das fertige Video ${Z1.frisch ? 'gilt weiter' : 'gilt nicht mehr'}`);
  await tap('#ef-fragen'); await warte('fragen', 5000);
  const Q2b = await frage();
  check(Q2b.zitat === 'Das war nichts.' && /Frage 1 von 3/.test(Q2b.nr), 'RF6 Beim nächsten Mal beginnt die Regie bei der ersten offenen Frage', `${Q2b.nr}: „${Q2b.zitat}“`);
  await tap('#ef-frage-ja'); await kurz(900);                        // „Das war nichts.“: Rausschneiden
  const Q3 = await frage();
  check(Q3.h === 'War das eine Ansage?' && Q3.zitat === 'Das kommt wieder raus.' && /Frage 2 von 3/.test(Q3.nr), 'RF3 Die zweite mögliche Ansage kommt als eigene Frage', `${Q3.nr}: „${Q3.zitat}“`);
  await tap('#ef-frage-nein'); await kurz(900);                      // „Das kommt wieder raus.“: Drin lassen
  const Q4 = await frage();
  check(Q4.h === 'Das geht noch nicht' && Q4.zitat === 'Regie: Zeitlupe.' && /Frage 3 von 3/.test(Q4.nr) && Q4.ja === 'Verstanden' && !Q4.nein && /Zeitlupe/.test(Q4.text),
    'RF2 Was die App verstanden hat, aber noch nicht kann, sagt sie auch: eine Antwort, „Verstanden“', `${Q4.nr}: „${Q4.h}“ „${Q4.zitat}“ · ${Q4.text}`);
  await tap('#ef-frage-ja'); await kurz(700);
  // ---------- RF5, RF6: Danach rechnet die App neu; Beantwortetes fragt sie nicht noch einmal ----------
  const rechnet = await wo(); await warte('fertig', 1500000);
  const F1 = await page.evaluate(() => { const SP = window.SP, h = JSON.parse(localStorage.getItem('sp-einfach-hand') || '{}')[SP.P.id] || {}; return { liste: window.SP_REGIE.liste(SP.P).map(e => e.status), fragen: SP.einfach.fragen().length, karte: !!document.getElementById('ef-fragen'), ansagen: (document.getElementById('ef-ansagen') || {}).innerText || '', sichern: getComputedStyle(document.getElementById('ef-sichern')).backgroundColor, text: SP.tlWords().filter(x => !x.hide).map(x => x.w.t).join(' '), gemerkt: (h.gesehen || []).length, frisch: SP.exportState.stand === JSON.stringify(SP.P) }; });
  W.nachFragen = F1;
  check(rechnet === 'arbeit' && F1.frisch && !/Das war nichts|Kater/.test(F1.text) && /erster Satz/.test(F1.text) && /Garten/.test(F1.text) && /Das kommt wieder raus\./.test(F1.text),
    'RF3/RF5 Nach der letzten Antwort rechnet die App das Video neu: „Das war nichts.“ ist jetzt eine Ansage, sie ist heraus und der Satz davor auch; „Das kommt wieder raus.“ bleibt im Video', `„${F1.text}“`);
  check(F1.fragen === 0 && !F1.karte && /Deine \w+ Ansagen/.test(F1.ansagen) && F1.gemerkt === 3 && F1.sichern === 'rgb(242, 189, 59)',
    'RF6 Beantwortetes fragt die App nicht noch einmal, auch nach dem neuen Rechnen; unter dem Clip steht wieder „Deine Ansagen“, und „Video sichern“ ist wieder der gelbe Knopf; gemerkt ist es für dieses Video', `${F1.liste.join(', ')}; „${F1.ansagen.replace(/\s+/g, ' ').trim()}“; ${F1.gemerkt} gesehen gemerkt`);

  // ---------- AE1, AE2: Ändern ----------
  await tap('#ef-aendern'); await warte('aendern', 5000); await bis(() => document.getElementById('ef-vs').classList.contains('da'), 30000);
  const lage = () => page.evaluate(() => { const SP = window.SP, c = document.getElementById('ef-vs'), r = c.getBoundingClientRect(), b = document.querySelector('#einfach .ef-blatt').getBoundingClientRect(), f = document.getElementById('ef-feld');
    return { reiter: [...document.querySelectorAll('#einfach .ef-reiter button')].map(x => x.textContent.trim() + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')), bild: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], cw: c.width, ch: c.height, blatt: Math.round(b.top), dinge: [...f.children].filter(e => e.getBoundingClientRect().height > 0 && !e.classList.contains('ef-hinweis')).length,
      y: SP.P.captions.y, groesse: SP.P.captions.size, an: SP.P.captions.on, zoom: SP.P.takes.map(k => k.frame.zoom), fy: SP.P.takes.map(k => k.frame.y), titel: { ...SP.P.title }, nr: SP.P.audio.nr, format: SP.P.format, mass: SP.canvasSize(), dauer: +SP.tl.dur.toFixed(2), laenge: (document.querySelector('#ef-laenge') || {}).textContent || '', z: SP.einfach.zustand() }; });
  // Stille im fertigen Video: vor dem ersten Wort, nach dem letzten und zwischen zwei Wörtern, die aufeinander folgen
  const luft = () => page.evaluate(() => { const SP = window.SP, L = SP.tlWords().filter(x => !x.hide); return { anfang: +L[0].t0.toFixed(2), ende: +(SP.tl.dur - L[L.length - 1].t1).toFixed(2), letztes: L[L.length - 1].w.t, zwischen: L.slice(1).map((x, i) => ({ nach: L[i].w.t, vor: x.w.t, s: +(x.t0 - L[i].t1).toFixed(2) })) }; });
  const L0 = await lage();
  check(L0.reiter.join() === 'Schnitt*,Text,Bild,Ton,Mehr' && L0.bild[1] + L0.bild[3] <= L0.blatt && L0.bild[2] >= 96 && Math.abs(L0.bild[2] / L0.bild[3] - 9 / 16) < 0.01,
    'AE1/AE2 „Ändern“: oben das ganze Bild des Videos, nichts davon hinter dem Blatt; darunter fünf Bereiche, zuerst der Schnitt als Text', `${L0.reiter.join(' ')}; Bild ${L0.bild[2]} × ${L0.bild[3]}, endet bei ${L0.bild[1] + L0.bild[3]}, Blatt ab ${L0.blatt}; „${L0.laenge}“`);
  await bedienung('schnitt', 'AE14 Ändern, Bereich Schnitt');

  // ---------- AE3 bis AE6: der Schnitt als Text ----------
  const stuecke = () => page.evaluate(() => { const L = window.SP.einfach.stuecke(), R = [...document.querySelectorAll('#ef-schnitt > li')].map(li => ({ raus: li.classList.contains('raus'), an: li.classList.contains('an'), oben: (li.querySelector('.ef-klein-t') || {}).textContent || '', text: (li.querySelector('.ef-st-w') || {}).textContent || '', knopf: (li.querySelector('.ef-st-k') || {}).textContent || '' })); return { L, R }; });
  const T0 = await stuecke(); W.stuecke = T0.L;
  const allesDa = WORTE.every(w => T0.L.some(x => x.text.split(' ').includes(w.t))), reihe = T0.L.every((x, i) => !i || x.s >= T0.L[i - 1].s), gleich = T0.R.length === T0.L.length && T0.R.every((r, i) => r.text === T0.L[i].text && r.raus === !T0.L[i].drin);
  const gruende = T0.R.filter(r => r.raus).map(r => r.oben), zeiten = T0.R.filter(r => !r.raus).every(r => /^\d+:\d\d$/.test(r.oben));
  check(allesDa && reihe && gleich && zeiten && gruende.includes('Ansage an die Regie') && gruende.includes('Auf deine Ansage') && T0.R.filter(r => !r.raus).every(r => r.knopf === 'Raus') && T0.R.filter(r => r.raus && r.oben !== 'Ansage an die Regie').every(r => r.knopf === 'Rein'),
    'AE3 Der Schnitt als Text zeigt jedes gesprochene Wort in der Reihenfolge der Aufnahme: was drin ist als Satz mit seiner Zeit und „Raus“, was raus ist durchgestrichen mit dem Grund und „Rein“', `${T0.R.length} Zeilen: ${T0.R.map(r => (r.raus ? '−' : '+') + r.oben).join(' ')}`);
  // AE4: antippen spielt genau diesen Satz, ein zweiter Tipp hält an
  const iHoer = T0.L.findIndex(x => x.drin && /Garten/.test(x.text)), hoer = T0.L[iHoer];
  await page.evaluate(() => { window.__s.length = 0; }); await page.locator('#ef-schnitt > li').nth(iHoer).locator('.ef-st-t').tap();
  await bis(() => window.__s.some(x => x[0] === 'aus'), 9000);
  const S4 = await page.evaluate(() => ({ s: window.__s.slice(), an: [...document.querySelectorAll('#ef-schnitt > li')].findIndex(li => li.classList.contains('an')), zu: document.getElementById('ef-quelle').classList.contains('an') }));
  const an4 = (S4.s.find(x => x[0] === 'an') || [])[1], aus4 = (S4.s.find(x => x[0] === 'aus') || [])[1];
  await page.evaluate(() => { window.__s.length = 0; }); await page.locator('#ef-schnitt > li').nth(iHoer).locator('.ef-st-t').tap(); await bis(() => window.__s.some(x => x[0] === 'an'), 4000); await kurz(250);
  await page.locator('#ef-schnitt > li').nth(iHoer).locator('.ef-st-t').tap(); await kurz(400);
  const S4b = await page.evaluate(() => ({ s: window.__s.slice(), pause: document.getElementById('ef-quelle').paused, t: document.getElementById('ef-quelle').currentTime }));
  check(an4 !== undefined && an4 >= hoer.s - 0.25 && an4 <= hoer.s + 0.15 && aus4 >= hoer.e && aus4 <= hoer.e + 0.45 && S4.an === iHoer && S4.zu && S4b.pause && S4b.t < hoer.e,
    'AE4 Ein Tipp auf einen Satz spielt genau diese Stelle der Aufnahme und markiert die Zeile; ein zweiter Tipp hält an', `Satz von ${hoer.s} bis ${hoer.e} s; gespielt von ${an4} bis ${aus4} s; beim zweiten Tipp angehalten bei ${S4b.t.toFixed(2)} s`);
  // AE5: „Raus“ nimmt den Satz heraus, „Zurück“ holt ihn wieder
  const iRaus = T0.L.findIndex(x => x.drin && /Blumen/.test(x.text)), rausSatz = T0.L[iRaus];
  const U0 = await luft();
  const msRaus = await page.evaluate(async i => { const b = document.querySelectorAll('#ef-schnitt > li')[i].querySelector('.ef-st-k'), t0 = performance.now(); b.click(); for (let n = 0; n < 120; n++) { if (document.querySelectorAll('#ef-schnitt > li.raus').length && /Von dir/.test(document.getElementById('ef-schnitt').innerText)) break; await new Promise(r => requestAnimationFrame(r)); } return Math.round(performance.now() - t0); }, iRaus);
  await kurz(300); const T1 = await stuecke(), L1 = await lage(), zeile1 = T1.R.find(r => /Blumen/.test(r.text)), U1 = await luft();
  check(zeile1 && zeile1.raus && zeile1.oben === 'Von dir rausgenommen' && zeile1.knopf === 'Rein' && L0.dauer - L1.dauer >= rausSatz.e - rausSatz.s - 0.05 && L1.z.raus === 1 && L1.laenge !== L0.laenge && msRaus <= 400,
    'AE5/GS27 „Raus“ nimmt den Satz aus dem Video: Die Zeile ist sofort durchgestrichen (höchstens 400 ms), das Video ist um den Satz kürzer, oben steht die neue Länge', `${L0.dauer} → ${L1.dauer} s (der Satz dauert ${(rausSatz.e - rausSatz.s).toFixed(2)} s); „${L0.laenge}“ → „${L1.laenge}“; nach ${msRaus} ms`);
  check(U0.letztes === 'Blumen.' && U1.letztes === 'Bohnen.' && U1.ende >= 0.1 && U1.ende <= 0.45 && L0.dauer - L1.dauer >= rausSatz.e - rausSatz.s + 0.2, 'AE5 Mit dem letzten Satz geht auch die Stille um ihn: Das Video endet kurz nach dem letzten Wort, das bleibt', `letztes Wort „${U1.letztes}“, danach ${U1.ende} s (vorher nach „${U0.letztes}“ ${U0.ende} s); ${(L0.dauer - L1.dauer).toFixed(2)} s kürzer, der Satz allein dauert ${(rausSatz.e - rausSatz.s).toFixed(2)} s`);
  await page.locator('#ef-schnitt > li', { hasText: 'Blumen' }).locator('.ef-st-k').tap(); await kurz(400);
  const L2 = await lage();
  check(Math.abs(L2.dauer - L0.dauer) < 0.02 && L2.z.raus === 0, 'AE5 „Rein“ holt den Satz wieder, mit seinen Pausen: Das Video ist genau so lang wie vorher', `${L2.dauer} s (vorher ${L0.dauer} s)`);
  // Der letzte Satz bleibt: alle anderen heraus, dann den letzten versuchen
  const drin = (await stuecke()).L.filter(x => x.drin).map(x => x.text.split(' ').slice(0, 3).join(' '));
  for (const t of drin.slice(1)) { await page.locator('#ef-schnitt > li:not(.raus)', { hasText: t }).locator('.ef-st-k').tap(); await kurz(250); }
  const L3 = await lage(); await page.evaluate(() => { window.__t.meldungen.length = 0; });
  await page.locator('#ef-schnitt > li:not(.raus) .ef-st-k').first().tap(); await kurz(300);
  const L4 = await lage(), meld = await page.evaluate(() => window.__t.meldungen.slice());
  check((await stuecke()).L.filter(x => x.drin).length === 1 && L4.dauer === L3.dauer && L4.dauer > 0.5 && meld.some(m => /muss im Video bleiben/.test(m)), 'AE5 Der letzte Satz lässt sich nicht herausnehmen: Die App sagt, warum', `${drin.length} Sätze, einer bleibt (${L4.dauer} s); „${meld.join(' | ')}“`);
  for (const t of drin.slice(1)) { await page.locator('#ef-schnitt > li.raus', { hasText: t }).locator('.ef-st-k').first().tap(); await kurz(250); }
  // AE6: was die App (auf die Ansage hin) herausgeschnitten hat, zurückholen; dazu einen Satz selbst herausnehmen. Beides soll bleiben
  await page.locator('#ef-schnitt > li.raus', { hasText: 'misslungen' }).locator('.ef-st-k').tap(); await kurz(300);
  await page.locator('#ef-schnitt > li:not(.raus)', { hasText: 'Tomaten' }).locator('.ef-st-k').tap(); await kurz(300);
  const T6 = await stuecke(), L6 = await lage(), U6 = await luft(), naht = U6.zwischen.find(x => x.vor === 'Dieser') || {};
  check(naht.nach === 'raus.' && naht.s >= 0.2 && naht.s <= 0.45 && U6.zwischen.every(x => x.s <= 1.5), 'AE5 Mitten im Video schließt sich die Lücke: Zwischen dem Satz davor und dem danach bleibt eine Atempause, nicht zwei Pausen hintereinander', `„${naht.nach}“ → „${naht.vor}“: ${naht.s} s; größte Lücke im Video ${Math.max(...U6.zwischen.map(x => x.s))} s; vor dem ersten Wort ${U6.anfang} s`);
  check(T6.L.some(x => x.drin && /misslungen/.test(x.text)) && T6.L.some(x => !x.drin && x.art === 'hand' && /Tomaten/.test(x.text)) && L6.z.zurueck === 1 && L6.z.raus === 1,
    'AE6 Was die App herausgeschnitten hat, holt „Rein“ einzeln wieder; was man selbst herausnimmt, steht als „Von dir rausgenommen“ da', `zurückgeholt ${L6.z.zurueck}, selbst herausgenommen ${L6.z.raus}; ${L6.dauer} s`);

  // ---------- AE2, AE7 bis AE11, GS27: Das Bild zeigt jede Änderung sofort ----------
  await bereich('text'); await bedienung('text', 'AE14 Ändern, Bereich Text');
  const msOben = await bildNach(() => wahl('Platz der Untertitel', 'Oben')), La = await lage();
  const msGross = await bildNach(() => wahl('Größe der Untertitel', 'Groß')), Lb = await lage();
  check(La.y === 0.2 && msOben !== null && msOben <= 400 && Lb.groesse > La.groesse * 1.15 && msGross !== null && msGross <= 400 && L0.y > 0.55,
    'AE2/AE7/GS27 Untertitel: „Oben“ und „Groß“ gelten sofort, und das Bild zeigt es nach höchstens 400 ms', `Platz ${L0.y} → ${La.y} nach ${msOben} ms; Größe ${La.groesse} → ${Lb.groesse} nach ${msGross} ms`);
  // AE8: Die Überschrift, die die Automatik aus dem ersten Satz nimmt, geht mit ihm und kommt mit ihm zurück
  { const erster = await page.evaluate(() => { const t = window.SP.einfach.stuecke().find(x => x.drin).text; window.SP.live(Q => { Q.title = { ...Q.title, on: true, text: t.replace(/[.,!?]/g, '') }; }); return t; });
    const tt = () => page.evaluate(() => window.SP.P.title.on); await bereich('schnitt'); await page.locator('#ef-schnitt > li:not(.raus) .ef-st-k').first().tap(); await kurz(400); const t1 = await tt();
    await page.locator('#ef-schnitt > li.raus', { hasText: erster }).locator('.ef-st-k').tap(); await kurz(400); const t2 = await tt();
    check(t1 === false && t2 === true, 'AE8 Nimmt man den Satz heraus, aus dem die Überschrift der Automatik stammt, geht sie mit; kommt er zurück, steht sie wieder da', `„${erster}“: ${t1 ? 'steht noch' : 'weg'}, dann ${t2 ? 'wieder da' : 'weg'}`); await bereich('text'); }
  // AE8: die eigene Überschrift
  await page.locator('#ef-titel').fill('Mein Garten'); await kurz(900);
  const Lc = await lage(), vsT = await page.evaluate(() => window.SP.einfach.zustand().stack.length >= 0 && document.getElementById('ef-titel').value);
  check(Lc.titel.on && Lc.titel.text === 'Mein Garten' && Lc.titel.y === 0.4 && vsT === 'Mein Garten', 'AE8 Die Überschrift steht sofort im Projekt; stehen die Untertitel oben, rückt sie darunter', `„${Lc.titel.text}“ bei ${Lc.titel.y}`);
  // AE14: Geht die Tastatur auf, wird die Seite niedriger: Das Feld bleibt zu sehen
  await page.locator('#ef-titel').focus(); await page.setViewportSize({ width: 412, height: 560 }); await kurz(600);
  const T8 = await page.evaluate(() => { const e = document.getElementById('ef-titel').getBoundingClientRect(), r = document.querySelector('#einfach .ef-rolle').getBoundingClientRect(), b = document.querySelector('#einfach .ef-btn.primary').getBoundingClientRect(); return { feld: [Math.round(e.top), Math.round(e.bottom)], rolle: [Math.round(r.top), Math.round(r.bottom)], knopf: Math.round(b.bottom), fs: parseFloat(getComputedStyle(document.getElementById('ef-titel')).fontSize) }; });
  check(T8.feld[0] >= T8.rolle[0] && T8.feld[1] <= T8.rolle[1] && T8.knopf <= 560 && T8.fs >= 16, 'AE14/GS14 Mit offener Tastatur bleibt das Feld der Überschrift zu sehen, der Knopf darunter auch', `Feld ${T8.feld.join('–')} im Bereich ${T8.rolle.join('–')}, Knopf bis ${T8.knopf} von 560`);
  await page.setViewportSize({ width: 412, height: 915 }); await page.evaluate(() => document.activeElement && document.activeElement.blur()); await kurz(700);
  // AE9: Ausschnitt
  await bereich('bild'); await bedienung('bild', 'AE14 Ändern, Bereich Bild');
  const msNah = await bildNach(() => wahl('Wie nah?', 'Ganz nah')), Ld = await lage();
  check(Ld.zoom.every(z => z === 1.34) && Ld.fy.every(y => y <= 0.42) && msNah !== null && msNah <= 400, 'AE9/GS27 Ausschnitt „Ganz nah“: 1,34-fach, oben verankert (der Kopf bleibt im Bild), im Bild nach höchstens 400 ms', `Zoom ${Ld.zoom.join()}, Höhe ${Ld.fy.join()}, nach ${msNah} ms`);
  // M10, M12: „Deine Bilder“ unter „Ändern“. Ein Bild bekommt am fertigen Clip sein Stichwort und die Quelle, zieht dorthin um, und die Vorschau zeigt es
  await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 900; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#c21fb4'; g.fillRect(0, 0, 900, 600); await window.SP.importFiles([new File([await new Promise(r => c.toBlob(r, 'image/png'))], 'lila.png', { type: 'image/png' })]); });
  await bereich('ton'); await bereich('bild'); await tap('#ef-bilder-auf'); await warte('bilder', 5000); await tap('#ef-b-wort-1'); await page.keyboard.type('Gibtesnicht'); await tap('#ef-b-quelle-1'); await page.keyboard.type('Reuters'); await kurz(200);
  const Bi1 = await page.evaluate(() => [window.SP.P.images.length, (document.querySelector('.ef-b-karte [role=status]') || {}).textContent].join(' '));
  await page.locator('#ef-b-wort-1').fill('Garten'); await page.keyboard.press('Enter'); await kurz(250); const Bi2 = await page.evaluate(() => { const SP = window.SP, o = SP.P.images[0], r = o && SP.itemTime(o), w = SP.tlWords().find(x => /^Garten/.test(x.w.t) && !x.hide); return { n: SP.P.images.length, neben: r && w ? +(r.t0 - w.t0).toFixed(2) : null, text: document.querySelector('.ef-b-karte [role=status]').textContent, quelle: (SP.P.assets[o && o.asset] || {}).quelle }; });
  await tap('#ef-bilder-ok'); await warte('aendern', 5000); const lila = await bis(() => { const c = document.getElementById('ef-vs'), x = document.createElement('canvas'); x.width = 54; x.height = 96; const g = x.getContext('2d'); g.drawImage(c, 0, 0, 54, 96); const d = g.getImageData(27, 44, 1, 1).data; return d[0] > 120 && d[2] > 110 && d[1] < 90; }, 6000); await page.screenshot({ path: path.join(OUT, 'aendern-quelle.png') });
  check(/^0 Dieses Wort kommt im Clip nicht vor/.test(Bi1) && Bi2.n === 1 && Bi2.neben !== null && Math.abs(Bi2.neben + 0.12) < 0.06 && /kommt jetzt bei diesem Wort/.test(Bi2.text) && Bi2.quelle === 'Reuters' && lila, 'M10/M12 „Deine Bilder“ unter „Ändern“: Ein Wort, das nicht vorkommt, ändert nichts, und die App sagt es; mit „Garten“ zieht das Bild zu diesem Wort, und die Vorschau zeigt es mit seiner Quelle', `„${Bi1}“; ${JSON.stringify(Bi2)}; in der Vorschau ${lila ? 'zu sehen' : 'nicht zu sehen'}`);
  await tap('#ef-bilder-auf'); await warte('bilder', 5000); await page.locator('.ef-b-karte .ef-ib').first().tap(); await warte('aendern', 5000); const Bi3 = await page.evaluate(() => [window.SP.P.images.length, Object.values(window.SP.P.assets).filter(a => a.kind === 'image').length, !!document.getElementById('ef-bilder-auf')].join(' '));
  check(Bi3 === '0 0 false', 'M9 Das letzte Bild herausgenommen: zurück in „Ändern“, und die Zeile „Deine Bilder“ ist weg', Bi3);
  // AE11: Rauschen
  await bereich('ton'); await bedienung('ton', 'AE14 Ändern, Bereich Ton');
  await wahl('Rauschen entfernen', 'Stark'); await kurz(200); const Le = await lage();
  check(Le.nr === 0.85, 'AE11 „Rauschen entfernen: Stark“ gilt sofort im Projekt', `Stärke ${Le.nr}`);
  // AE10: Format
  await bereich('mehr'); await bedienung('mehr', 'AE14 Ändern, Bereich Mehr');
  const formen = {}; for (const [name, soll] of [['Beitrag', '1080x1350'], ['Quadrat', '1080x1080'], ['Quer', '1920x1080'], ['Hochkant', '1080x1920']]) { await wahl('Format', name); await kurz(450); const l = await lage(); formen[name] = { mass: l.mass.w + 'x' + l.mass.h, soll, bild: l.bild, cv: l.cw + 'x' + l.ch, passt: l.bild[1] + l.bild[3] <= l.blatt + 1, form: Math.abs(l.bild[2] / l.bild[3] - l.mass.w / l.mass.h) < 0.02 }; }
  check(Object.values(formen).every(f => f.mass === f.soll && f.passt && f.form), 'AE10 Format: Hochkant, Beitrag, Quadrat und Quer geben dem Video und dem Bild oben ihre Form; das Bild bleibt ganz über dem Blatt', Object.entries(formen).map(([k, f]) => `${k} ${f.mass}, Bild ${f.bild[2]} × ${f.bild[3]}`).join('; '));
  // AE14: Handy quer. Das Bild steht links, die Werkzeuge rechts daneben, und beides ist zu bedienen
  await page.setViewportSize({ width: 915, height: 412 }); await kurz(700); await bereich('text'); await kurz(300);
  const Q14 = await page.evaluate(() => { const r = s => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); }; return { bild: r('#ef-vsb'), blatt: r('#einfach .ef-blatt'), rolle: r('#einfach .ef-rolle'), knopf: r('#ef-uebernehmen') }; });
  check(Q14.bild[2] <= Q14.blatt[0] && Q14.bild[3] <= 412 && Q14.bild[3] - Q14.bild[1] >= 220 && Q14.rolle[3] - Q14.rolle[1] >= 120 && Q14.knopf[3] <= 412, 'AE14 Handy quer: links das ganze Bild, rechts daneben die Werkzeuge, „Übernehmen“ ganz zu sehen', `Bild ${Q14.bild.join('/')}, Blatt ${Q14.blatt.join('/')}, Knopf bis ${Q14.knopf[3]} von 412`);
  await page.setViewportSize({ width: 412, height: 915 }); await kurz(700);
  // GS17, GS22: Jeder Knopf zeigt, dass er gedrückt ist; die Liste gibt am Ende nach
  await bereich('schnitt');
  const cdp = await ctx.newCDPSession(page), mitte = async sel => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
  { const p = await mitte('#ef-r-ton'); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await kurz(150);
    const druck = await page.evaluate(() => { const c = getComputedStyle(document.getElementById('ef-r-ton')); return { filter: c.filter, transform: c.transform }; });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); await kurz(150);
    check(/brightness/.test(druck.filter), 'GS17 Ein gedrückter Knopf zeigt es sofort: Er wird heller (und ein wenig kleiner)', `${druck.filter}; ${druck.transform}`); }
  { const r = await page.evaluate(() => { const e = document.querySelector('#einfach .ef-rolle'), b = e.getBoundingClientRect(); e.scrollTop = 0; return { x: b.left + b.width / 2, y: b.top + 40, rollt: e.scrollHeight - e.clientHeight }; });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x, y: r.y }] });
    for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: r.x, y: r.y + i * 12 }] }); await kurz(16); }
    const zug = await page.evaluate(() => getComputedStyle(document.querySelector('#einfach .ef-rolle')).translate);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await kurz(700);
    const danach = await page.evaluate(() => getComputedStyle(document.querySelector('#einfach .ef-rolle')).translate), px = parseFloat((zug.split(' ')[1] || '0'));
    check(px >= 8 && px <= 64 && (danach === 'none' || /^0px( 0px)?$/.test(danach)), 'GS22 Am Anfang der Liste gibt der Inhalt dem Finger nach (höchstens 64 Punkte) und federt zurück', `gezogen 96, nachgegeben ${px}; danach ${danach}`); }

  // ---------- AE12: „Übernehmen“ mit einem anderen Stil: Die Automatik rechnet neu, und alles Gewählte gilt weiter ----------
  await bereich('bild'); await page.locator('#einfach .ef-chips button', { hasText: 'TikTok' }).first().tap(); await kurz(300);
  const hinweis = await page.evaluate(() => { const p = document.getElementById('ef-stil-neu'); return p && !p.hidden ? p.textContent : ''; });
  await tap('#ef-uebernehmen'); await kurz(800); const rechnet2 = await wo(); await warte('fertig', 1500000);
  const E = await page.evaluate(async () => {
    const SP = window.SP, v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(SP.exportState.res.blob); await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = no; });
    const h = JSON.parse(localStorage.getItem('sp-einfach-hand') || '{}')[SP.P.id] || {};
    return { text: SP.tlWords().filter(x => !x.hide).map(x => x.w.t).join(' '), y: SP.P.captions.y, stil: SP.einfach.zustand().stil, zoom: SP.P.takes.map(k => k.frame.zoom), titel: { ...SP.P.title }, nr: SP.P.audio.nr, video: [v.videoWidth, v.videoHeight, +v.duration.toFixed(2)], dauer: +SP.tl.dur.toFixed(2), frisch: SP.exportState.stand === JSON.stringify(SP.P),
      gemerkt: { raus: (h.raus || []).length, zurueck: (h.zurueck || []).length, nah: h.nah, rauschen: h.rauschen, titel: h.titel, gesehen: (h.gesehen || []).length }, lage: JSON.parse(localStorage.getItem('sp-einfach') || '{}').lage, fragen: SP.einfach.fragen().length };
  });
  W.ende = E;
  check(/Stil/.test(hinweis) && rechnet2 === 'arbeit' && E.frisch && E.stil === 'tiktok' && /misslungen/.test(E.text) && !/Tomaten/.test(E.text) && !/Kater|Das war nichts|lila|Zeitlupe/.test(E.text),
    'AE12 Neuer Stil: Die Automatik rechnet neu, und die Sätze bleiben, wie man sie gewählt hat (der zurückgeholte ist drin, der herausgenommene ist raus, die Antworten an die Regie gelten)', `„${E.text}“`);
  check(E.y === 0.2 && E.zoom.every(z => z === 1.34) && E.titel.on && E.titel.text === 'Mein Garten' && E.nr === 0.85 && E.video[0] === 1080 && E.video[1] === 1920 && Math.abs(E.video[2] - E.dauer) < 0.25 && E.fragen === 0,
    'AE12 Auch Platz der Untertitel, Ausschnitt, Überschrift und Rauschen gelten nach dem neuen Rechnen; das fertige Video ist hochkant und so lang wie die Zeitleiste', `Untertitel bei ${E.y}, Zoom ${E.zoom.join()}, „${E.titel.text}“, Rauschen ${E.nr}; Video ${E.video[0]} × ${E.video[1]}, ${E.video[2]} s`);
  check(E.gemerkt.raus === 1 && E.gemerkt.zurueck === 1 && E.gemerkt.nah === 'viel' && E.gemerkt.rauschen === 'stark' && E.gemerkt.titel === 'Mein Garten' && E.gemerkt.gesehen === 3 && E.lage === 'oben',
    'AE12 Gemerkt ist es für dieses Video (auch nach dem Schließen der App); der Platz der Untertitel gilt für künftige Videos', JSON.stringify(E.gemerkt) + ', Platz: ' + E.lage);

  // ---------- AE13: Zurück verwirft; ist etwas geändert, fragt die App erst ----------
  await tap('#ef-aendern'); await warte('aendern', 5000);
  await tap('#einfach .ef-oben .ef-ib'); await kurz(500); const ohne = { wo: await wo(), frage: await page.evaluate(() => !!document.querySelector('.ask')) };
  await tap('#ef-aendern'); await warte('aendern', 5000); const ohneZeit = "s => String(s).replace(/\"updated\":\\d+,?/, '')", vor = await page.evaluate(`(${ohneZeit})(JSON.stringify(window.SP.P))`);
  await page.locator('#ef-schnitt > li:not(.raus) .ef-st-k').first().tap(); await kurz(300);
  await tap('#einfach .ef-oben .ef-ib'); await kurz(400);
  const dlg = await page.evaluate(() => { const d = document.querySelector('.ask .ask-box'); return d ? { titel: d.querySelector('h3').textContent, knoepfe: [...d.querySelectorAll('button')].map(b => b.textContent) } : null; });
  if (dlg) await page.locator('.ask .btn:not(.primary)').tap(); await kurz(300); const bleibt = await wo();
  await tap('#einfach .ef-oben .ef-ib'); await kurz(400); if (await page.evaluate(() => !!document.querySelector('.ask'))) await page.locator('.ask .btn.primary').tap(); await kurz(600);
  const nach = { wo: await wo(), gleich: (await page.evaluate(`(${ohneZeit})(JSON.stringify(window.SP.P))`)) === vor, z: await page.evaluate(() => window.SP.einfach.zustand()) };
  check(ohne.wo === 'fertig' && !ohne.frage && dlg && /verwerfen/i.test(dlg.titel) && dlg.knoepfe.join() === 'Weiter ändern,Verwerfen' && bleibt === 'aendern' && nach.wo === 'fertig' && nach.gleich && nach.z.raus === 1,
    'AE13 Zurück verwirft alles. Ist etwas geändert, fragt die App erst („Änderungen verwerfen?“); „Weiter ändern“ bleibt, „Verwerfen“ stellt den Stand von vorher wieder her', dlg ? `„${dlg.titel}“ [${dlg.knoepfe.join('] [')}]; ohne Änderung ${ohne.frage ? 'gefragt' : 'nicht gefragt'}; nach „Weiter ändern“: ${bleibt}; nach „Verwerfen“: ${nach.wo}, Projekt ${nach.gleich ? 'wie vorher' : 'anders'}, von Hand herausgenommen ${nach.z.raus}` : 'keine Rückfrage');

  // ---------- AE15: Was getippt ist, gilt auch ohne den Haken ----------
  const ruhe = async () => { if (await page.evaluate(() => !!document.querySelector('.ask'))) await page.locator('.ask .btn.primary').tap(); await kurz(500); };
  await tap('#ef-aendern'); await warte('aendern', 5000); await bereich('text'); await tap('#ef-woerter'); await warte('woerter', 5000);
  const z15 = await page.evaluate(() => { const b = [...document.querySelectorAll('#einfach .ef-uz:not(:disabled)')].find(x => x.querySelector('.ef-uz-t').textContent.trim().split(' ').length >= 2); return { id: b.id, text: b.querySelector('.ef-uz-t').textContent.trim() }; });
  await tap('#' + z15.id); await kurz(300); const neu15 = z15.text.split(' ').map((w, i) => (i === 0 ? 'Probewort' : w)).join(' ');
  await page.locator('#ef-zi').fill(neu15); await tap('#einfach .ef-btn.primary'); await warte('aendern', 5000); await kurz(300);
  const t15 = await page.evaluate(() => window.SP.cards().map(c => c.words.map(w => w.w.t).join(' ')).join(' | '));
  check(t15.includes(neu15), 'AE15 Ein Wort berichtigt und gleich auf „Fertig“ getippt, ohne den Haken: Die Berichtigung gilt', `„${z15.text}“ → „${neu15}“`);
  // AE16: Eine Zeile über einem Schnitt bekommt ein Wort dazu. Alles Getippte steht im Video, und das Herausgeschnittene bleibt erhalten
  const t16 = await page.evaluate(() => {
    const SP = window.SP, k = SP.P.takes[0], id = k.asset, W = () => SP.P.words[id]; let L = null;
    for (const c of SP.cards()) { const q = c.words.map(w => w.w.i), i = W().findIndex(w => w.i === q[0]); if (c.words.every(w => w.seg.asset === id) && q.length >= 3 && q.every((x, n) => W()[i + n] && W()[i + n].i === x)) { L = q; break; } }
    if (!L) return null; const mitte = L[1], kk = SP.P.takes.find(t => SP.wordsOf(t).some(w => w.i === mitte)), wort = W().find(w => w.i === mitte).t; SP.cutWords(kk, [mitte], false);
    const ids = L.filter(x => x !== mitte), alt = ids.map(x => W().find(w => w.i === x).t), neu = [alt[0], 'wirklich', 'ganz', ...alt.slice(1)];
    SP.retext(id, ids, neu.join(' ')); const nach = W().slice(W().findIndex(w => w.i === L[0] || w.t === neu[0]));
    const da = SP.tlWords().filter(x => !x.hide).map(x => x.w.t).join(' '), sortiert = W().every((w, n) => !n || w.s >= W()[n - 1].s - 0.001);
    SP.undo(); SP.undo(); return { da, neu: neu.join(' '), wort, erhalten: nach.some(w => w.i === mitte), sortiert };
  });
  check(!!t16 && t16.da.includes(t16.neu) && t16.erhalten && t16.sortiert, 'AE16 Zwei Wörter mehr in einer Zeile, durch die ein Schnitt geht: Alle stehen im Video, und das herausgeschnittene Wort dazwischen lässt sich weiter zurückholen', t16 ? `„${t16.neu}“; herausgeschnitten bleibt „${t16.wort}“` : 'keine passende Zeile');
  await tap('#einfach .ef-oben .ef-ib'); await kurz(300); await ruhe(); await warte('fertig', 5000);

  // ---------- AE17: „Raus“, „Übernehmen“, später „Rein“: Ein Tipp genügt, und das Video ist so lang wie zuvor ----------
  await tap('#ef-aendern'); await warte('aendern', 5000); const d17 = (await lage()).dauer;
  const s17 = await page.evaluate(() => { const L = [...document.querySelectorAll('#ef-schnitt > li:not(.raus)')].slice(1, -1).map(li => li.querySelector('.ef-st-w').textContent.trim()); return L.sort((a, b) => b.length - a.length)[0]; });
  await page.locator('#ef-schnitt > li:not(.raus)', { hasText: s17 }).locator('.ef-st-k').tap(); await kurz(300); const d17b = (await lage()).dauer;
  // E16: ein Doppeltipp auf „Übernehmen“. Der zweite träfe „Abbrechen“, das dort eben erst erschienen ist
  { const r = await page.evaluate(() => { const b = document.getElementById('ef-uebernehmen').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    await page.touchscreen.tap(r.x, r.y); await kurz(120); await page.touchscreen.tap(r.x, r.y); await kurz(1200); const s = await wo(), a = await page.evaluate(() => !!window.SP.einfach.arbeit());
    check(s === 'arbeit' && a, 'E16 Ein schneller Doppeltipp auf „Übernehmen“ gilt einmal: Er bricht das Rechnen nicht gleich wieder ab', `danach Bildschirm „${s}“`); }
  await warte('fertig', 1500000); await kurz(900);
  { const l = await page.evaluate(() => ({ zeit: (document.querySelector('#einfach .ef-zeiten') || {}).innerText || '', dur: window.SP.exportState.res.report.dur, summe: (document.querySelector('#einfach .ef-summe') || {}).innerText || '' })), zs = x => Math.floor(x / 60) + ':' + String(Math.round(x) % 60).padStart(2, '0'), letzte = (l.zeit.match(/\d+:\d\d/g) || []).pop();
    check(letzte && Math.abs((+letzte.split(':')[0] * 60 + +letzte.split(':')[1]) - l.dur) <= 1 && /rausgenommen\./.test(l.summe) && !/Es musste nichts raus/.test(l.summe), 'AE17 Nach „Übernehmen“ steht unter dem Clip die Länge der fertigen Datei und was man selbst herausgenommen hat', `„${l.zeit.replace(/\n/g, ' ')}“, Datei ${zs(l.dur)} (${l.dur.toFixed(2)} s); „${l.summe}“`); }
  await tap('#ef-aendern'); await warte('aendern', 5000);
  await page.locator('#ef-schnitt > li.raus', { hasText: s17 }).locator('.ef-st-k').first().tap(); await kurz(400); const d17c = (await lage()).dauer;
  check(d17b < d17 - 0.5 && Math.abs(d17c - d17) < 0.03, 'AE17 Ein Satz herausgenommen, übernommen und beim nächsten Ändern wieder hineingeholt: ein Tipp, und das Video ist genau so lang wie vorher', `${d17} → ${d17b} → ${d17c} s („${s17.slice(0, 40)}“)`);
  // AE18: Was die App herausgeschnitten hat und man zurückholt, bleibt eine eigene Zeile: „Raus“ nimmt nur sie wieder weg
  const v18 = await stuecke(), i18 = v18.R.findIndex(r => r.raus && r.oben !== 'Ansage an die Regie' && r.oben !== 'Von dir rausgenommen' && r.knopf === 'Rein');
  if (i18 >= 0) {
    const text18 = v18.L[i18].text, d0 = (await lage()).dauer; await page.locator('#ef-schnitt > li').nth(i18).locator('.ef-st-k').tap(); await kurz(400);
    const n18 = await stuecke(), da18 = n18.L.find(x => x.drin && x.text === text18); if (da18) await page.locator('#ef-schnitt > li').nth(n18.L.indexOf(da18)).locator('.ef-st-k').tap(); await kurz(400); const d1 = (await lage()).dauer;
    check(!!da18 && Math.abs(d1 - d0) < 0.25, 'AE18 Eine zurückgeholte Stelle bleibt eine eigene Zeile; „Raus“ nimmt nur sie wieder heraus, nicht den Satz daneben', `„${text18.slice(0, 40)}“; ${d0} → ${d1} s`);
  } else check(false, 'AE18 eine herausgeschnittene Stelle zum Zurückholen', 'keine gefunden');
  await tap('#einfach .ef-oben .ef-ib'); await kurz(300); await ruhe(); await warte('fertig', 5000);

  // ---------- AE19: Abbrechen nach „Übernehmen“: Die Wahl bleibt, „Neu berechnen“ holt alles nach ----------
  await tap('#ef-aendern'); await warte('aendern', 5000); await bereich('bild'); await page.locator('#einfach .ef-chips button', { hasText: 'Doku' }).first().tap(); await wahl('Wie nah?', 'Normal'); await kurz(200);
  // Getippt wird in der Seite selbst, im richtigen Augenblick: Auf einem schnellen Rechner ist die Automatik in einer halben Sekunde durch.
  // dabei: 'auto', solange die Automatik läuft, 'datei', sobald das Video geschrieben wird
  const abbrich = (knopf, dabei) => page.evaluate(async ([knopf, dabei]) => {
    const SP = window.SP, t = performance.now(), r = { auto: false, datei: false }; document.getElementById(knopf).click();
    while (performance.now() - t < 120000) { if (SP.auto && SP.auto.run) r.auto = true; if (SP.exportState.run) r.datei = true; if (r[dabei]) break; await new Promise(ok => setTimeout(ok, 4)); }
    if (dabei === 'datei') await new Promise(ok => setTimeout(ok, 300)); document.getElementById('ef-abbrechen').click(); return r;
  }, [knopf, dabei]);
  const z19 = () => page.evaluate(() => ({ ...window.SP.einfach.zustand(), knopf: (document.getElementById('ef-neu') || {}).textContent || '', look: window.SP.P.captions.style }));
  const B1 = await abbrich('ef-uebernehmen', 'auto'); await warte('fertig', 60000); await kurz(500); const N1 = await z19();
  await tap('#ef-aendern'); await warte('aendern', 5000); await bereich('bild');
  const w19 = await page.evaluate(() => [...document.querySelectorAll('#ef-feld [aria-pressed="true"], #ef-feld [aria-checked="true"]')].map(b => b.textContent.trim()));
  await tap('#einfach .ef-oben .ef-ib'); await kurz(300); await ruhe(); await warte('fertig', 5000);
  check(B1.auto && !B1.datei && N1.stil === 'doku' && N1.offen === 'auto' && N1.nah === 'aus' && /Neu berechnen/.test(N1.knopf) && w19.includes('Doku') && w19.includes('Normal'),
    'AE19 Abgebrochen, während die Automatik läuft: Der neue Stil und der Ausschnitt bleiben gewählt, und „Neu berechnen“ steht da', `Stil ${N1.stil}, offen: ${N1.offen}; gewählt: ${w19.join(', ')}`);
  const B2 = await abbrich('ef-neu', 'datei'); await warte('fertig', 60000); await kurz(500); const N2 = await z19();
  const B3 = await abbrich('ef-neu', 'datei'); await warte('fertig', 60000); await kurz(300); const N3 = await z19();
  check(B2.auto && B2.datei && N2.offen === 'nur' && N2.stil === 'doku' && N2.look !== N1.look && !B3.auto && B3.datei && N3.look === N2.look && /Neu berechnen/.test(N3.knopf),
    'AE19 „Neu berechnen“ lässt die Automatik mit dem neuen Stil laufen; abgebrochen, während das Video geschrieben wird, schreibt das nächste „Neu berechnen“ nur noch die Datei', `erst Automatik und Datei, dann ${B3.auto ? 'wieder die Automatik' : 'nur die Datei'}; Untertitel ${N1.look} → ${N2.look}`);
} catch (e) { check(false, 'Ändern: Der Lauf ging bis zum Ende', String(e && e.stack || e).slice(0, 500)); await page.screenshot({ path: path.join(OUT, 'aendern-fehler.png') }).catch(() => {}); }
check(!errors.length, 'keine Fehler auf der Seite', errors.join(' | ').slice(0, 600));
fs.writeFileSync(path.join(OUT, 'aendern.json'), JSON.stringify({ rows, W }, null, 1)); await ctx.close(); await browser.close(); server.close();
console.log(`  (${((Date.now() - t00) / 1000).toFixed(0)} s; Werte in tools/smoke/out/aendern.json)`); console.log(fails.length ? `\nÄndern: ${fails.length} Prüfung(en) nicht bestanden.` : '\nÄndern: alle Prüfungen bestanden.'); process.exit(fails.length ? 1 : 0);
