package uk.co.personaltrainerapp;

import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The app's own plugin (live steps during a recorded workout), registered before the bridge starts.
        registerPlugin(StepCounterPlugin.class);
        // The watch app's link (27 Nov 2026, docs/plans/watch-app.md).
        registerPlugin(WatchBridgePlugin.class);
        // The coach's listen button with the phone's own voice (his device test, 29 Nov 2026, W4).
        registerPlugin(SpeechPlugin.class);
        super.onCreate(savedInstanceState);
        fitBetweenTheSystemBars();
        backGoesBackInTheApp();
    }

    /**
     * THE PHONE'S BACK CLOSES WHAT IS OPEN, NOT THE APP (his device test, 29 Nov 2026, B4; his 18 Nov ruling,
     * src/lib/back-closes.ts). Android's convention, from the lead's review: Back closes the top layer, otherwise goes
     * to Home, otherwise leaves the app. Only the web side knows what is open and which tab is showing, so Back asks it
     * (window.__ptBack, answering "handled" or "exit") and leaves the app only on "exit". A web build without that
     * answer (older than this shell) gets the web view's own history step while it has one, as before.
     */
    static final String ASK_WEB_BACK = "(function(){try{return window.__ptBack?String(window.__ptBack()):'none'}catch(e){return 'none'}})()";

    private void backGoesBackInTheApp() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = bridge == null ? null : bridge.getWebView();
                if (web == null) { leaveApp(this); return; }
                web.evaluateJavascript(ASK_WEB_BACK, answer -> {
                    String a = answer == null ? "" : answer.replace("\"", "");
                    if (a.equals("handled")) return;
                    if (a.equals("exit")) { leaveApp(this); return; }
                    if (web.canGoBack()) web.goBack();
                    else leaveApp(this);
                });
            }
        });
    }

    /** Hand Back to the phone (leaving the app), stepping this handler aside so it is not asked again. */
    private void leaveApp(OnBackPressedCallback self) {
        self.setEnabled(false);
        getOnBackPressedDispatcher().onBackPressed();
        self.setEnabled(true);
    }

    /**
     * THE APP SITS BETWEEN THE STATUS BAR AND THE NAVIGATION BAR (his device test, 29 Nov 2026, B5: the tour's Next
     * under the phone's Back, Profile's "Make the report" half covered, the page showing through the clock). Android 15
     * draws every app edge to edge, and the web side's safe-area padding did not reach every screen, so the shell keeps
     * the page clear of both bars itself: the web view is padded by the bars (and by the keyboard while it is up), and
     * is told there is nothing to avoid, so no screen pads twice. The bars show the window colour behind them
     * (styles.xml) with light icons (capacitor.config.ts, SystemBars). Set after the bridge starts, so this listener
     * replaces Capacitor's own (which injected the CSS that failed at start).
     */
    private void fitBetweenTheSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        View decor = getWindow().getDecorView();
        ViewCompat.setOnApplyWindowInsetsListener(decor, (v, insets) -> {
            int barsAndCutout = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout();
            Insets bars = insets.getInsets(barsAndCutout);
            Insets keyboard = insets.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, keyboard.bottom));
            return new WindowInsetsCompat.Builder(insets)
                .setInsets(barsAndCutout, Insets.NONE)
                .setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE)
                .build();
        });
        ViewCompat.requestApplyInsets(decor);
    }
}
