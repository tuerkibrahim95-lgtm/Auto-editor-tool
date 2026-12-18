"""Impressum und Datenschutzerklärung prüfen (IMPRESSUM.md, PRIVACY.md; docs/PLAY_STORE.md).

    python3 tools/ci/rechtstexte.py          Aufbau prüfen und offene Platzhalter nennen (für Test-APKs erlaubt)
    python3 tools/ci/rechtstexte.py --play   dazu: kein Platzhalter mehr offen

Die App zeigt beide Texte unter Zahnrad → Impressum und Datenschutz (tools/prepare_assets.py macht daraus Text für die
App). Mit `--play` entscheidet der Workflow, ob die mit dem Upload-Schlüssel signierte Fassung für Google Play ans Release
kommt: mit offenen Platzhaltern nicht, denn eine App gegen Geld ohne vollständiges Impressum lässt sich abmahnen.
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
PLATZHALTER = re.compile(r'\[([^\]\n]+)\](?!\()')   # [Vorname Nachname], aber kein Markdown-Link [Text](Adresse)
fails, offen = [], []


def check(ok: bool, was: str, info: str = '') -> None:
    print(f"{'OK  ' if ok else 'FEHL'} {was}{': ' + info if info else ''}")
    if not ok:
        fails.append(was)


def zeilen(text: str, nach: str, n: int) -> list:
    """Die n Zeilen nach der Zeile, die mit `nach` beginnt (ohne Leerzeilen und ohne den Zeilenumbruch \\ am Ende)."""
    ls = text.splitlines()
    i = next((k for k, l in enumerate(ls) if l.startswith(nach)), None)
    if i is None:
        return []
    return [l.rstrip().rstrip('\\').rstrip() for l in ls[i + 1:] if l.strip()][:n]


imp = (ROOT / 'IMPRESSUM.md').read_text(encoding='utf-8')
dse = (ROOT / 'PRIVACY.md').read_text(encoding='utf-8')

# Impressum: Anbieter mit Anschrift, schnelle Kontaktwege (§ 5 Abs. 1 Nr. 1 und 2 DDG)
anbieter = zeilen(imp, 'Angaben nach § 5', 4)
check(len(anbieter) == 4 and anbieter[3] == 'Deutschland', 'Impressum: Name und Anschrift (vier Zeilen bis „Deutschland“)', ' | '.join(anbieter))
mail = re.search(r'^E-Mail: (.+?)\\?$', imp, re.M)
tel = re.search(r'^Telefon: (.+?)\\?$', imp, re.M)
check(bool(mail and tel), 'Impressum: E-Mail und Telefon')
# Der Hinweis auf die EU-Plattform zur Streitbeilegung muss weg (die Plattform ist seit dem 20. Juli 2025 abgeschaltet)
check('ec.europa.eu/consumers/odr' not in imp + dse and 'OS-Plattform' not in imp + dse, 'Kein Hinweis auf die abgeschaltete OS-Plattform')

# Datenschutzerklärung: Verantwortlicher wie im Impressum, Rechte, Beschwerde, die Wege der Daten, die es gibt
verantw = zeilen(dse, '## Verantwortlich', 5)
check(verantw[:4] == anbieter, 'Datenschutz: Verantwortlicher steht genau wie im Impressum', ' | '.join(verantw[:4]))
check(bool(mail) and len(verantw) == 5 and verantw[4] == f'E-Mail: {mail.group(1)}', 'Datenschutz: dieselbe E-Mail-Adresse wie im Impressum')
for teil, was in (('## Deine Rechte', 'Rechte der Nutzer'), ('Art. 77', 'Beschwerde bei einer Aufsichtsbehörde'),
                  ('api.anthropic.com', 'Claude mit eigenem Schlüssel (der einzige Weg ins Netz)'), ('Google Play', 'Kauf über Google Play')):
    check(teil in dse, f'Datenschutz: {was}')

for name, text in (('IMPRESSUM.md', imp), ('PRIVACY.md', dse)):
    for m in PLATZHALTER.finditer(text):
        offen.append(f'{name}: [{m.group(1)}]')
play = '--play' in sys.argv[1:]
if offen:
    print(f"{'FEHL' if play else 'Hinweis'}: {len(offen)} Platzhalter offen ({', '.join(sorted(set(o.split(': ', 1)[1] for o in offen)))}). "
          'Vor Google Play ausfüllen (docs/PLAY_STORE.md, Schritt 1).')
    if play:
        fails.append('Platzhalter offen')
else:
    print('OK   Keine Platzhalter offen')
print(f'\n{len(fails)} Prüfung(en) nicht bestanden.' if fails else '\nRechtstexte: alle Prüfungen bestanden.')
sys.exit(1 if fails else 0)
