#!/usr/bin/env python3
"""Vergleichsaufnahme A (Stimme) mit acht Sprechpausen und einem gleichmäßigen Raumgeräusch darunter.

    python3 tools/quality/make_raum.py tools/quality/referenz tools/smoke/out

Für tools/smoke/ton-pausen.mjs (docs/ABNAHME.md, T5). Die Stimme ist die eingefrorene Vergleichsaufnahme A. An ihren acht
größten Wortlücken kommen je 1,2 s Stille dazu, damit es Sprechpausen gibt, in denen man den Raum messen kann. Darunter
liegt ein Rauschen bis 2,8 kHz (so sieht das Grundgeräusch in Ibos Handy-Aufnahmen aus), einmal 35 dB, einmal 24 dB und
einmal 60 dB unter der Stimme. Fester Anfangswert: Jeder Lauf erzeugt dieselben Dateien.
Schreibt raum35.mp4, raum24.mp4, raum60.mp4 und raum-woerter.json (Wortzeiten nach dem Einfügen der Pausen).
"""
import json
import subprocess
import sys
import wave

import numpy as np

ABSTAENDE = [35, 24, 60]
SR = 48000


def main():
    ref, aus = sys.argv[1], sys.argv[2]
    roh = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{ref}/sprache.mp4', '-vn', '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'],
                         check=True, capture_output=True).stdout
    x = np.frombuffer(roh, dtype=np.int16).astype(np.float64) / 32768
    with open(f'{ref}/sprache-woerter.json', encoding='utf-8') as f:
        woerter = json.load(f)['woerter']
    luecken = sorted(sorted(range(len(woerter) - 1), key=lambda i: woerter[i + 1]['s'] - woerter[i]['e'])[-8:])
    teile, neu, pos, plus = [], [], 0, 0.0
    for i, w in enumerate(woerter):
        neu.append({'t': w['t'], 's': round(w['s'] + plus, 3), 'e': round(w['e'] + plus, 3)})
        if i in luecken:
            mitte = int((w['e'] + woerter[i + 1]['s']) / 2 * SR)
            teile += [x[pos:mitte], np.zeros(int(1.2 * SR))]
            pos, plus = mitte, plus + 1.2
    teile.append(x[pos:])
    x = np.concatenate(teile)
    with open(f'{aus}/raum-woerter.json', 'w', encoding='utf-8') as f:
        json.dump(neu, f)
    sprache = np.concatenate([x[int((w['s'] + 0.02) * SR):int((w['e'] - 0.02) * SR)] for w in neu])
    pegel = 20 * np.log10(np.sqrt((sprache ** 2).mean()))
    spek = np.fft.rfft(np.random.default_rng(7).standard_normal(len(x)))
    freq = np.fft.rfftfreq(len(x), 1 / SR)
    spek[freq > 2800] = 0
    spek[freq < 60] = 0
    spek[1:] /= np.sqrt(freq[1:])
    rauschen = np.fft.irfft(spek, len(x))
    rauschen /= np.sqrt((rauschen ** 2).mean())
    dauer = len(x) / SR
    for d in ABSTAENDE:
        y = x + rauschen * 10 ** ((pegel - d) / 20)
        pcm = (np.clip(y, -1, 1) * 32767).astype(np.int16)
        with wave.open(f'{aus}/raum{d}.wav', 'wb') as o:
            o.setnchannels(2)
            o.setsampwidth(2)
            o.setframerate(SR)
            o.writeframes(np.stack([pcm, pcm], axis=1).tobytes())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f'color=c=0x303850:s=540x960:r=30:d={dauer:.3f}', '-i', f'{aus}/raum{d}.wav',
                        '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-g', '30', '-c:a', 'aac', '-aac_pns', '0', '-b:a', '192k',
                        '-shortest', f'{aus}/raum{d}.mp4'], check=True)
    print(f'Raum: Stimme {pegel:.1f} dBFS, {len(neu)} Wörter, {dauer:.1f} s, Raumgeräusch {", ".join(str(d) for d in ABSTAENDE)} dB darunter')


if __name__ == '__main__':
    main()
