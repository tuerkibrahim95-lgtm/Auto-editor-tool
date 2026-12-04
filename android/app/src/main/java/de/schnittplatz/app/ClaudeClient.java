package de.schnittplatz.app;

import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Fragt Claude über die Messages API (api.anthropic.com) mit dem eigenen Schlüssel.
 * Gesendet werden nur der Text, den die Seite baut (Transkript mit Wortnummern), und ggf. verkleinerte Bilder.
 * Antwort an die Seite: {ok:true, text} oder {ok:false, code, message}. Die Codes kennt die Seite.
 */
final class ClaudeClient {
    interface Done {
        void done(JSONObject result);
    }

    private static final String API = "https://api.anthropic.com/v1/messages";
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private final Map<String, HttpURLConnection> live = new ConcurrentHashMap<>();
    private final Set<String> cancelled = ConcurrentHashMap.newKeySet();
    private final Set<String> waiting = ConcurrentHashMap.newKeySet();

    void request(String id, String key, String model, String payload, Done done) {
        waiting.add(id);
        pool.execute(() -> {
            JSONObject r;
            try {
                r = run(id, key, model, payload);
            } finally {
                waiting.remove(id);
                cancelled.remove(id);
            }
            done.done(r);
        });
    }

    void cancel(String id) {
        if (!waiting.contains(id)) return; // schon beantwortet: nichts merken
        cancelled.add(id);
        HttpURLConnection c = live.remove(id);
        if (c != null) pool.execute(c::disconnect);
    }

    void cancelAll() {
        for (String id : waiting) cancel(id);
    }

    void shutdown() {
        cancelAll();
        pool.shutdownNow();
    }

    private JSONObject run(String id, String key, String model, String payload) {
        HttpURLConnection c = null;
        try {
            JSONObject in = new JSONObject(payload);
            JSONArray content = new JSONArray();
            JSONArray images = in.optJSONArray("images");
            if (images != null) {
                for (int i = 0; i < images.length() && i < 12; i++) {
                    JSONObject im = images.getJSONObject(i);
                    content.put(new JSONObject()
                            .put("type", "image")
                            .put("source", new JSONObject()
                                    .put("type", "base64")
                                    .put("media_type", im.optString("media_type", "image/jpeg"))
                                    .put("data", im.getString("data"))));
                }
            }
            content.put(new JSONObject().put("type", "text").put("text", in.getString("prompt")));
            JSONObject req = new JSONObject()
                    .put("model", model)
                    .put("max_tokens", 8192) // Obergrenze, nicht Verbrauch: Die Regie nennt bei langen Videos bis zu 400 Stellen
                    .put("messages", new JSONArray().put(new JSONObject().put("role", "user").put("content", content)));
            byte[] body = req.toString().getBytes(StandardCharsets.UTF_8);

            if (cancelled.contains(id)) return fail("cancelled", "");
            c = (HttpURLConnection) new URL(API).openConnection();
            live.put(id, c);
            if (cancelled.contains(id)) return fail("cancelled", ""); // Abbruch kam genau dazwischen
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setConnectTimeout(20000);
            c.setReadTimeout(180000);
            c.setRequestProperty("content-type", "application/json");
            c.setRequestProperty("x-api-key", key);
            c.setRequestProperty("anthropic-version", "2023-06-01");
            c.setFixedLengthStreamingMode(body.length);
            try (OutputStream o = c.getOutputStream()) {
                o.write(body);
            }
            int status = c.getResponseCode();
            String text = read(status >= 400 ? c.getErrorStream() : c.getInputStream());
            if (status == 200) {
                JSONObject r = new JSONObject(text);
                StringBuilder sb = new StringBuilder();
                JSONArray parts = r.optJSONArray("content");
                if (parts != null) {
                    for (int i = 0; i < parts.length(); i++) {
                        JSONObject p = parts.optJSONObject(i);
                        if (p != null && "text".equals(p.optString("type"))) sb.append(p.optString("text"));
                    }
                }
                if ("refusal".equals(r.optString("stop_reason")) || sb.length() == 0) return fail("refused", "");
                return new JSONObject().put("ok", true).put("text", sb.toString());
            }
            String message = "", type = "";
            try {
                JSONObject error = new JSONObject(text).getJSONObject("error");
                message = error.optString("message");
                type = error.optString("type");
            } catch (Exception ignored) {
                // keine JSON-Antwort
            }
            String code = code(status, type, message);
            Log.w(MainActivity.TAG, "Claude: HTTP " + status + " " + type + " " + message);
            return fail(code, message);
        } catch (Exception e) {
            boolean stopped = cancelled.contains(id);
            if (!stopped) Log.w(MainActivity.TAG, "Claude", e);
            return fail(stopped ? "cancelled" : "upstream_error", String.valueOf(e.getMessage()));
        } finally {
            live.remove(id);
            if (c != null) c.disconnect();
        }
    }

    /** Fehler der API auf die Meldungen der Seite abbilden (MSG in der Seite, ergänzt in tools/prepare_assets.py). */
    static String code(int status, String type, String message) {
        String low = message == null ? "" : message.toLowerCase(Locale.ROOT);
        if (status == 401 || "authentication_error".equals(type)) return "bad_key";
        if (status == 402 || "billing_error".equals(type) || low.contains("credit balance") || low.contains("billing")) return "no_credit";
        if (status == 404 || "not_found_error".equals(type) || low.startsWith("model:")) return "bad_model";
        if (status == 403) return "bad_key"; // Schlüssel darf das nicht (z. B. eingeschränkter Arbeitsbereich)
        if (status == 429 || status == 529 || "rate_limit_error".equals(type) || "overloaded_error".equals(type)) return "rate_limited";
        return "upstream_error";
    }

    private static JSONObject fail(String code, String message) {
        try {
            return new JSONObject().put("ok", false).put("code", code).put("message", message);
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private static String read(InputStream in) throws IOException {
        if (in == null) return "";
        try (InputStream s = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = s.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString("UTF-8");
        }
    }
}
