#!/usr/bin/env python3
"""Erzeugt das Übergangsmuster (siehe transitions.py) als MP4 und den Plan für den Messlauf der App.

    python3 tools/quality/make_transitions.py              schreibt web/app/uebergang.mp4 und web/app/uebergang.json

H.264, BT.709, 30 Bilder/s, AAC 48 kHz Stereo, wie das Prüfmuster. Braucht ffmpeg und numpy.
"""
import json
import pathlib
import subprocess
import sys
import tempfile
import wave

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import transitions as T  # noqa: E402

ROOT = HERE.parent.parent


def draw(n, kind):
    f = np.empty((T.H, T.W, 3), dtype=np.uint8)
    f[:] = T.COLORS[kind]
    for i in range(T.BITS):
        bit = (n >> i) & 1
        x0, y0, x1, y1 = T.bit_rect(kind, i)
        f[y0:y1, x0:x1] = 255 if bit else 0
        x0, y0, x1, y1 = T.bit_rect(kind, i, inverted=True)
        f[y0:y1, x0:x1] = 0 if bit else 255
    return f


def sound():
    """Dauerton je Szene, an den Grenzen der Szenen 5 ms weich (die Grenzen liegen in Stücken, die der Messlauf entfernt)."""
    total = round(T.source_frames() / T.FPS * T.RATE)
    out = np.zeros(total)
    fade = int(0.005 * T.RATE)
    ramp = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, fade))
    for sc in T.layout():
        a, b = round(sc['start'] / T.FPS * T.RATE), round(sc['end'] / T.FPS * T.RATE)
        x = np.sin(2 * np.pi * T.TONES[sc['kind']] * np.arange(b - a) / T.RATE) * T.TONE_LEVEL
        x[:fade] *= ramp
        x[-fade:] *= ramp[::-1]
        out[a:b] = x
    return (np.clip(out, -1, 1) * 32767).astype('<i2')


def main():
    video = ROOT / 'web' / 'app' / 'uebergang.mp4'
    plan = ROOT / 'web' / 'app' / 'uebergang.json'
    pcm = sound()
    with tempfile.TemporaryDirectory() as tmp:
        wav = pathlib.Path(tmp) / 'ton.wav'
        with wave.open(str(wav), 'wb') as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(T.RATE)
            w.writeframes(np.repeat(pcm, 2).tobytes())
        cmd = [
            'ffmpeg', '-loglevel', 'error', '-y',
            '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{T.W}x{T.H}', '-r', str(T.FPS), '-i', '-',
            '-i', str(wav),
            '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p',
            '-c:v', 'libx264', '-preset', 'medium', '-crf', '8', '-profile:v', 'high', '-g', '30', '-bf', '0',
            '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv',
            '-c:a', 'aac', '-b:a', '192k', '-ar', str(T.RATE), '-ac', '2',
            '-movflags', '+faststart', '-shortest', str(video),
        ]
        ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        for sc in T.layout():
            for n in range(sc['start'], sc['end']):
                ff.stdin.write(draw(n, sc['kind']).tobytes())
        ff.stdin.close()
        if ff.wait() != 0:
            sys.exit('ffmpeg ist gescheitert')
    a = T.app_plan()
    takes = ',\n'.join('  [' + ', '.join(json.dumps(r) for r in t) + ']' for t in a['aufnahmen'])
    rest = {k: v for k, v in a.items() if k != 'aufnahmen'}
    plan.write_text('{\n' + ''.join(f' {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)},\n' for k, v in rest.items())
                    + f' "aufnahmen": [\n{takes}\n ]\n}}\n', encoding='utf-8')
    json.loads(plan.read_text(encoding='utf-8'))
    segs, n = T.timeline()
    print(f'Übergangsmuster: {video.relative_to(ROOT)} ({video.stat().st_size // 1024} KB, {T.source_frames()} Bilder), '
          f'Plan: {plan.relative_to(ROOT)} ({len(segs)} Abschnitte, {n} Bilder im Messlauf)')


if __name__ == '__main__':
    main()
