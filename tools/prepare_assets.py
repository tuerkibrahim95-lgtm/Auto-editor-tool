#!/usr/bin/env python3
"""Bereitet die Inhalte der Android-App vor.

  android/app/src/main/assets/www/          Seite (für die App angepasst), App-Brücke, Schriften, Lizenzen  -> Basis-Modul
  android/model/src/main/assets/www/asr/    Sprachmodell (Whisper small, ONNX, int8) und ONNX Runtime       -> Asset Pack "model"
                                   asr/vosk/  Wortgrenzen: Vosk (Kaldi als WebAssembly) mit deutschem Modell
  (beide Ordner sind erzeugt und stehen nicht im Git)

Die Quelle bleibt web/schnittplatz.html, genau so, wie sie als Artifact läuft. Die Anpassungen für die
App stehen unten in PATCHES und werden bei jedem Bau neu angewendet. Passt eine Stelle nicht mehr
(weil die Seite geändert wurde), bricht der Bau mit einer klaren Meldung ab.

Die Modelle (Whisper rund 260 MB, Vosk rund 50 MB) werden einmal nach build/model-cache geladen (oder $SP_MODEL_CACHE)
und per Größe und SHA-256 geprüft. Die Quellen sind auf eine feste Revision festgelegt.

  python3 tools/prepare_assets.py             alles
  python3 tools/prepare_assets.py --no-model  nur die Seite, z. B. zum Testen im Browser
"""
import argparse
import base64
import hashlib
import io
import json
import os
import pathlib
import re
import shutil
import struct
import sys
import tarfile
import tempfile
import time
import urllib.request
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
WEB = ROOT / 'web'
BUILD = ROOT / 'build'
APP_OUT = ROOT / 'android' / 'app' / 'src' / 'main' / 'assets' / 'www'
MODEL_OUT = ROOT / 'android' / 'model' / 'src' / 'main' / 'assets' / 'www' / 'asr'
CACHE = pathlib.Path(os.environ.get('SP_MODEL_CACHE') or (BUILD / 'model-cache'))

HF = 'https://huggingface.co/onnx-community/whisper-small/resolve/36050c46d777d46dc4b5f43f6d90574fc38f8732/onnx/'
ORT_NPM = 'https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.22.0.tgz'
VOSK_ZIP = 'vosk-model-small-de-0.15.zip'
VOSK_NPM = 'vosk-browser-0.0.8.tgz'
MODEL = [
    # Datei, Bytes, SHA-256, Quellen (erste, die klappt)
    ('ort-wasm-simd-threaded.wasm', 11210254, '71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4',
     ['https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort-wasm-simd-threaded.wasm',
      ('tgz', ORT_NPM, 'package/dist/ort-wasm-simd-threaded.wasm')]),
    ('encoder_model_quantized.onnx', 92326160, 'a43a83f3c5361cd591cfa7c36f14b43cf7cb22f47a415cc14a8d557be800fa92',
     [HF + 'encoder_model_quantized.onnx']),
    ('decoder_model_merged_quantized.onnx', 156750845, 'ec07c3cbb64172c39791e26ee870a65ac22b458c36722bfe2776b3dbf741e0c9',
     [HF + 'decoder_model_merged_quantized.onnx']),
    # Wortgrenzen (docs/ABNAHME.md, U1 und W1): Vosk hört, wo die Wörter liegen, die Whisper geschrieben hat. Das deutsche
    # Modell (klein, Apache-2.0) unverändert von der Quelle; die WebAssembly-Fassung von Vosk (vosk-browser, Apache-2.0) aus npm.
    (VOSK_ZIP, 46499967, 'b7e53c90b1f0a38456f4cd62b366ecd58803cd97cd42b06438e2c131713d5e43',
     ['https://alphacephei.com/vosk/models/' + VOSK_ZIP]),
    (VOSK_NPM, 2366480, 'fd16fc7e64c935d7a79cf07c8f67d84232b6485376a59144af8a234979a9a4b4',
     ['https://registry.npmjs.org/vosk-browser/-/' + VOSK_NPM]),
]
VOSK_FILES = {VOSK_ZIP, VOSK_NPM}          # werden nicht verlinkt, sondern in asr/vosk/ aufbereitet (build_vosk)
# Gr.fst ist das große Sprachmodell für freies Hören (29 MB). Es wird nur geladen, wenn die App ein langes Video nach guten Stellen
# durchhört (app/clips.js); für die Wortgrenzen bekommt Vosk eine Grammatik (den Text von Whisper) und braucht es nicht.
VOSK_SKIP = set()

# Der Arbeiter von vosk-browser steckt als Base64 in dist/vosk.js. Er wird ausgepackt und an fünf Stellen angepasst.
VOSK_WORKER_PATCHES = [
    ('Vosk: Modell aus den Dateien der App, nur im Arbeitsspeicher',
     '        load(modelUrl) {\n            return __awaiter(this, void 0, void 0, function* () {\n                const storagePath = "/vosk";',
     '''        load(modelUrl, given) {
            // Schnittplatz: Das Modell kommt als einzelne Dateien (asr/vosk/de, Liste in dateien.json), von der Seite übergeben
            // (so lädt in der App nur die Seite selbst) oder hier geladen. Es geht nur in den Arbeitsspeicher: kein Archiv zum
            // Entpacken, keine zweite Kopie in IndexedDB.
            return __awaiter(this, void 0, void 0, function* () {
                // Gr.fst fehlt mit Absicht (VOSK_SKIP); die Meldung von OpenFst darüber ist keine Störung
                this.Vosk = yield LoadVosk({ printErr: m => { if (!/Gr\\.fst/.test(String(m))) console.warn(m); } });
                this.Vosk.SetLogLevel(this.logger.getLogLevel());
                const root = "/modell", names = [];
                let files = given;
                if (!files) {
                    const list = new URL(modelUrl, location.href), res = yield fetch(list);
                    if (!res.ok) throw new Error(`Wortgrenzen: Modell fehlt (${res.status})`);
                    files = [];
                    for (const [name, size] of (yield res.json()).dateien) {
                        const r = yield fetch(new URL(name, list)), b = yield r.arrayBuffer();
                        if (!r.ok || b.byteLength !== size) throw new Error(`Wortgrenzen: ${name} unvollständig (${b.byteLength} von ${size} Bytes)`);
                        files.push([name, b]);
                    }
                }
                for (const [name, buf] of files) {
                    const dirs = (root + "/" + name).split("/").slice(1, -1), data = new Uint8Array(buf);
                    for (let i = 1; i <= dirs.length; i++) { try { this.Vosk.FS.mkdir("/" + dirs.slice(0, i).join("/")); } catch (e) { /* schon da */ } }
                    if (name === "graph/words.txt") this.vocab = new Set(new TextDecoder().decode(data).split("\\n").map(l => l.split(" ")[0]).filter(Boolean));
                    this.Vosk.FS.writeFile(root + "/" + name, data, { canOwn: true });   // ohne Kopie
                    names.push(name);
                }
                files = given = null;
                this.model = new this.Vosk.Model(root);
                for (const name of names) this.Vosk.FS.unlink(root + "/" + name);   // steckt jetzt im Modell
                return { heap: this.Vosk.HEAPU8.length, words: this.vocab ? this.vocab.size : 0 };
            });
        }
        loadArchive(modelUrl) {   // der ursprüngliche Weg (Archiv laden, entpacken, in IndexedDB halten); hier ungenutzt
            return __awaiter(this, void 0, void 0, function* () {
                const storagePath = "/vosk";''', 1),
    ('Vosk: Modell von der Seite annehmen', '                this.load(modelUrl)\n                    .then((result) => {',
     '                this.load(modelUrl, message.files)\n                    .then((result) => {', 1),
    ('Vosk: unbekannte Wörter der Grammatik als [unk]',
     '                    if (grammar) {\n                        recognizer = new this.Vosk.Recognizer(this.model, sampleRate, grammar);',
     '''                    if (grammar) {
                        // Schnittplatz: Wörter, die das Modell nicht kennt, als [unk]. Sonst ließe Vosk sie still weg, und ihre Zeit
                        // fiele den Nachbarn zu.
                        if (this.vocab) grammar = JSON.stringify(JSON.parse(grammar).map(p => p.split(" ").filter(Boolean).map(w => (this.vocab.has(w) ? w : "[unk]")).join(" ")));
                        recognizer = new this.Vosk.Recognizer(this.model, sampleRate, grammar);''', 1),
    ('Vosk: fragen, welche Wörter das Modell kennt',
     '            if (ClientMessage.isTerminateMessage(message)) {\n                this.terminate();\n                return;\n            }\n',
     '''            if (ClientMessage.isTerminateMessage(message)) {
                this.terminate();
                return;
            }
            if (message.action === "vocab") {   // Schnittplatz: welche Wörter kennt das Modell? (Wortgrenzen, zusammengesetzte Wörter)
                ctx.postMessage({ event: "vocab", known: (message.words || []).map(w => !!(this.vocab && this.vocab.has(w))) });
                return;
            }
''', 1),
    ('Vosk: Ton nicht bei jeder Nachricht als Text ausgeben',
     '            this.logger.debug(JSON.stringify(message));',
     '            if (this.logger.getLogLevel() >= 3) this.logger.debug(JSON.stringify(message));   // Schnittplatz: sonst jedes Mal der ganze Ton als Text', 1),
]

# Übergänge (docs/ABNAHME.md, Ü1 bis Ü7): Art je Schnitt einmal je Zeitleiste berechnet. Blitzende Arten höchstens einmal
# je Sekunde (Ü6). SP.transPlan (nur der Messlauf) legt die Art je Schnitt fest, sonst gilt die Einstellung wie bisher.
TRANS_OF = """  // Art des Übergangs in den Abschnitt g, einmal je Zeitleiste berechnet. SP.transPlan (nur der Messlauf): die Art je Schnitt.
  // Blitzende Arten höchstens einmal je Sekunde, dazwischen harter Schnitt: Schutz bei Lichtempfindlichkeit (ITU-R BT.1702-3,
  // WCAG 2.3.1: nicht mehr als drei Blitze in einer Sekunde; docs/ABNAHME.md, Ü6)
  SP.TRANS_FLASH = ['blitz', 'blende', 'licht'];
  SP.TRANS_POST = { blende: 0.16, licht: 0.42 };         // Dauer ab dem Schnitt, sonst SP.TRANS_LEN
  const transMemo = new WeakMap();
  SP.transOf = g => {
    if (!g || g.i === 0 || g.cont) return null;
    const segs = SP.tl.segs; if (segs[g.i] !== g) return null;
    const m = SP.P.motion, plan = SP.transPlan || null, RC = (SP.P.regie && SP.P.regie.cuts) || [], key = `${m.trans}|${m.transAll}|${plan ? plan.join(',') : ''}|${RC.map(c => c.asset + c.s + c.art).join(',')}`;
    let c = transMemo.get(segs);
    if (!c || c.key !== key) {
      const out = new Array(segs.length).fill(null); let cut = 0, last = -Infinity;
      for (const s of segs) {
        if (s.i === 0 || s.cont) continue;
        // Regie per Ansage (app/regie.js): „hier eine Blende“ gilt genau für diesen Schnitt
        const own = !plan && RC.length && window.SP_REGIE ? window.SP_REGIE.uebergang(SP, s) : undefined;
        const t = plan ? plan[cut] : own !== undefined ? own : s.first || m.transAll ? m.trans : null; cut++;
        if (!t || t === 'keiner' || !SP.TRANS[t]) continue;
        if (SP.TRANS_FLASH.includes(t)) { if (s.t0 - last < 1 - 1e-6) continue; last = s.t0; }
        out[s.i] = t;
      }
      c = { key, out }; transMemo.set(segs, c);
    }
    return c.out[g.i];
  };
  // Braucht die Zeitleiste das alte Bild (Überblenden, Schieben, Wisch)?
  SP.slides = () => SP.tl.segs.some(g => SP.TRANS_PREV.includes(SP.transOf(g)));
  // Läuft das alte Bild im Übergang danach weiter (Griff)? Nur, wenn sein eigener Übergang bis zum Schnitt fertig war (Ü3)
  SP.handleOk = g => { const own = SP.transOf(g); return !own || g.t1 - g.t0 >= (SP.TRANS_POST[own] || SP.TRANS_LEN) - 1e-6; };"""

# Griff im Export (Ü3), zwischen den Lesern und dem Durchgang eingefügt
HANDLE_FNS = """    // Griff (docs/ABNAHME.md, Ü3): Im Übergang läuft das alte Bild weiter, aus dem Material hinter seinem Schnitt, wie in
    // Premiere. Der Leser, der es bis zum Schnitt gelesen hat, liest einfach weiter; das neue Bild bekommt einen eigenen.
    // Es steht nur, wenn sein eigener Übergang beim Schnitt noch lief, oder ab dem Ende des Materials (dort das letzte Bild).
    const dropHand = () => {
      if (!hand) return; const h = hand; hand = null;
      if (!readers.has(h.seg.asset) && readers.size < 2) readers.set(h.seg.asset, h.r); else h.r.close();
    };
    const handOver = (g, from, t) => {
      dropHand();
      if (!g || !SP.TRANS_PREV.includes(SP.transOf(g)) || t - g.t0 >= SP.TRANS_LEN) return;
      from = from || SP.tl.segs[g.i - 1];
      if (!from || from === g || (SP.P.multi && (from.asset === SP.P.multi.base || g.asset === SP.P.multi.base)) || !SP.handleOk(from)) return;
      const A = SP.A.get(from.asset); if (!A) return;
      let r = readers.get(from.asset);
      if (r && lastSeg === from) readers.delete(from.asset); else r = A.webcodecs && !A.decodeFailed ? new DecoderReader(A) : new ElementReader(A);
      hand = { seg: from, r, A };
      if (!hc) { hc = document.createElement('canvas'); hc.width = W; hc.height = H; }
    };
    const handFrame = async (g, t) => {
      if (!hand) return null;
      if (t - g.t0 >= SP.TRANS_LEN) { dropHand(); return null; }
      const so = Math.max(hand.seg.b - 0.0005, Math.min(hand.seg.b + (t - g.t0), hand.A.dur - 0.0005));
      let img = null;
      try { img = await hand.r.at(so); } catch (e) { console.info('Griff nicht lesbar, das alte Bild steht:', e && e.message); dropHand(); return null; }
      if (!img) return null;
      return SP.render(hc.getContext('2d', { alpha: false }), W, H, t, () => img, { seg: hand.seg, src: so, layer: true, purpose: 'export' }) ? hc : null;
    };
"""


# (Zweck, alt, neu, wie oft genau)
# Gesang stimmen (18. Dezember 2026): die Tonhöhenkorrektur sucht erst die Töne und stimmt dann je Ton (siehe unten bei PATCHES).
GESANG_ALT = r'''    /* ---------- Tonhöhenkorrektur ---------- */
    // Ziel je 10 ms: nächster Ton der Tonart (mit Trägheit), langsam angesteuert, damit Vibrato und Schleifer leben
    function targets(f0, act, st, o) {
      const harm = o.steps || o.semi, up = (note, steps, mask) => { const d = Math.sign(steps); let k = note, c = Math.abs(steps); while (c > 0) { k += d; if (mask >> (((k + 9) % 12 + 12) % 12) & 1) c--; } return k; };
      let sb = 0, sa = 0, sc = 0; const n = f0.length, shift = new Float32Array(n), raw = new Float32Array(n), mask = o.scale || 4095, tun = o.tuning || 0, near = c => { let b = 0, bd = 1e9; const s = Math.round((c - tun) / 100); for (let k = s - 3; k <= s + 3; k++) { const pc = ((k + 9) % 12 + 12) % 12; if (!(mask >> pc & 1)) continue; const d = Math.abs(k * 100 + tun - c); if (d < bd) { bd = d; b = k * 100 + tun; } } return b; };
      for (let i = 0; i < n; ) {
        if (!f0[i]) { i++; continue; } let j = i; while (j < n && f0[j]) j++; const m = j - i, c = new Float64Array(m); for (let k = 0; k < m; k++) c[k] = 1200 * Math.log2(f0[i + k] / 440);
        const R = o.hard ? 2 : 9, s = new Float64Array(m); for (let k = 0; k < m; k++) { let v = 0, q = 0; for (let t = -R; t <= R; t++) if (k + t >= 0 && k + t < m) { v += c[k + t]; q++; } s[k] = v / q; }
        let cur = near(s[0]), hold = 0; const T = new Float64Array(m); for (let k = 0; k < m; k++) { const w = near(s[k]); if (w !== cur) { const d = Math.abs(s[k] - cur); if (d > 85 || (d > 56 && ++hold > (o.hard ? 2 : 7))) { cur = w; hold = 0; } } else hold = 0; T[k] = cur; }
        for (let k = 0; k < m; k++) { let t = T[k]; if (harm) t = (o.steps ? up(Math.round((t - tun) / 100), o.steps, o.scale && o.scale !== 4095 ? o.scale : 4095) : Math.round((t - tun) / 100) + o.semi) * 100 + tun; let v = (t - (o.hard ? c[k] : s[k])) * (harm ? 1 : o.amount); const d = Math.abs(v); if (!harm && d > 320) v = 0; raw[i + k] = v; }
        const L = o.hard ? 1 : Math.max(2, Math.round((o.speed || 0.06) * 100)); for (let k = 0; k < m; k++) { let v = 0, q = 0; for (let t = -L; t <= L; t++) if (k + t >= 0 && k + t < m) { const w = L + 1 - Math.abs(t); v += raw[i + k + t] * w; q += w; } shift[i + k] = v / q; }
        for (let k = 0; k < m; k++) if (!harm && st[i + k] && act[i + k]) { const e = T[k] - s[k]; if (Math.abs(e) < 160) { sb += Math.abs(e); sa += Math.abs(e - shift[i + k]); sc++; } }
        // Anfang und Ende der Töne nur halb anfassen (Anschleifen, Ausklang)
        if (!o.hard && !harm) { const e = Math.min(6, Math.floor(m / 4)); for (let k = 0; k < e; k++) { shift[i + k] *= 0.35 + 0.65 * k / e; shift[i + m - 1 - k] *= 0.5 + 0.5 * k / e; } }
        i = j;
      }
      if (o.cents) for (let i = 0; i < n; i++) if (f0[i]) shift[i] += o.cents;
      shift.dev = sc ? [sb / sc, sa / sc] : null; return shift;
    }
'''
GESANG_NEU = r'''    /* ---------- Tonhöhenkorrektur ---------- */
    // Ziel je 10 ms. Erst die Töne finden: Viterbi über Halbtöne mit Kosten für jeden Wechsel, auf einer leicht geglätteten
    // Tonhöhe (90 ms). So zerfällt ein schneller Lauf in seine Töne, und ein weites Vibrato springt nicht zum Nachbarton.
    // Dann je Ton: Seine Mitte (Median ohne Anschleifen und Ausklang) rückt zum Zielton, das langsame Wandern darin anteilig;
    // Vibrato, Schleifer und Ausklang bleiben, wie gesungen. Hart (Effekt): jede 10 ms genau aufs Ziel, ohne Vibrato.
    // Die Stärke ist stufenlos (0 bis 1): bis 0,75 rückt die Mitte der Töne immer genauer aufs Ziel (Natürlich 0,4, Pop 0,75),
    // darüber kommt Griff dazu: Vibrato, Schleifer und Übergänge werden anteilig geglättet (0,85: um 40 %), bei 1 ist es der
    // harte Effekt.
    // Zielton: der nächste Halbton. Liegt er außerhalb der Tonart und wurde klar getroffen (höchstens 40 Cent daneben), war
    // er gewollt und bleibt. Nur was fast genau zwischen zwei Halbtönen liegt, entscheidet die Tonart.
    function targets(f0, act, st, o) {
      const harm = o.steps || o.semi, up = (note, steps, mask) => { const d = Math.sign(steps); let k = note, c = Math.abs(steps); while (c > 0) { k += d; if (mask >> (((k + 9) % 12 + 12) % 12) & 1) c--; } return k; };
      const am = Math.max(0, Math.min(1, o.amount || 0)), hard = !!o.hard || am >= 0.999, griff = hard ? 1 : Math.max(0, (am - 0.75) / 0.25);
      const n = f0.length, shift = new Float32Array(n), mask = o.scale || 4095, tun = o.tuning || 0;
      const inS = k => (mask >> (((k + 9) % 12 + 12) % 12)) & 1;
      const ziel = c => { const k = Math.round((c - tun) / 100), e = c - tun - k * 100; if (inS(k) || Math.abs(e) <= 40) return k; const a = e > 0 ? k + 1 : k - 1, b = e > 0 ? k - 1 : k + 1; return inS(a) ? a : inS(b) ? b : k; };
      // Stärke: die Mitte eines Tons schon bei wenig Korrektur fast ganz (Natürlich 0,4 → 78 %, Pop 0,75 → 100 %), das Wandern anteilig
      const q0 = 1 - Math.min(am, 0.75) / 0.75, ac = hard || harm ? 1 : 1 - q0 * q0, ad = hard || harm ? 1 : am;
      let sb = 0, sa = 0, sc = 0;
      for (let i = 0; i < n; ) {
        if (!f0[i]) { i++; continue; } let j = i; while (j < n && f0[j]) j++; const m = j - i; if (m < 5) { i = j; continue; }
        const c = new Float64Array(m); for (let k = 0; k < m; k++) c[k] = 1200 * Math.log2(f0[i + k] / 440);
        // 1. Töne finden. Beobachtung: Median aus 3, dann Mittel über 90 ms (dämpft Vibrato, schnelle Töne bleiben erkennbar)
        const md = new Float64Array(m); for (let k = 0; k < m; k++) { const a = c[Math.max(0, k - 1)], b = c[k], d = c[Math.min(m - 1, k + 1)]; md[k] = Math.max(Math.min(a, b), Math.min(Math.max(a, b), d)); }
        const ob = new Float64Array(m); for (let k = 0; k < m; k++) { let v = 0, q = 0; for (let t = -4; t <= 4; t++) if (k + t >= 0 && k + t < m) { v += md[k + t]; q++; } ob[k] = (v / q - tun) / 100; }
        let lo = Infinity, hi = -Infinity; for (let k = 0; k < m; k++) { lo = Math.min(lo, ob[k]); hi = Math.max(hi, ob[k]); }
        // Gesprochenes im Lied: Eine kurze Silbe (unter 350 ms), deren Tonhöhe nur gleitet (mindestens 60 Cent) und nirgends 80 ms
        // ruhig liegt (höchstens 30 Cent), ist kein Ton. Natürlich und Pop lassen sie, wie sie ist; sonst würde der Satz zur Melodie.
        // Effekt stimmt alles (so klingt der Effekt auch bei Sprechgesang).
        if (!hard && !harm && m < 35 && (hi - lo) * 100 >= 60) {
          let ruhig = false; for (let k = 0; k + 8 <= m && !ruhig; k++) { let u = Infinity, v = -Infinity; for (let q = k; q < k + 8; q++) { u = Math.min(u, md[q]); v = Math.max(v, md[q]); } ruhig = v - u <= 30; }
          if (!ruhig) { i = j; continue; }
        }
        const k0 = Math.floor(lo) - 1, S = Math.min(60, Math.ceil(hi) + 1 - k0 + 1), PEN = hard ? 6 : 9, SG = 2 * 0.33 * 0.33;
        const emit = (k, s) => { const e = Math.min(1.5, Math.abs(ob[k] - (k0 + s))); return e * e / SG; };
        let prev = new Float64Array(S); for (let s = 0; s < S; s++) prev[s] = emit(0, s);
        const bk = new Uint8Array(m * S);
        for (let k = 1; k < m; k++) {
          let bi = 0; for (let s = 1; s < S; s++) if (prev[s] < prev[bi]) bi = s;
          const cur = new Float64Array(S);
          for (let s = 0; s < S; s++) { let v = prev[s], b = s; if (prev[bi] + PEN < v) { v = prev[bi] + PEN; b = bi; } cur[s] = v + emit(k, s); bk[k * S + s] = b; }
          prev = cur;
        }
        const lab = new Int16Array(m); let s = 0; for (let q = 1; q < S; q++) if (prev[q] < prev[s]) s = q;
        for (let k = m - 1; k >= 0; k--) { lab[k] = s; s = bk[k * S + s]; }
        // Abschnitte [Beginn, Ende, Kern von, Kern bis]: Aus dem Kern kommt die Mitte des Tons. Sehr kurze (unter 60 ms) gehören
        // zum Nachbarn, an den sie grenzen
        const seg = []; for (let k = 0; k < m; ) { let e = k; while (e < m && lab[e] === lab[k]) e++; seg.push([k, e, k, e]); k = e; }
        for (let g = 0; g < seg.length && seg.length > 1; ) { const [a, b] = seg[g]; if (b - a >= 6) { g++; continue; } if (g > 0) seg[g - 1][1] = seg[g - 1][3] = b; else seg[g + 1][0] = seg[g + 1][2] = a; seg.splice(g, 1); }
        // Zwei Töne unter einem Halbton: Liegen in einem Abschnitt zwei ruhige Stufen mehr als 55 Cent auseinander (etwa ein C
        // 43 Cent zu tief und danach ein H), wird er dort geteilt; sonst zöge die gemeinsame Mitte einen der beiden zum falschen Ton
        const stufe = (u, v) => { const w = []; for (let k = u; k < v; k++) w.push(md[k]); w.sort((x, y) => x - y); return w[w.length - 1] - w[0] > 30 ? NaN : w[w.length >> 1]; };
        for (let g = 0; g < seg.length; g++) {
          const [a, b] = seg[g]; if (b - a < 30) continue; let best = 0, bk = -1;
          for (let k = a + 12; k <= b - 12; k++) { const d = Math.abs(stufe(k + 4, k + 12) - stufe(k - 12, k - 4)); if (d > 55 && d > best) { best = d; bk = k; } }
          if (bk > 0) { seg.splice(g, 1, [a, bk, a, bk], [bk, b, bk, b]); g--; }
        }
        // Schleifer sind keine Töne: Ein kurzer Abschnitt (unter 150 ms), in dem sich die Tonhöhe fast überall bewegt, gehört zu dem
        // Ton, in den er gleitet (Anschleifen von unten, Abfallen am Ende); sonst würde aus dem Schleifer ein eigener Halbton.
        // Der Kern des Tons bleibt dabei, wie er war: Der Schleifer gehört dazu, aber er sagt nichts über die Mitte. (An echten
        // Stimmen gemessen: Ein kurzer Ton mit einem Schleifer von 300 Cent am Ende bekam sonst die Mitte des Schleifers als Ziel.)
        // Das gilt, solange der Kern mindestens die Hälfte ausmacht; bei einem weiten, langsamen Vibrato, wo fast alles gleitet,
        // zählt wie bisher der ganze Abschnitt.
        for (let g = 0; g < seg.length && seg.length > 1; ) {
          const [a, b] = seg[g]; let mv = 0; for (let k = a; k < b; k++) if (Math.abs(md[Math.min(m - 1, k + 1)] - md[Math.max(0, k - 1)]) >= 8) mv++;
          if (b - a >= 15 || mv < 0.75 * (b - a)) { g++; continue; }
          const dir = Math.sign(ob[b - 1] - ob[a]), nach = g + 1 < seg.length ? Math.sign(ob[seg[g + 1][0]] - ob[b - 1]) : 0, vor = g > 0 ? Math.sign(ob[a] - ob[seg[g - 1][1] - 1]) : 0;
          if (g + 1 < seg.length && (dir === 0 || nach === dir || g === 0)) seg[g + 1][0] = a; else if (g > 0 && (vor === dir || g + 1 === seg.length)) seg[g - 1][1] = b; else { g++; continue; }
          seg.splice(g, 1);
        }
        // Ein gesungener Ton, zwei Ziele (gemessen an echten Stimmen, 23. Dezember 2026): Liegt ein Ton fast genau zwischen zwei
        // Halbtönen und wackelt um die Mitte, setzt zu tief an oder sackt am Ende ab, teilt ihn die Suche in zwei Abschnitte,
        // deren Ziele einen Halbton auseinander liegen, obwohl sich die Stimme kaum bewegt hat (in echtem Gesang etwa alle 9 s).
        // Gestimmt entstünde mitten im Ton ein Halbtonschritt, den niemand gesungen hat. Liegen die gesungenen Mitten zweier
        // Nachbarn höchstens 55 Cent auseinander, ist es ein Ton: ein Abschnitt, ein Ziel. (Ein Halbtonschritt, so eng gesungen,
        // ist selten; ein Ton, der so weit wandert, nicht.)
        const mitte = (a, b) => { const ln = b - a, w = []; for (let k = a + Math.min(12, Math.floor(ln / 4)); k < b - Math.min(6, Math.floor(ln / 7)); k++) w.push(c[k]); w.sort((x, y) => x - y); return w.length ? w[w.length >> 1] : c[a + (ln >> 1)]; };
        const kernMitte = s => ((s[3] - s[2]) * 2 >= s[1] - s[0] ? mitte(s[2], s[3]) : mitte(s[0], s[1]));
        for (let g = 0; g + 1 < seg.length; ) { const A = seg[g], B = seg[g + 1], ma = kernMitte(A), mb = kernMitte(B); if (Math.abs(ziel(ma) - ziel(mb)) === 1 && Math.abs(mb - ma) <= 55) { seg.splice(g, 2, [A[0], B[1], A[2], B[3]]); if (g > 0) g--; } else g++; }
        // Im Zweifel bleibt der Abstand, wie gesungen: Liegen die Mitten zweier Nachbarn 55 bis 75 Cent auseinander und ist einer
        // der beiden kurz (unter 200 ms), ist offen, ob es ein Ton ist (zu tief angesetzt, am Ende abgesackt) oder zwei (ein eng
        // gesungener Halbtonschritt); zwei Musiker hören dort meist einen. Zöge die Korrektur jeden Teil zu seinem Halbton,
        // würde aus 65 Cent ein Halbtonschritt, den so niemand gesungen hat. Darum führt der längere Teil: Er rückt auf sein
        // Ziel, der kürzere geht denselben Weg mit. Zwei lange Teile (beide ab 200 ms) sind zwei Töne. Effekt und Zweitstimme
        // setzen jeden Teil auf seinen Halbton.
        const G = seg.length, M = new Float64Array(G), K = new Int32Array(G), fuehrt = new Int32Array(G).fill(-1);
        for (let g = 0; g < G; g++) { M[g] = kernMitte(seg[g]); K[g] = ziel(M[g]); }
        if (!hard && !harm) for (let g = 0; g + 1 < G; g++) {
          if (Math.abs(K[g + 1] - K[g]) !== 1 || Math.abs(M[g + 1] - M[g]) >= 75 || Math.min(seg[g][1] - seg[g][0], seg[g + 1][1] - seg[g + 1][0]) >= 20) continue;
          if (seg[g][3] - seg[g][2] < seg[g + 1][3] - seg[g + 1][2]) fuehrt[g] = g + 1; else fuehrt[g + 1] = g;
        }
        // 2. je Ton: Mitte, Ziel, Verschiebung der Mitte und des Wanderns
        const vc = new Float64Array(m), dr = new Float64Array(m), lp = new Float64Array(m), T = new Float64Array(m), hc = griff > 0 && !hard ? new Float64Array(m) : null;
        for (let g = 0; g < G; g++) {
          const [a, b] = seg[g], mid = M[g], eigen = K[g] * 100 + tun; let fr = g; for (let q = 0; fuehrt[fr] >= 0 && q < G; q++) fr = fuehrt[fr];
          let t = fr === g ? eigen : mid + K[fr] * 100 + tun - M[fr]; if (harm) t = (o.steps ? up(Math.round((t - tun) / 100), o.steps, o.scale && o.scale !== 4095 ? o.scale : 4095) : Math.round((t - tun) / 100) + o.semi) * 100 + tun;
          let v = (t - mid) * ac; if (!harm && Math.abs(t - mid) > 320) v = 0;
          // Wo die Stimme den Ton am Ende verlässt (Abfallen, raues Ende), folgt ihr das Wandern nicht; sonst zöge die Korrektur den
          // Ausklang zurück auf den Ton. Das Ende des Tons: das letzte Bild, in dem die geglättete Tonhöhe (90 ms) höchstens 35 Cent
          // neben der Mitte liegt. (Am Anfang reicht das Einschwingen von 120 ms; Hall vom Ton davor verschiebt dort den Beginn.)
          let te = b - 1; while (te > a && Math.abs(ob[te] * 100 + tun - mid) > 35) te--;
          // (Wer mitgeht, hat kein eigenes Ziel: Er zählt nicht in die Abweichung, die die App anzeigt.)
          for (let k = a; k < b; k++) { let x = 0, q = 0; for (let u = -9; u <= 9; u++) if (k + u >= a && k + u < b) { x += c[k + u]; q++; } lp[k] = x / q; T[k] = fr === g ? t : NaN; }
          for (let k = a; k < b; k++) {
            if (hard || hc) { let y = 0, r = 0; for (let u = -2; u <= 2; u++) if (k + u >= a && k + u < b) { y += c[k + u]; r++; } if (hard) { vc[k] = t - y / r; continue; } hc[k] = (fr === g ? t : eigen) - y / r; }
            // Wandern erst nach dem Einschwingen (120 ms) und nicht im Ausklang (60 ms, und nicht, wo die Stimme den Ton verlässt)
            const w = Math.min(1, (k - a) / 12, (b - 1 - k) / 6, (te - k) / 6);
            // und nur, wo die Stimme den Ton hält: Ist sie unterwegs (die Tonhöhe über 190 ms gemittelt bewegt sich in 100 ms um
            // mehr als 25 Cent, ab 45 Cent gar nicht mehr), ist das kein Wandern, sondern ein Schleifer oder ein langes Anschleifen.
            // Sonst schöbe die Korrektur dort mit, und am Ende des Anschleifens, wo das Mittel noch hinterherhinkt, schösse der
            // Ton über sein Ziel hinaus (an echten Stimmen gemessen: bis 40 Cent für 50 ms). Vibrato bewegt das Mittel kaum.
            const halt = harm ? 1 : 1 - Math.max(0, Math.min(1, (Math.abs(lp[Math.min(b - 1, k + 5)] - lp[Math.max(a, k - 5)]) - 25) / 20));
            vc[k] = v; dr[k] = (harm ? 1 : Math.abs(t - mid) > 320 ? 0 : ad) * (mid - lp[k]) * Math.max(0, w) * halt;
          }
        }
        // Übergänge: Die Verschiebung der Mitte wechselt weich (± 50 ms), hart sofort
        const L = hard ? 0 : 5;
        for (let k = 0; k < m; k++) { let v = 0, q = 0; for (let t = -L; t <= L; t++) if (k + t >= 0 && k + t < m) { const w = L + 1 - Math.abs(t); v += vc[k + t] * w; q += w; } shift[i + k] = v / q + dr[k]; }
        // Griff (Stärke über 0,75): anteilig die harte Korrektur, die jede 10 ms aufs Ziel setzt
        if (hc) for (let k = 0; k < m; k++) shift[i + k] = shift[i + k] * (1 - griff) + hc[k] * griff;
        // Was es gebracht hat (für die Anzeige): Abstand der Tonhöhe zum Ziel vorher und nachher, beide über 190 ms geglättet
        // (Vibrato zählt nicht als Abstand; sonst stünde beim Effekt, der es glättet, ein Rest, den es nicht gibt)
        if (!harm) for (const [a, b] of seg) for (let k = a; k < b; k++) if (st[i + k] && act[i + k]) { const e = T[k] - lp[k]; if (Math.abs(e) < 160) { let x = 0, q = 0; for (let u = -9; u <= 9; u++) if (k + u >= a && k + u < b) { x += shift[i + k + u]; q++; } sb += Math.abs(e); sa += Math.abs(e - x / q); sc++; } }
        i = j;
      }
      if (o.cents) for (let i = 0; i < n; i++) if (f0[i]) shift[i] += o.cents;
      shift.dev = sc ? [sb / sc, sa / sc] : null; return shift;
    }
'''


