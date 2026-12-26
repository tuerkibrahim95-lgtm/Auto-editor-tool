#!/usr/bin/env python3
"""Ein langes Video zum Messen der Clip-Suche (tools/smoke/clips.mjs, docs/ABNAHME.md, V1 bis V8): Querformat, gesprochen von
espeak-ng. Zwischen langweiligem Gerede liegen vier Stellen, die für sich stehen und mit einer Frage oder einer starken Aussage
beginnen. Wo sie liegen, steht in der JSON daneben. Aufruf: make_long.py <ausgabe.mp4>"""
import json, subprocess, sys, tempfile, wave, os
import array
GUT = [
    ["Warum brennt der beste Kuchen immer unten an?", "Der größte Fehler ist die Ofenplatte.", "Zu viel Hitze kommt von unten, und der Kuchen wird schwarz.", "Stell den Kuchen eine Schiene höher.", "Dann kommt die Hitze von allen Seiten.", "Dein Kuchen wird jedes Mal goldbraun.", "Probier es beim nächsten Kuchen aus."],
    ["Wie sparst du hundert Euro Strom im Jahr?", "Dein Kühlschrank ist das Geheimnis.", "Jedes Grad kälter kostet sechs Prozent mehr Strom.", "Stell den Kühlschrank auf sieben Grad.", "Das reicht für alle Lebensmittel.", "So sparst du Strom, ohne etwas zu merken."],
    ["Niemals solltest du Tomaten im Kühlschrank lagern.", "Die Kälte nimmt den Tomaten das Aroma.", "Leg die Tomaten auf die Fensterbank.", "Nach drei Tagen schmecken die Tomaten süß.", "Reife Tomaten hältst du fünf Tage frisch.", "Danach machst du aus den Tomaten eine Soße."],
    ["Kennst du den wichtigsten Trick beim Fahrrad?", "Es ist der Luftdruck im Reifen.", "Mit zu wenig Luft fährt dein Fahrrad schwer.", "Pumpe den Reifen alle zwei Wochen auf.", "Vier Bar sind für dein Fahrrad richtig.", "Dann rollt das Fahrrad fast von allein."],
]
FAD = ["Und dann war da noch etwas.", "Also ich weiß auch nicht genau.", "Ja, das war gestern oder vorgestern.", "Und dann sind wir wieder nach Hause gegangen.", "Aber das ist jetzt auch egal.", "Genau, so war das ungefähr.", "Also gut, wo war ich.", "Und das Wetter war auch nicht so toll.", "Dann haben wir noch ein bisschen gewartet.", "Oder es war doch der andere Tag."]
aus = sys.argv[1]; SR = 22050; ton = array.array('h'); orte = []
def still(s): ton.extend([0] * int(s * SR))
def sag(t, laut):
    with tempfile.NamedTemporaryFile(suffix='.wav') as f:
        subprocess.run(['espeak-ng', '-v', 'de', '-s', '150', '-a', str(laut), '-w', f.name, t], check=True)
        with wave.open(f.name) as w: ton.extend(array.array('h', w.readframes(w.getnframes())))
k = 0
def fad(n):
    global k
    for _ in range(n): sag(FAD[k % len(FAD)], 80); k += 1; still(0.55 if k % 3 else 1.1)
still(0.6); fad(9)
for g in GUT:
    still(0.9); a = len(ton) / SR
    for i, s in enumerate(g): sag(s, 110); still(0.42)
    orte.append([round(a, 2), round(len(ton) / SR - 0.42, 2)]); still(1.0); fad(9)
d = tempfile.mktemp(suffix='.wav')
with wave.open(d, 'w') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(ton.tobytes())
L = len(ton) / SR
# Querformat 1280 × 720 mit einer Uhr aus Feldern: So lässt sich jedes Bild einer Zeit zuordnen (tools/smoke/clips.mjs)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f'testsrc2=s=1280x720:r=30:d={L:.2f}', '-i', d, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '30', '-bf', '2', '-g', '90', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-movflags', '+faststart', aus], check=True)
os.unlink(d); json.dump({'dauer': round(L, 2), 'gut': orte}, open(aus.replace('.mp4', '.json'), 'w')); print(f'{aus}: {L:.0f} s, gute Stellen {orte}')
