// Belichtung und Kontrast (docs/ABNAHME.md, B4 bis B17): die Automatik stellt das Bild ein wie ein Grundabgleich vom Profi.
//
//   node tools/smoke/belichtung.mjs        (vorher: python3 tools/prepare_assets.py --no-model)
//
// Anlass (18. Dezember 2026): Ibo will das Bild professionell belichtet und kontrastiert. Gemessen an seinen Testclips:
// Die Belichtung richtete sich nach der Mitte des ganzen Bildes. Eine helle Wand hinter dem Gesicht machte es dunkler
// (−0,15 Blenden), beim Aufhellen wurde das Schwarz milchig (0,015 → 0,04), und der Look „Hollywood“ färbte Schwarz petrol
// und ließ Weiß im Rot anlaufen.
//
// Messbilder: ein Sprecher vor einer Wand, im Canvas gezeichnet und „richtig“ belichtet angelegt (Haut im Median 0,56,
// Wand 0,77, Schwarz 0,02, Lampe am Anschlag), dann wie von einer Kamera verdorben: Gegenlicht, zu dunkel, zu hell, flau.
// Dazu Bilder, die so bleiben sollen (gut belichtet, hell gewollt, dunkler Raum, dunkle Haut, ohne Person). Jedes Bild wird wie in der
// App gemessen (24 Vorschaubilder 54 × 96, der Kopf bewegt sich) und mit dem Grader der App gezeichnet. Masken sagen,
// wo Haut und Wand sind. Gegenprobe im selben Lauf: derselbe Weg ohne app/belichtung.js (so maß die App vorher; gezeichnet
// wird mit dem Grader dieses Stands).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DIRS = [path.join(ROOT, 'android/app/src/main/assets'), path.join(ROOT, 'android/model/src/main/assets')];
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain', wasm: 'application/wasm', woff2: 'font/woff2', onnx: 'application/octet-stream', mp4: 'video/mp4', svg: 'image/svg+xml' };
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const OUT = path.join(ROOT, 'tools/smoke/out');
fs.mkdirSync(OUT, { recursive: true });
const CSP = (fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/de/schnittplatz/app/AssetServer.java'), 'utf8').match(/String CSP = "([^"]+)"/) || [])[1];
if (!CSP) { console.error('CSP in AssetServer.java nicht gefunden.'); process.exit(1); }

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

const fails = [];
const check = (ok, what, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${what}${info ? ': ' + info : ''}`); if (!ok) fails.push(what); };
const z = (x, n = 2) => (x === null || x === undefined ? '–' : x.toFixed(n).replace('.', ','));
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }), page = await ctx.newPage();
const errors = []; page.on('pageerror', e => errors.push(String(e.message || e)));
await page.addInitScript(() => { window.SPAppNative = { info: () => '{}', hasKey: () => false, keepScreenOn() {}, immersive() {}, openSettings() {}, work() {}, claude() {}, claudeCancel() {}, askKey() {}, shareLast: () => false }; });
await page.goto(`${base}/assets/www/index.html`);
await page.waitForFunction(() => window.SP && window.SP.ready === true, null, { timeout: 120000 });
const modul = await page.evaluate(() => !!window.SP_BELICHTUNG);
const hilfen = async () => page.evaluate(`window.__szene = ${szene.toString()}; window.__miss = ${miss.toString()}; true`);
check(modul, 'Seite lädt app/belichtung.js');

// Ein Sprecher vor einer Wand. o: { wand, haut, haar, hemd, bart, lampe, person, grund, ev, flach: [lift, gain], holz }
// Licht wie im Raum: Person und Hintergrund getrennt (linear), dazu die Belichtung der Kamera, dann flach, dann Rauschen.
function szene(o, t, W = 540, H = 960) {
  const rnd = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true });
  const m = document.createElement('canvas'); m.width = W; m.height = H; const k = m.getContext('2d', { willReadFrequently: true });
  const f = a => `rgb(${a[0]},${a[1]},${a[2]})`, id = n => `rgb(${n},${n === 20 ? 200 : 0},${n === 10 ? 100 : 0})`;      // Masken: Haut 20, Wand 10 (Ränder passen zu keiner)
  const beide = (fn, farbe, n) => { g.fillStyle = farbe; fn(g); g.fill(); k.fillStyle = id(n); fn(k); k.fill(); };
  const ell = (x, y, rx, ry) => q => { q.beginPath(); q.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); };
  const dx = Math.sin(t * 1.7) * W * 0.025, dy = Math.cos(t * 1.3) * H * 0.008, mund = 0.4 + 0.6 * Math.abs(Math.sin(t * 2.3));
  if (o.holz) {
    // Ohne Person: Holztisch (hautfarben, überall), weiße Tasse, rote Untertasse; die Kamera wackelt
    const z = rnd(5); for (let y = -20; y < H + 20; y += 6) { const v = 0.8 + 0.4 * z(); g.fillStyle = f([170 * v, 108 * v, 66 * v].map(Math.round)); g.fillRect(0, y + dy, W, 7); }
    k.fillStyle = id(10); k.fillRect(0, 0, W, H);
    beide(ell(W * 0.5 + dx, H * 0.55 + dy, W * 0.36, H * 0.16), f([170, 40, 30]), 30); beide(ell(W * 0.5 + dx, H * 0.5 + dy, W * 0.22, H * 0.1), f([238, 236, 232]), 31); beide(ell(W * 0.5 + dx, H * 0.5 + dy, W * 0.17, H * 0.07), f([120, 70, 35]), 32);
  } else {
    const kopf = { x: W * 0.5 + dx, y: H * 0.4 + dy, rx: W * 0.2, ry: H * 0.135 }, w = o.wand, gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, f(w.map(v => Math.min(255, v * 1.06)))); gr.addColorStop(1, f(w.map(v => v * 0.9)));
    g.fillStyle = gr; g.fillRect(0, 0, W, H); k.fillStyle = id(10); k.fillRect(0, 0, W, H);
    beide(q => { q.beginPath(); q.rect(W * 0.04, H * 0.12, W * 0.2, H * 0.14); }, f([25, 22, 20]), 11); beide(q => { q.beginPath(); q.rect(W * 0.06, H * 0.135, W * 0.16, H * 0.11); }, f([150, 110, 70]), 12);
    if (o.lampe) { const L = g.createRadialGradient(W * 0.82, H * 0.06, 2, W * 0.82, H * 0.06, W * 0.22); L.addColorStop(0, 'rgba(255,252,240,1)'); L.addColorStop(0.35, 'rgba(255,248,230,0.9)'); L.addColorStop(1, 'rgba(255,248,230,0)'); g.fillStyle = L; g.fillRect(0, 0, W, H * 0.4); k.fillStyle = id(13); k.beginPath(); k.arc(W * 0.82, H * 0.06, W * 0.07, 0, Math.PI * 2); k.fill(); }
    beide(ell(kopf.x, kopf.y - kopf.ry * 0.25, kopf.rx * 1.12, kopf.ry), f(o.haar), 30);
    const hs = g.createLinearGradient(0, H * 0.67, 0, H); hs.addColorStop(0, f(o.hemd)); hs.addColorStop(1, f(o.hemd.map(v => v * 0.3)));
    beide(q => { q.beginPath(); q.ellipse(kopf.x, H * 0.97, W * 0.46, H * 0.3, 0, Math.PI, 0); q.lineTo(kopf.x + W * 0.46, H); q.lineTo(kopf.x - W * 0.46, H); q.closePath(); }, hs, 31);
    beide(q => { q.beginPath(); q.rect(kopf.x - kopf.rx * 0.45, kopf.y + kopf.ry * 0.6, kopf.rx * 0.9, kopf.ry * 0.75); }, f(o.haut.map(v => v * 0.72)), 32);
    const hg = g.createRadialGradient(kopf.x - kopf.rx * 0.15, kopf.y - kopf.ry * 0.25, kopf.rx * 0.1, kopf.x, kopf.y, kopf.rx * 1.25);
    hg.addColorStop(0, f(o.haut.map(v => Math.min(255, v * 1.18)))); hg.addColorStop(0.6, f(o.haut)); hg.addColorStop(1, f(o.haut.map(v => v * 0.62)));
    g.fillStyle = hg; ell(kopf.x, kopf.y, kopf.rx, kopf.ry)(g); g.fill(); k.fillStyle = id(20); ell(kopf.x, kopf.y, kopf.rx, kopf.ry)(k); k.fill();
    if (o.bart) beide(q => { q.beginPath(); q.ellipse(kopf.x, kopf.y + kopf.ry * 0.62, kopf.rx * 0.82, kopf.ry * 0.45, 0, 0, Math.PI); q.closePath(); }, f(o.bart), 33);
    for (const s of [-1, 1]) { beide(ell(kopf.x + s * kopf.rx * 0.38, kopf.y - kopf.ry * 0.08, kopf.rx * 0.16, kopf.ry * 0.07), f([235, 232, 228]), 34); beide(ell(kopf.x + s * kopf.rx * 0.38, kopf.y - kopf.ry * 0.08, kopf.rx * 0.07, kopf.ry * 0.06), f([12, 8, 6]), 35); beide(q => { q.beginPath(); q.rect(kopf.x + s * kopf.rx * 0.38 - kopf.rx * 0.2, kopf.y - kopf.ry * 0.24, kopf.rx * 0.4, kopf.ry * 0.05); }, f(o.haar), 36); }
    beide(ell(kopf.x, kopf.y + kopf.ry * 0.5, kopf.rx * 0.3, kopf.ry * 0.07 * mund), f([70, 30, 28]), 37);
  }
  const d = g.getImageData(0, 0, W, H), M = k.getImageData(0, 0, W, H).data, p = d.data, z = rnd(17 + t * 7919);
  const ev = Math.pow(2, o.ev || 0), person = ev * (o.person ?? 1), grund = ev * (o.grund ?? 1), [lift, gain] = o.flach || [0, 1], LUT = new Float32Array(256);
  for (let i = 0; i < 256; i++) LUT[i] = Math.pow(i / 255, 2.2);
  for (let i = 0; i < p.length; i += 4) {
    const n = M[i], s = n >= 20 ? person : n === 13 ? ev : grund, e = (z() + z() - 1) * 2.2;
    for (let q = 0; q < 3; q++) { let v = Math.pow(Math.min(1, LUT[p[i + q]] * s), 1 / 2.2); v = lift + v * (gain - lift); p[i + q] = Math.max(0, Math.min(255, Math.round(v * 255 + e))); }
  }
  g.putImageData(d, 0, 0);
  return { c, M };
}

// Messwerte eines Bildes: Perzentile der Helligkeit (0,5 % „Schwarz“, 99,5 % „Weiß“), Haut und Wand im Median, Anschlag
// farbClip: ein Kanal am Anschlag, ein anderer deutlich darunter (eine Farbe läuft an, nicht das Weiß);
// schwarzFarbe: wie bunt fast Schwarzes ist (Helligkeit bis 0,05; größter minus kleinster Kanal, im Mittel)
function miss(px, M) {
  const L = new Float32Array(px.length / 4), haut = [], wand = []; let clip = 0, farbClip = 0;
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const r = px[i], g = px[i + 1], b = px[i + 2], l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255, mx = Math.max(r, g, b); L[j] = l;
    if (mx >= 254.5) { clip++; if (Math.min(r, g, b) < 245) farbClip++; }
    if (M[i] === 20 && M[i + 1] === 200) haut.push(l); else if (M[i] === 10 && M[i + 2] === 100) wand.push(l);
  }
  const s = Float32Array.from(L).sort(), q = (a, p) => { if (!a.length) return null; const t = a === L ? s : Float32Array.from(a).sort(); return t[Math.min(t.length - 1, Math.floor(p * t.length))]; };
  let fs = 0, fn = 0;      // fast Schwarz: Helligkeit höchstens 0,05
  for (let i = 0, j = 0; i < px.length; i += 4, j++) if (L[j] <= 0.05) { fs += (Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2])) / 255; fn++; }
  return { schwarz: q(L, 0.005), mitte: q(L, 0.5), weiss: q(L, 0.995), haut: q(haut, 0.5), wand: q(wand, 0.5), clip: 100 * clip / L.length, farbClip: 100 * farbClip / L.length, schwarzFarbe: fn >= L.length * 0.001 ? fs / fn : null };
}

await hilfen();

const BASIS = { wand: [205, 195, 180], haut: [200, 135, 105], haar: [20, 15, 12], hemd: [16, 17, 21], lampe: true };
const BART = [30, 22, 18];
const FAELLE = {
  gut: {}, gut_bart: { bart: BART },
  gegenlicht: { person: 0.35 }, gegenlicht_bart: { person: 0.4, bart: BART },
  unter: { ev: -1.3 }, ueber: { ev: 1 }, flach: { flach: [0.16, 0.8] },
  hell: { wand: [240, 238, 234], hemd: [235, 235, 232], haut: [205, 145, 115], lampe: false },
  nacht: { grund: 0.06, person: 0.3 }, dunkel_gewollt: { grund: 0.06, lampe: false },
  dunkle_haut: { haut: [112, 72, 54], hemd: [230, 230, 228] }, dunkle_haut_dunkel: { haut: [112, 72, 54] },
  holz: { holz: true }
};
// Looks der vier Stile im einfachen Weg (wie SP.auto: Look, Schärfe, Korn, Vignette, Schein)
const STILE = { natur: { name: 'natur', amount: 1 }, kino: { name: 'kino', amount: 0.9, sharp: 0.22, grain: 0.1, vignette: 0.12, glow: 0.4 }, tiktok: { name: 'klar', amount: 1, sharp: 0.28, glow: 0.12 }, podcast: { name: 'nacht', amount: 0.7, sharp: 0.15, grain: 0.06, vignette: 0.1, glow: 0.15 }, doku: { name: 'film', amount: 0.85, sharp: 0.15, vignette: 0.1, glow: 0.2 } };

const ergebnis = {};
const t0 = Date.now();
for (const [name, f] of Object.entries(FAELLE)) {
  const r = await page.evaluate(async ({ o, STILE }) => {
    const SP = window.SP, szene = window.__szene, miss = window.__miss, MOD = window.SP_BELICHTUNG;
    const thumbs = []; for (let t = 0; t < 24; t++) { const { c } = szene(o, t), k = document.createElement('canvas'); k.width = 54; k.height = 96; k.getContext('2d').drawImage(c, 0, 0, 54, 96); thumbs.push({ t, c: k }); }
    const { c, M } = szene(o, 5), roh = miss(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, M);
    // ohneLook: das hellste Kanal je Bildpunkt im Bild ohne Look. Damit zählt „Farbe am Anschlag“ nur, wo der Look eine Farbe
    // deutlich hochgetrieben hat (ohne Look unter 240), nicht wo eine Lampe schon fast am Anschlag war
    let ohneLook = null;
    const zeichne = (a, look) => {
      const id = 'mess', P = { corr: a ? { [id]: { auto: true, a } } : {}, look: { ...SP.newProject().look, ...look } }, g = SP.gradeFor(id, P, P.look);
      if (!g) return miss(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, M);
      const gr = SP.grader('mess'), o2 = gr.apply(c, g, 3), k2 = document.createElement('canvas'); k2.width = o2.width; k2.height = o2.height;
      const x = k2.getContext('2d', { willReadFrequently: true }); x.drawImage(o2, 0, 0); const px = x.getImageData(0, 0, k2.width, k2.height).data, m = miss(px, M);
      if (look.name === 'natur') { ohneLook = new Uint8Array(px.length / 4); for (let i = 0, j = 0; i < px.length; i += 4, j++) ohneLook[j] = Math.max(px[i], px[i + 1], px[i + 2]); }
      else if (ohneLook) { let n = 0; for (let i = 0, j = 0; i < px.length; i += 4, j++) if (ohneLook[j] < 240 && Math.max(px[i], px[i + 1], px[i + 2]) >= 254.5 && Math.min(px[i], px[i + 1], px[i + 2]) < 245) n++; m.farbHoch = 100 * n / (px.length / 4); }
      if (look.name === 'natur' || look.name === 'kino') { const s = document.createElement('canvas'); s.width = 135; s.height = 240; s.getContext('2d').drawImage(k2, 0, 0, 135, 240); m.bild = s.toDataURL('image/jpeg', 0.8); }
      return m;
    };
    const lauf = mitModul => {
      window.SP_BELICHTUNG = mitModul ? MOD : undefined;
      try {
        const A = { id: 'v' + Math.random(), kind: 'video', dur: 28.8, thumbs: thumbs.map(x => ({ t: x.t, c: x.c })) }, t1 = performance.now(), a = SP.autoCorr(A), ms = performance.now() - t1;
        const out = { a, ms, zuletzt: mitModul ? MOD.messen.zuletzt : null };
        for (const [n, look] of Object.entries(STILE)) out[n] = zeichne(a, look);
        return out;
      } finally { window.SP_BELICHTUNG = MOD; }
    };
    const s = document.createElement('canvas'); s.width = 135; s.height = 240; s.getContext('2d').drawImage(c, 0, 0, 135, 240); roh.bild = s.toDataURL('image/jpeg', 0.8);
    return { roh, vorher: lauf(false), jetzt: lauf(true) };
  }, { o: { ...BASIS, ...f }, STILE });
  ergebnis[name] = r;
  const v = r.vorher.natur, j = r.jetzt.natur;
  console.log(`  ${name.padEnd(19)} Haut ${z(r.roh.haut)} → vorher ${z(v.haut)}, jetzt ${z(j.haut)} · Wand ${z(r.roh.wand)} → ${z(v.wand)}, ${z(j.wand)} · Schwarz ${z(r.roh.schwarz, 3)} → ${z(v.schwarz, 3)}, ${z(j.schwarz, 3)} · Weiß ${z(r.roh.weiss)} → ${z(v.weiss)}, ${z(j.weiss)} · Mitte ${z(r.roh.mitte)} → ${z(v.mitte)}, ${z(j.mitte)}`);
}
const E = ergebnis, J = n => E[n].jetzt.natur, V = n => E[n].vorher.natur, R = n => E[n].roh;
const blenden = (a, b) => 2.2 * Math.log2(b / a);
const zeile = (n, k, d = 2) => `${z(R(n)[k], d)} → ${z(J(n)[k], d)} (vorher ${z(V(n)[k], d)})`;

// B4 Gegenlicht: das Gesicht mindestens 0,8 Blenden heller (gedeckelt bei 0,9: dunkle Haut soll nicht ausbleichen), die Wand
// dahinter höchstens 0,05 heller, Schwarz bleibt schwarz
const b4 = n => blenden(R(n).haut, J(n).haut) >= 0.8 && J(n).haut <= 0.62 && J(n).wand <= R(n).wand + 0.05 && J(n).schwarz <= 0.03;
check(b4('gegenlicht') && b4('gegenlicht_bart'), 'B4 Gesicht im Gegenlicht: mindestens 0,8 Blenden heller, die Wand dahinter bleibt (höchstens 0,05 heller), Schwarz bleibt schwarz',
  `Haut ${zeile('gegenlicht', 'haut')}, mit Bart ${zeile('gegenlicht_bart', 'haut')} · Wand ${zeile('gegenlicht', 'wand')} · Schwarz ${zeile('gegenlicht', 'schwarz', 3)}`);
check(V('gegenlicht').haut < R('gegenlicht').haut + 0.02, 'B4 Gegenprobe: vorher wurde das Gesicht nicht heller', `vorher ${z(V('gegenlicht').haut)} bei ${z(R('gegenlicht').haut)}`);
// B5 zu dunkel
check(J('unter').haut >= 0.5 && J('unter').haut <= 0.62 && J('unter').weiss >= 0.85, 'B5 zu dunkel (−1,3 Blenden): Gesicht 0,50 bis 0,62, das Hellste mindestens 0,85',
  `Haut ${zeile('unter', 'haut')} · Weiß ${zeile('unter', 'weiss')}`);
// B6 zu hell: Gesicht dunkler, was am Anschlag war, bleibt weiß (nicht grau)
check(J('ueber').haut <= R('ueber').haut - 0.03 && J('ueber').haut >= 0.55 && J('ueber').weiss >= 0.98, 'B6 zu hell (+1 Blende): Gesicht dunkler, was am Anschlag war, bleibt weiß',
  `Haut ${zeile('ueber', 'haut')} · Weiß ${zeile('ueber', 'weiss')}`);
// B7 flau
check(J('flach').schwarz <= 0.03 && J('flach').weiss >= 0.85 && J('flach').haut >= 0.5 && J('flach').haut <= 0.62, 'B7 flau (Schwarz 0,16, Weiß 0,8): wieder Schwarz und Weiß, Gesicht 0,50 bis 0,62',
  `Schwarz ${zeile('flach', 'schwarz', 3)} · Weiß ${zeile('flach', 'weiss')} · Haut ${zeile('flach', 'haut')}`);
// B8 gut belichtet bleibt
const bleibt = (n, w = 0.03) => ['haut', 'wand', 'mitte'].every(k => Math.abs(J(n)[k] - R(n)[k]) <= 0.02) && Math.abs(J(n).schwarz - R(n).schwarz) <= 0.01 && Math.abs(J(n).weiss - R(n).weiss) <= w;
check(bleibt('gut') && bleibt('gut_bart'), 'B8 gut belichtet bleibt, wie es ist (Haut, Wand, Mitte ±0,02; Schwarz ±0,01; Weiß ±0,03)',
  `Haut ${zeile('gut', 'haut')} · Wand ${zeile('gut', 'wand')} · Weiß ${zeile('gut', 'weiss')} · Schwarz ${zeile('gut', 'schwarz', 3)}`);
check(!(Math.abs(V('gut').weiss - R('gut').weiss) <= 0.03 && Math.abs(V('gut').wand - R('gut').wand) <= 0.02), 'B8 Gegenprobe: vorher wurde ein gut belichtetes Bild grau', `Weiß vorher ${z(V('gut').weiss)} statt ${z(R('gut').weiss)}`);
// B9 hell gewollt
check(J('hell').wand >= R('hell').wand - 0.02 && J('hell').haut >= 0.58 && J('hell').weiss >= R('hell').weiss - 0.02, 'B9 hell gewollt (weiße Wand, helles Hemd): bleibt hell',
  `Wand ${zeile('hell', 'wand')} · Haut ${zeile('hell', 'haut')}`);
// B10 Nacht
check(J('nacht').haut >= 0.4 && J('nacht').wand <= 0.35 && J('nacht').weiss >= 0.95, 'B10 Nacht: Gesicht heller (mindestens 0,40), der Raum bleibt dunkel (Wand höchstens 0,35), die Lampe hell',
  `Haut ${zeile('nacht', 'haut')} · Wand ${zeile('nacht', 'wand')} · Weiß ${zeile('nacht', 'weiss')}`);
check(J('dunkel_gewollt').haut >= 0.52 && J('dunkel_gewollt').haut <= 0.64 && J('dunkel_gewollt').wand <= R('dunkel_gewollt').wand + 0.05, 'B10 dunkler Raum mit richtig hellem Gesicht: das Gesicht bleibt (0,52 bis 0,64), der Raum bleibt dunkel (höchstens 0,05 heller)',
  `Haut ${zeile('dunkel_gewollt', 'haut')} · Wand ${zeile('dunkel_gewollt', 'wand')} · Weiß ${zeile('dunkel_gewollt', 'weiss')}`);
// B11 dunkle Haut
check(['dunkle_haut', 'dunkle_haut_dunkel'].every(n => J(n).haut <= 0.42 && J(n).haut >= R(n).haut), 'B11 dunkle Haut, gut belichtet: wird nicht ausgebleicht (höchstens 0,42)',
  `mit hellem Hemd ${zeile('dunkle_haut', 'haut')} · mit dunklem ${zeile('dunkle_haut_dunkel', 'haut')}`);
// B12 Looks: Schwarz bleibt schwarz (nicht angehoben, nicht gefärbt), Weiß bleibt weiß (der Look treibt keine Farbe an den
// Anschlag, die ohne ihn deutlich darunter lag; eine Lampe, die schon fast am Anschlag ist, zählt nicht).
// Doku hat gewollt mattes Schwarz (Fade): dort zählt nur die Farbe.
const looks = [];
for (const n of Object.keys(FAELLE)) for (const s of ['kino', 'tiktok', 'podcast', 'doku']) {
  const x = E[n].jetzt, dS = x[s].schwarz - x.natur.schwarz, dF = x[s].schwarzFarbe === null || x.natur.schwarzFarbe === null ? 0 : x[s].schwarzFarbe - x.natur.schwarzFarbe, dC = x[s].farbHoch;
  looks.push({ n, s, dS, dF, dC, ok: (s === 'doku' || dS <= 0.02) && dF <= 0.02 && dC <= 0.5 });
}
const schlecht = looks.filter(x => !x.ok), mx = k => Math.max(...looks.filter(x => k !== 'dS' || x.s !== 'doku').map(x => x[k]));
check(!schlecht.length, `B12 Looks: Schwarz höchstens 0,02 angehoben und höchstens 0,02 bunter als ohne Look, keine Farbe läuft an den Anschlag, die ohne Look unter 240 lag (höchstens 0,5 % der Bildpunkte; ${looks.length} Bilder)`,
  schlecht.length ? schlecht.slice(0, 4).map(x => `${x.n}/${x.s}: Schwarz +${z(x.dS, 3)}, bunter +${z(x.dF, 3)}, Farbe am Anschlag +${z(x.dC, 1)} %`).join('; ') : `höchstens: Schwarz +${z(mx('dS'), 3)}, bunter +${z(mx('dF'), 3)}, Farbe am Anschlag +${z(mx('dC'), 2)} %`);
// B13 ohne Person: hautfarbene Flächen sind kein Gesicht
check(Math.abs(J('holz').mitte - R('holz').mitte) <= 0.02 && E.holz.jetzt.zuletzt && E.holz.jetzt.zuletzt.gesicht === null, 'B13 ohne Person (Holztisch, Tasse): kein Gesicht erkannt, das Bild bleibt (Mitte ±0,02)',
  `Mitte ${zeile('holz', 'mitte')} · Haut im Motiv ${z(E.holz.jetzt.zuletzt.haut)}, daneben ${z(E.holz.jetzt.zuletzt.hautAussen)}`);
// B14 Vorhersage und Bild: das Gesicht liegt im gezeichneten Bild dort, wo die Messung es hinlegen wollte
const mitZiel = Object.keys(FAELLE).filter(n => E[n].jetzt.zuletzt && E[n].jetzt.zuletzt.ziel !== null && E[n].jetzt.zuletzt.gesicht !== null);
const abw = mitZiel.map(n => ({ n, d: J(n).haut - (R(n).haut / E[n].jetzt.zuletzt.gesicht) * E[n].jetzt.zuletzt.ziel }));
check(mitZiel.length >= 6 && abw.every(x => Math.abs(x.d) <= 0.035), 'B14 Messung und Bild stimmen überein: Das Gesicht liegt im gezeichneten Bild, wo die Messung es hinlegen wollte (±0,035)',
  abw.map(x => `${x.n} ${x.d >= 0 ? '+' : ''}${z(x.d, 3)}`).join(', '));
// B15 alte Projekte (ohne Schwarzpunkt und Mitten) bekommen dieselbe Kurve wie vorher; Schwarzpunkt und Mitten bleiben beim Speichern
const alt = await page.evaluate(() => {
  const SP = window.SP, szene = window.__szene, { c } = szene({ wand: [205, 195, 180], haut: [200, 135, 105], haar: [20, 15, 12], hemd: [16, 17, 21], lampe: true, person: 0.5 }, 3), MOD = window.SP_BELICHTUNG;
  const a = { ...SP.CORR0, exp: 0.3, sh: 0.25, hi: -0.2, con: 0.1, temp: -0.1, vib: 0.1 }, P = { corr: { alt: { auto: true, a } }, look: { ...SP.newProject().look, name: 'natur' } };
  const bild = () => { const gr = SP.grader('mess'), o = gr.apply(c, SP.gradeFor('alt', P, P.look), 3), k = document.createElement('canvas'); k.width = o.width; k.height = o.height; const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(o, 0, 0); return x.getImageData(0, 0, k.width, k.height).data; };
  const mit = bild(); window.SP_BELICHTUNG = undefined; const ohne = bild(); window.SP_BELICHTUNG = MOD;
  let max = 0; for (let i = 0; i < mit.length; i++) max = Math.max(max, Math.abs(mit[i] - ohne[i]));
  // gespeichert und wieder geöffnet (SP.cleanProject): ein Video mit automatischer Korrektur samt Schwarzpunkt und Mitten
  const P2 = SP.newProject(); P2.assets.v1 = { kind: 'video', name: 'v.mp4', w: 1080, h: 1920, dur: 5 }; P2.corr.v1 = { auto: true, a: { ...SP.CORR0, bp: 0.05, mt: 0.6, exp: 0.2 } };
  const q = SP.cleanProject(JSON.parse(JSON.stringify(P2))).corr.v1, gespeichert = q && q.a ? { bp: q.a.bp, mt: q.a.mt, exp: q.a.exp } : null;
  return { max, gespeichert };
});
check(alt.max <= 1, 'B15 alte Projekte (ohne Schwarzpunkt und Mitten) gehen nicht durch die neue Tonwertkurve (ohne Look)', `größte Abweichung ${alt.max} von 255`);
check(!!alt.gespeichert && alt.gespeichert.bp === 0.05 && alt.gespeichert.mt === 0.6 && alt.gespeichert.exp === 0.2, 'B15 Schwarzpunkt und Mitten bleiben beim Speichern und Öffnen', JSON.stringify(alt.gespeichert));
// B16 Weißabgleich lässt Weiß weiß: reines Weiß bleibt neutral und hell; fast Weißes und die Mitten bekommen den Abgleich
const wb = await page.evaluate(() => {
  const SP = window.SP, c = document.createElement('canvas'); c.width = 64; c.height = 16; const g = c.getContext('2d');
  for (const [i, v] of [[0, 255], [1, 245], [2, 128], [3, 64]]) { g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(i * 16, 0, 16, 16); }
  const out = [];
  for (const [temp, tint] of [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) {
    const P = { corr: { w: { temp, tint } }, look: { ...SP.newProject().look, name: 'natur' } }, gr = SP.grader('mess'), o = gr.apply(c, SP.gradeFor('w', P, P.look), 3);
    const k = document.createElement('canvas'); k.width = 64; k.height = 16; const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(o, 0, 0);
    const feld = i => { const d = x.getImageData(i * 16 + 4, 4, 8, 8).data; const m = [0, 0, 0]; for (let j = 0; j < d.length; j += 4) for (let q = 0; q < 3; q++) m[q] += d[j + q] / (d.length / 4); return m.map(v => +v.toFixed(1)); };
    out.push({ temp, tint, weiss: feld(0), fast: feld(1), mitte: feld(2) });
  }
  return out;
});
const neutral = m => Math.max(...m) - Math.min(...m);
const hell = m => 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2];
check(wb.every(w => Math.min(...w.weiss) >= 253 && neutral(w.weiss) <= 2 && hell(w.fast) >= 240 && neutral(w.fast) >= 3 && neutral(w.mitte) >= 3), 'B16 Weißabgleich lässt Weiß weiß: reines Weiß bleibt (mindestens 253, Kanäle höchstens 2 auseinander); fast Weißes (245) und die Mitten bekommen den Abgleich, fast Weißes wird dabei nicht grau (Helligkeit mindestens 240)',
  wb.map(w => `Wärme ${w.temp >= 0 ? '+' : ''}${w.temp}, Tönung ${w.tint >= 0 ? '+' : ''}${w.tint}: Weiß ${w.weiss.join('/')}, fast Weiß ${w.fast.join('/')}, Mitte ${w.mitte.join('/')}`).join(' · '));
// B17 Bildbearbeitung mit einem Regler (Ibo, 18. Dezember 2026): 0 % ist das Original (der Grader bleibt weg), 100 % genau
// die volle Bearbeitung wie bisher, dazwischen liegt jeder Bildpunkt auf der Linie zwischen beiden, und mehr Stärke heißt mehr
// Abstand vom Original. Bearbeitet wird kräftig: Korrektur der Automatik und der Stil „Hollywood“ samt Schärfe, Korn, Rand und
// Schein. Die Stärke bleibt beim Speichern und Öffnen; der Ersatzweg ohne WebGL2 nimmt sie anteilig mit.
const regler = await page.evaluate(() => {
  const SP = window.SP, szene = window.__szene, { c } = szene({ wand: [205, 195, 180], haut: [200, 135, 105], haar: [20, 15, 12], hemd: [16, 17, 21], lampe: true, person: 0.5, ev: -0.7 }, 3);
  const look = { ...SP.newProject().look, name: 'kino', amount: 0.9, sharp: 0.22, grain: 0.1, vignette: 0.12, glow: 0.4 }, { staerke: _, ...ohne } = look;
  const P = { corr: { r: { auto: true, a: { ...SP.CORR0, exp: 0.45, con: 0.15, mt: 0.35, bp: 0.015, vib: 0.1 } } }, look };
  const lese = o => { const k = document.createElement('canvas'); k.width = o.width; k.height = o.height; const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(o, 0, 0); return x.getImageData(0, 0, k.width, k.height).data; };
  const roh = lese(c), bild = l => { const g = SP.gradeFor('r', P, l); return g ? lese(SP.grader('mess').apply(c, g, 3)) : null; };
  const voll = bild({ ...look, staerke: 1 }), bisher = bild(ohne), aus = bild({ ...look, staerke: 0 });
  const abst = d => { let s = 0, n = 0; for (let i = 0; i < d.length; i += 4) for (let q = 0; q < 3; q++) { s += Math.abs(d[i + q] - roh[i + q]); n++; } return s / n; };
  let gleich = 0; for (let i = 0; i < voll.length; i++) gleich = Math.max(gleich, Math.abs(voll[i] - bisher[i]));
  const stufen = [0.25, 0.5, 0.75].map(s => {
    const d = bild({ ...look, staerke: s }); let max = 0;
    for (let i = 0; i < d.length; i += 4) for (let q = 0; q < 3; q++) max = Math.max(max, Math.abs(d[i + q] - (roh[i + q] * (1 - s) + voll[i + q] * s)));
    return { s, abst: abst(d), max: +max.toFixed(2) };
  });
  // gespeichert und wieder geöffnet (SP.cleanProject); unsinnige Werte werden „voll“, ein neues Projekt beginnt voll
  const Q = s => { const P2 = SP.newProject(); if (s === undefined) delete P2.look.staerke; else P2.look.staerke = s; return SP.cleanProject(JSON.parse(JSON.stringify(P2))).look.staerke; };
  const gesp = { wert: Q(0.4), null: Q(0), zuviel: Q(7), text: Q('x'), fehlt: Q(undefined), neu: SP.newProject().look.staerke };
  // Ersatzweg ohne WebGL2: Canvas-Filter
  const g = SP.gradeFor('r', P, look);
  return { aus: aus === null, gleich, voll: abst(voll), stufen, gesp, f1: SP.gradeFilter(g), f5: SP.gradeFilter({ ...g, staerke: 0.5 }) };
});
const filterWerte = f => Object.fromEntries([...f.matchAll(/(\w+)\(([-\d.]+)\)/g)].map(m => [m[1], +m[2]]));
const fw1 = filterWerte(regler.f1), fw5 = filterWerte(regler.f5);
const ersatz = ['brightness', 'contrast', 'saturate'].every(k => Math.abs(fw5[k] - (1 + (fw1[k] - 1) * 0.5)) <= 0.002) && Math.abs(fw5.sepia - fw1.sepia * 0.5) <= 0.002 && Object.keys(fw1).length === 4;
check(regler.aus && regler.gleich === 0 && regler.voll >= 8, 'B17 Bildbearbeitung: 0 % ist das Original (der Grader bleibt weg), 100 % Punkt für Punkt wie bisher',
  `volle Bearbeitung im Mittel ${z(regler.voll, 1)} Stufen vom Original, 100 % gegen bisher höchstens ${regler.gleich} Stufen`);
const stf = regler.stufen;
check(stf.every(x => x.max <= 2) && stf[0].abst < stf[1].abst && stf[1].abst < stf[2].abst && stf[2].abst < regler.voll, 'B17 dazwischen liegt jeder Bildpunkt auf der Linie zwischen Original und voller Bearbeitung (höchstens 2 Stufen daneben), mehr Stärke heißt mehr Abstand vom Original',
  stf.map(x => `${x.s * 100} %: ${z(x.abst, 1)} Stufen vom Original, höchstens ${z(x.max, 1)} neben der Linie`).join(' · '));
check(regler.gesp.wert === 0.4 && regler.gesp.null === 0 && regler.gesp.zuviel === 1 && regler.gesp.text === 1 && regler.gesp.fehlt === 1 && regler.gesp.neu === 1, 'B17 Stärke bleibt beim Speichern und Öffnen (alte Projekte und unsinnige Werte: voll)', JSON.stringify(regler.gesp));
check(ersatz, 'B17 Ersatzweg ohne WebGL2 nimmt die Stärke anteilig mit (50 %: jeder Filter halb so weit von „nichts“)', `${regler.f1} → ${regler.f5}`);
// Tempo: die Messung je Video (40 Vorschaubilder wie bei langen Videos)
const ms = Object.values(E).map(x => x.jetzt.ms), tempo = await page.evaluate(() => {
  const SP = window.SP, T = []; for (let i = 0; i < 40; i++) { const c = document.createElement('canvas'); c.width = 54; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#c8bfb4'; g.fillRect(0, 0, 54, 96); g.fillStyle = '#a06e52'; g.beginPath(); g.ellipse(27 + Math.sin(i) * 2, 38, 11, 13, 0, 0, 7); g.fill(); g.fillStyle = '#111'; g.fillRect(4, 70, 46, 26); T.push({ t: i, c }); }
  const A = { id: 'tempo', kind: 'video', dur: 48, thumbs: T }, t1 = performance.now(); SP.autoCorr(A); return performance.now() - t1;
});
check(tempo <= 300, 'Messung je Video schnell genug (40 Vorschaubilder, Chrome ohne Grafikkarte, höchstens 300 ms)', `${tempo.toFixed(0)} ms; bei 24 Bildern im Mittel ${(ms.reduce((s, x) => s + x, 0) / ms.length).toFixed(0)} ms`);
check(!errors.length, 'keine Fehler auf der Seite', errors.slice(0, 3).join(' | '));

// Kontaktbogen zum Nachsehen: oben roh, dann vorher und jetzt (ohne Look), unten jetzt mit Hollywood
const bogen = await page.evaluate(async E => {
  const n = Object.keys(E), c = document.createElement('canvas'); c.width = 135 * n.length; c.height = 240 * 4; const g = c.getContext('2d');
  const lade = u => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = u; });
  for (let i = 0; i < n.length; i++) { const e = E[n[i]]; for (const [y, u] of [[0, e.roh.bild], [1, e.vorher.natur.bild], [2, e.jetzt.natur.bild], [3, e.jetzt.kino.bild]]) g.drawImage(await lade(u), i * 135, y * 240); }
  return c.toDataURL('image/jpeg', 0.82);
}, Object.fromEntries(Object.entries(E).map(([k, v]) => [k, { roh: { bild: v.roh.bild }, vorher: { natur: { bild: v.vorher.natur.bild } }, jetzt: { natur: { bild: v.jetzt.natur.bild }, kino: { bild: v.jetzt.kino.bild } } }])));
fs.writeFileSync(path.join(OUT, 'belichtung.jpg'), Buffer.from(bogen.split(',')[1], 'base64'));
for (const x of Object.values(E)) for (const y of [x.roh, ...['vorher', 'jetzt'].flatMap(k => Object.values(x[k]).filter(v => v && typeof v === 'object' && 'schwarz' in v))]) delete y.bild;
fs.writeFileSync(path.join(OUT, 'belichtung.json'), JSON.stringify({ ...E, regler }, null, 1));
await browser.close(); server.close();
console.log(`  (${((Date.now() - t0) / 1000).toFixed(0)} s; Kontaktbogen tools/smoke/out/belichtung.jpg: roh, vorher, jetzt, jetzt mit Hollywood)`);
console.log(fails.length ? `\n${fails.length} Prüfung(en) nicht bestanden:\n  ` + fails.join('\n  ') : '\nBelichtung: alle Prüfungen bestanden.');
process.exit(fails.length ? 1 : 0);
