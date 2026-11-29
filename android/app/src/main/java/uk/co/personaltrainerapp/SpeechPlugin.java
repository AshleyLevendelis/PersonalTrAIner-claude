package uk.co.personaltrainerapp;

import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * THE COACH'S LISTEN BUTTON ON ANDROID (his device test, 29 Nov 2026, W4). His ruling of 31 Oct 2026, "Option 1, add
 * a listen button", reads a coach message with the phone's own voice; the Android web view has no speechSynthesis, so
 * the button was never drawn there. This reads with the phone's own text-to-speech engine instead, behind the same
 * button (src/lib/native-speech.ts gives the web side the speechSynthesis it expects). Nothing is stored or sent: the
 * words go to the phone's engine and nowhere else.
 *
 * available() waits for the engine to start and says whether it can speak; speak() resolves when the words have been
 * read ({ done: true }) or were stopped ({ done: false }); stop() stops whatever is being read.
 */
@CapacitorPlugin(name = "Speech")
public class SpeechPlugin extends Plugin {

    private TextToSpeech tts;
    /** 0 starting, 1 ready, -1 no engine. */
    private volatile int state = 0;
    private final List<PluginCall> waiting = new ArrayList<>();
    private final Map<String, PluginCall> speaking = new ConcurrentHashMap<>();
    private int seq = 0;

    @Override
    public void load() {
        tts = new TextToSpeech(getContext(), status -> {
            state = status == TextToSpeech.SUCCESS ? 1 : -1;
            List<PluginCall> calls;
            synchronized (waiting) { calls = new ArrayList<>(waiting); waiting.clear(); }
            for (PluginCall c : calls) answerAvailable(c);
        });
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) {}
            @Override public void onDone(String id) { finish(id, true); }
            @Override public void onError(String id) { finish(id, false); }
            @Override public void onStop(String id, boolean interrupted) { finish(id, false); }
        });
    }

    private void finish(String id, boolean done) {
        PluginCall c = speaking.remove(id);
        if (c == null) return;
        JSObject r = new JSObject();
        r.put("done", done);
        c.resolve(r);
    }

    private void answerAvailable(PluginCall call) {
        JSObject r = new JSObject();
        r.put("available", state == 1);
        call.resolve(r);
    }

    @PluginMethod
    public void available(PluginCall call) {
        synchronized (waiting) {
            if (state == 0) { waiting.add(call); return; }
        }
        answerAvailable(call);
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        if (state != 1 || text == null || text.trim().isEmpty()) {
            JSObject r = new JSObject();
            r.put("done", false);
            call.resolve(r);
            return;
        }
        String id = "pt-" + (++seq);
        speaking.put(id, call);
        // One at a time: anything still being read is dropped, as the web's cancel-then-speak does.
        if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) finish(id, false);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (tts != null && state == 1) tts.stop();
        // An engine that sends no onStop still answers every waiting speak().
        for (String id : new ArrayList<>(speaking.keySet())) finish(id, false);
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) { tts.stop(); tts.shutdown(); }
        super.handleOnDestroy();
    }
}
