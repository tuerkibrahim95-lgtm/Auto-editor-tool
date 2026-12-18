#!/usr/bin/env python3
"""Erzeugt die Vergleichsaufnahme für die Untertitel: ein deutscher Text, gesprochen von espeak-ng, mit dem Beginn jedes Worts.

    python3 tools/quality/make_speech.py tools/quality/referenz                  Aufnahme A (Text A, Stimme de, 175 Wörter/min)
    python3 tools/quality/make_speech.py tools/quality/referenz --aufnahme b     Aufnahme B (Text B, Stimme de+f3, 195)
    python3 tools/quality/make_speech.py tools/quality/referenz --aufnahme c     Aufnahme C (Text C, Stimme de+m3, 150)
    python3 tools/quality/make_speech.py tools/quality/referenz --aufnahme w     Aufnahme W (Wiederholungen, Stimme de, 160)

A dient zum Einstellen, B und C nur zur Kontrolle: anderer Text, andere Stimme, anderes Tempo. Was an A besser wird,
muss an B und C genauso halten, sonst ist es auf A zugeschnitten. W enthält gewollte Wiederholungen und keinen Versprecher:
Nach der Automatik muss jedes Wort noch da sein (tools/smoke/ganze-saetze.mjs).

Die Aufnahme ist eingefroren (tools/quality/referenz, erzeugt mit espeak-ng 1.52.0 auf Ubuntu 24.04), damit Messungen
über Wochen vergleichbar bleiben. Neu erzeugen nur, wenn der Text sich ändern soll, und dann den Stand in
docs/ABNAHME.md neu messen.

Schreibt in den Ordner:
  sprache.mp4           H.264 und AAC in MP4, wie eine Aufnahme vom Handy (B: sprache-b.mp4, C: sprache-c.mp4)
  sprache-woerter.json  Text, Sprache, Beginn und Ende jedes Worts in Sekunden (Zeit im Video)

Woher die Zeiten kommen: Die Bibliothek libespeak-ng meldet beim Sprechen zu jedem Wort, an welcher Stelle der Ausgabe es
beginnt. Das ist der Beginn des ersten Lauts. Nach einer Pause ist das nicht immer der erste hörbare Ton: Bei „K“, „P“
oder „T“ beginnt der Laut mit einem stillen Verschluss. Dort gilt deshalb der erste hörbare Ton als Beginn des Worts, im
Fluss der Rede die Lautgrenze. Beide Werte stehen in der Datei. Ende eines Worts: der letzte hörbare Ton, wenn bis zum
nächsten Wort Stille folgt (ab 20 ms, auch ohne Pause, etwa der Verschluss vor „d“), sonst der Beginn des nächsten Worts.

Für schon eingefrorene Aufnahmen berechnet `--zeiten` Beginn und Ende jedes Worts neu, aus den gemeldeten Stellen und dem
Ton im MP4, ohne espeak-ng und ohne den Ton zu ändern:
    python3 tools/quality/make_speech.py tools/quality/referenz --zeiten

Gegenproben, sonst bricht das Skript ab:
  - Die gemeldeten Wörter sind genau die Wörter des Texts, in derselben Reihenfolge.
  - Nach jeder Pause setzt der Ton höchstens 100 ms nach dem gemeldeten Beginn ein und höchstens 10 ms davor.
  - Der Ton im MP4 liegt auf 1 ms genau so wie in der Ausgabe des Synthesizers (Vorlauf des AAC-Encoders ausgeglichen).

Braucht espeak-ng samt libespeak-ng (Ubuntu: apt install espeak-ng), ffmpeg und numpy.
"""
import ctypes
import ctypes.util
import json
import pathlib
import re
import subprocess
import sys
import wave

import numpy as np

# Ein Reel zum Mitsprechen: verschieden lange Sätze, Kommas, eine Frage. Keine Zahlen, keine Fremdwörter, keine Namen:
# Dort gäbe es mehrere richtige Schreibweisen, und die Trefferquote misst dann die Schreibweise statt des Hörens.
TEXT = ('Hallo und herzlich willkommen zurück. Heute zeige ich dir, wie du aus einem langen Video in wenigen Minuten '
        'ein starkes Kurzvideo machst. Zuerst schneiden wir alle Pausen heraus, damit es keine Längen gibt. Danach kommen '
        'die Untertitel, Wort für Wort, genau im Takt der Sprache. Klingt einfach? Ist es auch. Am Ende prüfen wir Ton, '
        'Farbe und Schärfe, bevor das Video auf dein Handy geht. Probier es gleich selbst aus und sag mir, wie es geklappt hat!')