PATCHES = [
    # Ton zu Bild (docs/ABNAHME.md, S1): Der Kompressor der Stimme schaut 6 ms voraus. Bei mehreren Spuren glich die Seite das
    # schon aus, bei einer Stimme mit Studio-Ton nicht: Die Stimme kam 6 ms nach dem Bild (gemessen in SP.mixdown, auch am Handy).
    ('Ton: Musik und Geräusche warten auf die Stimme', '    const nodes = [], P = SP.P, voices = new Map(), voice = A => { let c = voices.get(A); if (!c) { c = voiceChain(ctx, out, A); voices.set(A, c); } return c; }; let nextSeg = 0;',
     '    const nodes = [], P = SP.P, voices = new Map(), voice = A => { let c = voices.get(A); if (!c) { c = voiceChain(ctx, out, A); voices.set(A, c); } return c; }; let nextSeg = 0;\n    // Die Stimme läuft durch einen Kompressor, und der schaut 6 ms voraus. Musik und Geräusche warten genauso lange, sonst\n    // kämen sie vor der Stimme; SP.mixdown zieht die Zeit am Ende wieder ab.\n    const lag = SP.mixLat(), late = lag > 0.0005 ? (() => { const d = ctx.createDelay(0.1); d.delayTime.value = lag; d.connect(out); nodes.push(d); return d; })() : out;   // beim Anhalten mit abgebaut', 1),
    ('Ton: Musik wartet auf die Stimme', 's.connect(v); v.connect(eq); eq.connect(out);', 's.connect(v); v.connect(eq); eq.connect(late);', 1),
    ('Ton: Geräusche warten auf die Stimme', 'v.gain.value = e.vol; s.connect(v); v.connect(out); s.start(at + e.t - T); nodes.push(s);', 'v.gain.value = e.vol; s.connect(v); v.connect(late); s.start(at + e.t - T); nodes.push(s);', 1),
    ('Ton: Verzögerung der Mischung bekannt', '  SP.mixdown = async () => {',
     '  // Verzögerung der Mischung: Jeder Kompressor im Browser schaut 6 ms voraus. Mehrere Spuren gleicht SP.multiLat ab; eine\n  // Stimme mit Studio-Ton läuft durch genau einen (voiceChain). Bild, Wortzeiten und Schnitte gelten für den Ton ohne diese Zeit.\n  SP.mixLat = () => SP.P.multi ? (SP.multiLat ? SP.multiLat() : 0) : (SP.P.audio.clean && !SP.audioRaw ? 0.006 : 0);\n  SP.mixdown = async () => {', 1),
    ('Ton: Mischung zieht die Verzögerung ab', '    const len = Math.max(4800, Math.round(SP.tl.dur * 48000)), lat = SP.multiLat ? Math.round(SP.multiLat() * 48000) : 0, oc = new OfflineAudioContext(2, len + lat, 48000);',
     '    const len = Math.max(4800, Math.round(SP.tl.dur * 48000)), lat = Math.round(SP.mixLat() * 48000), oc = new OfflineAudioContext(2, len + lat, 48000);', 1),
    # Opus (Ausweichweg von Chrome unter Linux): Vorlauf nur in dOps, ohne Schnittliste. Dann ist offen, ob ein Spieler die
    # Rede bei 0 oder 6,5 ms beginnen lässt; ffmpeg legt sie auf 6,5 ms. Mit Schnittliste lesen alle gleich.
    ('MP4: Opus-Vorlauf in der Schnittliste', 'const aTotal = aLen.reduce((x, y) => x + y, 0), aDelay = (a && a.delay) || 0;',
     "const aTotal = aLen.reduce((x, y) => x + y, 0), aDelay = ((a && a.delay) || 0) + (a && a.codec === 'opus' ? (() => { const h = a.description ? new Uint8Array(a.description) : null; return h && h.length >= 19 ? new DataView(h.buffer, h.byteOffset).getUint16(10, true) : 312; })() : 0);   // Opus: Vorlauf auch in der Schnittliste, wie es die Einbettung in MP4 vorsieht", 1),
    # Untertitel (docs/ABNAHME.md, U3/U4/U7): Karten im Bild ohne verwaiste Einzelwörter, die .srt-Datei als klassische
    # Untertitel nach Netflix statt einer Kopie der Karten (sonst hinge sie am Stil, bis zu einem Wort je Zeile).
    ('Untertitel im Bild: Phrasen gleichmäßig auf Karten verteilt', '    let cur = null;\n    for (const w of W) {\n      const p = cur && cur.words[cur.words.length - 1], gap = p ? w.t0 - p.t1 : 0;\n      const brk = !cur || cur.words.length >= c.per || gap > 0.55 || (/[.!?…]["“”]?$/.test(p.text) && c.per > 1) || (/[,;:]$/.test(p.text) && cur.words.length >= Math.max(2, c.per - 1)) || cur.len + w.text.length > limit || (w.seg.first && w.seg !== p.seg);\n      if (brk) { cur = { words: [], len: 0, t0: w.t0 }; out.push(cur); }\n      cur.words.push(w); cur.len += w.text.length + 1; cur.t1 = Math.max(cur.t1 || 0, w.t1);\n    }\n',
     '    // Erst Phrasen (Satzende, lange Pause, Komma, anderer Schnitt), dann jede Phrase gleichmäßig auf Karten: höchstens c.per\n    // Wörter wie bisher, aber 4 Wörter werden 2 + 2 statt 3 + 1. Sonst blitzt ein einzelnes Wort am Satzende kurz auf.\n    const phrases = []; let ph = null;\n    for (const w of W) {\n      const p = ph && ph[ph.length - 1], gap = p ? w.t0 - p.t1 : 0;\n      if (!ph || gap > 0.55 || (/[.!?…]["“”]?$/.test(p.text) && c.per > 1) || (/[,;:]$/.test(p.text) && ph.length >= Math.max(2, c.per - 1)) || (w.seg.first && w.seg !== p.seg)) { ph = []; phrases.push(ph); }\n      ph.push(w);\n    }\n    const len = q => q.reduce((a, w) => a + w.text.length + 1, 0);\n    for (const P of phrases) {\n      let k = Math.ceil(P.length / Math.max(1, c.per)), parts;\n      for (;; k++) {                                        // so wenige Karten wie möglich, so gleich voll wie möglich\n        parts = []; let i = 0;\n        for (let j = 0; j < k; j++) { const n = Math.ceil((P.length - i) / (k - j)); parts.push(P.slice(i, i + n)); i += n; }\n        if (k >= P.length || parts.every(q => q.length === 1 || len(q) - 1 <= limit)) break;\n      }\n      for (const q of parts) out.push({ words: q, len: len(q), t0: q[0].t0, t1: Math.max(...q.map(w => w.t1)) });\n    }\n', 1),
    ('Untertitel-Datei: klassische Untertitel nach Netflix', "  SP.toSrt = () => SP.cards().map((c, n) => `${n + 1}\\n${stamp(c.t0)} --> ${stamp(c.end)}\\n${c.words.map(w => w.text).join(' ')}\\n`).join('\\n');",
     '  // Untertitel-Datei: klassische Untertitel nach dem Maßstab von Netflix, unabhängig vom Stil im Bild (im Stil „Ein Wort“ wäre\n  // sonst jedes Wort eine Zeile). Ein Satz je Untertitel, kurze Sätze zusammen, lange an Kommas geteilt; höchstens 2 Zeilen zu\n  // 42 Zeichen, Standzeit 5/6 s bis 7 s, 2 Bilder Abstand, Einsatz am ersten Wort.\n  SP.srtCues = () => {\n    const F = 1 / 30, W = SP.tlWords().filter(w => !w.hide), chars = q => q.reduce((a, w) => a + w.text.length + 1, 0) - 1;\n    const endOf = w => { let q = w.seg.i; while (SP.tl.segs[q + 1] && SP.tl.segs[q + 1].take === w.seg.take) q++; return SP.tl.segs[q] ? SP.tl.segs[q].t1 : SP.tl.dur; };\n    let units = []; let u = null;\n    for (const w of W) {\n      const p = u && u[u.length - 1];\n      if (!u || /[.!?…]["“”]?$/.test(p.text) || w.t0 - p.t1 > 1.2 || (w.seg.first && w.seg !== p.seg)) { u = []; units.push(u); }\n      u.push(w);\n    }\n    const fits = q => chars(q) <= 84 && q[q.length - 1].t1 - q[0].t0 <= 7;\n    const split = q => {                                    // zu lang: am Komma nahe der Mitte teilen, sonst in der Mitte\n      if (fits(q) || q.length < 2) return [q];\n      let best = Math.ceil(q.length / 2), v = 1e9;\n      for (let i = 1; i < q.length; i++) { const c = Math.abs(chars(q.slice(0, i)) - chars(q.slice(i))) - (/[,;:]$/.test(q[i - 1].text) ? 40 : 0); if (c < v) { v = c; best = i; } }\n      return [...split(q.slice(0, best)), ...split(q.slice(best))];\n    };\n    units = units.flatMap(split);\n    const out = [];\n    for (const q of units) {                                // kurze Sätze dürfen sich einen Untertitel teilen\n      const l = out[out.length - 1], j = l && [...l, ...q];\n      if (l && l[l.length - 1].t1 - l[0].t0 < 5 / 6 && q[0].t0 - l[l.length - 1].t1 < 0.5 && q[0].seg.take === l[0].seg.take && fits(j)) out[out.length - 1] = j; else out.push(q);\n    }\n    const cues = out.map(q => ({ words: q, t0: q[0].t0, t1: Math.max(...q.map(w => w.t1)) }));\n    cues.forEach((c, i) => {\n      const n = cues[i + 1], lim = Math.min(endOf(c.words[c.words.length - 1]), n ? n.t0 - 2 * F : Infinity);\n      let end = Math.min(Math.max(c.t1 + 12 * F, c.t0 + 5 / 6), c.t0 + 7);   // Nachlauf bis 12 Bilder nach dem Ton\n      if (n && n.t0 - end < 0.5) end = n.t0 - 2 * F;       // kurze Lücken auf 2 Bilder schließen\n      c.end = Math.max(c.t0 + 0.04, Math.min(end, lim));\n      const t = c.words.map(w => w.text).join(\' \');\n      if (t.length <= 42) c.lines = [t];\n      else { let b = 1, v = 1e9; for (let i = 1; i < c.words.length; i++) { const a = chars(c.words.slice(0, i)), z = chars(c.words.slice(i)); const x = Math.abs(a - z) - (/[,;:.!?…]$/.test(c.words[i - 1].text) ? 12 : 0) + (Math.max(a, z) > 42 ? 1000 : 0); if (x < v) { v = x; b = i; } } c.lines = [c.words.slice(0, b).map(w => w.text).join(\' \'), c.words.slice(b).map(w => w.text).join(\' \')]; }\n    });\n    return cues;\n  };\n  SP.toSrt = () => SP.srtCues().map((c, n) => `${n + 1}\\n${stamp(c.t0)} --> ${stamp(c.end)}\\n${c.lines.join(\'\\n\')}\\n`).join(\'\\n\');', 1),
    # Wortzeiten (docs/ABNAHME.md, U1/U2). Gemessen an drei Vergleichsaufnahmen: Die Wortzuordnung nahm die fürs Schneiden
    # gepolsterten Sprechabschnitte (Satzanfänge im Mittel 55 ms zu früh, Pausen 80 ms zu kurz, Wörter rutschten über
    # Satzpausen) und schätzte die Dauer nur aus Silben. Die Schnitte selbst bleiben bei SP.speechOf.
    ('Wortzeiten: Abschnitte ohne Polster, Dauer aus Lauten und Silben, Dehnung am Phrasenende', '  const weight = w => 0.075 + 0.165 * SP.syll(w) + (/[.!?…]$/.test(w) ? 0.05 : /[,;:]$/.test(w) ? 0.03 : 0);',
     "  // Sprechabschnitte für die Wortzuordnung: dieselben wie zum Schneiden, aber ohne deren Polster. Beginn und Ende liegen am\n  // ersten und letzten hörbaren Ton (gleiche Schwelle wie SP.speechOf); sonst kommen Satzanfänge zu früh und Pausen schrumpfen.\n  SP.wordSpeechOf = A => {\n    if (A._speech.wort) return A._speech.wort;\n    const E = A.env, n = E.length, noise = SP.pct(E, 0.08), loud = SP.pct(E, 0.97), range = loud - noise;\n    const low = SP.clamp(noise + Math.max(6, range * 0.34), loud - 30, loud - 7) - 5, out = [];\n    for (const [a, b] of SP.speechOf(A, 0)) {\n      let i = Math.max(0, Math.round(a * 100)), j = Math.min(n, Math.round(b * 100));\n      while (i < j && !(E[i] > low)) i++;\n      while (j > i && !(E[j - 1] > low)) j--;\n      if (j > i) out.push([i / 100, j / 100]);\n    }\n    return (A._speech.wort = out);\n  };\n  // Dauer eines Worts: je Laut (Buchstaben, Mehrfachzeichen wie „sch“ als einer), je Silbe und je Wort ein Anteil. Vor einem\n  // Satzzeichen wird gedehnt, wie in jeder Sprache am Ende einer Phrase.\n  const sounds = w => w.toLowerCase().replace(/[^a-zäöüßéèàáíóúâêîôûœæ0-9]/g, '').replace(/(sch|ch|ck|ph|th|ie|ei|ai|au|eu|äu|aa|ee|oo)/g, 'x').replace(/[0-9]/g, 'xxxx').length;   // eine Ziffer klingt wie mehrere Laute\n  const weight = w => 0.04 + 0.08 * SP.syll(w) + 0.045 * sounds(w) + (/[.!?…]$/.test(w) ? 0.12 : /[,;:]$/.test(w) ? 0.06 : 0);", 1),
    ('Wortzeiten: Zuordnung auf Abschnitten ohne Polster', '    let sp = A.env ? SP.iv.clip(SP.speechOf(A, 0), a0, b0) : [];', '    let sp = A.env ? SP.iv.clip(SP.wordSpeechOf(A), a0, b0) : [];', 1),
    ('Wortzeiten: letztes Wort vor einer Pause gedehnt', '        const [sa, sb] = sp[j], W = pre[q] - pre[p], warp = A.env ? warpOf(A, sa, sb) : (x => sa + x * (sb - sa));\n        let s = sa;\n        for (let k = p; k < q; k++) {\n          let e = k === q - 1 ? sb : warp((pre[k + 1] - pre[p]) / W);',
     '        const [sa, sb] = sp[j], warp = A.env ? warpOf(A, sa, sb) : (x => sa + x * (sb - sa));\n        // Vor einer Pause dehnt sich das letzte Wort: Es bekommt im Abschnitt mehr Zeit\n        const lp = [0]; for (let k = p; k < q; k++) lp.push(lp[lp.length - 1] + w[k] + (k === q - 1 && q - p > 1 ? 0.08 : 0)); const W = lp[lp.length - 1];\n        let s = sa;\n        for (let k = p; k < q; k++) {\n          let e = k === q - 1 ? sb : warp(lp[k + 1 - p] / W);', 1),
    # Wortgrenzen hören (docs/ABNAHME.md, U1 und W1): Nach Whisper legt Vosk den Text auf die Sprache (web/app/wortgrenzen.js).
    # SP.asrPlace macht aus den Fenstern die Wörter, für das Mitschreiben und für die Werkbank (tools/smoke/wortzeiten.mjs).
    ('Wortgrenzen: Wörter legen an einer Stelle', '  /* ---------- Ablauf ---------- */\n  async function start(assetId, opt = {}) {',
     '  // Wörter auf die Sprache legen: geschätzt (SP.asrWords) und, wo die App das Modell hat, gehört (app/wortgrenzen.js)\n'
     '  SP.asrPlace = async (A, wins, res, pcm, lang, opt = {}) => {\n'
     '    let per = wins.map((w, i) => SP.asrWords(A, w, res[i].segs)); const G = window.SP_WORTGRENZEN;\n'
     '    if (G) { G.error = \'\'; G.last = null; try { per = (await G.place(A, wins, per, pcm, lang, opt)) || per; } catch (e) { if (e && e.name === \'AbortError\') throw e; G.error = String((e && e.message) || e); console.warn(G.error); } }\n'
     '    const words = per.flat().sort((x, y) => x.s - y.s);\n'
     '    for (let i = 1; i < words.length; i++) if (words[i - 1].e > words[i].s) words[i - 1].e = Math.max(words[i - 1].s + 0.04, words[i].s);\n'
     '    return words;\n'
     '  };\n\n'
     '  /* ---------- Ablauf ---------- */\n  async function start(assetId, opt = {}) {', 1),
    ('Wortgrenzen: nach Whisper hören', "      run.step = 'Wörter auf die Sprache legen'; run.p = 0.99; tick();\n      const words = wins.flatMap((w, i) => SP.asrWords(A, w, res[i].segs)).sort((x, y) => x.s - y.s);\n      for (let i = 1; i < words.length; i++) if (words[i - 1].e > words[i].s) words[i - 1].e = Math.max(words[i - 1].s + 0.04, words[i].s);\n",
     "      // Whisper gibt seinen Speicher frei, bevor Vosk die Wortgrenzen hört\n"
     "      const words = await SP.asrPlace(A, wins, res, pcm, opt.lied ? 0 : lang, { signal: ctl.signal, before: () => { R.stop(); run.step = 'Wortgrenzen hören'; run.p = 0.92; tick(); }, onP: p => { run.p = 0.92 + 0.07 * p; tick(); } }); halt();   // Gesang: ungemessen, bleibt geschätzt\n"
     "      run.step = 'Wörter auf die Sprache legen'; run.p = 0.99; tick();\n", 1),
    # Schnitt an gehörten Grenzen (W1): Wörter tragen h (1 Beginn gehört, 2 Ende gehört). Liegt an einer gehörten Grenze keine Pause,
    # schneidet die Seite an der leisesten Stelle höchstens 15 ms neben der Grenze (halber Schritt von Vosk), statt im Umkreis
    # von 50 ms; das traf oft den Verschluss des nächsten Lauts. h bleibt beim Speichern und Laden des Projekts erhalten.
    ('Wortgrenzen: gehört bleibt am Wort', "t: String(w.t).trim().slice(0, 80), ...(w.em ? { em: true } : {}) }));\n    P.wordSrc[assetId] = src;",
     "t: String(w.t).trim().slice(0, 80), ...(w.em ? { em: true } : {}), ...(w.h > 0 && w.h < 4 ? { h: w.h | 0 } : {}) }));\n    P.wordSrc[assetId] = src;", 1),
    ('Wortgrenzen: gehört bleibt im gespeicherten Projekt', '...(w.em === true ? { em: true } : {}), ...(w.hide === true ? { hide: true } : {}) }); }',
     '...(w.em === true ? { em: true } : {}), ...(w.hide === true ? { hide: true } : {}), ...(w.h > 0 && w.h < 4 ? { h: w.h | 0 } : {}) }); }', 1),
    ('Wortgrenzen: gehört in der Wortliste fürs Schneiden', 'out.push({ w, k: k.id, asset: k.asset, t: norm(w.t), raw: w.t, s: w.s, e: w.e, gap, kept: SP.isKept(k, w) });',
     'out.push({ w, k: k.id, asset: k.asset, t: norm(w.t), raw: w.t, s: w.s, e: w.e, h: w.h || 0, gap, kept: SP.isKept(k, w) });', 1),
    ('Wortgrenzen: an gehörter Grenze schneiden', '  function quiet(A, x, y, side, air) {\n    const lo = Math.min(x, y) - 0.05, hi = Math.max(x, y) + 0.05, sp = SP.speechOf(A, 0); let g = null;\n',
     '  function quiet(A, x, y, side, air, heard) {\n    const lo = Math.min(x, y) - 0.05, hi = Math.max(x, y) + 0.05, sp = SP.speechOf(A, 0); let g = null;\n'
     '    if (heard) {                                        // Grenze gehört (app/wortgrenzen.js)\n'
     '      for (let i = 1; i < sp.length; i++) { const a = sp[i - 1][1], b = sp[i][0]; if (b - a >= 0.09 && a < y + 0.03 && b > x - 0.03) { g = [a, b]; break; } }\n'
     # Pause dazwischen: hinein wie sonst, aber nie in ein gehörtes Wort (W5: leise Enden und Anfänge liegen unter der Schwelle)
     '      if (g) return side === \'ende\' ? Math.min(g[1], y, Math.max(g[0], x) + air * 1.15) : Math.max(g[0], x, Math.min(g[1], y) - air);   // Pause genau dazwischen: hinein wie sonst, nie ins gehörte Wort\n'
     '      const B = (x + y) / 2, env = t => { const f = t * 100, i = Math.floor(f), r = f - i; return A.env[i] * (1 - r) + A.env[i + 1] * r; };\n'
     '      let best = B, v = Infinity; for (let t = B - 0.015; t <= B + 0.0151; t += 0.005) { const e = env(t); if (isFinite(e) && e < v - 1e-9) { v = e; best = t; } }\n'
     '      return best;\n'
     '    }\n', 1),
    ('Wortgrenzen: Schnitt weiß, ob die Grenze gehört ist',
     "let s = p ? (A && A.env ? quiet(A, p.e, W[r.a].s, 'ende', air) : (p.e + W[r.a].s) / 2) : k.a0, e = n ? (A && A.env ? quiet(A, W[r.b].e, n.s, 'anfang', air) : (W[r.b].e + n.s) / 2) : k.b0;",
     "let s = p ? (A && A.env ? quiet(A, p.e, W[r.a].s, 'ende', air, (p.h & 2) && (W[r.a].h & 1)) : (p.e + W[r.a].s) / 2) : k.a0, e = n ? (A && A.env ? quiet(A, W[r.b].e, n.s, 'anfang', air, (W[r.b].h & 2) && (n.h & 1)) : (W[r.b].e + n.s) / 2) : k.b0;", 1),
    ('Wortgrenzen: eigenen Text nachhören', "    const W = SP.alignText(A, text, isFinite(a0) ? a0 : 0, isFinite(b0) ? b0 : A.dur);\n    if (W.length) SP.setWords(assetId, W, 'text');\n",
     "    const W = SP.alignText(A, text, isFinite(a0) ? a0 : 0, isFinite(b0) ? b0 : A.dur);\n    if (W.length) SP.setWords(assetId, W, 'text');\n"
     "    if (W.length && window.SP_WORTGRENZEN) window.SP_WORTGRENZEN.later(assetId);   // Vosk hört im Hintergrund nach (app/wortgrenzen.js)\n", 1),
    ('Wortgrenzen: Hinweis, wenn sie nur geschätzt sind',
     "if (!opt.quiet) SP.toast(`${SP.plural(words.length, 'Wort', 'Wörter')} mitgeschrieben.`, { action: { label: 'Rückgängig', fn: SP.undo } });",
     "if (!opt.quiet) SP.toast(`${SP.plural(words.length, 'Wort', 'Wörter')} mitgeschrieben.${window.SP_WORTGRENZEN && window.SP_WORTGRENZEN.error ? ' Die Wortgrenzen sind nur geschätzt.' : ''}`, { action: { label: 'Rückgängig', fn: SP.undo } });", 1),
    ('Selbsttest: Wortgrenzen (Vosk lädt und hört)', "    await run('Projekt merken', async () => {",
     "    if (window.SP_WORTGRENZEN) await run('Wortgrenzen (Vosk)', () => window.SP_WORTGRENZEN.check());\n    await run('Projekt merken', async () => {", 1),
    ('Wortgrenzen: Liedtext bleibt geschätzt', 'const ok = await SP.asr.start(k.asset, { quiet: true });',
     'const ok = await SP.asr.start(k.asset, { quiet: true, lied: true });', 1),
    ('Wortgrenzen: geänderter Text behält die gehörten Außenkanten',
     "    W.splice(a, b - a + 1, ...neu);\n  });",
     "    if (neu.length) { if (W[a].h & 1) neu[0].h = 1; if (W[b].h & 2) neu[neu.length - 1].h = (neu[neu.length - 1].h || 0) | 2; }   // innen neu verteilt, außen gehört\n    W.splice(a, b - a + 1, ...neu);\n  });", 1),
    ('Wortgrenzen: Platz im Fortschritt', 'run.p = 0.32 + 0.66 * (doneSec / total);', 'run.p = 0.32 + 0.6 * (doneSec / total);', 1),
    ('Wortgrenzen: im Bericht des Laufs', 'hearMs: T.end - T.ready, sec: total, res, lang };',
     'hearMs: T.end - T.ready, sec: total, res, lang, grenzen: window.SP_WORTGRENZEN ? { ...(window.SP_WORTGRENZEN.last || {}), error: window.SP_WORTGRENZEN.error } : null };', 1),
    ('Wortzeiten: Satzgrenzen an den echten Pausen', '    const gaps = []; for (let k = 1; k < win.sp.length; k++) { const w = win.sp[k][0] - win.sp[k - 1][1]; if (w >= 0.28 && win.sp[k][0] > win.x0 && win.sp[k - 1][1] < win.x1) { const m = (win.sp[k - 1][1] + win.sp[k][0]) / 2,',
     '    const wsp = A.env ? SP.wordSpeechOf(A) : win.sp, gaps = []; for (let k = 1; k < wsp.length; k++) { const w = wsp[k][0] - wsp[k - 1][1]; if (w >= 0.28 && wsp[k][0] > win.x0 && wsp[k - 1][1] < win.x1) { const m = (wsp[k - 1][1] + wsp[k][0]) / 2,', 1),
    # Untertitel-Datei: Millisekunden und Sekunden getrennt gerundet ließ 12,9996 s als 00:00:12,000 stehen, eine Sekunde zu früh
    ('Untertitel-Datei: Zeitstempel aus ganzen Millisekunden',
     "const stamp = t => { const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = Math.floor(t) % 60, ms = Math.round((t % 1) * 1000) % 1000, p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(h)}:${p(m)}:${p(s)},${p(ms, 3)}`; };",
     "const stamp = t => { const T = Math.max(0, Math.round(t * 1000)), h = Math.floor(T / 3600000), m = Math.floor(T / 60000) % 60, s = Math.floor(T / 1000) % 60, ms = T % 1000, p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(h)}:${p(m)}:${p(s)},${p(ms, 3)}`; };", 1),
    ('Schriften aus der App statt von Google',
     re.compile(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com/[^"]*">'),
     '<link rel="stylesheet" href="fonts/fonts.css">', 1),
    ('Hintergrund, App-Brücke, Wortgrenzen, Regie per Ansage und einfacher Modus vor allen Skripten laden',
     '<script>window.SP_DEMO=', '<script src="app/hintergrund.js"></script>\n<script src="app/bridge.js"></script>\n<script src="app/wortgrenzen.js"></script>\n'
     '<script src="app/regie.js"></script>\n<script src="app/erklaerungen.js"></script>\n<script src="app/mattscheibe.js"></script>\n<script src="app/blick.js"></script>\n<script src="app/clips.js"></script>\n<script src="app/einfach.js"></script>\n<script>window.SP_DEMO=', 1),
    ('Fehlermeldungen für den eigenen Claude-Schlüssel',
     'const MSG = { not_granted:',
     "const MSG = { bad_key: 'Der Claude-Schlüssel wurde abgelehnt. Trag ihn über das Zahnrad oben neu ein.', "
     "no_credit: 'Das Guthaben deines Claude-Schlüssels ist aufgebraucht.', "
     "bad_model: 'Dieses Claude-Modell ist nicht verfügbar. Wähl über das Zahnrad oben ein anderes.', "
     "not_granted:", 1),
    ('Kosten laufen über den eigenen Schlüssel (Vorschläge)',
     'Das zählt zu deiner Claude-Nutzung.', 'Das läuft über deinen Claude-API-Schlüssel.', 1),
    ('Kosten laufen über den eigenen Schlüssel (Automatik)',
     'Zählt zu deiner Claude-Nutzung.', 'Läuft über deinen Claude-API-Schlüssel.', 1),
    ('Selbsttest: wohin gesichert wird',
     "return d ? 'über Claude' :", "return d ? (d.app ? 'in Filme, Bilder, Downloads' : 'über Claude') :", 1),
    ('Bericht: App statt Claude',
     "${window.claude ? 'in Claude' : 'eigenständig'}",
     "${window.SPApp ? 'Android-App ' + (window.SPApp.info.version || '') : window.claude ? 'in Claude' : 'eigenständig'}", 1),
    ('Modell liegt in der App: keine zweite Kopie im Speicher der WebView (lesen)',
     'try { const c = await dbGet(KEY + name);', 'if (!window.SPApp) try { const c = await dbGet(KEY + name);', 1),
    ('Modell liegt in der App: keine zweite Kopie im Speicher der WebView (schreiben)',
     'try { await dbPut(KEY + name, blob); }', 'if (!window.SPApp) try { await dbPut(KEY + name, blob); }', 1),
    ('Modell gilt in der App als vorhanden',
     'SP.asrCached = async () => { try {', 'SP.asrCached = async () => { if (window.SPApp) return (R.cached = true); try {', 1),
    # Arbeitsspeicher beim Mitschreiben: Am Handy läuft genau ein Arbeiter. Er bekommt das Modell selbst (übergeben, nicht
    # kopiert), und das Modell geht beim Laden nicht erst als Blob durch den Browser-Prozess. Jede Kopie sind rund 260 MB.
    ('Modell ohne Umweg über einen Blob zusammensetzen',
     'const blob = new Blob(list); buf = await blob.arrayBuffer(); out[name] = buf;',
     'let blob = null; if (window.SPApp) { const t = new Uint8Array(list.reduce((a, v) => a + v.length, 0)); let o = 0; '
     'for (const v of list) { t.set(v, o); o += v.length; } buf = t.buffer; } else { blob = new Blob(list); buf = await blob.arrayBuffer(); } out[name] = buf;', 1),
    ('Arbeiter: Modell übergeben (1), bei nur einem Arbeiter ohne Kopie',
     'function spawn(model) {', 'function spawn(model, give) {', 1),
    ('Arbeiter: Modell übergeben (2)',
     "w.postMessage({ type: 'init', wasm: model.wasm.slice(0), encoder: model.encoder.slice(0), decoder: model.decoder.slice(0), vocab: model.vocab, gen: model.gen });",
     "{ const cp = b => (give ? b : b.slice(0)), m = { type: 'init', wasm: cp(model.wasm), encoder: cp(model.encoder), decoder: cp(model.decoder), vocab: model.vocab, gen: model.gen }; w.postMessage(m, [m.wasm, m.encoder, m.decoder]); }", 1),
    ('Arbeiter: Modell übergeben (3)',
     'R.workers = [spawn(model)]; await R.workers[0].ready;', 'R.workers = [spawn(model, want === 1)]; await R.workers[0].ready;', 1),
    ('Hinweis: Modell ist schon in der App',
     'Das Mitschreiben läuft auf diesem Gerät. Beim ersten Mal wird dafür einmalig das Sprachmodell geladen.',
     'Das Mitschreiben läuft auf diesem Gerät, das Sprachmodell ist in der App.', 1),
    ('Fehlendes Modell in der App erklären',
     'In dieser Ansicht ist das Sprachmodell nicht dabei.',
     'Das Sprachmodell fehlt in dieser Installation. Installiere die App neu.', 1),
    # Meldungen, die im Browser „Nimm Chrome“ sagen, in der App aber die WebView meinen
    ('Meldungen: WebView statt Chrome', 'Nimm Chrome oder Edge.', 'Aktualisiere „Android System WebView“ im Play Store.', 5),
    ('Meldungen: WebView statt Chrome (Spracherkennung)', 'Öffne die Seite in Chrome oder Edge.', 'Aktualisiere „Android System WebView“ im Play Store.', 1),
    ('Meldungen: Gerät statt Browser (1)', 'Dieser Browser kann', 'Dieses Gerät kann', 5),
    ('Meldungen: Gerät statt Browser (2)', 'dieser Browser', 'dieses Gerät', 4),
    ('Meldungen: App statt Browser', 'Der Browser kann', 'Die App kann', 3),
    ('Meldung: Datei ließ sich nicht anlegen',
     'Diese App kann keine Dateien sichern. Öffne die Seite im Browser oder am Computer.',
     'Die Datei ließ sich nicht anlegen. Ist der Speicher des Handys voll?', 1),
    ('Meldung: Start statt Neuladen', 'Nach dem Neuladen musst du', 'Nach dem nächsten Start musst du', 1),
    # Die App arbeitet im Hintergrund weiter (docs/ABNAHME.md, G1): Der Hinweis sagt das, statt ums Offenlassen zu bitten
    ('Meldung: Die App arbeitet im Hintergrund weiter', 'Lass die Seite im Vordergrund, dann geht es am schnellsten.',
     'Du kannst die App verlassen oder das Handy sperren. Schnittplatz arbeitet weiter und meldet sich.', 2),
    ('Meldung: Modell liegt in der App, nicht im Netz',
     'Das Sprachmodell ließ sich nicht laden. Prüf die Internetverbindung.',
     'Das Sprachmodell ließ sich nicht laden. Schließe andere Apps und versuch es noch einmal.', 1),
    # In Claude lassen sich nur .txt sichern, am Handy ist Umbenennen mühsam: Die App sichert gleich als .srt.
    ('Untertitel als .srt sichern (Name)', "'-untertitel.txt'", "'-untertitel.srt'", 2),
    ('Untertitel als .srt sichern (Hinweis)',
     'Gesichert. In .srt umbenennen, dann versteht es jedes Programm.', 'Untertitel gesichert.', 2),
    ('Meldung: Regie ohne Claude-Schlüssel',
     'Claude ist nicht freigegeben, die Regie lief ohne.', 'Claude ist nicht verbunden, die Regie lief ohne.', 2),
    # Übergänge (docs/ABNAHME.md, Ü1 bis Ü7). Der Messlauf legt die Art je Schnitt fest (SP.transPlan), sonst gilt die Einstellung.
    ('Übergänge: Art je Schnitt, einmal je Zeitleiste berechnet, Blitze mit Abstand',
     "  SP.transOf = g => { const m = SP.P.motion; if (!g || g.i === 0 || m.trans === 'keiner' || g.cont) return null; return g.first || m.transAll ? m.trans : null; };",
     TRANS_OF, 1),
    ('Übergänge: Hinweis zum Abstand der Blitze',
     "h('p', { class: 'hint' }, 'Übergänge gibt es zwischen zwei Videos. Mit dem Schalter oben auch an jedem Schnitt.')));",
     "h('p', { class: 'hint' }, 'Übergänge gibt es zwischen zwei Videos. Mit dem Schalter oben auch an jedem Schnitt.'), "
     "SP.TRANS_FLASH.includes(m.trans) && h('p', { class: 'hint' }, 'Höchstens einmal je Sekunde, dazwischen bleibt der Schnitt hart. "
     "Das schützt alle, die auf Lichtblitze empfindlich reagieren.')));", 1),
    ('Übergänge: altes Bild nach der Art an den Schnitten (Export)',
     '    const slide = SP.TRANS_PREV.includes(SP.P.motion.trans); let kA = null, kB = null, prev = null, lastSeg = null;',
     '    const slide = SP.slides(); let kA = null, kB = null, prev = null, lastSeg = null, hand = null, hc = null;', 1),
    ('Übergänge: altes Bild nach der Art an den Schnitten (Vorschau)',
     'slide = SP.TRANS_PREV.includes(SP.P.motion.trans), g = slide ? SP.segAt(t) : null;',
     'slide = SP.slides(), g = slide ? SP.segAt(t) : null;', 1),
    ('Übergänge: Griff, höchstens zwei Leser zugleich',
     '        for (const [id, x] of readers) if (readers.size >= 2) { x.close(); readers.delete(id); break; }',
     '        for (const [id, x] of readers) if (readers.size >= (hand ? 1 : 2)) { x.close(); readers.delete(id); break; }', 1),
    ('Übergänge: Griff, Leser und Bild',
     '    // Mehrspur: je Spur ein eigener Leser; scheitert einer an der Zahl der Decoder, übernimmt das Video-Element\n',
     HANDLE_FNS + '    // Mehrspur: je Spur ein eigener Leser; scheitert einer an der Zahl der Decoder, übernimmt das Video-Element\n', 1),
    ('Übergänge: Griff, neu je Durchgang',
     '      vChunks = []; vDesc = null; vColor = null; probes = []; err = null; prev = null; lastSeg = null; venc = makeEnc(); venc.configure(cfg);',
     '      vChunks = []; vDesc = null; vColor = null; probes = []; err = null; prev = null; lastSeg = null; dropHand(); venc = makeEnc(); venc.configure(cfg);', 1),
    ('Übergänge: Griff übernehmen, bevor das neue Bild gelesen wird',
     '        const t = (F0 + i) / fps, g = SP.segAt(t + 1e-6), s = SP.clamp(g.a + (t - g.t0), g.a, g.b);\n',
     '        const t = (F0 + i) / fps, g = SP.segAt(t + 1e-6), s = SP.clamp(g.a + (t - g.t0), g.a, g.b);\n'
     '        if (slide && g !== lastSeg) handOver(g, lastSeg, t);\n', 1),
    ('Übergänge: Griff zeichnen',
     "        lastSeg = g;\n        SP.render(ctx, W, H, t, () => img, { prev, keep: slide ? kA : null, purpose: 'export', getTrack: k => (tm && tm.get(k.id)) || null });",
     "        lastSeg = g;\n        const shown = slide ? (await handFrame(g, t)) || prev : prev;\n"
     "        SP.render(ctx, W, H, t, () => img, { prev: shown, keep: slide ? kA : null, purpose: 'export', getTrack: k => (tm && tm.get(k.id)) || null });", 1),
    ('Übergänge: Griff schließen (zweiter Durchgang)',
     "useSoft = true; if (venc && venc.state !== 'closed') venc.close(); for (const r of readers.values()) r.close(); readers.clear();",
     "useSoft = true; if (venc && venc.state !== 'closed') venc.close(); dropHand(); for (const r of readers.values()) r.close(); readers.clear();", 1),
    ('Übergänge: Griff schließen (Ende)',
     '      for (const r of readers.values()) r.close(); for (const r of tRead.values()) r.close();',
     '      dropHand(); for (const r of readers.values()) r.close(); for (const r of tRead.values()) r.close();', 1),
    ('Übergänge: Bild eines bestimmten Abschnitts zeichnen (Griff)',
     '    const P = SP.P, g = SP.segAt(t);\n',
     '    const P = SP.P, g = opt.seg || SP.segAt(t);           // opt.seg, opt.src: dieser Abschnitt an dieser Quellzeit (Griff)\n', 1),
    ('Übergänge: Quellzeit des Griffs',
     '    const s = SP.clamp(g.a + (t - g.t0), g.a, g.b - 0.0005), lied = P.multi && g.asset === P.multi.base,',
     '    const s = opt.seg ? opt.src : SP.clamp(g.a + (t - g.t0), g.a, g.b - 0.0005), lied = P.multi && g.asset === P.multi.base,', 1),
    ('Übergänge: nur die Bildebene (Griff)',
     '    if (opt.bare) return !!S || multiOk;',
     '    if (opt.bare || opt.layer) return !!S || multiOk;   // layer: Bildebene wie für keep, ohne Einblendungen', 1),
    ('Übergänge: Schieben und Wisch nur mit altem Bild, Wisch ohne Lücke',
     """      if (tr === 'schieben' && p < 1) {
        const e = SP.ease.inOut(p); if (opt.prev) ctx.drawImage(opt.prev, -W * e, 0, W, H);
        ctx.translate(W * (1 - e), 0); paint();
      } else if (tr === 'ueber' && p < 1 && opt.prev) { ctx.drawImage(opt.prev, 0, 0, W, H); ctx.globalAlpha = SP.ease.inOut(p); paint(); }
      else if (tr === 'wisch' && p < 1) {
        // schneller Schwenk: altes Bild fliegt hinaus, neues herein, Bewegungsspur aus versetzten Kopien
        const e = SP.ease.inOut(p), v = Math.sin(Math.PI * p) * W * 0.2, n = 7;
        for (let i = 0; i < n; i++) { const off = ((i / (n - 1)) - 0.5) * v; ctx.globalAlpha = 1 / (i + 1); if (opt.prev && p < 0.62) ctx.drawImage(opt.prev, -W * e + off, 0, W, H); ctx.save(); ctx.translate(W * (1 - e) + off, 0); if (cooked) ctx.drawImage(cooked, 0, 0, W, H); else paint(); ctx.restore(); }
      } else paint();""",
     """      // Ohne altes Bild (Vorschau angehalten) gibt es keinen Übergang zu zeigen: dann das neue Bild, nie der leere Grund
      if (tr === 'schieben' && p < 1 && opt.prev) {
        const e = SP.ease.inOut(p); ctx.drawImage(opt.prev, -W * e, 0, W, H);
        ctx.translate(W * (1 - e), 0); paint();
      } else if (tr === 'ueber' && p < 1 && opt.prev) { ctx.drawImage(opt.prev, 0, 0, W, H); ctx.globalAlpha = SP.ease.inOut(p); paint(); }
      else if (tr === 'wisch' && p < 1 && opt.prev) {
        // schneller Schwenk: altes Bild fliegt hinaus, neues herein. Erst beide deckend an ihrem Platz, damit nie der Grund
        // durchscheint (docs/ABNAHME.md, Ü5), darüber die Bewegungsspur aus versetzten Kopien, alle gleich stark
        const e = SP.ease.inOut(p), v = Math.sin(Math.PI * p) * W * 0.2, n = 7, img = () => { if (cooked) ctx.drawImage(cooked, 0, 0, W, H); else paint(); };
        ctx.drawImage(opt.prev, -W * e, 0, W, H); ctx.save(); ctx.translate(W * (1 - e), 0); img(); ctx.restore();
        for (let i = 0; i < n; i++) { const off = ((i / (n - 1)) - 0.5) * v; ctx.globalAlpha = 1 / (i + 2); ctx.drawImage(opt.prev, -W * e + off, 0, W, H); ctx.save(); ctx.translate(W * (1 - e) + off, 0); img(); ctx.restore(); }
      } else paint();""", 1),
    # Ton am Schnitt (Ü7): Ein neuer Verstärker steht auf 1, bis sein erster Zeitpunkt kommt. Liegt der Schnitt durch
    # Rundung einen Hauch nach dem Abtastwert, mit dem die Quelle anfängt, geht dieser eine Wert mit voller Lautstärke
    # durch: Knacken bis −14 dBFS über 4 kHz, an etwa jedem zweiten Schnitt. Gefunden mit dem Übergangsmuster.
    ('Ton am Schnitt: Abschnitt beginnt stumm',
     '      v.gain.setValueAtTime(0.0001, when); v.gain.linearRampToValueAtTime(vol, when + F);',
     '      v.gain.value = 0;                                   // bis zum ersten Zeitpunkt stumm, sonst knackt es (Ü7)\n'
     '      v.gain.setValueAtTime(0.0001, when); v.gain.linearRampToValueAtTime(vol, when + F);', 1),
    ('Ton am Schnitt: Stück einer Spur beginnt stumm',
     'g.gain.setValueAtTime(0.0001, when); g.gain.linearRampToValueAtTime(1, when + F);',
     'g.gain.value = 0; g.gain.setValueAtTime(0.0001, when); g.gain.linearRampToValueAtTime(1, when + F);', 1),
    ('Ton am Schnitt: Musik beginnt mit ihrem eigenen Pegel',
     '        v.gain.setValueAtTime(val(T), at);',
     '        v.gain.value = val(T); v.gain.setValueAtTime(val(T), at);', 1),
    # Griff auch in der Vorschau (Ü3): Beim Abspielen läuft das alte Video im Übergang weiter, wie im Export. Geht das nicht
    # (kein Element frei, noch nicht bereit), bleibt es wie bisher beim letzten Bild.
    ('Vorschau: Griff, Zustand',
     "kA = null, kB = null, seen = null, prevOk = false, cur = { el: null, key: '' }, nxt = { el: null, key: '' };",
     "kA = null, kB = null, seen = null, prevOk = false, cur = { el: null, key: '' }, nxt = { el: null, key: '' }, hnd = null, hcv = null, hcvTo = -1, curSeg = null;", 1),
    ('Vorschau: Griff, Element nicht weggeben',
     '      const busy = [cur.el, nxt.el], old =',
     '      const busy = [cur.el, nxt.el, hnd && hnd.el], old =', 1),
    ('Vorschau: Griff, Element nicht doppelt vergeben',
     '    const el = E.find(v => v !== avoid) || E[0];',
     '    const el = E.find(v => v !== avoid && (!hnd || v !== hnd.el)) || E[0];', 1),
    ('Vorschau: Griff zeichnen',
     'prev: slide && prevOk && PL.playing ? kB : null,',
     'prev: (slide && PL.playing && hndFrame(t)) || (slide && prevOk && PL.playing ? kB : null),', 1),
    ('Vorschau: Griff übernehmen am Schnitt',
     """  function place() {
    const g = SP.segAt(PL.t); if (!g) { cur.key = ''; return null; }
    const s = SP.clamp(g.a + (PL.t - g.t0), g.a, g.b), k = keyOf(g);
    if (liedSeg(g)) { if (cur.el) { cur.el.pause(); cur.el = null; } cur.key = k; syncTracks(s); return { g, s, lied: true }; }
    if (cur.key !== k) {
      if (nxt.key === k) { const o = cur; cur = nxt; nxt = o; nxt.key = ''; nxt.el && nxt.el.pause(); }
      else assign(cur, g, s, nxt.key ? nxt.el : null);
      if (PL.playing && cur.el) cur.el.play().catch(() => {});
    }
    return { g, s };
  }""",
     """  // Griff wie im Export (docs/ABNAHME.md, Ü3): Am Schnitt in ein Überblenden, Schieben oder Wisch läuft das alte Video
  // 0,3 s weiter und wird als altes Bild gezeichnet. Ohne freies oder bereites Element bleibt es beim letzten Bild.
  const dropHnd = () => { if (!hnd) return; const e = hnd.el; hnd = null; if (e && e !== cur.el && e !== nxt.el) { e.pause(); e.playbackRate = 1; } };
  // Braucht der nächste Schnitt dieselbe Quelle, ist ihr zweites Element erst nach dem Griff frei: dann nur mit Zeit zum Bereitlegen
  const room = (g, from) => { const L = SP.tl.segs; let n = g.i + 1; while (n < L.length && L[n].cont) n++; const f = L[n]; return !f || from.asset !== g.asset || f.asset !== g.asset || f.t0 - g.t0 >= SP.TRANS_LEN + 0.6; };
  function hndFrame(t) {
    const g = SP.segAt(t);
    // Griff unterbrochen (Sprung beim Abspielen): sein letztes Bild bleibt stehen, statt auf das Bild vor dem Schnitt zurückzuspringen
    if (!hnd) return hcv && g && g.i === hcvTo && t - g.t0 < SP.TRANS_LEN ? hcv : null;
    if (!g || g.i !== hnd.to || t - g.t0 >= SP.TRANS_LEN) { dropHnd(); return null; }
    const v = hnd.el, so = hnd.seg.b + (t - g.t0), A = SP.A.get(hnd.seg.asset);
    if (v.codec) v.want(Math.min(so, A ? A.dur - 0.02 : so));
    else if (v.readyState >= 2 && !v.seeking && !v.ended) { const d = v.currentTime - so; v.playbackRate = Math.abs(d) > 0.022 ? SP.clamp(1 - d * 1.8, 0.8, 1.25) : 1; if (v.paused) v.play().catch(() => {}); }
    const img = v.codec ? v.image() : v.readyState >= 2 ? { img: v, w: v.videoWidth, h: v.videoHeight, rot: 0 } : null; if (!img) return null;
    if (!hcv) hcv = document.createElement('canvas');
    if (hcv.width !== PL.W || hcv.height !== PL.H) { hcv.width = PL.W; hcv.height = PL.H; }
    if (!SP.render(hcv.getContext('2d', { alpha: false }), PL.W, PL.H, t, () => img, { seg: hnd.seg, src: so, layer: true, purpose: 'vorschau' })) return null;
    hcvTo = hnd.to; return hcv;
  }
  function place() {
    const g = SP.segAt(PL.t); if (!g) { cur.key = ''; return null; }
    const s = SP.clamp(g.a + (PL.t - g.t0), g.a, g.b), k = keyOf(g);
    if (liedSeg(g)) { if (cur.el) { cur.el.pause(); cur.el = null; } cur.key = k; curSeg = g; syncTracks(s); return { g, s, lied: true }; }
    if (cur.key !== k) {
      dropHnd();
      const from = curSeg;
      if (PL.playing && cur.el && from && from.i === g.i - 1 && SP.TRANS_PREV.includes(SP.transOf(g)) && SP.handleOk(from) && PL.t - g.t0 < SP.TRANS_LEN && room(g, from)) hnd = { el: cur.el, seg: from, to: g.i };
      if (nxt.key === k) { const o = cur; cur = nxt; nxt = hnd ? { el: null, key: '' } : o; nxt.key = ''; if (!hnd && nxt.el) nxt.el.pause(); }
      else assign(cur, g, s, nxt.key ? nxt.el : null);
      if (hnd && cur.el === hnd.el) hnd = null;          // kein zweites Element frei: das alte Bild bleibt stehen
      if (PL.playing && cur.el) cur.el.play().catch(() => {});
    }
    curSeg = g;
    return { g, s };
  }""", 1),
    ('Vorschau: Griff, nächsten Abschnitt erst danach bereitlegen',
     '    if (nxt.key !== keyOf(f)) { const p = SP.noVideo ? 0 : Math.min(LEAD, f.a); assign(nxt, f, f.a - p, cur.el);',
     '    if (hnd && nxt.key !== keyOf(f)) { const E = els(f.asset); if (!E || !E.some(v => v !== cur.el && v !== hnd.el)) return; }   // das Element läuft noch als Griff\n'
     '    if (nxt.key !== keyOf(f)) { const p = SP.noVideo ? 0 : Math.min(LEAD, f.a); assign(nxt, f, f.a - p, cur.el);', 1),
    ('Vorschau: Griff endet beim Anhalten',
     '    for (const s of [cur, nxt]) if (s.el) { s.el.pause(); s.el.playbackRate = 1; s.run = false; }',
     '    dropHnd(); for (const s of [cur, nxt]) if (s.el) { s.el.pause(); s.el.playbackRate = 1; s.run = false; }', 1),
    ('Vorschau: Griff endet beim Springen',
     '    t = SP.clamp(t, 0, Math.max(0, SP.tl.dur)); PL.t = t;',
     '    t = SP.clamp(t, 0, Math.max(0, SP.tl.dur)); PL.t = t; dropHnd(); curSeg = null;', 1),
    ('Vorschau: Griff endet, wenn die Quelle geht',
     "if (nxt.el && p.els.includes(nxt.el)) nxt = { el: null, key: '' }; last = null;",
     "if (nxt.el && p.els.includes(nxt.el)) nxt = { el: null, key: '' }; if (hnd && p.els.includes(hnd.el)) hnd = null; last = null;", 1),

    # Einfacher Modus (docs/ABNAHME.md, E1 bis E8): web/app/einfach.js stellt ein und zeigt, die Seite rechnet wie bisher.
    ('Automatik: wie viel rausgeschnitten wird, stellt der einfache Modus ein (Weniger, Normal, Mehr)',
     'const opt = { ...X.opt, ...o }, st = X.STYLES[opt.style] || X.STYLES.kino, pid = SP.P.id;',
     'const opt = { ...X.opt, ...o }, st = (SP.styleFor && SP.styleFor(opt)) || X.STYLES[opt.style] || X.STYLES.kino, pid = SP.P.id;', 1),
    ('Leiste: sechs Gruppen statt 14 Reitern (die Reiter einer Gruppe stehen oben auf der Seite)',
     "  for (const id of ORDER) $('#rail').append(",
     "  if (window.SPAppUI) window.SPAppUI.rail($('#rail'), SP, h); else for (const id of ORDER) $('#rail').append(", 1),
    ('Leiste: markiert ist die Gruppe des offenen Reiters',
     "    SP.$$('#rail button').forEach(b => b.setAttribute('aria-current', String(b.dataset.tab === id)));\n"
     "    const cur = SP.$(`#rail button[data-tab=\"${id}\"]`);",
     "    SP.$$('#rail button').forEach(b => b.setAttribute('aria-current', String((b.dataset.tabs || b.dataset.tab).split(' ').includes(id))));\n"
     "    const cur = SP.$(`#rail button[data-tabs~=\"${id}\"]`) || SP.$(`#rail button[data-tab=\"${id}\"]`);", 1),
    ('Kopf der Werkzeug-Seite: Reiter der Gruppe und „?“ mit Erklärung',
     "swap(box, () => [h('div', { class: 'ph' }, h('h2', null, p.title || p.label), p.head ? p.head() : null), ...(sel ? [sel] : []),",
     "swap(box, () => [...(SP.panelTop ? SP.panelTop(p) : [h('div', { class: 'ph' }, h('h2', null, p.title || p.label), p.head ? p.head() : null)]), ...(sel ? [sel] : []),", 1),
    # Regie per Ansage (docs/ABNAHME.md, R1 bis R10): web/app/regie.js findet „Regie: …“ in der Mitschrift, die Automatik
    # schneidet die Ansage heraus und setzt sie ganz am Ende um. Wirkung beim Zeichnen: Zonen in Quellzeit.
    ('Farbe: ab einer Stelle anderer Look oder mehr Kontrast, Wärme … (Regie per Ansage)',
     "  SP.gradeFor = (assetId, P = SP.P, look = P.look) => {\n"
     "    if (SP.gradeOff) return null;\n"
     "    const c = (P.corr || {})[assetId] || {}, L = SP.LOOKS[look.name] || SP.LOOKS.natur, a = look.amount ?? 1, l = L.p, g = {};\n"
     "    for (const k in SP.CORR0) g[k] = (c[k] || 0) + (c.auto && c.a && c.a[k] ? c.a[k] : 0) + (l[k] || 0) * a;",
     "  SP.gradeFor = (assetId, P = SP.P, look = P.look, src) => {\n"
     "    if (SP.gradeOff) return null;\n"
     "    // Regie per Ansage (app/regie.js): src ist die Stelle im Video; Look und Regler gelten ab der Ansage\n"
     "    const Z = src !== undefined && P === SP.P && window.SP_REGIE && window.SP_REGIE.an ? window.SP_REGIE.an(SP, assetId, src) : null;\n"
     "    if (Z && Z.look) look = { ...look, name: Z.look, amount: 1 };\n"
     "    const c = (P.corr || {})[assetId] || {}, L = SP.LOOKS[look.name] || SP.LOOKS.natur, a = look.amount ?? 1, l = L.p, g = {};\n"
     "    for (const k in SP.CORR0) g[k] = (c[k] || 0) + (c.auto && c.a && c.a[k] ? c.a[k] : 0) + (l[k] || 0) * a + ((Z && Z.d && Z.d[k]) || 0);", 1),
    ('Zeichnen: Farbe an der Stelle im Video (Regie per Ansage)',
     'const grade = opt.grade === undefined ? SP.gradeFor(g.asset) : opt.grade',
     'const grade = opt.grade === undefined ? SP.gradeFor(g.asset, P, P.look, s) : opt.grade', 1),
    ('Bildausschnitt: näher ran ab einer Stelle (Regie per Ansage)',
     '    const M = SP.P.motion; let z = 1 + SP.emphZoom(t);',
     '    const M = SP.P.motion; let z = (1 + SP.emphZoom(t)) * (window.SP_REGIE && window.SP_REGIE.zoom && g ? window.SP_REGIE.zoom(SP, g.asset, g.a + (t - g.t0)) : 1);   // Regie per Ansage', 1),
    ('Projekt-Datei: Regie per Ansage (Schalter, Zonen, Liste) geprüft übernehmen',
     '    return R;\n  };\n\n  /* ---------- Selbsttest: läuft alles',
     '    if (window.SP_REGIE && window.SP_REGIE.clean) { const q = window.SP_REGIE.clean(P.regie, R); if (q) R.regie = q; }   // app/regie.js\n'
     '    return R;\n  };\n\n  /* ---------- Selbsttest: läuft alles', 1),
    ('Automatik: was die Ansagen beim letzten Lauf gesetzt haben, zuerst wieder weg',
     'SP.live(P => { for (const k of P.takes) k.kept = [[k.a0, k.b0]]; P.texts = P.texts.filter(t => !t.auto);',
     'SP.live(P => { if (window.SP_REGIE && window.SP_REGIE.vorbereiten) window.SP_REGIE.vorbereiten(P); for (const k of P.takes) k.kept = [[k.a0, k.b0]]; P.texts = P.texts.filter(t => !t.auto);', 1),
    ('Automatik: Ansagen finden, bevor Versprecher gesucht werden (sonst hält die alte Marke „Schnitt“ sie für einen Neuanfang)',
     'res.before = SP.tl.dur; const W = SP.slipWords(), dead = opt.slips || opt.fill ? SP.findSlips(W, { fillers: opt.fill ? SP.P.cut.fillers : [] }) : W.map(() => null);',
     'res.before = SP.tl.dur; const W = SP.slipWords(), RG = window.SP_REGIE && window.SP_REGIE.automatik ? await window.SP_REGIE.automatik(SP, W, opt, res, X) : null; halt(); gone();\n'
     '    if (RG && RG.st) { st = RG.st; SP.live(P => { Object.assign(P.cut, st.cut, { ends: true }); }); }   // „Regie: Stil TikTok“ gilt fürs ganze Video\n'
     '    const dead = opt.slips || opt.fill ? SP.findSlips(W, { fillers: opt.fill ? SP.P.cut.fillers : [], pre: RG && RG.pre }) : W.map((_, i) => (RG && RG.pre[i]) || null); if (RG) RG.schuetzen(dead);', 1),
    ('Automatik: Ansagen fliegen immer raus, auch wenn Versprecher bleiben sollen',
     'for (let i = 0; i < dead.length; i++) if (dead[i] && (dead[i].kind === \'fuell\' ? !opt.fill : !opt.slips)) dead[i] = null;',
     'for (let i = 0; i < dead.length; i++) if (dead[i] && dead[i].kind !== \'ansage\' && dead[i].kind !== \'auftrag\' && (dead[i].kind === \'fuell\' ? !opt.fill : !opt.slips)) dead[i] = null;', 1),
    ('Automatik: Ansagen zählen nicht als Versprecher',
     "res.slips = runs.filter(r => r.kind !== 'fuell').length;",
     "res.slips = runs.filter(r => !['fuell', 'ansage', 'auftrag'].includes(r.kind)).length;", 1),
    ('Versprecher-Suche: Ansagen sind schon vergeben',
     'const n = W.length, dead = new Array(n).fill(null), mark = ',
     'const n = W.length, dead = opt.pre ? Array.from({ length: n }, (_, i) => opt.pre[i] || null) : new Array(n).fill(null), mark = ', 1),
    ('Versprecher-Suche: Ansagen auch bei zusammengezogenen Wörtern',
     'const d = findSlips(U, opt), out = new Array(W.length).fill(null);',
     'const d = findSlips(U, opt.pre ? { ...opt, pre: U.map(u => opt.pre[u.i0] || opt.pre[u.i1] || null) } : opt), out = new Array(W.length).fill(null);', 1),
    ('Herausgeschnittenes: eine Ansage ist ein eigenes Stück, nicht mit dem Versprecher davor zusammengefasst',
     "let j = i; while (j + 1 < W.length && dead[j + 1] && W[j + 1].k === W[i].k) j++; const kinds = dead.slice(i, j + 1).map(d => d.kind), top = ['doppelt', 'abbruch', 'marke', 'vorlauf', 'nachlauf'",
     "let j = i; while (j + 1 < W.length && dead[j + 1] && W[j + 1].k === W[i].k && (dead[j + 1].kind === 'ansage') === (dead[i].kind === 'ansage')) j++; const kinds = dead.slice(i, j + 1).map(d => d.kind), top = ['ansage', 'auftrag', 'doppelt', 'abbruch', 'marke', 'vorlauf', 'nachlauf'", 1),
    ('Automatik: Ansagen ganz am Ende umsetzen (sonst überschriebe der Stil sie)',
     "P.audio.sfx = !!st.sfx; P.audio.fx = st.sfx || 'leicht'; if (opt.music) res.music = SP.autoMusic(P, st.duck);\n    });\n  }\n",
     "P.audio.sfx = !!st.sfx; P.audio.fx = st.sfx || 'leicht'; if (opt.music) res.music = SP.autoMusic(P, st.duck);\n    });\n"
     "    if (RG) { if (X.run) X.run.text = 'Deine Ansagen umsetzen'; RG.umsetzen(); }   // Regie per Ansage (app/regie.js)\n  }\n", 1),
    # Arbeiten im Hintergrund (docs/ABNAHME.md, G1 bis G5): web/app/hintergrund.js. Eine verdeckte Seite bekommt ihre
    # Zeitgeber höchstens einmal je Sekunde. Die kurzen Pausen der Seite laufen dann über einen Arbeiter (SP_HG.spaeter).
    ('Hintergrund: Pausen der Seite laufen auch bei verdeckter Seite pünktlich',
     '  SP.sleep = ms => new Promise(r => setTimeout(r, ms));',
     '  SP.sleep = ms => new Promise(r => (window.SP_HG ? window.SP_HG.spaeter(r, ms) : setTimeout(r, ms)));   // app/hintergrund.js', 1),
    # Wird die Seite mitten in der Automatik verdeckt, schloss das Sichern den offenen Schritt im Verlauf: „Rückgängig“
    # nahm danach nur noch den letzten Teil der Automatik zurück.
    ('Hintergrund: Verdecken beendet den offenen Schritt der Automatik nicht',
     '  const leave = () => { SP.end(); if (pending',
     '  const leave = () => { if (!(SP.auto && SP.auto.run)) SP.end(); if (pending', 1),
    # Laden (docs/ABNAHME.md, L1 bis L3). Gemessen mit tools/smoke/ladezeit.mjs: Um 4 MB Ton zu lesen, las die Seite
    # 47 MB (Aufnahme wie vom Handy) bis 335 MB (Ton nach jedem Bild) aus einer 389-MB-Datei, weil sie je Tonstück
    # mindestens 256 KB holte. Und sie wartete mit Zeitgebern auf den Decoder: bei verdeckter Seite eine Sekunde je 60 Tonstücke.
    # Dazu L4: Ein Decoder schafft ein Tonstück nach dem anderen, und jedes läuft einmal über den Hauptfaden der Seite.
    # Gemessen (tools/smoke/ladezeit.mjs, drei Minuten Video): 1,0 s, davon 0,19 s Arbeit, der Rest Warten auf diesen Weg.
    # Mehrere Decoder nebeneinander teilen sich das Warten.
    ('Laden: nur den Ton lesen, gebündelt und im Voraus; mehrere Decoder nebeneinander; Warten über das Ereignis des Decoders',
     "    const dec = new AudioDecoder({\n      output: d => {\n        try {\n          if (!buf) {\n            rate = d.sampleRate; chs = mono ? 1 : Math.min(2, d.numberOfChannels);\n            buf = new AudioBuffer({ length: Math.max(1, Math.ceil(total * rate) + 4096), numberOfChannels: chs, sampleRate: rate });\n          }\n          const at = Math.round(d.timestamp / 1e6 * rate), n = d.numberOfFrames;\n          let tmp = [];\n          for (let c = 0; c < Math.min(8, d.numberOfChannels); c++) { const a = new Float32Array(n); d.copyTo(a, { planeIndex: c, format: 'f32-planar' }); tmp.push(a); }\n          tmp = mix(tmp);\n          const skip = Math.max(0, -at), put = Math.max(0, at), len = Math.min(n - skip, buf.length - put);\n          if (len > 0) {\n            if (chs === 1) {\n              const o = buf.getChannelData(0), a = tmp[0], b = tmp[1];\n              if (b) for (let i = 0; i < len; i++) o[put + i] = (a[skip + i] + b[skip + i]) * 0.5;\n              else o.set(a.subarray(skip, skip + len), put);\n            } else for (let c = 0; c < chs; c++) buf.getChannelData(c).set((tmp[c] || tmp[0]).subarray(skip, skip + len), put);\n            wrote = Math.max(wrote, put + len);\n          }\n          got++;\n        } catch (e) { err = e; } finally { d.close(); }\n      },\n      error: e => { err = e; }\n    });\n    dec.configure(cfg);\n    let cache = null;\n    for (let i = 0; i < T.n && !err; i++) {\n      const a = T.off[i], n = T.size[i];\n      if (!cache || a < cache.a || a + n > cache.a + cache.buf.byteLength) cache = { a, buf: await file.slice(a, Math.min(file.size, a + Math.max(n, 262144))).arrayBuffer() };\n      if (i && T.pts[i] - T.pts[i - 1] > T.step + 0.03 && dec.state === 'configured') await dec.flush().catch(e => { err = err || e; });      // Lücke: Decoder setzt neu an\n      if (err || dec.state !== 'configured') break;\n      dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: Math.round(T.pts[i] * 1e6), data: new Uint8Array(cache.buf, a - cache.a, n) }));\n      if (dec.decodeQueueSize > 60) { while (dec.decodeQueueSize > 30 && !err) await SP.sleep(1); }\n      if (onProgress && i % 400 === 0) onProgress(i / T.n);\n    }\n    if (!err) await dec.flush();\n    if (dec.state !== 'closed') dec.close();\n    if (err && !got) throw err;\n    if (!buf) throw new Error('kein Ton dekodiert');\n    return buf;\n",
     "    // Ton dekodieren (docs/ABNAHME.md, L1, L2, L4). Drei Dinge sind anders als in der Seite:\n    // 1. Mehrere Decoder nebeneinander. Ein Decoder schafft ein Tonstück nach dem anderen, und jedes läuft einmal über\n    //    den Hauptfaden der Seite: Das begrenzt das Tempo, nicht das Rechnen. Der Ton wird deshalb in bis zu vier\n    //    Abschnitte geteilt, jeder mit eigenem Decoder. Jeder beginnt 16 Tonstücke früher (die verwirft er, bis er\n    //    eingeschwungen ist) und hört ein Tonstück später auf; behalten wird je Abschnitt genau sein Zeitbereich.\n    // 2. Nur lesen, was Ton ist: Im Video liegen Bild und Ton abwechselnd. Tonstücke, die nah beieinander liegen (Lücke\n    //    bis 128 KB), werden gebündelt (höchstens 2 MB): Ein Zugriff kostet etwa so viel wie 100 bis 300 KB Lesen. Die\n    //    nächsten fünf Bündel sind schon unterwegs, während dieses dekodiert wird.\n    // 3. Auf den Decoder wird über sein Ereignis gewartet. Zeitgeber bremst der Browser bei verdeckter Seite auf einen je Sekunde.\n    const neu = (ab, bis) => {\n      const dec = new AudioDecoder({\n        output: d => {\n          try {\n            if (d.timestamp < ab || d.timestamp >= bis) return;      // Vorlauf oder Nachlauf: Das Stück gehört dem Abschnitt daneben\n            if (!buf) {\n              rate = d.sampleRate; chs = mono ? 1 : Math.min(2, d.numberOfChannels);\n              buf = new AudioBuffer({ length: Math.max(1, Math.ceil(total * rate) + 4096), numberOfChannels: chs, sampleRate: rate });\n            }\n            const at = Math.round(d.timestamp / 1e6 * rate), n = d.numberOfFrames;\n            let tmp = [];\n            for (let c = 0; c < Math.min(8, d.numberOfChannels); c++) { const a = new Float32Array(n); d.copyTo(a, { planeIndex: c, format: 'f32-planar' }); tmp.push(a); }\n            tmp = mix(tmp);\n            const skip = Math.max(0, -at), put = Math.max(0, at), len = Math.min(n - skip, buf.length - put);\n            if (len > 0) {\n              if (chs === 1) {\n                const o = buf.getChannelData(0), a = tmp[0], b = tmp[1];\n                if (b) for (let i = 0; i < len; i++) o[put + i] = (a[skip + i] + b[skip + i]) * 0.5;\n                else o.set(a.subarray(skip, skip + len), put);\n              } else for (let c = 0; c < chs; c++) buf.getChannelData(c).set((tmp[c] || tmp[0]).subarray(skip, skip + len), put);\n              wrote = Math.max(wrote, put + len);\n            }\n            got++;\n          } catch (e) { err = e; } finally { d.close(); }\n        },\n        error: e => { err = e; }\n      });\n      dec.configure(cfg);\n      return dec;\n    };\n    const hole = r => r.p || (r.p = file.slice(r.a, Math.min(file.size, r.e)).arrayBuffer());\n    let fertig = 0;\n    // Ein Abschnitt: die Tonstücke i0 bis i1 (ohne i1) dekodieren, behalten wird die Zeit von ab bis bis (Mikrosekunden)\n    const teil = async (i0, i1, ab, bis) => {\n      const dec = neu(ab, bis), runs = [];\n      for (let i = i0; i < i1; ) {\n        let j = i, e = T.off[i] + T.size[i]; const a = T.off[i];\n        while (j + 1 < i1 && T.off[j + 1] >= e && T.off[j + 1] - e <= 131072 && T.off[j + 1] + T.size[j + 1] - a <= 2097152) { j++; e = T.off[j] + T.size[j]; }\n        runs.push({ i, j, a, e, p: null }); i = j + 1;\n      }\n      const luft = () => new Promise(r => { let t = 0; const f = () => { if (dec.decodeQueueSize <= 32 || dec.state !== 'configured' || err) { dec.removeEventListener('dequeue', f); clearTimeout(t); r(); } }; dec.addEventListener('dequeue', f); t = setTimeout(() => { dec.removeEventListener('dequeue', f); r(); }, 250); });\n      try {\n        for (let q = 0; q < runs.length && !err; q++) {\n          for (let k = q + 1; k < Math.min(runs.length, q + 6); k++) hole(runs[k]).catch(() => {});\n          const r = runs[q]; let b; try { b = await hole(r); } catch (e) { err = err || e; break; } r.p = null;\n          for (let i = r.i; i <= r.j && !err; i++) {\n            const a = T.off[i], n = T.size[i];\n            if (a - r.a + n > b.byteLength) { err = err || new Error('Die Datei endet mitten im Ton.'); break; }\n            if (i > i0 && T.pts[i] - T.pts[i - 1] > T.step + 0.03 && dec.state === 'configured') await dec.flush().catch(e => { err = err || e; });      // Lücke: Decoder setzt neu an\n            if (err || dec.state !== 'configured') break;\n            dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: Math.round(T.pts[i] * 1e6), data: new Uint8Array(b, a - r.a, n) }));\n            if (dec.decodeQueueSize > 96) await luft();\n            if (onProgress && ++fertig % 400 === 0) onProgress(Math.min(1, fertig / T.n));\n          }\n          if (dec.state !== 'configured') break;\n        }\n        if (!err && dec.state === 'configured') await dec.flush();\n      } finally { if (dec.state !== 'closed') dec.close(); }\n    };\n    // Wie viele nebeneinander: zwei bis vier (einer weniger als Prozessorkerne), je Abschnitt mindestens rund 30 Sekunden Ton.\n    // Auch auf zwei Kernen lohnen sich mehrere: Die Decoder warten die meiste Zeit, statt zu rechnen.\n    // Nebeneinander nur, wenn die Tonstücke lückenlos im festen Abstand liegen, wie in jeder Aufnahme aus einer Kamera.\n    // Ein Decoder zählt nach seinem ersten Tonstück selbst weiter und übergeht kleine Sprünge in den Zeitangaben der Datei\n    // (zusammengefügte oder nachbearbeitete Videos). Mehrere Decoder setzten an ihren Anfängen neu an: Der Ton läge dort\n    // anders als bisher. Solche Dateien liest deshalb weiter ein Decoder allein. (teile gibt die Zahl zum Messen fest vor.)\n    let fest = T.n > 2; for (let i = 2, d0 = T.n > 1 ? T.pts[1] - T.pts[0] : 0; i < T.n && fest; i++) if (Math.abs(T.pts[i] - T.pts[i - 1] - d0) > 1e-4) fest = false;\n    const K = !fest ? 1 : teile ? Math.max(1, Math.min(teile, T.n)) : Math.max(1, Math.min(4, Math.max(2, (navigator.hardwareConcurrency || 4) - 1), Math.floor(T.n / 1500) || 1)), VOR = 16, lauf = [];\n    for (let k = 0; k < K; k++) {\n      const s = Math.round(T.n * k / K), e = Math.round(T.n * (k + 1) / K);\n      lauf.push(teil(Math.max(0, s - (k ? VOR : 0)), Math.min(T.n, e + (k < K - 1 ? 1 : 0)), k ? Math.round(T.pts[s] * 1e6) - 2000 : -Infinity, k < K - 1 ? Math.round(T.pts[e] * 1e6) - 2000 : Infinity));\n    }\n    await Promise.all(lauf.map(p => p.catch(e => { err = err || e; })));\n    if (err && !got) throw err;\n    if (!buf) throw new Error('kein Ton dekodiert');\n    return buf;\n", 1),
    ('Laden: Zahl der Decoder lässt sich zum Messen vorgeben',
     '  SP.decodeAudioTrack = async (file, T, { mono = false, onProgress } = {}) => {',
     '  SP.decodeAudioTrack = async (file, T, { mono = false, onProgress, teile = 0 } = {}) => {', 1),
    # Korrekturen nach dem ersten Testclip vom Handy (docs/ABNAHME.md, K1 bis K6)
    ('Untertitel unter dem Gesicht: Unterkante bei 78 % statt 65 % der Höhe',
     'P.captions.y = 0.62; let mh = 0; for (const q of SP.cards()) mh = Math.max(mh, SP.capBox(cv, q, f.w, f.h).h); P.captions.y = +SP.clamp(0.652 - mh / f.h / 2, 0.5, 0.62).toFixed(3);',
     'P.captions.y = 0.74; let mh = 0; for (const q of SP.cards()) mh = Math.max(mh, SP.capBox(cv, q, f.w, f.h).h); P.captions.y = +SP.clamp(0.78 - mh / f.h / 2, 0.62, 0.76).toFixed(3);', 1),
    ('Untertitel unter dem Gesicht: auch bei mehreren Stimmen',
     "if (P.format === '9:16') P.captions.y = 0.6; } else P.captions.on = false;",
     "if (P.format === '9:16') P.captions.y = 0.73; } else P.captions.on = false;", 1),
    ('Untertitel unter dem Gesicht: Die Endkontrolle warnt erst unterhalb von 79 %',
     'if (vert && (b.y < f.h * 0.14 || b.y + b.h > f.h * 0.655)) { safe++; }',
     'if (vert && (b.y < f.h * 0.14 || b.y + b.h > f.h * 0.79)) { safe++; }', 1),
    ('Untertitel unter dem Gesicht: „Höher setzen“ setzt auf die neue Lage',
     "fn: () => SP.edit('Untertitel höher', Q => { Q.captions.y = 0.56; })",
     "fn: () => SP.edit('Untertitel höher', Q => { Q.captions.y = 0.7; })", 1),
    ('Dateigröße: feste Datenrate zuerst versuchen (Handy-Kodierer schrieben 23 statt 14 Mbit/s)',
     "      for (const hw of soft ? ['prefer-software'] : ['prefer-hardware', 'no-preference', 'prefer-software']) {\n        const cfg = { codec, width: w, height: h, bitrate, framerate: fps, hardwareAcceleration: hw, latencyMode: 'quality', bitrateMode: 'variable', avc: { format: 'avc' } };\n        try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch {}\n      }",
     "      for (const hw of soft ? ['prefer-software'] : ['prefer-hardware', 'no-preference', 'prefer-software'])\n        // Erst mit fester Datenrate: Im Modus „variabel“ nehmen die Kodierer mancher Handys die Vorgabe nur als Richtwert\n        // (erster Testclip: 22,8 statt 14 Mbit/s, 85 MB für 30 Sekunden). Kann ein Gerät das nicht, bleibt es bei „variabel“.\n        for (const mode of ['constant', 'variable']) {\n          const cfg = { codec, width: w, height: h, bitrate, framerate: fps, hardwareAcceleration: hw, latencyMode: 'quality', bitrateMode: mode, avc: { format: 'avc' } };\n          try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch {}\n        }", 1),
    ('Titel: kein Titel, der nur den ersten Satz wiederholt; eine Begrüßung ist kein Titel; kein „Und …“',
     "  SP.autoTitle = (first, next) => {\n    const clean = t => String(t || '').replace(/[.,;:!]+$/, '').trim(); let t = clean(first).replace(/^(hallo|hey|hi|moin|servus|also|okay|so|und|ja)\\b[,!.]?\\s*(leute|zusammen|freunde|ihr lieben|alle)?[,!.]?\\s*/i, '');\n    t = t.replace(/^(heute|in diesem video|jetzt|hier)?\\s*(zeige?|erkläre?|verrate?|sage?|erzähle?|gebe?|stelle?|spreche?|rede?|reden|sprechen|schauen|geht)\\s+(ich|wir|es)\\s*(euch|dir|heute|uns|mal|kurz|um|über|darum)*\\s*(um|über|darum)?,?\\s*/i, '').replace(/^(in diesem video|heute)\\s+/i, '').replace(/^(wie|warum|dass|was|wieso)\\b/i, m => m);\n    const n = t.split(/\\s+/).filter(Boolean).length; if (n < 2) { const q = clean(next), m = q.split(/\\s+/).filter(Boolean).length; return m >= 2 && m <= 9 ? q.charAt(0).toLocaleUpperCase('de-DE') + q.slice(1) : ''; }\n    if (n > 9 || t.length > 62) { const c = t.split(/[,:–]/)[0].trim(), k = c.split(/\\s+/).length; if (k >= 3 && k <= 9 && c.length <= 62) t = c; else return ''; }\n    return t.charAt(0).toLocaleUpperCase('de-DE') + t.slice(1) + (/\\?$/.test(first) && !/\\?$/.test(t) ? '?' : '');\n  };",
     "  SP.autoTitle = (first, next) => {\n    const clean = t => String(t || '').replace(/[.,;:!]+$/, '').trim(), zahl = t => t.split(/\\s+/).filter(Boolean).length, gross = t => t.charAt(0).toLocaleUpperCase('de-DE') + t.slice(1);\n    // Eine Begrüßung ist kein Titel („Herzlich willkommen zurück“): Dann zählt der Satz danach\n    const gruss = /^(ein\\s+)?((recht\\s+)?herzlich(es)?\\s+)?(willkommen|hallo|guten\\s+(morgen|tag|abend)|schön,?\\s+dass\\s+(ihr|du)\\b.*)(\\s+zurück)?(\\s+(zu|bei|auf|in|an)\\b.*)?$/i;\n    let t = clean(first).replace(/^(hallo|hey|hi|moin|servus|also|okay|so|und|ja)\\b[,!.]?\\s*(leute|zusammen|freunde|ihr lieben|alle)?[,!.]?\\s*/i, '');\n    t = t.replace(/^(und|aber|also|so|ja|na|dann)\\s+/i, '');      // nach der Begrüßung bliebe sonst „Und herzlich willkommen …“ stehen\n    t = t.replace(/^(heute|in diesem video|jetzt|hier)?\\s*(zeige?|erkläre?|verrate?|sage?|erzähle?|gebe?|stelle?|spreche?|rede?|reden|sprechen|schauen|geht)\\s+(ich|wir|es)\\s*(euch|dir|heute|uns|mal|kurz|um|über|darum)*\\s*(um|über|darum)?,?\\s*/i, '').replace(/^(in diesem video|heute)\\s+/i, '').replace(/^(wie|warum|dass|was|wieso)\\b/i, m => m);\n    const n = zahl(t);\n    if (n < 2 || gruss.test(t)) return next ? SP.autoTitle(next, '') : '';\n    if (n > 9 || t.length > 62) { const c = t.split(/[,:–]/)[0].trim(), k = c.split(/\\s+/).length; if (k >= 3 && k <= 9 && c.length <= 62) t = c; else return ''; }\n    // Nichts gekürzt und länger als fünf Wörter: Der Titel wäre der Satz noch einmal, groß über dem Untertitel, der ihn im\n    // selben Moment zeigt (erster Testclip: vier Zeilen). Ein Titel steht nur, wenn er knapper ist als das Gesagte.\n    if (SP.plain(t) === SP.plain(clean(first)) && (zahl(t) > 5 || t.length > 34)) return '';\n    return gross(t) + (/\\?$/.test(first) && !/\\?$/.test(t) ? '?' : '');\n  };", 1),
    ('Bild: Belichtung am Hauptmotiv messen, Weißabgleich nach der Haut im Hauptmotiv dosieren',
     "  SP.autoCorr = A => {\n    const T = (A.thumbs || []).slice(0, 40); if (T.length < 2) return null;\n    const hist = new Float64Array(256); let n = 0, R = 0, G = 0, B = 0, W = 0, sk = 0, sr = 0, sg = 0, sb = 0;\n    const step = Math.max(1, Math.floor(T.length / 14));\n    for (let q = 0; q < T.length; q += step) {\n      const c = T[q].c, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;\n      for (let i = 0; i < d.length; i += 8) {\n        const r = d[i], g = d[i + 1], b = d[i + 2], l = 0.2126 * r + 0.7152 * g + 0.0722 * b; hist[l | 0]++; n++;\n        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);\n        if (r > 70 && r > g && g > b && r - b > 22 && r - g < 95 && mx < 250) { sk++; sr += r; sg += g; sb += b; }\n        if (mx > 40 && mx < 246 && mx - mn < 60 + mx * 0.12) { const w = 1 - (mx - mn) / 120; R += Math.pow(r / 255, 2.2) * w; G += Math.pow(g / 255, 2.2) * w; B += Math.pow(b / 255, 2.2) * w; W += w; }\n      }\n    }\n    if (!n) return null;\n    const pct = p => { let s = 0; for (let i = 0; i < 256; i++) { s += hist[i]; if (s >= p * n) return i / 255; } return 1; };\n    const lo = pct(0.015), mid = pct(0.5), hi = pct(0.985), a = { ...SP.CORR0 };\n    a.exp = SP.clamp(Math.log2(Math.pow(0.43, 2.2) / Math.pow(Math.max(0.04, mid), 2.2)) * 0.36, -0.3, 0.8);\n    const k = Math.pow(2, a.exp / 2.2), h2 = hi * k, range = h2 - lo * k;\n    if (range < 0.8) a.con = SP.clamp((0.82 - range) * 0.8, 0, 0.34);\n    if (h2 > 0.94) a.hi = -SP.clamp((h2 - 0.94) * 2.2, 0, 0.5);\n    if (lo * k > 0.07) a.bl = -SP.clamp((lo * k - 0.04) * 3.2, 0, 0.5); else if (mid < 0.3) a.sh = SP.clamp((0.34 - mid) * 1.3, 0, 0.35);\n    if (W / n > 0.04) {                                 // Weißabgleich nur, wenn genug annähernd graue Fläche da ist\n      const m = (R + G + B) / 3, gr = m / Math.max(1e-6, R), gg = m / Math.max(1e-6, G), gb = m / Math.max(1e-6, B);\n      a.temp = SP.clamp(((gr - gb) / 0.69) * 0.5, -0.4, 0.4); a.tint = SP.clamp(((1 - gg) / 0.152) * 0.35, -0.35, 0.35);\n      a.temp *= 0.6; a.tint *= 0.6;\n      // Haut liegt schon auf der Hauttonlinie: dann stimmt der Weißabgleich, auch wenn der Raum warm ist\n      if (sk / n > 0.03) { const l = 0.2126 * sr + 0.7152 * sg + 0.0722 * sb, ang = Math.atan2((sr - l) / 1.5748, (sb - l) / 1.8556) * 180 / Math.PI, off = Math.abs(ang - 123); if (off < 14) { a.temp *= 0.15; a.tint *= 0.15; } else if (off < 24) { a.temp *= 0.5; a.tint *= 0.5; } }\n      if (Math.abs(a.temp) < 0.03) a.temp = 0; if (Math.abs(a.tint) < 0.04) a.tint = 0;\n    }\n    a.vib = 0.1;\n    for (const q in a) a[q] = +a[q].toFixed(3);\n    return a;\n  };",
     "  SP.autoCorr = A => {\n    const T = (A.thumbs || []).slice(0, 40); if (T.length < 2) return null;\n    const hist = new Float64Array(256), hm = new Float64Array(256); let n = 0, nm = 0, R = 0, G = 0, B = 0, W = 0, sk = 0, sr = 0, sg = 0, sb = 0;\n    // Hauptmotiv (docs/ABNAHME.md, K3): Dort wird geprüft, ob das Motiv im Schatten liegt. Vorher zählte nur das ganze Bild:\n    // Eine helle Wand hinter dem Gesicht ließ die Belichtung richtig aussehen, und das Gesicht blieb dunkel.\n    const sub = SP.findSubject ? SP.findSubject(A) : null, da = !!sub && sub.conf > 0.3, cx = da ? SP.clamp(sub.x, 0.3, 0.7) : 0.5, cy = da ? SP.clamp(sub.y, 0.3, 0.6) : 0.45;\n    const step = Math.max(1, Math.floor(T.length / 14));\n    for (let q = 0; q < T.length; q += step) {\n      const c = T[q].c, w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data;\n      const x0 = (cx - 0.27) * w, x1 = (cx + 0.27) * w, y0 = (cy - 0.24) * h, y1 = (cy + 0.24) * h;\n      for (let i = 0; i < d.length; i += 8) {\n        const r = d[i], g = d[i + 1], b = d[i + 2], l = 0.2126 * r + 0.7152 * g + 0.0722 * b; hist[l | 0]++; n++;\n        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), p = i >> 2, x = p % w, y = (p / w) | 0;\n        if (x >= x0 && x < x1 && y >= y0 && y < y1) {\n          hm[l | 0]++; nm++;\n          // Haut zählt nur im Hauptmotiv (K4): Im ganzen Bild galt auch eine cremefarbene Wand als Haut und bremste den Weißabgleich\n          if (r > 70 && r > g && g > b && r - b > 22 && r - g < 95 && mx < 250) { sk++; sr += r; sg += g; sb += b; }\n        }\n        if (mx > 40 && mx < 246 && mx - mn < 60 + mx * 0.12) { const w2 = 1 - (mx - mn) / 120; R += Math.pow(r / 255, 2.2) * w2; G += Math.pow(g / 255, 2.2) * w2; B += Math.pow(b / 255, 2.2) * w2; W += w2; }\n      }\n    }\n    if (!n) return null;\n    const pctOf = (H, N, p) => { let s = 0; for (let i = 0; i < 256; i++) { s += H[i]; if (s >= p * N) return i / 255; } return 1; }, pct = p => pctOf(hist, n, p);\n    const lo = pct(0.015), mid = pct(0.5), hi = pct(0.985), a = { ...SP.CORR0 };\n    a.exp = SP.clamp(Math.log2(Math.pow(0.43, 2.2) / Math.pow(Math.max(0.04, mid), 2.2)) * 0.36, -0.3, 0.8);\n    // Motiv im Schatten vor hellem Hintergrund: Im Hauptmotiv ist viel dunkel (mindestens 30 % unter 0,3), anderswo ist es\n    // hell. Eine Messung über das ganze Bild sieht das nicht. Dann: so viel heller, wie die Lichter Luft haben (höchstens\n    // 18 %), dazu die Schatten anheben und die Lichter halten. Das hebt dunkle Töne, helle Gesichter bleiben, wie sie sind.\n    let dk = 0; for (let i = 0; i < 77; i++) dk += hm[i]; dk = nm > 200 ? dk / nm : 0;\n    const schatten = dk >= 0.3 && hi >= 0.7 && pctOf(hm, Math.max(1, nm), 0.4) < 0.38;\n    if (schatten) a.exp = Math.max(a.exp, SP.clamp(2.2 * Math.log2(Math.min(1.18, 0.97 / hi)), 0, 0.5));\n    const k = Math.pow(2, a.exp / 2.2), h2 = hi * k, range = h2 - lo * k;\n    if (range < 0.8) a.con = SP.clamp((0.82 - range) * 0.8, 0, 0.34);\n    if (h2 > 0.94) a.hi = -SP.clamp((h2 - 0.94) * 2.2, 0, 0.5);\n    if (lo * k > 0.07) a.bl = -SP.clamp((lo * k - 0.04) * 3.2, 0, 0.5); else if (mid < 0.3) a.sh = SP.clamp((0.34 - mid) * 1.3, 0, 0.35);\n    if (schatten) { a.sh = Math.max(a.sh, SP.clamp((dk - 0.2) * 3, 0.2, 0.6)); a.hi = Math.min(a.hi, -0.2); }\n    if (W / n > 0.04) {                                 // Weißabgleich nur, wenn genug annähernd graue Fläche da ist\n      const m = (R + G + B) / 3, gr = m / Math.max(1e-6, R), gg = m / Math.max(1e-6, G), gb = m / Math.max(1e-6, B);\n      a.temp = SP.clamp(((gr - gb) / 0.69) * 0.5, -0.4, 0.4); a.tint = SP.clamp(((1 - gg) / 0.152) * 0.35, -0.35, 0.35);\n      a.temp *= 0.6; a.tint *= 0.6;\n      // Wie weit die Korrektur gehen darf, entscheidet die Haut im Hauptmotiv: die Stärke (0 bis 1), mit der sie der\n      // Hauttonlinie am nächsten kommt. Liegt sie schon darauf, bleibt der Raum so warm, wie er ist.\n      if (nm > 200 && sk / nm > 0.08) {\n        const S = [sr, sg, sb].map(v => Math.pow(v / sk / 255, 2.2)), G3 = [gr, gg, gb];\n        const fern = s => { const [r, g, b] = S.map((v, q) => Math.pow(Math.min(1, v * Math.pow(G3[q], s)), 1 / 2.2)), l = 0.2126 * r + 0.7152 * g + 0.0722 * b; return Math.abs(Math.atan2((r - l) / 1.5748, (b - l) / 1.8556) * 180 / Math.PI - 123); };\n        let best = 0, bw = fern(0); for (const s of [0.25, 0.5, 0.75, 1]) { const f = fern(s); if (f < bw - 1) { bw = f; best = s; } }\n        a.temp *= best; a.tint *= best;\n      }\n      if (Math.abs(a.temp) < 0.03) a.temp = 0; if (Math.abs(a.tint) < 0.04) a.tint = 0;\n    }\n    a.vib = 0.1;\n    for (const q in a) a[q] = +a[q].toFixed(3);\n    return a;\n  };", 1),
    ('Wortschutz: eindeutige Erkennungsfehler berichtigen, bevor die Wörter ins Projekt kommen',
     "SP.setWords(assetId, words, 'whisper'); SP.applyGlossary(assetId);",
     "SP.setWords(assetId, window.SP_WORTSCHUTZ ? window.SP_WORTSCHUTZ(words) : words, 'whisper'); SP.applyGlossary(assetId);", 1),
    ('Automatik-Reiter: „Deine Ansagen“; die Ansagen selbst stehen nicht unter „Herausgeschnitten“',
     "    const list = (r.runs || []).filter(x => x.kind !== 'fuell' || r.fill <= 12);",
     "    if (window.SP_REGIE && window.SP_REGIE.panel) out.push(...window.SP_REGIE.panel(SP, U, h, r));\n"
     "    const list = (r.runs || []).filter(x => x.kind !== 'ansage' && (x.kind !== 'fuell' || r.fill <= 12));", 1),
    # Studio-Look (docs/ABNAHME.md, A1 bis A7): web/app/studio.js teilt ein Video an harten Schnitten mit anderem Licht
    # und misst jede Szene einzeln. Die Seite fragt beim Zeichnen, welche Korrektur für dieses Bild gilt.
    ('Studio-Look: Modul laden',
     '<script src="app/regie.js"></script>\n', '<script src="app/regie.js"></script>\n<script src="app/studio.js"></script>\n', 1),
    ('Studio-Look: die Bildmessung nimmt auch nur die Bilder einer Szene',
     "  SP.autoCorr = A => {\n    const T = (A.thumbs || []).slice(0, 40); if (T.length < 2) return null;",
     "  SP.autoCorr = (A, nur) => {\n    const T = (nur || A.thumbs || []).slice(0, 40); if (T.length < 2) return null;      // nur: die Bilder einer Szene (app/studio.js)", 1),
    ('Studio-Look: je Bild die Korrektur seiner Szene (Kopf)',
     "  SP.gradeFor = (assetId, P = SP.P, look = P.look, src) => {\n",
     "  SP.gradeFor = (assetId, P = SP.P, look = P.look, src, bild) => {\n", 1),
    ('Studio-Look: je Bild die Korrektur seiner Szene',
     "    for (const k in SP.CORR0) g[k] = (c[k] || 0) + (c.auto && c.a && c.a[k] ? c.a[k] : 0)",
     "    // Mehrere Szenen in einem Video (app/studio.js): Die Korrektur gilt je Szene. Ohne Stelle (Listen, Muster) die fürs ganze Video.\n"
     "    const ca = !c.auto ? null : c.sz && c.sz.id === assetId && src !== undefined && window.SP_STUDIO ? window.SP_STUDIO.fuer(c, src, bild) : c.a;\n"
     "    for (const k in SP.CORR0) g[k] = (c[k] || 0) + (ca && ca[k] ? ca[k] : 0)", 1),
    ('Studio-Look: die Seite reicht das Bild mit, das sie gerade zeichnet',
     "SP.gradeFor(g.asset, P, P.look, s)", "SP.gradeFor(g.asset, P, P.look, s, S)", 1),
    ('Studio-Look: die Automatik misst jede Szene, bevor sie schneidet',
     "    go('schneiden', 0.52, 'Suche Versprecher'); await SP.sleep(30); halt(); gone(); mark(); SP.begin('Automatik');",
     "    // Studio-Look (app/studio.js): jede Szene für sich messen. Das holt Bilder aus dem Video, deshalb vor dem Schritt im Verlauf.\n"
     "    const SZ = new Map();\n"
     "    if (opt.color && window.SP_STUDIO) { go('schneiden', 0.51, 'Sehe mir das Bild an'); const t0 = performance.now(); for (const id of vids) { const A = SP.A.get(id); if (A && performance.now() - t0 < 40000) SZ.set(id, await window.SP_STUDIO.messen(A, () => !X.run || X.run.ctl.signal.aborted).catch(() => null)); halt(); gone(); } res.szenen = Math.max(1, ...[...SZ.values()].map(z => (z ? z.cuts.length + 1 : 1))); }\n"
     "    go('schneiden', 0.52, 'Suche Versprecher'); await SP.sleep(30); halt(); gone(); mark(); SP.begin('Automatik');", 1),
    ('Studio-Look: die Szenen stehen bei der Korrektur des Videos',
     "if (a) P.corr[id] = { ...(P.corr[id] || {}), auto: true, a }; }",
     "if (a) { P.corr[id] = { ...(P.corr[id] || {}), auto: true, a }; const sz = SZ.get(id); if (sz) P.corr[id].sz = sz; else delete P.corr[id].sz; } }", 1),
    ('Studio-Look: Musikvideos (mehrere Spuren) werden als Ganzes gemessen; alte Szenen gelten dort nicht weiter',
     "if (c) P.corr[id] = { ...(P.corr[id] || {}), auto: true, a: c }; }",
     "if (c) { P.corr[id] = { ...(P.corr[id] || {}), auto: true, a: c }; delete P.corr[id].sz; } }", 1),
    ('Studio-Look: ein wieder geöffnetes Projekt behält seine Szenen',
     "R.corr[k] = { ...q(c), auto: c.auto === true, ...(isO(c.a) ? { a: q(c.a) } : {}) };",
     "R.corr[k] = { ...q(c), auto: c.auto === true, ...(isO(c.a) ? { a: q(c.a) } : {}) }; const sz = window.SP_STUDIO ? window.SP_STUDIO.sauber(c.sz, k, q) : null; if (sz) R.corr[k].sz = sz;", 1),
    # Regie: ein anderes Video einblenden (docs/ABNAHME.md, V5). Die Zeitleiste und der Ton bleiben, wie sie sind: Für die
    # Dauer der Einblendung kommt nur das Bild aus dem Zusatzvideo (web/app/regie.js, R.einblendung).
    ('Einblendung: das Bild kommt aus dem Zusatzvideo',
     "S = lied ? null : getImg(g, s); let multiOk = false;",
     "EB = !opt.seg && !lied && window.SP_REGIE && window.SP_REGIE.einblendung ? window.SP_REGIE.einblendung(SP, P, g, t) : null, S = lied ? null : EB ? getImg(EB.seg, EB.s) : getImg(g, s); let multiOk = false;", 1),
    ('Einblendung: Farbe des Zusatzvideos',
     "const grade = opt.grade === undefined ? SP.gradeFor(g.asset, P, P.look, s, S) : opt.grade,",
     "const grade = opt.grade === undefined ? (EB ? SP.gradeFor(EB.seg.asset, P, P.look, EB.s, S, { asset: g.asset, s }) : SP.gradeFor(g.asset, P, P.look, s, S)) : opt.grade,", 1),
    ('Einblendung: ohne den Zoom des Hauptvideos',
     "      let z = SP.segZoom(g, t);\n      if (tr === 'zoom') z *= 1 + 0.22 * (1 - SP.ease.out(p));",
     "      let z = EB ? 1 : SP.segZoom(g, t);\n      if (tr === 'zoom') z *= 1 + 0.22 * (1 - SP.ease.out(p));", 1),
    ('Einblendung: eigener Ausschnitt (füllt das Bild)',
     "const fr0 = ke ? { ...g.take.frame, y: SP.lerp(g.take.frame.y, 0, ke) } : g.take.frame, fr = split ? { ...fr0, mode: SP.frameMode(g.take.frame, S.w, S.h, W, H) } : fr0,",
     "const tf = EB ? EB.seg.take.frame : g.take.frame, fr0 = ke ? { ...tf, y: SP.lerp(tf.y, 0, ke) } : tf, fr = split ? { ...fr0, mode: SP.frameMode(tf, S.w, S.h, W, H) } : fr0,", 1),
    ('Einblendung: beim Berechnen das Bild des Zusatzvideos holen',
     "} else img = await grab(g, s);",
     "} else { const EB = window.SP_REGIE && window.SP_REGIE.einblendung ? window.SP_REGIE.einblendung(SP, SP.P, g, t) : null; img = EB ? await grab(EB.seg, EB.s) : await grab(g, s); }", 1),
    ('Einblendung: ein Zusatzvideo gehört zum Projekt, auch wenn es nicht mehr in der Reihe steht',
     "const used = new Set([...P.takes.map(k => k.asset), ...(P.multi ? [P.multi.base, ...P.multi.tracks.map(k => k.asset)] : []), P.music && P.music.asset, P.look.lut]);",
     "const used = new Set([...P.takes.map(k => k.asset), ...(P.multi ? [P.multi.base, ...P.multi.tracks.map(k => k.asset)] : []), P.music && P.music.asset, P.look.lut, ...(P.regie && Array.isArray(P.regie.clips) ? P.regie.clips.map(c => c.asset) : []), ...(P.regie && Array.isArray(P.regie.park) ? P.regie.park.map(c => c.asset) : [])]);", 1),
    # Einblendung in der Vorschau: Das Zusatzvideo läuft als eigenes Element mit (wie eine Spur im Musikvideo) und liegt kurz
    # vorher bereit. Ohne das stünde in der Vorschau ein Standbild, wo im fertigen Video ein Film läuft.
    ('Einblendung in der Vorschau: Bild vom mitlaufenden Element',
     "  function getImg(g, s) {\n    const A = SP.A.get(g.asset); if (!A) return null;\n    const v = cur.el; fresh = null;",
     "  function getImg(g, s) {\n    const A = SP.A.get(g.asset); if (!A) return null;\n    if (g.einblendung) { fresh = null; return PL.trackImg(g.take, s); }\n    const v = cur.el; fresh = null;", 1),
    ('Einblendung in der Vorschau: das Zusatzvideo läuft mit',
     "    curSeg = g;\n    return { g, s };\n  }\n  function prefetch(g) {",
     "    curSeg = g; syncEin(PL.t);\n    return { g, s };\n  }\n"
     "  let einAn = false, einWache = 0;\n"
     "  function syncEin(t) {\n"
     "    const R = window.SP_REGIE, C = !SP.P.multi && SP.P.regie && SP.P.regie.clips, L = R && R.einblendungen && C && C.length ? R.einblendungen(SP) : [];\n"
     "    const soll = new Map(); for (const x of L) { const id = x.seg.take.id; if (t >= x.t0 && t < x.t1) soll.set(id, x); else if (x.t0 > t && x.t0 - t < 1.2 && !soll.has(id)) soll.set(id, x); }\n"
     "    if (!soll.size && !einAn) return;\n"
     "    for (const [id, e] of [...trk]) if (String(id).startsWith('ein-') && !soll.has(id)) { free(e.el); trk.delete(id); }\n"
     "    einAn = soll.size > 0;\n"
     "    // Zwischen zwei Bildern der Vorschau (unter Last können das Zehntelsekunden sein) sieht ein Wächter nach, mit der\n"
     "    // Uhr von jetzt: Sonst liefe das Zusatzvideo in dieser Zeit ungebremst weiter.\n"
     "    if (einAn && PL.playing && !einWache) einWache = setInterval(() => { if (!PL.playing || !einAn) { clearInterval(einWache); einWache = 0; return; } syncEin(PL.jetzt()); }, 80);\n"
     "    for (const x of soll.values()) {\n"
     "      const e = trackEl(x.seg.take), A = SP.A.get(x.seg.asset); if (!e || !A) continue;\n"
     "      const s = t - x.t0, z = SP.clamp(s, 0, Math.max(0, A.dur - 0.04)), el = e.el;\n"
     "      if (el.codec) { el.want(z); continue; }\n"
     "      // Wartet die Vorschau auf ihr Bild, bleibt ihre Uhr stehen. Das Zusatzvideo liefe sonst davon: Ist es mehr als\n"
     "      // 0,1 s voraus, hält es an, bis die Vorschau aufgeholt hat.\n"
     "      if (PL.playing && s >= 0) { const d = el.currentTime - z; if (d > 0.1) { if (!el.paused) el.pause(); } else { if (el.paused && el.readyState >= 2) { if (Math.abs(d) > 0.06 && !el.seeking) el.currentTime = z + 0.03; el.play().catch(() => {}); } if (!el.seeking) { if (d < -0.22) el.currentTime = z + 0.05; else el.playbackRate = Math.abs(d) > 0.018 ? SP.clamp(1 - d * 1.8, 0.8, 1.25) : 1; } } }\n"
     "      else { if (!el.paused) el.pause(); if (Math.abs(el.currentTime - z) > 0.012) { if (el.seeking) e.want = z; else el.currentTime = z; } }\n"
     "    }\n"
     "  }\n"
     "  PL.jetzt = () => (PL.playing ? Math.max(T0, now()) : PL.t);\n"
     "  PL.einStand = () => [...trk].filter(([id]) => String(id).startsWith('ein-')).map(([id, e]) => ({ id, t: e.el.codec ? -1 : +e.el.currentTime.toFixed(2), bereit: e.el.codec ? 4 : e.el.seeking ? 1 : e.el.readyState }));\n"
     "  function prefetch(g) {", 1),
    # Fotos per Ansage („Regie: Foto einblenden“, „Jetzt wird mein Kater eingeblendet.“): Sie kommen zuerst an ihre Stelle,
    # die übrigen Fotos verteilt die Automatik wie bisher. Ist „Bilder einsetzen“ aus, kommen nur die angesagten.
    ('Fotos per Ansage: zuerst an ihre Stelle',
     "if (opt.imgs) { SP.live(P => { const r = SP.autoImages(P, cl ? cl.bilder.map(b => {",
     "const RB = RG && RG.bilder ? RG.bilder() : []; if (opt.imgs || RB.length) { SP.live(P => { const r = SP.autoImages(P, RB.concat(cl ? cl.bilder.map(b => {", 1),
    ('Fotos per Ansage: Rest der Zeile',
     ".filter(b => b.word >= 0) : null); res.images = r.n;",
     ".filter(b => b.word >= 0) : []), !opt.imgs); res.images = r.n;", 1),
    ('Fotos per Ansage: nur die angesagten, wenn Bilder sonst aus sind (1)',
     "SP.autoImages = (P, plan) => {",
     "SP.autoImages = (P, plan, nur) => {", 1),
    ('Fotos per Ansage: nur die angesagten, wenn Bilder sonst aus sind (2)',
     "|| put(q.id, q.word, 1.5, q.layout))) left.delete(q.id);",
     "|| put(q.id, q.word, 1.5, q.layout))) left.delete(q.id); if (nur) return { n, left: 0 };", 1),
    # Profi-Werkzeuge: Einblendungen stehen in der Zeitleiste (Spur „Einblendung“), damit man sieht, wo das andere Video liegt.
    # Ein- und ausgeschaltet werden sie unter „Deine Ansagen“.
    ('Einblendung in der Zeitleiste: die Spur gibt es auch ohne Bilder und Texte',
     "ov = SP.P.images.length || SP.P.texts.length, k = m ? 1 : TL.scale; let y = 0;",
     "ov = SP.P.images.length || SP.P.texts.length || (SP.P.regie && SP.P.regie.clips && SP.P.regie.clips.length), k = m ? 1 : TL.scale; let y = 0;", 1),
    ('Einblendung in der Zeitleiste: ein Feld je Einblendung',
     "      const [oy, oe] = G.ovl, hh = oe - oy;\n",
     "      const [oy, oe] = G.ovl, hh = oe - oy;\n"
     "      if (window.SP_REGIE && window.SP_REGIE.einblendungen && !SP.P.multi) for (const c of window.SP_REGIE.einblendungen(SP)) { const a = xt(c.t0), b = xt(c.t1); if (b < L0 || a > W) continue; const A = SP.A.get(c.seg.asset); chip(a, oy, b - a, hh, '#6f8c99', 'Video: ' + (A ? A.name.replace(/\\.[^.]+$/, '') : 'fehlt'), {}); }\n", 1),
    ('Einblendung: Looks per Ansage gelten wie an dieser Stelle im Hauptvideo (1)',
     "SP.gradeFor = (assetId, P = SP.P, look = P.look, src, bild) => {",
     "SP.gradeFor = (assetId, P = SP.P, look = P.look, src, bild, zvon) => {", 1),
    ('Einblendung: Looks per Ansage gelten wie an dieser Stelle im Hauptvideo (2)',
     "window.SP_REGIE.an(SP, assetId, src) : null;",
     "window.SP_REGIE.an(SP, zvon ? zvon.asset : assetId, zvon ? zvon.s : src) : null;", 1),
    # In einer Einblendung und an ihrem Ende kein Übergang: Dessen „altes Bild“ wäre das Hauptvideo, das dort nicht zu sehen ist.
    ('Einblendung: Übergänge fragen die Regie auch ohne angesagte Blende',
     "const own = !plan && RC.length && window.SP_REGIE ? window.SP_REGIE.uebergang(SP, s) : undefined;",
     "const own = !plan && (RC.length || EK) && window.SP_REGIE ? window.SP_REGIE.uebergang(SP, s) : undefined;", 1),
    ('Einblendung: Übergänge neu bestimmen, wenn sich die Einblendungen ändern',
     "RC = (SP.P.regie && SP.P.regie.cuts) || [], key = `${m.trans}|${m.transAll}|${plan ? plan.join(',') : ''}|${RC.map(c => c.asset + c.s + c.art).join(',')}`;",
     "RC = (SP.P.regie && SP.P.regie.cuts) || [], EK = SP.P.multi ? '' : ((SP.P.regie && SP.P.regie.clips) || []).map(c => c.asset + c.take + c.s + c.dur + (c.s1 || '')).join(','), key = `${m.trans}|${m.transAll}|${plan ? plan.join(',') : ''}|${RC.map(c => c.asset + c.s + c.art).join(',')}|${EK}`;", 1),
    # Ton am Schnitt zum Aussuchen (docs/ABNAHME.md, Q1 bis Q6): web/app/schnittton.js kennt die Töne und rechnet die neuen.
    # Die Seite fragt dort nach, welcher Ton an einem Übergang erklingt (P.audio.cut), statt immer den Wisch zu nehmen.
    ('Ton am Schnitt: Baustein laden',
     '<script src="app/studio.js"></script>\n', '<script src="app/studio.js"></script>\n<script src="app/schnittton.js"></script>\n', 1),
    ('Ton am Schnitt: Vorgabe im Projekt',
     "vol: 1, sfx: false, fx: 'leicht' },", "vol: 1, sfx: false, fx: 'leicht', cut: 'wisch' },", 1),
    ('Ton am Schnitt: bleibt beim Öffnen eines Projekts erhalten (unbekannte Werte werden zum Wisch)',
     "sfx: bool(u.sfx, false), fx: u.fx === 'kino' ? 'kino' : 'leicht' };",
     "sfx: bool(u.sfx, false), fx: u.fx === 'kino' ? 'kino' : 'leicht', cut: window.SP_TON ? window.SP_TON.gueltig(u.cut) : 'wisch' };", 1),
    ('Ton am Schnitt: die neuen Töne rechnet der Baustein',
     "    const key = kind + ctx.sampleRate; if (fx[key]) return fx[key];\n",
     "    const key = kind + ctx.sampleRate; if (fx[key]) return fx[key];\n"
     "    if (window.SP_TON && window.SP_TON.ARTEN[kind] && window.SP_TON.ARTEN[kind].eigen) return (fx[key] = window.SP_TON.puffer(ctx, kind));\n", 1),
    ('Ton am Schnitt: an Übergängen erklingt der gewählte Ton (oder keiner)',
     "    for (const g of SP.tl.segs) { const tr = SP.transOf(g); if (tr && tr !== 'keiner') out.push({ t: Math.max(0, g.t0 - 0.16), kind: 'wisch', vol: 0.5 }); }\n",
     "    const ton = window.SP_TON ? window.SP_TON.amSchnitt(SP.P.audio.cut) : { kind: 'wisch', vor: 0.16, vol: 0.5 };\n"
     "    if (ton) for (const g of SP.tl.segs) { const tr = SP.transOf(g); if (tr && tr !== 'keiner') out.push({ t: Math.max(0, g.t0 - ton.vor), kind: ton.kind, vol: ton.vol }); }\n", 1),
    ('Ton am Schnitt: zum Anhören braucht der Baustein die Töne der Seite',
     "  SP.fxEvents = () => {\n", "  SP.fxBuffer = fxBuffer;\n  SP.fxEvents = () => {\n", 1),
    ('Ton am Schnitt: Auswahl in den Werkzeugen für Profis (Ton → Effekte), die Wahl ist sofort zu hören',
     "options: { leicht: 'Leicht', kino: 'Kino' }, get: () => a.fx, set: (P, v) => { P.audio.fx = v; } })));",
     "options: { leicht: 'Leicht', kino: 'Kino' }, get: () => a.fx, set: (P, v) => { P.audio.fx = v; } }),"
     " a.sfx && window.SP_TON && U.select({ label: 'Ton am Schnitt', options: Object.fromEntries(window.SP_TON.LISTE.map(k => [k, window.SP_TON.ARTEN[k].name])), get: () => window.SP_TON.gueltig(a.cut), set: (P, v) => { P.audio.cut = window.SP_TON.gueltig(v); window.SP_TON.probe(SP, v); } })));", 1),
    ('Ton am Schnitt: die Automatik nimmt den Ton, den du dir ausgesucht hast (einfacher Modus), der Stil überschreibt ihn nicht',
     "P.audio.sfx = !!st.sfx; P.audio.fx = st.sfx || 'leicht';",
     "P.audio.sfx = !!st.sfx; P.audio.fx = st.sfx || 'leicht'; if (opt.schnitt && window.SP_TON && window.SP_TON.ARTEN[opt.schnitt]) { P.audio.cut = opt.schnitt; if (opt.schnitt !== 'aus') P.audio.sfx = true; }", 1),
    # Bilder per Ansage dürfen so lange stehen, wie angesagt („zehn Sekunden“, bis „Regie: zurück“): Die Grenze von 4,5 Sekunden
    # gilt weiter für alle Bilder, die die Automatik von sich aus verteilt.
    ('Bilder per Ansage: so lange wie angesagt (1)',
     "put = (id, word, dur, layout) => {",
     "put = (id, word, dur, layout, max) => {", 1),
    ('Bilder per Ansage: so lange wie angesagt (2)',
     "let d = SP.clamp(dur, 1.3, 4.5);",
     "let d = SP.clamp(dur, 1.3, max || 4.5);", 1),
    ('Bilder per Ansage: so lange wie angesagt (3)',
     "if (left.has(q.id) && (put(q.id, q.word, q.dur || durAt(q.word), q.layout) || put(q.id, q.word, 1.5, q.layout)))",
     # q.wieder: Ein angesagtes Bild darf auch ein zweites Mal kommen („Regie: Bild eins“ am Anfang und am Ende)
     "if ((left.has(q.id) || q.wieder) && (put(q.id, q.word, q.dur || durAt(q.word), q.layout, q.max) || put(q.id, q.word, 1.5, q.layout)))", 1),
    # Pegel ausgleichen: Ein Video ohne Sprecher (gleichmäßiges Geräusch, oder laut Mitschrift weniger als 8 Wörter) wird nicht
    # angeglichen. Vorher galt sein Hintergrundgeräusch als sehr leise Stimme und wurde um bis zu 14 dB aufgedreht (gemessen am
    # 14. Dezember 2026: Rauschen bei −50 dBFS kam mit −32 dBFS heraus, die Stimme daneben mit −16).
    ('Pegel ausgleichen: Videos ohne Sprecher bleiben, wie sie sind (1)',
     "  SP.speechLevel = A => {\n    if (A.spLevel !== undefined) return A.spLevel; const v = [];",
     "  SP.hasSpeaker = A => {\n"
     "    if (!A || !A.env) return false;\n"
     "    const W = SP.P.words || {}, n = (W[A.id] || []).length, irgendwo = Object.keys(W).some(id => (W[id] || []).length >= 8), key = n + (irgendwo ? '|m' : '|o');\n"
     "    if (A._spk && A._spk.key === key) return A._spk.v;\n"
     "    // gleichmäßig laut (weniger als 9 dB zwischen leise und laut): Rauschen, Wind, Raumton. Mit Mitschrift im Projekt zählt sie.\n"
     "    const v = SP.pct(A.env, 0.97) - SP.pct(A.env, 0.08) >= 9 && !(irgendwo && n < 8);\n"
     "    A._spk = { key, v }; return v;\n"
     "  };\n"
     "  SP.speechLevel = A => {\n    if (!SP.hasSpeaker(A)) return null;\n    if (A.spLevel !== undefined) return A.spLevel; const v = [];", 1),
    # Die Stimmbearbeitung (Klang, Zischlaute, Kompressor) gilt nur Videos mit Sprecher. Der Kompressor hebt alles Leise um
    # etwa 7 dB an; bei einem Video ohne Sprecher ist das nur das Geräusch. Ein solches Video wartet wie Musik und Geräusche
    # die 6 ms des Kompressors ab (late), sonst käme sein Ton früher als die Stimme.
    ('Stimmbearbeitung: nur für Videos mit Sprecher (1)',
     "  function voiceChain(ctx, out, A) {\n    const o = SP.P.audio, inn = ctx.createGain(); if (!o.clean || SP.audioRaw) { inn.connect(out); return { inn }; }",
     "  function voiceChain(ctx, out, A, late) {\n    const o = SP.P.audio, inn = ctx.createGain(); if (!o.clean || SP.audioRaw) { inn.connect(out); return { inn }; }\n    if (!SP.hasSpeaker(A)) { inn.connect(late || out); return { inn }; }", 1),
    ('Stimmbearbeitung: nur für Videos mit Sprecher (2)',
     "if (!c) { c = voiceChain(ctx, out, A); voices.set(A, c); } return c; }; let nextSeg = 0;",
     "if (!c) { c = voiceChain(ctx, out, A, late); voices.set(A, c); } return c; }; let nextSeg = 0;", 1),
    ('Pegel ausgleichen: Videos ohne Sprecher bleiben, wie sie sind (2)',
     "  SP.levelCurve = A => {\n    if (A.lvl) return A.lvl; const E = A.env; if (!E) return null;",
     "  SP.levelCurve = A => {\n    if (!SP.hasSpeaker(A)) return null;\n    if (A.lvl) return A.lvl; const E = A.env; if (!E) return null;", 1),
    # Vorschaubilder einmal lesen (Politur, 17. Dezember 2026): Farbe (SP.autoCorr) und Person (SP.findSubject) lasen jedes
    # Vorschaubild für sich aus der Grafikeinheit, manche mehrmals. Chrome warnte dabei je Bild („Multiple readback
    # operations …“), und jedes Lesen wartet auf die Grafikeinheit. Jetzt einmal je Bild, danach aus dem Speicher.
    ('Vorschaubilder: Bildpunkte einmal lesen',
     "  SP.thumbs = async A => {",
     "  // Bildpunkte eines Vorschaubilds, einmal gelesen und gemerkt (die Bilder ändern sich nicht mehr)\n"
     "  SP.thumbPx = t => t.px || (t.px = t.c.getContext('2d').getImageData(0, 0, t.c.width, t.c.height).data);\n"
     "  SP.thumbs = async A => {", 1),
    ('Vorschaubilder: Farbe liest gemerkte Bildpunkte',
     "const c = T[q].c, w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data;",
     "const c = T[q].c, w = c.width, h = c.height, d = SP.thumbPx(T[q]);", 1),
    ('Vorschaubilder: Person liest gemerkte Bildpunkte',
     "const d = t.c.getContext('2d').getImageData(0, 0, W, H).data, l = new Float32Array(n);",
     "const d = SP.thumbPx(t), l = new Float32Array(n);", 1),
    # Ganze Sätze (docs/ABNAHME.md, W2 bis W5): kein Schnitt nimmt ein Wort weg, das gesprochen und gewollt ist.
    # W2, W3: Bei Wiederholungen („bla bla bla, bla bla bla“) bleibt Whisper oft in einer Schleife hängen. Bisher brach der
    # Arbeiter dort ab, und alles danach im selben Fenster (bis zu 28 s) fehlte in der Mitschrift; die Automatik schnitt die
    # Sprache ohne Wörter dann als Geräusch heraus. Jetzt nimmt er die Schleife zurück, verbietet das Wort, mit dem sie wieder
    # anfinge, und schreibt weiter. Höchstens dreimal je Fenster und nicht in den letzten 1,5 s: dann wie bisher Schluss
    # (und die Seite versucht es wie bisher mit einem anderen Vorspann).
    ('Mitschrift: Schleife zeigt auch ihre Länge', "if (ok) return len * (rep - 1); }\\n    return 0;",
     "if (ok) return { drop: len * (rep - 1), len }; }\\n    return null;", 1),
    ('Mitschrift: nach einer Schleife weiterschreiben', "cutLoop = false;\\n    for (let i = 0; i < 224; i++) {",
     "cutLoop = false, heal = 0;\\n    for (let i = 0; i < 224; i++) {", 1),
    ('Mitschrift: Schleife zurücknehmen und weiter',
     "const l = looping(seq); if (l) { let drop = l; while (drop > 0 && seq.length) { if (seq.pop() < T.eot) drop--; } cutLoop = true; break; }",
     "const l = looping(seq); if (l) { let drop = l.drop; while (drop > 0 && seq.length) { if (seq.pop() < T.eot) drop--; } "
     "let at = 0; for (let k = seq.length - 1; k >= 0; k--) if (seq[k] >= T.ts0) { at = (seq[k] - T.ts0) * 0.02; break; } "
     "if (heal >= 3 || at > x.length / SR - 1.5) { cutLoop = true; break; } heal++; "
     "const txt = seq.filter(t => t < T.eot), ban = txt[txt.length - l.len]; freeKv(state); state = { hidden, kv: emptyKv(), started: false }; "
     "L = await step(state, [...pre, T.sot, lang, T.transcribe, ...seq]); if (ban !== undefined) L[ban] = -Infinity; continue; }", 1),
    ('Mitschrift: wie oft eine Schleife zurückgenommen wurde', "loop: cutLoop, ms:", "loop: cutLoop, heal, ms:", 1),
    # W4: Gewollte Wiederholungen sind keine Versprecher. Dreimal und öfter dasselbe Wort („komm, komm, komm“), mit Komma
    # („wirklich, wirklich“) oder ohne Zögern („Hallo hallo“) bleibt; gestottert wird an kleinen Wörtern („ich ich“). Ein
    # neuer Anlauf ist keine Folge aus immer demselben Wort („bla bla, bla bla“) und keine kurze Wendung, die ohne Zögern ganz
    # wiederholt wird und dort endet („und so weiter, und so weiter.“).
    ('Versprecher-Suche: gewollt doppelte Wörter bleiben',
     "{ const I = live(); for (let p = 1; p < I.length; p++) { const a = I[p - 1], b = I[p], x = W[a], y = W[b]; if (x.k !== y.k) continue; if (x.t === y.t && !DOUBLE.has(x.t) && !closed(x.raw)) { const art = /^(der|die|das|den|dem)$/.test(x.t); if (art ? (y.gap >= 0.2 && !/,$/.test(x.raw)) || y.gap >= 0.35 : y.gap >= 0.06 || FUNC.has(x.t) || x.t.length > 3) mark(a, a, 'stotter', 'doppeltes Wort'); } else if (stub(x.t, y.t) && !FUNC.has(x.t) && y.gap >= 0.12 && x.t.length <= 4) mark(a, a, 'stotter', 'abgebrochenes Wort'); } }",
     "{ const I = live(), lauf = p => { let n = 1; for (let q = p - 1; q >= 0 && W[I[q]].t === W[I[p]].t && W[I[q]].k === W[I[p]].k; q--) n++; for (let q = p + 1; q < I.length && W[I[q]].t === W[I[p]].t && W[I[q]].k === W[I[p]].k; q++) n++; return n; }, komma = t => /,[\"“”)]?$/.test(t);\n"
     "      for (let p = 1; p < I.length; p++) { const a = I[p - 1], b = I[p], x = W[a], y = W[b]; if (x.k !== y.k) continue; if (x.t === y.t && !DOUBLE.has(x.t) && !closed(x.raw)) { const art = /^(der|die|das|den|dem)$/.test(x.t); if (art ? (y.gap >= 0.2 && !/,$/.test(x.raw)) || y.gap >= 0.35 : (FUNC.has(x.t) && !(VERBEN.has(x.t) && komma(x.raw))) || (y.gap >= 0.2 && !komma(x.raw) && lauf(p) < 3)) mark(a, a, 'stotter', 'doppeltes Wort'); } else if (stub(x.t, y.t) && !FUNC.has(x.t) && !DOUBLE.has(x.t) && !komma(x.raw) && y.gap >= 0.12 && x.t.length <= 4) mark(a, a, 'stotter', 'abgebrochenes Wort'); } }", 1),
    ('Versprecher-Suche: gewollte Wiederholung ist kein neuer Anlauf', "          if (tm > 30) continue;\n",
     "          if (tm > 30) continue;\n"
     "          // Gewollt wiederholt: immer dasselbe Wort („bla bla, bla bla“, „nein, nein, nein, nein“), oder eine kurze Wendung, ohne Zögern\n"
     "          // ganz wiederholt, und dort endet der Satz oder Satzteil („und so weiter, und so weiter.“). Ein neuer Anlauf geht weiter.\n"
     "          const unit = []; for (let q = 0; q < L; q++) unit.push(at(i + q).t);\n"
     "          const zuEnde = j + L >= N || closed(at(j + L - 1).raw) || /,[\"“”)]?$/.test(at(j + L - 1).raw) || at(j + L).gap >= 0.5 || at(j + L).k !== at(j).k;\n"
     "          if ((unit.every(t => t === unit[0]) && !FUNC.has(unit[0])) || (!core.length && L <= 3 && gapJ < 0.5 && zuEnde)) continue;\n", 1),
    # W5: Pausen beginnen nach dem gehörten Ende eines Worts und enden vor seinem gehörten Beginn (app/wortgrenzen.js), mit
    # derselben Luft wie an lauter Sprache. Bisher galt das nur für Wörter aus einer Datei; mitgeschriebene leise Satzenden
    # („… bewegt.“) lagen unter der Schwelle für Sprache, und der Pausenschnitt nahm ihr Ende mit.
    ('Pausen: gehörte Wörter bleiben ganz',
     "    const words = ['srt', 'json', 'beispiel'].includes(SP.P.wordSrc[k.asset]) ? SP.P.words[k.asset] || [] : [];\n"
     "    const out = [];\n"
     "    const push = (a, b, kind) => {\n"
     "      for (const w of words) {            // ein gehörtes Wort nie wegschneiden, auch wenn es leise ist\n"
     "        if (w.e <= a || w.s >= b) continue;\n"
     "        const m = (w.s + w.e) / 2;\n"
     "        if (m - a < b - m) a = Math.max(a, w.e + 0.03); else b = Math.min(b, w.s - 0.03);\n"
     "      }\n",
     "    // Wörter aus einer Datei gelten ganz; mitgeschriebene dort, wo Vosk ihre Grenze gehört hat (h, app/wortgrenzen.js). Nach der\n"
     "    // Zeit geordnet und mit einem Zeiger durchlaufen, denn die Pausen kommen der Reihe nach (schnell auch beim Ziehen am Regler)\n"
     "    const all = ['srt', 'json', 'beispiel'].includes(SP.P.wordSrc[k.asset]), words = (SP.P.words[k.asset] || []).filter(w => all || w.h).sort((x, y) => x.s - y.s);\n"
     "    const out = []; let q = 0;\n"
     "    const push = (a, b, kind) => {\n"
     "      while (q < words.length && words[q].e <= a) q++;\n"
     "      for (let i = q; i < words.length && words[i].s < b; i++) {            // ein gehörtes Wort nie wegschneiden, auch wenn es leise ist\n"
     "        const w = words[i]; if (w.e <= a || w.s >= b) continue;\n"
     "        const m = (w.s + w.e) / 2, h = all ? 3 : w.h;\n"
     "        // Luft nach dem gehörten Ende und vor dem gehörten Beginn wie an lauter Sprache (bei Wörtern aus einer Datei wie bisher)\n"
     "        if (m - a < b - m) { if (h & 2) a = Math.max(a, w.e + (all ? 0.03 : o.air * 1.15)); } else if (h & 1) b = Math.min(b, w.s - (all ? 0.03 : o.air));\n"
     "      }\n", 1),
    # Belichtung und Kontrast (docs/ABNAHME.md, B4 bis B16): web/app/belichtung.js misst das Bild am Gesicht und stellt
    # Belichtung, Schwarzpunkt, Mitten, Lichter und Kontrast ein. Bisher richtete sich die Belichtung nach der Mitte des
    # ganzen Bildes: Eine helle Wand machte das Gesicht dunkler, gut belichtete helle Bilder wurden grau, zu dunkle blieben
    # dunkel. Schwarzpunkt und Mitten (bp, mt) sind neue Werte der Korrektur, nur für die Automatik. Der Grader wendet sie
    # als eigene Tonwertkurve vor der Kurve der Regler an, über die Helligkeit: Die Farben bleiben im Verhältnis, ein
    # aufgehelltes Gesicht wird nicht blass. Alte Projekte haben diese Werte nicht: Ihre Kurve bleibt, wie sie war.
    ('Belichtung: Modul laden',
     '<script src="app/studio.js"></script>\n', '<script src="app/studio.js"></script>\n<script src="app/belichtung.js"></script>\n', 1),
    ('Belichtung: Schwarzpunkt und Mitten als Werte der Korrektur',
     "  SP.CORR0 = { exp: 0, con: 0, hi: 0, sh: 0, wh: 0, bl: 0, temp: 0, tint: 0, sat: 0, vib: 0 };",
     "  SP.CORR0 = { exp: 0, con: 0, hi: 0, sh: 0, wh: 0, bl: 0, temp: 0, tint: 0, sat: 0, vib: 0, bp: 0, mt: 0 };      // bp, mt: Schwarzpunkt und Mitten der Automatik (app/belichtung.js)", 1),
    ('Belichtung: die Automatik misst mit app/belichtung.js',
     "  SP.autoCorr = (A, nur) => {\n    const T = (nur || A.thumbs || []).slice(0, 40); if (T.length < 2) return null;      // nur: die Bilder einer Szene (app/studio.js)\n",
     "  SP.autoCorr = (A, nur) => {\n    if (window.SP_BELICHTUNG) return window.SP_BELICHTUNG.messen(SP, A, nur);      // Belichtung und Kontrast (app/belichtung.js)\n"
     "    const T = (nur || A.thumbs || []).slice(0, 40); if (T.length < 2) return null;      // nur: die Bilder einer Szene (app/studio.js)\n", 1),
    ('Belichtung: Grader kennt die Tonwertkurve der Automatik (Schalter)',
     "uniform vec2 px; uniform vec3 wb, shC, hiC; uniform float glow, lod, ex, sat, vib, fade, sharp, grain, vig, bw, lutAmt, lutN, seed, asp, gs;",
     "uniform vec2 px; uniform vec3 wb, shC, hiC; uniform float glow, lod, ex, sat, vib, fade, sharp, grain, vig, bw, lutAmt, lutN, seed, asp, gs, ton;", 1),
    ('Belichtung: Grader liest die Tonwertkurve der Automatik (zweite Zeile der Kurve)',
     "float curve(float x){ float f = clamp(x,0.0,1.0)*255.0; int i = int(floor(f)); float a = texelFetch(cur, ivec2(i,0), 0).r, b = texelFetch(cur, ivec2(min(i+1,255),0), 0).r; return mix(a, b, fract(f)); }\n",
     "float curve(float x){ float f = clamp(x,0.0,1.0)*255.0; int i = int(floor(f)); float a = texelFetch(cur, ivec2(i,0), 0).r, b = texelFetch(cur, ivec2(min(i+1,255),0), 0).r; return mix(a, b, fract(f)); }\n"
     "float tonw(float x){ float f = clamp(x,0.0,1.0)*255.0; int i = int(floor(f)); float a = texelFetch(cur, ivec2(i,1), 0).r, b = texelFetch(cur, ivec2(min(i+1,255),1), 0).r; return mix(a, b, fract(f)); }\n", 1),
    ('Belichtung: Tonwertkurve der Automatik vor der Kurve der Regler, über die Helligkeit',
     "  c = pow(max(lin, 0.0), vec3(1.0/2.2));\n  float l = luma(c);",
     "  c = pow(max(lin, 0.0), vec3(1.0/2.2));\n"
     "  if (ton > 0.5) { float l0 = luma(c); c *= min(tonw(l0) / max(l0, 0.004), 1.0 / max(max(c.r, max(c.g, c.b)), 0.001)); }      // Schwarzpunkt und Mitten der Automatik: Farben bleiben im Verhältnis, keine läuft dabei an den Anschlag\n"
     "  float l = luma(c);", 1),
    ('Belichtung: Grader holt den Schalter',
     "'lutAmt', 'lutN', 'seed', 'asp', 'gs']) this.loc[n] = gl.getUniformLocation(p, n);",
     "'lutAmt', 'lutN', 'seed', 'asp', 'gs', 'ton']) this.loc[n] = gl.getUniformLocation(p, n);", 1),
    ('Belichtung: Grader lädt beide Kurven (Regler und Looks; Automatik)',
     "      const key = [g.con, g.hi, g.sh, g.wh, g.bl].map(x => x.toFixed(4)).join();\n"
     "      if (key !== this.key) { this.key = key; gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 256, 1, 0, gl.RED, gl.FLOAT, SP.gradeCurve(g)); }\n",
     "      const ton = window.SP_BELICHTUNG && (g.bp || g.mt) ? 1 : 0, key = [g.con, g.hi, g.sh, g.wh, g.bl, g.bp || 0, g.mt || 0].map(x => x.toFixed(4)).join();\n"
     "      if (key !== this.key) { this.key = key; const k = new Float32Array(512), t = ton && window.SP_BELICHTUNG.ton(g); k.set(SP.gradeCurve(g)); if (t) k.set(t, 256); gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 256, 2, 0, gl.RED, gl.FLOAT, k); }\n"
     "      gl.uniform1f(L.ton, ton);\n", 1),
    ('Belichtung: Ersatzweg ohne WebGL2 kennt die Mitten ungefähr',
     "  SP.gradeFilter = g => (g ? `brightness(${(Math.pow(2, g.exp) * (1 + g.sh * 0.06)).toFixed(3)})",
     "  SP.gradeFilter = g => (g ? `brightness(${(Math.pow(2, g.exp) * (1 + g.sh * 0.06) * (1 + (g.mt || 0) * 0.25)).toFixed(3)})", 1),
    # Looks: Die Farbe in Tiefen und Lichtern (Teal und Orange in „Hollywood“) färbte auch reines Schwarz und reines Weiß.
    # Schwarz wurde dunkles Petrol, Weiß lief im Rot an den Anschlag (Testclip: 4 % der Bildpunkte). Ebenso hob die
    # Lebendigkeit (TikTok) die Farbe fast weißer Flächen über den Anschlag. Jetzt bleiben Schwarz und Weiß sauber; die
    # Tiefen und Lichter dazwischen behalten ihre Farbe. Bei den Lichtern zählt der hellste Kanal: Eine warme helle Wand hat
    # mehr Rot, als ihre Helligkeit sagt. Ebenso wirkt die Kurve (Kontrast, Lichter) nah am Weiß über die Helligkeit statt je
    # Kanal, und der Teil über die Helligkeit hebt keinen Kanal über den Anschlag: Eine warme helle Fläche behält ihre Farbe,
    # statt dass ihr Rot allein anläuft.
    ('Looks: Schwarz und Weiß bleiben ohne Farbstich',
     "  c += shC * (1.0 - l2) * (1.0 - l2) * 1.2 + hiC * l2 * l2 * 1.2;",
     "  c += shC * (1.0 - l2) * (1.0 - l2) * 1.2 * smoothstep(0.02, 0.15, l2) + hiC * l2 * l2 * 1.2 * (1.0 - smoothstep(0.88, 1.0, mx));", 1),
    ('Looks: Lebendigkeit lässt fast Weißes weiß (keine Farbe läuft an den Anschlag)',
     "  c = l2 + d * (1.0 + sat) * (1.0 + vib * (1.0 - s) * (1.0 - 0.6 * skin));",
     "  c = l2 + d * (1.0 + sat) * (1.0 + vib * (1.0 - s) * (1.0 - 0.6 * skin) * (1.0 - smoothstep(0.85, 1.0, mx)));", 1),
    # Weißabgleich: Weiß bleibt weiß. Bisher verstärkte der Abgleich auch reines Weiß in einem Kanal, und die Schulter dahinter
    # drückte alles über 0,86 herunter: Jeder Weißabgleich machte Weiß grau (überbelichtete Wand: 1,00 → 0,96). Jetzt läuft der
    # Abgleich erst ganz oben zum Weiß hin aus (ab 0,9 linear, das sind 0,95 auf dem Bildschirm): Reines Weiß bleibt neutral,
    # alles darunter bekommt den Abgleich wie bisher. Die Schulter gilt nur noch beim Aufhellen; sie drückt auch Weiß herunter.
    ('Weißabgleich: Weiß bleibt weiß',
     "  vec3 lin = pow(max(c, 0.0), vec3(2.2)) * wb * exp2(ex);\n  if (ex > 0.0 || wb.r > 1.0 || wb.b > 1.0) lin = shoulder(lin);",
     "  vec3 lin = pow(max(c, 0.0), vec3(2.2));\n"
     "  lin *= mix(wb, vec3(1.0), smoothstep(0.9, 1.0, max(lin.r, max(lin.g, lin.b)))) * exp2(ex);      // Weißabgleich läuft ganz oben zum Weiß hin aus\n"
     "  if (ex > 0.0) lin = shoulder(lin);", 1),
    ('Kurve: fast Weißes über die Helligkeit, keine Farbe läuft an den Anschlag',
     "  float nl = curve(l); vec3 pc = vec3(curve(c.r), curve(c.g), curve(c.b)); vec3 rc = c * (nl / max(l, 0.004));\n  c = mix(rc, pc, 0.62);",
     "  float nl = curve(l); vec3 pc = vec3(curve(c.r), curve(c.g), curve(c.b)); float m0 = max(c.r, max(c.g, c.b)); vec3 rc = c * min(nl / max(l, 0.004), 1.0 / max(m0, 0.001));      // nah am Weiß über die Helligkeit: kein Kanal läuft allein an den Anschlag\n"
     "  c = mix(rc, pc, 0.62 * (1.0 - smoothstep(0.85, 1.0, m0)));", 1),
    # Bildbearbeitung mit einem Regler (Ibo, 18. Dezember 2026): wie stark die App das Bild bearbeitet, von 0 % (dein Video,
    # wie du es gefilmt hast) bis 100 % (alles: Belichtung und Kontrast der Automatik, Look des Stils, Schärfe, Korn, dunkle
    # Ränder). Der Grader mischt am Ende das Original mit dem bearbeiteten Bild, so wie eine Ebene mit Deckkraft. Bei 0 %
    # bleibt der Grader ganz weg; bei 100 % ist das Bild Punkt für Punkt dasselbe wie bisher (docs/ABNAHME.md, B17).
    ('Bildbearbeitung: Stärke im neuen Projekt',
     "    look: { name: 'natur', amount: 1, vignette: 0, sharp: 0, grain: 0, glow: 0, lut: null, lutAmt: 1 },",
     "    look: { name: 'natur', amount: 1, vignette: 0, sharp: 0, grain: 0, glow: 0, lut: null, lutAmt: 1, staerke: 1 },      // staerke: wie stark die Bildbearbeitung wirkt, 0 Original bis 1 voll", 1),
    ('Bildbearbeitung: Stärke bleibt beim Speichern und Öffnen erhalten',
     "lutAmt: num(l.lutAmt, 0, 1, 1) };",
     "lutAmt: num(l.lutAmt, 0, 1, 1), staerke: num(l.staerke, 0, 1, 1) };", 1),
    ('Bildbearbeitung: bei 0 % das Original',
     "    if (SP.gradeOff) return null;\n",
     "    if (SP.gradeOff) return null;\n"
     "    const stk = typeof look.staerke === 'number' && isFinite(look.staerke) ? SP.clamp(look.staerke, 0, 1) : 1; if (stk < 0.005) return null;      // Bildbearbeitung aus: das Original\n", 1),
    ('Bildbearbeitung: Stärke geht mit an den Grader',
     "    return flat ? null : g;\n  };",
     "    g.staerke = stk;\n    return flat ? null : g;\n  };", 1),
    ('Bildbearbeitung: Grader kennt die Stärke',
     "lutAmt, lutN, seed, asp, gs, ton;",
     "lutAmt, lutN, seed, asp, gs, ton, stk;", 1),
    ('Bildbearbeitung: Grader merkt sich das Original',
     "void main(){\n  vec3 c = texture(u, v).rgb;\n",
     "void main(){\n  vec3 c = texture(u, v).rgb, c0 = c;\n", 1),
    ('Bildbearbeitung: Grader mischt Original und Bearbeitung nach der Stärke',
     "  c += (hash(v / px + seed * 5.1) - 0.5) / 255.0;",
     "  if (stk < 1.0) c = mix(c0, c, stk);      // Stärke der Bildbearbeitung: 0 das Original, 1 alles (auch Schärfe, Korn und Rand)\n"
     "  c += (hash(v / px + seed * 5.1) - 0.5) / 255.0;", 1),
    ('Bildbearbeitung: Grader holt die Stärke',
     "'lutAmt', 'lutN', 'seed', 'asp', 'gs', 'ton']) this.loc[n]",
     "'lutAmt', 'lutN', 'seed', 'asp', 'gs', 'ton', 'stk']) this.loc[n]", 1),
    ('Bildbearbeitung: Grader setzt die Stärke',
     "      gl.uniform1f(L.ton, ton);\n",
     "      gl.uniform1f(L.ton, ton); gl.uniform1f(L.stk, g.staerke ?? 1);\n", 1),
    ('Bildbearbeitung: Ersatzweg ohne WebGL2 nimmt die Stärke mit',
     "  SP.gradeFilter = g => (g ? `brightness(${(Math.pow(2, g.exp) * (1 + g.sh * 0.06) * (1 + (g.mt || 0) * 0.25)).toFixed(3)}) contrast(${(1 + g.con * 0.55 - g.fade * 0.2).toFixed(3)}) saturate(${Math.max(0, (1 + g.sat) * (1 + g.vib * 0.5) * (1 - g.bw)).toFixed(3)}) sepia(${SP.clamp(g.temp * 0.35, 0, 1).toFixed(3)})` : '');",
     "  SP.gradeFilter = g => { if (!g) return ''; const s = g.staerke ?? 1, m = x => 1 + (x - 1) * s;      // Stärke der Bildbearbeitung: jeder Filter anteilig\n"
     "    return `brightness(${m(Math.pow(2, g.exp) * (1 + g.sh * 0.06) * (1 + (g.mt || 0) * 0.25)).toFixed(3)}) contrast(${m(1 + g.con * 0.55 - g.fade * 0.2).toFixed(3)}) saturate(${Math.max(0, m((1 + g.sat) * (1 + g.vib * 0.5) * (1 - g.bw))).toFixed(3)}) sepia(${(SP.clamp(g.temp * 0.35, 0, 1) * s).toFixed(3)})`; };", 1),
    ('Bildbearbeitung: ein Bild lässt sich mit anderem Look zeichnen (Vorschau des Reglers)',
     "(EB ? SP.gradeFor(EB.seg.asset, P, P.look, EB.s, S, { asset: g.asset, s }) : SP.gradeFor(g.asset, P, P.look, s, S))",
     "(EB ? SP.gradeFor(EB.seg.asset, P, opt.look || P.look, EB.s, S, { asset: g.asset, s }) : SP.gradeFor(g.asset, P, opt.look || P.look, s, S))", 1),
    ('Bildbearbeitung: auch mehrere Stimmen nebeneinander',
     "const g = opt.grade === undefined ? SP.gradeFor(q.k.asset) : opt.grade",
     "const g = opt.grade === undefined ? SP.gradeFor(q.k.asset, SP.P, opt.look || SP.P.look) : opt.grade", 1),
    ('Bildbearbeitung: Vorschau des Reglers, dasselbe Bild ohne und mit voller Bearbeitung',
     "    await SP.loadFonts(); const c = document.createElement('canvas'); c.width = f.w; c.height = f.h; const x = c.getContext('2d', { alpha: false });\n",
     "    // o.paar: für die Vorschau des Reglers „Bildbearbeitung“ (app/einfach.js) dasselbe Bild einmal ohne und einmal mit voller\n"
     "    // Bearbeitung, höchstens o.paar Bildpunkte lang. Gemischt ergeben beide, was der Grader bei jeder Stärke macht.\n"
     "    if (o.paar) { const q = Math.min(1, o.paar / Math.max(f.w, f.h)), W = Math.max(2, Math.round(f.w * q)), H = Math.max(2, Math.round(f.h * q));\n"
     "      const mal = gr => { const k = document.createElement('canvas'); k.width = W; k.height = H; SP.render(k.getContext('2d', { alpha: false }), W, H, t, () => src, { purpose: 'muster', bare: true, getTrack: k2 => tm.get(k2.id) || null, ...gr }); return k; };\n"
     "      return { roh: mal({ grade: null }), voll: mal({ look: { ...SP.P.look, staerke: 1 } }), t }; }\n"
     "    await SP.loadFonts(); const c = document.createElement('canvas'); c.width = f.w; c.height = f.h; const x = c.getContext('2d', { alpha: false });\n", 1),
    ('Bildbearbeitung: der einfache Modus gibt die gemerkte Stärke mit',
     "Object.assign(P.look, st.look);",
     "Object.assign(P.look, st.look); if (typeof opt.bild === 'number' && isFinite(opt.bild)) P.look.staerke = SP.clamp(opt.bild, 0, 1);", 2),
    ('Bildbearbeitung: Regler in den Profi-Werkzeugen (Farbe)',
     "      out.push(U.sec('Messbilder', h('div', { class: 'scopes' }, w, v)));\n",
     "      out.push(U.sec('Messbilder', h('div', { class: 'scopes' }, w, v)));\n"
     "      out.push(U.sec('Bildbearbeitung', U.slider({ id: 'bst', label: 'Wie stark', min: 0, max: 1, step: 0.01, scale: 100, def: 1, fmt: pc, get: () => SP.P.look.staerke ?? 1, set: (Q, x) => { Q.look.staerke = x; } })));\n", 1),
    # Gesang stimmen (Ibo, 18. Dezember 2026: „Geh nochmal dem Gesangsautotune nach“). Gemessen an künstlichem Gesang mit
    # bekannter Wahrheit (tools/smoke/gesang.mjs): Die Korrektur rechnete mit einer über 190 ms geglätteten Tonhöhe und
    # rückte jeden Ton nur um den Anteil der Stärke zum Ziel. „Natürlich“ ließ Töne darum hörbar daneben (im Mittel 11 bis
    # 22 Cent), „Pop“ 6 bis 13 Cent; in schnellen Läufen verwischten benachbarte Töne (14 bis 16 Cent daneben), und ein
    # sauber gesungener Ton außerhalb der Tonart wurde zum Nachbarton gezogen (77 Cent).
    # Jetzt: erst die Töne finden (Viterbi über Halbtöne), dann je Ton die Mitte zum Ziel, das Wandern anteilig; Vibrato,
    # Schleifer und Ausklang bleiben (docs/ABNAHME.md, I1 bis I10).
    ('Gesang: Tonhöhenkorrektur je Ton (Töne finden, Mitte zum Ziel, Vibrato und Schleifer bleiben)', GESANG_ALT, GESANG_NEU, 1),
    # Tonart und Stimmung erst bei genug gehaltenen Tönen. In einem kurzen Lauf mit nur drei langen Tönen galt G-Dur statt
    # C-Dur (ein F wurde zum Fis gezogen), und die drei langen Töne, alle etwas zu tief gesungen, galten als andere Stimmung
    # (−21 Cent): Danach wurde jeder Ton um 21 Cent zu tief gestimmt.
    ('Gesang: Tonart erst ab 4 s gehaltener Töne',
     "scale: inn / tot > 0.955 && b.v > 0.45 ? mask : 4095 };",
     "scale: inn / tot > 0.955 && b.v > 0.45 && tot >= 400 ? mask : 4095 };      // die Tonart erst ab 4 s gehaltener Töne", 1),
    ('Gesang: Stimmung nur, wenn sie klar ist (ab 4 s gehaltener Töne, wenig Streuung)',
     "      const tc = stable ? Math.hypot(cx, cy) / stable : 0, tuning = tc >= 0.5 ? Math.atan2(cy, cx) / (2 * Math.PI) * 100 : 0;",
     "      // Stimmung (ein anderer Bezugston als A = 440 Hz) nur, wenn sie klar ist: ab 4 s gehaltener Töne, und die Töne liegen alle\n"
     "      // gleich weit neben 440 Hz (Streuung höchstens etwa 12 Cent). Wenige lange Töne, die alle etwas zu tief sind, oder Töne, die\n"
     "      // mal zu hoch und mal zu tief liegen, sind kein anderer Bezugston, sondern daneben gesungen: Dann bleibt das Ziel 440 Hz\n"
     "      const tc = stable >= 400 ? Math.hypot(cx, cy) / stable : 0, tuning = tc >= 0.75 ? Math.atan2(cy, cx) / (2 * Math.PI) * 100 : 0;", 1),
    # Der Tonhöhenwandler (TD-PSOLA) setzte jedes Korn auf ganze Abtastwerte: bis zu einem halben Abtastwert Zittern je Periode,
    # das füllt die Täler zwischen den Obertönen mit Rauschen. Jetzt liegen Marken und Körner auf Bruchteilen (Parabel durch die
    # Korrelation, Körner kubisch gelesen). Bei +5 Cent: Abstand zum Ideal 3,2 → 2,7 dB (ganz ohne Bearbeitung 2,2 dB).
    ('Gesang: Tonhöhenwandler mit Marken auf Bruchteilen von Abtastwerten',
     "          for (let dd = -D; dd <= D; dd++) { let a = 0, b = 0, c = 0; for (let q = -w; q <= w; q += 2) { const u = x[m + q] || 0, v = x[g0 + dd + q] || 0; a += u * v; b += u * u; c += v * v; } const v = a / Math.sqrt(b * c + 1e-12) - Math.abs(dd) / T * 0.15; if (v > bv) { bv = v; bd = dd; } }\n          m = g0 + bd; if (m <= M[M.length - 1]) break; M.push(m);",
     "          const mi = Math.round(m), cv = new Float64Array(2 * D + 1);\n"
     "          for (let dd = -D; dd <= D; dd++) { let a = 0, b = 0, c = 0; for (let q = -w; q <= w; q += 2) { const u = x[mi + q] || 0, v = x[g0 + dd + q] || 0; a += u * v; b += u * u; c += v * v; } const v = a / Math.sqrt(b * c + 1e-12) - Math.abs(dd) / T * 0.15; cv[dd + D] = v; if (v > bv) { bv = v; bd = dd; } }\n"
     "          let fr = 0; if (bd > -D && bd < D) { const p0 = cv[bd + D - 1], p1 = cv[bd + D], p2 = cv[bd + D + 1], den = p0 - 2 * p1 + p2; if (den < -1e-9) fr = Math.max(-0.5, Math.min(0.5, 0.5 * (p0 - p2) / den)); }      // Bruchteil: Parabel durch die Korrelation\n"
     "          m = g0 + bd + fr; if (m <= M[M.length - 1]) break; M.push(m);", 1),
    ('Gesang: Tonhöhenwandler setzt die Körner auf Bruchteile von Abtastwerten (kubisch gelesen)',
     "          const c = Math.round(t) - a0; for (let q = -H; q <= H; q++) { const p = c + q; if (p < 0 || p >= buf.length) continue; const w = 0.5 + 0.5 * Math.cos(Math.PI * q / H); buf[p] += (x[M[k] + q] || 0) * w; nrm[p] += w; }",
     "          const tf = t - a0, c = Math.round(tf); for (let q = -H - 1; q <= H + 1; q++) { const p = c + q, u = p - tf; if (p < 0 || p >= buf.length || u <= -H || u >= H) continue; const w = 0.5 + 0.5 * Math.cos(Math.PI * u / H), sx = M[k] + u, i0 = Math.floor(sx), f = sx - i0, xm = x[i0 - 1] || 0, x0 = x[i0] || 0, x1 = x[i0 + 1] || 0, x2 = x[i0 + 2] || 0; buf[p] += (x0 + 0.5 * f * (x1 - xm + f * (2 * xm - 5 * x0 + 4 * x1 - x2 + f * (3 * (x0 - x1) + x2 - xm)))) * w; nrm[p] += w; }", 1),
    # Härtung (19. Dezember 2026): Eine abgeschnittene Videodatei (Übertragung abgebrochen, Verzeichnis vorn) versprach
    # zehn Sekunden, enthielt aber nur gut eine. Die App nahm die zehn Sekunden, hörte im fehlenden Rest Stille, schnitt sie
    # als „Pausen“ heraus und meldete „Zwei Pausen raus.“ Jetzt gilt nur der lesbare Teil, und eine Meldung sagt es.
    ('Härtung: lesbarer Teil einer abgeschnittenen Videodatei',
     "  async function importVideo(file, id, note) {\n",
     "  // Abgeschnittene Datei: Lesbar ist jede Spur bis zur ersten Probe, deren Daten hinter dem Dateiende lägen (ein Bild Vorsicht\n"
     "  // wegen umgestellter Bilder). Es zählt die kürzere Spur, außer vom Ton ist fast nichts da (dann ist es ein Video ohne Ton).\n"
     "  // null: das Bild ist vollständig.\n"
     "  SP.lesbarBis = (dm, bytes) => {\n"
     "    const bis = T => { if (!T || !T.off || !T.size || !T.dts) return null; for (let i = 0; i < T.n; i++) if (T.off[i] + T.size[i] > bytes) return Math.max(0, T.dts[i] - (T.step || 0)); return null; };\n"
     "    const v = bis(dm && dm.video), a = bis(dm && dm.audio); if (v === null) return null; return a !== null && a >= 0.5 ? Math.min(v, a) : v;\n"
     "  };\n"
     "  // Gibt die lesbare Länge zurück (dur, wenn die Datei vollständig ist) und kürzt die Spuren auf die Proben, die ganz in der\n"
     "  // Datei liegen. Sonst bricht der Ton-Decoder an der letzten halben Probe ab, und auch das Gelesene davor fehlt.\n"
     "  SP.lesbar = (A, dm, bytes, dur) => {\n"
     "    const bis = SP.lesbarBis(dm, bytes); if (bis === null || bis >= dur - 0.5) return dur;\n"
     "    A.abgeschnitten = { dur, bis };\n"
     "    const kurz = T => { if (!T || !T.off || !T.size) return T; let k = 0; while (k < T.n && T.off[k] + T.size[k] <= bytes) k++; if (k === T.n) return T; if (!k) return null; const s = x => (x && x.slice ? x.slice(0, k) : x); let end = 0; for (let i = 0; i < k; i++) end = Math.max(end, T.pts[i]); return { ...T, n: k, off: s(T.off), size: s(T.size), key: s(T.key), dts: s(T.dts), pts: s(T.pts), end: end + (T.step || 0) }; };\n"
     "    dm.video = kurz(dm.video) || dm.video; dm.audio = kurz(dm.audio); dm.dur = Math.min(dm.dur || bis, bis);\n"
     "    return bis;\n"
     "  };\n"
     "  async function importVideo(file, id, note) {\n", 1),
    ('Härtung: abgeschnittene Datei, nur der lesbare Teil (mit Bildelement)',
     "    Object.assign(A, { dur, w: v.videoWidth, h: v.videoHeight, rot: dm && dm.video ? dm.video.rot : 0, flip: !!(dm && dm.video && dm.video.flip), dm });",
     "    if (dm) dur = SP.lesbar(A, dm, file.size, dur);      // abgeschnittene Datei: nur der lesbare Teil\n"
     "    Object.assign(A, { dur, w: v.videoWidth, h: v.videoHeight, rot: dm && dm.video ? dm.video.rot : 0, flip: !!(dm && dm.video && dm.video.flip), dm });", 1),
    ('Härtung: abgeschnittene Datei, nur der lesbare Teil (ohne Bildelement)',
     "    const q = T.rot % 180; Object.assign(A, { dur: T.end, w: q ? T.h : T.w, h: q ? T.w : T.h, rot: T.rot, flip: T.flip, dm, webcodecs: true });",
     "    const q = T.rot % 180; Object.assign(A, { dur: T.end, w: q ? T.h : T.w, h: q ? T.w : T.h, rot: T.rot, flip: T.flip, dm, webcodecs: true });\n"
     "    A.dur = SP.lesbar(A, dm, file.size, A.dur);      // abgeschnittene Datei: nur der lesbare Teil", 1),
    ('Härtung: Meldung bei einer abgeschnittenen Videodatei',
     "        SP.A.set(id, A); if (A.kind === 'video' && !A.audio && A.dm && A.dm.audio) SP.toast(`Der Ton in „${file.name}“ ließ sich nicht lesen.`, { kind: 'fehler' });",
     "        SP.A.set(id, A); if (A.kind === 'video' && !A.audio && A.dm && A.dm.audio) SP.toast(`Der Ton in „${file.name}“ ließ sich nicht lesen.`, { kind: 'fehler' });\n"
     "        if (A.abgeschnitten) SP.toast(`„${file.name}“ ist nur bis ${SP.time(A.abgeschnitten.bis, 0)} vollständig, der Rest der Datei fehlt. Die App nimmt, was da ist.`, { kind: 'fehler' });", 1),
    ('Gesang: Tonhöhe bei Musik im Mikrofon, Untertöne (Prüfung über die Obertöne)',
     "      let top = -120;\n      for (let i = 0; i < n; i++) {\n        const s = i * HOP + (HOP >> 1) - (W >> 1);",
     "      // Musik im Mikrofon: Liegt die Stimme auf einem Oberton eines Tons der Musik (G4 auf C3, H4 auf E3), ist das Gemisch bei einem\n"
     "      // Vielfachen ihrer Periode gleichmäßiger als bei ihr selbst, und der tiefere Kandidat gewinnt: Die App hörte dann den Basston\n"
     "      // und stimmte die Stimme nicht. Ein Kandidat mit dem 2- bis 16-fachen der Periode eines teureren gilt darum nur, wenn zwischen\n"
     "      // dessen Obertönen auch etwas klingt (im Mittel der Pegel in dB höchstens 8 dB weniger); sonst ist er ein Unterton der\n"
     "      // lauteren Quelle: Sie bekommt seine Kosten (ihre Periode ist durch ihn belegt, die Stimme bleibt also hörbar), er kostet\n"
     "      // mehr. Eine tiefe Stimme mit schwachen ungeraden Obertönen bleibt so tief (dort fehlen höchstens wenige dB, bei Musik 14\n"
     "      // bis 20 dB).\n"
     "      const hr = new Float64Array(N), hi = new Float64Array(N), hw = new Float64Array(W); for (let j = 0; j < W; j++) hw[j] = 0.5 - 0.5 * Math.cos(2 * Math.PI * (j + 0.5) / W);\n"
     "      // Auch eine schwache Mulde (normierte Differenz 0,62 bis 1) kann die lautere Quelle sein, wenn die Musik sie verdeckt; dann\n"
     "      // kommt sie mit den Kosten des Untertons in die Liste (sonst bräche die Stimme dort ab und bliebe ungestimmt).\n"
     "      const unter = (list, schwach, s) => {\n"
     "        let sp = null; const alle = list.concat(schwach), n0 = list.length;\n"
     "        for (let ci = 0; ci < n0; ci++) for (const t of alle) {\n"
     "          const c = list[ci]; if (t[0] >= c[0] || t[1] <= c[1]) continue;\n"
     "          const m = Math.round(c[0] / t[0]); if (m < 2 || m > 16 || Math.abs(c[0] / t[0] - m) > Math.min(0.35, 0.03 * m)) continue;\n"
     "          if (!sp) { hr.fill(0); hi.fill(0); for (let j = 0; j < W; j++) hr[j] = (x[s + j] || 0) * hw[j]; fft(hr, hi, false); for (let k = 0; k < N / 2; k++) hr[k] = hr[k] * hr[k] + hi[k] * hi[k]; sp = hr; }\n"
     "          const fl = SR / t[0] / m, df = SR / N, pw = []; let top = 0;\n"
     "          for (let k = 1; k * fl < 3500; k++) { const q0 = Math.round(k * fl / df); let pk = 0; for (let q = q0 - 1; q <= q0 + 1; q++) pk = Math.max(pk, sp[q]); pw.push(pk); if (pk > top) top = pk; }\n"
     "          let zw = 0, nz = 0, ob = 0, no = 0; pw.forEach((v, j) => { const l = 10 * Math.log10(v + top * 1e-7); if ((j + 1) % m) { zw += l; nz++; } else { ob += l; no++; } });\n"
     "          if (no && nz && zw / nz < ob / no - 8) {\n"
     "            // Die Periode der Stimme aus dem Vielfachen (m-mal genauer, und die Musik verbiegt die Mulde dort weniger), vom\n"
     "            // gleichmäßigsten Unterton\n"
     "            if (!t.u || c[1] < t.u) { t.u = c[1]; t[0] = c[0] / m; }\n"
     "            const g = Math.min(c[1], t[1]); t[1] = g; c[1] = Math.max(c[1], g + 0.05); if (!list.includes(t)) list.push(t);\n"
     "          }\n"
     "        }\n"
     "      };\n"
     "      let top = -120;\n      for (let i = 0; i < n; i++) {\n        const s = i * HOP + (HOP >> 1) - (W >> 1);", 1),
    ('Gesang: Untertöne prüfen, bevor die besten Kandidaten gewählt werden',
     "list.push([lag, Math.max(0, (ok ? b - (a - c) * p / 4 : b)) + 0.035 * Math.log2(lag / 14)]); }\n        list.sort((a, b) => a[1] - b[1]);",
     "(d[t] < 0.62 ? list : schwach).push([lag, Math.max(0, (ok ? b - (a - c) * p / 4 : b)) + 0.035 * Math.log2(lag / 14)]); }\n        if (list.length) unter(list, schwach, s);\n        list.sort((a, b) => a[1] - b[1]);", 1),
    ('Gesang: schwache Mulden mitnehmen (nur für die Untertonprüfung)',
     "const list = []; for (let t = 14; t < L; t++) if (d[t] < 0.62 && d[t] <= d[t - 1] && d[t] < d[t + 1]) {",
     "const list = [], schwach = []; for (let t = 14; t < L; t++) if (d[t] < 1 && d[t] <= d[t - 1] && d[t] < d[t + 1]) {", 1),
    ('Gesang: Periode genauer (Parabel durch die rohe Differenz wie bei YIN; die normierte zieht hohe Töne bis 3 Cent zu hoch)',
     "d = new Float64Array(L + 1), K = 6,",
     "d = new Float64Array(L + 1), rw = new Float64Array(L + 1), K = 6,", 1),
    ('Gesang: rohe Differenz je Verzögerung merken',
     "run += df; d[t] = run > 0 ? df * t / run : 1; }",
     "run += df; rw[t] = df; d[t] = run > 0 ? df * t / run : 1; }", 1),
    ('Gesang: Verzögerung aus der rohen Differenz (die Kosten bleiben aus der normierten)',
     "den = a - 2 * b + c, p = den > 1e-9 ? (a - c) / (2 * den) : 0, ok = Math.abs(p) < 1, lag = t + (ok ? p : 0);",
     "den = a - 2 * b + c, p = den > 1e-9 ? (a - c) / (2 * den) : 0, ok = Math.abs(p) < 1, ra = rw[t - 1], rb = rw[t], rc = rw[t + 1], rd = ra - 2 * rb + rc, pr = rd > 1e-12 ? (ra - rc) / (2 * rd) : 0, lag = t + (Math.abs(pr) < 1 ? pr : ok ? p : 0);", 1),
    ('Härtung: Endkontrolle verkleinert die Probebilder sauber (bei feinen Mustern meldete sie sonst Abweichungen, die es nicht gab)',
     "const px = pc.getContext('2d', { alpha: false, willReadFrequently: true });",
     "const px = pc.getContext('2d', { alpha: false, willReadFrequently: true }); px.imageSmoothingQuality = 'high';", 1),
    ('Härtung: Endkontrolle verkleinert das fertige Bild ebenso',
     "const R = new SP.FrameReader(blob, v), c = document.createElement('canvas'); c.width = 24; c.height = 24; const x = c.getContext('2d', { willReadFrequently: true, alpha: false }); let worst = 0;",
     "const R = new SP.FrameReader(blob, v), c = document.createElement('canvas'); c.width = 24; c.height = 24; const x = c.getContext('2d', { willReadFrequently: true, alpha: false }); x.imageSmoothingQuality = 'high'; let worst = 0;", 1),
    # Der Ausschnitt folgt dem, der spricht (docs/ABNAHME.md, V9 bis V11; web/app/blick.js)
    ('Ausschnitt: im Projekt bleibt, wohin er folgt',
     "zoom: num(fr.zoom, 1, 4, 1) }, vol: num(k.vol, 0, 4, 1) });\n    }\n    if (isO(P.words))",
     "zoom: num(fr.zoom, 1, 4, 1), ...(window.SP_BLICK && fr.blick ? { blick: window.SP_BLICK.sauber(fr.blick) } : {}) }, vol: num(k.vol, 0, 4, 1) });\n    }\n    if (isO(P.words))", 1),
    ('Ausschnitt: gezeichnet wird der zur Zeit im Video',
     "const tf = EB ? EB.seg.take.frame : g.take.frame, fr0",
     "const tf = window.SP_BLICK && !EB ? window.SP_BLICK.rahmen(g.take.frame, s) : EB ? EB.seg.take.frame : g.take.frame, fr0", 1),
    ('Ausschnitt: die Automatik sucht, wer spricht',
     "go('bild', 0.62, 'Farbe und Ausschnitt'); await SP.sleep(30); halt(); gone();",
     "go('bild', 0.62, 'Farbe und Ausschnitt'); await SP.sleep(30); halt(); gone(); const BL = window.SP_BLICK ? await window.SP_BLICK.alle(SP.P, halt, p => tick(0.62 + 0.1 * p, 'Ausschnitt suchen')) : new Map(); halt(); gone();", 1),
    ('Ausschnitt: das Gefundene gilt',
     "else if (wide <= 1.15 && wide >= 0.87) k.frame = { ...k.frame, y: sub ? +SP.clamp(sub.y, 0.28, 0.5).toFixed(3) : 0.4 }; }",
     "else if (wide <= 1.15 && wide >= 0.87) k.frame = { ...k.frame, y: sub ? +SP.clamp(sub.y, 0.28, 0.5).toFixed(3) : 0.4 }; const bl = BL.get(k.id); if (bl) { k.frame = { mode: 'fill', zoom: 1, x: Math.max(0, bl.blick[0][1]), y: 0.42, blick: bl.blick }; res.reframe = true; } }", 1),
    # Ersatzweg ohne den H.264-Kodierer des Handys (Aufnahme in Echtzeit): Solange das Videoelement springt, hat es kein Bild; auf
    # einem langsamen Gerät war das fast immer so, und das Video wurde schwarz. Und eine leere Datei galt als fertiges Video.
    # Seit 3.0 auch: Liefert das Videoelement die ganze Zeit kein Bild oder nur Schwarz (so auf dem Android-Emulator, Läufe 14
    # und 15: Das Element meldet ein Bild, gezeichnet kommt Schwarz), ist das kein fertiges Video. Zweimal je Sekunde des Clips
    # sieht die App nach. Bis 3.0.126 zählte sie dafür jeden 15. Durchlauf der Schleife: Auf einem langsamen Gerät (und im
    # Messlauf ohne Grafikkarte) läuft die Schleife nur wenige Male je Sekunde, es kamen in zehn Sekunden zwei Blicke zusammen,
    # und erst ab fünf wurde entschieden. So ging am Emulator ein Clip ohne Bild als fertig durch (Lauf 20). Jetzt (D9 in
    # docs/ABNAHME.md) richtet sich der Blick nach der Zeit des Clips (alle 0,5 s; der Emulator schafft in elf Sekunden auch so
    # nur drei, Lauf 22). Sind alle Blicke ohne Bild, reichen zwei; sonst wird ab vier entschieden. Es entscheiden zwei Stellen:
    #   1. das gelesene Bild: gar keins, oder schwarz (kein Punkt heller als 8), obwohl die Vorschaubilder desselben Videos kurz
    #      davor und danach hell sind. Eine dunkle Strecke im Video zählt also nicht; gibt es keine Vorschaubilder, gilt wie bisher
    #      nur reines Schwarz (bis 2)
    #   2. die aufgenommene Datei: schwarz an Stellen, an denen das fertige Bild hell war. Gezählt wird eine Stelle nur, wenn
    #      sich die Datei dort wirklich ansteuern ließ (sonst säße man am Anfang und hielte ein Einblenden für Schwarz)
    # Nur mitgezählt, ohne zu entscheiden: gelesen, aber im fertigen Bild mehr als die Hälfte schwarz („weg“). Bei schwarzen
    # Balken über und unter einem Querformat ist das richtig so, deshalb wäre es als Regel ein Fehlalarm.
    # Was gezählt wurde, steht im Ergebnis (report.probe): So sagt der nächste Lauf am Emulator, wo das Bild blieb.
    ('Ersatzweg: beim Springen bleibt das letzte Bild stehen, statt schwarz zu werden (Vorbereitung)',
     "rec.start(1000); const at = ctx.currentTime + 0.08; src.start(at, R0, D); let seg = null;",
     "const halt = document.createElement('canvas'), hx = halt.getContext('2d', { alpha: false }); let hat = false, probeT = R0 - 0.25; const probe = document.createElement('canvas'); probe.width = probe.height = 8; const px = probe.getContext('2d', { willReadFrequently: true }); px.imageSmoothingQuality = 'high';\n    // Ein Bild, auf 8 × 8 Punkte verkleinert: sein hellster Punkt und sein mittlerer (je 0 bis 255). null: nicht lesbar\n    const blick = q => { try { px.fillStyle = '#000'; px.fillRect(0, 0, 8, 8); px.drawImage(q, 0, 0, 8, 8); const d = px.getImageData(0, 0, 8, 8).data, h = []; for (let i = 0; i < d.length; i += 4) h.push(Math.max(d[i], d[i + 1], d[i + 2])); h.sort((a, b) => a - b); return { max: h[63], mitte: h[32] }; } catch (e) { return null; } };\n    // Wie hell das Video an dieser Stelle sein müsste: das dunklere der beiden Vorschaubilder davor und danach; -1, wenn es keine gibt\n    const Q = [], sollVon = (id, s) => { const T = (SP.A.get(id) || {}).thumbs || []; if (!T.length) return -1; let v = T[0], n = T[T.length - 1]; for (const x of T) { if (x.t <= s) v = x; if (x.t >= s) { n = x; break; } } const h = [v, n].map(x => blick(x.c)).filter(Boolean).map(x => x.max); return h.length ? Math.min(...h) : -1; };\n    const merk = () => { if (cur.readyState >= 2 && !cur.seeking && cur.videoWidth) { if (halt.width !== cur.videoWidth || halt.height !== cur.videoHeight) { halt.width = cur.videoWidth; halt.height = cur.videoHeight; } hx.drawImage(cur, 0, 0); hat = true; } }; merk();\n    rec.start(1000); const at = ctx.currentTime + 0.08; src.start(at, R0, D); let seg = null;", 1),
    ('Ersatzweg: gezeichnet wird das zuletzt gelesene Bild',
     "SP.render(g2, W, H, t, () => (cur.readyState >= 2 ? { img: cur, w: cur.videoWidth, h: cur.videoHeight, rot: 0 } : null), { purpose: 'export' });",
     "merk(); const pr = t - probeT >= 0.5 ? { t, hat, a: hat ? blick(halt) : { max: 0, mitte: 0 }, soll: sollVon(g.asset, s) } : null; if (pr) probeT = t; SP.render(g2, W, H, t, () => (hat ? { img: halt, w: halt.width, h: halt.height, rot: 0 } : null), { purpose: 'export' }); if (pr) { pr.b = blick(cv); Q.push(pr); }", 1),
    ('Ersatzweg: Eine Datei, die sich nicht öffnen lässt, ist kein fertiges Video',
     "blob = new Blob(parts, { type: mp4 ? 'video/mp4' : 'video/webm' });\n",
     "blob = new Blob(parts, { type: mp4 ? 'video/mp4' : 'video/webm' });\n"
     "    const pu = URL.createObjectURL(blob), pv = SP.makeVideo(pu), heil = blob.size > 0 && await new Promise(r => { pv.onloadeddata = () => r(pv.videoWidth > 0); pv.onerror = () => r(false); setTimeout(() => r(false), 15000); });\n"
     "    // Ist im Video ein Bild? Es entscheiden das gelesene Bild (leer) und die Datei; „weg“ wird nur mitgezählt (tools/prepare_assets.py, D9)\n"
     "    const nP = Q.length, leer = Q.filter(p => !p.hat || (p.a && (p.soll >= 60 ? p.a.max <= 8 : p.soll < 0 && p.a.max <= 2))).length, weg = Q.filter(p => p.a && p.b && p.a.mitte >= 24 && p.b.mitte <= 6).length, datei = [];\n"
     "    if (heil && nP >= 4) { const K = Q.filter(p => p.b && p.b.mitte >= 24 && p.t - R0 <= 20), W4 = [0.15, 0.4, 0.65, 0.9].map(f => K[Math.floor(f * K.length)]).filter((p, i, L) => p && L.indexOf(p) === i); for (const p of W4) { if (signal && signal.aborted) break; try { const ziel = Math.max(0, p.t - R0); await SP.seekVideo(pv, ziel, 3000); const m = pv.readyState >= 2 && Math.abs(pv.currentTime - ziel) < 0.5 ? blick(pv) : null; if (m) datei.push(m.mitte); } catch (e) { /* diese Stelle ließ sich nicht ansteuern: Sie zählt nicht */ } } }\n"
     "    pv.removeAttribute('src'); pv.load(); URL.revokeObjectURL(pu);\n"
     "    if (signal && signal.aborted) throw Object.assign(new Error('abgebrochen'), { name: 'AbortError' });\n"
     "    const probeBericht = { heil, n: nP, leer, weg, datei, hell: nP ? Math.max(...Q.map(p => (p.a ? p.a.max : 0))) : 0, soll: nP ? Math.max(...Q.map(p => p.soll)) : -1 }; SP.probeEchtzeit = probeBericht;\n"
     "    if (!heil || (nP >= 2 && leer === nP) || (nP >= 4 && ((leer >= 2 && nP - leer < nP * 0.8) || (datei.length >= 3 && datei.filter(m => m > 6).length <= 1)))) throw Object.assign(new Error('Dieses Handy kann das Video nicht schreiben. Aktualisiere im Play Store „Android System WebView“ und versuch es noch einmal.'), { probe: probeBericht });\n", 1),
    ('Ersatzweg: Was die Probe gezählt hat, steht im Ergebnis',
     "realtime: true, seconds: (performance.now() - t0) / 1000 } };",
     "realtime: true, probe: probeBericht, seconds: (performance.now() - t0) / 1000 } };", 1),
    # Gesang stimmen im einfachen Weg (docs/ABNAHME.md, I16 bis I24): Regler für die Stärke und sofort hören. web/app/gesang.js
    # sucht eine Stelle im Lied, lässt nur diesen Ausschnitt neu stimmen und spielt ihn ab, Original und bearbeitet im Wechsel.
    # Dafür: ein Auftrag je Stimme (derselbe wie beim Sichern), ein Arbeiter, der nur einen Ausschnitt verschiebt, und ein
    # Vorschau-Tonstück, das mitten in der Spur beginnt (spOff).
    ('Gesang: Skript für die Vorschau laden',
     '<script src="app/schnittton.js"></script>\n', '<script src="app/schnittton.js"></script>\n<script src="app/gesang.js"></script>\n', 1),
    ('Gesang: Arbeiter verschiebt auf Wunsch nur einen Ausschnitt (ab Bild m.ab); das Ziel kommt immer aus der ganzen Spur',
     "else if (m.op === 'tune') { const sh = m.o.amount > 0 || m.o.steps || m.o.semi || m.o.cents ? targets(m.f0, m.act, m.st, m.o) : null, y = sh ? psola(m.x, m.sr, m.f0, sh, P) : m.x.slice(); if (m.gain) for (let i = 0, hop = m.sr / 100; i < y.length; i++) { const p = i / hop - 0.5,",
     "else if (m.op === 'ziel') { const sh = targets(m.f0, m.act, m.st, m.o); postMessage({ id: m.id, done: true, r: { shift: sh, dev: sh.dev } }); }\n"
     "        else if (m.op === 'tune') { const sh = m.o.amount > 0 || m.o.steps || m.o.semi || m.o.cents ? targets(m.f0, m.act, m.st, m.o) : null, teil = m.ab !== undefined, ab = m.ab || 0, nb = Math.ceil(m.x.length / (m.sr / 100)), y = sh ? psola(m.x, m.sr, teil ? m.f0.subarray(ab, ab + nb) : m.f0, teil ? sh.subarray(ab, ab + nb) : sh, P) : m.x.slice(); if (m.gain) for (let i = 0, hop = m.sr / 100; i < y.length; i++) { const p = i / hop - 0.5 + ab,", 1),
    ('Gesang: Vorschau-Tonstück vor dem gerechneten (nie bei „roh“)',
     "  SP.trackAudio = k => { const A = SP.A.get(k.asset); if (!A || !A.audio) return null; if (SP.audioRaw && !k.harm) return A.audio; const x = vox.get(k.id); return x && x.key === voxKey(k) ? x.buf : k.harm ? null : A.audio; };",
     "  SP.trackAudio = k => { const A = SP.A.get(k.asset); if (!A || !A.audio) return null; if (SP.audioRaw && !k.harm) return A.audio; const pr = SP.voxProbe && SP.voxProbe.get(k.id); if (pr) return pr; const x = vox.get(k.id); return x && x.key === voxKey(k) ? x.buf : k.harm ? null : A.audio; };", 1),
    ('Gesang: „auch Gesprochenes stimmen“ gehört zum Schlüssel des Gerechneten',
     "return JSON.stringify([q.tune, q.hard, q.gate, q.nr, key.scale, m.tuning || 0, k.asset, h ? [h.steps, h.semi, h.cents, key.root, key.minor] : 0]); };",
     "return JSON.stringify([q.tune, q.hard, q.gate, q.nr, key.scale, m.tuning || 0, k.asset, h ? [h.steps, h.semi, h.cents, key.root, key.minor] : 0, q.alle ? 1 : 0]); };\n"
     "  // Der Auftrag an den Arbeiter für eine Stimme: wie stark, welche Tonart, welche Stimmung. Gestimmt wird, was als Gesang\n"
     "  // erkannt ist; hat jemand im einfachen Weg „Als Gesang bearbeiten“ gewählt (klang.alle), auch was die App für Sprache hält.\n"
     "  const auftrag = (k, v, q) => { const m = M(), h = k.harm, kind = SP.voiceKind(v), singt = kind === 'gesang' || (!!q.alle && kind === 'sprache'); return { amount: singt ? q.tune : 0, hard: q.hard, speed: 0.055, scale: h && h.steps ? dia(m.key) : (m.key && m.key.scale) || 4095, tuning: m.tuning || 0, steps: h ? h.steps : 0, semi: h ? h.semi : 0, cents: h ? h.cents : 0 }; };", 1),
    ('Gesang: SP.prepareVoice nimmt den gemeinsamen Auftrag',
     "o: { amount: kind === 'gesang' ? q.tune : 0, hard: q.hard, speed: 0.055, scale: h && h.steps ? full : scale, tuning, steps: h ? h.steps : 0, semi: h ? h.semi : 0, cents: h ? h.cents : 0 } }, [x.buffer], t => onP && onP(0.3 + t * 0.7));",
     "o: auftrag(k, v, q) }, [x.buffer], t => onP && onP(0.3 + t * 0.7));", 1),
    ('Gesang: Vorschau eines Ausschnitts mit anderer Stärke (Eingang, Ziel, Tonstück)',
     "  // Viele lange Stimmen: als Mono halten, sonst wird der Speicher knapp",
     "  /* ---------- Vorschau im einfachen Weg (app/gesang.js): ein Ausschnitt, gestimmt mit einer anderen Stärke ---------- */\n"
     "  // Der Eingang einer Stimme, wie SP.prepareVoice ihn stimmt (mono, entrauscht). Bleibt, solange die Vorschau offen ist.\n"
     "  const ein = new Map();\n"
     "  SP.voxEingang = k => {\n"
     "    const A = SP.A.get(k.asset), q = SP.klangOf(k); if (!A || !A.audio) return Promise.resolve(null);\n"
     "    const key = k.asset + '|' + (q.nr ? 1 : 0), old = ein.get(k.id); if (old && old.key === key && old.A === A) return old.p;\n"
     "    const p = (async () => { const v = await SP.voiceAnalyse(A), sr = A.audio.sampleRate; let x = SP.monoOf(A.audio); const nr = q.nr ? SP.voiceNr(v) : 0; if (nr > 0) { const c = await SP.denoiseMono(x, sr, nr, v); if (c) x = c; } return { x, sr, v }; })();\n"
     "    ein.set(k.id, { key, A, p }); p.catch(() => { const e = ein.get(k.id); if (e && e.p === p) ein.delete(k.id); }); return p;\n"
     "  };\n"
     "  SP.voxVergiss = () => { ein.clear(); SP.voxProbe = null; };\n"
     "  // Wird diese Stimme überhaupt gestimmt (Gesang, oder von Hand als Gesang gewählt)?\n"
     "  SP.voxSingt = k => { const A = SP.A.get(k.asset), v = A && A.va; return !!v && k.role === 'stimme' && auftrag(k, v, { ...SP.klangOf(k), tune: 1 }).amount > 0; };\n"
     "  // Ziel je 10 ms für eine Stimme bei dieser Stärke (für das Bild der Tonhöhe und die Zahl „vorher, nachher“)\n"
     "  SP.voxZiel = async (k, tune) => { const A = SP.A.get(k.asset), v = A && (await SP.voiceAnalyse(A)); if (!v) return null; const o = auftrag(k, v, { ...SP.klangOf(k), tune, hard: false }); if (!(o.amount > 0)) return { shift: null, dev: null }; return SP.voiceCall({ op: 'ziel', f0: v.f0, act: v.act, st: v.st, o }); };\n"
     "  // Bilder i0 bis i1 einer Stimme mit dieser Stärke stimmen: ein Tonstück, das bei spOff Sekunden der Spur beginnt\n"
     "  SP.voxTeil = async (k, i0, i1, tune) => {\n"
     "    const E = await SP.voxEingang(k); if (!E) return null; const { x, sr, v } = E, q = { ...SP.klangOf(k), tune, hard: false }, hop = sr / 100, s0 = Math.max(0, Math.round(i0 * hop)), s1 = Math.min(x.length, Math.round(i1 * hop)); if (s1 - s0 < hop) return null;\n"
     "    const part = x.slice(s0, s1), r = await SP.voiceCall({ op: 'tune', x: part, sr, f0: v.f0, act: v.act, st: v.st, gain: q.gate && SP.voiceKind(v) !== 'schlag' ? SP.gateCurve(v) : null, ab: Math.round(s0 / hop), o: auftrag(k, v, q) }, [part.buffer]);\n"
     "    const b = new AudioBuffer({ length: r.y.length, numberOfChannels: 1, sampleRate: sr }); b.copyToChannel(r.y, 0); b.spOff = s0 / sr; return { buf: b, shift: r.shift, dev: r.dev };\n"
     "  };\n"
     "  // Viele lange Stimmen: als Mono halten, sonst wird der Speicher knapp", 1),
    ('Gesang: Solange die Vorschau offen ist, rechnet im Hintergrund nichts die ganzen Spuren neu (sonst stockt der Regler)',
     "const m = M(); if (!m || SP.locked() || (SP.auto && SP.auto.run)) return; const med = k => SP.A.get(k.asset), need",
     "const m = M(); if (!m || SP.locked() || (SP.auto && SP.auto.run) || SP.voxRuhe) return; const med = k => SP.A.get(k.asset), need", 1),
    ('Gesang: Tonstück der Vorschau beginnt mitten in der Spur (spOff); der Entzischer rechnet weiter in der Zeit der Spur',
     "const skip = Math.max(0, T - t0), when = at + t0 + skip - T, d = t1 - t0 - skip, so = src + skip * rate; if (d < 0.004 || so >= buf.duration) continue;",
     "const skip = Math.max(0, T - t0), when = at + t0 + skip - T, d = t1 - t0 - skip, so = src + skip * rate, sp = so - (buf.spOff || 0), vor = sp < 0 ? -sp / rate : 0; if (d - vor < 0.004 || sp >= buf.duration) continue;", 1),
    ('Gesang: Quelle startet an der Stelle im Tonstück',
     "s.start(when, so, Math.min(d * rate, buf.duration - so)); nodes.push(s); }]);",
     "s.start(when + vor, Math.max(0, sp), Math.min((d - vor) * rate, buf.duration - Math.max(0, sp))); nodes.push(s); }]);", 1),
    ('Gesang: „auch Gesprochenes stimmen“ bleibt beim Laden eines Projekts erhalten',
     "tight: bool(kl.tight, true), nr: bool(kl.nr, true) }, bpm:",
     "tight: bool(kl.tight, true), nr: bool(kl.nr, true), alle: bool(kl.alle, false) }, bpm:", 1),
    ('Gesang: Die Automatik nimmt die gemerkte Stärke und die Wahl „Als Gesang bearbeiten“ aus dem einfachen Weg',
     "klang: { ...SP.KLANGS[opt.klang in SP.KLANGS ? opt.klang : 'pop'].d, tight: !!opt.tight } }); });",
     "klang: { ...SP.KLANGS[opt.klang in SP.KLANGS ? opt.klang : 'pop'].d, tight: !!opt.tight, ...(typeof opt.tune === 'number' && isFinite(opt.tune) ? { tune: SP.clamp(opt.tune, 0, 1), hard: false } : {}), ...(opt.alle ? { alle: true } : {}) } }); });", 1),
    ('Gesang: Tonart auch aus Stimmen, die von Hand als Gesang gelten',
     "  SP.multiPlan = async (kind, ids, mus, onP, extra = []) => {",
     "  SP.multiPlan = async (kind, ids, mus, onP, extra = [], alle = false) => {", 1),
    ('Gesang: … die als Sprache erkannten zählen dann mit',
     "S = (kind === 'musikvideo' ? [ref] : vid).map(va).filter(v => SP.voiceKind(v) === 'gesang'); let key = null, tuning = 0;",
     "S = (kind === 'musikvideo' ? [ref] : vid).map(va).filter(v => SP.voiceKind(v) === 'gesang' || (alle && SP.voiceKind(v) === 'sprache')); let key = null, tuning = 0;", 1),
    ('Gesang: Die Automatik reicht die Wahl an die Planung weiter',
     "}, src.extra)); halt(); gone(); const now = SP.multiSources();",
     "}, src.extra, !!opt.alle)); halt(); gone(); const now = SP.multiSources();", 1),
    ('Gesang: Nach der Vorschau die ganzen Spuren im Hintergrund nachrechnen (für die Werkzeuge für Profis)',
     "  SP.on('change', ({ live }) => { if (live) return; const m = M(), ids = new Set(m ? m.tracks.map(k => k.id) : []); for (const id of [...vox.keys()]) if (!ids.has(id)) vox.delete(id); if (m) vlater(); });",
     "  SP.voxNach = () => { if (M()) vlater(); };\n"
     "  SP.on('change', ({ live }) => { if (live) return; const m = M(), ids = new Set(m ? m.tracks.map(k => k.id) : []); for (const id of [...vox.keys()]) if (!ids.has(id)) vox.delete(id); if (m) vlater(); });", 1),
    ('Gesang: Werkzeuge für Profis zeigen, dass 100 % der Effekt ist (die Stärke ist stufenlos)',
     "U.slider({ id: 'ktune', label: 'Tonhöhe', min: 0, max: 1, step: 0.05, scale: 100, def: SP.KLANG0.tune, fmt: n => (n > 0 ? pc(n) : 'aus'), get: () => SP.P.multi.klang.tune, set: K('tune') })",
     "U.slider({ id: 'ktune', label: 'Tonhöhe', min: 0, max: 1, step: 0.05, scale: 100, def: SP.KLANG0.tune, fmt: n => (n >= 0.995 ? 'Effekt' : n > 0 ? pc(n) : 'aus'), get: () => SP.P.multi.klang.tune, set: K('tune') })", 1),
    ('Gesang: ebenso je Spur',
     "label: 'Tonhöhe', min: 0, max: 1, step: 0.05, scale: 100, def: m.klang.tune, fmt: n => (n > 0 ? pc(n) : 'aus'),",
     "label: 'Tonhöhe', min: 0, max: 1, step: 0.05, scale: 100, def: m.klang.tune, fmt: n => (n >= 0.995 ? 'Effekt' : n > 0 ? pc(n) : 'aus'),", 1),
    ('Gesang: Hinweis am Schalter „Harte Korrektur“',
     "U.toggle({ label: 'Harte Korrektur', hint: 'Springt sofort auf den Ton, hörbar als Effekt', get: () => q.hard, set: K('hard') })",
     "U.toggle({ label: 'Harte Korrektur', hint: 'Springt sofort auf den Ton, hörbar als Effekt. Dasselbe wie Tonhöhe ganz rechts; ab 80 % kommt der Effekt stufenlos dazu', get: () => q.hard, set: K('hard') })", 1),
    ('Gesang: Tonart und Stimmung an einer Stelle (die Planung und „Trotzdem stimmen“ im einfachen Weg rechnen gleich)',
     "  // Erkennen und Synchronisieren, ohne das Projekt anzufassen\n  SP.multiPlan = async (kind, ids, mus, onP, extra = [], alle = false) => {",
     "  // Tonart und Stimmung aus den untersuchten Stimmen\n"
     "  SP.tonartVon = async S => { const k = await SP.songKey(S); let x = 0, y = 0, w = 0; for (const v of S) if (v.tuneConf > 0.5) { const a = v.tuning / 100 * 2 * Math.PI, q = v.stable * v.voiced; x += Math.cos(a) * q; y += Math.sin(a) * q; w += q; } return { key: { root: k.root, minor: k.minor, scale: k.scale, conf: +k.conf.toFixed(3) }, tuning: w > 0 && Math.hypot(x, y) / w > 0.6 ? +(Math.atan2(y, x) / (2 * Math.PI) * 100).toFixed(1) : 0 }; };\n"
     "  // Dasselbe für das offene Projekt: aus den Stimmen, die gestimmt werden (mit alle auch, was die App für gesprochen hält).\n"
     "  // Für „Trotzdem stimmen“ im einfachen Weg: Ein Projekt ohne erkannten Gesang hat noch keine Tonart.\n"
     "  SP.voxTonart = async alle => { const m = SP.P.multi; if (!m) return null; const S = []; for (const id of new Set(m.tracks.filter(k => k.role === 'stimme' && !k.harm).map(k => k.asset))) { const A = SP.A.get(id); if (!A || !A.audio) continue; const v = A.va || (await SP.voiceAnalyse(A)), art = SP.voiceKind(v); if (art === 'gesang' || (alle && art === 'sprache')) S.push(v); } return S.length ? SP.tonartVon(S) : null; };\n"
     "  // Erkennen und Synchronisieren, ohne das Projekt anzufassen\n  SP.multiPlan = async (kind, ids, mus, onP, extra = [], alle = false) => {", 1),
    ('Gesang: Die Planung nimmt die gemeinsame Rechnung',
     "    if (S.length) { const k = await SP.songKey(S); key = { root: k.root, minor: k.minor, scale: k.scale, conf: +k.conf.toFixed(3) }; let x = 0, y = 0, w = 0; for (const v of S) if (v.tuneConf > 0.5) { const a = v.tuning / 100 * 2 * Math.PI, q = v.stable * v.voiced; x += Math.cos(a) * q; y += Math.sin(a) * q; w += q; } tuning = w > 0 && Math.hypot(x, y) / w > 0.6 ? +(Math.atan2(y, x) / (2 * Math.PI) * 100).toFixed(1) : 0; }\n    say(1, ''); return { sync, ref, key, tuning, seq };",
     "    if (S.length) ({ key, tuning } = await SP.tonartVon(S));\n    say(1, ''); return { sync, ref, key, tuning, seq };", 1),
    # Gesang oder Sprache, gemessen an echten Stimmen (23. Dezember 2026, docs/ABNAHME.md I30 bis I32). Bis dahin galt als
    # Gesang, wessen Tonhöhe lange fast still stand (über 100 ms höchstens 42 Cent Bewegung, mindestens 160 ms am Stück). So
    # singt der Messgesang, aber kaum ein Mensch: Echte Stimmen wackeln im Ton um einen halben Halbton und mehr, schleifen
    # an und haben Vibrato. Von sieben echten Gesangsaufnahmen hielt die App drei für gesprochen (zwei von drei Stücken aus
    # vocadito, dazu eine karnatische Phrase). Was Gesang von Sprache an echten Aufnahmen trennt: Gesang hält Vokale lang
    # (über 80 % der Zeit mit Stimme liegt in Stücken ab 350 ms, bei Sprache höchstens die Hälfte) und bleibt auf Tönen
    # stehen, auch wenn die Stimme dabei wackelt (die Tonhöhe liegt über 190 ms, etwa eine Vibrato-Periode, auf einer fast
    # waagrechten Geraden: bei Gesang ab 20 % der Zeit, bei Sprache höchstens 15 %).
    ('Gesang: Gesang oder Sprache an langen Stücken und an Tönen, die auch mit Wackeln stehen (gemessen an echten Stimmen)',
     "      const sing = Math.max(0, Math.min(1, (stR - 0.16) / 0.42)) * 0.65 + Math.max(0, Math.min(1, (meanRun - 0.22) / 0.55)) * 0.35, fl = [], seg = []; void fl;",
     "      // lang: Anteil der Zeit mit Stimme in Stücken ab 350 ms. ruhig: Anteil, in dem die Tonhöhe über ±90 ms auf einer Geraden\n"
     "      // mit höchstens 250 Cent/s liegt (Rest höchstens 60 Cent, das lässt Vibrato zu). stellen: wie viele solche Stellen ab 60 ms\n"
     "      // (mit Rand ab 240 ms). Unter drei Stellen ist es kein Lied (ein „Mmmh“, ein gedehntes „Ähm“).\n"
     "      let lang = 0, ruhig = 0, stellen = 0; for (let i = 0; i < n; ) { if (!f0[i] || !act[i]) { i++; continue; } let j = i; while (j < n && f0[j] && act[j]) j++; if (j - i >= 35) lang += j - i; let len = 0;\n"
     "        for (let q = i + 9; q < j - 9; q++) { let sy = 0, sxy = 0; for (let u = -9; u <= 9; u++) { sy += cents[q + u]; sxy += u * cents[q + u]; } const sl = sxy / 570, mu = sy / 19; let e = 0; for (let u = -9; u <= 9; u++) { const r = cents[q + u] - mu - sl * u; e += r * r; } if (Math.abs(sl) < 2.5 && e <= 68400) { ruhig++; len++; } else { if (len >= 6) stellen++; len = 0; } }\n"
     "        if (len >= 6) stellen++; i = j; }\n"
     "      const kl = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a))), langR = voiced ? lang / voiced : 0, ruhigR = voiced ? ruhig / voiced : 0, sing0 = Math.sqrt(kl(ruhigR, 0.10, 0.30) * kl(langR, 0.45, 0.75)) * 0.8 + kl(meanRun, 0.20, 0.45) * 0.2;\n"
     "      const sing = stellen >= 3 ? sing0 : Math.min(sing0, 0.3), fl = [], seg = []; void fl;", 1),
    ('Gesang: die neuen Merkmale stehen im Ergebnis (zum Nachmessen)',
     "voicedRatio: vr, stable: stR, held: voiced ? held / voiced : 0, meanRun, sing, tuning,",
     "voicedRatio: vr, stable: stR, held: voiced ? held / voiced : 0, meanRun, sing, lang: langR, ruhig: ruhigR, stellen, tuning,", 1),
    ('Gesang: Gesang ist, was nach den neuen Merkmalen mindestens 0,5 erreicht',
     "v.sing >= 0.42 && v.held >= 0.08 ? 'gesang' : 'sprache'",
     "v.sing >= 0.5 ? 'gesang' : 'sprache'", 1),
    # Für die Wahl der Art des Videos etwas strenger: In Ausschnitten von 5 s erreicht echte Sprache höchstens 0,46, echter
    # Gesang mindestens 0,56; ab 8 s liegen sie bei höchstens 0,11 und mindestens 0,76.
    ('Gesang: die Automatik hält ein Video ab 0,55 für gesungen',
     "return kind(A) === 'gesang' && v.sing >= 0.5 && v.held >= 0.14; }",
     "return kind(A) === 'gesang' && v.sing >= 0.55; }", 1),
    # Knack am Ende eines Tons (23. Dezember 2026, gefunden beim Messen mit tiefer Stimme): Am Ende eines stimmhaften Stücks
    # blendet der Tonhöhenwandler über 8 ms zurück zum Original. Lag das letzte Korn fast eine ganze Periode vor dem Ende
    # (etwa in jedem siebten Stück, wenn nach oben gestimmt wird), fiel die Summe der Fenster dort unter 0,05, und der Wandler
    # sprang mitten in der Blende von seinem Klang zum Original: ein Sprung von bis zu einem Sechstel des Pegels an der
    # Stelle, bei tiefer Stimme am größten. Jetzt geht er stetig über: Unter einer Fenstersumme von 0,25 mischt er sein Korn
    # und das Original im Verhältnis der Fenstersumme.
    ('Gesang: der Tonhöhenwandler springt am Ende eines Tons nicht mehr zum Original',
     "v = low > 0 ? buf[q] * 1.2 : nrm[q] > 0.05 ? buf[q] / nrm[q] : x[a0 + q];",
     "v = low > 0 ? buf[q] * 1.2 : nrm[q] >= 0.25 ? buf[q] / nrm[q] : (buf[q] + x[a0 + q] * (0.25 - nrm[q])) * 4;", 1),
    # Vorhören (24. Dezember 2026, docs/ABNAHME.md, E15): Im einfachen Weg hört die App schon zu, während man in Schritt 2 den
    # Stil aussucht (app/einfach.js, vorhoeren). Startet dann die Automatik, übernimmt sie dieses Zuhören: Ihre Anzeige hängt
    # sich an (hoert), und sie wartet auf dessen Ergebnis (fertig). Läuft es für ein anderes Video oder in einer anderen
    # Sprache, hört es auf, und das Mitschreiben beginnt wie sonst.
    ('Vorhören: die Automatik übernimmt, was schon gehört wird',
     "async function start(assetId, opt = {}) {\n    if (R.run) return false;",
     "async function start(assetId, opt = {}) {\n"
     "    const V = R.run; if (V && V.vor && !opt.vor) { if (V.asset === assetId && V.sprache === R.lang && !opt.lied && !V.ctl.signal.aborted) { V.vor = false; V.hoert = opt.onStep; if (V.hoert) V.hoert(V); return V.fertig; } V.ctl.abort(); while (R.run === V) await SP.sleep(30); }\n"
     "    if (R.run) return false;", 1),
    ('Vorhören: der Fortschritt geht an den, der zuhört',
     "opt.onStep && opt.onStep(run); };", "const f = run.hoert || opt.onStep; f && f(run); };", 1),
    # Ein Text, der inzwischen anders ins Projekt kam, bleibt. Und das Vorhören ist kein eigener Schritt im Verlauf: „Rückgängig“
    # (etwa nach „Video entfernt“) nähme sonst den Text zurück statt der letzten Änderung von Hand.
    ('Vorhören: vorhandener Text bleibt',
     "if (SP.P.id !== pid || !SP.P.assets[assetId]) throw Object.assign(new Error('abgebrochen'), { name: 'AbortError' });\n      R.run = null;",
     "if (SP.P.id !== pid || !SP.P.assets[assetId] || (run.vor && (SP.P.words[assetId] || []).length)) throw Object.assign(new Error('abgebrochen'), { name: 'AbortError' });\n      R.run = null;", 1),
    ('Vorhören: kein eigener Schritt im Verlauf',
     "SP.autoPlace(); SP.end(); done = true;",
     "SP.autoPlace(); SP.end(); if (run.vor) { const u = SP.history.undo; if (u.length && u[u.length - 1].label === 'Mitgeschrieben') u.pop(); } done = true;", 1),
    ('Vorhören: bei Gesang braucht es niemand',
     "res.mode = mode; X.run.steps =", "res.mode = mode; if (mode !== 'sprache' && SP.asr.run && SP.asr.run.vor) SP.asr.run.ctl.abort(); X.run.steps =", 1),
]


def patch_page(text: str) -> str:
    for why, old, new, n in PATCHES:
        found = len(old.findall(text)) if isinstance(old, re.Pattern) else text.count(old)
        if found != n:
            sys.exit(f'Anpassung passt nicht mehr: „{why}“ – erwartet {n}×, gefunden {found}×. '
                     f'Wurde web/schnittplatz.html geändert? Dann die Stelle in tools/prepare_assets.py nachziehen.')
        text = old.sub(new, text) if isinstance(old, re.Pattern) else text.replace(old, new)
    return text


def build_app() -> None:
    if APP_OUT.exists():
        shutil.rmtree(APP_OUT)
    APP_OUT.mkdir(parents=True)
    page = (WEB / 'schnittplatz.html').read_text(encoding='utf-8')
    (APP_OUT / 'index.html').write_text(patch_page(page), encoding='utf-8')
    shutil.copytree(WEB / 'app', APP_OUT / 'app')
    shutil.copytree(WEB / 'fonts', APP_OUT / 'fonts')
    notices = (ROOT / 'THIRD_PARTY_NOTICES.md').read_text(encoding='utf-8')
    (APP_OUT / 'app' / 'NOTICES.txt').write_text(notices, encoding='utf-8')
    # Impressum und Datenschutzerklärung zeigt die App unter Zahnrad → Impressum, Datenschutz (Settings.java): dieselben
    # Texte wie IMPRESSUM.md und PRIVACY.md im Repo, nur ohne Markdown. Platzhalter prüft tools/ci/rechtstexte.py.
    for quelle, ziel in (('IMPRESSUM.md', 'IMPRESSUM.txt'), ('PRIVACY.md', 'DATENSCHUTZ.txt')):
        (APP_OUT / 'app' / ziel).write_text(klartext((ROOT / quelle).read_text(encoding='utf-8')), encoding='utf-8')
    print(f'Seite: {APP_OUT.relative_to(ROOT)} ({len(PATCHES)} Anpassungen)')


def klartext(md: str) -> str:
    """Markdown als lesbarer Text für ein Textfeld in Android: Überschriften ohne #, Aufzählungen mit Punkt, kein Fett,
    Zeilenumbrüche (\\ am Zeilenende) ohne Zeichen."""
    out = []
    for line in md.strip().splitlines():
        line = line.rstrip().replace('**', '')
        if line.endswith('\\'):   # Zeilenumbruch in Markdown (Anschrift)
            line = line[:-1].rstrip()
        if line.startswith('#'):
            if out and out[-1] != '':
                out.append('')
            out.append(line.lstrip('#').strip())
            continue
        if line.startswith('- '):
            line = '• ' + line[2:]
        out.append(line)
    return '\n'.join(out) + '\n'


def sha256(path: pathlib.Path) -> str:
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def fetch(url: str, dest: pathlib.Path) -> None:
    req = urllib.request.Request(url, headers={'User-Agent': 'schnittplatz-build/1.0'})
    with urllib.request.urlopen(req, timeout=60) as r, open(dest, 'wb') as f:
        total = int(r.headers.get('Content-Length') or 0)
        got, last = 0, time.time()
        while True:
            b = r.read(1 << 20)
            if not b:
                break
            f.write(b)
            got += len(b)
            if time.time() - last > 5:
                last = time.time()
                print(f'  … {got >> 20} MB' + (f' von {total >> 20} MB' if total else ''), flush=True)


def ensure_model() -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    for name, size, digest, sources in MODEL:
        dest = CACHE / name
        if dest.exists() and dest.stat().st_size == size and sha256(dest) == digest:
            print(f'Modell: {name} liegt bereit')
            continue
        last_error = None
        for src in sources:
            tmp = pathlib.Path(tempfile.mkstemp(dir=CACHE, suffix='.part')[1])
            try:
                if isinstance(src, tuple):
                    _, url, member = src
                    print(f'Modell: lade {name} aus {url}', flush=True)
                    fetch(url, tmp)
                    with tarfile.open(tmp, 'r:gz') as t:
                        data = t.extractfile(member).read()
                    tmp.write_bytes(data)
                else:
                    print(f'Modell: lade {name} aus {src}', flush=True)
                    fetch(src, tmp)
                got_size, got_digest = tmp.stat().st_size, sha256(tmp)
                if got_size != size or got_digest != digest:
                    raise ValueError(f'Prüfsumme passt nicht: {got_size} Bytes, sha256 {got_digest}')
                tmp.replace(dest)
                print(f'Modell: {name} geprüft ({size >> 20} MB)')
                break
            except Exception as e:  # nächste Quelle versuchen
                last_error = e
                print(f'  nicht geklappt: {e}', flush=True)
            finally:
                if tmp.exists():
                    tmp.unlink()
        else:
            sys.exit(f'Modell {name} ließ sich nicht laden: {last_error}')


def build_model() -> None:
    if MODEL_OUT.exists():
        shutil.rmtree(MODEL_OUT)
    MODEL_OUT.mkdir(parents=True)
    for name in ('manifest.json', 'gen.json', 'vocab.json'):
        shutil.copy(WEB / 'asr' / name, MODEL_OUT / name)
    for name, size, _, _ in MODEL:
        if name in VOSK_FILES:
            continue
        src, dest = CACHE / name, MODEL_OUT / name
        try:
            os.link(src, dest)
        except OSError:
            shutil.copy(src, dest)
    build_vosk()
    total = sum(f.stat().st_size for f in MODEL_OUT.rglob('*') if f.is_file())
    print(f'Sprachmodell: {MODEL_OUT.relative_to(ROOT)} ({total >> 20} MB)')


def fst_words(data: bytes) -> list:
    """Wortliste (Symboltabelle der Ausgabe) aus dem Kopf einer OpenFst-Datei."""
    pos = 0

    def take(fmt):
        nonlocal pos
        v = struct.unpack_from(fmt, data, pos)
        pos += struct.calcsize(fmt)
        return v

    def text():
        nonlocal pos
        (n,) = take('<i')
        pos += n
        return data[pos - n:pos].decode('utf-8')

    def table():
        if take('<i')[0] != 2125658996:
            raise ValueError('keine Symboltabelle')
        text()                                   # Name
        _, size = take('<qq')
        out = []
        for _ in range(size):
            word = text()
            out.append((word, take('<q')[0]))
        return out

    if take('<i')[0] != 2125659606:
        raise ValueError('kein OpenFst')
    text(), text()                               # Art der Datei, Art der Kanten
    _, flags = take('<ii')
    take('<Qqqq')                                # Eigenschaften, Start, Zustände, Kanten
    if flags & 1:
        table()                                  # Eingabe
    if not flags & 2:
        raise ValueError('keine Wortliste in der Datei')
    return table()


def build_vosk() -> None:
    """asr/vosk/worker.js (Vosk als WebAssembly) und asr/vosk/de/ (Modell als einzelne Dateien, Liste in dateien.json)."""
    out = MODEL_OUT / 'vosk'
    out.mkdir()
    with tarfile.open(CACHE / VOSK_NPM, 'r:gz') as t:
        js = t.extractfile('package/dist/vosk.js').read().decode('utf-8')
    m = re.search(r"createBase64WorkerFactory\('([A-Za-z0-9+/=]+)'", js)
    if not m:
        sys.exit('Vosk: Arbeiter in vosk.js nicht gefunden')
    src = base64.b64decode(m.group(1)).decode('latin-1')       # wie atob() in vosk.js
    src = src[src.index('\n', 10) + 1:]                         # erste Zeile weg, wie createURL() in vosk.js
    src = src.replace('\r\n', '\n')                            # der TypeScript-Teil hat Windows-Zeilenenden
    for why, old, new, n in VOSK_WORKER_PATCHES:
        if src.count(old) != n:
            sys.exit(f'Vosk-Anpassung passt nicht: „{why}“ – erwartet {n}×, gefunden {src.count(old)}×')
        src = src.replace(old, new)
    head = ('/* vosk-browser 0.0.8 (Ciaran O\'Reilly, Apache License 2.0): der Arbeiter aus dist/vosk.js. Geändert für Schnittplatz\n'
            '   an den mit „Schnittplatz“ markierten Stellen (tools/prepare_assets.py, VOSK_WORKER_PATCHES). Lizenzen: app/NOTICES.txt */\n')
    (out / 'worker.js').write_text(head + src, encoding='utf-8')
    de, files = out / 'de', []
    with zipfile.ZipFile(CACHE / VOSK_ZIP) as z:
        for info in z.infolist():
            if info.is_dir():
                continue
            top, rel = info.filename.split('/', 1)
            if rel == 'graph/Gr.fst':
                words = fst_words(z.read(info))
            if rel in VOSK_SKIP:
                continue
            dest = de / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(z.read(info))
            files.append(rel)
    if not (de / 'graph' / 'words.txt').exists():
        (de / 'graph' / 'words.txt').write_text(''.join(f'{w} {k}\n' for w, k in words), encoding='utf-8')
        files.append('graph/words.txt')
    # Lizenz und Beschreibung liegen dabei, werden aber nicht geladen
    load = sorted(f for f in files if f not in ('COPYING', 'README'))
    (de / 'dateien.json').write_text(json.dumps({'modell': VOSK_ZIP.removesuffix('.zip'),
                                                 'dateien': [[f, (de / f).stat().st_size] for f in load]}, indent=1),
                                     encoding='utf-8')
    size = sum((de / f).stat().st_size for f in load)
    print(f'Wortgrenzen: {out.relative_to(ROOT)} (Arbeiter {len(src) >> 20} MB, Modell {size >> 20} MB in {len(load)} Dateien, '
          f'{len(words)} Wörter)')


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--no-model', action='store_true', help='nur die Seite vorbereiten')
    a = p.parse_args()
    build_app()
    if not a.no_model:
        ensure_model()
        build_model()


if __name__ == '__main__':
    main()
