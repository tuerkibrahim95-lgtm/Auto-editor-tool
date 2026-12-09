#!/usr/bin/env python3
"""Misst den Messlauf der Übergänge gegen Ü1 bis Ü7 (docs/ABNAHME.md, „Übergänge“).

    python3 tools/quality/measure_transitions.py schnittplatz-uebergaenge-….mp4

  --quelle DATEI   das Übergangsmuster (Vorgabe: web/app/uebergang.mp4)
  --opus-erlaubt   Opus statt AAC gilt nicht als Fehler (Chrome unter Linux kann kein AAC schreiben)
  --json DATEI     Ergebnisse zusätzlich als JSON
  --name TEXT      Überschrift der Ausgabe
  --schnitte       je Schnitt eine Zeile mit den Messwerten

Was erwartet wird (welches Quellbild wann, welche Art an welchem Schnitt, Fenster, Griff), steht in transitions.py. Gemessen
wird mit ffmpeg und numpy, nichts vom Schnittplatz. Die Datei wird mit ihrer eigenen Farbkennzeichnung gelesen, das Muster
ebenso. Rückgabe 1, wenn ein Kriterium verfehlt ist.
"""
import argparse
import json
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import measure as M  # noqa: E402
import transitions as T  # noqa: E402

QW, QH = 270, 480                      # Auswertung in einem Viertel der Größe
Q = QW / T.W
CLEAN_MEAN, CLEAN_P99 = 2.0, 12.0      # Ü4: mehr Abweichung als die ruhigen Bilder derselben Datei
BACK_TOL = 0.02                        # Ü2: so weit darf ein Verlauf zurück
STEP_MAX = 0.5                         # Ü2: so viel des Wegs in einem Bild
ZOOM_TOL = 0.003                       # Ü2: Maßstab
FOREIGN_DIST, FOREIGN_MAX = 24.0, 0.005  # Ü5: so weit von der Mischung aus altem und neuem Bild, so viel der Fläche
FLASH_CD, FLASH_DARK, PEAK_WHITE = 20.0, 160.0, 200.0   # Ü6 (ITU-R BT.1702-3)
RED_RATIO, RED_STEP = 0.8, 20.0        # Ü6, gesättigtes Rot (WCAG 2.x)
FLASH_AREA, FLASH_MAX = 0.25, 3
BLOCK = 10                             # Ü6: Blöcke von 10 × 10 Pixeln im Viertelbild (40 × 40 im vollen)
HF_HZ, HF_WIN, HF_NEAR, HF_MAX = 4000.0, 0.005, 0.015, -70.0   # Ü7
READ_MIN = 24.0                        # Zähler: Unterschied hell/dunkel je Block, damit er als lesbar gilt


def decode(path, v, w, h, fmt='rgb24', select=None):
    matrix = {'bt709': 'bt709', 'smpte170m': 'smpte170m', 'bt470bg': 'bt470bg', 'bt2020nc': 'bt2020'}.get(v.get('color_space') or '', 'bt709')
    rng = 'pc' if v.get('color_range') == 'pc' else 'tv'
    vf = f'scale={w}:{h}:in_color_matrix={matrix}:in_range={rng}:out_range=pc:flags=area+accurate_rnd+full_chroma_int,format={fmt}'
    if select is not None:
        vf = 'select=' + '+'.join(f'eq(n\\,{i})' for i in select) + ',' + vf
    raw, _ = M.run(['ffmpeg', '-loglevel', 'error', '-i', str(path), '-map', '0:v:0', '-fps_mode', 'passthrough', '-vf', vf, '-f', 'rawvideo', '-'], binary=True)
    c = 3 if fmt == 'rgb24' else 1
    n = len(raw) // (w * h * c)
    a = np.frombuffer(raw[:n * w * h * c], dtype=np.uint8)
    return a.reshape(n, h, w, c) if c == 3 else a.reshape(n, h, w)


def probe(path):
    out, _ = M.run(['ffprobe', '-v', 'error', '-print_format', 'json', '-show_streams', str(path)])
    return next(s for s in json.loads(out)['streams'] if s['codec_type'] == 'video')


def field_mask():
    m = np.zeros((QH, QW), dtype=bool)
    for y0, y1 in T.FIELD_ROWS:
        m[int(y0 * Q):int(y1 * Q)] = True
    return m


