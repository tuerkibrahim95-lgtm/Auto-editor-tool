#!/usr/bin/env python3
"""Misst ein exportiertes Video gegen die Abnahmekriterien aus docs/ABNAHME.md.

    python3 tools/quality/measure.py export.mp4                       Datei und Ton
    python3 tools/quality/measure.py export.mp4 --muster              dazu Bildfolge, Versatz Ton/Bild, Farbtreue
                                                                      (export.mp4 ist das exportierte Prüfmuster)
    python3 tools/quality/measure.py export.mp4 --muster --quelle muster.mp4    dazu Bildtreue gegen die Quelle

  --opus-erlaubt   Opus statt AAC gilt nicht als Fehler (Chrome unter Linux kann kein AAC schreiben)
  --ohne-ton       Lautheit und Ton-Datenrate nicht prüfen (das Prüfmuster hat nur Pieptöne)
  --farbe-max N    Grenze der Farbtreue für diesen Lauf. Nur für Rechner, deren Chrome Blau ungenau umrechnet
                   (docs/ABNAHME.md). Auf GitHub und am Handy gilt die Vorgabe
  --json DATEI     Ergebnisse zusätzlich als JSON
  --name TEXT      Überschrift der Ausgabe

Gemessen wird unabhängig vom Schnittplatz, mit ffprobe und ffmpeg (Lautheit nach EBU R 128 über den Filter ebur128).
Rückgabe 1, wenn ein Pflichtkriterium verfehlt ist. Für --muster wird numpy gebraucht.
"""
import argparse
import json
import pathlib
import re
import struct
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import pattern as P  # noqa: E402

# Grenzen. Quellen und Begründung stehen in docs/ABNAHME.md.
LUFS_TARGET, LUFS_TOL = -14.0, 1.0
TRUE_PEAK_MAX = -1.0
SYNC_MAX_MS = 1000 / P.FPS / 2          # ein halbes Bild
DRIFT_MAX_MS = 5.0
FRAME_JITTER_MAX_MS = 1.0
KEYFRAME_MAX_S = 2.05
COLOR_MAX = 4                           # von 255, je Kanal
SSIM_MIN = 0.97
AUDIO_KBIT_MIN = 128
AV_LENGTH_MAX_S = 0.05


def run(cmd, binary=False):
    r = subprocess.run(cmd, capture_output=True)
    if r.returncode != 0:
        sys.exit(f'Befehl gescheitert: {" ".join(cmd[:6])} …\n{r.stderr.decode(errors="replace")[-600:]}')
    return (r.stdout, r.stderr.decode(errors='replace')) if binary else (r.stdout.decode(errors='replace'), r.stderr.decode(errors='replace'))


class Report:
    """known: Kennungen von Kriterien, die als Lücke bekannt sind (docs/ABNAHME.md). Sie werden gezeigt, zählen aber nicht als Fehler."""
    def __init__(self, known=()):
        self.rows = []
        self.known = set(known)

    def add(self, key, group, name, value, limit, ok, note=''):
        """ok: True bestanden, False verfehlt, None nur Angabe."""
        self.rows.append({'id': key, 'gruppe': group, 'name': name, 'wert': value, 'grenze': limit, 'ok': ok, 'hinweis': note,
                          'bekannt': ok is False and key in self.known})

    def failed(self):
        return [r for r in self.rows if r['ok'] is False and not r['bekannt']]

    def show(self, title):
        print(f'\n{title}')
        group = None
        for r in self.rows:
            if r['gruppe'] != group:
                group = r['gruppe']
                print(f'\n  {group}')
            mark = 'LÜCKE' if r['bekannt'] else {True: 'OK   ', False: 'FEHL ', None: '–    '}[r['ok']]
            line = f"    {mark} {r['id']:<3} {r['name']}: {r['wert']}"
            if r['grenze']:
                line += f"  (Grenze: {r['grenze']})"
            if r['hinweis']:
                line += f"  [{r['hinweis']}]"
            print(line)
        n = lambda f: len([r for r in self.rows if f(r)])
        print(f"\n  {n(lambda r: r['ok'] is True)} bestanden, {len(self.failed())} verfehlt"
              + (f", {n(lambda r: r['bekannt'])} bekannte Lücke(n)" if any(r['bekannt'] for r in self.rows) else '')
              + f", {n(lambda r: r['ok'] is None)} nur Angabe")


