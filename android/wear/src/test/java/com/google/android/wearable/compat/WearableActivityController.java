package com.google.android.wearable.compat;

import android.app.Activity;
import android.os.Bundle;
import java.util.ArrayList;
import java.util.List;

/**
 * QA STAND-IN for the watch's own shared library (com.google.android.wearable), whose published jar holds only stubs.
 * It keeps the calls the app's ambient observer makes, so a test can send the app into ambient and see whether the app
 * ever lets go. It says nothing about how Samsung's own library behaves.
 */
public class WearableActivityController {
    public static final String EXTRA_BURN_IN_PROTECTION = "com.google.android.wearable.compat.extra.BURN_IN_PROTECTION";
    public static final String EXTRA_LOWBIT_AMBIENT = "com.google.android.wearable.compat.extra.LOWBIT_AMBIENT";
    public static final List<WearableActivityController> ALL = new ArrayList<>();

    public abstract static class AmbientCallback {
        public void onEnterAmbient(Bundle b) {}
        public void onUpdateAmbient() {}
        public void onExitAmbient() {}
        public void onInvalidateAmbientOffload() {}
    }

    public final AmbientCallback cb;
    public boolean enabled, resumed, destroyed, ambient;

    public WearableActivityController(String tag, Activity a, AmbientCallback cb) { this.cb = cb; ALL.add(this); }
    public void onCreate() {}
    public void onResume() { resumed = true; }
    public void onPause() { resumed = false; }
    public void onStop() {}
    public void onDestroy() { destroyed = true; resumed = false; }
    public final void setAmbientEnabled() { enabled = true; }
    public final void setAutoResumeEnabled(boolean b) {}
    public final void setAmbientOffloadEnabled(boolean b) {}
    public final boolean isAmbient() { return ambient; }
    public void dump(String p, java.io.FileDescriptor f, java.io.PrintWriter w, String[] a) {}

    public static int live() { int n = 0; for (WearableActivityController c : ALL) if (c.enabled && c.resumed && !c.destroyed) n++; return n; }
    public static void enter() { for (WearableActivityController c : new ArrayList<>(ALL)) if (c.enabled && c.resumed && !c.destroyed) { c.ambient = true; c.cb.onEnterAmbient(new Bundle()); } }
    public static void update() { for (WearableActivityController c : new ArrayList<>(ALL)) if (c.ambient) c.cb.onUpdateAmbient(); }
    public static void exit() { for (WearableActivityController c : new ArrayList<>(ALL)) if (c.ambient) { c.ambient = false; if (!c.destroyed) c.cb.onExitAmbient(); } }
}
