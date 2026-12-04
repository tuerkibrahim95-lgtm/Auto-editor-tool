package de.schnittplatz.app;

import android.content.Context;
import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Liefert die Inhalte der App (assets/www/…) unter https://appassets.androidplatform.net/assets/www/…
 * Eine echte https-Adresse gibt der Seite alles, was sie braucht: sicherer Kontext, Arbeiter, IndexedDB.
 * Das Sprachmodell liegt im Asset Pack "model"; Android legt es mit den übrigen Assets zusammen.
 */
final class AssetServer {
    private static final String PREFIX = "/assets/";
    /**
     * Was die Seite laden und wohin sie sich verbinden darf: nur die App selbst. Das gilt auch für Wege, die nicht über
     * shouldInterceptRequest laufen (WebSocket, WebRTC). Inline-Skripte, Arbeiter aus blob: und WebAssembly braucht die Seite.
     * tools/smoke/smoke.mjs liest diese Zeile und prüft die Seite in Chrome mit derselben Regel.
     */
    static final String CSP = "default-src 'self' blob: data: 'unsafe-inline' 'unsafe-eval'; connect-src 'self' blob: data:; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'";
    private final AssetManager assets;

    AssetServer(Context context) {
        assets = context.getAssets();
    }

    WebResourceResponse handle(Uri url) {
        if (url == null || !"https".equals(url.getScheme()) || !MainActivity.HOST.equals(url.getHost())) return null;
        String path = url.getPath();
        if (path == null || !path.startsWith(PREFIX + "www/")) return error(404, "Not Found");
        String rel = path.substring(PREFIX.length());
        if (rel.contains("..") || rel.endsWith("/")) return error(404, "Not Found");
        try {
            InputStream in = assets.open(rel, AssetManager.ACCESS_STREAMING);
            String mime = mime(rel);
            boolean text = mime.startsWith("text/") || mime.equals("application/json");
            WebResourceResponse r = new WebResourceResponse(mime, text ? "utf-8" : null, in);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            headers.put("X-Content-Type-Options", "nosniff");
            if (mime.equals("text/html")) headers.put("Content-Security-Policy", CSP);
            r.setResponseHeaders(headers);
            return r;
        } catch (IOException e) {
            return error(404, "Not Found");
        }
    }

    /** Antwort auf alles, was nicht aus der App kommt. */
    static WebResourceResponse blocked() {
        return error(403, "Forbidden");
    }

    private static WebResourceResponse error(int code, String reason) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        return new WebResourceResponse("text/plain", "utf-8", code, reason, headers, new ByteArrayInputStream(new byte[0]));
    }

    static String mime(String name) {
        String n = name.toLowerCase(Locale.ROOT);
        int dot = n.lastIndexOf('.');
        String ext = dot < 0 ? "" : n.substring(dot + 1);
        switch (ext) {
            case "html": return "text/html";
            case "js": case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "txt": case "md": return "text/plain";
            case "wasm": return "application/wasm";
            case "woff2": return "font/woff2";
            case "woff": return "font/woff";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "webp": return "image/webp";
            case "mp4": return "video/mp4";
            default: return "application/octet-stream";
        }
    }
}
