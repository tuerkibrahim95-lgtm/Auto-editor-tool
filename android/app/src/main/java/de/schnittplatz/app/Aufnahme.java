package de.schnittplatz.app;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.util.Log;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.function.Consumer;

/**
 * „Jetzt filmen“ (docs/ABNAHME.md, E13): Die Kamera-App des Handys nimmt auf, Schnittplatz macht mit dem Video weiter.
 *
 * Schnittplatz bekommt dafür kein Kamera-Recht. Es legt in der Galerie einen leeren Eintrag an, wie ihn die Kamera auch
 * anlegt (DCIM/Camera), gibt nur diesen einen zum Beschreiben frei und liest ihn danach. Die Aufnahme liegt also immer
 * auch in der Galerie, egal was danach in Schnittplatz passiert.
 *
 * Solange die Kamera offen ist, darf Android die App beenden (knapper Speicher). Der Ort der Aufnahme steht deshalb in den
 * gemerkten Werten der App. Kommt die Aufnahme an, wenn die Seite von vorhin nicht mehr da ist, bietet der Startbildschirm
 * sie an („Weiter mit deiner Aufnahme“).
 */
final class Aufnahme {
    /** Mit dieser accept-Angabe holt sich die Seite die Aufnahme, die noch auf sie wartet (keine Auswahl, kein Bildschirm). */
    static final String NEHMEN = "video/x-aufnahme";
    private static final String PREFS = "aufnahme";
    /** Der Eintrag, in den die Kamera gerade schreibt. */
    private static final String ZIEL = "ziel";
    /** Eine fertige Aufnahme, die die Seite noch nicht bekommen hat, und seit wann. */
    private static final String OFFEN = "offen";
    private static final String SEIT = "seit";
    private static final long EIN_TAG = 24L * 60 * 60 * 1000;

    private final Context context;
    private final ContentResolver resolver;
    private final SharedPreferences prefs;

    Aufnahme(Context c) {
        context = c.getApplicationContext();
        resolver = context.getContentResolver();
        prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Hat das Handy eine Kamera? Ob es auch eine App dafür hat, zeigt sich erst beim Öffnen: Vorher verrät Android es nicht. */
    boolean kann() {
        return context.getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY);
    }

