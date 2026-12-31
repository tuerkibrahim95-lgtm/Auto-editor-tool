#!/usr/bin/env python3
"""Das Zeichen der App, aus einer Quelle (docs/ABNAHME.md, GS18).

Zwei Stücke Film, schräg auseinandergeschnitten und gegeneinander verschoben: links mattes Glas (das Rohe), rechts Gelb
(der fertige Clip). Dieselbe Schräge (6 zu 24) zieht sich durch die App: Sie wechselt den Stil und zeigt den Fortschritt.
Kein Buchstabe, sondern ein Gegenstand mit Tiefe: Licht an der oberen Kante, Schatten darunter, dahinter ein dunkler Raum
mit zwei weichen Lichtern, wie das Bild hinter dem Glas in der App.

Schreibt:
  android/app/src/main/res/drawable/ic_launcher_background.xml   Hintergrund des App-Symbols
  android/app/src/main/res/drawable/ic_launcher_foreground.xml   das Zeichen
  android/app/src/main/res/drawable/ic_launcher_monochrome.xml   einfarbig (Android färbt es passend zum Hintergrundbild)
  android/app/src/main/res/drawable/ic_stat_schnittplatz.xml     Benachrichtigung (weiß auf durchsichtig)
  docs/play/icon-512.png, docs/play/feature-1024x500.png         für den Store (braucht rsvg-convert und die Schrift Fira Sans)
Aufruf: python3 tools/logo.py            (ohne rsvg-convert: nur die Dateien für Android)
        python3 tools/logo.py --pruefen  (meldet, wenn die Dateien nicht zu diesem Skript passen)
"""
import math
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'android/app/src/main/res/drawable')
PLAY = os.path.join(ROOT, 'docs/play')

# Alles im Raster des App-Symbols: 108 × 108, sichtbar ist die Mitte (72 × 72), sicher ein Kreis mit 66 Durchmesser.
# Neigung der Schnittkante: 8 nach links auf 32 Höhe (6 zu 24).
LINKS = [(27.5, 40), (53.4, 40), (45.4, 72), (27.5, 72)]
RECHTS = [(58.4, 36), (80.5, 36), (80.5, 68), (50.4, 68)]
RUND = 4.2
LOCH = 3.4                                   # Perforation: drei runde Quadrate am äußeren Rand
LOECHER_L = [(30.9, 44.3), (30.9, 54.3), (30.9, 64.3)]
LOECHER_R = [(73.7, 40.3), (73.7, 50.3), (73.7, 60.3)]
GELB, GELB_HELL, GELB_TIEF = '#F2BD3B', '#FFD766', '#EDAE22'
GRUND, GRUND_HELL = '#141518', '#3C4049'


def n(v):
    s = f'{v:.2f}'.rstrip('0').rstrip('.')
    return s if s != '-0' else '0'


def rund(pts, r):
    """Vieleck mit runden Ecken als Pfad (Bézier durch die Ecke)."""
    out, m = [], len(pts)
    for i in range(m):
        p0, p1, p2 = pts[i - 1], pts[i], pts[(i + 1) % m]
        def hin(a, b):
            d = math.hypot(b[0] - a[0], b[1] - a[1])
            k = min(r, d / 2) / d
            return (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)
        a, b = hin(p1, p0), hin(p1, p2)
        out.append(('M' if i == 0 else 'L') + f'{n(a[0])},{n(a[1])}')
        out.append(f'Q{n(p1[0])},{n(p1[1])} {n(b[0])},{n(b[1])}')
    return ''.join(out) + 'Z'


def loch(x, y, s=LOCH, r=1.0):
    return (f'M{n(x + r)},{n(y)}h{n(s - 2 * r)}q{n(r)},0 {n(r)},{n(r)}v{n(s - 2 * r)}q0,{n(r)} {n(-r)},{n(r)}'
            f'h{n(-(s - 2 * r))}q{n(-r)},0 {n(-r)},{n(-r)}v{n(-(s - 2 * r))}q0,{n(-r)} {n(r)},{n(-r)}Z')


