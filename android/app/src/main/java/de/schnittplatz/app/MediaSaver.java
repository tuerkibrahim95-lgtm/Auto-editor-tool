package de.schnittplatz.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;

import java.io.IOException;
import java.io.OutputStream;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Sichert, was die Seite exportiert, dort, wo man es auf dem Handy sucht:
 * Videos in Filme/Schnittplatz, Bilder in Bilder/Schnittplatz, alles andere in Download/Schnittplatz.
 * Die Daten kommen stückweise (Base64) über die Brücke. Ohne Speicherberechtigung (MediaStore, ab Android 10).
 */
final class MediaSaver {
    private static final class Job {
        Uri uri;
        OutputStream out;
        String where;
        String mime;
        String name;
    }

    private final ContentResolver resolver;
    private final Map<String, Job> jobs = new ConcurrentHashMap<>();
    private final AtomicInteger seq = new AtomicInteger();
    /** Das zuletzt gesicherte Video, zum Teilen (AppBridge.shareLast). */
    private volatile Uri lastVideo;
    private volatile String lastVideoMime;
    /** Die gesicherten Videos dieser Sitzung nach dem Namen, den die Seite kennt (mehrere Clips aus einem langen Video). */
    private final Map<String, Uri> videos = new ConcurrentHashMap<>();

    MediaSaver(ContentResolver resolver) {
        this.resolver = resolver;
    }

    /** Legt die Datei an. Gibt eine Kennung zurück oder "" bei Fehler. */
    String begin(String name, String mime) {
        String clean = clean(name);
        String type = mime == null || mime.isEmpty() ? "application/octet-stream" : mime;
        Uri collection;
        String dir;
        String label;
        if (type.startsWith("video/")) {
            collection = MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            dir = Environment.DIRECTORY_MOVIES;
            label = "Filme";
        } else if (type.startsWith("image/")) {
            collection = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            dir = Environment.DIRECTORY_PICTURES;
            label = "Bilder";
        } else {
            collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            dir = Environment.DIRECTORY_DOWNLOADS;
            label = "Downloads";
        }
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, clean);
        v.put(MediaStore.MediaColumns.MIME_TYPE, type);
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, dir + "/Schnittplatz");
        v.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri = null;
        try {
            uri = resolver.insert(collection, v);
            if (uri == null) return "";
            OutputStream out = resolver.openOutputStream(uri, "w");
            if (out == null) {
                resolver.delete(uri, null, null);
                return "";
            }
            Job j = new Job();
            j.uri = uri;
            j.out = out;
            j.where = label + "/Schnittplatz";
            j.mime = type;
            j.name = name == null ? "" : name;
            String id = "s" + seq.incrementAndGet();
            jobs.put(id, j);
            return id;
        } catch (Exception e) {
            Log.w(MainActivity.TAG, "Sichern: anlegen", e);
            if (uri != null) {
                try {
                    resolver.delete(uri, null, null);
                } catch (Exception ignored) {
                    // war nicht angelegt
                }
            }
            return "";
        }
    }

    boolean chunk(String id, String base64) {
        Job j = jobs.get(id);
        if (j == null) return false;
        try {
            j.out.write(Base64.decode(base64, Base64.DEFAULT));
            return true;
        } catch (IOException | IllegalArgumentException e) {
            Log.w(MainActivity.TAG, "Sichern: schreiben", e);
            return false;
        }
    }

    /** Schließt ab. Bei Erfolg wird die Datei sichtbar und der Ort zurückgegeben, sonst gelöscht. */
    String end(String id, boolean ok) {
        Job j = jobs.remove(id);
        if (j == null) return "";
        boolean closed = true;
        try {
            j.out.close();
        } catch (IOException e) {
            closed = false;
        }
        if (ok && closed) {
            try {
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                resolver.update(j.uri, v, null, null);
                if (j.mime.startsWith("video/")) {
                    lastVideoMime = j.mime;
                    lastVideo = j.uri;
                    videos.put(j.name, j.uri);
                }
                return j.where;
            } catch (Exception e) {
                Log.w(MainActivity.TAG, "Sichern: abschließen", e);
            }
        }
        // Nicht gesichert (abgebrochen, Speicher voll, Abschließen gescheitert): Die halbe Datei soll nicht liegen bleiben
        try {
            resolver.delete(j.uri, null, null);
        } catch (Exception e) {
            Log.w(MainActivity.TAG, "Sichern: aufräumen", e);
        }
        return "";
    }

    /** Dieses Video ist das nächste zum Teilen. Kennt die App den Namen nicht, bleibt es beim zuletzt gesicherten. */
    void choose(String name) {
        Uri u = name == null ? null : videos.get(name);
        if (u != null) {
            lastVideo = u;
        }
    }

    Uri lastVideo() {
        return lastVideo;
    }

    String lastVideoMime() {
        return lastVideoMime;
    }

    void closeAll() {
        for (String id : jobs.keySet()) end(id, false);
    }

    static String clean(String name) {
        String n = name == null ? "" : name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (n.isEmpty() || n.startsWith(".")) n = "schnittplatz" + n;
        return n.length() > 120 ? n.substring(n.length() - 120) : n;
    }
}
