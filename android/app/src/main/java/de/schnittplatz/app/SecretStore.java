package de.schnittplatz.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.util.Log;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Hält den Claude-API-Schlüssel verschlüsselt (AES-GCM, Schlüssel im Android Keystore) und das gewählte Modell.
 * Der Schlüssel verlässt die App nur Richtung api.anthropic.com; die Seite selbst sieht ihn nie.
 */
final class SecretStore {
    static final String DEFAULT_MODEL = "claude-sonnet-5-5";
    private static final String ALIAS = "schnittplatz-claude";
    private final SharedPreferences prefs;

    SecretStore(Context context) {
        prefs = context.getSharedPreferences("claude", Context.MODE_PRIVATE);
    }

    private static SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(ALIAS)) {
            return ((KeyStore.SecretKeyEntry) ks.getEntry(ALIAS, null)).getSecretKey();
        }
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build());
        return g.generateKey();
    }

    synchronized boolean has() {
        return prefs.contains("ct");
    }

    synchronized boolean put(String secret) {
        if (secret == null || secret.isEmpty()) {
            clear();
            return true;
        }
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, key());
            byte[] ct = c.doFinal(secret.getBytes(StandardCharsets.UTF_8));
            prefs.edit()
                    .putString("iv", Base64.encodeToString(c.getIV(), Base64.NO_WRAP))
                    .putString("ct", Base64.encodeToString(ct, Base64.NO_WRAP))
                    .apply();
            return true;
        } catch (Exception e) {
            Log.w(MainActivity.TAG, "Schlüssel speichern", e);
            return false;
        }
    }

    synchronized String get() {
        String iv = prefs.getString("iv", null), ct = prefs.getString("ct", null);
        if (iv == null || ct == null) return null;
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)));
            return new String(c.doFinal(Base64.decode(ct, Base64.NO_WRAP)), StandardCharsets.UTF_8);
        } catch (AEADBadTagException e) {
            // Der Keystore-Schlüssel passt nicht mehr (z. B. Daten auf ein neues Gerät übertragen): Der Eintrag ist wertlos.
            // Löschen, damit die Einstellungen nicht „Schlüssel ist gespeichert“ zeigen.
            Log.w(MainActivity.TAG, "Schlüssel nicht mehr lesbar, wird entfernt");
            clear();
            return null;
        } catch (Exception e) {
            Log.w(MainActivity.TAG, "Schlüssel lesen", e);
            return null;
        }
    }

    synchronized void clear() {
        prefs.edit().remove("iv").remove("ct").apply();
    }

    synchronized String model() {
        return prefs.getString("model", DEFAULT_MODEL);
    }

    synchronized void setModel(String model) {
        prefs.edit().putString("model", model).apply();
    }
}