def versetzt(pts, dx, dy):
    return [(x + dx, y + dy) for x, y in pts]


def kante(pts, r):
    """Die obere Kante eines Stücks als offene Linie: dort fängt sich das Licht."""
    (x0, y0), (x1, y1) = pts[0], pts[1]
    return f'M{n(x0 + r * 0.9)},{n(y0 + 0.55)}L{n(x1 - r * 0.9)},{n(y1 + 0.55)}'


PFAD_L = rund(LINKS, RUND) + ''.join(loch(x, y) for x, y in LOECHER_L)
PFAD_R = rund(RECHTS, RUND) + ''.join(loch(x, y) for x, y in LOECHER_R)

KOPF = '<?xml version="1.0" encoding="utf-8"?>\n<!-- Erzeugt von tools/logo.py. Nicht von Hand ändern. -->\n'


def vektor(groesse, inhalt, sicht=108, extra=''):
    return (KOPF + '<vector xmlns:android="http://schemas.android.com/apk/res/android"\n'
            '    xmlns:aapt="http://schemas.android.com/aapt"\n'
            f'    android:width="{groesse}dp"\n    android:height="{groesse}dp"\n'
            f'    android:viewportWidth="{sicht}"\n    android:viewportHeight="{sicht}"{extra}>\n{inhalt}</vector>\n')


def verlauf(art, attrs, stufen):
    s = ''.join(f'                <item android:offset="{o}" android:color="{c}" />\n' for o, c in stufen)
    a = ''.join(f'\n                android:{k}="{v}"' for k, v in attrs.items())
    return (f'        <aapt:attr name="android:fillColor">\n            <gradient android:type="{art}"{a}>\n{s}'
            '            </gradient>\n        </aapt:attr>\n')


def pfad(d, farbe=None, fuellung=None, gerade_ungerade=False, strich=None):
    t = f'    <path\n        android:pathData="{d}"'
    if gerade_ungerade:
        t += '\n        android:fillType="evenOdd"'
    if farbe:
        t += f'\n        android:fillColor="{farbe}"'
    if strich:
        t += f'\n        android:strokeColor="{strich[0]}"\n        android:strokeWidth="{strich[1]}"\n        android:strokeLineCap="round"'
    if fuellung:
        return t + '>\n' + fuellung + '    </path>\n'
    return t + ' />\n'


def android_hintergrund():
    g = pfad('M0,0h108v108h-108z', GRUND)
    g += pfad('M0,0h108v108h-108z', fuellung=verlauf('radial', {'centerX': '30', 'centerY': '22', 'gradientRadius': '74'},
                                                    [(0, '#FF3C4049'), (0.55, '#661F2126'), (1, '#00141518')]))
    g += pfad('M0,0h108v108h-108z', fuellung=verlauf('radial', {'centerX': '86', 'centerY': '90', 'gradientRadius': '50'},
                                                    [(0, '#52F2BD3B'), (0.6, '#14F2BD3B'), (1, '#00F2BD3B')]))
    return vektor(108, g)


def android_zeichen():
    g = ''
    # Schatten: zwei weiche Lagen unter jedem Stück (Vektoren kennen keinen Weichzeichner)
    for pts in (LINKS, RECHTS):
        g += pfad(rund(versetzt(pts, 0, 2.6), RUND + 0.6), '#2E000000')
        g += pfad(rund(versetzt(pts, 0, 1.2), RUND + 0.2), '#3D000000')
    # links: mattes Glas
    g += pfad(PFAD_L, gerade_ungerade=True, fuellung=verlauf('linear', {'startX': '27.5', 'startY': '40', 'endX': '45', 'endY': '72'},
                                                             [(0, '#F0FFFFFF'), (1, '#99FFFFFF')]))
    g += pfad(kante(LINKS, RUND), strich=('#FFFFFFFF', '1.1'))
    # rechts: der fertige Clip
    g += pfad(PFAD_R, gerade_ungerade=True, fuellung=verlauf('linear', {'startX': '58', 'startY': '36', 'endX': '74', 'endY': '68'},
                                                             [(0, '#FF' + GELB_HELL[1:]), (1, '#FF' + GELB_TIEF[1:])]))
    g += pfad(kante(RECHTS, RUND), strich=('#CCFFF4CC', '1.1'))
    return vektor(108, g)


