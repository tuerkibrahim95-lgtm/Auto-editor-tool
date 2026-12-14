#!/usr/bin/env python3
"""Härtung des Repos prüfen (docs/ABNAHME.md, C1 bis C8).

Läuft in Sekunden, lokal und im Workflow: python3 tools/ci/haertung.py
Prüft, was sich leise verschlechtern kann: fremde Schritte im Workflow ohne feste Fassung, Downloads ohne Prüfsumme,
neue Rechte der App, eine gelockerte Web-Ansicht, Schlüssel im Repo, eine Seite, die etwas aus dem Netz lädt.
Jede Zeile beginnt mit OK oder FEHL. Bei einem FEHL endet das Skript mit 1.
"""
from __future__ import annotations

import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
fails: list[str] = []


def check(ok: bool, name: str, detail: str = '') -> None:
    print(f"{'OK  ' if ok else 'FEHL'} {name}{': ' + detail if detail else ''}")
    if not ok:
        fails.append(name)


def text(rel: str) -> str:
    return (ROOT / rel).read_text(encoding='utf-8')


def tracked() -> list[str]:
    out = subprocess.run(['git', 'ls-files', '-z'], cwd=ROOT, capture_output=True, check=True).stdout
    return [p for p in out.decode('utf-8').split('\0') if p]


# ---------- C1: Workflows ----------
workflows = sorted((ROOT / '.github/workflows').glob('*.y*ml'))
uses, lose, im_run, ausloeser, checkout_offen = 0, [], [], [], []
for wf in workflows:
    lines = wf.read_text(encoding='utf-8').split('\n')
    run_indent = None
    for n, line in enumerate(lines, 1):
        kahl = line.split(' #')[0].rstrip()
        indent = len(line) - len(line.lstrip())
        m = re.match(r'\s*(?:-\s*)?uses:\s*(\S+)', kahl)
        if m:
            uses += 1
            ziel = m.group(1)
            if not ziel.startswith('./') and not re.search(r'@[0-9a-f]{40}$', ziel):
                lose.append(f'{wf.name}:{n} {ziel}')
            if ziel.startswith('actions/checkout@'):
                block = '\n'.join(lines[n:n + 6])
                if not re.search(r'persist-credentials:\s*false', block):
                    checkout_offen.append(f'{wf.name}:{n}')
        # Werte aus dem Ereignis gehören in env:, nie in den Text eines Befehls (sonst führt ein Commit-Text Befehle aus)
        if run_indent is not None and line.strip() and indent <= run_indent:
            run_indent = None
        r = re.match(r'(\s*)(?:-\s*)?run:\s*(.*)$', line)
        if r:
            if r.group(2).strip() in ('|', '>', '|-', '>-', ''):
                run_indent = len(r.group(1)) + (2 if line.lstrip().startswith('- ') else 0)
            elif '${{' in r.group(2):
                im_run.append(f'{wf.name}:{n}')
        elif run_indent is not None and '${{' in line:
            im_run.append(f'{wf.name}:{n}')
        if re.match(r'\s*(pull_request_target|pull_request|issue_comment|workflow_run)\s*:', kahl):
            ausloeser.append(f'{wf.name}:{n} {kahl.strip()}')
    oben = re.search(r'^permissions:\s*\n((?:[ \t]+\S.*\n)+)', wf.read_text(encoding='utf-8'), re.M)
    check(bool(oben) and 'write' not in oben.group(1), f'C1 {wf.name}: Rechte des Workflows stehen oben auf „nur lesen“, schreiben darf nur der Bau selbst',
          oben.group(1).strip().replace('\n', ', ') if oben else 'kein permissions-Block')
check(uses > 0 and not lose, 'C1 jeder fremde Schritt im Workflow hat eine feste Fassung (Commit, nicht nur ein Name)', f'{uses} Schritte' + (', lose: ' + '; '.join(lose) if lose else ''))
check(not checkout_offen, 'C1 der Code wird ohne gespeicherten Zugang ausgecheckt (persist-credentials: false)', '; '.join(checkout_offen))
check(not im_run, 'C1 kein Wert aus dem Ereignis steht direkt in einem Befehl', '; '.join(im_run))
check(not ausloeser, 'C1 der Workflow startet nur bei Push und von Hand (kein Start durch fremde Pull Requests)', '; '.join(ausloeser))

# ---------- C2: Downloads mit Prüfsumme ----------
wf_text = '\n'.join(w.read_text(encoding='utf-8') for w in workflows)
check(bool(re.search(r"BUNDLETOOL_SHA256:\s*'?[0-9a-f]{64}", wf_text)) and 'sha256sum -c' in wf_text, 'C2 bundletool wird nach dem Laden gegen seine Prüfsumme geprüft')
props = text('android/gradle/wrapper/gradle-wrapper.properties')
check(bool(re.search(r'^distributionSha256Sum=[0-9a-f]{64}$', props, re.M)) and 'validateDistributionUrl=true' in props, 'C2 Gradle wird nach dem Laden gegen seine Prüfsumme geprüft',
      (re.search(r'gradle-[\d.]+-bin', props) or [''])[0])
