package de.schnittplatz.app;

import android.app.AlertDialog;
import android.graphics.Typeface;
import android.net.Uri;
import android.text.InputType;
import android.util.TypedValue;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/** Einstellungen der App (Zahnrad oben in der Seite) und die Frage nach dem Claude-Schlüssel. */
final class Settings {
    interface Answer {
        void done(boolean ok);
    }

    static final String[][] MODELS = {
            {"claude-sonnet-5-5", "Sonnet 5.5: ausgewogen (empfohlen)"},
            {"claude-opus-5-5", "Opus 5.5: gründlicher, teurer"},
            {"claude-haiku-5-5", "Haiku 5.5: schnell und günstig"},
    };
    private static final String KEYS_URL = "https://console.anthropic.com/settings/keys";

    private Settings() {
    }

    static void show(MainActivity a, SecretStore s) {
        open(a, s, false, null);
    }

    static void ask(MainActivity a, SecretStore s, Answer answer) {
        open(a, s, true, answer);
    }

    private static void open(MainActivity a, SecretStore s, boolean asking, Answer answer) {
        if (a.isFinishing() || a.isDestroyed()) { // App wird gerade geschlossen: kein Fenster mehr öffnen
            if (answer != null) answer.done(false);
            return;
        }
        final float dp = a.getResources().getDisplayMetrics().density;
        final int pad = Math.round(22 * dp);
        LinearLayout box = new LinearLayout(a);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(pad, Math.round(6 * dp), pad, Math.round(4 * dp));
        ScrollView scroll = new ScrollView(a);
        scroll.addView(box);

        // Zuerst, was Leute hier suchen (Benachrichtigungen, Impressum, Datenschutz); dann Claude, das freiwillig ist; zuletzt das Prüfen
        final LinearLayout claude = new LinearLayout(a), pruefen = new LinearLayout(a);
        claude.setOrientation(LinearLayout.VERTICAL);
        pruefen.setOrientation(LinearLayout.VERTICAL);
        claude.addView(text(a, a.getString(asking ? R.string.claude_ask_intro : R.string.claude_intro), 14, false));

        final EditText key = new EditText(a);
        key.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        key.setSingleLine(true);
        key.setHint(s.has() ? R.string.key_hint_saved : R.string.key_hint);
        claude.addView(key);

        claude.addView(text(a, a.getString(R.string.model_label), 13, true));
        final RadioGroup models = new RadioGroup(a);
        String current = s.model();
        for (String[] m : MODELS) {
            RadioButton b = new RadioButton(a);
            b.setId(View.generateViewId());
            b.setText(m[1]);
            b.setTag(m[0]);
            models.addView(b);
            if (m[0].equals(current)) models.check(b.getId());
        }
        claude.addView(models);

        Button get = flat(a, a.getString(R.string.key_get));
        get.setOnClickListener(v -> a.openExternal(Uri.parse(KEYS_URL)));
        claude.addView(get);

        final AlertDialog[] holder = new AlertDialog[1];
        if (!asking) {
            if (s.has()) {
                Button del = flat(a, a.getString(R.string.key_delete));
                del.setOnClickListener(v -> {
                    s.clear();
                    tellKey(a, false);
                    key.setHint(R.string.key_hint);
                    del.setVisibility(View.GONE);
                    Toast.makeText(a, R.string.key_deleted, Toast.LENGTH_SHORT).show();
                });
                claude.addView(del);
            }
            // Benachrichtigungen abgelehnt (ab Android 13 fragt die App einmal): Hier geht es zu den Einstellungen von Android.
            // Ohne sie rechnet die App im Hintergrund trotzdem weiter, zeigt aber weder Fortschritt noch „Dein Video ist fertig“.
            if (android.os.Build.VERSION.SDK_INT >= 33
                    && a.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                Button notify = flat(a, a.getString(R.string.notify_allow));
                notify.setOnClickListener(v -> {
                    if (holder[0] != null) holder[0].dismiss();
                    a.openNotifySettings();
                });
                box.addView(notify);
            }
            // Impressum und Datenschutzerklärung (§ 5 DDG, Google Play): zwei Tipps vom Startbildschirm, dieselben Texte wie im Repo
            Button imp = flat(a, a.getString(R.string.impressum));
            imp.setOnClickListener(v -> doc(a, R.string.impressum, "www/app/IMPRESSUM.txt"));
            box.addView(imp);
            Button priv = flat(a, a.getString(R.string.datenschutz));
            priv.setOnClickListener(v -> doc(a, R.string.datenschutz, "www/app/DATENSCHUTZ.txt"));
            box.addView(priv);
            Button lic = flat(a, a.getString(R.string.licenses));
            lic.setOnClickListener(v -> doc(a, R.string.licenses, "www/app/NOTICES.txt"));
            box.addView(lic);
            box.addView(text(a, a.getString(R.string.version, BuildConfig.VERSION_NAME), 12, false));
            box.addView(text(a, a.getString(R.string.claude_section), 13, true));
            pruefen.addView(text(a, a.getString(R.string.check_section), 13, true));
            Button test = flat(a, a.getString(R.string.selftest));
            test.setOnClickListener(v -> {
                if (holder[0] != null) holder[0].dismiss();
                a.runJs("window.__spApp&&window.__spApp.help()");
            });
            pruefen.addView(test);
            Button measure = flat(a, a.getString(R.string.measure));
            measure.setOnClickListener(v -> {
                if (holder[0] != null) holder[0].dismiss();
                a.runJs("window.__spApp&&window.__spApp.measure&&window.__spApp.measure()");
            });
            pruefen.addView(measure);
        }
        box.addView(claude);
        box.addView(pruefen);

        final boolean[] answered = {false};
        AlertDialog dlg = new AlertDialog.Builder(a, R.style.Theme_Schnittplatz_Dialog)
                .setTitle(asking ? R.string.claude_ask_title : R.string.settings_title)
                .setView(scroll)
                .setPositiveButton(asking ? R.string.save_continue : R.string.save, null)
                .setNegativeButton(asking ? R.string.without_claude : R.string.close, null)
                .create();
        holder[0] = dlg;
        dlg.setOnShowListener(d -> dlg.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String k = key.getText().toString().trim();
            if (!k.isEmpty()) {
                if (!k.startsWith("sk-ant-")) {
                    key.setError(a.getString(R.string.key_invalid));
                    return;
                }
                boolean had = s.has();
                if (!s.put(k)) { // Keystore des Geräts hat abgelehnt: nicht so tun, als wäre gespeichert
                    key.setError(a.getString(R.string.key_save_failed));
                    return;
                }
                if (!had) tellKey(a, true);
            }
            View sel = models.findViewById(models.getCheckedRadioButtonId());
            if (sel != null && sel.getTag() != null) s.setModel(String.valueOf(sel.getTag()));
            if (asking && !s.has()) {
                key.setError(a.getString(R.string.key_missing));
                return;
            }
            answered[0] = true;
            dlg.dismiss();
            if (asking) {
                if (answer != null) answer.done(true);
            } else {
                Toast.makeText(a, R.string.saved, Toast.LENGTH_SHORT).show();
            }
        }));
        dlg.setOnDismissListener(d -> {
            if (!answered[0] && answer != null) answer.done(false);
        });
        dlg.show();
    }

    /** Der Seite sagen, dass ein Schlüssel dazukam oder gelöscht wurde: Der Schalter „Claude führt Regie“ folgt dem. */
    private static void tellKey(MainActivity a, boolean has) {
        a.runJs("window.__spApp&&window.__spApp.key&&window.__spApp.key(" + has + ")");
    }

    /** Ein Text aus der App (Impressum, Datenschutzerklärung, Lizenzen), zum Lesen und Kopieren. */
    private static void doc(MainActivity a, int title, String asset) {
        String body;
        try (InputStream in = a.getAssets().open(asset); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            body = out.toString("UTF-8");
        } catch (Exception e) {
            body = "";
        }
        final float dp = a.getResources().getDisplayMetrics().density;
        LinearLayout box = new LinearLayout(a);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = Math.round(22 * dp);
        box.setPadding(pad, Math.round(6 * dp), pad, 0);
        TextView t = text(a, body, 13, false);
        t.setTextIsSelectable(true);
        box.addView(t);
        ScrollView scroll = new ScrollView(a);
        scroll.addView(box);
        new AlertDialog.Builder(a, R.style.Theme_Schnittplatz_Dialog)
                .setTitle(title)
                .setView(scroll)
                .setPositiveButton(R.string.close, null)
                .show();
    }

    private static TextView text(MainActivity a, String s, int sp, boolean head) {
        TextView t = new TextView(a);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(a.getColor(head ? R.color.text : R.color.text2));
        if (head) t.setTypeface(Typeface.DEFAULT_BOLD);
        int v = Math.round((head ? 14 : 6) * a.getResources().getDisplayMetrics().density);
        t.setPadding(0, v, 0, Math.round(6 * a.getResources().getDisplayMetrics().density));
        return t;
    }

    private static Button flat(MainActivity a, String label) {
        Button b = new Button(a, null, android.R.attr.borderlessButtonStyle);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextColor(a.getColor(R.color.gelb));
        b.setGravity(android.view.Gravity.START | android.view.Gravity.CENTER_VERTICAL);
        b.setPadding(0, b.getPaddingTop(), 0, b.getPaddingBottom());
        return b;
    }
}
