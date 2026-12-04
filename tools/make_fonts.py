#!/usr/bin/env python3
"""Builds web/fonts/ from the @fontsource npm packages, so the app needs no Google Fonts at runtime.

Usage (once, or when fonts change):
    mkdir -p /tmp/fs && cd /tmp/fs
    for p in anton barlow-condensed bricolage-grotesque fira-mono fira-sans fira-sans-condensed montserrat poppins special-elite; do
        npm pack "@fontsource/$p"; done
    for f in *.tgz; do mkdir -p "x/${f%.tgz}" && tar -xzf "$f" -C "x/${f%.tgz}"; done
    python3 tools/make_fonts.py /tmp/fs/x

The families and weights are exactly those of the Google Fonts link in web/schnittplatz.html.
"""
import pathlib
import re
import shutil
import sys

FONTS = {
    'anton': [400],
    'barlow-condensed': [700],
    'bricolage-grotesque': [800],
    'fira-mono': [500],
    'fira-sans': [400, 500, 600],
    'fira-sans-condensed': [500, 600],
    'montserrat': [800],
    'poppins': [700],
    'special-elite': [400],
}

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'web' / 'fonts'


def main(src: pathlib.Path) -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / 'files').mkdir(parents=True)
    (OUT / 'licenses').mkdir()
    css = ['/* Lokale Schriften für den Schnittplatz (aus @fontsource, SIL Open Font License 1.1). Erzeugt von tools/make_fonts.py. */']
    for pkg, weights in FONTS.items():
        # Version folder only, e.g. fontsource-fira-sans-5.3.0 (not fontsource-fira-sans-condensed-5.3.0)
        dirs = sorted(d for d in src.glob(f'fontsource-{pkg}-*/package') if re.fullmatch(rf'fontsource-{re.escape(pkg)}-\d[\w.]*', d.parent.name))
        if not dirs:
            sys.exit(f'Paket fehlt: @fontsource/{pkg}')
        base = dirs[-1]
        shutil.copy(base / 'LICENSE', OUT / 'licenses' / f'{pkg}.txt')
        for w in weights:
            text = (base / f'{w}.css').read_text(encoding='utf-8')
            for block in re.findall(r'@font-face\s*\{[^}]*\}', text):
                m = re.search(r'url\((\./files/[^)]+\.woff2)\)\s*format\(\'woff2\'\)', block)
                if not m:
                    sys.exit(f'Kein woff2 in {pkg} {w}')
                rel = m.group(1)
                shutil.copy(base / rel, OUT / 'files' / pathlib.Path(rel).name)
                block = re.sub(r'src:[^;]+;', f"src: url({rel}) format('woff2');", block)
                css.append(block)
    (OUT / 'fonts.css').write_text('\n'.join(css) + '\n', encoding='utf-8')
    files = list((OUT / 'files').iterdir())
    print(f'{len(css) - 1} Schriftschnitte, {len(files)} Dateien, {sum(f.stat().st_size for f in files) // 1024} KB')


if __name__ == '__main__':
    main(pathlib.Path(sys.argv[1]))
