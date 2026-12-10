package uk.co.personaltrainerapp.wear;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import androidx.wear.ongoing.OngoingActivity;
import androidx.wear.ongoing.Status;

/**
 * THE PHONE'S TIMER ON THE WATCH FACE (W-C 3, the lead's list). While the phone's timer runs, a small foreground
 * service puts it on the face and at the top of recent apps as an ongoing activity (the workout's own way, in
 * WorkoutService): "WORK · Round 3 of 8" with the phase counting down, one tap back into the timer. It also holds the
 * buzzes, which before lived in the screen and stopped if the app was closed: they now run here, with the CPU kept
 * awake to the last one. It stops itself when the timer is paused, reset or done.
 *
 * Started only from the app (MainActivity), never from the background listener: Android does not let a background
 * service start a foreground one. UNSURE until his watch builds it: the foreground type (specialUse) and its wording.
 */
public class TimerService extends Service {
    private static final String TAG = "pt-timer";
    private static final String CHANNEL = "timer";
    private static final int NOTIFICATION_ID = 7302;
    private final Handler h = new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock lock;
    private String key = "";
    /** When the timer being buzzed ends, wall clock (0: none), for an early "done" note (follow-up c). */
    private long endAt;

    /** The running service, so a note that arrives with the app closed can bring it up to date (M2). */
    private static java.lang.ref.WeakReference<TimerService> live = new java.lang.ref.WeakReference<>(null);

    /**
     * Starts the service while the phone's timer runs, and stops it otherwise. Called from the app. Returns whether it
     * worked, so a start Android refused (its background limits) is tried again on the next resume (the lead's M3).
     */
    static boolean sync(Context c) {
        PhoneTimer.State t = TodayStore.readTimer(c);
        Intent i = new Intent(c, TimerService.class);
        try {
            if (running(t, PhoneLink.phoneNow(c))) ContextCompat.startForegroundService(c, i);
            else c.stopService(i);
            return true;
        } catch (Exception e) {
            Log.w(TAG, "timer service", e); // the screen still shows it; only the face and the buzzes with the app closed are lost
            return false;
        }
    }

    /**
     * A NEW TIMER NOTE, OR A SIGN-OUT, WITH THE APP CLOSED (the lead's review M2): the running service re-reads the
     * timer, reschedules for a changed one, and stops for one paused, reset, finished or gone. Nothing is started from
     * here (the background may not start a foreground service); the app does that when it opens.
     */
    static void resync() {
        TimerService s = live.get();
        if (s != null) s.h.post(s::onTimerChanged);
    }

    private void onTimerChanged() {
        PhoneTimer.State t = TodayStore.readTimer(this);
        long now = PhoneLink.phoneNow(this); // the phone's clock (WatchSync rule 1)
        if (!running(t, now)) {
            // THE PHONE'S "DONE" A MOMENT EARLY (the lead's follow-up c): the watch's own end buzz still plays when it
            // is within a few seconds; a reset or pause stops at once.
            long in = PhoneTimer.endBuzzStillDue(t, endAt, now);
            if (in >= 0) { h.removeCallbacksAndMessages(null); h.postDelayed(() -> { vibrate(IntervalFlow.pattern("end")); finish(); }, in); return; }
            finish();
            return;
        }
        getSystemService(NotificationManager.class).notify(NOTIFICATION_ID, notification(t, now));
        String k = PhoneTimer.key(t);
        if (!k.equals(key)) { key = k; schedule(t, now); }
    }

    /** Whether there is a running phase to show and buzz. */
    static boolean running(PhoneTimer.State t, long now) {
        return PhoneTimer.live(t) && t.running && !"done".equals(PhoneTimer.at(t, now).phase);
    }

    private static final String WAKE_CHANNEL = "timer-start";
    private static final int WAKE_ID = 7303;