TEXT_B = ('Wenige Dinge machen ein Video stark: Licht, Ton und Tempo. Beim Licht reicht oft ein Fenster. Beim Ton hilft ein '
          'kleines Mikrofon, das du an die Kleidung steckst. Und das Tempo? Das entsteht im Schnitt. Lass jede Pause weg, die '
          'nichts erzählt. Sprich, als würdest du einer Freundin etwas zeigen. Dann bleiben die Leute dran, bis zum letzten Satz.')
TEXT_C = ('Wenn du morgens mit dem Rad zur Arbeit fährst, merkst du schnell, wie viel man unterwegs entdecken kann. Gestern stand '
          'am Fluss ein Reiher im flachen Wasser und hat sich kein bisschen bewegt. Ich habe angehalten, die Kamera ausgepackt '
          'und einfach gewartet. Nach ein paar Minuten ist er losgeflogen, direkt über meinen Kopf hinweg. Genau für solche '
          'Momente lohnt sich Geduld.')
# W: gewollte Wiederholungen, kein Versprecher darin (docs/ABNAHME.md, W2 und W3). Aus dem ganzen Text darf kein Wort fehlen.
# „bla bla bla, bla bla bla“ lässt Whisper in einer Schleife hängen; „wirklich, wirklich“, „komm, komm, komm“ und „und so
# weiter, und so weiter“ hielt die Versprecher-Suche früher für Stottern oder einen neuen Anlauf.
TEXT_W = ('Viele Leute reden in ihren Videos einfach drauflos. Und dann kommt bla bla bla, bla bla bla, die ganze Zeit. '
          'Nein, nein, nein, so geht das nicht. Das ist wirklich, wirklich wichtig. Komm, komm, komm, wir fangen an. '
          'Erst die Pausen, dann die Untertitel, und so weiter, und so weiter. Am Ende bleibt ein kurzes, klares Video übrig.')
# Aufnahme: Text, Stimme, Wörter je Minute, Dateiname
TAKES = {'a': (TEXT, 'de', 175, 'sprache'), 'b': (TEXT_B, 'de+f3', 195, 'sprache-b'), 'c': (TEXT_C, 'de+m3', 150, 'sprache-c'),
         'w': (TEXT_W, 'de', 160, 'sprache-w')}
LEAD, TAIL = 0.6, 0.8            # Stille vor und nach der Rede (Sekunden)
PAUSE_MIN = 0.12                 # so lange Stille vor einem Wort gilt als Pause
ONSET_DB = -40                   # hörbar: lauter als 40 dB unter dem lautesten Abschnitt
ONSET_MAX = 0.10                 # Verschluss am Wortanfang höchstens so lang
EARLY_MAX = 0.01                 # so weit darf der Ton vor der gemeldeten Stelle einsetzen (Übergang im Synthesizer)
GAP_MIN = 0.02                   # so lange Stille zwischen zwei Wörtern zählt als Lücke (Ende vor dem nächsten Wort)
MP4_SHIFT_MAX = 0.001            # Ton im MP4 gegen die Ausgabe des Synthesizers

EVENT_LIST_TERMINATED, EVENT_WORD = 0, 1
AUDIO_OUTPUT_SYNCHRONOUS, INITIALIZE_DONT_EXIT = 2, 0x8000
POS_CHARACTER, CHARS_UTF8, PARAM_RATE = 1, 1, 1


class _Id(ctypes.Union):
    _fields_ = [('number', ctypes.c_int), ('name', ctypes.c_char_p), ('string', ctypes.c_char * 8)]


class _Event(ctypes.Structure):
    _fields_ = [('type', ctypes.c_int), ('unique_identifier', ctypes.c_uint), ('text_position', ctypes.c_int),
                ('length', ctypes.c_int), ('audio_position', ctypes.c_int), ('sample', ctypes.c_int),
                ('user_data', ctypes.c_void_p), ('id', _Id)]


_CALLBACK = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.POINTER(ctypes.c_short), ctypes.c_int, ctypes.POINTER(_Event))


def _library():
    for name in (ctypes.util.find_library('espeak-ng'), 'libespeak-ng.so.1', 'libespeak-ng.so'):
        if not name:
            continue
        try:
            return ctypes.CDLL(name)
        except OSError:
            pass
    sys.exit('libespeak-ng fehlt (Ubuntu: sudo apt install espeak-ng)')