prep = text('tools/prepare_assets.py')
check('Prüfsumme passt nicht' in prep and 'hashlib.sha256' in prep, 'C2 Sprachmodelle und Laufzeit werden gegen ihre Prüfsummen geprüft (tools/prepare_assets.py)')
paket = text('tools/smoke/package.json')
lose_npm = re.findall(r'"([^"]+)":\s*"([\^~*>][^"]*|latest)"', paket)
check(not lose_npm and '"integrity"' in text('tools/smoke/package-lock.json'), 'C2 Prüfwerkzeuge aus npm: feste Fassungen mit Prüfsumme', ', '.join(a for a, _ in lose_npm))
# die natürliche Stimme für den Hörtest: Piper aus pip nur mit Prüfsummen, die Stimme gegen ihre Prüfsumme
stimme = [z.strip() for z in text('tools/quality/stimme-requirements.txt').replace('\\\n', ' ').split('\n') if z.strip() and not z.strip().startswith('#')]
lose_pip = [z.split()[0] for z in stimme if not re.match(r'^[A-Za-z0-9_.-]+==[0-9][^ ]*(\s+--hash=sha256:[0-9a-f]{64})+$', z)]
check(stimme and not lose_pip and '--require-hashes' in wf_text and '--only-binary=:all:' in wf_text, 'C2 Piper (Stimme für den Hörtest) aus pip: feste Fassungen mit Prüfsumme', ', '.join(lose_pip))
check(bool(re.search(r"STIMME_SHA256:\s*'?[0-9a-f]{64}", wf_text)) and bool(re.search(r"STIMME_JSON_GIT:\s*'?[0-9a-f]{40}", wf_text)) and 'git hash-object' in wf_text,
      'C2 die Stimme für den Hörtest wird nach dem Laden gegen ihre Prüfsummen geprüft')

