#!/usr/bin/env python3
"""Zwei Leute im Querformat (tools/smoke/clips.mjs, docs/ABNAHME.md, V9 bis V11): gezeichnete Köpfe, die abwechselnd sprechen (espeak-ng,
der Mund folgt der Lautstärke). Links ist der Hintergrund rot, rechts blau. Danach eine grüne Folie ohne Gesicht und einer allein vor Gelb.
Köpfe wippen und blinzeln auch, wenn sie schweigen. Aufruf: make_two.py <ausgabe.mp4>; daneben liegt die JSON mit den Zeiten."""
import json, os, subprocess, sys, tempfile, wave
import numpy as np
aus = sys.argv[1]; SR = 22050; FPS = 30; W, H = 1280, 720
TEXT = [('l', 'de', "Ich habe gestern das ganze Video allein geschnitten, und es hat nur zehn Minuten gedauert."),
        ('r', 'de+f3', "Das glaube ich dir nicht, denn bei mir dauert so etwas immer den ganzen Nachmittag."),
        ('l', 'de', "Du musst die Pausen nicht von Hand suchen, das macht die App inzwischen von selbst."),
        ('folie', 'de', "Auf dieser Folie siehst du, wie viel Zeit dabei am Ende übrig bleibt."),
        ('allein', 'de+f3', "Dann probiere ich das heute Abend mit meinem nächsten Video auch einmal aus.")]
ton, orte = [np.zeros(int(0.4 * SR))], []
for wer, st, t in TEXT:
    f = tempfile.mktemp(suffix='.wav'); subprocess.run(['espeak-ng', '-v', st, '-s', '150', '-a', '110', '-w', f, t], check=True)
    with wave.open(f) as w: x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float)
    os.unlink(f); a = sum(map(len, ton)) / SR; ton += [x, np.zeros(int(0.35 * SR))]; orte.append([wer, round(a, 2), round(a + len(x) / SR, 2)])
ton = np.concatenate(ton); N = int(len(ton) / SR * FPS); laut = np.array([np.sqrt(np.mean(ton[int(i * SR / FPS):int((i + 1) * SR / FPS)] ** 2)) for i in range(N)]); laut = np.clip(laut / np.percentile(laut, 92), 0, 1)
Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
def oval(b, x, y, rx, ry, f, weich=1.5):
    x0, x1, y0, y1 = [int(v) for v in (max(0, x - rx - 3), min(W, x + rx + 4), max(0, y - ry - 3), min(H, y + ry + 4))]
    if x0 >= x1 or y0 >= y1: return
    d = 1 - np.sqrt(((X[y0:y1, x0:x1] - x) / rx) ** 2 + ((Y[y0:y1, x0:x1] - y) / ry) ** 2); m = np.clip(d * min(rx, ry) / weich, 0, 1)[..., None]
    b[y0:y1, x0:x1] = b[y0:y1, x0:x1] * (1 - m) + np.array(f, np.float32) * m
def kopf(b, x, y, haut, haar, hemd, mund, lid):
    oval(b, x, y + 330, 190, 190, hemd, 3); oval(b, x, y + 135, 38, 60, [v * 0.82 for v in haut], 6)
    oval(b, x, y - 34, 104, 122, haar, 4); oval(b, x - 98, y + 6, 15, 26, [v * 0.9 for v in haut]); oval(b, x + 98, y + 6, 15, 26, [v * 0.9 for v in haut])
    oval(b, x, y, 95, 124, haut, 14); oval(b, x, y - 92, 84, 44, haar, 10)
    for s in (-1, 1):
        oval(b, x + s * 38, y - 38, 21, 5, [v * 0.6 for v in haar], 3); oval(b, x + s * 38, y - 10, 17, 10 if not lid else 2.5, (245, 244, 240)); 
        if not lid: oval(b, x + s * 38, y - 10, 8, 8.5, (60, 42, 30)); oval(b, x + s * 38, y - 10, 3.8, 3.8, (8, 8, 8))
    oval(b, x, y + 22, 13, 20, [v * 0.88 for v in haut], 8); oval(b, x - 6, y + 34, 4, 3, [v * 0.5 for v in haut]); oval(b, x + 6, y + 34, 4, 3, [v * 0.5 for v in haut])
    oval(b, x, y + 70, 34, 9 + 15 * mund, (168, 84, 78), 3); oval(b, x, y + 70, 26, 1.5 + 14 * mund, (58, 18, 20), 2)
zwei = np.empty((H, W, 3), np.float32); zwei[:, :640] = (176, 74, 62); zwei[:, 640:] = (58, 92, 176); zwei *= (1.08 - 0.25 * Y / H)[..., None]
folie = np.empty((H, W, 3), np.float32); folie[:] = (54, 140, 84)
for i, h in enumerate((90, 160, 240, 330)): folie[600 - h:600, 240 + i * 220:380 + i * 220] = (236, 240, 236)
allein = np.empty((H, W, 3), np.float32); allein[:] = (206, 164, 60); allein *= (1.08 - 0.25 * Y / H)[..., None]
A, B = ((224, 178, 148), (58, 38, 26), (44, 60, 66)), ((198, 148, 116), (30, 24, 24), (120, 40, 70))
w = tempfile.mktemp(suffix='.wav')
with wave.open(w, 'w') as q: q.setnchannels(1); q.setsampwidth(2); q.setframerate(SR); q.writeframes(ton.astype(np.int16).tobytes())
P = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-i', w, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-g', '60', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-movflags', '+faststart', '-shortest', aus], stdin=subprocess.PIPE)
wechsel = [(orte[3][1] - 0.15), (orte[4][1] - 0.15)]
for i in range(N):
    t = i / FPS; wer = next((o[0] for o in orte if o[1] - 0.05 <= t <= o[2] + 0.05), ''); m = float(laut[i]); wip = lambda s: (6 * np.sin(t * 1.7 + s), 4 * np.sin(t * 2.3 + s * 2))
    if t < wechsel[0]:
        b = zwei.copy(); (ax, ay), (bx, by) = wip(0), wip(2); kopf(b, 330 + ax, 300 + ay, *A, m if wer == 'l' else 0.03, (i + 20) % 97 < 4); kopf(b, 950 + bx, 316 + by, *B, m if wer == 'r' else 0.03, i % 83 < 4)
    elif t < wechsel[1]: b = folie
    else: b = allein.copy(); bx, by = wip(2); kopf(b, 420 + 90 * (t - wechsel[1]) + bx, 316 + by, *B, m, i % 83 < 4)
    P.stdin.write(np.clip(b, 0, 255).astype(np.uint8).tobytes())
P.stdin.close(); assert P.wait() == 0; os.unlink(w)
json.dump({'dauer': round(N / FPS, 2), 'orte': orte, 'schnitte': [round(v, 2) for v in wechsel]}, open(aus.replace('.mp4', '.json'), 'w')); print(f'{aus}: {N / FPS:.0f} s, {orte}')
