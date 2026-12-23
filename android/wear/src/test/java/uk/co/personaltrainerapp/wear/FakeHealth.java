package uk.co.personaltrainerapp.wear;

import android.content.Context;
import android.os.Bundle;
import android.os.SystemClock;
import androidx.health.services.client.ExerciseClient;
import androidx.health.services.client.ExerciseUpdateCallback;
import androidx.health.services.client.HealthServices;
import androidx.health.services.client.HealthServicesClient;
import androidx.health.services.client.data.*;
import com.google.common.util.concurrent.Futures;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;
import java.lang.reflect.Proxy;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

/** QA STAND-IN for the watch's Health Services: records what the app asks of it and hands back readings a test makes. */
final class FakeHealth {
    static final List<String> calls = new ArrayList<>();
    static final List<ExerciseUpdateCallback> callbacks = new ArrayList<>();
    static ExerciseConfig config;
    /** The exercise Health Services itself is running (it outlives the app's process). */
    static boolean recording;
    /** Another app took the watch's one exercise over. */
    static boolean otherApp;
    static boolean failStart, gpsSupported = true;

    static void reset() { calls.clear(); callbacks.clear(); config = null; recording = false; otherApp = false; failStart = false; gpsSupported = true; }

    @Implements(HealthServices.class)
    public static class ShadowHealthServices {
        @Implementation public static HealthServicesClient getClient(Context c) { return CLIENT; }
    }

    private static final ExerciseClient EX = (ExerciseClient) Proxy.newProxyInstance(FakeHealth.class.getClassLoader(), new Class<?>[] { ExerciseClient.class }, (p, m, a) -> {
        String n = m.getName();
        if (n.equals("toString")) return "FakeExercise";
        if (n.equals("hashCode")) return 1;
        if (n.equals("equals")) return p == a[0];
        calls.add(n);
        switch (n) {
            case "setUpdateCallback": callbacks.clear(); callbacks.add((ExerciseUpdateCallback) a[a.length - 1]); return null;
            case "clearUpdateCallbackAsync": callbacks.remove(a[0]); return Futures.immediateFuture(null);
            case "startExerciseAsync":
                config = (ExerciseConfig) a[0];
                if (failStart || recording) return Futures.immediateFailedFuture(new IllegalStateException("already running"));
                recording = true; return Futures.immediateFuture(null);
            case "endExerciseAsync": recording = false; return Futures.immediateFuture(null);
            case "getCurrentExerciseInfoAsync":
                return Futures.immediateFuture(new ExerciseInfo(recording ? ExerciseTrackedStatus.OWNED_EXERCISE_IN_PROGRESS : otherApp ? ExerciseTrackedStatus.OTHER_APP_IN_PROGRESS : ExerciseTrackedStatus.NO_EXERCISE_IN_PROGRESS, ExerciseType.WORKOUT));
            case "getCapabilitiesAsync": {
                Set<DataType<?, ?>> t = new HashSet<>(Arrays.asList(DataType.HEART_RATE_BPM, DataType.CALORIES_TOTAL, DataType.STEPS_TOTAL, DataType.DISTANCE_TOTAL));
                if (gpsSupported) t.add(DataType.LOCATION);
                ExerciseTypeCapabilities tc = new ExerciseTypeCapabilities(t, new HashMap<>(), new HashMap<>(), false);
                Map<ExerciseType, ExerciseTypeCapabilities> m2 = new HashMap<>();
                for (ExerciseType x : new ExerciseType[] { ExerciseType.WORKOUT, ExerciseType.RUNNING, ExerciseType.WALKING, ExerciseType.BIKING, ExerciseType.WEIGHTLIFTING, ExerciseType.ROWING_MACHINE }) m2.put(x, tc);
                return Futures.immediateFuture(new ExerciseCapabilities(m2, Collections.singleton(BatchingMode.HEART_RATE_5_SECONDS)));
            }
            default: return Futures.immediateFuture(null);
        }
    });
    private static final HealthServicesClient CLIENT = (HealthServicesClient) Proxy.newProxyInstance(FakeHealth.class.getClassLoader(), new Class<?>[] { HealthServicesClient.class }, (p, m, a) -> m.getName().equals("getExerciseClient") ? EX : null);

    /** One update as Health Services sends it. Negative: that figure is not in it. */
    static void update(int bpm, long steps, double metres, double kcal, ExerciseState state) {
        List<DataPoint<?>> pts = new ArrayList<>();
        Instant now = Instant.ofEpochMilli(SystemClock.elapsedRealtime());
        if (bpm > 0) pts.add(new SampleDataPoint<>(DataType.HEART_RATE_BPM, (double) bpm, Duration.ofMillis(SystemClock.elapsedRealtime()), new Bundle(), null));
        if (steps >= 0) pts.add(new CumulativeDataPoint<>(DataType.STEPS_TOTAL, steps, now, now));
        if (metres >= 0) pts.add(new CumulativeDataPoint<>(DataType.DISTANCE_TOTAL, metres, now, now));
        if (kcal >= 0) pts.add(new CumulativeDataPoint<>(DataType.CALORIES_TOTAL, kcal, now, now));
        ExerciseUpdate u = new ExerciseUpdate(new DataPointContainer(pts), new HashSet<>(), new HashSet<>(), new ExerciseStateInfo(state, 0), config, null, null, now, Duration.ZERO);
        for (ExerciseUpdateCallback c : new ArrayList<>(callbacks)) c.onExerciseUpdateReceived(u);
    }
    static void active(int bpm) { update(bpm, -1, -1, -1, ExerciseState.ACTIVE); }
    static void ended() { update(-1, -1, -1, -1, ExerciseState.ENDED); }
}