# ---------- C3: Rechte und Türen der App ----------
manifest = text('android/app/src/main/AndroidManifest.xml')
rechte = sorted(re.findall(r'<uses-permission android:name="android\.permission\.([A-Z_]+)"', manifest))
ERLAUBT = sorted(['INTERNET', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_MEDIA_PROCESSING', 'FOREGROUND_SERVICE_DATA_SYNC', 'POST_NOTIFICATIONS', 'WAKE_LOCK'])
check(rechte == ERLAUBT, 'C3 die App verlangt genau die sechs bekannten Rechte (kein Mikrofon, keine Kamera, kein Speicherzugriff)', ', '.join(sorted(set(rechte) ^ set(ERLAUBT))))
offen = re.findall(r'<(activity|service|receiver|provider)\b[^>]*?android:name="([^"]+)"[^>]*?android:exported="true"', manifest, re.S)
check(offen == [('activity', '.MainActivity')], 'C3 von außen startbar ist nur der Startbildschirm', ', '.join(n for _, n in offen))
check('android:allowBackup="false"' in manifest and 'usesCleartextTraffic="true"' not in manifest and 'android:debuggable' not in manifest,
      'C3 keine Sicherung der App-Daten nach außen, kein unverschlüsselter Verkehr, kein Debug-Schalter')

# ---------- C4: Web-Ansicht ----------
java = {p.name: p.read_text(encoding='utf-8') for p in (ROOT / 'android/app/src/main/java').rglob('*.java')}
alle_java = '\n'.join(java.values())
main = java.get('MainActivity.java', '')
MUSS = ['setAllowFileAccess(false)', 'MIXED_CONTENT_NEVER_ALLOW', 'request.deny()', 'AssetServer.blocked()']
NIE = ['setAllowFileAccess(true)', 'setAllowFileAccessFromFileURLs(true)', 'setAllowUniversalAccessFromFileURLs(true)', 'setWebContentsDebuggingEnabled(true)', 'setSavePassword(true)', 'TrustManager', 'HostnameVerifier', 'onReceivedSslError']
fehlt = [m for m in MUSS if m not in main]
drin = [m for m in NIE if m in alle_java]
check(not fehlt and not drin, 'C4 Web-Ansicht: kein Dateizugriff, kein Netz für die Seite, keine Kamera, kein Mikrofon, keine gelockerte Verschlüsselung',
      ('fehlt: ' + ', '.join(fehlt) + ' ' if fehlt else '') + ('verboten: ' + ', '.join(drin) if drin else ''))
bruecken = re.findall(r'addJavascriptInterface\(', alle_java)
check(len(bruecken) == 1 and 'shouldOverrideUrlLoading' in main and 'openExternal(u)' in main, 'C4 genau eine Brücke zur App, fremde Adressen öffnen außerhalb der App', f'{len(bruecken)} Brücken')
csp = re.search(r'CSP = "([^"]+)"', java.get('AssetServer.java', ''))
check(bool(csp) and all(t in csp.group(1) for t in ["frame-src 'none'", "object-src 'none'", "connect-src 'self'", "form-action 'none'", "base-uri 'self'"]) and 'http' not in csp.group(1),
      'C4 Regeln der Seite (CSP): keine fremden Quellen, keine Rahmen, keine Formulare nach außen')
check('AndroidKeyStore' in java.get('SecretStore.java', '') and 'AES/GCM/NoPadding' in java.get('SecretStore.java', ''), 'C4 der Claude-Schlüssel liegt verschlüsselt im Schlüsselspeicher des Handys')

# ---------- C5: keine Schlüssel im Repo ----------
MUSTER = re.compile(r'sk-ant-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|BEGIN (?:(?:RSA|EC|OPENSSH|DSA) )?PRIVATE KEY|AIza[0-9A-Za-z_-]{35}|xox[baprs]-[A-Za-z0-9-]{10,}|hf_[A-Za-z0-9]{30,}')
dateien = tracked()
funde = []
for rel in dateien:
    p = ROOT / rel
    if not p.is_file() or p.stat().st_size > 3_000_000 or p.resolve() == pathlib.Path(__file__).resolve():
        continue
    try:
        inhalt = p.read_text(encoding='utf-8')
    except (UnicodeDecodeError, OSError):
        continue
    if MUSTER.search(inhalt):
        funde.append(rel)
check(not funde, 'C5 in keiner Datei steht ein Zugangsschlüssel', f'{len(dateien)} Dateien durchsucht' + (', Funde: ' + ', '.join(funde) if funde else ''))
schluesseldateien = [d for d in dateien if re.search(r'\.(jks|keystore|p12|pfx|pem|key)$', d)]
check(schluesseldateien == ['android/keystore/test.jks'], 'C5 einzige Schlüsseldatei im Repo ist der öffentliche Test-Schlüssel', ', '.join(schluesseldateien))
ignore = text('.gitignore')
check('*.jks' in ignore and '!/android/keystore/test.jks' in ignore, 'C5 .gitignore hält Schlüsseldateien draußen')

# ---------- C6: Signieren ----------
gradle = text('android/app/build.gradle.kts')
wort = re.findall(r'(?:storePassword|keyPassword)\s*=\s*"([^"]*)"', gradle)
check(set(wort) <= {'schnittplatz-test'} and 'System.getenv("SP_UPLOAD_STORE_PASSWORD")' in gradle and 'System.getenv("SP_UPLOAD_KEY_PASSWORD")' in gradle,
      'C6 das Kennwort des Upload-Schlüssels kommt nur aus den Secrets, im Repo steht allein das des Test-Schlüssels')
check('isDebuggable = true' not in gradle, 'C6 die Fassung zum Installieren ist keine Debug-Fassung')

# ---------- C7: Abhängigkeiten ----------
check('implementation(' not in gradle and 'api(' not in gradle, 'C7 die App bringt keine fremden Bibliotheken mit (nur Android selbst)')
dep = ROOT / '.github/dependabot.yml'
check(dep.exists() and 'github-actions' in dep.read_text(encoding='utf-8'), 'C7 GitHub schlägt neue Fassungen der Workflow-Schritte vor (Dependabot, monatlich)')

# ---------- C8: die gebaute Seite lädt nichts aus dem Netz ----------
seite = ROOT / 'android/app/src/main/assets/www/index.html'
if seite.exists():
    LADEN = re.compile(r'''<(?:script|link|img|video|audio|source|iframe)\b[^>]*?\b(?:src|href)=["']https?://[^"']+|@import\s+(?:url\()?["']?https?://|url\(["']?https?://|importScripts\(["']https?://|\bfetch\(["'`]https?://|new WebSocket\(|new EventSource\(''')
    www = seite.parent
    treffer = []
    for p in [seite, *sorted((www / 'app').glob('*.js'))]:
        for m in LADEN.finditer(p.read_text(encoding='utf-8')):
            treffer.append(f'{p.name}: {m.group(0)[:70]}')
    check(not treffer, 'C8 die gebaute Seite und ihre Bausteine laden nichts aus dem Netz (Schriften, Modelle, Laufzeit liegen in der App)', '; '.join(treffer[:4]))
else:
    print('     C8 übersprungen: Die Seite ist noch nicht gebaut (python3 tools/prepare_assets.py --no-model).')

print(f"\n{'Härtung: alle Prüfungen bestanden.' if not fails else 'Härtung: ' + str(len(fails)) + ' Prüfung(en) nicht bestanden.'}")
sys.exit(1 if fails else 0)
