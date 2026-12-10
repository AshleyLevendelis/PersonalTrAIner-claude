package uk.co.personaltrainerapp;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.tasks.Tasks;
import com.google.android.gms.wearable.Node;
import com.google.android.gms.wearable.PutDataMapRequest;
import com.google.android.gms.wearable.PutDataRequest;
import com.google.android.gms.wearable.Wearable;

import org.json.JSONArray;

import java.lang.ref.WeakReference;
import java.util.List;
import java.util.concurrent.TimeUnit;

/**
 * THE PHONE APP'S SIDE OF THE WATCH (27 Nov 2026, docs/plans/watch-app.md). Three things, read and called by
 * src/lib/watch-bridge.ts:
 *  - publishToday: today's session as the Exercise tab draws it, put where the watch reads it (/pt/today).
 *  - publishTimer: the phone's round timer, countdown or stopwatch as it runs (/pt/timer), for the watch to show.
 *  - drain: every event the watch sent since the app last asked (heart rate, a cardio start or end, a set ticked).
 *  - "waiting": told to the app the moment the watch sends something while the app is open.
 *  - status: whether a watch is connected, for Profile.
 * Nothing is stored beyond the inbox, and nothing leaves the phone: the app logs what the watch sends as its own.
 */
@CapacitorPlugin(name = "WatchBridge")
public class WatchBridgePlugin extends Plugin {
    private static WeakReference<WatchBridgePlugin> live = new WeakReference<>(null);

    @Override
    public void load() { live = new WeakReference<>(this); }

    static void somethingWaiting() {
        WatchBridgePlugin p = live.get();
        if (p != null) p.notifyListeners("waiting", new JSObject());
    }

    @PluginMethod
    public void publishToday(PluginCall call) { publish(call, "/pt/today"); }

    /** Who is signed in, or that nobody is (the lead's review, 29 Nov 2026): its own road, never in place of the plan. */
    @PluginMethod
    public void publishAccount(PluginCall call) { publish(call, "/pt/account"); }

    /** The phone's running timer (1 Dec 2026, his report): the watch shows it live, worked out from its anchor. */
    @PluginMethod
    public void publishTimer(PluginCall call) { publish(call, "/pt/timer"); }

    private void publish(PluginCall call, String path) {
        String json = call.getString("json");
        if (json == null) { call.reject("no json"); return; }
        PutDataMapRequest req = PutDataMapRequest.create(path);
        req.getDataMap().putString("json", json);
        // A data item that has not changed is not resent; the time makes each publish a change.
        req.getDataMap().putLong("at", System.currentTimeMillis());
        PutDataRequest put = req.asPutDataRequest().setUrgent();
        Wearable.getDataClient(getContext()).putDataItem(put)
            .addOnSuccessListener(item -> call.resolve())
            .addOnFailureListener(e -> call.reject(e.getMessage()));
    }

    @PluginMethod
    public void drain(PluginCall call) {
        JSONArray box = WatchInbox.take(getContext());
        JSArray events = new JSArray();
        for (int i = 0; i < box.length(); i++) {
            try { events.put(new JSObject(box.getString(i))); } catch (Exception ignored) { /* skip a bad one */ }
        }
        JSObject out = new JSObject();
        out.put("events", events);
        call.resolve(out);
    }

    /** Everything waiting, left in the inbox until ack (10 Dec 2026): an app closed mid-way loses nothing. */
    @PluginMethod
    public void peek(PluginCall call) {
        JSONArray box = WatchInbox.peek(getContext());
        JSArray events = new JSArray();
        for (int i = 0; i < box.length(); i++) {
            try { events.put(new JSObject(box.getString(i))); } catch (Exception ignored) { /* skip a bad one */ }
        }
        JSObject out = new JSObject();
        out.put("events", events);
        call.resolve(out);
    }

    /** The events the app has applied, by id, taken off the inbox. */
    @PluginMethod
    public void ack(PluginCall call) {
        java.util.Set<String> ids = new java.util.HashSet<>();
        try {
            JSArray a = call.getArray("ids");
            if (a != null) for (int i = 0; i < a.length(); i++) ids.add(a.getString(i));
        } catch (Exception ignored) { /* nothing to take off */ }
        JSObject out = new JSObject();
        out.put("removed", WatchInbox.ack(getContext(), ids));
        call.resolve(out);
    }

    @PluginMethod
    public void status(PluginCall call) {
        new Thread(() -> {
            JSObject out = new JSObject();
            try {
                List<Node> nodes = Tasks.await(Wearable.getNodeClient(getContext()).getConnectedNodes(), 5, TimeUnit.SECONDS);
                out.put("connected", !nodes.isEmpty());
                out.put("name", nodes.isEmpty() ? null : nodes.get(0).getDisplayName());
            } catch (Exception e) {
                // No Google Play services or no Wear OS app on the phone: no watch, said plainly.
                out.put("connected", false);
            }
            call.resolve(out);
        }).start();
    }
}
