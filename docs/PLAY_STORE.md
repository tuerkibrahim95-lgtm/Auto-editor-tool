# Schnittplatz in Google Play anbieten

Die App ist dafür vorbereitet: Ziel-API 36 (Pflicht für neue Apps seit 31. August 2026), Android App Bundle, Sprachmodelle als Asset Pack (Play erlaubt im Basis-Modul 200 MB, ein Asset Pack bis 1,5 GB), Berechtigungen nur für Internet (Claude) und für das Arbeiten im Hintergrund (Dienst im Vordergrund, Benachrichtigungen, Prozessor wach halten). Was du selbst tun musst:

## 1. Entwicklerkonto

- [Play Console](https://play.google.com/console) anlegen, einmalig 25 US-Dollar, Identität bestätigen.
- **Wichtig für private Konten** (angelegt nach dem 13. November 2023): Vor der Veröffentlichung braucht es einen geschlossenen Test mit mindestens **12 Testern, die 14 Tage am Stück** dabei sind. Erst danach lässt sich der Zugang zur Produktion beantragen. Konten für Organisationen (mit Firma) sind davon ausgenommen.

## 2. Upload-Schlüssel anlegen und hinterlegen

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

Ab dem nächsten Bau auf `main` hängt am Release zusätzlich `Schnittplatz-….aab`, signiert mit deinem Upload-Schlüssel. Diese Datei lädst du in Play hoch.

## 3. App in der Play Console anlegen

- App erstellen: Name „Schnittplatz“ (oder dein Markenname), Standardsprache Deutsch, App, kostenlos.
- **Paketname**: `de.schnittplatz.app`. Er lässt sich nach dem ersten Upload nie mehr ändern. Willst du einen anderen, vorher in `android/app/build.gradle.kts` (`applicationId`) ändern.
- Store-Eintrag: kurze und lange Beschreibung, App-Symbol 512 × 512 (`docs/play/icon-512.png`), Vorstellungsgrafik 1024 × 500 (`docs/play/feature-1024x500.png`), mindestens zwei Screenshots vom Handy.
- **Datenschutzerklärung**: Link auf eine öffentliche Seite. Solange das Repo öffentlich ist, reicht die Rohansicht von `PRIVACY.md` im Repo; ein privates Repo zeigt sie Fremden nicht, dann braucht es eine eigene Seite. Vorher Name und Kontakt in PRIVACY.md eintragen.

## 4. Formulare in der Play Console (Richtschnur, keine Rechtsberatung)

- **Datensicherheit**: Videos, Ton und Projekte verlassen das Gerät nicht. Nur wenn die Nutzerin Claude mit eigenem Schlüssel nutzt, gehen Text des Transkripts und verkleinerte Bilder verschlüsselt an Anthropic. Das ist freiwillig und wird von ihr ausgelöst. Typisch angegeben als „Nutzerinhalte: andere nutzergenerierte Inhalte“ und „Fotos“, optional, verschlüsselt übertragen, an einen Dritten (Anthropic) zur App-Funktion. Keine Werbung, keine Analyse, kein Konto.
- **Dienste im Vordergrund** (App-Inhalte → Berechtigungen für Dienste im Vordergrund): Die App meldet die Arten „Medienverarbeitung“ (`mediaProcessing`, ab Android 15) und „Datensynchronisierung“ (`dataSync`, nur für Android 10 bis 14, wo es die erste Art noch nicht gibt). Begründung für beide: „Die App schneidet und berechnet ein Video auf dem Gerät. Das dauert Minuten und soll weiterlaufen, wenn die Nutzerin die App wechselt oder das Handy sperrt. Der Vorgang beginnt nur auf Tipp („Los geht’s“), zeigt den Fortschritt in der Benachrichtigung und endet von selbst.“ Play verlangt dazu ein kurzes Video, das genau das zeigt: Video wählen, „Los geht’s“, App verlassen, Benachrichtigung mit Fortschritt.
- **Benachrichtigungen**: nur der Fortschritt und „Dein Video ist fertig“, keine Werbung.
- **Werbung**: keine. **Zielgruppe**: Erwachsene (nicht für Kinder). **Inhaltsrating**: Fragebogen ausfüllen (Werkzeug-App ohne nutzergenerierte Inhalte für andere).
- **App-Zugriff**: alle Funktionen ohne Anmeldung nutzbar (Claude braucht einen eigenen Schlüssel, ist aber optional).

## 5. Veröffentlichen

1. **Interner Test**: AAB hochladen, dich selbst als Tester eintragen, über Play installieren und ausprobieren.
2. **Geschlossener Test**: mindestens 12 Tester, 14 Tage am Stück (siehe Punkt 1).
3. **Produktion beantragen**, dann veröffentlichen.

Jede neue Fassung: auf `main` pushen, GitHub baut, `.aab` aus dem Release in Play hochladen. Die Versionsnummer zählt automatisch hoch (Nummer des Baus). Benenne die Workflow-Datei `.github/workflows/android.yml` nicht um: GitHub zählt dann wieder ab 1, und Play lehnt kleinere Nummern ab.

## Gut zu wissen

- Die Test-APK aus den Releases und die Play-Fassung haben verschiedene Signaturen. Wer von der Test-APK auf Play wechselt, muss die Test-APK vorher deinstallieren (Projekte gehen dabei verloren, vorher als Datei sichern).
- Größe: rund 5 MB App plus 320 MB Sprachmodelle (Whisper 260 MB, Vosk 70 MB). Play zeigt beim Download über Mobilfunk einen Hinweis auf die Größe.
