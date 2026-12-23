package com.google.android.gms.tasks;

public class Tasks {
    public static <T> T await(Task<T> t, long n, java.util.concurrent.TimeUnit u) throws Exception { return t.value; }
}
