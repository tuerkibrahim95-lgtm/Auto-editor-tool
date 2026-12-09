#!/usr/bin/env python3
"""Misst die Untertitel gegen die Vergleichsaufnahme. Grenzen und Herkunft: docs/ABNAHME.md, Abschnitt Untertitel.

    python3 tools/quality/measure_captions.py sprache-woerter.json sprache-erkannt.json sprache.srt
    python3 tools/quality/measure_captions.py sprache-woerter.json - aufnahme.srt     nur aus der Datei, ohne Wortzeiten

  sprache-woerter.json  von make_speech.py: Text und Beginn jedes Worts (die Wahrheit)
  sprache-erkannt.json  vom Smoke-Test: Wörter der Seite mit Zeiten und ihre Untertitel-Karten.
                        Mit „-“ zählt nur die .srt-Datei: für eine echte Aufnahme vom Handy, bei der niemand weiß, wann
                        genau jedes Wort beginnt. Dann gibt es Trefferquote, Standzeit und Lesetempo, aber keinen Einsatz.
  sprache.srt           die Datei, die die Seite als Untertitel sichert

  --bekannt U3,U4  diese Kriterien sind als Lücke bekannt: Sie werden gezeigt, machen den Lauf aber nicht rot
  --json DATEI     Ergebnisse und jede einzelne Abweichung zusätzlich als JSON
  --name TEXT      Überschrift der Ausgabe

Gemessen wird ohne Code vom Schnittplatz. Die Wortfolgen werden über die Editierdistanz einander zugeordnet; Zeiten zählen
nur an Wörtern, die in beiden Folgen gleich sind. Rückgabe 1, wenn ein Pflichtkriterium verfehlt ist, das nicht als
Lücke bekannt ist.
"""
import argparse
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from measure import Report  # noqa: E402

FRAME = 1 / 30
START_OK = 2 * FRAME              # Einsatz höchstens 2 Bilder neben dem Ton
START_SHARE = 0.90                # … bei mindestens 90 % der Wörter oder Zeilen
START_MAX = 0.200                 # … und nirgends mehr als 200 ms
SHOW_MIN, SHOW_MAX = 5 / 6, 7.0   # Standzeit einer Zeile
CPS_MAX = 17.0                    # Zeichen je Sekunde
SRT_TOL = 0.0015                  # Zeitstempel der Datei gegen die Untertitel im Bild

GROUP = 'Untertitel'


def norm(word):
    return re.sub(r'[^\w]', '', word.lower())


def align(ref, hyp):
    """Editierdistanz Wort für Wort. Gibt Paare (i, j, art) zurück: '=' gleich, 'S' ersetzt, 'D' fehlt, 'I' zu viel."""
    n, m = len(ref), len(hyp)
    d = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        d[i][0] = i
    for j in range(m + 1):
        d[0][j] = j
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            d[i][j] = min(d[i - 1][j - 1] + (ref[i - 1] != hyp[j - 1]), d[i - 1][j] + 1, d[i][j - 1] + 1)
    out, i, j = [], n, m
    while i or j:
        if i and j and d[i][j] == d[i - 1][j - 1] + (ref[i - 1] != hyp[j - 1]):
            out.append((i - 1, j - 1, '=' if ref[i - 1] == hyp[j - 1] else 'S'))
            i, j = i - 1, j - 1
        elif i and d[i][j] == d[i - 1][j] + 1:
            out.append((i - 1, None, 'D'))
            i -= 1
        else:
            out.append((None, j - 1, 'I'))
            j -= 1
    return out[::-1]


def parse_srt(text):
    cues = []
    for block in re.split(r'\n\s*\n', text.strip()):
        lines = [x for x in block.strip().splitlines() if x.strip()]
        if len(lines) < 2:
            continue
        m = re.match(r'(\d+):(\d\d):(\d\d)[,.](\d{3})\s*-->\s*(\d+):(\d\d):(\d\d)[,.](\d{3})', lines[1])
        if not m:
            sys.exit(f'Zeile der Untertitel-Datei nicht lesbar: {lines[1]!r}')
        g = [int(x) for x in m.groups()]
        cues.append({'a': g[0] * 3600 + g[1] * 60 + g[2] + g[3] / 1000, 'b': g[4] * 3600 + g[5] * 60 + g[6] + g[7] / 1000,
                     'text': ' '.join(lines[2:])})
    return cues