    /** Der Auftrag an die Kamera-App. Lässt sich kein Eintrag anlegen (Speicher voll), sichert sie an ihren eigenen Ort. */
    Intent oeffnen() {
        Uri ziel = null;
        try {
            ContentValues v = new ContentValues();
            // Der Name, wie Handys ihn vergeben: Daran erkennt die Seite, wann aufgenommen wurde (einfach.js, KAMERA)
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, "VID_" + new SimpleDateFormat("yyyyMMdd_HHmmss", Locale.ROOT).format(new Date()) + ".mp4");
            v.put(MediaStore.MediaColumns.MIME_TYPE, "video/mp4");
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DCIM + "/Camera");
            ziel = resolver.insert(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
        } catch (Exception e) {
            Log.w(MainActivity.TAG, "Aufnahme: anlegen", e);
        }
        Intent i = new Intent(MediaStore.ACTION_VIDEO_CAPTURE);
        i.putExtra(MediaStore.EXTRA_VIDEO_QUALITY, 1);   // 1 ist die gute, 0 die kleine für Kurznachrichten
        // Wer in sein Handy spricht, braucht die vordere Kamera. Einen festen Zusatz dafür kennt Android nicht; diese drei
        // verstehen viele Kamera-Apps, die übrigen beachten sie nicht
        i.putExtra("android.intent.extras.CAMERA_FACING", 1);
        i.putExtra("android.intent.extras.LENS_FACING_FRONT", 1);
        i.putExtra("android.intent.extra.USE_FRONT_CAMERA", true);
        if (ziel != null) {
            i.putExtra(MediaStore.EXTRA_OUTPUT, ziel);
            i.setClipData(ClipData.newRawUri("", ziel));
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            prefs.edit().putString(ZIEL, ziel.toString()).commit();   // sofort: Gleich ist die Kamera vorn, und Android darf die App beenden
        }
        return i;
    }

    /**
     * Die Kamera ist zu. weiter bekommt auf dem Faden der Oberfläche die Aufnahme, oder null, wenn es keine gibt.
     * Manche Kamera-Apps schreiben noch, wenn sie schon zurückmelden: Erst wenn sich das Video lesen lässt, geht es
     * weiter, spätestens nach drei Sekunden mit dem, was da ist.
     */
    void zurueck(boolean ok, Intent data, Consumer<Uri> weiter) {
        final Uri ziel = gemerkt(ZIEL), eigene = data == null ? null : data.getData();
        new Thread(() -> {
            Uri u = null;
            if (ok) {
                // Nicht jede Kamera-App beachtet den vorgegebenen Ort: Dann steht ihr eigener in der Antwort
                Uri anders = eigene != null && "content".equals(eigene.getScheme()) && !eigene.equals(ziel) ? eigene : null;
                long bis = SystemClock.elapsedRealtime() + 3000;
                while (true) {
                    if (dauer(ziel) > 0) u = ziel;
                    else if (dauer(anders) > 0) u = anders;
                    if (u != null || SystemClock.elapsedRealtime() > bis) break;
                    SystemClock.sleep(250);
                }
                if (u == null) u = groesse(ziel) > 0 ? ziel : groesse(anders) > 0 ? anders : null;
            } else if (dauer(ziel) > 0) {
                // Aufgenommen, dann aber Zurück statt des Hakens: Die Aufnahme ist da. Sie bleibt in der Galerie und wird angeboten
                u = ziel;
            }
            if (ziel != null && !ziel.equals(u)) loeschen(ziel);       // leer geblieben
            final Uri ergebnis = u;
            new Handler(Looper.getMainLooper()).post(() -> {
                if (ziel != null && ziel.toString().equals(prefs.getString(ZIEL, ""))) prefs.edit().remove(ZIEL).apply();
                weiter.accept(ergebnis);
            });
        }, "aufnahme").start();
    }

    /** Diese Aufnahme hat die Seite nicht bekommen (App beim Filmen beendet, abgebrochen): Der Startbildschirm bietet sie an. */
    void merken(Uri u) {
        prefs.edit().putString(OFFEN, u.toString()).putLong(SEIT, System.currentTimeMillis()).commit();
    }

    /** Für die Seite: {"seit": Millisekunden} zur wartenden Aufnahme oder "" (keine, gelöscht oder älter als ein Tag). */
    String offen() {
        Uri u = gemerkt(OFFEN);
        if (u == null) return "";
        long seit = prefs.getLong(SEIT, 0), alter = System.currentTimeMillis() - seit;
        if (alter < 0 || alter > EIN_TAG || groesse(u) <= 0) {
            vergessen();
            return "";
        }
        try {
            return new JSONObject().put("seit", seit).toString();
        } catch (Exception e) {
            return "";
        }
    }

    /** Die wartende Aufnahme herausgeben (einmal). */
    Uri nehmen() {
        Uri u = gemerkt(OFFEN);
        vergessen();
        return u != null && groesse(u) > 0 ? u : null;
    }

    void vergessen() {
        prefs.edit().remove(OFFEN).remove(SEIT).apply();
    }

    /**
     * Beim Start ohne Vorgeschichte: Hier kommt keine Antwort der Kamera mehr (die App wurde beim Filmen ganz geschlossen).
     * Was sie geschrieben hat, wird angeboten; ein leerer Eintrag kommt aus der Galerie.
     */
    void aufraeumen() {
        final Uri ziel = gemerkt(ZIEL);
        if (ziel == null) return;
        prefs.edit().remove(ZIEL).apply();
        if (dauer(ziel) > 0) merken(ziel);
        else if (groesse(ziel) <= 0) loeschen(ziel);
    }

    private Uri gemerkt(String was) {
        String s = prefs.getString(was, "");
        return s == null || s.isEmpty() ? null : Uri.parse(s);
    }

    private long groesse(Uri u) {
        if (u == null) return 0;
        try (AssetFileDescriptor f = resolver.openAssetFileDescriptor(u, "r")) {
            return f == null ? 0 : f.getLength();
        } catch (Exception e) {
            return 0;
        }
    }

    /** Länge in Millisekunden; 0, wenn der Eintrag leer ist oder sich (noch) nicht abspielen lässt. */
    private long dauer(Uri u) {
        if (u == null || groesse(u) <= 0) return 0;
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(context, u);
            String d = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            return d == null ? 0 : Long.parseLong(d);
        } catch (Exception e) {
            return 0;
        } finally {
            try {
                r.release();
            } catch (Exception ignored) {
                // war schon frei
            }
        }
    }

    private void loeschen(Uri u) {
        try {
            resolver.delete(u, null, null);
        } catch (Exception e) {
            Log.w(MainActivity.TAG, "Aufnahme: leeren Eintrag löschen", e);
        }
    }
}