FIELD = field_mask()


def gray(img):
    return np.rint(img.astype(np.float32) @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)).astype(np.uint8)


def read_counter(g, kind, z=1.0, cx=T.W / 2, cy=T.H / 2, dx=0.0, bits=None, allowed=None):
    """Bits des Zählers der Szene kind im Viertelbild g (Helligkeit). Lage: Musterpunkt (x, y) → (cx + (x − W/2)·z + dx,
    cy + (y − H/2)·z). bits: welche Bits (0 = niedrigstes), allowed(x0, x1): ob ein Block an dieser Stelle gelesen werden darf.
    Gibt {bit: 0/1} zurück, oder None, wenn ein Bit nicht lesbar ist."""
    out = {}
    for i in (range(T.BITS) if bits is None else bits):
        vals = []
        for inv in (False, True):
            x0, y0, x1, y1 = T.bit_rect(kind, i, inv)
            X0, X1 = cx + (x0 - T.W / 2) * z + dx, cx + (x1 - T.W / 2) * z + dx
            Y0, Y1 = cy + (y0 - T.H / 2) * z, cy + (y1 - T.H / 2) * z
            if allowed is not None and not allowed(X0, X1):
                return None
            mx, my, hw, hh = (X0 + X1) / 2, (Y0 + Y1) / 2, (X1 - X0) / 4, (Y1 - Y0) / 4
            a, b, c, d = int(round((mx - hw) * Q)), int(round((mx + hw) * Q)), int(round((my - hh) * Q)), int(round((my + hh) * Q))
            if a < 0 or c < 0 or b > QW or d > QH or b <= a or d <= c:
                return None
            vals.append(float(g[c:d, a:b].mean()))
        if abs(vals[0] - vals[1]) < READ_MIN:
            return None
        out[i] = 1 if vals[0] > vals[1] else 0
    return out


def bits_of(n, bits):
    return {i: (n >> i) & 1 for i in bits}


def value(b):
    return sum(v << i for i, v in b.items())


def zoom_geometry(g_full, kind, field_luma):
    """Maßstab und Mitte des Zählers im vollen Bild (Helligkeit): Rahmen um alles, was deutlich heller oder dunkler als die
    Fläche ist. Jede Spalte des Zählers hat einen hellen und einen dunklen Block, jede Zeile ebenso."""
    m = np.abs(g_full.astype(np.float32) - field_luma) > 60
    cols, rows = np.flatnonzero(m.any(axis=0)), np.flatnonzero(m.any(axis=1))
    if len(cols) < 10 or len(rows) < 10:
        return None
    x0, x1, y0, y1 = cols[0], cols[-1] + 1, rows[0], rows[-1] + 1
    bx0, by0, bx1, by1 = T.counter_box(kind)
    zx, zy = (x1 - x0) / (bx1 - bx0), (y1 - y0) / (by1 - by0)
    # Mitte des Bilds, um die gezoomt wird: aus Lage und Maßstab des Zählers zurückgerechnet
    cx = (x0 + x1) / 2 - ((bx0 + bx1) / 2 - T.W / 2) * zx
    cy = (y0 + y1) / 2 - ((by0 + by1) / 2 - T.H / 2) * zy
    return zx, zy, cx, cy


def seg_dist(p, a, b):
    """Abstand der Farben p (… × 3) von der Strecke a–b."""
    ab = b - a
    t = np.clip(((p - a) @ ab) / float(ab @ ab), 0, 1)
    return np.linalg.norm(p - (a + t[..., None] * ab), axis=-1)


def flash_count(L, thr, dark=None):
    """Übergänge je Block (Leuchtdichte oder Rotwert über die Zeit, Form n × blöcke): gegenläufige Änderungen um mindestens thr,
    bei der Leuchtdichte nur, wenn das dunklere Bild unter dark liegt. Gibt eine Matrix n × blöcke mit 1 am Bild jedes Übergangs."""
    n, b = L.shape
    ext = L[0].copy()
    direction = np.zeros(b, dtype=np.int8)
    hits = np.zeros((n, b), dtype=np.uint8)
    for i in range(1, n):
        x = L[i]
        up = (direction >= 0) & (x > ext) & (direction == 1)
        dn = (direction <= 0) & (x < ext) & (direction == -1)
        ext = np.where(up | dn, x, ext)
        rise = (direction != 1) & (x - ext >= thr)
        fall = (direction != -1) & (ext - x >= thr)
        if dark is not None:
            rise &= np.minimum(x, ext) < dark
            fall &= np.minimum(x, ext) < dark
        hits[i] = rise | fall
        direction = np.where(rise, 1, np.where(fall, -1, direction)).astype(np.int8)
        ext = np.where(rise | fall, x, ext)
    return hits


