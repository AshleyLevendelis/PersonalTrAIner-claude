package com.google.android.gms.tasks;

public class Task<T> {
    final T value;
    public Task(T value) { this.value = value; }
}
