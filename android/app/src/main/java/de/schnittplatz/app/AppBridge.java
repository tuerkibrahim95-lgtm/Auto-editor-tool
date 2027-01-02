package de.schnittplatz.app;

import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONObject;

/**
 * Was die Seite von der App braucht (in JavaScript: SPAppNative, Gegenstück: web/app/bridge.js).
 * Aufrufe kommen auf einem eigenen Faden an; alles mit Oberfläche läuft über runOnUiThread.
 */
final class AppBridge {
    private final MainActivity activity;
    private final MediaSaver saver;
    private final SecretStore secrets;
    private final ClaudeClient claude = new ClaudeClient();

    AppBridge(MainActivity activity) {
        this.activity = activity;
        this.saver = new MediaSaver(activity.getContentResolver());
        this.secrets = new SecretStore(activity);
    }

    @JavascriptInterface
    public String info() {
        try {
            PackageInfo wv = WebView.getCurrentWebViewPackage();
            return new JSONObject()
                    .put("version", BuildConfig.VERSION_NAME)
                    .put("build", BuildConfig.VERSION_CODE)
                    .put("model", secrets.model())
                    .put("webview", wv == null ? "" : wv.versionName)
                    .toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    @JavascriptInterface
    public boolean hasKey() {
        return secrets.has();
    }

    /** Ist die App gerade zu sehen? Die Seite selbst hält sich beim Arbeiten auch bei gesperrtem Handy für sichtbar. */
    @JavascriptInterface
    public boolean vorn() {
        return activity.vorn();
    }

    /** Darf die App Benachrichtigungen zeigen? Sonst verspricht die Seite nicht, sich zu melden. */
    @JavascriptInterface
    public boolean meldet() {
        android.app.NotificationManager n = activity.getSystemService(android.app.NotificationManager.class);
        return n != null && n.areNotificationsEnabled();
    }

    @JavascriptInterface
    public void keepScreenOn(boolean on) {
        activity.runOnUiThread(() -> activity.keepScreenOn(on));
    }

    @JavascriptInterface
    public void immersive(boolean on) {
        activity.runOnUiThread(() -> activity.immersive(on));
    }

    /** Einfacher Weg: Die Seite reicht bis hinter die Systemleisten und bekommt deren Höhe über __spApp.rand. */
    @JavascriptInterface
    public void edge(boolean on) {
        activity.runOnUiThread(() -> activity.edge(on));
    }

    /** Uhr und Akku in der Statusleiste: dunkel, wenn das Bild dahinter hell ist. */
    @JavascriptInterface
    public void bars(boolean dark) {
        activity.runOnUiThread(() -> activity.bars(dark));
    }

    /**
     * Die Seite arbeitet oder ist fertig (web/app/hintergrund.js). state ist JSON:
     * {"on":true,"text":"Zuhören und mitschreiben","p":42,"ask":true} (p in Prozent, -1 ohne Angabe; ask: jetzt darf nach
     * der Erlaubnis für Benachrichtigungen gefragt werden) oder
     * {"on":false,"title":"Dein Video ist fertig","text":"Tippen zum Ansehen"} (title leer: kein Hinweis).
     */
    @JavascriptInterface
    public void work(String state) {
        final boolean on, ask;
        final String text, title;
        final int p;
        try {
            JSONObject o = new JSONObject(state == null ? "{}" : state);
            on = o.optBoolean("on", false);
            ask = o.optBoolean("ask", false);
            text = clip(o.optString("text", ""));
            title = clip(o.optString("title", ""));
            p = Math.max(-1, Math.min(100, o.optInt("p", -1)));
        } catch (Exception e) {
            return;
        }
        activity.runOnUiThread(() -> activity.work(on, text, p, title, text, ask));
    }

    /** Texte für die Benachrichtigung: eine Zeile, höchstens 120 Zeichen. */
    private static String clip(String s) {
        String t = s == null ? "" : s.replaceAll("\\s+", " ").trim();
        return t.length() > 120 ? t.substring(0, 119) + "…" : t;
    }

    @JavascriptInterface
    public String saveBegin(String name, String mime) {
        return saver.begin(name, mime);
    }

    @JavascriptInterface
    public boolean saveChunk(String id, String base64) {
        return saver.chunk(id, base64);
    }

    @JavascriptInterface
    public String saveEnd(String id, boolean ok) {
        return saver.end(id, ok);
    }

    /**
     * Teilt das zuletzt gesicherte Video über den Teilen-Dialog von Android (WhatsApp, Instagram, TikTok …).
     * Nur ein Video, das diese App selbst in Filme/Schnittplatz gesichert hat; die Leseberechtigung gilt nur für
     * diese eine Datei. Gibt false zurück, wenn noch keins gesichert ist.
     */
    @JavascriptInterface
    public boolean shareVideo(String title, String name) {
        saver.choose(name);
        return shareLast(title);
    }

    @JavascriptInterface
    public boolean shareLast(String title) {
        Uri uri = saver.lastVideo();
        if (uri == null) return false;
        String mime = saver.lastVideoMime();
        String label = title == null || title.isEmpty() ? "Video teilen" : title;
        activity.runOnUiThread(() -> {
            try {
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType(mime == null ? "video/mp4" : mime);
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.setClipData(ClipData.newRawUri("", uri));
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                Intent chooser = Intent.createChooser(send, label);
                chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                activity.startActivity(chooser);
            } catch (Exception e) {
                Log.w(MainActivity.TAG, "Teilen", e);
            }
        });
        return true;
    }

    @JavascriptInterface
    public void claude(String id, String payload) {
        String key = secrets.get();
        if (key == null) {
            activity.reply(id, result(false, "no_key"));
            return;
        }
        claude.request(id, key, secrets.model(), payload, r -> activity.reply(id, r));
    }

    @JavascriptInterface
    public void claudeCancel(String id) {
        claude.cancel(id);
    }

    @JavascriptInterface
    public void askKey(String id, String reason) {
        activity.runOnUiThread(() -> Settings.ask(activity, secrets, ok -> activity.reply(id, result(ok, ok ? "" : "declined"))));
    }

    @JavascriptInterface
    public void openSettings() {
        activity.runOnUiThread(() -> Settings.show(activity, secrets));
    }

    /** Hat das Handy eine Kamera, gibt es den Knopf „Jetzt filmen“ (Aufnahme). */
    @JavascriptInterface
    public boolean canFilm() {
        return activity.aufnahme().kann();
    }

    /** Wartet eine Aufnahme darauf, dass die Seite sie abholt? {"seit": Millisekunden} oder "" (Aufnahme.offen). */
    @JavascriptInterface
    public String recording() {
        return activity.aufnahme().offen();
    }

    /** Tastimpuls: „tipp“ zu einer Auswahl, „fertig“ oder „fehler“ zu einem Ergebnis. */
    @JavascriptInterface
    public void haptic(String kind) {
        activity.runOnUiThread(() -> activity.haptic(kind));
    }

    /** Die Seite wurde neu geladen (Ansicht abgestürzt): offene Vorgänge der alten Seite beenden. */
    void reset() {
        claude.cancelAll();
        saver.closeAll();
    }

    void close() {
        claude.shutdown();
        saver.closeAll();
    }

    private static JSONObject result(boolean ok, String code) {
        try {
            return new JSONObject().put("ok", ok).put("code", code);
        } catch (Exception e) {
            return new JSONObject();
        }
    }
}