    /**
     * THE PHONE STARTED A TIMER WITH THE WATCH APP CLOSED (W-C 5): a notification that opens the app on the timer, with
     * a full-screen intent so the watch can bring it up at once. Android decides whether the full screen is allowed;
     * either way a tap opens it. From the background listener, which may not start the app itself.
     */
    static void wake(Context c, PhoneTimer.State t) {
        try {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm.getNotificationChannel(WAKE_CHANNEL) == null) nm.createNotificationChannel(new NotificationChannel(WAKE_CHANNEL, "Timer started", NotificationManager.IMPORTANCE_HIGH));
            Intent i = new Intent(c, MainActivity.class).putExtra("open", "timers").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            PendingIntent open = PendingIntent.getActivity(c, 1, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            PhoneTimer.View v = PhoneTimer.at(t, PhoneLink.phoneNow(c));
            Notification n = new NotificationCompat.Builder(c, WAKE_CHANNEL)
                    .setSmallIcon(R.mipmap.ic_launcher)
                    .setContentTitle(t.name == null || t.name.isEmpty() ? "Timer started" : t.name)
                    .setContentText("Started on your phone · " + PhoneTimer.headline(t, v))
                    .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setAutoCancel(true)
                    .setTimeoutAfter(60_000)
                    .setContentIntent(open)
                    .setFullScreenIntent(open, true)
                    .build();
            nm.notify(WAKE_ID, n);
        } catch (Exception e) {
            Log.w(TAG, "timer wake", e);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        live = new java.lang.ref.WeakReference<>(this);
        PhoneTimer.State t = TodayStore.readTimer(this);
        long now = PhoneLink.phoneNow(this); // the phone's clock (WatchSync rule 1)
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CHANNEL) == null) nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Timer", NotificationManager.IMPORTANCE_LOW));
        int type = Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE : 0;
        // FOREGROUND FIRST, ALWAYS (the lead's S6): a service started with startForegroundService must call it before
        // it stops, even when the timer ended in between.
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification(t, now), type);
        if (!running(t, now)) { finish(); return START_NOT_STICKY; }
        String k = PhoneTimer.key(t);
        if (!k.equals(key)) { key = k; schedule(t, now); }
        return START_NOT_STICKY;
    }

    /** Every buzz from where the timer is now, a refresh of the face at each one, and the end. */
    private void schedule(PhoneTimer.State t, long now) {
        h.removeCallbacksAndMessages(null);
        long since = PhoneTimer.elapsed(t, now);
        long last = 0;
        long plan = PhoneTimer.planMs(t);
        endAt = plan > 0 ? now + Math.max(0, ("round".equals(t.kind) ? plan : plan) - since) : 0;
        for (IntervalFlow.Buzz b : PhoneTimer.buzzes(t)) {
            long in = b.atMs - since;
            if (in < 0) continue;
            last = Math.max(last, in);
            long[] pattern = IntervalFlow.pattern(b.kind);
            String forKey = PhoneTimer.key(t);
            // ONLY FOR THE TIMER IT WAS SET FOR (M2): reset, paused or changed since, no buzz.
            h.postDelayed(() -> { if (forKey.equals(PhoneTimer.key(TodayStore.readTimer(this)))) vibrate(pattern); refresh(); }, in);
        }
        if (last > 0) {
            if (lock == null) {
                lock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "pt:phone-timer");
                lock.setReferenceCounted(false);
            }
            lock.acquire(last + 5_000L);
        }
    }

    /** The face follows the phase; past the end the service goes. */
    private void refresh() {
        PhoneTimer.State t = TodayStore.readTimer(this);
        long now = PhoneLink.phoneNow(this); // the phone's clock (WatchSync rule 1)
        if (!running(t, now)) { finish(); return; }
        getSystemService(NotificationManager.class).notify(NOTIFICATION_ID, notification(t, now));
    }

    /** "WORK · Round 3 of 8", the phase counting down (a stopwatch counting up), one tap into the timer. */
    private Notification notification(PhoneTimer.State t, long now) {
        PhoneTimer.View v = PhoneTimer.at(t, now);
        String what = PhoneTimer.kicker(t, v) + " · " + PhoneTimer.line(t, v);
        // A tap opens the timer itself (the lead's S4).
        PendingIntent open = PendingIntent.getActivity(this, 2, new Intent(this, MainActivity.class).putExtra("open", "timers"), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(t.name == null || t.name.isEmpty() ? "Timer" : t.name)
                .setContentText(what)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
                .setContentIntent(open);
        try {
            long er = SystemClock.elapsedRealtime();
            boolean up = "clock".equals(v.phase);
            Status status = new Status.Builder().addTemplate("#what# #time#")
                    .addPart("what", new Status.TextPart(PhoneTimer.kicker(t, v)))
                    .addPart("time", up ? new Status.StopwatchPart(er - v.ms) : new Status.TimerPart(er + v.ms)).build();
            new OngoingActivity.Builder(this, NOTIFICATION_ID, b)
                    .setStaticIcon(R.mipmap.ic_launcher)
                    .setTouchIntent(open)
                    .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
                    .setStatus(status)
                    .build()
                    .apply(this);
        } catch (Exception e) {
            Log.w(TAG, "ongoing activity", e);
        }
        return b.build();
    }

    private void vibrate(long[] pattern) {
        Vibrator vb = getSystemService(Vibrator.class);
        if (vb != null && vb.hasVibrator()) vb.vibrate(VibrationEffect.createWaveform(pattern, -1));
    }

    private void finish() {
        h.removeCallbacksAndMessages(null);
        if (lock != null && lock.isHeld()) lock.release();
        key = "";
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override public void onDestroy() {
        h.removeCallbacksAndMessages(null);
        if (lock != null && lock.isHeld()) lock.release();
        if (live.get() == this) live = new java.lang.ref.WeakReference<>(null);
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