def spread(errs):
    """Kennzahlen zu Abweichungen (Sekunden, mit Vorzeichen)."""
    a = sorted(abs(e) for e in errs)
    s = sorted(errs)
    p90 = a[min(len(a) - 1, int(0.9 * len(a)))] if a else 0.0
    return {'n': len(errs), 'anteil_ok': sum(x <= START_OK + 1e-9 for x in a) / len(a) if a else 0.0,
            'median': s[len(s) // 2] if s else 0.0, 'p90': p90, 'max': a[-1] if a else 0.0}


def ms(x):
    return f'{1000 * x:+.0f} ms'


def start_row(rep, key, name, errs, what):
    if not errs:
        rep.add(key, GROUP, name, f'keine {what} zuzuordnen', '', False)
        return
    k = spread(errs)
    ok = k['anteil_ok'] >= START_SHARE and k['max'] <= START_MAX
    rep.add(key, GROUP, name,
            f"{100 * k['anteil_ok']:.0f} % von {k['n']} {what} höchstens 67 ms daneben, 90 % höchstens {1000 * k['p90']:.0f} ms, "
            f"größte {1000 * k['max']:.0f} ms, Mitte {ms(k['median'])}",
            f'{100 * START_SHARE:.0f} % höchstens 67 ms (2 Bilder), keine über {1000 * START_MAX:.0f} ms', ok,
            'Mitte: + heißt zu spät, − zu früh')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('referenz')
    ap.add_argument('erkannt')
    ap.add_argument('srt')
    ap.add_argument('--bekannt', default='')
    ap.add_argument('--json')
    ap.add_argument('--name')
    a = ap.parse_args()
    ref = json.loads(pathlib.Path(a.referenz).read_text(encoding='utf-8'))
    cues = parse_srt(pathlib.Path(a.srt).read_text(encoding='utf-8-sig'))
    if a.erkannt == '-':
        # Nur die Datei: Wörter ohne eigene Zeiten, Karten sind die Zeilen
        rec = {'words': [], 'cards': []}
        for q in cues:
            idx = []
            for w in q['text'].split():
                idx.append(len(rec['words']))
                rec['words'].append({'t': w, 's': q['a'], 'e': q['b']})
            rec['cards'].append({'t0': q['a'], 'end': q['b'], 'text': q['text'], 'idx': idx})
    else:
        rec = json.loads(pathlib.Path(a.erkannt).read_text(encoding='utf-8'))
    rep = Report(known=[x.strip() for x in a.bekannt.split(',') if x.strip()])

    R, H = ref['woerter'], rec['words']
    pairs = align([norm(w['t']) for w in R], [norm(w['t']) for w in H])
    sub, dele, ins = (sum(1 for p in pairs if p[2] == k) for k in 'SDI')
    match = {j: i for i, j, k in pairs if k == '='}
    timed = bool(R) and 's' in R[0] and a.erkannt != '-'

    # U5: Trefferquote. An synthetischer Sprache nur eine Angabe: Die Grenze gilt für eine echte Aufnahme
    wer = (sub + dele + ins) / max(1, len(R))
    wrong = [f'„{R[i]["t"]}“→„{H[j]["t"]}“' if k == 'S' else f'„{R[i]["t"]}“ fehlt' if k == 'D' else f'„{H[j]["t"]}“ zu viel'
             for i, j, k in pairs if k != '=']
    rep.add('U5', GROUP, 'Trefferquote', f'{100 * wer:.1f} % Wortfehler bei {len(R)} Wörtern ({sub} falsch, {dele} fehlen, {ins} zu viel)',
            '', None, ('Fehler: ' + ', '.join(wrong[:8]) + (' …' if len(wrong) > 8 else '')) if wrong else 'alle Wörter richtig')

    details = {'woerter': [], 'zeilen': []}
    if timed:
        # U1: Einsatz der Wörter (Hervorhebung Wort für Wort)
        errs = []
        for j, i in sorted(match.items()):
            e = H[j]['s'] - R[i]['s']
            errs.append(e)
            details['woerter'].append({'wort': R[i]['t'], 'soll': R[i]['s'], 'ist': H[j]['s'], 'abweichung': round(e, 4),
                                       'nach_pause': R[i].get('nach_pause', False)})
        start_row(rep, 'U1', 'Einsatz der Wörter', errs, 'Wörtern')

    # Karten der Seite und Zeilen der Datei gehören zusammen
    cards = rec['cards']
    same = len(cards) == len(cues)
    if a.erkannt == '-':
        pass                                    # nur die Datei: nichts, womit sie sich vergleichen ließe
    elif same:
        bad = [(n, c, q) for n, (c, q) in enumerate(zip(cards, cues))
               if abs(c['t0'] - q['a']) > SRT_TOL or abs(c['end'] - q['b']) > SRT_TOL or c['text'] != q['text']]
        rep.add('U6', GROUP, 'Untertitel-Datei gleich dem Bild', f'{len(cues) - len(bad)} von {len(cues)} Zeilen gleich',
                'Zeiten auf 1 ms und Text gleich', not bad,
                '; '.join(f'Zeile {n + 1}: Datei {q["a"]:.3f}–{q["b"]:.3f} „{q["text"]}“, im Bild {c["t0"]:.3f}–{c["end"]:.3f} „{c["text"]}“'
                          for n, c, q in bad[:3]))
    else:
        rep.add('U6', GROUP, 'Untertitel-Datei gleich dem Bild', f'{len(cues)} Zeilen in der Datei, {len(cards)} im Bild',
                'Zeiten auf 1 ms und Text gleich', False)

    if timed and same:
        # U2: Einsatz der Zeilen (Netflix: auf 1 bis 2 Bilder am Beginn des Tons)
        errs = []
        for c, q in zip(cards, cues):
            j = c['idx'][0] if c['idx'] else None
            if j is None or j not in match:
                continue
            e = q['a'] - R[match[j]]['s']
            errs.append(e)
            details['zeilen'].append({'text': q['text'], 'soll': R[match[j]]['s'], 'ist': q['a'], 'abweichung': round(e, 4)})
        start_row(rep, 'U2', 'Einsatz der Zeilen', errs, 'Zeilen')

    if cues:
        durs = [q['b'] - q['a'] for q in cues]
        short = [d for d in durs if d < SHOW_MIN - 1e-6]
        rep.add('U3', GROUP, 'Standzeit einer Zeile',
                f'{min(durs):.2f} bis {max(durs):.2f} s, {len(short)} von {len(durs)} kürzer als 5/6 s',
                'mindestens 5/6 s, höchstens 7 s', not short and max(durs) <= SHOW_MAX)
        cps = [len(q['text']) / d for q, d in zip(cues, durs) if d > 0]
        fast = [x for x in cps if x > CPS_MAX]
        speech = ''
        if timed and len(R) > 1:
            speech = f'Sprechtempo der Aufnahme {len(" ".join(w["t"] for w in R)) / (R[-1]["s"] - R[0]["s"]):.1f} Zeichen/s'
        rep.add('U4', GROUP, 'Lesetempo', f'höchstens {max(cps):.1f} Zeichen/s, {len(fast)} von {len(cps)} Zeilen über {CPS_MAX:g}',
                f'höchstens {CPS_MAX:g} Zeichen je Sekunde', not fast, speech)

    style = rec.get('captions') or {}
    title = a.name or f'Untertitel: {pathlib.Path(a.srt).name}'
    if style:
        title += f" (Stil {style.get('style')}, {style.get('per')} Wörter je Zeile)"
    rep.show(title)
    if details['woerter']:
        worst = sorted(details['woerter'], key=lambda x: -abs(x['abweichung']))[:6]
        print('\n  Größte Abweichungen beim Einsatz der Wörter: '
              + ', '.join(f'„{x["wort"]}“ {ms(x["abweichung"])}' + (' (nach Pause)' if x['nach_pause'] else '') for x in worst))
    if a.json:
        pathlib.Path(a.json).write_text(json.dumps({'ergebnisse': rep.rows, 'einzeln': details}, ensure_ascii=False, indent=1),
                                        encoding='utf-8')
    sys.exit(1 if rep.failed() else 0)


if __name__ == '__main__':
    main()