def top_boxes(path):
    out = []
    size = path.stat().st_size
    with open(path, 'rb') as f:
        pos = 0
        while pos + 8 <= size:
            f.seek(pos)
            n, kind = struct.unpack('>I4s', f.read(8))
            if n == 1:
                n = struct.unpack('>Q', f.read(8))[0]
            elif n == 0:
                n = size - pos
            if n < 8:
                break
            out.append(kind.decode('latin1'))
            pos += n
    return out


def fraction(text):
    try:
        a, b = text.split('/')
        return float(a) / float(b) if float(b) else 0.0
    except Exception:
        return 0.0


def check_file(path, rep, allow_opus, sparse=False):
    out, _ = run(['ffprobe', '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', str(path)])
    info = json.loads(out)
    v = next((s for s in info['streams'] if s['codec_type'] == 'video'), None)
    a = next((s for s in info['streams'] if s['codec_type'] == 'audio'), None)
    if not v:
        rep.add('D2', 'Datei', 'Bildspur', 'fehlt', 'H.264', False)
        return None, None, []

    boxes = top_boxes(path)
    mp4 = 'mp4' in info['format'].get('format_name', '') and 'moov' in boxes
    front = mp4 and 'mdat' in boxes and boxes.index('moov') < boxes.index('mdat')
    rep.add('D1', 'Datei', 'Behälter', 'MP4, Verzeichnis vorn' if front else ('MP4, Verzeichnis hinten' if mp4 else info['format'].get('format_name', '?')),
            'MP4, Verzeichnis vorn', bool(front), '' if front else 'Upload und Start dauern länger, wenn das Verzeichnis hinten liegt')

    codec = f"{v.get('codec_name', '?')} {v.get('profile', '')}".strip()
    ok = v.get('codec_name') == 'h264' and v.get('profile') in ('High', 'Main', 'Constrained Baseline', 'Baseline') and v.get('pix_fmt') in ('yuv420p', 'yuvj420p')
    rep.add('D2', 'Datei', 'Bild-Kodierung', f"{codec}, {v.get('pix_fmt')}, Stufe {int(v.get('level', 0)) / 10:.1f}", 'H.264, 4:2:0, 8 Bit', ok,
            '' if v.get('profile') == 'High' else 'Profil High wäre bei gleicher Größe schärfer')

    w, h = int(v['width']), int(v['height'])
    rot = next((sd.get('rotation') for sd in v.get('side_data_list', []) if 'rotation' in sd), 0)
    rep.add('D3', 'Datei', 'Bildgröße', f'{w} × {h}' + (f', gedreht {rot}°' if rot else ''), '1080 × 1920', (w, h) == (1080, 1920) and not rot)

    pk, _ = run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=pts_time,flags', '-of', 'csv=p=0', str(path)])
    pts, keys = [], []
    for line in pk.splitlines():
        parts = line.split(',')
        try:
            t = float(parts[0])
        except (ValueError, IndexError):
            continue
        pts.append(t)
        if len(parts) > 1 and 'K' in parts[1]:
            keys.append(t)
    pts.sort()
    keys.sort()
    fps = fraction(v.get('avg_frame_rate', '0/1'))
    gaps = [b - a2 for a2, b in zip(pts, pts[1:])]
    if gaps:
        step = 1 / P.FPS
        jitter = max(abs(g - step) for g in gaps) * 1000
        rep.add('D4', 'Datei', 'Bildrate', f'{fps:.3f} Bilder/s, {len(pts)} Bilder, größte Abweichung {jitter:.2f} ms', f'30 Bilder/s, gleichmäßig auf {FRAME_JITTER_MAX_MS:.0f} ms',
                abs(fps - P.FPS) < 0.01 and jitter <= FRAME_JITTER_MAX_MS)
    cp, ct, cs, cr = v.get('color_primaries'), v.get('color_transfer'), v.get('color_space'), v.get('color_range')
    tagged = (cp, ct, cs) == ('bt709', 'bt709', 'bt709') and cr == 'tv'
    rep.add('D5', 'Datei', 'Farbkennzeichnung', f"{cp or 'keine'}/{ct or 'keine'}/{cs or 'keine'}, Bereich {cr or 'keiner'}", 'BT.709, begrenzter Bereich', tagged,
            '' if tagged else 'Ohne passende Kennzeichnung zeigen Abspieler die Farben verschieden')
    if len(keys) > 1:
        far = max(b - a2 for a2, b in zip(keys, keys[1:] + [pts[-1]]))
        rep.add('D6', 'Datei', 'Schlüsselbilder', f'alle {far:.2f} s oder dichter', 'höchstens alle 2 s', far <= KEYFRAME_MAX_S)
    vb = int(v.get('bit_rate') or 0)
    rep.add('D9', 'Datei', 'Bild-Datenrate', f'{vb / 1e6:.1f} Mbit/s' if vb else 'unbekannt', '', None, 'hängt vom Inhalt ab; Instagram rechnet ohnehin neu')

    if not a:
        rep.add('D7', 'Datei', 'Tonspur', 'fehlt', 'AAC, 48 kHz, Stereo', False)
    else:
        ab = int(a.get('bit_rate') or 0)
        desc = f"{a.get('codec_name')} {a.get('profile', '')}".strip() + f", {int(a.get('sample_rate', 0)) / 1000:g} kHz, {a.get('channels')} Kanäle" + (f', {ab // 1000} kbit/s' if ab else '')
        aac = a.get('codec_name') == 'aac' and a.get('profile') == 'LC'
        opus = a.get('codec_name') == 'opus'
        # Gemessen wird die mittlere Datenrate; Pausen drücken sie unter den eingestellten Wert, deshalb mit Luft
        form = int(a.get('sample_rate', 0)) == 48000 and int(a.get('channels', 0)) == 2 and (sparse or not ab or ab >= AUDIO_KBIT_MIN * 1000 * 0.75)
        if opus and allow_opus:
            rep.add('D7', 'Datei', 'Ton-Kodierung', desc, 'AAC-LC, 48 kHz, Stereo, ab 128 kbit/s', None, 'Opus: Chrome unter Linux kann kein AAC schreiben. Am Handy muss hier AAC stehen')
        else:
            rep.add('D7', 'Datei', 'Ton-Kodierung', desc, 'AAC-LC, 48 kHz, Stereo, ab 128 kbit/s', aac and form,
                    '' if aac else 'Instagram und viele Abspieler erwarten AAC')
        vd, ad = float(v.get('duration') or 0), float(a.get('duration') or 0)
        if vd and ad:
            rep.add('D8', 'Datei', 'Länge von Bild und Ton', f'Bild {vd:.3f} s, Ton {ad:.3f} s', f'Unterschied höchstens {AV_LENGTH_MAX_S * 1000:.0f} ms', abs(vd - ad) <= AV_LENGTH_MAX_S)
    return v, a, pts


