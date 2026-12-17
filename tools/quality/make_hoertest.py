#!/usr/bin/env python3
"""Erzeugt die Aufnahmen für den Hörtest der Regie (docs/ABNAHME.md, O1 bis O3).

    python3 tools/quality/make_hoertest.py tools/smoke/out
    python3 tools/quality/make_hoertest.py tools/smoke/out --ohne-stimme     ohne espeak-ng: Töne statt Sprache, für die
                                                                             Gegenprobe ohne Ohr (SP_HOERTEST_PROBE=1)

Eine künstliche Stimme (espeak-ng) spricht einen kurzen Film über einen Garten. Dazwischen stehen die zehn Sätze des
Kerns („Regie: das eben raus.“, „Regie: Bild zwei.“ …), so wie die Regie-Karte sie vorgibt: kurze Pause, Ansage, kurze
Pause. tools/smoke/hoertest.mjs lässt die echte Spracherkennung der App zuhören und prüft, was die App daraus macht.

Anders als bei tools/quality/make_speech.py wird hier nichts eingefroren: Jeder Satz wird einzeln gesprochen und mit
Stille dazwischen aneinandergehängt. Damit sind Beginn und Ende jedes Satzes genau bekannt, ohne die Bibliothek zu
fragen. Die Aufnahme entsteht in jedem Messlauf neu (einige Sekunden).

Zwei Aufnahmen mit espeak-ng (klingt nach Roboter; Whisper verliert bei ihr oft „R“ und stimmhaftes „S“):
  A  Stimme de, 160 Wörter je Minute, 0,9 s Pause vor und nach jeder Ansage (wie auf der Karte)
  B  Stimme de+f3, 175 Wörter je Minute, nur 0,6 s Pause (nachlässiger gesprochen). B ist die Kontrolle.
Zwei Aufnahmen mit Piper (--piper <Stimme.onnx>; eine neuronale Stimme, die wie ein Mensch klingt: Thorsten, mittel):
  C  gewöhnliches Tempo, 0,9 s Pause um jede Ansage
  D  15 % schneller, 0,6 s Pause. D ist die Kontrolle.
Zwei Aufnahmen wie von jemandem, der nach der Ansage einfach weiterredet (V19, seit dem 17. Dezember 2026): kurze Pause vor
der Ansage, danach nur 0,15 s und kein „Danke“. Die Ansage endet mit Komma statt Punkt, damit die Stimme nicht absetzt
(der Satz ohne „Regie“, A10, bleibt ein ganzer Satz mit Pause).
  E  natürliche Stimme, 0,6 s Pause vor jeder Ansage, 0,15 s danach
  F  wie E, dazu ein gleichmäßiges Raumgeräusch 22 dB unter der Stimme (so viel lag in Ibos Video vom 14. Dezember)
Piper kommt aus tools/quality/stimme-requirements.txt (im Messlauf in einen eigenen Ordner, PYTHONPATH zeigt dorthin).

Schreibt in den Ordner:
  hoertest-a.mp4 … hoertest-f.mp4      H.264 und AAC in MP4, wie eine Aufnahme vom Handy
  hoertest-a.json … hoertest-f.json    jeder Satz mit Rolle, Beginn und Ende in Sekunden

Braucht espeak-ng (Ubuntu: apt install espeak-ng) und ffmpeg, für C bis F dazu Piper und die Stimme.
"""
import array
import json
import math
import os
import random
import shutil
import subprocess
import sys
import tempfile
import wave