def worst_window(hits):
    """Höchste Zahl Übergänge in einer Sekunde, die auf mindestens 25 % der Fläche gleichzeitig vorkommt."""
    n, b = hits.shape
    c = np.cumsum(np.vstack([np.zeros((1, b), dtype=np.int32), hits.astype(np.int32)]), axis=0)
    best, at = 0, 0
    k = max(1, math.ceil(FLASH_AREA * b))
    for i in range(0, max(1, n - T.FPS + 1)):
        w = c[min(n, i + T.FPS)] - c[i]
        v = int(np.sort(w)[::-1][k - 1])
        if v > best:
            best, at = v, i
    return best, at


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('datei')
    ap.add_argument('--quelle', default=str(HERE.parent.parent / 'web' / 'app' / 'uebergang.mp4'))
    ap.add_argument('--opus-erlaubt', action='store_true')
    ap.add_argument('--json')
    ap.add_argument('--name')
    ap.add_argument('--schnitte', action='store_true')
    a = ap.parse_args()
    path, src_path = pathlib.Path(a.datei), pathlib.Path(a.quelle)
    for p in (path, src_path):
        if not p.is_file():
            sys.exit(f'Datei fehlt: {p}')

    rep = M.Report()
    v, audio, pts = M.check_file(path, rep, a.opus_erlaubt, sparse=True)
    if not v:
        rep.show(a.name or f'Übergänge: {path.name}')
        sys.exit(1)
    segs, nout = T.timeline()
    G = 'Übergänge'

    # Bilder lesen: Ausgabe ganz, von der Quelle nur, was gebraucht wird
    out = decode(path, v, QW, QH)
    n = len(out)
    seg_of = np.zeros(nout, dtype=int)
    for s in segs:
        seg_of[s['f0']:s['f0'] + s['len']] = s['i']
    expect = np.array([segs[seg_of[i]]['src'] + i - segs[seg_of[i]]['f0'] for i in range(nout)])
    need = set(expect.tolist())
    for s in segs:
        if s['old']:
            need.update(f for f in (T.old_frame(s, k) for k in range(s['w1'] - s['f0'])) if f is not None)
    sv = probe(src_path)
    src_all = decode(src_path, sv, QW, QH)
    src = {f: src_all[f].copy() for f in sorted(need) if f < len(src_all)}
    del src_all
    if n != nout:
        rep.add('Ü3', G, 'Bilder in der Datei', f'{n} statt {nout}', f'{nout}', False, 'Die Zeitleiste des Plans ist nicht herausgekommen')
        rep.show(a.name or f'Übergänge: {path.name}')
        sys.exit(1)

    # Fenster je Schnitt; ruhige Bilder: nicht in einem Fenster und mindestens 2 Bilder weg von jedem Schnitt
    cuts = [s for s in segs if s['i'] > 0]
    in_win = np.zeros(nout, dtype=bool)
    margin = np.zeros(nout, dtype=bool)        # Fenster samt einem Bild davor und danach (Ü1 erlaubt 1 Bild)
    for s in cuts:
        if s['type']:
            in_win[s['w0']:s['w1']] = True
            margin[max(0, s['w0'] - 1):min(nout, s['w1'] + 1)] = True
    near_cut = np.zeros(nout, dtype=bool)
    for s in cuts:
        near_cut[max(0, s['f0'] - 2):min(nout, s['f0'] + 2)] = True
    quiet = ~margin & ~near_cut

    # Abweichung jedes Bilds von seinem Quellbild
    D = np.zeros(nout)
    P99 = np.zeros(nout)
    for i in range(nout):
        d = np.abs(out[i].astype(np.int16) - src[expect[i]].astype(np.int16)).mean(axis=2)
        D[i], P99[i] = d.mean(), np.percentile(d, 99)
    D0, P0 = float(np.median(D[quiet])), float(np.median(P99[quiet]))
    clean = (D <= D0 + CLEAN_MEAN) & (P99 <= P0 + CLEAN_P99)

    # Farben der Flächen, wie sie in dieser Datei herauskommen (ruhige Bilder)
    fcol = np.array([out[i][FIELD].reshape(-1, 3).astype(np.float64).mean(axis=0) for i in range(nout)])
    kinds = np.array([segs[seg_of[i]]['kind'] for i in range(nout)])
    col = {k: fcol[quiet & (kinds == k)].mean(axis=0) for k in 'XY'}

    # Ü4: außerhalb der Fenster sauber
    outside = ~margin
    bad4 = np.flatnonzero(outside & ~clean)
    worst = int(np.argmax(np.where(outside, D - D0, -1e9)))
    rep.add('Ü4', G, 'Saubere Ränder', f'{int(outside.sum())} Bilder außerhalb der Fenster, {len(bad4)} mit Rest' + (f' (zuerst Bild {bad4[0]})' if len(bad4) else '')
            + f'; ruhig: Abweichung {D0:.2f}, 99 % bis {P0:.1f}; schlimmstes Bild {worst}: +{D[worst] - D0:.2f}, 99 % +{P99[worst] - P0:.1f}',
            f'höchstens +{CLEAN_MEAN:g} im Mittel, +{CLEAN_P99:g} bei 99 %', len(bad4) == 0)

    # Je Schnitt: Ü1, Ü2, Ü5 und die Zähler im Übergang (Ü3)
    gr = [gray(out[i]) for i in range(nout)]
    rows, fails = [], {k: [] for k in ('Ü1', 'Ü2', 'Ü3', 'Ü5')}
    checked3 = mism3 = 0
    zoom_full = {}
    zcuts = [s for s in cuts if s['type'] == 'zoom']
    if zcuts:
        sel = sorted({i for s in zcuts for i in range(s['f0'], min(nout, s['w1'] + 1))})
        full = decode(path, v, T.W, T.H, fmt='gray', select=sel)
        zoom_full = dict(zip(sel, full))
    for s in cuts:
        t, f0, w0, w1, j = s['type'], s['f0'], s['w0'], s['w1'], s['i']
        g_prev = segs[j - 1]
        row = {'schnitt': j, 'bild': f0, 'art': s['want'], 'wirkt': t or 'keiner', 'fenster': [w0, w1], 'altes': s['old']}
        if not t:
            rows.append(row)
            continue
        name = f'Schnitt {j} ({T.NAMES[t]}, Bild {f0})'
        # Ü1
        first_ok = not clean[f0]
        pre_ok = (not T.WINDOW[t][0]) or not clean[f0 - 1]
        k_clean = next((i for i in range(f0, w1) if clean[i]), None)
        stays = k_clean is None or all(clean[i] for i in range(k_clean, w1))
        fin = s['cut_short'] or w1 >= nout or clean[w1] or (w1 + 1 < nout and clean[w1 + 1])
        row['ü1'] = {'erstes': bool(first_ok), 'davor': bool(pre_ok), 'fertig_ab': k_clean, 'bleibt': bool(stays), 'am_ende': bool(fin)}
        if not (first_ok and pre_ok and stays and fin):
            why = [] if first_ok else ['erstes Bild nach dem Schnitt schon fertig']
            why += [] if pre_ok else ['letztes Bild davor ohne Übergang']
            why += [] if stays else [f'ab Bild {k_clean} fertig, danach wieder nicht']
            why += [] if fin else [f'am Ende des Fensters (Bild {w1}) nicht fertig']
            fails['Ü1'].append(f'{name}: {", ".join(why)}')
        # Ü2
        if t in T.PREV:
            cs, ct = fcol[f0 - 1], col[s['kind']]
            span = ct - cs
            prog = [0.0] + [float((fcol[i] - cs) @ span / (span @ span)) for i in range(f0, w1)]
            if not s['cut_short'] and w1 < nout:
                prog.append(float((fcol[w1] - cs) @ span / (span @ span)))
            steps = np.diff(prog)
            row['ü2'] = [round(x, 3) for x in prog]
            if steps.min() < -BACK_TOL or steps.max() > STEP_MAX:
                fails['Ü2'].append(f'{name}: Verlauf {", ".join(f"{x:.2f}" for x in prog)}')
        elif t == 'zoom':
            fl = float(np.median(gray(np.array([col[s['kind']]]))))
            zs = []
            for i in range(f0, min(nout, w1 + 1)):
                geo = zoom_geometry(zoom_full[i], s['kind'], fl)
                zs.append(geo)
            ok = all(zs)
            z = [g[0] for g in zs] if ok else []
            row['ü2'] = [round(float(x), 4) for x in z]
            if not ok:
                fails['Ü2'].append(f'{name}: Zähler nicht gefunden')
            else:
                steps = np.diff(z)
                total = max(z[0] - 1, 1e-6)
                if steps.max() > ZOOM_TOL or (-steps).max() > STEP_MAX * total or abs(z[-1] - 1) > ZOOM_TOL:
                    fails['Ü2'].append(f'{name}: Maßstab {", ".join(f"{x:.3f}" for x in z)}')
        else:
            lo = max(0, w0 - 1)
            hi = min(nout, w1 + 1)
            dev = np.maximum(D[lo:hi] - D0, 0)
            peak = int(np.argmax(dev))
            top = float(dev[peak])
            rise, fall = np.diff(dev[:peak + 1]), np.diff(dev[peak:])
            back = max([0.0] + list(-rise) + list(fall)) / max(top, 1e-6)
            jump_rise = (rise.max() / top) if len(rise) and t != 'blitz' else 0.0
            jump_fall = ((-fall).max() / top) if len(fall) else 0.0
            row['ü2'] = [round(float(x), 1) for x in dev]
            if back > BACK_TOL or jump_rise > STEP_MAX or jump_fall > STEP_MAX:
                fails['Ü2'].append(f'{name}: Verlauf {", ".join(f"{x:.0f}" for x in dev)}')
        # Ü5: in den Flächen nur altes Bild, neues Bild oder Mischung
        if t in T.PREV or t == 'zoom':
            fr = []
            for i in range(f0, w1):
                p = out[i][FIELD].reshape(-1, 3).astype(np.float64)
                fr.append(float((seg_dist(p, col['X'], col['Y']) > FOREIGN_DIST).mean()))
            row['ü5'] = round(max(fr), 4)
            if max(fr) > FOREIGN_MAX:
                k = int(np.argmax(fr))
                fails['Ü5'].append(f'{name}: Bild {f0 + k} zu {max(fr) * 100:.1f} % fremd')
        # Ü3 im Übergang: Zähler, wo lesbar
        reads = []
        for i in range(w0, w1):
            k = i - f0
            if i < f0:                                       # Vorlauf: das alte Bild läuft normal
                want_new, want_old = None, expect[i]
            else:
                want_new, want_old = expect[i], T.old_frame(s, k) if t in T.PREV else None
            kind_new, kind_old = s['kind'], g_prev['kind']
            got = {}
            if t in ('ueber',):
                pr = float((fcol[i] - fcol[f0 - 1]) @ (col[kind_new] - fcol[f0 - 1]) / max(1e-9, (col[kind_new] - fcol[f0 - 1]) @ (col[kind_new] - fcol[f0 - 1])))
                if want_new is not None and pr >= 0.6:
                    got['neu'] = (read_counter(gr[i], kind_new), want_new, None)
                if want_old is not None and pr <= 0.4:
                    got['alt'] = (read_counter(gr[i], kind_old), want_old, None)
            elif t == 'schieben':
                pr = float((fcol[i] - fcol[f0 - 1]) @ (col[kind_new] - fcol[f0 - 1]) / max(1e-9, (col[kind_new] - fcol[f0 - 1]) @ (col[kind_new] - fcol[f0 - 1])))
                xb = T.W * (1 - pr)
                low = list(range(3))
                got['neu'] = (read_counter(gr[i], kind_new, dx=xb, bits=low, allowed=lambda x0, x1: x0 > xb + 8 and x1 < T.W - 4), want_new, low)
                if want_old is not None:
                    got['alt'] = (read_counter(gr[i], kind_old, dx=xb - T.W, bits=low, allowed=lambda x0, x1: x0 > 4 and x1 < xb - 8), want_old, low)
            elif t == 'zoom':
                geo = zoom_geometry(zoom_full[i], kind_new, float(np.median(gray(np.array([col[kind_new]])))))
                if geo:
                    got['neu'] = (read_counter(gr[i], kind_new, z=(geo[0] + geo[1]) / 2, cx=geo[2], cy=geo[3]), want_new, None)
            elif t in T.FLASH:
                if i >= f0:
                    got['neu'] = (read_counter(gr[i], kind_new), want_new, None)
                else:
                    got['alt'] = (read_counter(gr[i], kind_old), want_old, None)
            for role, (b, want, bits) in got.items():
                if b is None or want is None:
                    continue
                checked3 += 1
                exp = bits_of(want, b.keys())
                ok = b == exp
                reads.append((i, role, value(b) if bits is None else f'…{value(b)}', int(want) if bits is None else f'…{value(exp)}', ok))
                if not ok:
                    mism3 += 1
                    fails['Ü3'].append(f'{name}: Bild {i} {role} zeigt {value(b) if bits is None else "…" + str(value(b))} statt {int(want) if bits is None else "…" + str(value(exp))}')
        row['ü3'] = [(r[0], r[1], r[2], r[3]) for r in reads]
        rows.append(row)

    # Ü3 außerhalb der Fenster: jedes Bild genau das erwartete Quellbild
    outside3 = [i for i in range(nout) if not in_win[i]]
    bad_out, unread = [], 0
    for i in outside3:
        kind = segs[seg_of[i]]['kind']
        b = read_counter(gr[i], kind)
        checked3 += 1
        if b is None:
            unread += 1
            bad_out.append(f'Bild {i} unlesbar')
        elif value(b) != expect[i]:
            bad_out.append(f'Bild {i} zeigt {value(b)} statt {expect[i]}')
    mism3 += len(bad_out)

    def verdict(key, title, good, limit, extra=''):
        f = fails[key]
        rep.add(key, G, title, (f'{good}' if not f else f'{len(f)} verfehlt: ' + '; '.join(f[:3]) + (' …' if len(f) > 3 else '')) + extra, limit, not f)

    nt = sum(1 for s in cuts if s['type'])
    verdict('Ü1', 'Am Schnitt', f'{nt} Übergänge, alle am Schnitt und rechtzeitig fertig', 'auf 1 Bild genau')
    verdict('Ü2', 'Gleichmäßiger Verlauf', f'{nt} Übergänge ohne Rückschritt und Sprung', f'zurück höchstens {BACK_TOL * 100:g} %, Schritt höchstens {STEP_MAX * 100:g} %')
    holds = sum(1 for s in cuts if s['old'] == 'steht')
    rep.add('Ü3', G, 'Keine Standbilder', (f'{checked3} Zähler gelesen, alle richtig' if not fails['Ü3'] and not bad_out else
            f'{mism3} von {checked3} falsch: ' + '; '.join((fails['Ü3'] + bad_out)[:4]) + (' …' if len(fails['Ü3']) + len(bad_out) > 4 else ''))
            + f' (altes Bild steht erlaubt an {holds} Schnitten, Wisch ohne Zähler)', 'jedes lesbare Bild genau', not fails['Ü3'] and not bad_out)
    verdict('Ü5', 'Keine Lücken', 'nirgends Fremdes in den Flächen', f'höchstens {FOREIGN_MAX * 100:g} % der Fläche')

    # Ü6: Blitze über die ganze Datei
    nb_y, nb_x = QH // BLOCK, QW // BLOCK
    lum = np.zeros((nout, nb_y * nb_x))
    red = np.zeros((nout, nb_y * nb_x))
    w = np.array([0.2126, 0.7152, 0.0722])
    for i in range(nout):
        lin = (out[i][:nb_y * BLOCK, :nb_x * BLOCK].astype(np.float64) / 255) ** 2.4
        blk = lin.reshape(nb_y, BLOCK, nb_x, BLOCK, 3).mean(axis=(1, 3)).reshape(-1, 3)
        lum[i] = PEAK_WHITE * (blk @ w)
        ratio = blk[:, 0] / np.maximum(blk.sum(axis=1), 1e-9)
        red[i] = np.where(ratio >= RED_RATIO, np.maximum(0, (blk[:, 0] - blk[:, 1] - blk[:, 2]) * 320), 0)
    h_l = flash_count(lum, FLASH_CD, FLASH_DARK)
    h_r = flash_count(red, RED_STEP)
    tl, at_l = worst_window(h_l)
    tr, at_r = worst_window(h_r)
    rep.add('Ü6', G, 'Lichtempfindlichkeit', f'höchstens {tl / 2:g} Blitze in einer Sekunde (ab Bild {at_l}), rot {tr / 2:g}',
            f'höchstens {FLASH_MAX} je Sekunde auf {FLASH_AREA * 100:g} % der Fläche', tl <= 2 * FLASH_MAX and tr <= 2 * FLASH_MAX)

    # Ü7: Ton am Schnitt
    if audio:
        araw, _ = M.run(['ffmpeg', '-loglevel', 'error', '-i', str(path), '-map', '0:a:0', '-af', 'aresample=async=1:first_pts=0',
                         '-ar', str(T.RATE), '-f', 'f32le', '-'], binary=True)
        ch = int(audio.get('channels', 2))
        x = np.frombuffer(araw, dtype='<f4')
        x = x[:len(x) // ch * ch].reshape(-1, ch).T.astype(np.float64)
        X = np.fft.rfft(x, axis=1)
        X[:, np.fft.rfftfreq(x.shape[1], 1 / T.RATE) < HF_HZ] = 0
        hp = np.fft.irfft(X, x.shape[1], axis=1)
        win = int(HF_WIN * T.RATE)
        nw = hp.shape[1] // win
        lev = 20 * np.log10(np.maximum(np.sqrt((hp[:, :nw * win].reshape(ch, nw, win) ** 2).mean(axis=2)).max(axis=0), 1e-10))
        near = np.zeros(nw, dtype=bool)
        cut_lev = []
        for s in cuts:
            tc = s['f0'] / T.FPS
            a0, a1 = int((tc - HF_NEAR) / HF_WIN), int(math.ceil((tc + HF_NEAR) / HF_WIN))
            near[max(0, a0 - 10):a1 + 10] = True
            if min(nw, a1) > max(0, a0):
                cut_lev.append((float(lev[max(0, a0):min(nw, a1)].max()), s['i'], tc))
        floor = float(np.median(lev[~near])) if (~near).any() else float('nan')
        top = max(cut_lev) if cut_lev else (float('inf'), 0, 0.0)
        rep.add('Ü7', G, 'Ton am Schnitt', f'über 4 kHz höchstens {top[0]:.1f} dBFS (Schnitt {top[1]} bei {top[2]:.2f} s), sonst {floor:.1f} dBFS',
                f'höchstens {HF_MAX:g} dBFS', top[0] <= HF_MAX)
    else:
        rep.add('Ü7', G, 'Ton am Schnitt', 'keine Tonspur', f'höchstens {HF_MAX:g} dBFS', False)

    rep.show(a.name or f'Übergänge: {path.name} ({path.stat().st_size / 1e6:.1f} MB)')
    if a.schnitte:
        print('\n  Je Schnitt (Bild des Schnitts, Art, wirksam, Fenster, altes Bild; Ü1; Ü2-Verlauf; Ü5 fremd):')
        for r in rows:
            print(f"    {r['schnitt']:>2} Bild {r['bild']:>3} {r['art'] or '-':<9} → {r['wirkt']:<9} {r['fenster']} {r['altes'] or ''}"
                  + (f"  Ü1 {r['ü1']}" if 'ü1' in r else '') + (f"\n         Ü2 {r['ü2']}" if 'ü2' in r else '') + (f"  Ü5 {r['ü5']}" if 'ü5' in r else '')
                  + (f"\n         Ü3 {r['ü3']}" if r.get('ü3') else ''))
    if a.json:
        pathlib.Path(a.json).write_text(json.dumps({'datei': path.name, 'ergebnisse': rep.rows, 'schnitte': rows}, ensure_ascii=False, indent=1, default=str), encoding='utf-8')
    sys.exit(1 if rep.failed() else 0)


if __name__ == '__main__':
    main()
