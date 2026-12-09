#!/usr/bin/env python3
"""Gegenprobe für measure_transitions.py: Verdirbt einen guten Messlauf der Übergänge auf je eine bekannte Weise und prüft,
dass genau das passende Kriterium anschlägt. Ohne Änderung neu kodiert muss alles bestehen.

    python3 tools/quality/gegenprobe_transitions.py tools/smoke/out/uebergang-export.mp4

Jede Fassung wird mit ffmpeg neu kodiert (H.264, BT.709, AAC), dann gemessen. Braucht ffmpeg und numpy, etwa eine Minute.
Rückgabe 1, wenn eine Fassung anders ausfällt als erwartet.
"""
import json
import pathlib
import subprocess
import sys
import tempfile

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import transitions as T  # noqa: E402

SEGS, NOUT = T.timeline()
CUT = {s['i']: s for s in SEGS}


def by_type(t):
    return next(s for s in SEGS if s['type'] == t)


# Fassungen: Name, was verdorben wird, welche Kriterien verfehlt sein müssen, welche zusätzlich verfehlt sein dürfen
PUSH, BLITZ, BLENDE, UEBER = by_type('schieben'), by_type('blitz'), by_type('blende'), by_type('ueber')
CASES = [
    ('unverändert', 'nur neu kodiert', set(), set()),
    ('Bild doppelt', 'Bild 20 zeigt noch einmal Bild 19', {'Ü3'}, {'Ü4'}),
    ('Rückschritt', f'Bilder {UEBER["f0"] + 4} und {UEBER["f0"] + 5} im Überblenden vertauscht', {'Ü2'}, {'Ü3'}),
    ('zu spät', f'Blitz beginnt ein Bild nach dem Schnitt (Bild {BLITZ["f0"]} ohne Blitz)', {'Ü1'}, {'Ü2', 'Ü3', 'Ü6'}),
    ('Rest', f'nach der Schwarzblende noch 2 Bilder 8 % dunkler (ab Bild {BLENDE["w1"] + 1})', {'Ü4'}, {'Ü1'}),
    ('Lücke', f'im Schieben 60 Pixel dunkler Grund am linken Rand (Bilder {PUSH["f0"] + 5} bis {PUSH["f0"] + 6})', {'Ü5'}, {'Ü2', 'Ü3'}),
    ('Blitze', 'vier weiße Bilder in einer Sekunde (Bilder 4, 10, 16, 22)', {'Ü6'}, {'Ü3', 'Ü4'}),
    ('Knacken', 'ein Abtastwert 0,3 am zweiten Schnitt', {'Ü7'}, set()),
]


def run(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, **kw)
    if r.returncode != 0:
        sys.exit(f'Befehl gescheitert: {" ".join(map(str, cmd[:5]))} …\n{r.stderr.decode(errors="replace")[-500:]}')
    return r.stdout


