#!/usr/bin/env python3
"""Erzeugt das Prüfmuster (siehe pattern.py) als MP4: H.264, BT.709, 30 Bilder/s, AAC 48 kHz Stereo.

    python3 tools/quality/make_pattern.py tools/smoke/out/muster.mp4

Braucht ffmpeg und numpy.
"""
import pathlib
import subprocess
import sys
import tempfile
import wave

import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import pattern as P  # noqa: E402


def frame(n: int, base: np.ndarray) -> bytes:
    f = base.copy()
    for i in range(P.BITS):
        bit = (n >> (P.BITS - 1 - i)) & 1
        x0, y0, x1, y1 = P.bit_rect(i)
        f[y0:y1, x0:x1] = 255 if bit else 0
        x0, y0, x1, y1 = P.bit_rect(i, inverted=True)
        f[y0:y1, x0:x1] = 0 if bit else 255
    x0, y0, x1, y1 = P.FLASH
    f[y0:y1, x0:x1] = 255 if n in FLASHES else 0
    return f.tobytes()


FLASHES = set(P.flash_frames())


def main(out: pathlib.Path) -> None:
    out.parent.mkdir(parents=True, exist_ok=True)
    base = np.full((P.H, P.W, 3), P.GRAY, dtype=np.uint8)
    for i, c in enumerate(P.COLORS):
        x0, y0, x1, y1 = P.patch_rect(i)
        base[y0:y1, x0:x1] = c

    # Ton: Stille, zu jedem Blitz ein Piepton, der genau mit dem Bild beginnt
    n = P.SECONDS * P.RATE
    audio = np.zeros(n, dtype=np.float64)
    burst = int(P.BEEP_SEC * P.RATE)
    t = np.arange(burst) / P.RATE
    tone = np.sin(2 * np.pi * P.BEEP_HZ * t) * P.BEEP_LEVEL
    fade = int(0.002 * P.RATE)
    tone[-fade:] *= np.linspace(1, 0, fade)   # hinten weich, vorn hart: der Einsatz soll messbar sein
    for fr in P.flash_frames():
        s = round(fr / P.FPS * P.RATE)
        audio[s:s + burst] = tone
    pcm = (np.clip(audio, -1, 1) * 32767).astype('<i2')

    with tempfile.TemporaryDirectory() as tmp:
        wav = pathlib.Path(tmp) / 'ton.wav'
        with wave.open(str(wav), 'wb') as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(P.RATE)
            w.writeframes(np.repeat(pcm, 2).tobytes())
        cmd = [
            'ffmpeg', '-loglevel', 'error', '-y',
            '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{P.W}x{P.H}', '-r', str(P.FPS), '-i', '-',
            '-i', str(wav),
            '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p',
            '-c:v', 'libx264', '-preset', 'medium', '-crf', '8', '-profile:v', 'high', '-g', '30', '-bf', '0',
            '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv',
            '-c:a', 'aac', '-b:a', '192k', '-ar', str(P.RATE), '-ac', '2',
            '-movflags', '+faststart', '-shortest', str(out),
        ]
        ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        for i in range(P.FRAMES):
            ff.stdin.write(frame(i, base))
        ff.stdin.close()
        if ff.wait() != 0:
            sys.exit('ffmpeg ist gescheitert')
    print(f'Prüfmuster: {out} ({out.stat().st_size // 1024} KB, {P.SECONDS} s)')


if __name__ == '__main__':
    main(pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'muster.mp4'))
