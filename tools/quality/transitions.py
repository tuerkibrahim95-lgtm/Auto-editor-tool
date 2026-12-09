"""Übergangsmuster: ein Ort für Erzeugen (make_transitions.py), den Plan der App (web/app/uebergang.json) und das
Messen (measure_transitions.py). Die Kriterien stehen in docs/ABNAHME.md unter „Übergänge“ (Ü1 bis Ü7).

Die Quelle ist ein Hochkant-Video 1080 × 1920, 30 Bilder/s, aus kurzen Szenen in zwei Farben, abwechselnd:
  X  Türkis, Bildzähler oben, niedrigstes Bit rechts, Dauerton 440 Hz
  Y  Bernstein, Bildzähler unten, niedrigstes Bit links, Dauerton 660 Hz
Beide Farben sind gleich hell (relative Leuchtdichte 0,26, rund 53 cd/m²). Überblenden und Schieben zwischen ihnen ändern also die
Helligkeit kaum; was blitzt, kommt vom Übergang. Der Zähler ist die Nummer des Quellbilds, darunter invertiert. Er sitzt
für X und Y an verschiedenen Stellen, damit beim Überblenden beide lesbar bleiben, und das niedrigste Bit liegt auf der
Seite, die beim Schieben am längsten (X) oder zuerst (Y) zu sehen ist.

Der Messlauf der App schneidet die Quelle nach PLAN: jede Art einmal mit Abstand, dann blitzende Arten alle 0,3 s, je
Art mehrmals hintereinander (die App lässt davon höchstens einen je Sekunde zu; ohne diese Regel blitzt es viermal in
einer Sekunde), dann Überblenden alle 0,2 bis 0,4 s (dort steht das alte Bild,
solange sein eigener Übergang läuft), zuletzt ein Übergang zur zweiten Aufnahme (dieselbe Datei noch einmal geladen),
bei dem die erste Aufnahme 3 Bilder vor dem Ende ihres Materials steht.
"""
import math

W, H, FPS, RATE = 1080, 1920, 30, 48000

COLORS = {'X': (40, 160, 180), 'Y': (180, 140, 30)}
TONES = {'X': 440.0, 'Y': 660.0}
TONE_LEVEL = 0.25
BACKGROUND = (11, 14, 13)              # Grund der Zeichenfläche in der Seite (#0B0E0D)

# Bildzähler: 10 Bit zu 80 × 130 Pixeln, 20 Pixel darunter dasselbe invertiert
BITS, BIT_W, BIT_H, BIT_X0, INV_GAP = 10, 80, 130, 140, 20
COUNTER_TOP = {'X': 650, 'Y': 990}

# Zeilen ohne Zähler, in beiden Szenen und auch beim Zoom auf 122 %: dort stehen nur die Farbflächen
FIELD_ROWS = ((80, 560), (1360, 1840))

# Fenster je Art in Sekunden: (vor dem Schnitt, ab dem Schnitt), so wie die Seite sie zeichnet
WINDOW = {'keiner': (0.0, 0.0), 'ueber': (0.0, 0.3), 'zoom': (0.0, 0.3), 'schieben': (0.0, 0.3), 'wisch': (0.0, 0.3),
          'blitz': (0.0, 0.3), 'blende': (0.16, 0.16), 'licht': (0.24, 0.42)}
NAMES = {'keiner': 'Harter Schnitt', 'ueber': 'Überblenden', 'zoom': 'Zoom', 'schieben': 'Schieben', 'wisch': 'Wisch',
         'blitz': 'Blitz', 'blende': 'Schwarzblende', 'licht': 'Lichtleck'}
PREV = ('ueber', 'schieben', 'wisch')  # zeigen das alte Bild
FLASH = ('blitz', 'blende', 'licht')   # blitzend: die App lässt höchstens einen je FLASH_GAP Sekunden zu
FLASH_GAP = 1.0

LEAD, TAIL, END_TAIL = 6, 12, 3        # Bilder Quelle vor und hinter jedem behaltenen Stück; das letzte der ersten Aufnahme: 3

# Plan: (Art des Schnitts davor, behaltene Bilder, Aufnahme). Die Szenen der ersten Aufnahme wechseln X, Y, X, …
# Schieben geht von X nach Y: So bleiben die niedrigsten Bits des alten Bilds am längsten und die des neuen zuerst zu sehen.
PLAN = [
    (None, 33, 1), ('keiner', 33, 1), ('ueber', 33, 1), ('schieben', 33, 1), ('zoom', 33, 1), ('wisch', 33, 1),
    ('blitz', 33, 1), ('blende', 33, 1), ('licht', 33, 1),
    *[(t, 9, 1) for t in ('blitz',) * 4 + ('blende',) * 4 + ('licht',) * 2],
    ('ueber', 6, 1), ('ueber', 6, 1), ('ueber', 12, 1), ('ueber', 33, 1),
    ('ueber', 33, 2),
]
TAKE2_SCENE = 1                        # die zweite Aufnahme zeigt die Szene 1 (Y) noch einmal


def frames_before(sec):
    """Wie viele Bilder vor dem Schnitt zeigen einen Vorlauf von sec Sekunden (die Seite: t1 − t < sec)."""
    x = round(sec * FPS, 6)
    return max(0, math.ceil(x) - 1)


def frames_after(sec):
    """Wie viele Bilder ab dem Schnitt zeigen ein Fenster von sec Sekunden (die Seite: t − t0 < sec)."""
    return math.ceil(round(sec * FPS, 6))