def check_sound(path, rep):
    _, err = run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(path), '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-'])
    tail = err[err.rfind('Summary:'):] if 'Summary:' in err else ''
    def num(pattern):
        m = re.search(pattern, tail)
        return float(m.group(1)) if m else None
    lufs = num(r'I:\s+(-?[\d.]+) LUFS')
    lra = num(r'LRA:\s+(-?[\d.]+) LU')
    tp = num(r'Peak:\s+(-?[\d.]+) dBFS')
    if lufs is None:
        rep.add('T1', 'Ton', 'Lautheit', 'nicht messbar', f'{LUFS_TARGET:g} LUFS ± {LUFS_TOL:g}', False)
        return
    rep.add('T1', 'Ton', 'Lautheit', f'{lufs:.1f} LUFS', f'{LUFS_TARGET:g} LUFS ± {LUFS_TOL:g}', abs(lufs - LUFS_TARGET) <= LUFS_TOL)
    if tp is not None:
        rep.add('T2', 'Ton', 'Spitze (True Peak)', f'{tp:.1f} dBTP', f'höchstens {TRUE_PEAK_MAX:g} dBTP', tp <= TRUE_PEAK_MAX + 0.05,
                '' if tp <= TRUE_PEAK_MAX + 0.05 else 'Darüber kann es nach dem Umrechnen bei Instagram verzerren')
    if lra is not None:
        rep.add('T3', 'Ton', 'Lautheitsumfang', f'{lra:.1f} LU', '', None)


