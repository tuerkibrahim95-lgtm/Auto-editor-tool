# Echte Gesangsaufnahmen für die Messung

Drei Ausschnitte aus **vocadito**, einer Sammlung von 40 kurzen Aufnahmen einstimmigen Gesangs: gesungen in sieben
Sprachen, von Menschen mit unterschiedlich viel Übung, aufgenommen mit verschiedenen Geräten. Genau solche Stimmen
bekommt die App am Handy.

| Datei | Stimme | Sprache | Länge |
| --- | --- | --- | --- |
| `vocadito_1.flac` | S1 | Tagalog | 33,2 s |
| `vocadito_10.flac` | S7 | Englisch | 9,1 s |
| `vocadito_14.flac` | S11 | Englisch | 12,2 s |
| `vocadito_1_notesA1.csv`, `vocadito_1_notesA2.csv` | | | die Noten zu `vocadito_1`, wie zwei Musiker sie gehört haben (Beginn in s, Tonhöhe in Hz, Dauer in s) |

## Quelle und Lizenz

R. M. Bittner, K. Pasalo, J. J. Bosch, G. Meseguer Brocal, D. Rubinstein: „vocadito: A dataset of solo vocals with f0,
note, and lyric Annotations“, Spotify und IRCAM, 2021. Zenodo: <https://zenodo.org/record/5578807>, Bericht:
<https://arxiv.org/abs/2110.05580>.

Lizenz: [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/).

Geändert: Die Tonaufnahmen sind von WAV nach FLAC umgepackt (verlustfrei, jeder Abtastwert gleich). Die Noten sind
unverändert.

## Wofür

`tools/smoke/gesang-echt.mjs` (docs/ABNAHME.md, I30 bis I35) prüft damit, was der Messgesang nicht zeigen kann: Echte
Stimmen wackeln im Ton, schleifen an und liegen oft zwischen zwei Halbtönen. Die App muss sie als Gesang erkennen und
darf beim Stimmen keinen Tonschritt erfinden, den niemand gesungen hat. Gemessen wird an den Noten der beiden Musiker.

Die Aufnahmen stecken nicht in der App. Sie werden nur beim Messen gelesen.