def synthesize(text, voice, rate):
    """Spricht den Text. Gibt Abtastrate, Abtastwerte (int16) und die Wort-Ereignisse (Stelle, Länge, ms) zurück."""
    lib = _library()
    lib.espeak_Initialize.restype = ctypes.c_int
    lib.espeak_Initialize.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_char_p, ctypes.c_int]
    lib.espeak_Info.restype = ctypes.c_char_p
    lib.espeak_Info.argtypes = [ctypes.c_void_p]
    lib.espeak_SetSynthCallback.argtypes = [_CALLBACK]
    lib.espeak_SetVoiceByName.argtypes = [ctypes.c_char_p]
    lib.espeak_SetParameter.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_int]
    lib.espeak_Synth.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_uint, ctypes.c_int, ctypes.c_uint,
                                 ctypes.c_uint, ctypes.POINTER(ctypes.c_uint), ctypes.c_void_p]
    rate_hz = lib.espeak_Initialize(AUDIO_OUTPUT_SYNCHRONOUS, 0, None, INITIALIZE_DONT_EXIT)
    if rate_hz <= 0:
        sys.exit('espeak-ng ließ sich nicht starten')
    chunks, events = [], []

    def on_audio(wav, n, ev):
        if n > 0 and wav:
            chunks.append(ctypes.string_at(wav, n * 2))
        i = 0
        while ev[i].type != EVENT_LIST_TERMINATED:
            if ev[i].type == EVENT_WORD:
                events.append((ev[i].text_position, ev[i].length, ev[i].audio_position))
            i += 1
        return 0

    callback = _CALLBACK(on_audio)          # Verweis halten, solange die Bibliothek ihn aufruft
    lib.espeak_SetSynthCallback(callback)
    if lib.espeak_SetVoiceByName(voice.encode()) != 0:
        sys.exit(f'Stimme „{voice}“ fehlt in espeak-ng')
    lib.espeak_SetParameter(PARAM_RATE, rate, 0)
    raw = text.encode('utf-8')
    if lib.espeak_Synth(raw, len(raw) + 1, 0, POS_CHARACTER, 0, CHARS_UTF8, None, None) != 0:
        sys.exit('espeak-ng: Sprachausgabe gescheitert')
    lib.espeak_Synchronize()
    version = (lib.espeak_Info(None) or b'?').decode(errors='replace')
    lib.espeak_Terminate()
    return rate_hz, np.frombuffer(b''.join(chunks), dtype=np.int16).copy(), events, version


def words_of(text, events):
    """Ordnet jedem Ereignis sein Wort im Text zu. Die Bibliothek zählt die Stelle in Zeichen; ob ab 0 oder 1, wird geprüft."""
    want = re.findall(r'\w+', text)
    for base in (1, 0):
        got = []
        for pos, length, ms in events:
            m = re.match(r'\w+', text[pos - base:pos - base + max(length, 1)])
            got.append((m.group(0) if m else '', ms / 1000))
        if [w for w, _ in got] == want:
            return got
        # espeak-ng 1.51 meldet am Satzende manchmal ein Ereignis ohne Wort (auf dem Leerzeichen). Es gehört zu keinem Wort.
        got = [g for g in got if g[0]]
        if [w for w, _ in got] == want:
            return got
    sys.exit('Die Wörter des Synthesizers passen nicht zum Text:\n  Text:  ' + ' '.join(want)
             + '\n  Gemeldet: ' + ' '.join(repr(text[p - 1:p - 1 + n]) for p, n, _ in events))