def locate(gray, k):
    """Wo liegt das Muster in diesem Bild? Gibt Maßstab und Mitte der Bildnummer zurück (in Muster-Pixeln) oder None."""
    import numpy as np
    def band(top):
        return gray[int((top + 0.3 * P.BIT_H) * k):int((top + 0.7 * P.BIT_H) * k)].astype(np.float32).mean(axis=0)
    diff = np.abs(band(P.BITS_TOP) - band(P.BITS_INV_TOP)) > 100
    xs = np.flatnonzero(diff)
    if len(xs) < P.BITS * P.BIT_W * k * 0.7:
        return None
    x0, x1 = xs[0], xs[-1] + 1
    scale = (x1 - x0) / (P.BITS * P.BIT_W * k)
    cx = (x0 + x1) / 2 / k
    y_lo, y_hi = int((P.BITS_TOP - 90) * k), int((P.BITS_INV_TOP + P.BIT_H + 90) * k)
    rows = np.abs(gray[y_lo:y_hi, x0:x1].astype(np.float32) - P.GRAY).mean(axis=1) > 80
    ys = np.flatnonzero(rows)
    if not len(ys):
        return None
    cy = (y_lo + (ys[0] + ys[-1] + 1) / 2) / k
    return scale, cx, cy


CX0 = P.W / 2
CY0 = (P.BITS_TOP + P.BITS_INV_TOP + P.BIT_H) / 2


def sample(img, k, geo, rect, part=0.5):
    """Mittelwert im mittleren Teil eines Muster-Rechtecks, umgerechnet auf die Lage im Bild."""
    scale, cx, cy = geo
    x0, y0, x1, y1 = rect
    mx, my = (x0 + x1) / 2, (y0 + y1) / 2
    hw, hh = (x1 - x0) * part / 2 * scale, (y1 - y0) * part / 2 * scale
    X, Y = cx + (mx - CX0) * scale, cy + (my - CY0) * scale
    a, b, c, d = int((X - hw) * k), int((X + hw) * k), int((Y - hh) * k), int((Y + hh) * k)
    a, c = max(a, 0), max(c, 0)
    if b <= a or d <= c:
        return None
    return img[c:d, a:b].reshape(-1, img.shape[2] if img.ndim == 3 else 1).mean(axis=0)


