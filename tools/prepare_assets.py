#!/usr/bin/env python3
"""Bereitet die Inhalte der Android-App vor.

  android/app/src/main/assets/www/          Seite (für die App angepasst), App-Brücke, Schriften, Lizenzen  -> Basis-Modul
  android/model/src/main/assets/www/asr/    Sprachmodell (Whisper small, ONNX, int8) und ONNX Runtime       -> Asset Pack "model"
  (beide Ordner sind erzeugt und stehen nicht im Git)

Die Quelle bleibt web/schnittplatz.html, genau so, wie sie als Artifact läuft. Die Anpassungen für die
App stehen unten in PATCHES und werden bei jedem Bau neu angewendet. Passt eine Stelle nicht mehr
(weil die Seite geändert wurde), bricht der Bau mit einer klaren Meldung ab.

Das Modell (rund 260 MB) wird einmal nach build/model-cache geladen (oder $SP_MODEL_CACHE) und per
Größe und SHA-256 geprüft. Die Quellen sind auf eine feste Revision festgelegt.

  python3 tools/prepare_assets.py             alles
  python3 tools/prepare_assets.py --no-model  nur die Seite, z. B. zum Testen im Browser
"""
import argparse
import hashlib
import io
import os
import pathlib
import re
import shutil
import sys
import tarfile
import tempfile
import time
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
WEB = ROOT / 'web'
BUILD = ROOT / 'build'
APP_OUT = ROOT / 'android' / 'app' / 'src' / 'main' / 'assets' / 'www'
MODEL_OUT = ROOT / 'android' / 'model' / 'src' / 'main' / 'assets' / 'www' / 'asr'
CACHE = pathlib.Path(os.environ.get('SP_MODEL_CACHE') or (BUILD / 'model-cache'))

HF = 'https://huggingface.co/onnx-community/whisper-small/resolve/36050c46d777d46dc4b5f43f6d90574fc38f8732/onnx/'
ORT_NPM = 'https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.22.0.tgz'
MODEL = [
    # Datei, Bytes, SHA-256, Quellen (erste, die klappt)
    ('ort-wasm-simd-threaded.wasm', 11210254, '71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4',
     ['https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort-wasm-simd-threaded.wasm',
      ('tgz', ORT_NPM, 'package/dist/ort-wasm-simd-threaded.wasm')]),
    ('encoder_model_quantized.onnx', 92326160, 'a43a83f3c5361cd591cfa7c36f14b43cf7cb22f47a415cc14a8d557be800fa92',
     [HF + 'encoder_model_quantized.onnx']),
    ('decoder_model_merged_quantized.onnx', 156750845, 'ec07c3cbb64172c39791e26ee870a65ac22b458c36722bfe2776b3dbf741e0c9',
     [HF + 'decoder_model_merged_quantized.onnx']),
]

# (Zweck, alt, neu, wie oft genau)
PATCHES = [
    # Untertitel-Datei: Millisekunden und Sekunden getrennt gerundet ließ 12,9996 s als 00:00:12,000 stehen, eine Sekunde zu früh
    ('Untertitel-Datei: Zeitstempel aus ganzen Millisekunden',
     "const stamp = t => { const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = Math.floor(t) % 60, ms = Math.round((t % 1) * 1000) % 1000, p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(h)}:${p(m)}:${p(s)},${p(ms, 3)}`; };",
     "const stamp = t => { const T = Math.max(0, Math.round(t * 1000)), h = Math.floor(T / 3600000), m = Math.floor(T / 60000) % 60, s = Math.floor(T / 1000) % 60, ms = T % 1000, p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(h)}:${p(m)}:${p(s)},${p(ms, 3)}`; };", 1),
    ('Schriften aus der App statt von Google',
     re.compile(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com/[^"]*">'),
     '<link rel="stylesheet" href="fonts/fonts.css">', 1),
    ('App-Brücke vor allen Skripten laden',
     '<script>window.SP_DEMO=', '<script src="app/bridge.js"></script>\n<script>window.SP_DEMO=', 1),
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
    ('Meldung: App statt Seite im Vordergrund', 'Lass die Seite im Vordergrund', 'Lass die App im Vordergrund', 2),
    ('Meldung: Modell liegt in der App, nicht im Netz',
     'Das Sprachmodell ließ sich nicht laden. Prüf die Internetverbindung.',
     'Das Sprachmodell ließ sich nicht laden. Schließe andere Apps und versuch es noch einmal.', 1),
    # In Claude lassen sich nur .txt sichern, am Handy ist Umbenennen mühsam: Die App sichert gleich als .srt.
    ('Untertitel als .srt sichern (Name)', "'-untertitel.txt'", "'-untertitel.srt'", 2),
    ('Untertitel als .srt sichern (Hinweis)',
     'Gesichert. In .srt umbenennen, dann versteht es jedes Programm.', 'Untertitel gesichert.', 2),
    ('Meldung: Regie ohne Claude-Schlüssel',
     'Claude ist nicht freigegeben, die Regie lief ohne.', 'Claude ist nicht verbunden, die Regie lief ohne.', 2),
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
    print(f'Seite: {APP_OUT.relative_to(ROOT)} ({len(PATCHES)} Anpassungen)')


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
        src, dest = CACHE / name, MODEL_OUT / name
        try:
            os.link(src, dest)
        except OSError:
            shutil.copy(src, dest)
    total = sum(f.stat().st_size for f in MODEL_OUT.iterdir())
    print(f'Sprachmodell: {MODEL_OUT.relative_to(ROOT)} ({total >> 20} MB)')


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