# Rolle, Text. Rollen: text = bleibt im Video; weg = soll herausgeschnitten werden; A1 bis A10 = die Ansage mit dieser Nummer
FILM = [
    ('text', 'Hallo zusammen, heute zeige ich euch meinen Garten.'),
    ('weg', 'Das hier war jetzt leider ein ganz schlimmer Versprecher.'),
    ('A1', 'Regie: das eben raus.'),
    ('text', 'Im Sommer wachsen hier sehr viele Tomaten.'),
    ('weg', 'Dieser Satz ist mir auch nicht gut gelungen.'),
    ('A2', 'Regie: den letzten Satz raus.'),
    ('text', 'Die Tomaten brauchen viel Sonne und viel Wasser.'),
    ('weg', 'Gestern war ich einkaufen und habe den Schlüssel im Auto vergessen.'),
    ('weg', 'Das war wirklich ärgerlich, aber es gehört nicht hierher.'),
    ('A3', 'Regie: die letzten zehn Sekunden raus.'),
    ('text', 'Zurück zum Garten, denn darum geht es heute.'),
    ('A4', 'Regie: ab hier raus.'),
    ('weg', 'Das hier soll niemand sehen, weil ich mich verhaspelt habe.'),
    ('weg', 'Ich suche gerade noch meinen Zettel.'),
    ('A5', 'Regie: ab hier wieder.'),
    ('text', 'Gegossen wird bei mir immer am Abend.'),
    ('weg', 'Und noch ein Satz, der am Ende nicht bleiben soll.'),
    ('A6', 'Regie: bitte die letzten fünf Sekunden rausschneiden.'),
    ('text', 'Dann verdunstet das Wasser nicht so schnell.'),
    ('A7', 'Regie: nächstes Video einblenden.'),
    ('text', 'Hier seht ihr das ganze Beet von oben, mit allen Pflanzen.'),
    ('text', 'Ganz hinten stehen die Bohnen an ihren Stangen.'),
    ('A8', 'Regie: zurück.'),
    ('text', 'So sieht das also im Ganzen aus.'),
    ('A9', 'Regie: Bild zwei.'),
    ('text', 'Und das ist mein Kater, der am liebsten mitten im Beet liegt.'),
    ('A10', 'Jetzt wird mein Kater eingeblendet.'),
    ('text', 'Er schläft dort fast den ganzen Tag.'),
    ('text', 'Das war es für heute, bis zum nächsten Mal.'),
]
# „Die letzten zehn Sekunden“: Die Pause vor diesen Ansagen wird so gelegt, dass die Sätze davor (Rolle weg) genau in dieses
# Fenster fallen und der Satz vor ihnen nicht mehr (das Fenster beginnt 0,25 s vor dem ersten von ihnen).
FENSTER = {'A3': 10.0, 'A6': 5.0}
AUFNAHMEN = {
    'a': {'stimme': 'de', 'tempo': 160, 'pause': 0.9},
    'b': {'stimme': 'de+f3', 'tempo': 175, 'pause': 0.6},
    # Piper: tempo ist hier nur die Angabe für den Bericht und für --ohne-stimme; schneller = Faktor nach dem Sprechen
    'c': {'stimme': 'piper', 'tempo': 150, 'pause': 0.9, 'schneller': 1.0},
    'd': {'stimme': 'piper', 'tempo': 172, 'pause': 0.6, 'schneller': 1.15},
    'e': {'stimme': 'piper', 'tempo': 150, 'pause': 0.6, 'nach': 0.15, 'weiter': True, 'schneller': 1.0},
    'f': {'stimme': 'piper', 'tempo': 150, 'pause': 0.6, 'nach': 0.15, 'weiter': True, 'schneller': 1.0, 'rauschen': 22},
}
PIPER = {'modell': None}     # Pfad der Stimme (.onnx), gesetzt mit --piper
SATZPAUSE = 0.45      # zwischen zwei gewöhnlichen Sätzen
RATE = 22050          # so liefert espeak-ng


def raum(ton, saetze, abstand):
    """Ein gleichmäßiges Raumgeräusch unter die ganze Aufnahme legen, abstand dB unter dem Pegel der Sprache (fester Anfangswert:
    jeder Lauf gleich). Dunkel wie ein Lüfter oder Kühlschrank: weißes Rauschen durch einen einfachen Tiefpass."""
    summe, anzahl = 0.0, 0
    for x in saetze:
        for i in range(int(x['s'] * RATE), min(len(ton), int(x['e'] * RATE))):
            summe += ton[i] * ton[i]
            anzahl += 1
    sprache = math.sqrt(summe / max(1, anzahl))
    zufall, roh, y = random.Random(7), [], 0.0
    for _ in range(len(ton)):
        y = 0.9 * y + 0.1 * zufall.gauss(0, 1)
        roh.append(y)
    pegel = math.sqrt(sum(v * v for v in roh) / len(roh))
    faktor = sprache * 10 ** (-abstand / 20) / max(pegel, 1e-9)
    for i, v in enumerate(roh):
        ton[i] = max(-32768, min(32767, int(round(ton[i] + v * faktor))))