def check_pattern(path, rep, v, pts, source, color_max=COLOR_MAX):
    import numpy as np
    sw, sh = 270, 480
    k = sw / P.W
    raw, _ = run(['ffmpeg', '-loglevel', 'error', '-i', str(path), '-map', '0:v:0', '-fps_mode', 'passthrough',
                  '-vf', f'scale={sw}:{sh}:flags=area,format=gray', '-f', 'rawvideo', '-'], binary=True)
    n = len(raw) // (sw * sh)
    frames = np.frombuffer(raw[:n * sw * sh], dtype=np.uint8).reshape(n, sh, sw)
    if n != len(pts):
        pts = pts[:n] if len(pts) > n else pts + [pts[-1] + (i + 1) / P.FPS for i in range(n - len(pts))]

    numbers, flashes, scales, unread = [], [], [], 0
    for i in range(n):
        geo = locate(frames[i], k)
        if not geo:
            numbers.append(None)
            unread += 1
            continue
        scales.append(geo[0])
        g3 = frames[i][:, :, None]
        val = 0
        good = True
        for b in range(P.BITS):
            hi = sample(g3, k, geo, P.bit_rect(b))
            lo = sample(g3, k, geo, P.bit_rect(b, inverted=True))
            if hi is None or lo is None or abs(float(hi[0]) - float(lo[0])) < 90:
                good = False
                break
            val = (val << 1) | (1 if hi[0] > lo[0] else 0)
        numbers.append(val if good else None)
        unread += 0 if good else 1
        fl = sample(g3, k, geo, P.FLASH)
        if fl is not None and fl[0] > 128:
            flashes.append(i)

    seen = [x for x in numbers if x is not None]
    if len(seen) < n * 0.9:
        rep.add('B1', 'Bild (Prüfmuster)', 'Bildfolge', f'Muster nur in {len(seen)} von {n} Bildern lesbar', 'jedes Bild genau einmal', False, 'Ist das wirklich das exportierte Prüfmuster?')
        return
    dup = sum(1 for a2, b in zip(seen, seen[1:]) if b == a2)
    skip = sum(b - a2 - 1 for a2, b in zip(seen, seen[1:]) if b > a2 + 1)
    back = sum(1 for a2, b in zip(seen, seen[1:]) if b < a2)
    zoom = (min(scales), max(scales))
    neutral = abs(zoom[0] - 1) < 0.004 and abs(zoom[1] - 1) < 0.004
    rep.add('B1', 'Bild (Prüfmuster)', 'Bildfolge', f'{len(seen)} Bilder, Nummern {seen[0]}–{seen[-1]}, {dup} doppelt, {skip} fehlen, {back} rückwärts' + (f', {unread} unlesbar' if unread else ''),
            'jedes Bild genau einmal', dup == 0 and skip == 0 and back == 0 and unread == 0)
    rep.add('B0', 'Bild (Prüfmuster)', 'Bildausschnitt', 'unverändert' if neutral else f'Maßstab {zoom[0]:.3f} bis {zoom[1]:.3f}', '', None,
            '' if neutral else 'Der Schnittplatz zoomt (Bewegung an). Farb- und Bildtreue brauchen einen Export ohne Bewegung')

    # Farbtreue: ein Bild in voller Größe, umgerechnet so, wie es die Kennzeichnung der Datei verlangt
    pick = next((i for i in range(n // 2, n) if numbers[i] is not None and i not in flashes), None)
    if pick is not None:
        matrix = {'bt709': 'bt709', 'smpte170m': 'smpte170m', 'bt470bg': 'bt470bg', 'bt2020nc': 'bt2020'}.get(v.get('color_space') or '', 'bt709')
        rng = 'pc' if v.get('color_range') == 'pc' else 'tv'
        w, h = int(v['width']), int(v['height'])
        rgb, _ = run(['ffmpeg', '-loglevel', 'error', '-i', str(path), '-map', '0:v:0', '-fps_mode', 'passthrough',
                      '-vf', f"select=eq(n\\,{pick}),scale=in_color_matrix={matrix}:in_range={rng}:out_range=pc:flags=accurate_rnd+full_chroma_int+full_chroma_inp,format=rgb24",
                      '-frames:v', '1', '-f', 'rawvideo', '-'], binary=True)
        if len(rgb) == w * h * 3:
            img = np.frombuffer(rgb, dtype=np.uint8).reshape(h, w, 3)
            kk = w / P.W
            geo = locate(img.astype(np.float32).mean(axis=2), kk)
            worst_err, worst_name, worst_got, worst_want = -1.0, '', None, None
            if geo:
                for ci, want in enumerate(P.COLORS):
                    got = sample(img, kk, geo, P.patch_rect(ci), part=0.45)
                    if got is None:
                        continue
                    e = float(np.abs(got - np.array(want)).max())
                    if e > worst_err:
                        worst_err, worst_name, worst_got, worst_want = e, P.COLOR_NAMES[ci], got, want
            if worst_err >= 0:
                got = ', '.join(f'{x:.0f}' for x in worst_got)
                rep.add('B2', 'Bild (Prüfmuster)', 'Farbtreue', f'größte Abweichung {worst_err:.1f} von 255 ({worst_name}: {got} statt {worst_want[0]}, {worst_want[1]}, {worst_want[2]})',
                        f'höchstens {color_max:g} von 255 je Farbe', worst_err <= color_max,
                        '' if color_max == COLOR_MAX else f'Grenze für diesen Lauf gelockert, sonst {COLOR_MAX} (docs/ABNAHME.md, Farbtreue)')

    # Bildtreue gegen die Quelle: nur sinnvoll, wenn der Ausschnitt unverändert ist
    if source and neutral and (int(v['width']), int(v['height'])) == (P.W, P.H):
        _, err = run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(path), '-i', str(source),
                      '-lavfi', '[0:v]settb=1/30,setpts=N[a];[1:v]settb=1/30,setpts=N[b];[a][b]ssim=shortest=1', '-an', '-f', 'null', '-'])
        m = re.search(r'SSIM Y:([\d.]+).*All:([\d.]+)', err)
        if m:
            y = float(m.group(1))
            rep.add('B3', 'Bild (Prüfmuster)', 'Bildtreue zur Quelle', f'SSIM {y:.4f} (Helligkeit), {float(m.group(2)):.4f} (gesamt)', f'mindestens {SSIM_MIN}', y >= SSIM_MIN)

    # Versatz Ton/Bild: Blitz im Bild gegen Einsatz des Pieptons
    araw, _ = run(['ffmpeg', '-loglevel', 'error', '-i', str(path), '-map', '0:a:0', '-af', 'aresample=async=1:first_pts=0',
                   '-ac', '1', '-ar', str(P.RATE), '-f', 'f32le', '-'], binary=True)
    audio = np.abs(np.frombuffer(araw, dtype='<f4'))
    starts = [i for i in flashes if i == 0 or (i - 1) not in flashes]
    offs = []
    for i in starts:
        tv = pts[i]
        a0, a1 = max(0, int((tv - 0.3) * P.RATE)), min(len(audio), int((tv + 0.3) * P.RATE))
        if a1 - a0 < 100:
            continue
        win = audio[a0:a1]
        peak = float(win.max())
        if peak < 0.01:
            continue
        on = int(np.argmax(win > 0.3 * peak))
        offs.append(((a0 + on) / P.RATE - tv) * 1000)
    if len(offs) < 3:
        rep.add('S1', 'Ton zu Bild (Prüfmuster)', 'Versatz', f'nur {len(offs)} von {len(starts)} Blitzen mit Piepton gefunden', f'höchstens {SYNC_MAX_MS:.1f} ms', False)
    else:
        worst = max(offs, key=abs)
        mean = sum(offs) / len(offs)
        word = 'nach' if mean > 0 else 'vor'
        rep.add('S1', 'Ton zu Bild (Prüfmuster)', 'Versatz', f'Ton im Mittel {abs(mean):.1f} ms {word} dem Bild, größter Wert {worst:+.1f} ms, {len(offs)} Messpunkte',
                f'höchstens {SYNC_MAX_MS:.1f} ms (ein halbes Bild)', abs(worst) <= SYNC_MAX_MS)
        drift = offs[-1] - offs[0]
        rep.add('S2', 'Ton zu Bild (Prüfmuster)', 'Auseinanderlaufen', f'{drift:+.1f} ms vom ersten zum letzten Messpunkt', f'höchstens {DRIFT_MAX_MS:g} ms', abs(drift) <= DRIFT_MAX_MS)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('datei')
    ap.add_argument('--muster', action='store_true')
    ap.add_argument('--quelle')
    ap.add_argument('--opus-erlaubt', action='store_true')
    ap.add_argument('--ohne-ton', action='store_true', help='Lautheit nicht prüfen (das Prüfmuster hat nur Pieptöne)')
    ap.add_argument('--farbe-max', type=float, default=COLOR_MAX, help='Grenze der Farbtreue für diesen Lauf (Vorgabe %(default)s von 255)')
    ap.add_argument('--json')
    ap.add_argument('--name')
    a = ap.parse_args()
    path = pathlib.Path(a.datei)
    if not path.is_file():
        sys.exit(f'Datei fehlt: {path}')
    rep = Report()
    v, audio, pts = check_file(path, rep, a.opus_erlaubt, sparse=a.ohne_ton)
    if audio and not a.ohne_ton:
        check_sound(path, rep)
    if a.muster and v:
        check_pattern(path, rep, v, pts, a.quelle, color_max=a.farbe_max)
    rep.show(a.name or f'Messung: {path.name} ({path.stat().st_size / 1e6:.1f} MB)')
    if a.json:
        pathlib.Path(a.json).write_text(json.dumps({'datei': path.name, 'ergebnisse': rep.rows}, ensure_ascii=False, indent=1), encoding='utf-8')
    sys.exit(1 if rep.failed() else 0)


if __name__ == '__main__':
    main()
