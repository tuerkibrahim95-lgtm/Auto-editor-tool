package de.schnittplatz.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;

/**
 * Hält die App am Arbeiten, wenn sie nicht vorn ist oder das Handy gesperrt wird (docs/ABNAHME.md, G1 bis G5).
 *
 * Gerechnet wird weiter in der Ansicht der App (MainActivity). Dieser Dienst sorgt nur dafür, dass Android sie dabei
 * nicht anhält oder abräumt: ein Vordergrunddienst mit sichtbarer Benachrichtigung („Schnittplatz arbeitet … 42 %“)
 * und eine Sperre, die den Prozessor bei dunklem Bildschirm wach hält. Läuft nichts mehr, endet beides sofort.
 *
 * Android 15 und neuer erlauben Diensten dieser Art höchstens sechs Stunden am Tag; dann ruft das System onTimeout.
 */
public final class WorkService extends Service {
    static final String CH_WORK = "arbeit";
    static final String CH_DONE = "fertig";
    static final int ID_WORK = 1;
    static final int ID_DONE = 2;
    private static final String X_TEXT = "text";
    private static final String X_PERCENT = "prozent";
    /** Längste Zeit am Stück: danach gibt die Sperre den Prozessor frei, auch wenn die Seite sich nicht mehr meldet. */
    private static final long LOCK_MS = 4L * 60 * 60 * 1000;

    /* Zustand, nur vom Hauptfaden gelesen und geschrieben (Aufrufe der App und Rückrufe des Dienstes laufen beide dort). */
    /** Der Dienst läuft und zeigt seine Benachrichtigung. */
    private static boolean running;
    /** Der Start ist angefordert, der Dienst aber noch nicht da. */
    private static boolean starting;
    /** Die Arbeit war schon vorbei, bevor der Dienst da war: Er beendet sich dann selbst, sobald er läuft. */
    private static boolean cancel;

    private PowerManager.WakeLock lock;

    static boolean isRunning() {
        return running || (starting && !cancel);
    }

    /** Startet den Dienst oder erneuert Text und Fortschritt. Geht nur, solange die App vorn ist oder er schon läuft. */
    static boolean show(Context c, String text, int percent) {
        if (running) {
            notifier(c).notify(ID_WORK, working(c, text, percent));
            return true;
        }
        if (starting) {
            cancel = false;
            return true;
        }
        try {
            channels(c);
            c.startForegroundService(new Intent(c, WorkService.class).putExtra(X_TEXT, text).putExtra(X_PERCENT, percent));
            starting = true;
            cancel = false;
            return true;
        } catch (RuntimeException e) {
            // Android lässt den Start aus dem Hintergrund nicht zu (ab Android 12) oder die Zeit für heute ist aufgebraucht
            Log.w(MainActivity.TAG, "Dienst für die Arbeit im Hintergrund startet nicht", e);
            return false;
        }
    }

    /**
     * Beendet den Dienst. Ist er angefordert, aber noch nicht da, darf er nicht von außen gestoppt werden: Android
     * verlangt, dass ein so gestarteter Dienst sich erst zeigt, und beendet sonst die ganze App. Er hört dann selbst auf.
     */
    static void stop(Context c) {
        if (starting && !running) {
            cancel = true;
            return;
        }
        if (running) c.stopService(new Intent(c, WorkService.class));
    }

    /** Hinweis, wenn die App im Hintergrund fertig geworden ist. Tippen öffnet sie. */
    static void done(Context c, String title, String text) {
        channels(c);
        Notification.Builder b = new Notification.Builder(c, CH_DONE)
                .setSmallIcon(R.drawable.ic_stat_schnittplatz)
                .setColor(c.getColor(R.color.gelb))
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(open(c))
                .setAutoCancel(true)
                .setCategory(Notification.CATEGORY_STATUS);
        notifier(c).notify(ID_DONE, b.build());
    }

    static void clearDone(Context c) {
        notifier(c).cancel(ID_DONE);
    }

    private static NotificationManager notifier(Context c) {
        return c.getSystemService(NotificationManager.class);
    }

    private static void channels(Context c) {
        NotificationManager m = notifier(c);
        if (m.getNotificationChannel(CH_WORK) == null) {
            NotificationChannel work = new NotificationChannel(CH_WORK, c.getString(R.string.channel_work), NotificationManager.IMPORTANCE_LOW);
            work.setDescription(c.getString(R.string.channel_work_text));
            work.setShowBadge(false);
            m.createNotificationChannel(work);
        }
        if (m.getNotificationChannel(CH_DONE) == null) {
            NotificationChannel done = new NotificationChannel(CH_DONE, c.getString(R.string.channel_done), NotificationManager.IMPORTANCE_DEFAULT);
            done.setDescription(c.getString(R.string.channel_done_text));
            m.createNotificationChannel(done);
        }
    }

    private static PendingIntent open(Context c) {
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static Notification working(Context c, String text, int percent) {
        Notification.Builder b = new Notification.Builder(c, CH_WORK)
                .setSmallIcon(R.drawable.ic_stat_schnittplatz)
                .setColor(c.getColor(R.color.gelb))
                .setContentTitle(c.getString(R.string.work_title))
                .setContentText(text == null || text.isEmpty() ? c.getString(R.string.work_text) : text)
                .setContentIntent(open(c))
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setCategory(Notification.CATEGORY_PROGRESS);
        if (percent >= 0) b.setProgress(100, Math.min(100, percent), false).setSubText(Math.min(100, percent) + " %");
        else b.setProgress(0, 0, true);
        // Sofort zeigen: Sonst wartet Android bis zu zehn Sekunden, und wer gleich die App wechselt, sieht nichts
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String text = intent == null ? null : intent.getStringExtra(X_TEXT);
        int percent = intent == null ? -1 : intent.getIntExtra(X_PERCENT, -1);
        Notification n = working(this, text, percent);
        try {
            if (Build.VERSION.SDK_INT >= 35) startForeground(ID_WORK, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROCESSING);
            else startForeground(ID_WORK, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } catch (RuntimeException e) {
            Log.w(MainActivity.TAG, "Vordergrunddienst abgelehnt", e);
            starting = false;
            cancel = false;
            stopSelf();
            return START_NOT_STICKY;
        }
        running = true;
        starting = false;
        if (cancel) {
            cancel = false;
            stopSelf();
            return START_NOT_STICKY;
        }
        if (lock == null) {
            PowerManager pm = getSystemService(PowerManager.class);
            lock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Schnittplatz:arbeit");
            lock.setReferenceCounted(false);
        }
        lock.acquire(LOCK_MS);
        // Wird der Prozess abgeräumt, ist die Arbeit weg: nicht neu starten
        return START_NOT_STICKY;
    }

    /** Android 15 und neuer: Die erlaubte Zeit ist um. Der Dienst muss sich binnen Sekunden beenden. */
    @Override
    public void onTimeout(int startId, int fgsType) {
        Log.w(MainActivity.TAG, "Zeit für die Arbeit im Hintergrund ist aufgebraucht");
        stopSelf();
    }

    /** Die App wurde aus der Übersicht gewischt: Mit der Ansicht ist auch die Arbeit weg. */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopSelf();
    }

    @Override
    public void onDestroy() {
        running = false;
        starting = false;
        cancel = false;
        if (lock != null && lock.isHeld()) lock.release();
        lock = null;
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
