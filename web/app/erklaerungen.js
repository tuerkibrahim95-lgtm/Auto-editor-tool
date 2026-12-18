/* Schnittplatz als App: Erklärungen hinter dem „?“ (docs/ABNAHME.md, E4 und E5).
   Je Erklärung höchstens zwei Sätze in einfacher Sprache (Wiener Sachtextformel höchstens 7, geprüft von
   tools/smoke/bedienung.mjs). Steht in einem Bereich ein Fachwort, erklärt sein Text dieses Wort.
   seite:   je Werkzeug-Seite (Reiter der Seite)
   bereich: je benanntem Bereich; „reiter|Titel“ gilt nur auf diesem Reiter, „Titel“ überall */
window.SP_ERKL = {
  seite: {
    auto: 'Hier schneidet die App dein Video von allein. Du wählst nur, was rein soll und wie es wirken soll.',
    material: 'Hier liegt alles, was du für dein Video hast. Eine LUT ist eine Datei, die alle Farben auf einmal ändert.',
    schnitt: 'Hier nimmst du Pausen, Ähms und Versprecher raus. Nichts ist für immer weg, du kannst alles zurückholen.',
    transkript: 'Das Transkript ist der Text zu deinem Video, also alles, was gesagt wird. Nimmst du hier ein Wort raus, fehlt es auch im Video.',
    text: 'Hier stellst du ein, wie Text im Bild aussieht. Dazu gehören die Untertitel, der Titel und der Text am Schluss.',
    bilder: 'Hier legst du Fotos oder Bilder vom Handy über dein Video. Die App setzt sie an die Stelle, an der du davon sprichst.',
    marke: 'Hier legst du Farbe, Schrift und Logo für alle deine Videos fest. So sehen sie gleich aus und man kennt sie wieder.',
    farbe: 'Hier stellst du Licht und Farben ein. Ein Look gibt dem Video eine Stimmung, etwa wie im Kino.',
    bild: 'Hier legst du fest, was vom Bild zu sehen ist und wie es sich bewegt. Dazu kommt, wie zwei Szenen ineinander laufen.',
    ton: 'Hier machst du die Stimme klar und mischst Musik dazu. Pegel heißt hier so viel wie Lautstärke.',
    stimmen: 'Hier mischst du, wenn mehrere Leute singen. Jede Spur ist eine Aufnahme, jede klingt für sich.',
    kontrolle: 'Hier prüft die App dein Video vor dem Export. Export heißt: aus allem wird die fertige Datei.',
    export: 'Beim Export macht die App aus allem die fertige Datei. Du wählst, wie groß sie wird, dann sicherst du sie.'
  },
  bereich: {
    // Automatik
    'Das ist passiert': 'Hier steht, was die Automatik an deinem Video getan hat. Eine Spur ist eine Aufnahme, dB ist das Maß für laut und leise.',
    'Art': 'Die App hört selbst, ob gesprochen oder gesungen wird. Du kannst es aber auch selbst wählen.',
    'auto|Material': 'Das hier nimmt die Automatik für dein Video. Bilder und Musik sind nur dabei, wenn du willst.',
    'Stil': 'Der Stil stellt Schrift, Farbe, Titel und Bewegung auf einmal ein. Du kannst ihn jederzeit wechseln.',
    'Was die Automatik tut': 'Hier schaltest du einzelne Schritte an oder aus. Sendelautheit heißt: so laut wie andere Videos im Netz.',
    'Gesang': 'Hier wählst du, wie der Gesang klingen soll. Auf Wunsch läuft der Text des Lieds unten mit.',
    'auto|Fertig': 'Dein Video ist fertig. Sichere es, dann liegt es in der Galerie auf deinem Handy.',
    'auto|Deine Ansagen': 'Was du beim Filmen nach „Regie“ gesagt hast. Die Ansage ist aus dem Video geschnitten, die Wirkung setzt genau dort ein.',
    'auto|Stimmen': 'Bei Gesang ist jede Stimme eine Spur. Hier siehst du, ob die Spuren gut übereinander liegen.',
    'Spuren': 'Eine Spur ist eine Aufnahme in deinem Projekt. Hier siehst du alle und kannst jede für sich öffnen.',
    'Herausgeschnitten': 'Das hat die Automatik aus dem Video genommen. Mit „Zurück“ holst du eine Stelle wieder rein.',
    // Material
    'Video': 'Das ist dein Video. Du kannst es hier teilen, an den Anfang springen oder rausnehmen.',
    'Videos in Reihenfolge': 'Deine Videos in der Folge, in der sie laufen. Du kannst sie hier teilen, verschieben und rausnehmen.',
    'Format': 'Das Format ist die Form des Bildes. 9:16 ist hoch für Reels und TikTok, 16:9 ist quer für YouTube.',
    'Projekt': 'Ein Projekt ist alles, was zu einem Video gehört. Du kannst neu anfangen oder es als Datei sichern.',
    'Projekte auf diesem Gerät': 'Das sind deine Projekte auf diesem Handy. Öffne eins, um daran weiter zu machen.',
    'Fehlende Dateien': 'Diese Dateien gehören zum Projekt, sind aber nicht mehr da. Wähle sie neu aus, dann geht es weiter.',
    // Schnitt
    'Pausen entfernen': 'Hier nimmst du stille Stellen raus. Luft um Wörter lässt etwas Pause, damit nichts zu knapp klingt.',
    'Füllwörter': 'Füllwörter sind Laute wie „äh“ und „ähm“. Hier nimmst du sie raus und legst fest, welche dazu zählen.',
    'Vorschläge von Claude': 'Claude liest den Text und schlägt Titel, Anfang und Kürzungen vor. Bild und Ton bleiben auf dem Handy.',
    'Von Hand': 'Hier schneidest du selbst. Die Zeitleiste zeigt dein Video als Band, das von links nach rechts läuft.',
    'Quelle in Sekunden': 'Hier steht, wo dieses Stück im Original beginnt und endet. Die Zeit zählt in Sekunden.',
    'Ganzes Video': 'Das gilt für das ganze Video, aus dem dieses Stück stammt. Es gilt dann für jedes Stück davon.',
    // Transkript
    'transkript|Text': 'Hier steht alles, was im Video gesagt wird. Tipp ein Wort an, um es zu ändern oder raus zu nehmen.',
    'Wörterbuch': 'Hier trägst du Namen und Wörter ein, die oft falsch geschrieben werden. Dann schreibt die App sie richtig.',
    'Automatisch': 'Die App hört zu und schreibt mit, was gesagt wird. Das läuft ganz auf deinem Handy.',
    'Text einfügen': 'Hast du den Text schon, füg ihn hier ein. Die App legt ihn dann genau auf die Sprache.',
    'Text ändern': 'Hier änderst du den ganzen Text auf einmal. Die App legt ihn danach neu auf die Sprache.',
    'Datei laden': 'Hier holst du Untertitel aus einer Datei. Die Zeit für jedes Wort kommt dabei mit.',
    // Text
    'Untertitel': 'Hier wählst du, wie die Untertitel aussehen. Marker ist ein Stil, der das Wort wie mit einem Stift malt.',
    'Schrift und Lage': 'Hier stellst du Schrift, Größe und Höhe der Untertitel ein. Wörter je Karte heißt: so viele stehen auf einmal da.',
    'Bewegung und Fläche': 'Hier legst du fest, wie Wörter auftauchen und wie das Wort von jetzt zu sehen ist. Marker heißt: wie mit einem Stift.',
    'Titel am Anfang': 'Ein kurzer Titel am Anfang macht neugierig. Du wählst Text, Form und wie lang er steht.',
    'Abschluss': 'Ein Satz am Schluss, etwa „Folg mir für mehr“. Er kommt am Ende ins Bild.',
    'Text im Video': 'Hier setzt du eigenen Text ins Bild, etwa einen Namen. In der Zeitleiste kannst du ihn dann schieben.',
    'Fortschrittsbalken': 'Ein Balken am Rand zeigt, wie viel vom Video schon vorbei ist.',
    // Marke
    'Stilvorlagen': 'Das sind fertige Vorlagen für Schrift, Farbe und Bewegung. Ein Tipp stellt alles auf einmal um.',
    'Eigene Vorlagen': 'Hier sicherst du, was du selbst eingestellt hast. So sehen alle deine Videos gleich aus.',
    'Farbe und Schrift': 'Das ist deine Farbe und deine Schrift für Titel. Die Farbe zeigt sich etwa beim Wort, das gerade dran ist.',
    'Logo': 'Dein Logo steht klein im Bild. Am besten nimmst du ein Bild ohne Hintergrund.',
    // Bilder
    'Deine Bilder': 'Hier liegen deine Bilder. Gibst du einem Bild ein Wort mit, kommt es ins Video, sobald das Wort fällt.',
    'Im Video': 'Diese Bilder sind schon im Video. Tipp eins an, um zu ändern, wie lang und wo es steht.',
    // Farbe
    'Messbilder': 'Die Messbilder zeigen hell und dunkel und die Farben als Kurven. So siehst du, ob etwas zu hell oder zu dunkel ist.',
    'Korrektur': 'Hier stellst du Licht und Farbe selbst ein. Sättigung heißt, wie kräftig die Farben sind.',
    'Korrektur für dieses Video': 'Hier stellst du Licht und Farbe für dieses Video ein. Sättigung heißt, wie kräftig die Farben sind.',
    'Bildbearbeitung': 'Hier stellst du ein, wie stark die App dein Bild bearbeitet. Bei 0 % bleibt dein Video, wie du es gefilmt hast.',
    'Look': 'Ein Look gibt dem ganzen Video eine Stimmung, etwa warm oder kühl. Korn und dunkle Ränder wirken wie im Kino.',
    'LUT': 'Eine LUT ist eine Datei, die alle Farben auf einmal ändert. Oft kommt sie von Leuten, die Filme machen.',
    // Bild
    'Ausschnitt': 'Hier legst du fest, welcher Teil vom Bild zu sehen ist. Du kannst das Bild auch oben im Bild schieben.',
    'Ausschnitt dieses Videos': 'Hier legst du fest, welcher Teil von diesem Video zu sehen ist. Du kannst es auch oben im Bild schieben.',
    'Bewegung': 'Hier stellst du ein, ob das Bild näher kommt oder ruhig fährt. Wörter, die im Transkript fett sind, bringen einen kleinen Ruck.',
    'Übergänge': 'Ein Übergang lässt zwei Szenen weich ineinander laufen, etwa mit einer Blende. Ohne ihn springt das Bild.',
    // Ton
    'Stimme': 'Hier machst du die Stimme klar und gleich laut. Pegel heißt Lautstärke, dB ist das Maß dafür.',
    'Musik': 'Hier stellst du die Musik ein. Unter Stimme heißt: Die Musik wird leise, wenn jemand spricht.',
    'Effekte': 'Das sind kurze Klänge bei Wechseln, Bildern und Titeln. Sie machen das Video lebendig.',
    'Lautheit': 'Sendelautheit macht dein Video so laut wie andere im Netz. LUFS misst, wie laut es wirkt, dBTP die lautesten Stellen.',
    'Einzelne Videos': 'Hier stellst du ein, wie laut jedes Video für sich ist. So klingen alle gleich laut.',
    'ton|Stimmen': 'Bei Gesang hat jede Stimme ihre Spur. Klang und Lautstärke stellst du bei den Stimmen ein.',
    // Stimmen und Gesang
    'Bildaufteilung': 'Hier legst du fest, wie die Videos im Bild stehen. Etwa alle auf einmal oder eins nach dem anderen.',
    'Klang': 'Hier wählst du den Klang für den ganzen Gesang. Die App passt jede Stimme daran an.',
    'Versetzt singen': 'Beim Kanon setzt jede Stimme später ein. Hier wählst du, wie viel später.',
    'Platz auf der Zeit': 'Hier steht, wo diese Spur im Video liegt. Schieb sie, bis sie genau passt.',
    'Klang dieser Spur': 'Hier stellst du nur diese Spur ein, etwa laut, leise, links oder rechts. Die anderen bleiben, wie sie sind.',
    'Bild dieser Spur': 'Hier legst du fest, welcher Teil vom Bild dieser Spur zu sehen ist. Die anderen bleiben, wie sie sind.',
    'Stimme dazu erzeugen': 'Die App macht aus dieser Aufnahme eine zweite Stimme, die zum Lied passt. Du wählst, wie hoch oder tief.',
    // Kontrolle
    'Vor dem Export': 'Das prüft die App vor dem Export. Nichts davon hält dich vom Sichern ab.',
    'Anregungen': 'Das sind Tipps, die dein Video noch besser machen können. Du musst keinem davon folgen.',
    'In Ordnung': 'Das hat die App geprüft, und es passt. LUFS und dBTP sind Maße für den Ton.',
    'Kontaktbogen': 'Ein Kontaktbogen zeigt Bilder aus deinem Video in einer Reihe. So siehst du auf einen Blick, wie es aussieht.',
    'Endkontrolle': 'Die App prüft dein Video auf Fehler. Hier siehst du, wie viele es gibt.',
    // Export
    'export|Fertig': 'Hier ist die fertige Datei mit dem Bericht der Prüfung. H.264, AAC und Opus sind Formate, LUFS und dBTP Maße für Ton.',
    'export|Video': 'Hier wählst du, wie groß die Datei wird. H.264 und AAC sind die Formate für Bild und Ton.',
    'Noch einmal': 'Hier wählst du, wie groß die Datei wird. H.264 und AAC sind die Formate für Bild und Ton.',
    'Titelbild': 'Das Titelbild ist das Bild, das man im Profil sieht. Hier wählst du Bild und Text dafür.',
    'Untertitel-Datei': 'Die Untertitel als eigene Datei, etwa für YouTube. Dort kann man sie an- und ausschalten.'
  }
};
