package de.schnittplatz.app;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageDecoder;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Log;
import android.util.Size;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;

/**
 * Bilder, die die Web-Ansicht nicht lesen kann, für sie umwandeln (docs/ABNAHME.md, M8): HEIC und HEIF (so sichern viele
 * Handys ihre Fotos) und sehr große Fotos, die ganz ausgepackt nicht in den Speicher passen. Android selbst kann beides. Das
 * Ergebnis liegt als JPG (mit durchsichtigen Stellen als PNG) bei der App, bis sie neu startet; das Foto in der Galerie bleibt unberührt. Ein Recht braucht das nicht:
 * Gelesen wird nur, was gerade ausgewählt wurde.
 */
final class Bilder {
    private static final int KANTE = 2400;           // so groß nimmt die Seite Bilder ohnehin (importImage)
    private static final long PUNKTE = 60_000_000L;  // ab hier fast 240 MB, wenn das Bild ganz ausgepackt wird

    private Bilder() {
    }

    /** Beim Start: was vom letzten Mal übrig ist. Die Seite hat ihre eigene Kopie im Projekt. */
    static void aufraeumen(Context c) {
        File[] alt = new File(c.getNoBackupFilesDir(), "bilder").listFiles();
        if (alt == null) return;
        for (File d : alt) {
            File[] in = d.listFiles();
            if (in != null) for (File f : in) f.delete();
            d.delete();
        }
    }

    /** Muss dieses Bild umgewandelt werden? Liest nur den Anfang der Datei. */
    static boolean noetig(Context c, Uri u) {
        String t = c.getContentResolver().getType(u);
        if (t == null || !t.startsWith("image/")) return false;
        if (t.startsWith("image/hei")) return true;
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        try (InputStream in = c.getContentResolver().openInputStream(u)) {
            BitmapFactory.decodeStream(in, null, o);
        } catch (Exception e) {
            return false;
        }
        return (long) o.outWidth * o.outHeight > PUNKTE;
    }

    /** Nicht auf dem Faden der Oberfläche aufrufen. Klappt es nicht, bleibt es beim Original: Dann sagt es die Seite. */
    static Uri lesbar(Context c, Uri u) {
        ContentResolver r = c.getContentResolver();
        String name = "bild";
        long zeit = 0;
        try (Cursor q = r.query(u, null, null, null, null)) {
            if (q != null && q.moveToFirst()) {
                int n = q.getColumnIndex(OpenableColumns.DISPLAY_NAME), m = q.getColumnIndex("last_modified"), d = q.getColumnIndex("date_modified");
                if (n >= 0 && q.getString(n) != null) name = q.getString(n).replaceAll("\\.[^.]*$", "").replaceAll("[/\\\\\\p{Cntrl}]", "_");
                if (m >= 0) zeit = q.getLong(m);
                else if (d >= 0) zeit = q.getLong(d) * 1000;
            }
        } catch (Exception ignored) {
            // dann ohne Namen und Zeit
        }
        if (name.isEmpty() || name.length() > 80) name = "bild";
        try {
            Bitmap b = ImageDecoder.decodeBitmap(ImageDecoder.createSource(r, u), (dec, info, src) -> {
                Size s = info.getSize();
                float k = Math.min(1f, KANTE / (float) Math.max(s.getWidth(), s.getHeight()));
                dec.setTargetSize(Math.max(1, Math.round(s.getWidth() * k)), Math.max(1, Math.round(s.getHeight() * k)));
                dec.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            });
            File ordner = new File(c.getNoBackupFilesDir(), "bilder/" + Long.toString(System.nanoTime(), 36));
            if (!ordner.mkdirs()) return u;
            boolean klar = b.hasAlpha();
            File f = new File(ordner, name + (klar ? ".png" : ".jpg"));
            try (FileOutputStream o = new FileOutputStream(f)) {
                if (!b.compress(klar ? Bitmap.CompressFormat.PNG : Bitmap.CompressFormat.JPEG, 94, o)) return u;
            } finally {
                b.recycle();
            }
            if (zeit > 0) f.setLastModified(zeit);      // danach zählt die Regie die Bilder
            return Uri.fromFile(f);
        } catch (Exception | OutOfMemoryError e) {
            Log.w("Schnittplatz", "Bild umwandeln", e);
            return u;
        }
    }
}
