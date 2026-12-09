"""Aufbau des Prüfmusters: ein Ort für Erzeugen (make_pattern.py) und Messen (measure.py).

Das Muster ist ein Hochkant-Video 1080 × 1920, 30 Bilder/s, mit bekanntem Inhalt:
  - zwölf Farbfelder mit bekannten Farbwerten                -> Farbtreue
  - Bildnummer als zehn schwarz-weiße Blöcke, darunter invertiert -> fehlt ein Bild, ist eins doppelt?
  - ein Feld, das jede volle Sekunde ein Bild lang weiß blitzt, dazu ein Piepton,
    der genau mit diesem Bild beginnt                         -> Versatz zwischen Ton und Bild

Alles liegt in der Bildmitte und ist groß, damit die Messung auch dann noch stimmt, wenn der
Schnittplatz mit seinen Vorgaben leicht hineinzoomt.
"""

W, H, FPS = 1080, 1920, 30
SECONDS = 8
FRAMES = SECONDS * FPS
RATE = 48000
BEEP_HZ, BEEP_SEC, BEEP_LEVEL = 1000.0, 0.1, 0.25
GRAY = 128

# Farbfelder: 3 Reihen × 4 Spalten, je 180 × 180, in der Mitte. Werte in RGB 0..255.
PATCH = 180
PATCH_GAP = 20
PATCH_TOP = 330
COLORS = [
    (255, 255, 255), (0, 0, 0), (64, 64, 64), (192, 192, 192),
    (191, 0, 0), (0, 191, 0), (0, 0, 191), (191, 191, 0),
    (0, 191, 191), (191, 0, 191), (224, 172, 150), (96, 62, 48),
]
COLOR_NAMES = ['Weiß', 'Schwarz', 'Dunkelgrau', 'Hellgrau', 'Rot', 'Grün', 'Blau', 'Gelb', 'Cyan', 'Magenta', 'Haut hell', 'Haut dunkel']

# Bildnummer: 10 Bit, höchstes links
BITS = 10
BIT_W = 80
BIT_H = 130
BITS_TOP = 1010
BITS_INV_TOP = BITS_TOP + BIT_H + 20

# Blitzfeld
FLASH = (300, 1400, 780, 1700)   # x0, y0, x1, y1


def patch_rect(i):
    """Rechteck des Farbfelds i: x0, y0, x1, y1."""
    row, col = divmod(i, 4)
    total = 4 * PATCH + 3 * PATCH_GAP
    x0 = (W - total) // 2 + col * (PATCH + PATCH_GAP)
    y0 = PATCH_TOP + row * (PATCH + PATCH_GAP)
    return x0, y0, x0 + PATCH, y0 + PATCH


def bit_rect(i, inverted=False):
    """Rechteck des Blocks für Bit i (0 = höchstes Bit, links)."""
    x0 = (W - BITS * BIT_W) // 2 + i * BIT_W
    y0 = BITS_INV_TOP if inverted else BITS_TOP
    return x0, y0, x0 + BIT_W, y0 + BIT_H


def flash_frames():
    """Bilder, in denen das Blitzfeld weiß ist: jede volle Sekunde, nicht bei 0."""
    return [k * FPS for k in range(1, SECONDS)]
