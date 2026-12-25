package android.content;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** What the watch keeps, in memory. As on Android, an edit is applied whole: a clear first, then removals, then what was put. */
public class SharedPreferences {
    private final Map<String, Object> all = new HashMap<>();
    @SuppressWarnings("unchecked") private synchronized <T> T get(String k, T or) { Object v = all.get(k); return v == null ? or : (T) v; }
    public String getString(String k, String or) { return get(k, or); }
    public long getLong(String k, long or) { return get(k, or); }
    public int getInt(String k, int or) { return get(k, or); }
    public boolean getBoolean(String k, boolean or) { return get(k, or); }
    public synchronized boolean contains(String k) { return all.containsKey(k); }
    public synchronized Map<String, ?> getAll() { return new HashMap<>(all); }
    public Editor edit() { return new Editor(); }

    public class Editor {
        private final Map<String, Object> put = new HashMap<>();
        private final Set<String> gone = new HashSet<>();
        private boolean clear;
        private Editor with(String k, Object v) { if (v == null) return remove(k); gone.remove(k); put.put(k, v); return this; }
        public Editor putString(String k, String v) { return with(k, v); }
        public Editor putInt(String k, int v) { return with(k, v); }
        public Editor putLong(String k, long v) { return with(k, v); }
        public Editor putBoolean(String k, boolean v) { return with(k, v); }
        public Editor remove(String k) { put.remove(k); gone.add(k); return this; }
        public Editor clear() { clear = true; return this; }
        public void apply() { synchronized (SharedPreferences.this) { if (clear) all.clear(); all.keySet().removeAll(gone); all.putAll(put); } }
        public boolean commit() { apply(); return true; }
    }
}
