package de.schnittplatz.app;

import android.content.pm.PackageInfo;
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

    @JavascriptInterface
    public void keepScreenOn(boolean on) {
        activity.runOnUiThread(() -> activity.keepScreenOn(on));
    }

    @JavascriptInterface
    public void immersive(boolean on) {
        activity.runOnUiThread(() -> activity.immersive(on));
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