def spoil(name, f, i, frames):
    """Bild i (RGB, volle Größe) nach Fassung name verändern. frames: die zwei Bilder davor. None: das saubere Quellbild."""
    if name == 'Bild doppelt' and i == 20:
        return frames[-1].copy()
    if name == 'zu spät' and i == BLITZ['f0']:
        return None                                  # wird durch das saubere Quellbild ersetzt (main)
    if name == 'Rest' and BLENDE['w1'] + 1 <= i <= BLENDE['w1'] + 2:
        return (f.astype(np.float32) * 0.92).astype(np.uint8)
    if name == 'Lücke' and PUSH['f0'] + 5 <= i <= PUSH['f0'] + 6:
        g = f.copy()
        g[:, :60] = T.BACKGROUND
        return g
    if name == 'Blitze' and i in (4, 10, 16, 22):
        return np.full_like(f, 255)
    return f


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    good = pathlib.Path(sys.argv[1])
    src = HERE.parent.parent / 'web' / 'app' / 'uebergang.mp4'
    bad = []
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp)
        wav = tmp / 'ton.wav'
        run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(good), '-map', '0:a:0', '-af', 'aresample=async=1:first_pts=0', '-ar', '48000', '-ac', '2', '-c:a', 'pcm_f32le', str(wav)])
        # sauberes Quellbild für „zu spät“: das Bild, das ohne Blitz zu sehen wäre
        clean_src = run(['ffmpeg', '-loglevel', 'error', '-i', str(src), '-vf', f'select=eq(n\\,{BLITZ["src"]}),scale=in_range=tv:out_range=pc:in_color_matrix=bt709,format=rgb24',
                         '-frames:v', '1', '-f', 'rawvideo', '-'])
        for name, what, must, may in CASES:
            out = tmp / f'{name}.mp4'
            a_in = wav
            if name == 'Knacken':
                raw = run(['ffmpeg', '-loglevel', 'error', '-i', str(wav), '-f', 'f32le', '-'])
                x = np.frombuffer(raw, dtype='<f4').reshape(-1, 2).copy()
                k = int(round(CUT[2]['f0'] / T.FPS * 48000)) + 40
                x[k] += 0.3
                a_in = tmp / 'knack.raw'
                a_in.write_bytes(x.astype('<f4').tobytes())
            dec = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-i', str(good), '-map', '0:v:0', '-fps_mode', 'passthrough',
                                    '-vf', 'scale=in_range=tv:out_range=pc:in_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=rgb24',
                                    '-f', 'rawvideo', '-'], stdout=subprocess.PIPE)
            audio_args = ['-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', str(a_in)] if name == 'Knacken' else ['-i', str(a_in)]
            enc = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{T.W}x{T.H}', '-r', str(T.FPS), '-i', '-',
                                    *audio_args, '-map', '0:v', '-map', '1:a',
                                    '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p',
                                    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-g', '60', '-bf', '0',
                                    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv',
                                    '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', str(out)], stdin=subprocess.PIPE)
            size = T.W * T.H * 3
            hist, i, held = [], 0, None
            while True:
                buf = dec.stdout.read(size)
                if len(buf) < size:
                    break
                f = np.frombuffer(buf, dtype=np.uint8).reshape(T.H, T.W, 3)
                g = spoil(name, f, i, hist)
                if g is None:
                    g = np.frombuffer(clean_src, dtype=np.uint8).reshape(T.H, T.W, 3)
                if name == 'Rückschritt' and i == UEBER['f0'] + 4:
                    held = g.copy()                          # Bild 4 erst nach Bild 5 schreiben: vertauscht
                    hist = (hist + [f])[-2:]
                    i += 1
                    continue
                enc.stdin.write(np.ascontiguousarray(g).tobytes())
                if held is not None:
                    enc.stdin.write(held.tobytes())
                    held = None
                hist = (hist + [f])[-2:]
                i += 1
            enc.stdin.close()
            dec.wait()
            if enc.wait() != 0:
                sys.exit(f'Kodieren gescheitert: {name}')
            res = tmp / 'res.json'
            subprocess.run([sys.executable, str(HERE / 'measure_transitions.py'), str(out), '--json', str(res)], capture_output=True)
            rows = json.loads(res.read_text(encoding='utf-8'))['ergebnisse']
            failed = {r['id'] for r in rows if r['ok'] is False and r['id'].startswith('Ü')}
            ok = must <= failed and failed <= must | may
            print(f"{'OK  ' if ok else 'FEHL'} {name:<14} {what}: verfehlt {', '.join(sorted(failed)) or 'nichts'}"
                  + ('' if ok else f'  (erwartet {", ".join(sorted(must)) or "nichts"}, dazu erlaubt {", ".join(sorted(may)) or "nichts"})'))
            if not ok:
                bad.append(name)
    print(f'\nGegenprobe: {len(CASES) - len(bad)} von {len(CASES)} wie erwartet' + (f', abweichend: {", ".join(bad)}' if bad else ''))
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
