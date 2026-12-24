package android.content;

import java.util.HashMap;
import java.util.Map;

public class Context {
    public static final int MODE_PRIVATE = 0;
    private final Map<String, SharedPreferences> kept = new HashMap<>();
    public synchronized SharedPreferences getSharedPreferences(String name, int mode) { return kept.computeIfAbsent(name, k -> new SharedPreferences()); }
    public Context getApplicationContext() { return this; }
}