def layout():
    """Szenen der Quelle: Liste von dict(kind, start, kept, end) in Quellbildern; kept = erstes behaltenes Bild."""
    scenes, f = [], 0
    take1 = [p for p in PLAN if p[2] == 1]
    for i, (_, n, _) in enumerate(take1):
        tail = END_TAIL if i == len(take1) - 1 else TAIL
        scenes.append({'kind': 'XY'[i % 2], 'start': f, 'kept': f + LEAD, 'len': n, 'end': f + LEAD + n + tail})
        f += LEAD + n + tail
    return scenes


def source_frames():
    return layout()[-1]['end']


def timeline():
    """Was die Messung erwartet: je Abschnitt der Ausgabe erstes Bild, Länge, Szene, erstes Quellbild, und für den
    Schnitt davor die gewünschte und die wirksame Art, das Fenster und was das alte Bild im Übergang tut."""
    scenes, segs, t, last_flash = layout(), [], 0, -1e9
    n1 = sum(1 for p in PLAN if p[2] == 1)
    for j, (want, n, take) in enumerate(PLAN):
        sc = scenes[j] if take == 1 else scenes[TAKE2_SCENE]
        assert take == 1 or j >= n1
        eff = None if want in (None, 'keiner') else want
        if eff in FLASH:
            if t / FPS - last_flash < FLASH_GAP - 1e-6:
                eff = None
            else:
                last_flash = t / FPS
        segs.append({'i': j, 'take': take, 'kind': sc['kind'], 'src': sc['kept'], 'len': n, 'f0': t, 'want': want,
                     'type': eff})
        t += n
    for j, s in enumerate(segs):
        nxt = segs[j + 1]['f0'] if j + 1 < len(segs) else t
        prv = segs[j - 1]['f0'] if j > 0 else 0
        pre, post = WINDOW[s['type'] or 'keiner']
        s['w0'] = max(prv, s['f0'] - frames_before(pre)) if pre else s['f0']
        s['w1'] = min(nxt, s['f0'] + frames_after(post))
        s['cut_short'] = s['f0'] + frames_after(post) > nxt
        # Das alte Bild im Übergang: läuft weiter (Griff), bis das Material endet, oder steht, solange sein eigener
        # Übergang nicht fertig war (wie Premiere: wiederholte Bilder nur, wo es nicht anders geht)
        s['old'] = None
        if s['type'] in PREV and j > 0:
            g = segs[j - 1]
            own = g['type']
            if own and g['len'] < frames_after(WINDOW[own][1]):
                s['old'] = 'steht'
            else:
                s['old'] = 'griff'
            last = g['src'] + g['len'] - 1
            sc_end = scenes[j - 1]['end'] if g['take'] == 1 else scenes[TAKE2_SCENE]['end']
            s['old_last'] = last
            s['old_end'] = source_frames() - 1 if sc_end == source_frames() else None
    return segs, t


def old_frame(s, k):
    """Quellbild, das das alte Bild im Bild k des Übergangs zeigen soll (None: nicht festgelegt)."""
    if s['old'] == 'steht':
        return s['old_last']
    if s['old'] == 'griff':
        f = s['old_last'] + 1 + k
        return min(f, s['old_end']) if s['old_end'] is not None else f
    return None


def app_plan():
    """Was die App für den Messlauf braucht: behaltene Bereiche je Aufnahme (in Sekunden, mitten im Bild) und die Art
    jedes Schnitts, wie sie gewünscht ist. Was die App daraus macht (Abstand der Blitze, Griff), entscheidet sie selbst."""
    scenes, takes = layout(), {1: [], 2: []}
    for j, (_, n, take) in enumerate(PLAN):
        sc = scenes[j] if take == 1 else scenes[TAKE2_SCENE]
        a = sc['kept']
        takes[take].append([round((a + 0.5) / FPS, 6), round((a + n + 0.5) / FPS, 6)])
    return {
        'datei': 'uebergang.mp4', 'bilder': source_frames(), 'fps': FPS,
        'aufnahmen': [takes[1], takes[2]],
        'uebergaenge': [p[0] for p in PLAN[1:]],
        'abschnitte': len(PLAN), 'bilder_aus': sum(p[1] for p in PLAN),
    }


def bit_rect(kind, i, inverted=False):
    """Block für Bit i (0 = niedrigstes Bit) im Zähler der Szene kind: x0, y0, x1, y1 in Musterpixeln."""
    pos = BITS - 1 - i if kind == 'X' else i
    x0 = BIT_X0 + pos * BIT_W
    y0 = COUNTER_TOP[kind] + (BIT_H + INV_GAP if inverted else 0)
    return x0, y0, x0 + BIT_W, y0 + BIT_H


def counter_box(kind):
    """Fläche des ganzen Zählers (beide Zeilen) der Szene kind: x0, y0, x1, y1."""
    return BIT_X0, COUNTER_TOP[kind], BIT_X0 + BITS * BIT_W, COUNTER_TOP[kind] + 2 * BIT_H + INV_GAP


def scene_at(frame):
    for sc in layout():
        if sc['start'] <= frame < sc['end']:
            return sc
    return None


def rel_luminance(rgb):
    """Relative Leuchtdichte nach BT.709 aus Werten 0..255 (Gamma 2,4 nach BT.1886)."""
    r, g, b = ((c / 255) ** 2.4 for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