def android_einfarbig(groesse=108, sicht=108, dx=0.0, dy=0.0, mass=1.0, hinweis=''):
    def t(pts):
        return [((x - 54) * mass + sicht / 2 + dx, (y - 54) * mass + sicht / 2 + dy) for x, y in pts]
    def l(liste):
        return ''.join(loch((x - 54) * mass + sicht / 2 + dx, (y - 54) * mass + sicht / 2 + dy, LOCH * mass, mass) for x, y in liste)
    g = pfad(rund(t(LINKS), RUND * mass) + l(LOECHER_L), '#FFFFFFFF', gerade_ungerade=True)
    g += pfad(rund(t(RECHTS), RUND * mass) + l(LOECHER_R), '#FFFFFFFF', gerade_ungerade=True)
    return vektor(groesse, hinweis + g, sicht)


def svg_zeichen(schatten=True):
    """Dasselbe Zeichen als SVG (mit echtem Weichzeichner für den Schatten)."""
    s = ('<defs>'
         f'<radialGradient id="l1" gradientUnits="userSpaceOnUse" cx="30" cy="22" r="74"><stop offset="0" stop-color="{GRUND_HELL}"/><stop offset=".55" stop-color="#1F2126" stop-opacity=".4"/><stop offset="1" stop-color="{GRUND}" stop-opacity="0"/></radialGradient>'
         f'<radialGradient id="l2" gradientUnits="userSpaceOnUse" cx="86" cy="90" r="50"><stop offset="0" stop-color="{GELB}" stop-opacity=".32"/><stop offset=".6" stop-color="{GELB}" stop-opacity=".08"/><stop offset="1" stop-color="{GELB}" stop-opacity="0"/></radialGradient>'
         '<linearGradient id="gl" gradientUnits="userSpaceOnUse" x1="27.5" y1="40" x2="45" y2="72"><stop offset="0" stop-color="#fff" stop-opacity=".94"/><stop offset="1" stop-color="#fff" stop-opacity=".6"/></linearGradient>'
         f'<linearGradient id="ge" gradientUnits="userSpaceOnUse" x1="58" y1="36" x2="74" y2="68"><stop offset="0" stop-color="{GELB_HELL}"/><stop offset="1" stop-color="{GELB_TIEF}"/></linearGradient>'
         '<filter id="w" x="-30%" y="-30%" width="160%" height="170%"><feGaussianBlur stdDeviation="1.7"/></filter></defs>')
    g = ''
    if schatten:
        g += f'<g filter="url(#w)" opacity=".55"><path d="{rund(versetzt(LINKS, 0, 2.4), RUND)}"/><path d="{rund(versetzt(RECHTS, 0, 2.4), RUND)}"/></g>'
    g += f'<path d="{PFAD_L}" fill="url(#gl)" fill-rule="evenodd"/><path d="{kante(LINKS, RUND)}" stroke="#fff" stroke-width="1.1" stroke-linecap="round" fill="none"/>'
    g += f'<path d="{PFAD_R}" fill="url(#ge)" fill-rule="evenodd"/><path d="{kante(RECHTS, RUND)}" stroke="#FFF4CC" stroke-opacity=".8" stroke-width="1.1" stroke-linecap="round" fill="none"/>'
    return s, g


def svg_symbol():
    d, g = svg_zeichen()
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="18 18 72 72" width="512" height="512">{d}'
            f'<rect x="0" y="0" width="108" height="108" fill="{GRUND}"/><rect x="0" y="0" width="108" height="108" fill="url(#l1)"/><rect x="0" y="0" width="108" height="108" fill="url(#l2)"/>{g}</svg>')


