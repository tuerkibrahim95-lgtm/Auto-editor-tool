package de.schnittplatz.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Schnittplatz als App: eine WebView zeigt den Schnittplatz aus den Assets der App.
 * Alles läuft auf dem Gerät; ins Netz geht nur, wer Claude mit eigenem Schlüssel nutzt.
 */
public final class MainActivity extends Activity {
    static final String TAG = "Schnittplatz";
    /** Für App-Inhalte reservierte Adresse (wie bei WebViewAssetLoader); sie geht nie ins Netz. */
    static final String HOST = "appassets.androidplatform.net";
    static final String START = "https://" + HOST + "/assets/www/index.html";
    static final int BG = 0xFF151617;
    private static final int PICK = 7301;
    private static final int MIN_WEBVIEW = 110;

    private FrameLayout root;
    private WebView web;
    private AssetServer assets;
    private AppBridge bridge;
    private ValueCallback<Uri[]> pickCallback;
    private Object backCallback;
    /** Zeitpunkte der letzten Abstürze der Ansicht: nach dem dritten in einer Minute wird nicht mehr neu geladen. */
    private final long[] gone = new long[2];

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        assets = new AssetServer(this);
        bridge = new AppBridge(this);
        root = new FrameLayout(this);
        root.setBackgroundColor(BG);
        setContentView(root);
        edgeToEdge();
        PackageInfo wv = WebView.getCurrentWebViewPackage();
        if (wv == null) {
            new AlertDialog.Builder(this, R.style.Theme_Schnittplatz_Dialog)
                    .setMessage(R.string.webview_missing)
                    .setPositiveButton(R.string.close, (d, w) -> finish())
                    .setOnCancelListener(d -> finish())
                    .show();
            return;
        }
        createWebView();
        registerBack();
        checkWebViewVersion(wv);
    }

    /** Inhalt bis unter die Systemleisten, Abstand per Insets (ab Android 15 ohnehin Pflicht). */
    private void edgeToEdge() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.setSystemBarsAppearance(0, WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
            }
        }
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets ime = insets.getInsets(WindowInsets.Type.ime());
                v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
                return WindowInsets.CONSUMED;
            }
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void createWebView() {
        web = new WebView(this);
        web.setBackgroundColor(BG);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= 33) s.setAlgorithmicDarkeningAllowed(false); // Farben nie verfälschen
        s.setUserAgentString(s.getUserAgentString() + " Schnittplatz/" + BuildConfig.VERSION_NAME);
        // Export und Mitschreiben laufen weiter, wenn die App kurz im Hintergrund ist: Die Ansicht behält ihren Rang,
        // sonst stuft Android sie herab und räumt sie bei knappem Speicher als Erstes ab.
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        web.addJavascriptInterface(bridge, "SPAppNative");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.loadUrl(START);
    }

    private void checkWebViewVersion(PackageInfo wv) {
        int major = 0;
        try {
            major = Integer.parseInt(wv.versionName.split("\\.")[0]);
        } catch (Exception ignored) {
            // unbekanntes Format: nicht meckern
        }
        if (major <= 0 || major >= MIN_WEBVIEW) return;
        final String pkg = wv.packageName;
        new AlertDialog.Builder(this, R.style.Theme_Schnittplatz_Dialog)
                .setMessage(getString(R.string.webview_old, wv.versionName))
                .setPositiveButton(R.string.update, (d, w) -> openExternal(Uri.parse("market://details?id=" + pkg)))
                .setNegativeButton(R.string.later, null)
                .show();
    }

    private final class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            WebResourceResponse r = assets.handle(u);
            if (r != null) return r;
            // Die Seite selbst geht nie ins Netz: Schriften, Modell und Laufzeit liegen in der App, Claude läuft über ClaudeClient.
            String scheme = u == null ? null : u.getScheme();
            if ("http".equals(scheme) || "https".equals(scheme)) {
                Log.w(TAG, "Anfrage ins Netz abgelehnt: " + u.getHost());
                return AssetServer.blocked();
            }
            return null;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (HOST.equals(u.getHost())) return false;
            openExternal(u);
            return true;
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            Log.w(TAG, "Ansicht beendet, abgestürzt: " + detail.didCrash());
            if (view == web) {
                root.removeView(web);
                web.destroy();
                web = null;
                // Was die alte Seite offen hatte, gibt es nicht mehr: Dateiauswahl, halb gesicherte Dateien, Anfragen an Claude
                if (pickCallback != null) {
                    pickCallback.onReceiveValue(null);
                    pickCallback = null;
                }
                bridge.reset();
                keepScreenOn(false);
                immersive(false);
                long now = SystemClock.elapsedRealtime();
                boolean loop = gone[0] != 0 && now - gone[0] < 60000;
                gone[0] = gone[1];
                gone[1] = now;
                if (loop && !isFinishing() && !isDestroyed()) {
                    new AlertDialog.Builder(MainActivity.this, R.style.Theme_Schnittplatz_Dialog)
                            .setMessage(R.string.renderer_loop)
                            .setPositiveButton(R.string.close, (d, w) -> finish())
                            .setOnCancelListener(d -> finish())
                            .show();
                    return true;
                }
                Toast.makeText(MainActivity.this, detail.didCrash() ? R.string.renderer_crash : R.string.renderer_memory, Toast.LENGTH_LONG).show();
                createWebView();
            }
            return true;
        }
    }

    private final class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (pickCallback != null) pickCallback.onReceiveValue(null);
            pickCallback = callback;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            String[] types = mimeTypes(params.getAcceptTypes());
            if (types.length == 1) {
                i.setType(types[0]);
            } else {
                i.setType("*/*");
                if (types.length > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, types);
            }
            try {
                startActivityForResult(i, PICK);
            } catch (ActivityNotFoundException e) {
                pickCallback = null;
                callback.onReceiveValue(null);
            }
            return true;
        }

        @Override
        public void onPermissionRequest(PermissionRequest request) {
            request.deny(); // Kamera und Mikrofon braucht der Schnittplatz nicht
        }

        @Override
        public boolean onConsoleMessage(ConsoleMessage m) {
            if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                Log.w(TAG, m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
            }
            return true;
        }
    }

    /** accept-Angabe der Seite ("video/*,.srt,…") in MIME-Typen für die Dateiauswahl übersetzen. */
    static String[] mimeTypes(String[] accept) {
        Set<String> out = new LinkedHashSet<>();
        if (accept != null) {
            for (String raw : accept) {
                if (raw == null) continue;
                for (String part : raw.split(",")) {
                    String t = part.trim().toLowerCase(Locale.ROOT);
                    if (t.isEmpty()) continue;
                    if (t.contains("/")) {
                        out.add(t);
                        continue;
                    }
                    switch (t) {
                        case ".mp4": case ".m4v": out.add("video/mp4"); break;
                        case ".mov": out.add("video/quicktime"); break;
                        case ".webm": out.add("video/webm"); break;
                        case ".mkv": out.add("video/x-matroska"); break;
                        case ".mp3": out.add("audio/mpeg"); break;
                        case ".wav": out.add("audio/wav"); out.add("audio/x-wav"); break;
                        case ".m4a": out.add("audio/mp4"); break;
                        case ".json": out.add("application/json"); break;
                        case ".txt": out.add("text/plain"); break;
                        case ".vtt": out.add("text/vtt"); break;
                        case ".png": out.add("image/png"); break;
                        case ".jpg": case ".jpeg": out.add("image/jpeg"); break;
                        case ".srt": out.add("application/x-subrip"); out.add("text/plain"); out.add("application/octet-stream"); break;
                        default: out.add("application/octet-stream"); // z. B. .cube: hat keinen festen Typ
                    }
                }
            }
        }
        return out.toArray(new String[0]);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode != PICK) {
            super.onActivityResult(requestCode, resultCode, data);
            return;
        }
        ValueCallback<Uri[]> cb = pickCallback;
        pickCallback = null;
        if (cb == null) return;
        Uri[] out = null;
        if (resultCode == RESULT_OK && data != null) {
            ArrayList<Uri> list = new ArrayList<>();
            ClipData clip = data.getClipData();
            if (clip != null) {
                for (int k = 0; k < clip.getItemCount(); k++) {
                    Uri u = clip.getItemAt(k).getUri();
                    if (u != null) list.add(u);
                }
            }
            if (list.isEmpty() && data.getData() != null) list.add(data.getData());
            if (!list.isEmpty()) out = list.toArray(new Uri[0]);
        }
        cb.onReceiveValue(out);
    }

    /* ---------- Zurück: erst Menü, Dialog oder Vollbild schließen, sonst App in den Hintergrund ---------- */

    private void registerBack() {
        if (Build.VERSION.SDK_INT >= 33) {
            OnBackInvokedCallback cb = this::handleBack;
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, cb);
            backCallback = cb;
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        handleBack();
    }

    private void handleBack() {
        if (web == null) {
            moveTaskToBack(true);
            return;
        }
        web.evaluateJavascript("(function(){try{return !!(window.__spApp&&window.__spApp.back());}catch(e){return false;}})()",
                r -> {
                    if (!"true".equals(r)) moveTaskToBack(true);
                });
    }

    /* ---------- für die Brücke ---------- */

    /** Vollbild der Vorschau: Systemleisten aus (wischen holt sie kurz zurück) oder wieder an. */
    @SuppressWarnings("deprecation")
    void immersive(boolean on) {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            if (on) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.systemBars());
            } else {
                c.show(WindowInsets.Type.systemBars());
            }
            return;
        }
        getWindow().getDecorView().setSystemUiVisibility(on
                ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                : View.SYSTEM_UI_FLAG_VISIBLE);
    }

    void keepScreenOn(boolean on) {
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    /** Antwort auf einen Aufruf der Seite zustellen (Seite wartet auf __spApp.done). */
    void reply(String id, JSONObject result) {
        final String js = "window.__spApp&&window.__spApp.done(" + JSONObject.quote(id) + "," + result + ")";
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript(js, null);
        });
    }

    void runJs(String js) {
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript(js, null);
        });
    }

    void openExternal(Uri u) {
        String scheme = u.getScheme();
        if (!"https".equals(scheme) && !"http".equals(scheme) && !"market".equals(scheme) && !"mailto".equals(scheme)) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (ActivityNotFoundException ignored) {
            // kein Programm dafür: nichts tun
        }
    }

    @Override
    protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= 33 && backCallback != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback((OnBackInvokedCallback) backCallback);
        }
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        bridge.close();
        super.onDestroy();
    }
}