def piper_sprechen(text, datei, ordner, nr, schneller):
    """Einen Satz mit Piper sprechen und auf das Format der übrigen Aufnahmen bringen (22050 Hz, mono, 16 Bit)."""
    roh = os.path.join(ordner, f'piper-{nr}.wav')
    kopf = [sys.executable, '-m', 'piper', '-m', PIPER['modell'], '-f', roh]
    # der Text über die Eingabe; falls diese Fassung ihn nur als Argument nimmt, so
    for befehl, eingabe in ((kopf, text + '\n'), (kopf + ['--', text], None)):
        lauf = subprocess.run(befehl, input=eingabe, text=True, capture_output=True)
        if lauf.returncode == 0 and os.path.exists(roh) and os.path.getsize(roh) > 2000:
            break
        letzter = (lauf.stderr or lauf.stdout or '').strip()[-600:]
    else:
        sys.exit(f'Piper hat „{text}“ nicht gesprochen: {letzter}')
    filter_ = ['-af', f'atempo={schneller}'] if schneller and abs(schneller - 1) > 0.001 else []
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', roh, *filter_, '-ar', str(RATE), '-ac', '1', '-c:a', 'pcm_s16le', datei], check=True)


def sprechen(text, stimme, tempo, ordner, nr, ohne_stimme, schneller=1.0):
    """Einen Satz sprechen. Zurück: die Abtastwerte (16 Bit, mono), Stille am Anfang und Ende abgeschnitten."""
    if ohne_stimme:
        # kein Sprecher: ein leiser Ton, so lang wie der Satz etwa dauert (15 Zeichen je Sekunde bei 160 Wörtern je Minute)
        n = int(len(text) / 15 * 160 / tempo * RATE)
        return array.array('h', [int(2500 * math.sin(2 * math.pi * 220 * i / RATE) * min(1, i / 600, (n - i) / 600)) for i in range(n)])
    datei = os.path.join(ordner, f'satz-{nr}.wav')
    if stimme == 'piper':
        piper_sprechen(text, datei, ordner, nr, schneller)
    else:
        subprocess.run(['espeak-ng', '-v', stimme, '-s', str(tempo), '-w', datei, text], check=True)
    with wave.open(datei, 'rb') as w:
        if w.getnchannels() != 1 or w.getsampwidth() != 2 or w.getframerate() != RATE:
            sys.exit(f'espeak-ng liefert ein unerwartetes Format: {w.getnchannels()} Kanäle, {w.getsampwidth() * 8} Bit, {w.getframerate()} Hz')
        s = array.array('h')
        s.frombytes(w.readframes(w.getnframes()))
    laut = [i for i, v in enumerate(s) if abs(v) > 200]
    if not laut:
        sys.exit(f'espeak-ng hat für „{text}“ nichts gesprochen')
    return s[max(0, laut[0] - 220):laut[-1] + 440]


