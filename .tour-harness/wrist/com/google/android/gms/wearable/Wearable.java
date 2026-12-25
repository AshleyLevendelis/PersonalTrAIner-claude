package com.google.android.gms.wearable;

import android.content.Context;
import com.google.android.gms.tasks.Task;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** The link: in reach or not, and what reached the phone (its inbox takes a message with the phone's app closed). */
public class Wearable {
    public static volatile boolean reachable = true;
    public static final List<String> delivered = Collections.synchronizedList(new ArrayList<>());

    public static class NodeClient {
        public Task<List<Node>> getConnectedNodes() { return new Task<>(reachable ? List.of(new Node()) : List.of()); }
    }
    public static class MessageClient {
        public Task<Integer> sendMessage(String node, String path, byte[] body) throws Exception {
            if (!reachable) throw new Exception("out of reach");
            if (path.equals("/pt/event")) delivered.add(new String(body, StandardCharsets.UTF_8));
            return new Task<>(1);
        }
    }
    public static NodeClient getNodeClient(Context c) { return new NodeClient(); }
    public static MessageClient getMessageClient(Context c) { return new MessageClient(); }
}
