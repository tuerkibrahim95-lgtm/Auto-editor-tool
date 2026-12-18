# Schnittplatz in Google Play anbieten (kostenpflichtig, 1,99 €)

Technisch ist die App bereit: Ziel-API 36 (Pflicht für neue Apps seit 31. August 2026), Android App Bundle, Sprachmodelle als Asset Pack (Play erlaubt im Basis-Modul 200 MB, ein Asset Pack bis 1,5 GB), Berechtigungen nur für Internet (Claude) und für das Arbeiten im Hintergrund (Dienst im Vordergrund, Benachrichtigungen, Prozessor wach halten). Impressum und Datenschutzerklärung zeigt die App unter Zahnrad → Impressum, Datenschutz, Lizenzen.

Dies ist eine Richtschnur, keine Rechts- oder Steuerberatung. Vor dem Start einmal von einer Anwältin oder einem Anwalt für IT-Recht und von einer Steuerberatung prüfen lassen. Stand der Angaben: Dezember 2026.

## 1. Vorher klären

Bevor du in der Play Console etwas anlegst:

- **Gewerbe und Finanzamt.** Wer Apps regelmäßig gegen Geld verkauft, handelt geschäftlich. Ob das als Gewerbe läuft (Gewerbeamt, dann Fragebogen zur steuerlichen Erfassung über ELSTER) oder freiberuflich, entscheidet das Finanzamt; bei eigenen Apps ist es meist ein Gewerbe. Kleinunternehmer ohne eigene Umsatzsteuer (§ 19 UStG) bleibst du bis 25.000 € Umsatz im Vorjahr und 100.000 € im laufenden Jahr; im ersten Jahr gilt die Grenze von 25.000 €.
- **Umsatzsteuer.** Die Umsatzsteuer der Käufer schuldet der Store (EuGH, Oktober 2025): Google rechnet sie ab und führt sie ab. Wie du deine Einnahmen von Google (Irland) und die Gebühren verbuchst, klärt die Steuerberatung.
- **Welche Anschrift öffentlich wird.** Mit einer kostenpflichtigen App bist du für Google ein „Händler“ (EU-Gesetz über digitale Dienste). Google zeigt dann Name, Anschrift, Telefonnummer und E-Mail im Store, ab dem 1. März 2027 überall auf der Welt. Die Anschrift kommt aus dem Zahlungsprofil, ein Postfach reicht nicht. Dieselbe Anschrift steht im Impressum. Soll die Wohnadresse nicht öffentlich werden, braucht es eine Geschäftsadresse, unter der Post sicher ankommt (vorher klären, ob sie als ladungsfähige Anschrift taugt).
- **Name prüfen.** „Schnittplatz“ im Markenregister suchen: [DPMAregister](https://register.dpma.de) und [eSearch des EUIPO](https://euipo.europa.eu/eSearch/). Gehört der Name schon jemandem für Software, lieber jetzt einen anderen wählen als nach dem Start.
- **Impressum und Datenschutzerklärung ausfüllen.** In [IMPRESSUM.md](../IMPRESSUM.md) und [PRIVACY.md](../PRIVACY.md) stehen Platzhalter in eckigen Klammern: Name, Straße, PLZ und Ort, E-Mail, Telefon. In beiden Dateien gleich ausfüllen (oder Claude die Angaben schicken). Hast du eine Umsatzsteuer-Identifikationsnummer, kommt sie ins Impressum („Umsatzsteuer-Identifikationsnummer nach § 27a UStG: …“). `python3 tools/ci/rechtstexte.py` prüft beide; solange ein Platzhalter offen ist, hängt am Release keine Fassung für Play (`.aab`), nur die Test-APK.

## 2. Entwicklerkonto und Zahlungsprofil

- [Play Console](https://play.google.com/console) anlegen, einmalig 25 US-Dollar, Identität bestätigen.
- **Privat oder als Organisation.** Ein privates Konto (angelegt nach dem 13. November 2023) muss vor der Veröffentlichung **12 Tester 14 Tage am Stück** testen lassen (Schritt 6). Ein Konto als Organisation braucht eine D-U-N-S-Nummer (kostenlos über Dun & Bradstreet) und ist davon ausgenommen; im Store stehen dann die Angaben der Firma.
- **Zahlungsprofil** (Händlerkonto) einrichten: Ohne geht keine kostenpflichtige App. Name und Anschrift daraus erscheinen im Store; das Bankkonto bekommt die Auszahlungen.
- **Händlerstatus angeben**: „Händler“ (kostenpflichtige App). Neue Konten fragen das bei der Anmeldung, bestehende bis 1. Februar 2027. Sich fälschlich als „kein Händler“ einzutragen ist verboten.

## 3. Upload-Schlüssel anlegen und hinterlegen

Google signiert die App für die Nutzer selbst (Play App Signing). Du signierst nur die Uploads, mit einem eigenen Upload-Schlüssel. Der Test-Schlüssel im Repo ist dafür **nicht** geeignet, er ist öffentlich.

Einmal am PC (Java ist bei Android Studio dabei):

```
keytool -genkeypair -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

Datei und Passwörter sicher aufheben (Passwort-Manager). Dann auf GitHub unter **Settings → Secrets and variables → Actions → New repository secret** vier Secrets anlegen:

| Name | Inhalt |
|---|---|
| `UPLOAD_KEYSTORE_BASE64` | die Datei als Base64: PowerShell `[Convert]::ToBase64String([IO.File]::ReadAllBytes("upload.jks"))`, Linux/macOS `base64 -w0 upload.jks` |
| `UPLOAD_STORE_PASSWORD` | Passwort des Keystores |
| `UPLOAD_KEY_ALIAS` | `upload` |
| `UPLOAD_KEY_PASSWORD` | Passwort des Schlüssels (bei PKCS12 dasselbe wie oben) |

Ab dem nächsten Bau auf `main` hängt am Release zusätzlich `Schnittplatz-….aab`, signiert mit deinem Upload-Schlüssel, sobald Impressum und Datenschutzerklärung keine Platzhalter mehr haben (Schritt 1). Diese Datei lädst du in Play hoch.

## 4. App in der Play Console anlegen

- **App erstellen: kostenpflichtig.** Name „Schnittplatz“ (oder dein Markenname), Standardsprache Deutsch, App, **kostenpflichtig**. Wichtig: Eine App, die einmal kostenlos angeboten wurde, lässt sich nie mehr kostenpflichtig machen; dafür bräuchte es eine neue App mit neuem Paketnamen.
- **Preis** (Monetarisieren → Preise der App): 1,99 €. Der Preis enthält die Umsatzsteuer; Google rechnet ihn für andere Länder um, die Preise lassen sich je Land anpassen.
- **Paketname**: `de.schnittplatz.app`. Er lässt sich nach dem ersten Upload nie mehr ändern. Willst du einen anderen, vorher in `android/app/build.gradle.kts` (`applicationId`) ändern.
- **Store-Eintrag**: Texte in [docs/play/store-eintrag.md](play/store-eintrag.md), App-Symbol 512 × 512 (`docs/play/icon-512.png`), Vorstellungsgrafik 1024 × 500 (`docs/play/feature-1024x500.png`), mindestens zwei Screenshots vom Handy (siehe store-eintrag.md).
- **Kontaktdaten**: E-Mail und Telefon wie im Impressum; als Website der Link zum Impressum: `https://github.com/tuerkibrahim95-lgtm/Auto-editor-tool/blob/main/IMPRESSUM.md`. So ist es schon vor dem Kauf erreichbar.
- **Datenschutzerklärung**: Link auf eine öffentliche Seite, `https://github.com/tuerkibrahim95-lgtm/Auto-editor-tool/blob/main/PRIVACY.md`. Das geht, solange das Repo öffentlich ist; ein privates Repo zeigt sie Fremden nicht, dann braucht es eine eigene Seite. In der App steht sie unter Zahnrad → Datenschutz.

## 5. Formulare in der Play Console

- **Datensicherheit**: Videos, Ton und Projekte verlassen das Gerät nicht. Nur wenn die Nutzerin Claude mit eigenem Schlüssel nutzt, gehen Text des Transkripts und verkleinerte Bilder verschlüsselt an Anthropic. Das ist freiwillig und wird von ihr ausgelöst. Typisch angegeben als „Nutzerinhalte: andere nutzergenerierte Inhalte“ und „Fotos“, optional, verschlüsselt übertragen, an einen Dritten (Anthropic) zur App-Funktion. Keine Werbung, keine Analyse, kein Konto.
- **Dienste im Vordergrund** (App-Inhalte → Berechtigungen für Dienste im Vordergrund): Die App meldet die Arten „Medienverarbeitung“ (`mediaProcessing`, ab Android 15) und „Datensynchronisierung“ (`dataSync`, nur für Android 10 bis 14, wo es die erste Art noch nicht gibt). Begründung für beide: „Die App schneidet und berechnet ein Video auf dem Gerät. Das dauert Minuten und soll weiterlaufen, wenn die Nutzerin die App wechselt oder das Handy sperrt. Der Vorgang beginnt nur auf Tipp („Los geht’s“), zeigt den Fortschritt in der Benachrichtigung und endet von selbst.“ Play verlangt dazu ein kurzes Video, das genau das zeigt: Video wählen, „Los geht’s“, App verlassen, Benachrichtigung mit Fortschritt.
- **Benachrichtigungen**: nur der Fortschritt und „Dein Video ist fertig“, keine Werbung.
- **Werbung**: keine. **Zielgruppe**: Erwachsene (nicht für Kinder). **Inhaltsrating**: Fragebogen ausfüllen (Werkzeug-App ohne nutzergenerierte Inhalte für andere).
- **App-Zugriff**: alle Funktionen ohne Anmeldung nutzbar (Claude braucht einen eigenen Schlüssel, ist aber optional).

## 6. Testen und veröffentlichen

1. **Interner Test**: AAB hochladen, dich selbst als Tester eintragen, über Play installieren und ausprobieren. Im internen Test ist auch eine kostenpflichtige App für Tester gratis.
2. **Geschlossener Test** (nur bei privatem Konto Pflicht): mindestens 12 Tester, 14 Tage am Stück. Bei einer kostenpflichtigen App müssen Tester im geschlossenen Test kaufen. Deshalb bekommt jede und jeder einen **Promo-Code** (Monetarisieren → Promo-Codes) und löst ihn im Play Store ein. Lieber 15 bis 20 Leute einladen, falls jemand abspringt. Einladungstext in [docs/play/store-eintrag.md](play/store-eintrag.md). Während der 14 Tage keine neue Fassung in diesen Test laden, außer es ist etwas kaputt.
3. **Produktion beantragen** (Fragen zum Test beantworten), dann veröffentlichen.

Jede neue Fassung: auf `main` pushen, GitHub baut, `.aab` aus dem Release in Play hochladen. Die Versionsnummer zählt automatisch hoch (Nummer des Baus). Benenne die Workflow-Datei `.github/workflows/android.yml` nicht um: GitHub zählt dann wieder ab 1, und Play lehnt kleinere Nummern ab.

## 7. Nach dem Start

- **Updates gehören dazu.** Wer digitale Produkte an Verbraucher verkauft, schuldet nach § 327f BGB Aktualisierungen, damit die App weiter funktioniert und sicher bleibt, etwa für neue Android-Fassungen.
- **Gebühren**: Bis 1 Million US-Dollar Jahresumsatz behält Google 10 % Servicegebühr und im EWR 5 % für die Abrechnung (seit 30. Juni 2026). Von 1,99 € bleiben bei einem Kauf in Deutschland nach Umsatzsteuer und Gebühren rund 1,42 €.
- **Rückgabe und Erstattung**: Käufer können eine bezahlte App innerhalb von zwei Stunden nach dem Kauf zurückgeben. Weitere Erstattungen gehen über die Bestellverwaltung der Play Console.
- **Impressum und Datenschutz aktuell halten**: Ändert sich Anschrift, E-Mail oder Telefon, beide Dateien anpassen; die App übernimmt sie beim nächsten Bau.

## Gut zu wissen

- Die Test-APK aus den Releases und die Play-Fassung haben verschiedene Signaturen. Wer von der Test-APK auf Play wechselt, muss die Test-APK vorher deinstallieren (Projekte gehen dabei verloren, vorher als Datei sichern).
- Größe: rund 5 MB App plus 320 MB Sprachmodelle (Whisper 260 MB, Vosk 70 MB). Play zeigt beim Download über Mobilfunk einen Hinweis auf die Größe.
- Der Hinweis auf die EU-Plattform zur Online-Streitbeilegung gehört nicht mehr ins Impressum: Die Plattform ist seit dem 20. Juli 2025 abgeschaltet.