def aufnahme(name, cfg, ziel, tmp, ohne_stimme):
    ton = array.array('h', [0] * int(0.6 * RATE))        # etwas Ruhe am Anfang
    saetze = []
    block = None                                         # Beginn der Sätze (Rolle weg) direkt vor der nächsten Ansage
    for i, (rolle, text) in enumerate(FILM):
        ansage = rolle.startswith('A')
        vor = FILM[i - 1][0].startswith('A') if i else False
        if i:
            # um jede Ansage die Pause der Aufnahme (auch um A10, den Satz ohne „Regie“), sonst die gewöhnliche Satzpause
            pause = cfg['pause'] if (ansage or vor) else SATZPAUSE
            # E und F: nach der Ansage (außer nach dem Satz ohne „Regie“) geht es fast ohne Pause weiter
            if vor and cfg.get('nach') is not None and FILM[i - 1][0] != 'A10':
                pause = cfg['nach']
            if rolle in FENSTER:
                if block is None:
                    sys.exit(f'{rolle}: davor fehlt ein Satz mit der Rolle weg')
                bis_hier = len(ton) / RATE - block
                # Passen die Sätze nicht ganz hinein (eine langsamere Stimme), bleibt die gewöhnliche Pause: Dann ragt der erste
                # Satz aus dem Fenster, und die Auswertung verlangt nur die Sätze, die ganz darin liegen.
                pause = max(cfg['pause'], FENSTER[rolle] - 0.25 - bis_hier)
            ton.extend([0] * int(pause * RATE))
        if rolle == 'weg' and block is None:
            block = len(ton) / RATE
        if rolle != 'weg':
            block = None if not ansage else block
        # E und F: die Ansage endet mit Komma statt Punkt (die Stimme setzt nicht ab, die Spracherkennung schreibt dort eher ein Komma)
        if cfg.get('weiter') and ansage and rolle != 'A10' and text.endswith('.'):
            text = text[:-1] + ','
        s = sprechen(text, cfg['stimme'], cfg['tempo'], tmp, f'{name}-{i}', ohne_stimme, cfg.get('schneller', 1.0))
        satz = {'rolle': rolle, 'text': text, 's': round(len(ton) / RATE, 3), 'e': round((len(ton) + len(s)) / RATE, 3)}
        if rolle in FENSTER:
            satz['fenster'] = FENSTER[rolle]
        saetze.append(satz)
        ton.extend(s)
        if ansage:
            block = None
    ton.extend([0] * int(1.0 * RATE))
    dauer = len(ton) / RATE
    if cfg.get('rauschen'):
        raum(ton, saetze, cfg['rauschen'])
    wav = os.path.join(tmp, f'hoertest-{name}.wav')
    with wave.open(wav, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(ton.tobytes())
    mp4 = os.path.join(ziel, f'hoertest-{name}.mp4')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f'testsrc2=size=720x1280:rate=30:duration={dauer:.3f}', '-i', wav,
                    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', '-g', '30',
                    '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-shortest', '-movflags', '+faststart', mp4], check=True)
    version = ('ohne Stimme' if ohne_stimme else f'Piper, {os.path.basename(PIPER["modell"])}' if cfg['stimme'] == 'piper'
               else subprocess.run(['espeak-ng', '--version'], capture_output=True, text=True).stdout.strip().split('\n')[0])
    with open(os.path.join(ziel, f'hoertest-{name}.json'), 'w', encoding='utf-8') as f:
        json.dump({'aufnahme': name.upper(), 'stimme': cfg['stimme'], 'tempo': cfg['tempo'], 'pause': cfg['pause'], 'nach': cfg.get('nach'), 'rauschen': cfg.get('rauschen'), 'dauer': round(dauer, 3),
                   'espeak': version, 'saetze': saetze}, f, ensure_ascii=False, indent=1)
    um = (f'{cfg["pause"]} s Pause vor jeder Ansage, {cfg["nach"]} s danach' if cfg.get('nach') is not None else f'{cfg["pause"]} s Pause um jede Ansage') + \
        (f', Raumgeräusch {cfg["rauschen"]} dB unter der Stimme' if cfg.get('rauschen') else '')
    print(f'Hörtest, Aufnahme {name.upper()}: {len(FILM)} Sätze, {dauer:.1f} s, Stimme {cfg["stimme"]}, {cfg["tempo"]} Wörter je Minute, {um} ({version})')


def main():
    args = sys.argv[1:]
    ohne_stimme = '--ohne-stimme' in args
    if '--piper' in args:
        i = args.index('--piper')
        if i + 1 >= len(args) or not os.path.exists(args[i + 1]):
            sys.exit('--piper braucht den Pfad der Stimme (.onnx); daneben liegt ihre .onnx.json')
        PIPER['modell'] = os.path.abspath(args[i + 1])
        args = args[:i] + args[i + 2:]
    if '--probe' in args:
        # ein Satz zur Probe, früh im Messlauf: Spricht Piper überhaupt?
        if not PIPER['modell']:
            sys.exit('--probe braucht --piper <Stimme.onnx>')
        with tempfile.TemporaryDirectory() as tmp:
            s = sprechen('Regie: Bild zwei.', 'piper', 0, tmp, 'probe', False)
        print(f'Piper spricht: „Regie: Bild zwei.“ dauert {len(s) / RATE:.2f} s')
        if not 0.6 < len(s) / RATE < 4:
            sys.exit('Die Dauer ist unglaubwürdig')
        return
    args = [x for x in args if x != '--ohne-stimme']
    if len(args) != 1:
        sys.exit(__doc__)
    for werkzeug in (('ffmpeg',) if ohne_stimme else ('espeak-ng', 'ffmpeg')):
        if not shutil.which(werkzeug):
            sys.exit(f'{werkzeug} fehlt (Ubuntu: sudo apt install {werkzeug})')
    ziel = args[0]
    os.makedirs(ziel, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for name, cfg in AUFNAHMEN.items():
            # C bis F nur mit Piper (oder ganz ohne Stimme, für die Gegenprobe)
            if cfg['stimme'] == 'piper' and not ohne_stimme and not PIPER['modell']:
                continue
            aufnahme(name, cfg, ziel, tmp, ohne_stimme)


if __name__ == '__main__':
    main()
