// Prüft „Jetzt filmen“ auf einem echten Android (docs/ABNAHME.md, E13): App installieren, mit dem Finger bedienen, in der
// Kamera-App des Geräts aufnehmen und nachsehen, was in Schnittplatz ankommt. Dazu die Wege, die man am Rechner nicht
// nachstellen kann: Kamera ohne Aufnahme geschlossen, Zurück statt des Hakens, Android beendet die App beim Filmen.
//
//   K1  „Jetzt filmen“ → „Kamera öffnen“ öffnet die Kamera-App; die Aufnahme steht danach in Schritt 2 und in der Galerie
//       (DCIM/Camera), mit dem Namen, den Handys vergeben
//   K2  Kamera ohne Aufnahme geschlossen: zurück bei den Tipps, kein leerer Eintrag in der Galerie
//   K3  Android beendet die App, während die Kamera offen ist: Der Start bietet die Aufnahme an, ein Tipp, und sie ist da
//   K4  aufgenommen, dann Zurück statt des Hakens: ebenso
//   K5  die App hat dabei kein Kamera-Recht (und fragt nach keinem)
//   Z5, Z8, Z9  das matte Glas auf dem Gerät: bis zum Rand, beim Rechnen entsteht das Bild, der fertige Clip läuft
//   M5  nur zum Nachsehen, keine Prüfung: welche Auswahl Android in Schritt 2 für „Bilder“ und für „Musik“ öffnet (ganz am Ende)
//
// Aufruf: node tools/geraet/filmen.mjs <app.apk>   (ein Gerät oder Emulator hängt an adb; die App muss eine Debug-Fassung
// sein, nur dann lässt sich in ihre Web-Ansicht schauen)
// Ergebnis: tools/geraet/out/geraet.txt, geraet.json und Bildschirmfotos. Ende mit 75, wenn der Emulator selbst abgestürzt ist
// (dann liegt es nicht an der App; geraet.yml versucht es mit einem anderen Rechenweg für die Grafik noch einmal)
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const APK = process.argv[2], PKG = 'de.schnittplatz.app', OUT = path.join(import.meta.dirname, 'out');
if (!APK || !fs.existsSync(APK)) { console.error('Aufruf: node tools/geraet/filmen.mjs <app.apk>'); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });
const zeilen = [], fails = [], werte = {};
const sag = t => { console.log(t); zeilen.push(t); };
const check = (ok, was, info = '') => { sag(`${ok ? 'OK  ' : 'FEHL'} ${was}${info ? ': ' + info : ''}`); if (!ok) fails.push(was); };
const kurz = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms, was) => { const t = Date.now(); for (;;) { let r = null; try { r = await fn(); } catch { r = null; } if (r) return r; if (Date.now() - t > ms) { sag(`     (Zeit abgelaufen: ${was})`); return null; } await kurz(400); } };