def envelope(x, rate, step=0.005):
    """Lautstärke in Abschnitten von rund 5 ms. Zurück kommt die echte Länge eines Abschnitts: Bei 22050 Hz sind das
    110 Abtastwerte, also 4,9887 ms. (Bis Dezember 2026 stand hier 5 ms. Dann lagen Beginn nach einer Pause und Ende vor
    einer Pause um 0,23 % der Zeit zu spät, gegen Ende der Aufnahme A rund 55 ms. --zeiten hat das korrigiert.)"""
    n = int(rate * step)
    frames = x[:len(x) // n * n].astype(np.float64).reshape(-1, n)
    return np.sqrt((frames ** 2).mean(axis=1) + 1e-12), n / rate


def onsets(x, rate, words):
    """Beginn jedes Worts: nach einer Pause der erste hörbare Ton, sonst die Lautgrenze des Synthesizers."""
    env, step = envelope(x, rate)
    loud = env > env.max() * 10 ** (ONSET_DB / 20)
    early = int(round(EARLY_MAX / step))
    out, checked = [], []
    for w, s in words:
        k = int(round(s / step))
        before = loud[max(0, k - early - int(PAUSE_MIN / step)):max(0, k - early)]
        if not before.any():
            ahead = np.nonzero(loud[k - early:k + int(0.5 / step)])[0]
            if not len(ahead):
                sys.exit(f'Nach dem gemeldeten Beginn von „{w}“ ({s:.3f} s) ist nichts zu hören')
            onset = (k - early + ahead[0]) * step
            if onset - s > ONSET_MAX:
                sys.exit(f'„{w}“: Ton setzt {1000 * (onset - s):.0f} ms nach dem gemeldeten Beginn ein (höchstens {1000 * ONSET_MAX:.0f})')
            checked.append((w, onset - s))
            out.append({'t': w, 's': round(onset, 4), 'synth': round(s, 4), 'nach_pause': True})
        else:
            out.append({'t': w, 's': round(s, 4), 'synth': round(s, 4), 'nach_pause': False})
    if len(checked) < 5:
        sys.exit(f'Zu wenige Pausen für die Gegenprobe der Wortzeiten ({len(checked)})')
    return out, checked


def add_ends(x, rate, words):
    """Ende jedes Worts: der letzte hörbare Ton vor dem nächsten Wort, wenn dazwischen Stille liegt (auch kürzer als eine
    Pause, etwa der Verschluss vor „d“ oder „t“). Sonst, im Fluss der Rede, der Beginn des nächsten Worts. Ein Schnitt
    irgendwo in der Stille trifft die Grenze (W1); bis Dezember 2026 zählte nur Stille ab einer Pause von 120 ms."""
    env, step = envelope(x, rate)
    loud = env > env.max() * 10 ** (ONSET_DB / 20)
    early = int(round(EARLY_MAX / step))
    for i, w in enumerate(words):
        nxt = words[i + 1] if i + 1 < len(words) else None
        end = int(round(nxt['s'] / step)) if nxt else len(loud)
        j = end - 1
        while nxt is not None and j > end - 1 - early and j > 0 and loud[j]:
            j -= 1                               # das nächste Wort darf kurz vor der gemeldeten Stelle einsetzen
        k = j
        while j > 0 and not loud[j]:
            j -= 1
        if nxt is not None and not nxt['nach_pause'] and (k - j) * step < GAP_MIN:
            w['e'] = nxt['s']                    # keine Stille dazwischen
        else:
            w['e'] = round(min((j + 1) * step, nxt['s'] if nxt else len(loud) * step), 4)
    return words


def run(cmd):
    r = subprocess.run(cmd, capture_output=True)
    if r.returncode != 0:
        sys.exit(f'Befehl gescheitert: {" ".join(cmd[:6])} …\n{r.stderr.decode(errors="replace")[-600:]}')
    return r.stdout


def shift_in_mp4(mp4, x, rate):
    """Versatz des Tons im MP4 gegen die Ausgabe des Synthesizers (Sekunden), über die Kreuzkorrelation."""
    y = np.frombuffer(run(['ffmpeg', '-v', 'error', '-i', str(mp4), '-map', '0:a:0', '-ac', '1', '-ar', str(rate),
                           '-f', 'f32le', '-']), dtype=np.float32).astype(np.float64)
    a = x.astype(np.float64) / 32768
    n = min(len(a), len(y))
    a, y = a[:n], y[:n]
    size = 1 << int(np.ceil(np.log2(2 * n)))
    c = np.fft.irfft(np.fft.rfft(y, size) * np.conj(np.fft.rfft(a, size)), size)
    lim = int(0.05 * rate)
    lags = np.concatenate([np.arange(0, lim + 1), np.arange(-lim, 0)])
    vals = np.concatenate([c[:lim + 1], c[-lim:]])
    k = int(np.argmax(vals))
    return lags[k] / rate


def fill_times(folder):
    """Berechnet in eingefrorenen Aufnahmen Beginn und Ende jedes Worts neu: aus den gemeldeten Stellen des Synthesizers
    (synth, unverändert) und dem Ton im MP4, wie ihn ffmpeg liest. Der Ton selbst bleibt, wie er ist."""
    for json_file in sorted(pathlib.Path(folder).glob('sprache*-woerter.json')):
        ref = json.loads(json_file.read_text(encoding='utf-8'))
        mp4 = json_file.with_name(json_file.name.replace('-woerter.json', '.mp4'))
        rate = 22050
        x = np.frombuffer(run(['ffmpeg', '-v', 'error', '-i', str(mp4), '-map', '0:a:0', '-ac', '1', '-ar', str(rate),
                               '-f', 's16le', '-']), dtype=np.int16)
        old = ref['woerter']
        new, checked = onsets(x, rate, [(w['t'], w['synth']) for w in old])
        new = add_ends(x, rate, new)
        moved = [(w['t'], n['s'] - w['s'], n['e'] - w.get('e', n['e'])) for w, n in zip(old, new)]
        flips = sum(w['nach_pause'] != n['nach_pause'] for w, n in zip(old, new))
        ref['woerter'] = new
        json_file.write_text(json.dumps(ref, ensure_ascii=False, indent=1), encoding='utf-8')
        ds, de = max(moved, key=lambda m: abs(m[1])), max(moved, key=lambda m: abs(m[2]))
        ms = sorted(1000 * d for _, d in checked)
        print(f'{json_file.name}: {len(new)} Wörter, {len(checked)} nach einer Pause (Ton setzt {ms[0]:.0f} bis {ms[-1]:.0f} ms nach dem '
              f'gemeldeten Beginn ein); größte Änderung Beginn „{ds[0]}“ {1000 * ds[1]:+.0f} ms, Ende „{de[0]}“ {1000 * de[2]:+.0f} ms, '
              f'{flips} Wörter jetzt anders als „nach Pause“ eingestuft')


def main():
    args = sys.argv[1:]
    if len(args) == 2 and args[1] == '--zeiten':
        fill_times(args[0])
        return
    take = 'a'
    if len(args) == 3 and args[1] == '--aufnahme' and args[2] in TAKES:
        take = args[2]
    elif len(args) != 1:
        sys.exit(__doc__)
    text, voice, wpm, stem = TAKES[take]
    out = pathlib.Path(args[0])
    out.mkdir(parents=True, exist_ok=True)
    rate, speech, events, version = synthesize(text, voice, wpm)
    words = words_of(text, events)
    pad0, pad1 = np.zeros(int(LEAD * rate), np.int16), np.zeros(int(TAIL * rate), np.int16)
    x = np.concatenate([pad0, speech, pad1])
    lead = len(pad0) / rate
    words, checked = onsets(x, rate, [(w, s + lead) for w, s in words])
    words = add_ends(x, rate, words)

    wav = out / f'{stem}.wav'
    with wave.open(str(wav), 'wb') as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(rate)
        f.writeframes(x.tobytes())
    dur = len(x) / rate
    mp4 = out / f'{stem}.mp4'
    run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f'color=c=0x2b3530:s=720x1280:r=30:d={dur:.3f}', '-i', str(wav),
         '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p', '-g', '30',
         '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart', str(mp4)])
    shift = shift_in_mp4(mp4, x, rate)
    if abs(shift) > MP4_SHIFT_MAX:
        sys.exit(f'Ton im MP4 liegt {1000 * shift:+.1f} ms neben der Ausgabe des Synthesizers (höchstens ±{1000 * MP4_SHIFT_MAX:.0f} ms)')

    speech_s = words[-1]['s'] - words[0]['s']
    ref = {'aufnahme': take.upper(), 'text': text, 'lang': 'de', 'stimme': voice, 'tempo': wpm, 'espeak': version,
           'dauer': round(dur, 3), 'woerter': words, 'quelle': 'tools/quality/make_speech.py'}
    (out / f'{stem}-woerter.json').write_text(json.dumps(ref, ensure_ascii=False, indent=1), encoding='utf-8')
    ms = sorted(1000 * d for _, d in checked)
    print(f'Vergleichsaufnahme {take.upper()}: {len(words)} Wörter, {dur:.1f} s, Stimme {voice}, espeak-ng {version}, {wpm} Wörter je Minute '
          f'({60 * len(words) / speech_s:.0f} gemessen)')
    print(f'  Gegenprobe Wortzeiten: {len(checked)} Wörter nach einer Pause, Ton setzt {ms[0]:.0f} bis {ms[-1]:.0f} ms nach dem '
          f'gemeldeten Beginn ein')
    print(f'  Gegenprobe MP4: Ton liegt {1000 * shift:+.2f} ms neben der Ausgabe des Synthesizers')
    print(f'  {mp4}  {out / (stem + "-woerter.json")}')


if __name__ == '__main__':
    main()
