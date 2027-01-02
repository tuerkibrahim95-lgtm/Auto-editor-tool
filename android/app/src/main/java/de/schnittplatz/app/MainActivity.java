package de.schnittplatz.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.HapticFeedbackConstants;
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
    private static final int ASK_NOTIFY = 7302;
    private static final int FILMEN = 7303;
    private static final int MIN_WEBVIEW = 110;
    private static final String PREFS = "app";
    private static final String ASKED_NOTIFY = "nach_benachrichtigungen_gefragt";
    private static final String EDGE = "bis_zum_rand";

    private FrameLayout root;
    private WorkWebView web;
    /** Die App ist zu sehen (zwischen onStart und onStop). Nur dann braucht es keinen Hinweis, dass sie fertig ist. */
    private volatile boolean visible;

    /** Für die Seite: Beim Arbeiten hält WorkWebView sie „sichtbar“, auch wenn das Handy gesperrt ist. Hier steht die Wahrheit. */
    boolean vorn() {
        return visible;
    }
    /** Die Seite arbeitet (Automatik, Mitschreiben, Video berechnen): siehe work(). */
    private boolean working;
    /** Android hat den Dienst abgelehnt (Start aus dem Hintergrund, Zeit für heute aufgebraucht): erst wieder versuchen, wenn die App vorn ist. */
    private boolean serviceDenied;
    private AssetServer assets;
    private AppBridge bridge;
    private Aufnahme aufnahme;
    private ValueCallback<Uri[]> pickCallback;
    private Object backCallback;
    /** Die Seite reicht bis hinter Statusleiste und Knopfleiste (einfacher Weg). Sonst hält die App dort Abstand. */
    private boolean edge;
    /** Zeitpunkte der letzten Abstürze der Ansicht: nach dem dritten in einer Minute wird nicht mehr neu geladen. */
    private final long[] gone = new long[2];

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        assets = new AssetServer(this);
        aufnahme = new Aufnahme(this);
        // Ohne gemerkten Zustand beginnt die App neu: Auf eine Antwort der Kamera braucht dann niemand mehr zu warten
        if (state == null) {
            aufnahme.aufraeumen();
            Bilder.aufraeumen(this);
        }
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

    /**
     * Inhalt bis unter die Systemleisten, Abstand per Insets (ab Android 15 ohnehin Pflicht). Im einfachen Weg füllt das
     * Bild den ganzen Bildschirm: Dann bekommt die Seite die ganze Fläche und erfährt, wie hoch die Leisten sind
     * (rand), damit kein Knopf darunter liegt. Die Tastatur schiebt die Seite immer hoch. Unter Android 10 bleibt es
     * beim Abstand.
     */
    @SuppressWarnings("deprecation")
    private void edgeToEdge() {
        if (Build.VERSION.SDK_INT >= 30) {
            edge = getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean(EDGE, true);
            getWindow().setDecorFitsSystemWindows(false);
            // Hinter den Leisten steht der Grund der App (Profi-Werkzeuge) oder das Bild (einfacher Weg)
            getWindow().setStatusBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarContrastEnforced(false);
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
                boolean keyboard = ime.bottom > bars.bottom;
                if (edge) v.setPadding(bars.left, 0, bars.right, keyboard ? ime.bottom : 0);
                else v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
                margins(edge ? bars.top : 0, edge && !keyboard ? bars.bottom : 0);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
    }

    /** Sagt der Seite, wie viel oben und unten hinter den Systemleisten liegt (in ihren Punkten). */
    private void margins(int top, int bottom) {
        if (web == null) return;
        float d = getResources().getDisplayMetrics().density;
        web.evaluateJavascript(String.format(Locale.ROOT, "window.__spApp&&window.__spApp.rand&&window.__spApp.rand(%.2f,%.2f)", top / d, bottom / d), null);
    }

    /** Die Seite wechselt zwischen einfachem Weg (bis zum Rand) und Profi-Werkzeugen (mit Abstand). */
    void edge(boolean on) {
        if (Build.VERSION.SDK_INT < 30) return;
        if (edge != on) getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean(EDGE, on).apply();
        edge = on;
        root.requestApplyInsets();
    }

    /** Uhr und Akku dunkel zeichnen, wenn das Bild dahinter hell ist. */
    void bars(boolean dark) {
        if (Build.VERSION.SDK_INT < 30) return;
        WindowInsetsController c = getWindow().getInsetsController();
        if (c == null) return;
        int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS;
        c.setSystemBarsAppearance(dark ? light : 0, light);
    }

    /**
     * Ansicht, die für die Seite sichtbar bleibt, solange gearbeitet wird (docs/ABNAHME.md, G1).
     * Verschwindet das Fenster (App gewechselt, Handy gesperrt), gilt eine Seite sonst als verdeckt: Ihre Zeitgeber
     * laufen dann höchstens einmal je Sekunde, und Bildtakt gibt es keinen mehr. Während der Arbeit erfährt die Seite
     * davon nichts; danach bekommt sie den wahren Stand nachgereicht.
     */
    static final class WorkWebView extends WebView {
        private boolean hold;
        private int real = View.VISIBLE;

        WorkWebView(Context c) {
            super(c);
        }

        void hold(boolean on) {
            if (hold == on) return;
            hold = on;
            if (!on && real != View.VISIBLE) super.onWindowVisibilityChanged(real);
        }

        @Override
        protected void onWindowVisibilityChanged(int visibility) {
            real = visibility;
            if (hold && visibility != View.VISIBLE) return;
            super.onWindowVisibilityChanged(visibility);
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    /** Tastimpuls über die Ansicht: braucht keine Berechtigung und schweigt, wenn „Berührungsfeedback“ am Handy aus ist. */
    void haptic(String kind) {
        if (web == null) return;
        int c = HapticFeedbackConstants.CONTEXT_CLICK;
        if ("fertig".equals(kind)) c = Build.VERSION.SDK_INT >= 30 ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.LONG_PRESS;
        else if ("fehler".equals(kind)) c = Build.VERSION.SDK_INT >= 30 ? HapticFeedbackConstants.REJECT : HapticFeedbackConstants.LONG_PRESS;
        web.performHapticFeedback(c);
    }

    private void createWebView() {
        web = new WorkWebView(this);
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
        // Export und Mitschreiben laufen weiter, wenn die App im Hintergrund ist: Die Ansicht behält ihren Rang,
        // sonst stuft Android sie herab und räumt sie bei knappem Speicher als Erstes ab. Dazu work() und WorkService.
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
                // Mit der Ansicht ist auch die Arbeit weg: Dienst und Benachrichtigung enden, sonst liefen sie ins Leere
                boolean lost = working;
                working = false;
                WorkService.stop(MainActivity.this);
                if (lost && !visible) WorkService.done(MainActivity.this, getString(R.string.work_lost_title), getString(R.string.work_lost_text));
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
            pickCallback = null;
            String[] types = mimeTypes(params.getAcceptTypes());
            // Die Seite holt sich eine Aufnahme ab, die auf sie wartet (siehe onActivityResult): ohne Auswahl
            if (types.length == 1 && Aufnahme.NEHMEN.equals(types[0])) {
                final Uri u = aufnahme.nehmen();
                view.post(() -> callback.onReceiveValue(u == null ? null : new Uri[] {u}));
                return true;
            }
            pickCallback = callback;
            // „Jetzt filmen“: Die Seite verlangt eine Aufnahme statt einer Datei (<input capture>)
            if (params.isCaptureEnabled()) {
                filmen();
                return true;
            }
            Intent i = new Intent(Intent.ACTION_GET_CONTENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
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
            request.deny(); // Kamera und Mikrofon bekommt die Seite nicht: Gefilmt wird in der Kamera-App des Handys (Aufnahme)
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

    /* ---------- „Jetzt filmen“ (docs/ABNAHME.md, E13) ---------- */

    Aufnahme aufnahme() {
        return aufnahme;
    }

    /** Die Kamera-App öffnen. Die Antwort kommt in onActivityResult an. */
    private void filmen() {
        try {
            startActivityForResult(aufnahme.oeffnen(), FILMEN);
        } catch (ActivityNotFoundException | SecurityException e) {
            Log.w(TAG, "Keine Kamera-App", e);
            aufnahme.zurueck(false, null, u -> { });       // den leeren Eintrag wieder wegnehmen
            ValueCallback<Uri[]> cb = pickCallback;
            pickCallback = null;
            if (cb != null) cb.onReceiveValue(null);
            runJs("window.__spApp&&window.__spApp.keineKamera()");
        }
    }

    /**
     * Die Kamera ist zu. Wartet die Seite von vorhin noch, bekommt sie die Aufnahme wie eine ausgewählte Datei. Sonst (Android
     * hat die App oder die Ansicht beim Filmen beendet, oder jemand hat nach dem Aufnehmen Zurück statt des Hakens getippt)
     * wartet die Aufnahme, und der Startbildschirm bietet sie an.
     */
    private void gefilmt(boolean ok, Intent data) {
        final ValueCallback<Uri[]> cb = pickCallback;
        aufnahme.zurueck(ok, data, u -> {
            boolean da = cb != null && cb == pickCallback;
            if (da) {
                pickCallback = null;
                cb.onReceiveValue(ok && u != null ? new Uri[] {u} : null);
            }
            if (u == null) return;
            if (ok && da) {
                aufnahme.vergessen();
            } else {
                aufnahme.merken(u);
                runJs("window.__spApp&&window.__spApp.aufnahme()");
            }
        });
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILMEN) {
            gefilmt(resultCode == RESULT_OK, data);
            return;
        }
        if (requestCode != PICK) {
            super.onActivityResult(requestCode, resultCode, data);
            return;
        }
        ValueCallback<Uri[]> cb = pickCallback;
        pickCallback = null;
        if (cb == null) {
            // Android hat die App beendet, während die Auswahl offen war: Die Seite weiß von nichts mehr. Dann wenigstens sagen, woran es liegt
            if (resultCode == RESULT_OK) Toast.makeText(this, R.string.pick_lost, Toast.LENGTH_LONG).show();
            return;
        }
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
        if (out == null) {
            cb.onReceiveValue(null);
            return;
        }
        // HEIC und sehr große Fotos wandelt Android um, bevor die Seite sie bekommt (Bilder.java). Das dauert, darum daneben
        final Uri[] wahl = out;
        new Thread(() -> {
            boolean sagen = false;
            for (int k = 0; k < wahl.length; k++) {
                try {
                    if (!Bilder.noetig(this, wahl[k])) continue;
                    // Die Seite weiß sonst nichts davon: „Los geht’s“ wartet, solange etwas geladen wird
                    if (!sagen) runOnUiThread(() -> runJs("window.SP&&SP.emit('import',{id:'wandeln',name:'Bilder',step:'Bild lesen',p:0.2})"));
                    sagen = true;
                    wahl[k] = Bilder.lesbar(this, wahl[k]);
                } catch (RuntimeException e) {
                    Log.w(TAG, "Auswahl", e);      // dann bekommt die Seite das Original
                }
            }
            final boolean gesagt = sagen;
            runOnUiThread(() -> {
                cb.onReceiveValue(wahl);
                // erst danach: Bis die Seite die Dateien selbst liest, vergeht ein Augenblick
                if (gesagt && root != null) root.postDelayed(() -> runJs("window.SP&&SP.emit('import',{id:'wandeln',done:true})"), 600);
            });
        }, "Auswahl").start();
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

    /* ---------- Arbeiten im Hintergrund (docs/ABNAHME.md, G1 bis G5) ---------- */

    /**
     * Die Seite meldet, dass sie arbeitet (on) oder fertig ist. Solange sie arbeitet, hält ein Vordergrunddienst die App
     * am Leben und den Prozessor wach, und die Ansicht bleibt für die Seite sichtbar. Wird sie im Hintergrund fertig,
     * sagt ein Hinweis Bescheid (doneTitle leer: kein Hinweis). ask: Jetzt darf nach der Erlaubnis für
     * Benachrichtigungen gefragt werden (einmal je Installation).
     */
    void work(boolean on, String text, int percent, String doneTitle, String doneText, boolean ask) {
        if (on) {
            boolean first = !working;
            working = true;
            if (web != null) web.hold(true);
            if (first) serviceDenied = false;
            // Im Hintergrund lässt Android den Start nicht zu: Dann läuft die Seite wie bisher weiter, nur ohne Schutz
            if (!serviceDenied) serviceDenied = !WorkService.show(this, text, percent);
            if (first) WorkService.clearDone(this);
            // Nach der Erlaubnis für Benachrichtigungen fragt die App erst bei „Los geht’s“, nicht schon beim Lesen des Videos
            if (ask) askNotify();
            return;
        }
        if (!working) return;
        working = false;
        WorkService.stop(this);
        if (web != null) web.hold(false);
        if (!visible && doneTitle != null && !doneTitle.isEmpty()) WorkService.done(this, doneTitle, doneText == null ? "" : doneText);
    }

    /** Ab Android 13 zeigt Android Benachrichtigungen nur mit Erlaubnis. Einmal fragen, wenn zum ersten Mal gearbeitet wird. */
    private void askNotify() {
        if (Build.VERSION.SDK_INT < 33 || !visible) return;
        if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return;
        android.content.SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (prefs.getBoolean(ASKED_NOTIFY, false)) return;
        prefs.edit().putBoolean(ASKED_NOTIFY, true).apply();
        requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, ASK_NOTIFY);
    }

    /** Einstellungen von Android für die Benachrichtigungen dieser App (aus dem Zahnrad, wenn sie abgelehnt wurden). */
    void openNotifySettings() {
        try {
            startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName()));
        } catch (ActivityNotFoundException ignored) {
            // kein solcher Bildschirm auf diesem Gerät: nichts tun
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        visible = true;
        WorkService.clearDone(this);
        if (working && serviceDenied) serviceDenied = !WorkService.show(this, "", -1);
    }

    @Override
    protected void onStop() {
        visible = false;
        super.onStop();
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
        working = false;
        WorkService.stop(this);
        bridge.close();
        super.onDestroy();
    }
}