/* ---------- das Gerät ---------- */
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 120000 });
const sh = (befehl, streng = true) => { const r = spawnSync('adb', ['shell', befehl], { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 120000 }); if (streng && r.status !== 0) throw new Error(`adb shell ${befehl}: ${r.stderr || r.stdout}`); return String(r.stdout || '').replace(/\r/g, ''); };
let nr = 0;
const foto = name => { try { fs.writeFileSync(path.join(OUT, `${String(++nr).padStart(2, '0')}-${name}.png`), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20, timeout: 60000 })); } catch (e) { sag('     (kein Bildschirmfoto: ' + e.message.slice(0, 80) + ')'); } };
// Welche App ist vorn?
const vorn = () => { const m = /(?:topResumedActivity|mResumedActivity)[=:].*? ([\w.]+)\/([\w.$]+)/.exec(sh('dumpsys activity activities', false)); return m ? { app: m[1], bild: m[2] } : { app: '', bild: '' }; };
// Alles, was auf dem Bildschirm steht, als Liste (Text, Kennung, Beschreibung, Fläche)
const baum = () => {
  for (let i = 0; i < 4; i++) {
    const r = spawnSync('adb', ['exec-out', 'uiautomator dump /dev/tty'], { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 60000 }), x = String(r.stdout || '');
    if (!x.includes('<hierarchy')) continue;
    return [...x.matchAll(/<node ([^>]*?)\/?>/g)].map(m => { const a = {}; for (const [, k, v] of m[1].matchAll(/([\w-]+)="([^"]*)"/g)) a[k] = v; const b = /\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(a.bounds || ''); return { text: a.text || '', id: a['resource-id'] || '', was: a['content-desc'] || '', art: a.class || '', an: a.clickable === 'true', x: b ? (+b[1] + +b[3]) / 2 : 0, y: b ? (+b[2] + +b[4]) / 2 : 0, l: b ? +b[1] : 0, o: b ? +b[2] : 0 }; });
  }
  return [];
};
const tippen = (x, y) => sh(`input tap ${Math.round(x)} ${Math.round(y)}`);
// „… reagiert nicht“ einer fremden App (auf dem langsamen Emulator etwa der Startbildschirm von Android): warten lassen
const dialogWeg = () => { const w = baum().find(n => /aerr_wait$/.test(n.id)); if (w) { sag('     (Dialog von Android weggetippt)'); tippen(w.x, w.y); return true; } return false; };

/* ---------- in die Web-Ansicht der App schauen (nur Debug-Fassung) ---------- */
let ws = null, seq = 0; const offen = new Map();
async function verbinden() {
  if (ws) { try { ws.close(); } catch { /* schon zu */ } ws = null; }
  return until(async () => {
    const pid = sh(`pidof ${PKG}`, false).trim().split(/\s+/)[0]; if (!pid) return null;
    adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
    const L = await (await fetch('http://127.0.0.1:9333/json')).json(), p = L.find(q => q.type === 'page' && /index\.html/.test(q.url)); if (!p) return null;
    const w = new WebSocket(p.webSocketDebuggerUrl.replace(/\/\/[^/]*\//, '//127.0.0.1:9333/'));
    await new Promise((ok, no) => { w.onopen = ok; w.onerror = () => no(new Error('keine Verbindung')); });
    w.onmessage = e => { const m = JSON.parse(e.data), j = offen.get(m.id); if (j) { offen.delete(m.id); if (m.error) j.no(new Error(m.error.message)); else j.ok(m.result); } };
    w.onclose = () => { for (const j of offen.values()) j.no(new Error('Verbindung zu')); offen.clear(); if (ws === w) ws = null; };
    ws = w; return pid;
  }, 60000, 'Web-Ansicht');
}
const cdp = (method, params = {}) => new Promise((ok, no) => { if (!ws) { no(new Error('nicht verbunden')); return; } const id = ++seq; offen.set(id, { ok, no }); ws.send(JSON.stringify({ id, method, params })); setTimeout(() => { if (offen.delete(id)) no(new Error('keine Antwort: ' + method)); }, 20000); });
const js = async ausdruck => { const r = await cdp('Runtime.evaluate', { expression: ausdruck, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + ((r.exceptionDetails.exception || {}).description || '').slice(0, 200)); return r.result.value; };
const schirm = () => js('window.SP && window.SP.ready ? window.SP.einfach.bildschirm() : ""');
// Wo liegt die Web-Ansicht auf dem Bildschirm (unter der Statusleiste)?
let ecke = null;
const eckeSuchen = () => { const w = baum().find(n => n.art === 'android.webkit.WebView'); if (w) ecke = { l: w.l, o: w.o }; return ecke; };
// Ein Tipp mit dem Finger auf etwas in der Seite: echte Berührung an dessen Stelle auf dem Bildschirm
async function tipp(sel) {
  const r = await js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(), d = devicePixelRatio; return { x: (b.left + b.width / 2) * d, y: (b.top + b.height / 2) * d, text: e.innerText }; })()`);
  if (!r) throw new Error('nicht da: ' + sel);
  tippen((ecke ? ecke.l : 0) + r.x, (ecke ? ecke.o : 0) + r.y); return r.text;
}

/* ---------- die Kamera-App des Geräts ---------- */
const AUSLOESER = n => /shutter_button$/.test(n.id) || (n.an && /shutter|auslöser|start.*record|record.*video/i.test(n.was));
const HAKEN = n => /(done_button|btn_done|shutter_done)$/.test(n.id) || /^(done|fertig|ok)$/i.test(n.was || n.text);
// Fragen beim ersten Öffnen (Standort merken, Tipps) wegtippen, bis der Auslöser da ist
async function kameraBereit() {
  return until(async () => {
    const V = vorn(); if (V.app === PKG || !V.app) return null;
    const B = baum(), a = B.find(AUSLOESER); if (a) return { ...a, app: V.app, bild: V.bild };
    const weg = B.find(n => /^(next|weiter|skip|überspringen|got it|ok|no thanks|nein danke|deny|don.t allow|while using the app|only this time|allow)$/i.test(n.text.trim())); if (weg) tippen(weg.x, weg.y);
    return null;
  }, 60000, 'Auslöser der Kamera');
}
async function aufnehmen(sek) {
  const a = await kameraBereit(); if (!a) return null;
  await kurz(1500); tippen(a.x, a.y); await kurz(sek * 1000); foto('kamera-nimmt-auf'); tippen(a.x, a.y);      // dieselbe Stelle beendet die Aufnahme
  // Auf einem langsamen Rechner überhört die Kamera-App den Tipp auf „Stopp“ und filmt weiter (Lauf 28, zweimal): dann noch einmal tippen, wie man es selbst täte
  let h = null; for (let i = 0; i < 4 && !h; i++) { if (i) { sag(`     (Die Kamera filmt noch, ${i + 1}. Tipp auf „Stopp“)`); tippen(a.x, a.y); } h = await until(() => baum().find(HAKEN), 15000, 'Haken nach der Aufnahme'); } foto('kamera-fertig'); return h ? { ausloeser: a, haken: h } : null;
}
// Was in der Galerie steht: Name, Ordner, Größe, Länge
const galerie = () => sh('content query --uri content://media/external/video/media --projection _display_name:relative_path:_size:duration:owner_package_name', false).split('\n').filter(z => z.startsWith('Row:')).map(z => { const g = k => (new RegExp(`${k}=(.*?)(?:, \\w+=|$)`).exec(z) || [])[1]; return { name: g('_display_name'), ordner: g('relative_path'), groesse: +g('_size') || 0, dauer: +g('duration') || 0, von: g('owner_package_name') }; });

/* ---------- App starten ---------- */
const starten = async () => { sh(`am start -W -n ${PKG}/.MainActivity`); await verbinden(); const da = await until(async () => (await schirm()) === 'start', 90000, 'Startbildschirm'); await kurz(800); if (dialogWeg()) await kurz(1500); eckeSuchen(); return da; };
const zurTipps = async () => { await tipp('#ef-filmen'); if (await until(async () => (await schirm()) === 'filmen', 8000, 'Filmtipps')) return true; if (dialogWeg()) await kurz(1500); await tipp('#ef-filmen'); return until(async () => (await schirm()) === 'filmen', 8000, 'Filmtipps, zweiter Versuch'); };
const lage = () => js(`(() => { const SP = window.SP, P = SP.P, k = P.takes[0], a = k && P.assets[k.asset]; return { schirm: SP.einfach.bildschirm(), takes: P.takes.length, name: a ? a.name : '', dauer: a ? +a.dur.toFixed(2) : 0, w: a ? a.w : 0, h: a ? a.h : 0, ton: !!(a && SP.A.get(k.asset) && SP.A.get(k.asset).audio), projekt: P.name }; })()`);

try {
  sag(`Android ${sh('getprop ro.build.version.release').trim()} (API ${sh('getprop ro.build.version.sdk').trim()}), ${sh('getprop ro.product.model').trim()}`);
  // Als root (nur auf dem Emulator): K3 beendet damit den Prozess der App, wie Android es bei knappem Speicher tut
  spawnSync('adb', ['root'], { timeout: 30000 }); await kurz(3000); adb('wait-for-device');
  adb('install', '-r', '-g', APK);
  // Die Kamera-App soll beim ersten Öffnen nicht erst nach Rechten fragen (das tut sie auf einem Handy, das schon benutzt wird, auch nicht)
  for (const app of ['com.android.camera2', 'com.google.android.GoogleCamera']) for (const r of ['CAMERA', 'RECORD_AUDIO', 'READ_MEDIA_VIDEO', 'READ_MEDIA_IMAGES', 'READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE', 'ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION']) sh(`pm grant ${app} android.permission.${r}`, false);
  sh('logcat -c', false);
  check(await starten(), 'Die App startet auf dem Gerät und zeigt den Start', await js('navigator.userAgent.replace(/.*Chrome\\/([\\d.]+).*/, "WebView $1")'));
  foto('start');
  const S0 = await js(`({ film: !!(window.SPApp && window.SPApp.film), knopf: (document.getElementById('ef-filmen') || {}).innerText || '', breite: innerWidth, hoehe: innerHeight, passt: (r => r.scrollHeight <= r.clientHeight + 1)(document.querySelector('#einfach .ef-rolle')) })`);
  check(S0.film && /Jetzt filmen/.test(S0.knopf) && S0.passt, 'E13 K1 Das Handy hat eine Kamera, also steht „Jetzt filmen“ da; der Start passt ohne Rollen auf den Bildschirm', `${S0.breite} × ${S0.hoehe}`);
  // Z8 auf dem Gerät: Die Seite reicht bis hinter die Systemleisten und weiß, wie hoch sie sind; kein Knopf liegt darunter
  const Z8 = await js(`(() => { const s = getComputedStyle(document.documentElement), o = parseFloat(s.getPropertyValue('--ro')), u = parseFloat(s.getPropertyValue('--ru')), k = [...document.querySelectorAll('#einfach button')].map(b => b.getBoundingClientRect()).filter(r => r.width); return { o, u, oben: Math.min(...k.map(r => r.top)), unten: Math.max(...k.map(r => r.bottom)), hoehe: innerHeight, geraet: Math.round(screen.height) }; })()`); werte.Z8 = Z8;
  check(Z8.o >= 20 && Z8.u >= 10 && Math.abs(Z8.hoehe - Z8.geraet) <= 1 && Z8.oben >= Z8.o && Z8.unten <= Z8.hoehe - Z8.u, 'Z8 Auf dem Gerät: Das Bild reicht bis hinter Statusleiste und Knopfleiste, kein Knopf liegt darunter', `Seite ${Z8.hoehe} von ${Z8.geraet} hoch, Leisten ${Z8.o} und ${Z8.u}, Knöpfe von ${Math.round(Z8.oben)} bis ${Math.round(Z8.unten)}`);

  /* K1: aufnehmen */
  const vorher = galerie().length;
  await zurTipps(); await kurz(500); foto('filmen'); await tipp('#ef-kamera');
  // Acht Sekunden statt vier: Die Kamera des Emulators beginnt oft erst Sekunden nach dem Tipp aufzunehmen (Läufe 13 und 14: 1,6 und 0,8 s)
  const A1 = await aufnehmen(8); werte.kamera = A1 && A1.ausloeser.app;
  if (A1) tippen(A1.haken.x, A1.haken.y);
  const da1 = await until(async () => { const l = await lage(); return l.schirm === 'stil' && l.takes === 1 && l.dauer > 0 ? l : null; }, 60000, 'Aufnahme in Schritt 2');
  // E9 auf dem Gerät: Schritt 2 zeigt das eigene Video in jedem Stil (der Emulator rechnet ohne Grafikkarte, deshalb großzügig)
  const t9 = Date.now(), bilder = da1 ? await until(() => js(`document.getElementById('ef-vor').classList.contains('da') && document.querySelectorAll('#einfach .ef-stil canvas.da').length === 4`), 30000, 'Bilder der Stile') : null; werte.stile = Date.now() - t9;
  await kurz(700); foto('schritt-2'); if (da1) try { adb('pull', `/sdcard/DCIM/Camera/${da1.name}`, path.join(OUT, 'aufnahme.mp4')); } catch { /* dann ohne die Datei */ }
  const hoch = da1 ? await js(`Math.round(Math.min(...[...document.querySelectorAll('#einfach .ef-stil canvas')].map(c => c.getBoundingClientRect().height)))`) : 0;      // auch zu sehen, nicht nur gezeichnet
  check(!!bilder && hoch >= 40, 'E9 Auf dem Gerät: Schritt 2 zeigt die Aufnahme in jedem der vier Stile', `nach ${(werte.stile / 1000).toFixed(1)} s, jedes Bild ${hoch} px hoch`);
  const G1 = galerie(), e1 = G1.find(g => da1 && g.name === da1.name); werte.K1 = { lage: da1, galerie: e1 };
  check(!!da1 && da1.dauer >= 2 && da1.w > 0, 'E13 K1 „Kamera öffnen“ öffnet die Kamera-App des Handys; nach dem Haken steht die Aufnahme in Schritt 2, ohne weiteren Tipp', da1 ? `${werte.kamera}; ${da1.name}, ${da1.dauer} s, ${da1.w} × ${da1.h}, ${da1.ton ? 'mit Ton' : 'ohne Ton'}` : 'nichts angekommen');
  check(!!e1 && G1.length === vorher + 1 && e1.ordner === 'DCIM/Camera/' && e1.groesse > 10000 && /^VID_20\d{6}_\d{6}\.mp4$/.test(e1.name), 'E13 K1 Die Aufnahme liegt genau einmal in der Galerie, im Ordner der Kamera, mit dem üblichen Namen', e1 ? `${e1.ordner}${e1.name}, ${Math.round(e1.groesse / 1024)} KB` : `${G1.length - vorher} neue Einträge`);

  /* K2: Kamera auf, nichts aufgenommen, Zurück */
  sh('input keyevent 4'); await until(async () => (await schirm()) === 'start', 10000, 'zurück zum Start'); await kurz(500);
  await zurTipps(); await tipp('#ef-kamera'); const k2 = await kameraBereit(); await kurz(1000); sh('input keyevent 4');
  const z2 = await until(() => vorn().app === PKG, 20000, 'zurück in der App'); await kurz(2500); foto('nichts-aufgenommen');
  const L2 = await lage(), G2 = galerie(), T2 = await js(`[...document.querySelectorAll('#toasts .toast')].map(t => t.textContent)`); werte.K2 = { L2, neu: G2.length - G1.length, leer: G2.filter(g => !g.groesse).length };
  check(!!k2 && !!z2 && L2.schirm === 'filmen' && G2.length === G1.length && !G2.some(g => !g.groesse) && !T2.length, 'E13 K2 Kamera ohne Aufnahme geschlossen: Es geht bei den Tipps weiter, ohne Meldung und ohne leeren Eintrag in der Galerie', `Bildschirm „${L2.schirm}“, ${G2.length - G1.length} neue Einträge`);

  /* K3: Android beendet die App, während die Kamera offen ist */
  sh('input keyevent 4'); await until(async () => (await schirm()) === 'start', 10000, 'zurück zum Start'); await kurz(500);
  await zurTipps(); await tipp('#ef-kamera'); const k3 = await kameraBereit(), alt = sh(`pidof ${PKG}`, false).trim();
  if (k3) {
    sh(`kill -9 ${alt.split(/\s+/)[0]}`, false); await kurz(1200);
    const tot = sh(`pidof ${PKG}`, false).trim() !== alt;
    const A3 = await aufnehmen(8); if (A3) tippen(A3.haken.x, A3.haken.y);      // wie K1: Die Kamera des Emulators braucht zum Anlaufen; aus vier Sekunden wurden schon 1,94 (Lauf 21)
    await until(() => vorn().app === PKG, 60000, 'App kommt zurück'); await verbinden();
    const S3 = await until(async () => ((await schirm()) === 'start' ? js(`(document.getElementById('ef-aufnahme') || { getAttribute: () => '' }).getAttribute('aria-label') || ''`) : null), 60000, 'Angebot am Start'); await kurz(600); eckeSuchen(); foto('app-war-beendet');
    if (S3) await tipp('#ef-aufnahme');
    const l3 = S3 ? await until(async () => { const l = await lage(); return l.schirm === 'stil' && l.takes === 1 && l.dauer > 0 ? l : null; }, 60000, 'Aufnahme in Schritt 2') : null; await kurz(800); foto('angeboten-und-genommen');
    werte.K3 = { tot, angebot: S3, lage: l3 };
    check(tot && !!A3 && /^Deine Aufnahme von \d\d:\d\d schneiden$/.test(S3 || '') && !!l3 && l3.dauer >= 2, 'E13 K3 Android hat die App beim Filmen beendet: Der Start bietet die Aufnahme an, ein Tipp, und sie steht in Schritt 2', `„${S3 || ''}“${l3 ? `, ${l3.name}, ${l3.dauer} s` : ''}`);
  } else check(false, 'E13 K3 Android hat die App beim Filmen beendet', 'die Kamera ging nicht auf');

  /* K4: aufgenommen, dann Zurück statt des Hakens */
  await kurz(500); sh('input keyevent 4'); await until(async () => (await schirm()) === 'start', 10000, 'zurück zum Start'); await kurz(500);
  const weg = await js(`!document.getElementById('ef-aufnahme')`);
  await zurTipps(); await tipp('#ef-kamera'); const A4 = await aufnehmen(3);
  for (let i = 0; i < 4 && A4 && vorn().app !== PKG; i++) { sh('input keyevent 4'); await kurz(1500); }
  await until(() => vorn().app === PKG, 20000, 'zurück in der App'); await kurz(3000);
  if ((await schirm()) === 'filmen') { sh('input keyevent 4'); await until(async () => (await schirm()) === 'start', 10000, 'Start'); }
  await kurz(600); foto('zurueck-statt-haken'); const S4 = await js(`(document.getElementById('ef-aufnahme') || { getAttribute: () => '' }).getAttribute('aria-label') || ''`), G4 = galerie(); werte.K4 = { angebot: S4, galerie: G4.map(g => g.name + ' ' + g.groesse) };
  check(weg && !!A4 && /^Deine Aufnahme von \d\d:\d\d schneiden$/.test(S4) && !G4.some(g => !g.groesse), 'E13 K4 Aufgenommen, dann Zurück statt des Hakens: Die Aufnahme ist nicht verloren, der Start bietet sie an (und die vorige nicht mehr)', `„${S4}“`);

  /* K5: Rechte */
  const R = sh(`dumpsys package ${PKG}`, false), rechte = [...new Set([...R.matchAll(/android\.permission\.([A-Z_]+)/g)].map(m => m[1]))].sort(); werte.rechte = rechte;
  check(rechte.length > 0 && !rechte.some(r => /CAMERA|RECORD_AUDIO|MEDIA_VIDEO|STORAGE/.test(r)), 'E13 K5 Die App hat dabei kein Recht auf Kamera, Mikrofon oder Speicher', rechte.join(', '));
  /* Z5, Z9: das Beispiel bis zum fertigen Clip, mit dem Rechenwerk des Geräts (die Aufnahmen der Emulator-Kamera haben Ton in AMR,
     den keine Web-Ansicht liest; Handys nehmen AAC) */
  if ((await schirm()) !== 'start') { sh('input keyevent 4'); await until(async () => (await schirm()) === 'start', 10000, 'Start'); }
  const kann = await js(`(async () => { try { const r = await VideoEncoder.isConfigSupported({ codec: 'avc1.640028', width: 1080, height: 1920, bitrate: 8e6, framerate: 30 }); return !!r.supported; } catch (e) { return false; } })()`); werte.encoder = kann;
  await tipp('#ef-beispiel'); await until(async () => (await schirm()) === 'stil', 30000, 'Beispiel'); await until(() => js(`document.getElementById('ef-vor').classList.contains('da')`), 60000, 'Bilder der Stile'); await kurz(800); foto('beispiel-stil');
  await js(`(() => { const t = window.SP.toast; window.__meldungen = []; window.SP.toast = (m, o) => { window.__meldungen.push(String(m)); return t(m, o); }; })()`);
  const tR = Date.now(); await tipp('#ef-los'); await kurz(2500); foto('beispiel-arbeit');
  const W5 = await js(`(() => { const l = document.getElementById('ef-live'), k = document.getElementById('ef-kante'); return l && k ? { clip: l.style.clipPath.slice(0, 20), linie: getComputedStyle(k).transform !== 'none', breit: l.width } : null; })()`);
  let halb = false; const fertig = await until(async () => { const s = await schirm(); if (!halb && s === 'arbeit' && (await js(`(window.SP.einfach.arbeit() || {}).p || 0`)) > 0.85) { halb = true; foto('beispiel-arbeit-spaet'); } return s !== 'arbeit' ? s : null; }, 1200000, 'Beispiel berechnet'); werte.beispiel = { sekunden: Math.round((Date.now() - tR) / 1000), schirm: fertig };
  await kurz(2600); foto('beispiel-fertig');
  const F9 = fertig === 'fertig' ? await js(`(() => { const v = document.querySelector('#einfach video'), s = document.querySelector('#einfach .ef-spieler').getBoundingClientRect(), b = document.querySelector('#einfach .ef-blatt').getBoundingClientRect(); return { t: v ? v.currentTime : 0, w: v ? v.videoWidth : 0, zu: document.querySelector('.ef-laeuft') ? 1 : 0, frei: (Math.min(b.top, s.bottom) - Math.max(0, s.top)) / s.height }; })()`) : null; werte.Z9 = F9;
  // Ist im fertigen Clip wirklich ein Bild zu sehen? Helligkeit an vier Stellen (das Beispiel ist überall hell)
  const E9 = fertig === 'fertig' ? await js(`(async () => {
    const SP = window.SP, c = document.createElement('canvas'), hell = []; c.width = 36; c.height = 64; const x = c.getContext('2d', { willReadFrequently: true }), r = (SP.exportState.res || {}).report || {};
    try {
      const v = document.createElement('video'); v.muted = true; v.src = SP.exportState.url; await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; });
      for (const t of [0.3, 2, 5, 9]) { await SP.seekVideo(v, t); x.fillStyle = '#000'; x.fillRect(0, 0, 36, 64); x.drawImage(v, 0, 0, 36, 64); const d = x.getImageData(0, 20, 36, 24).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; hell.push(Math.round(s / (d.length / 4 * 3))); }
    } catch (e) { hell.push('nicht abspielbar'); }
    return { hell, art: [r.video, r.hw || '', r.realtime ? 'in Echtzeit aufgenommen' : ''].filter(Boolean).join(', ') };
  })()`).catch(e => ({ hell: [String(e.message)] })) : null; werte.bild = E9;
  const M9 = await js(`(window.__meldungen || []).join(' · ')`); werte.meldungen = M9;
  const P9 = await js(`JSON.stringify(window.SP.probeEchtzeit || null)`).catch(() => 'nicht lesbar'); werte.probe = P9;      // was die Probe des Ersatzwegs gezählt hat (D9)
  if (fertig === 'fertig') check(!!W5 && /polygon/.test(W5.clip) && W5.linie && !!F9 && F9.t > 0 && F9.w > 0 && F9.frei >= 0.65 && E9.hell.length === 4 && E9.hell.every(h => h > 60), 'Z5/Z9 Auf dem Gerät: Beim Rechnen des Beispiels steht die Schnittkante im Bild, der fertige Clip läuft von selbst, füllt den Bildschirm und zeigt überall ein Bild', `gerechnet in ${werte.beispiel.sekunden} s, ${F9.w} px breit, läuft bei ${F9.t.toFixed(1)} s, ${Math.round(F9.frei * 100)} % frei, Helligkeit ${E9.hell.join(', ')} von 255; ${E9.art}; Probe ${P9}`);
  else check(!kann && /kann das Video nicht schreiben|kam beim Aufnehmen nicht mit/.test(M9), kann ? 'Z5/Z9 Auf dem Gerät: Das Beispiel wird fertig' : 'D9 Auf einem Gerät, das kein H.264 schreiben kann, sagt die App, woran es liegt, und zeigt keinen leeren oder stehengebliebenen Clip', `Bildschirm „${fertig}“ nach ${werte.beispiel.sekunden} s, Meldung „${M9}“; Probe ${P9}`);
  // Abstürze der App selbst; das Werkzeug zum Tippen (uiautomator) stürzt auf dem Emulator auch einmal für sich ab
  const abst = sh('logcat -d -b crash', false).split(/(?=^.*(?:FATAL EXCEPTION|Fatal signal|\*\*\* \*\*\*))/m).filter(b => new RegExp('Process: ' + PKG.replace(/\./g, '\\.') + '|>>> (?:' + PKG.replace(/\./g, '\\.') + '|\\S*webview)').test(b)).map(b => b.split('\n').slice(0, 6).join(' | '));
  check(!abst.length, 'Kein Absturz der App', abst.join(' | ').slice(0, 400));
} catch (e) {
  foto('fehler'); check(false, 'Der Lauf ging bis zum Ende', String((e && e.stack) || e).slice(0, 600));
  try { sag('     vorn: ' + JSON.stringify(vorn())); sag('     Bildschirm: ' + baum().filter(n => n.text || n.was || n.id).slice(0, 40).map(n => `${n.id.replace(/.*:id\//, '')}|${n.text}|${n.was}`).join(' ; ').slice(0, 1800)); } catch { /* dann ohne */ }
}
const emulatorWeg = fails.length > 0 && !String(spawnSync('sh', ['-c', 'pgrep -f [q]emu-system'], { encoding: 'utf8' }).stdout || '').trim() && /emulator|sdk_/.test(zeilen[0] || '');
if (fails.length) { const r = spawnSync('sh', ['-c', 'pgrep -af qemu-system | cut -c1-120; adb devices; free -m | head -2; dmesg 2>/dev/null | tail -5'], { encoding: 'utf8' }); sag('     Rechner: ' + String(r.stdout || '').replace(/\n/g, ' | ').slice(0, 700)); }
/* ---------- Zum Nachsehen, keine Prüfung (docs/ABNAHME.md, M5): Was öffnet Android in Schritt 2 für „Bilder“ und für „Musik“? ----------
   Steht hinter allen Prüfungen und hinter der Frage, ob der Emulator noch lebt: An ihrem Ergebnis und am Ende des Laufs ändert es
   nichts. Was hier nicht klappt, steht als eingerückte Zeile im Ergebnis. Aus einer Auswahl heraus gibt es „Zurück“ nur, solange
   eine fremde App vorn ist: In Schnittplatz selbst ginge es damit einen Schritt zurück und am Start aus der App hinaus. */
if (!emulatorWeg) try {
  const frist = Date.now() + 180000, wer = V => `${V.app}/${V.bild}`;
  const fremd = () => { const V = vorn(); return V.app && V.app !== PKG ? V : null; };
  const zurApp = async () => { let n = 0; for (; n < 4 && fremd(); n++) { sh('input keyevent 4'); await until(() => vorn().app === PKG, 4000, 'zurück in der App'); } const V = vorn(); if (V.app !== PKG) throw new Error('vorn ist nicht Schnittplatz, sondern ' + wer(V)); return n; };
  const inStil = () => js(`!!(window.SP && window.SP.ready && window.SP.einfach.bildschirm() === 'stil' && window.SP.P.takes.length)`);
  // Der Knopf ist da und nichts liegt darüber (etwa eine Meldung): Erst dann trifft der Finger ihn
  const frei = sel => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!t && e.contains(t); })()`);
  for (const [sel, name] of [['#ef-bilder', 'Bilder'], ['#ef-musik', 'Musik']]) {
    if (Date.now() > frist) throw new Error('dauert zu lange');
    // Antwortet die Web-Ansicht, und ist die App vorn? Ist sie weg (ein Lauf, der vorher abbrach, etwa an der Kamera des Emulators),
    // startet sie neu: Nachgesehen wird trotzdem
    try { await schirm(); await zurApp(); } catch (e) { if (!(await starten())) throw new Error('die App ließ sich nicht neu starten (' + String((e && e.message) || e).slice(0, 80) + ')'); }
    if (!(await inStil())) {             // nach Schritt 2 wie oben: zum Start, dann das Beispiel
      const s = await schirm(); if (!s || s === 'arbeit') throw new Error(`Bildschirm „${s}“: Von dort legte „Zurück“ die App in den Hintergrund`);
      if (s !== 'start') { sh('input keyevent 4'); await until(async () => (await schirm()) === 'start', 10000, 'Start'); await zurApp(); }
      await until(() => frei('#ef-beispiel'), 8000, '„Beispiel ansehen“ frei'); await tipp('#ef-beispiel');
      if (!(await until(inStil, 20000, 'Beispiel in Schritt 2'))) { foto('beispiel-noch-nicht-da'); sag('     Bildschirm: ' + await schirm() + '; ' + await js(`document.getElementById('einfach').innerText.replace(/\\s+/g, ' ').slice(0, 300)`)); if ((await schirm()) === 'start') await tipp('#ef-beispiel'); if (!(await until(inStil, 40000, 'Beispiel in Schritt 2, zweiter Versuch'))) throw new Error('Schritt 2 mit dem Beispiel kam nicht'); }
      await until(() => js(`document.getElementById('ef-vor').classList.contains('da')`), 30000, 'Bilder der Stile');
    }
    let info = 'nicht getippt';
    try {
      if (!(await until(() => frei(sel), 10000, `Knopf „${name}“ frei`))) throw new Error('der Knopf fehlt oder ist verdeckt');
      await tipp(sel); const t0 = Date.now(), V = await until(fremd, 8000, `Auswahl für ${name}`), sek = ((Date.now() - t0) / 1000).toFixed(1);
      await kurz(3000); const W = fremd();      // erst zeichnen lassen; manche Auswahl reicht gleich an eine andere weiter
      info = W ? `vorn ist ${wer(W)}` + (V ? ` nach ${sek} s` : ' erst nach über acht Sekunden') + (V && wer(V) !== wer(W) ? `, zuerst ${wer(V)}` : '') : V ? `${wer(V)} war nach ${sek} s vorn und ist wieder weg` : 'keine andere App kam nach vorn';
      foto('auswahl-' + name.toLowerCase());
      const n = await zurApp(); info += `; ${n} × Zurück, danach Schnittplatz vorn, Bildschirm „${await schirm()}“`;
    } catch (e) { info += '; abgebrochen: ' + String((e && e.message) || e).slice(0, 160); }
    sag(`     Auswahl „${name}“: ${info}`);
  }
  // Ein Foto im Format von iPhone und Galaxy (HEIC): Die Web-Ansicht kann es nicht lesen, die App macht daraus ein JPG (Bilder.java, M8)
  let m8 = 'nicht getippt';
  try {
    adb('push', path.join(import.meta.dirname, 'probe.heic'), '/sdcard/Pictures/probe.heic'); sh('content call --uri content://media --method scan_file --arg /sdcard/Pictures/probe.heic', false); await kurz(1500);
    if (!(await inStil())) throw new Error('nicht in Schritt 2');
    await tipp('#ef-bilder'); if (!(await until(fremd, 8000, 'Auswahl für das HEIC-Foto'))) throw new Error('keine Auswahl'); await kurz(3000);
    const FOTO = n => /^(photo|foto)\b/i.test(n.was) || /icon_thumbnail$/.test(n.id), B = await until(() => { const b = baum(); return b.some(FOTO) ? b : null; }, 15000, 'Fotos in der Auswahl'); foto('auswahl-heic');
    if (!B) throw new Error('kein Foto in der Auswahl: ' + baum().filter(n => n.text || n.was).slice(0, 14).map(n => n.was || n.text).join(' ; '));
    const f = B.find(FOTO); tippen(f.x, f.y); await kurz(1500); foto('auswahl-heic-getippt');
    const dazu = baum().find(n => n.an && /^(add|hinzufügen|done|fertig|select|auswählen)\b/i.test(n.text || n.was)) || baum().find(n => /button_add$/.test(n.id)); if (dazu) tippen(dazu.x, dazu.y);
    const r = await until(() => js(`(() => { const SP = window.SP, L = Object.entries(SP.P.assets).filter(([id, a]) => a.kind === 'image' && !(SP.P.demoAssets || []).includes(id)).map(([id, a]) => { const x = SP.A.get(id) || {}; return [a.name, a.w || x.w || 0, a.h || x.h || 0].join(' '); }); return L.length ? L.join(', ') : ''; })()`), 20000, 'Foto im Projekt');
    m8 = r ? `im Projekt: ${r}` : 'kam nicht an; Meldungen: ' + await js(`(window.__meldungen || []).slice(-3).join(' · ')`); foto('heic-dabei');
  } catch (e) { m8 = 'abgebrochen: ' + String((e && e.message) || e).slice(0, 400); }
  sag(`     HEIC-Foto (M8): ${m8}`); werte.M8 = m8; try { await zurApp(); } catch { /* am Ende des Laufs gleichgültig */ }
} catch (e) { sag('     (Auswahl nicht weiter nachgesehen: ' + String((e && e.message) || e).slice(0, 200) + ')'); }
try { fs.writeFileSync(path.join(OUT, 'logcat.txt'), sh('logcat -d -v time', false).split('\n').filter(z => /Schnittplatz|chromium|AndroidRuntime|ActivityTaskManager|MediaProvider|CAM_|camera2/i.test(z)).slice(-1500).join('\n')); } catch { /* ohne */ }
if (ws) ws.close();
sag(fails.length ? `\n${fails.length} Prüfungen nicht bestanden.` : '\nAlle Prüfungen bestanden.');
fs.writeFileSync(path.join(OUT, 'geraet.txt'), zeilen.join('\n') + '\n'); fs.writeFileSync(path.join(OUT, 'geraet.json'), JSON.stringify({ werte, fails }, null, 1));
process.exit(emulatorWeg ? 75 : fails.length ? 1 : 0);
