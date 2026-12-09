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
  --wer-max N      Trefferquote als Kriterium: höchstens N % Wortfehler (sonst nur Angabe). Für echte Sprache 13
                   (whisper-small, Common Voice 9 Deutsch, laut Whisper-Paper), als Rückschrittsschutz an Aufnahme A 8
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
SHOW_MIN, SHOW_MAX = 5 / 6, 7.0   # Standzeit eines Untertitels (Netflix)
CPS_MAX = 17.0                    # Zeichen je Sekunde, Leer- und Satzzeichen mitgezählt (Netflix, Deutsch)
HOLD = 12 * FRAME                 # Nachlauf nach dem Ton, höchstens 12 Bilder (Netflix)
LINE_MAX, LINES_MAX = 42, 2       # Zeichen je Zeile, Zeilen je Untertitel (Netflix)
GAP_MIN = 2 * FRAME               # Abstand zwischen Untertiteln (Netflix)
PHRASE_GAP = 0.55                 # so lange Pause trennt Phrasen (Karten im Bild)
SRT_TOL = 0.0015                  # Zeitstempel der Datei gegen die Untertitel im Bild
CUT_OK, CUT_SHARE, CUT_MAX = 0.030, 0.90, 0.080   # Schnittkante: 30 ms bei 90 % der Wörter, keine über 80 ms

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
                     'text': ' '.join(lines[2:]), 'lines': lines[2:]})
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
    ap.add_argument('--wer-max', type=float)
    ap.add_argument('--json')
    ap.add_argument('--name')
    a = ap.parse_args()
    ref = json.loads(pathlib.Path(a.referenz).read_text(encoding='utf-8'))
    cues = parse_srt(pathlib.Path(a.srt).read_text(encoding='utf-8-sig'))
    if a.erkannt == '-':
        # Nur die Datei: Wörter ohne eigene Zeiten
        rec = {'words': [{'t': w, 's': q['a'], 'e': q['b']} for q in cues for w in q['text'].split()]}
    else:
        rec = json.loads(pathlib.Path(a.erkannt).read_text(encoding='utf-8'))
    rep = Report(known=[x.strip() for x in a.bekannt.split(',') if x.strip()])

    R, H = ref['woerter'], rec['words']
    pairs = align([norm(w['t']) for w in R], [norm(w['t']) for w in H])
    sub, dele, ins = (sum(1 for p in pairs if p[2] == k) for k in 'SDI')
    match = {j: i for i, j, k in pairs if k == '='}
    timed = bool(R) and 's' in R[0] and a.erkannt != '-'

    # U5: Trefferquote. Ohne --wer-max nur eine Angabe (synthetische Sprache sagt wenig über echte Aufnahmen)
    wer = (sub + dele + ins) / max(1, len(R))
    wrong = [f'„{R[i]["t"]}“→„{H[j]["t"]}“' if k == 'S' else f'„{R[i]["t"]}“ fehlt' if k == 'D' else f'„{H[j]["t"]}“ zu viel'
             for i, j, k in pairs if k != '=']
    rep.add('U5', GROUP, 'Trefferquote', f'{100 * wer:.1f} % Wortfehler bei {len(R)} Wörtern ({sub} falsch, {dele} fehlen, {ins} zu viel)',
            f'höchstens {a.wer_max:g} % Wortfehler' if a.wer_max is not None else '',
            None if a.wer_max is None else 100 * wer <= a.wer_max + 1e-9,
            ('Fehler: ' + ', '.join(wrong[:8]) + (' …' if len(wrong) > 8 else '')) if wrong else 'alle Wörter richtig')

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

    # Die Untertitel-Datei (klassische Untertitel) und die Untertitel im Bild (Karten) sind zwei Dinge
    cards = rec.get('cards') or []
    calc = rec.get('cues') or []                 # was die Seite für die Datei berechnet hat (Zeiten, Text, Wörter)
    if a.erkannt != '-':
        bad = []
        if len(calc) != len(cues):
            bad.append(f'{len(cues)} Untertitel in der Datei, {len(calc)} berechnet')
        else:
            for n, (c, q) in enumerate(zip(calc, cues)):
                if abs(c['t0'] - q['a']) > SRT_TOL or abs(c['end'] - q['b']) > SRT_TOL or c['text'] != q['text']:
                    bad.append(f'Nr. {n + 1}: Datei {q["a"]:.3f}–{q["b"]:.3f} „{q["text"]}“, berechnet {c["t0"]:.3f}–{c["end"]:.3f}')
        if ' '.join(q['text'] for q in cues).split() != [w['t'] for w in H]:
            bad.append('Wörter der Datei weichen von den Wörtern im Bild ab')
        for n, q in enumerate(cues):
            if len(q['lines']) > LINES_MAX or any(len(x) > LINE_MAX for x in q['lines']):
                bad.append(f'Nr. {n + 1}: {len(q["lines"])} Zeilen, längste {max(len(x) for x in q["lines"])} Zeichen')
            if n and q['a'] - cues[n - 1]['b'] < GAP_MIN - 0.0015:
                bad.append(f'Nr. {n + 1}: {1000 * (q["a"] - cues[n - 1]["b"]):.0f} ms Abstand zum vorigen')
        rep.add('U6', GROUP, 'Untertitel-Datei richtig geschrieben', f'{len(cues)} Untertitel' + (f', {len(bad)} Fehler' if bad else ', ohne Fehler'),
                'Zeiten auf 1 ms wie berechnet, dieselben Wörter wie im Bild, höchstens 2 Zeilen zu 42 Zeichen, 2 Bilder Abstand', not bad,
                '; '.join(bad[:3]))

    same = len(calc) == len(cues) and a.erkannt != '-'
    if timed and same:
        # U2: Einsatz der Untertitel in der Datei (Netflix: auf 1 bis 2 Bilder am Beginn des Tons)
        errs = []
        for c, q in zip(calc, cues):
            j = c['idx'][0] if c['idx'] else None
            if j is None or j not in match:
                continue
            e = q['a'] - R[match[j]]['s']
            errs.append(e)
            details['zeilen'].append({'text': q['text'], 'soll': R[match[j]]['s'], 'ist': q['a'], 'abweichung': round(e, 4)})
        start_row(rep, 'U2', 'Einsatz der Untertitel (Datei)', errs, 'Untertiteln')

    if cues:
        durs = [q['b'] - q['a'] for q in cues]
        short = [d for d in durs if d < SHOW_MIN - 1e-6]
        rep.add('U3', GROUP, 'Standzeit eines Untertitels (Datei)',
                f'{min(durs):.2f} bis {max(durs):.2f} s, {len(short)} von {len(durs)} kürzer als 5/6 s',
                'mindestens 5/6 s, höchstens 7 s', not short and max(durs) <= SHOW_MAX + 1e-6)
        # U4: höchstens 17 Zeichen/s. Wörtliche Untertitel können nicht langsamer sein als die Rede: Ist sie selbst schneller,
        # muss der Untertitel die längste erlaubte Standzeit ausschöpfen; dann zählt er als so schnell wie gesprochen
        fast, speech_bound = [], 0
        for n, (q, d) in enumerate(zip(cues, durs)):
            cps = len(q['text']) / d if d > 0 else 99
            if cps <= CPS_MAX + 1e-9:
                continue
            if same and calc[n]['idx']:
                # die längste erlaubte Standzeit: bis 12 Bilder nach dem Ton, höchstens bis 2 Bilder vor dem nächsten Untertitel
                t1 = max(H[j]['e'] for j in calc[n]['idx'])
                nxt = cues[n + 1]['a'] - GAP_MIN if n + 1 < len(cues) else float('inf')
                longest = min(t1 + HOLD, nxt)
                if len(q['text']) / max(1e-3, longest - q['a']) > CPS_MAX and q['b'] >= longest - 0.002:
                    speech_bound += 1
                    continue
            fast.append(cps)
        cps_all = [len(q['text']) / d for q, d in zip(cues, durs) if d > 0]
        speech = ''
        if timed and len(R) > 1:
            speech = f'Sprechtempo der Aufnahme {len(" ".join(w["t"] for w in R)) / (R[-1]["s"] - R[0]["s"]):.1f} Zeichen/s'
        rep.add('U4', GROUP, 'Lesetempo (Datei)', f'höchstens {max(cps_all):.1f} Zeichen/s; über 17: {speech_bound} so schnell wie gesprochen, {len(fast)} zu schnell',
                'höchstens 17 Zeichen je Sekunde; spricht der Sprecher schneller, volle 12 Bilder Nachlauf', not fast, speech)

    if cards and a.erkannt != '-':
        # U7: Karten im Bild ohne verwaiste Wörter. Ein Wort steht nur allein, wenn es allein eine Phrase ist
        per = (rec.get('captions') or {}).get('per') or 3
        orphans = []
        if per > 1:
            for c in cards:
                if len(c['idx']) != 1:
                    continue
                j = c['idx'][0]
                inner_before = j > 0 and not re.search(r'[.!?…]["“”]?$', H[j - 1]['t']) and H[j]['s'] - H[j - 1]['e'] < PHRASE_GAP
                inner_after = j + 1 < len(H) and not re.search(r'[.!?…]["“”]?$', H[j]['t']) and H[j + 1]['s'] - H[j]['e'] < PHRASE_GAP
                if inner_before or inner_after:
                    orphans.append(H[j]['t'])
        rep.add('U7', GROUP, 'Karten im Bild ohne verwaiste Wörter', f'{len(cards)} Karten, {len(orphans)} mit einem einzelnen Wort mitten im Satz',
                'ein Wort steht nur allein, wenn es allein eine Phrase ist', not orphans, ', '.join(f'„{x}“' for x in orphans[:6]))

    # W1: Schnitt an der Wortgrenze. Jedes Wort einzeln herausgeschnitten (wie beim Löschen im Text): Die linke Kante muss
    # zwischen dem Ende des Vorgängers und dem Beginn des Worts liegen, die rechte zwischen dem Ende des Worts und dem Beginn
    # des Nachfolgers. Gemessen wird, wie weit eine Kante aus diesem Bereich ragt.
    cuts = rec.get('cuts') or []
    if timed and cuts and 'e' in R[0]:
        errs = []
        for j, i in sorted(match.items()):
            if i == 0 or i + 1 >= len(R) or j >= len(cuts):
                continue
            c, w, pv, nx = cuts[j], R[i], R[i - 1], R[i + 1]
            left = max(0.0, c['from'] - w['s'], pv['e'] - c['from'])
            right = max(0.0, w['e'] - c['to'], c['to'] - nx['s'])
            errs.append(max(left, right))
            details.setdefault('schnitte', []).append({'wort': w['t'], 'von': c['from'], 'bis': c['to'], 'soll_von': [pv['e'], w['s']],
                                                       'soll_bis': [w['e'], nx['s']], 'abweichung': round(max(left, right), 4)})
        if errs:
            a_ = sorted(errs)
            share = sum(x <= CUT_OK + 1e-9 for x in a_) / len(a_)
            p90 = a_[min(len(a_) - 1, int(0.9 * len(a_)))]
            rep.add('W1', 'Schnitt (Vergleichsaufnahme)', 'Schnitt an der Wortgrenze',
                    f'{100 * share:.0f} % von {len(a_)} Schnitten höchstens 30 ms daneben, 90 % höchstens {1000 * p90:.0f} ms, größte {1000 * a_[-1]:.0f} ms',
                    f'{100 * CUT_SHARE:.0f} % höchstens 30 ms, keiner über {1000 * CUT_MAX:.0f} ms', share >= CUT_SHARE and a_[-1] <= CUT_MAX,
                    'jedes Wort einzeln herausgeschnitten wie beim Löschen im Text')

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