def svg_vorstellung():
    d, g = svg_zeichen()
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 500" width="1024" height="500">'
            f'{d}<rect width="1024" height="500" fill="{GRUND}"/>'
            f'<g transform="translate(-180 -390) scale(12)"><rect x="0" y="0" width="108" height="108" fill="url(#l1)"/></g>'
            f'<g transform="translate(360 -160) scale(7)"><rect x="0" y="0" width="108" height="108" fill="url(#l2)"/></g>'
            f'<g transform="translate(-22 -74) scale(6)">{g}</g>'
            '<text x="520" y="238" font-family="Fira Sans" font-weight="600" font-size="78" fill="#fff" letter-spacing="-1">Schnittplatz</text>'
            '<text x="522" y="300" font-family="Fira Sans" font-weight="400" font-size="34" fill="#E4E6E9">Video rein, Clip raus</text></svg>')


def svg_klein():
    """Das Zeichen flach, für die Kopfzeile der Werkzeuge für Profis (web/schnittplatz.html): bei 29 × 20 Punkten trägt kein Verlauf."""
    return ('<svg viewBox="25.5 34 57 40" width="29" height="20" aria-hidden="true">'
            f'<path d="{PFAD_L}" fill="#E9EAEC" fill-rule="evenodd"/><path d="{PFAD_R}" fill="{GELB}" fill-rule="evenodd"/></svg>')


def dateien():
    return {
        os.path.join(RES, 'ic_launcher_background.xml'): android_hintergrund(),
        os.path.join(RES, 'ic_launcher_foreground.xml'): android_zeichen(),
        os.path.join(RES, 'ic_launcher_monochrome.xml'): android_einfarbig(),
        # Benachrichtigung: 24 dp, das Zeichen füllt die Fläche (Raster 44, wie bisher)
        os.path.join(RES, 'ic_stat_schnittplatz.xml'): android_einfarbig(24, 44, 0, 0, 0.74, '    <!-- Zeichen für die Benachrichtigung: weiß auf durchsichtig -->\n'),
    }


def main():
    pruefen = '--pruefen' in sys.argv
    fehler = []
    for f, text in dateien().items():
        if pruefen:
            alt = open(f, encoding='utf-8').read() if os.path.exists(f) else ''
            if alt != text:
                fehler.append(os.path.relpath(f, ROOT))
        else:
            with open(f, 'w', encoding='utf-8') as o:
                o.write(text)
            print('geschrieben:', os.path.relpath(f, ROOT))
    seite = os.path.join(ROOT, 'web/schnittplatz.html')
    if svg_klein() not in open(seite, encoding='utf-8').read():
        fehler.append('web/schnittplatz.html (Zeichen in der Kopfzeile: svg_klein())')
        if not pruefen:
            print('Achtung: Das Zeichen in web/schnittplatz.html passt nicht zu svg_klein().')
    if pruefen:
        if fehler:
            print('Passt nicht zu tools/logo.py (bitte „python3 tools/logo.py“ laufen lassen): ' + ', '.join(fehler))
            sys.exit(1)
        print('Das Zeichen der App passt zu tools/logo.py.')
        return
    if not shutil.which('rsvg-convert'):
        print('rsvg-convert fehlt: Die Bilder für den Store bleiben, wie sie sind.')
        return
    os.makedirs(PLAY, exist_ok=True)
    for name, svg, w, h in (('icon-512.png', svg_symbol(), 512, 512), ('feature-1024x500.png', svg_vorstellung(), 1024, 500)):
        with tempfile.NamedTemporaryFile('w', suffix='.svg', delete=False, encoding='utf-8') as t:
            t.write(svg)
        try:
            subprocess.run(['rsvg-convert', '-w', str(w), '-h', str(h), '-b', GRUND, t.name, '-o', os.path.join(PLAY, name)], check=True)
        finally:
            os.unlink(t.name)
        print('geschrieben:', os.path.join('docs/play', name))


if __name__ == '__main__':
    main()
